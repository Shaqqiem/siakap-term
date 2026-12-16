//! Plugin sources: GitHub repositories (github.com or a company's GitHub
//! Enterprise server) that list plugins in an `index.json`. Siakap reads them
//! only when the user clicks Browse or Check for plugin updates. A plugin file
//! must match the checksum in the index, and is then checked like a file the
//! user picked (signed files must carry a signature from a key built into
//! Siakap).

use std::io::Read;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::error::{CoreError, Result};

pub const MAX_SOURCES: usize = 16;
const MAX_INDEX: u64 = 1024 * 1024;
const MAX_ENTRIES: usize = 200;
const MAX_FILE: u64 = 1024 * 1024;

/// A source as stored in the vault. `token` never leaves the backend and is
/// only ever sent to this source's own API host.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PluginSource {
    pub id: String,
    /// "github.com", or the company server's host name.
    pub host: String,
    pub owner: String,
    pub repo: String,
    /// Branch, tag or commit; empty means the repository's default branch.
    pub branch: String,
    pub token: Option<String>,
}

/// What the web view sees of a source.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceView {
    pub id: String,
    pub url: String,
    pub branch: String,
    pub has_token: bool,
}

impl PluginSource {
    pub fn url(&self) -> String {
        format!("{}://{}/{}/{}", scheme(&self.host), self.host, self.owner, self.repo)
    }
    pub fn view(&self) -> SourceView {
        SourceView { id: self.id.clone(), url: self.url(), branch: self.branch.clone(), has_token: self.token.is_some() }
    }
    /// GitHub's API for this source: api.github.com, or `/api/v3` on a company server.
    fn api(&self) -> String {
        if self.host == "github.com" {
            "https://api.github.com".into()
        } else {
            format!("{}://{}/api/v3", scheme(&self.host), self.host)
        }
    }
}

// Plain http only for a test server on this PC, and only in debug builds (the end-to-end tests).
fn scheme(host: &str) -> &'static str {
    if cfg!(debug_assertions) && host.starts_with("127.0.0.1:") {
        "http"
    } else {
        "https"
    }
}

fn valid_host(h: &str) -> bool {
    if cfg!(debug_assertions) && h.strip_prefix("127.0.0.1:").is_some_and(|p| !p.is_empty() && p.len() <= 5 && p.bytes().all(|b| b.is_ascii_digit())) {
        return true;
    }
    (3..=253).contains(&h.len())
        && h.contains('.')
        && !h.starts_with(['.', '-'])
        && !h.ends_with(['.', '-'])
        && h.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-')
}

fn valid_name(s: &str) -> bool {
    (1..=100).contains(&s.len()) && s != "." && s != ".." && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
}

fn valid_branch(s: &str) -> bool {
    s.len() <= 100 && !s.contains("..") && !s.starts_with(['/', '-']) && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-/".contains(&b))
}

/// Read what the user typed: `owner/repo`, or a link such as
/// `https://github.com/owner/repo`, `https://github.company.com/owner/repo.git`
/// or `.../owner/repo/tree/branch`. Returns host, owner, repo, branch.
pub fn parse_source(input: &str) -> Result<(String, String, String, String)> {
    let bad = || CoreError::invalid("Use owner/repo, or the repository's link, e.g. https://github.com/owner/repo.");
    let s = input.trim().trim_end_matches('/');
    let (host, path) = match s.split_once("://") {
        Some((scheme, rest)) => {
            let plain = cfg!(debug_assertions) && scheme.eq_ignore_ascii_case("http") && rest.starts_with("127.0.0.1:");
            if !scheme.eq_ignore_ascii_case("https") && !plain {
                return Err(CoreError::invalid("Only https:// links can be added."));
            }
            let (host, path) = rest.split_once('/').ok_or_else(bad)?;
            (host.to_ascii_lowercase(), path)
        }
        None if s.matches('/').count() == 1 => ("github.com".to_string(), s),
        None => return Err(bad()),
    };
    let host = host.strip_prefix("www.").unwrap_or(&host).to_string();
    if !valid_host(&host) || host.contains('@') {
        return Err(CoreError::invalid("That server name isn't valid."));
    }
    let mut parts = path.splitn(3, '/');
    let owner = parts.next().unwrap_or("");
    let repo = parts.next().unwrap_or("");
    let repo = repo.strip_suffix(".git").unwrap_or(repo);
    let branch = parts.next().and_then(|r| r.strip_prefix("tree/")).unwrap_or("");
    if !valid_name(owner) || !valid_name(repo) || !valid_branch(branch) {
        return Err(bad());
    }
    Ok((host, owner.to_string(), repo.to_string(), branch.to_string()))
}

pub fn check_branch(b: &str) -> Result<()> {
    if valid_branch(b.trim()) {
        Ok(())
    } else {
        Err(CoreError::invalid("That branch name isn't valid."))
    }
}

/// One plugin listed in a source's index.json.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexEntry {
    pub name: String,
    pub version: String,
    pub author: String,
    #[serde(default)]
    pub description: String,
    /// Path of the plugin file in the repository.
    pub file: String,
    /// SHA-256 of that file, in hex.
    pub sha256: String,
}

#[derive(Deserialize)]
struct Index {
    format: u32,
    plugins: Vec<IndexEntry>,
}

fn valid_path(p: &str) -> bool {
    (1..=200).contains(&p.len())
        && !p.starts_with('/')
        && p.split('/').all(valid_name)
}

/// Read a source's index.json. Entries with bad fields are skipped, not fatal.
pub fn parse_index(text: &str) -> Result<Vec<IndexEntry>> {
    let idx: Index = serde_json::from_str(text).map_err(|_| CoreError::invalid("Its index.json isn't a Siakap plugin list."))?;
    if idx.format != 1 {
        return Err(CoreError::invalid("Its index.json needs a newer Siakap."));
    }
    let short = |s: &str, max: usize| !s.trim().is_empty() && s.chars().count() <= max && !s.chars().any(char::is_control);
    Ok(idx
        .plugins
        .into_iter()
        .filter(|e| {
            short(&e.name, 64)
                && short(&e.version, 32)
                && short(&e.author, 64)
                && e.description.chars().count() <= 500
                && valid_path(&e.file)
                && e.sha256.len() == 64
                && e.sha256.bytes().all(|b| b.is_ascii_hexdigit())
        })
        .take(MAX_ENTRIES)
        .collect())
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(15))
        .timeout_read(Duration::from_secs(20))
        .try_proxy_from_env(true)
        // The raw contents answer directly; never follow a redirect with the token on it.
        .redirects(0)
        .user_agent("Siakap-Terminal-plugins")
        .build()
}

/// Download one file of the repository through GitHub's contents API.
fn fetch(src: &PluginSource, path: &str, token: Option<&str>, max: u64) -> Result<Vec<u8>> {
    if !valid_path(path) {
        return Err(CoreError::invalid("That file path isn't valid."));
    }
    let mut url = format!("{}/repos/{}/{}/contents/{}", src.api(), src.owner, src.repo, path);
    if !src.branch.is_empty() {
        url.push_str("?ref=");
        url.push_str(&src.branch);
    }
    let mut req = agent().get(&url).set("Accept", "application/vnd.github.raw");
    if let Some(t) = token {
        req = req.set("Authorization", &format!("Bearer {t}"));
    }
    let resp = req.call().map_err(|e| match e {
        ureq::Error::Status(404, _) if token.is_none() => CoreError::invalid(format!("{} wasn't found. If it's private, add an access token to this source.", src.url())),
        ureq::Error::Status(404, _) => CoreError::invalid(format!("{} or its {path} wasn't found, or the token can't read it.", src.url())),
        ureq::Error::Status(401, _) => CoreError::invalid(format!("{} refused the access token (expired or wrong).", src.url())),
        ureq::Error::Status(403, _) => CoreError::invalid(format!("{} said no (the token may need SSO approval for the organisation, or the rate limit was hit).", src.url())),
        ureq::Error::Status(code, _) => CoreError::invalid(format!("{} answered {code}.", src.url())),
        ureq::Error::Transport(_) => CoreError::invalid(format!("Couldn't reach {}. A company server may need the VPN.", src.host)),
    })?;
    let mut buf = Vec::new();
    resp.into_reader().take(max + 1).read_to_end(&mut buf).map_err(|_| CoreError::invalid("The download was cut off."))?;
    if buf.len() as u64 > max {
        return Err(CoreError::invalid(format!("{path} is too large.")));
    }
    Ok(buf)
}

/// The plugins a source lists.
pub fn list(src: &PluginSource, token: Option<&str>) -> Result<Vec<IndexEntry>> {
    let body = fetch(src, "index.json", token, MAX_INDEX)?;
    parse_index(&String::from_utf8(body).map_err(|_| CoreError::invalid("Its index.json isn't text."))?)
}

pub fn sha256_hex(data: &[u8]) -> String {
    Sha256::digest(data).iter().map(|b| format!("{b:02x}")).collect()
}

/// Download a plugin file and check it matches the index. Returns its text,
/// still to be checked by `plugin_sign::parse_and_verify`.
pub fn download(src: &PluginSource, file: &str, sha256: &str, token: Option<&str>) -> Result<String> {
    let body = fetch(src, file, token, MAX_FILE)?;
    if !sha256_hex(&body).eq_ignore_ascii_case(sha256) {
        return Err(CoreError::invalid("The downloaded plugin doesn't match the checksum in the source's index.json. It was not installed."));
    }
    String::from_utf8(body).map_err(|_| CoreError::invalid("This isn't a Siakap plugin file."))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sources_from_names_and_links() {
        let p = |s: &str| parse_source(s).map(|(h, o, r, b)| format!("{h} {o} {r} {b}").trim_end().to_string());
        assert_eq!(p("Shaqqiem/siakap-plugins").unwrap(), "github.com Shaqqiem siakap-plugins");
        assert_eq!(p("https://github.com/acme/tools.git/").unwrap(), "github.com acme tools");
        assert_eq!(p("https://www.github.com/acme/tools/tree/release/2").unwrap(), "github.com acme tools release/2");
        assert_eq!(p("https://GitHub.Corp.example/net-ops/siakap").unwrap(), "github.corp.example net-ops siakap");
        for bad in ["acme", "http://github.com/a/b", "ftp://x.com/a/b", "https://x/a/b", "https://user@x.com/a/b", "https://x.com/../b", "a/b/c", "https://x.com/a/b/tree/../../x", "https://x.com/a/b/tree/-x"] {
            assert!(parse_source(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn api_address_per_host() {
        let s = |h: &str| PluginSource { host: h.into(), owner: "o".into(), repo: "r".into(), ..Default::default() };
        assert_eq!(s("github.com").api(), "https://api.github.com");
        assert_eq!(s("github.corp.example").api(), "https://github.corp.example/api/v3");
        assert_eq!(s("github.corp.example").url(), "https://github.corp.example/o/r");
    }

    #[test]
    fn index_keeps_only_valid_entries() {
        let sha = "a".repeat(64);
        let text = format!(
            r#"{{"format":1,"plugins":[
              {{"name":"Clock","version":"2.1","author":"me","file":"plugins/clock.js","sha256":"{sha}"}},
              {{"name":"Bad path","version":"1","author":"me","file":"../x.js","sha256":"{sha}"}},
              {{"name":"Bad sum","version":"1","author":"me","file":"x.js","sha256":"zz"}},
              {{"name":"","version":"1","author":"me","file":"x.js","sha256":"{sha}"}}
            ]}}"#
        );
        let v = parse_index(&text).unwrap();
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].name, "Clock");
        assert!(parse_index(r#"{"format":2,"plugins":[]}"#).is_err());
        assert!(parse_index("<html>").is_err());
    }

    #[test]
    fn checksum_hex() {
        assert_eq!(sha256_hex(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
