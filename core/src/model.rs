//! Plain data kept inside the vault, plus folder normalisation.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use zeroize::{Zeroize, ZeroizeOnDrop};

use crate::error::{CoreError, Result};

/// Maximum folder depth for sessions and macros.
pub const MAX_FOLDER_DEPTH: usize = 16;
const MAX_SEGMENT_LEN: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum SessionKind {
    #[default]
    Ssh,
    Local,
    /// Serial console (COM port).
    Serial,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum AuthMethod {
    /// Agent (OpenSSH agent, then Pageant), then key file, then password.
    #[default]
    Auto,
    Agent,
    Key,
    Password,
}

/// A saved session. Contains no secrets; those live in [`VaultData::secrets`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Session {
    pub id: String,
    pub name: String,
    pub folder: String,
    pub kind: SessionKind,
    pub host: String,
    pub port: u16,
    pub user: String,
    pub auth: AuthMethod,
    pub key_path: String,
    /// Local sessions: shell id from `pty::detect_shells`.
    pub shell: String,
    /// Id of a macro to run after connecting, if any.
    pub post_connect_macro: Option<String>,
    /// Serial sessions: port, speed and line settings.
    pub serial: crate::serial::SerialConfig,
    /// Commands typed once the prompt is ready after connecting (local and SSH).
    pub startup_script: String,
    pub startup_enabled: bool,
    /// Optional folder to `cd` into before the startup commands.
    pub startup_dir: String,
    /// SSH: connect through this other saved SSH session (like ProxyJump).
    pub jump_session: Option<String>,
    /// SSH: port forwards started with the connection.
    pub forwards: Vec<Forward>,
    pub favorite: bool,
    /// Shown as a button on the left rail (made in developer mode).
    pub rail: bool,
    pub tags: Vec<String>,
    pub environment: String,
    pub color: String,
    /// MobaXterm login macro this imported session waits for: it becomes the
    /// startup commands once a macro with that name is imported. Cleared when
    /// the session is edited.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub moba_macro: String,
    /// SSH: terminal type the server is told (TERM). Empty means xterm-256color.
    /// Some programs only use colour for the type they expect, e.g. "xterm".
    #[serde(skip_serializing_if = "String::is_empty")]
    pub term_type: String,
}

/// A terminal type name like xterm-256color (empty is allowed: the default).
pub fn valid_term_type(t: &str) -> bool {
    t.len() <= 32 && t.chars().all(|c| c.is_ascii_alphanumeric() || "._+-".contains(c))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum ForwardKind {
    /// -L: a port on this computer reaches `dest` from the server.
    #[default]
    Local,
    /// -R: a port on the server reaches `dest` from this computer.
    Remote,
    /// -D: a SOCKS5 proxy on this computer; the server makes the connections.
    Dynamic,
}

/// One port forward. `bind_host` is where the port listens (this computer for
/// Local/Dynamic, the server for Remote); 127.0.0.1 unless the user opts in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Forward {
    pub kind: ForwardKind,
    pub bind_host: String,
    pub bind_port: u16,
    pub dest_host: String,
    pub dest_port: u16,
    pub enabled: bool,
}

impl Default for Forward {
    fn default() -> Self {
        Self {
            kind: ForwardKind::Local,
            bind_host: "127.0.0.1".into(),
            bind_port: 0,
            dest_host: String::new(),
            dest_port: 0,
            enabled: true,
        }
    }
}

pub const MAX_FORWARDS: usize = 32;

impl Forward {
    /// Normalise and check one forward.
    pub fn validated(mut self) -> crate::error::Result<Self> {
        use crate::error::CoreError;
        let host_ok = |h: &str| {
            !h.is_empty()
                && h.len() <= 253
                && h.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ':' | '[' | ']' | '%'))
        };
        self.bind_host = self.bind_host.trim().to_string();
        if self.bind_host.is_empty() {
            self.bind_host = "127.0.0.1".into();
        }
        if !host_ok(&self.bind_host) {
            return Err(CoreError::invalid(format!("Invalid listen address {:?}.", self.bind_host)));
        }
        if self.bind_port == 0 {
            return Err(CoreError::invalid("Each forward needs a listen port (1-65535)."));
        }
        if self.kind == ForwardKind::Dynamic {
            self.dest_host.clear();
            self.dest_port = 0;
        } else {
            self.dest_host = self.dest_host.trim().to_string();
            if !host_ok(&self.dest_host) {
                return Err(CoreError::invalid(format!("Invalid destination host {:?}.", self.dest_host)));
            }
            if self.dest_port == 0 {
                return Err(CoreError::invalid("Each forward needs a destination port (1-65535)."));
            }
        }
        Ok(self)
    }

    /// True when the port is reachable from other machines, not just this one.
    pub fn is_public(&self) -> bool {
        !matches!(self.bind_host.as_str(), "127.0.0.1" | "localhost" | "::1" | "[::1]")
    }

    /// "L 127.0.0.1:8080 → db:5432", for messages.
    pub fn describe(&self) -> String {
        match self.kind {
            ForwardKind::Local => {
                format!("-L {}:{} → {}:{}", self.bind_host, self.bind_port, self.dest_host, self.dest_port)
            }
            ForwardKind::Remote => {
                format!("-R server {}:{} → {}:{}", self.bind_host, self.bind_port, self.dest_host, self.dest_port)
            }
            ForwardKind::Dynamic => format!("-D SOCKS {}:{}", self.bind_host, self.bind_port),
        }
    }
}

impl Default for Session {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            folder: String::new(),
            kind: SessionKind::Ssh,
            host: String::new(),
            port: 22,
            user: String::new(),
            auth: AuthMethod::Auto,
            key_path: String::new(),
            shell: String::new(),
            post_connect_macro: None,
            serial: Default::default(),
            startup_script: String::new(),
            startup_enabled: true,
            startup_dir: String::new(),
            jump_session: None,
            forwards: Vec::new(),
            favorite: false,
            rail: false,
            tags: Vec::new(),
            environment: String::new(),
            color: String::new(),
            moba_macro: String::new(),
            term_type: String::new(),
        }
    }
}

impl Session {
    /// Validate organization metadata before saving it in the encrypted vault.
    pub fn validate_organization(&mut self) -> Result<()> {
        if self.tags.len() > 16 {
            return Err(CoreError::invalid("Use at most 16 session tags."));
        }
        let mut tags: Vec<String> = Vec::new();
        for tag in &self.tags {
            let tag = tag.trim();
            if tag.is_empty() {
                continue;
            }
            if tag.chars().count() > 32 || tag.chars().any(char::is_control) || tag.contains(',') {
                return Err(CoreError::invalid(
                    "Tags must be at most 32 characters without commas or control characters.",
                ));
            }
            if !tags.iter().any(|t| t.to_lowercase() == tag.to_lowercase()) {
                tags.push(tag.to_string());
            }
        }
        self.tags = tags;
        self.environment = self.environment.trim().to_string();
        if self.environment.chars().count() > 32 || self.environment.chars().any(char::is_control) {
            return Err(CoreError::invalid(
                "Environment labels must be at most 32 characters without control characters.",
            ));
        }
        if !matches!(self.color.as_str(), "" | "red" | "amber" | "green" | "blue" | "purple") {
            return Err(CoreError::invalid("Choose a supported session color."));
        }
        Ok(())
    }
}

/// What the frontend sees: a session plus `hasPassword`, never the password.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RedactedSession {
    #[serde(flatten)]
    pub session: Session,
    pub has_password: bool,
}

/// Secrets for a session. Wiped from memory when dropped.
#[derive(Clone, Default, Serialize, Deserialize, Zeroize, ZeroizeOnDrop)]
#[serde(rename_all = "camelCase")]
pub struct SessionSecret {
    #[serde(default)]
    pub password: Option<String>,
}

impl std::fmt::Debug for SessionSecret {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("SessionSecret(<redacted>)")
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Macro {
    pub id: String,
    pub name: String,
    pub folder: String,
    pub script: String,
    /// Let the user edit the whole command before every run.
    #[serde(alias = "preview")]
    pub edit_before_run: bool,
    /// Example values remembered by "Make input" (shown as hints).
    pub parameter_defaults: BTreeMap<String, String>,
    /// The user's own warning, shown (and confirmed) before every run, e.g.
    /// "This reboots the switch." Empty = none.
    pub warning: String,
    /// "caution" (confirm with a click) or "danger" (click Run twice).
    pub warning_level: String,
}

/// Tidy a macro's warning: at most 300 characters, no control characters,
/// and a known level ("caution" when unset).
pub fn clean_warning(text: &str, level: &str) -> (String, String) {
    let t: String = text.chars().filter(|c| !c.is_control()).take(300).collect::<String>().trim().to_string();
    if t.is_empty() {
        return (String::new(), String::new());
    }
    let l = if level == "danger" { "danger" } else { "caution" };
    (t, l.to_string())
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnownHost {
    pub host: String,
    pub port: u16,
    pub key_type: String,
    /// `SHA256:...`
    pub fingerprint: String,
    /// OpenSSH single-line public key.
    pub public_key: String,
    pub added: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum MacroSort {
    /// The order macros were added in.
    #[default]
    Manual,
    /// Folder, then name.
    Name,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Activation {
    #[default]
    Single,
    Double,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum ValidationMode {
    #[default]
    Safe,
    Unrestricted,
}

/// What to open when the app starts (after the vault is unlocked).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum StartupAction {
    Nothing,
    /// Open `startup_shell` (or the default shell if empty).
    #[default]
    Shell,
    /// Connect to the saved session `startup_session`.
    Session,
    /// Open the saved workspace `startup_workspace` (all its sessions).
    Workspace,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum CursorStyle {
    #[default]
    Block,
    Underline,
    Bar,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Bell {
    /// Ignore the terminal bell.
    Off,
    /// Flash the pane and mark its tab.
    #[default]
    Flash,
}

/// A colour theme for terminals (and the app's accent colour).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TerminalTheme {
    pub name: String,
    pub background: String,
    pub foreground: String,
    pub cursor: String,
    pub selection: String,
    /// 16 ANSI colours: black, red, green, yellow, blue, magenta, cyan, white,
    /// then the bright versions. Empty = the terminal's built-in colours.
    pub palette: Vec<String>,
    /// Accent colour for the app (buttons, highlights). Empty = default.
    pub accent: String,
    /// The app's own colours (see UI_COLOUR_KEYS). Missing = worked out from the terminal colours.
    pub ui: BTreeMap<String, String>,
}

/// Names of the app colours a theme can set.
pub const UI_COLOUR_KEYS: [&str; 11] =
    ["bg", "panel", "surface", "hover", "line", "text", "muted", "accentText", "ok", "warn", "err"];

/// Keep only known app colour names with valid colours.
pub fn clean_ui_colours(ui: &mut BTreeMap<String, String>) {
    ui.retain(|k, v| UI_COLOUR_KEYS.contains(&k.as_str()) && is_hex_colour(v));
}

impl TerminalTheme {
    /// Drop invalid colours and limit sizes; `None` if unusable.
    pub fn sanitized(mut self) -> Option<Self> {
        self.name = self.name.chars().filter(|c| !c.is_control()).take(60).collect::<String>().trim().to_string();
        if self.name.is_empty() || !is_hex_colour(&self.background) || !is_hex_colour(&self.foreground) {
            return None;
        }
        for c in [&mut self.cursor, &mut self.selection, &mut self.accent] {
            if !is_hex_colour(c) {
                c.clear();
            }
        }
        if self.palette.len() != 16 || !self.palette.iter().all(|c| is_hex_colour(c)) {
            self.palette.clear();
        }
        clean_ui_colours(&mut self.ui);
        Some(self)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub font_family: String,
    pub font_size: u16,
    pub background: String,
    pub foreground: String,
    pub cursor: String,
    pub selection: String,
    pub scrollback: u32,
    pub copy_on_select: bool,
    pub line_delay_ms: u32,
    pub validation_mode: ValidationMode,
    /// 0 disables auto-lock.
    pub auto_lock_minutes: u32,
    pub confirm_multiline_paste: bool,
    pub startup_action: StartupAction,
    /// Shell id from `pty::detect_shells`, e.g. `wsl:Ubuntu`. Empty = default shell.
    pub startup_shell: String,
    /// Session id for `StartupAction::Session`.
    pub startup_session: String,
    /// Workspace id for `StartupAction::Workspace`.
    pub startup_workspace: String,
    /// Shell used for new local tabs. Empty = first detected shell.
    pub default_shell: String,
    /// Panes to open at startup: 1, 2 (side by side) or 4 (2×2 grid).
    pub startup_panes: u8,
    /// Ask to review/edit every macro before it runs.
    pub review_all: bool,
    /// New macros start with "Edit the whole command before run" ticked.
    pub new_macro_review: bool,
    /// Run sessions' startup commands after connecting.
    pub startup_macros_enabled: bool,
    /// Developer mode: a rail button turns a pasted command into a button or a startup action.
    pub dev_mode: bool,
    /// How long to wait for a ready prompt before skipping startup commands.
    pub startup_timeout_ms: u32,
    pub macro_sort: MacroSort,
    /// Click once or twice on a macro/session name to run it.
    pub activation: Activation,
    /// Macro search also looks inside the commands (names and folders always).
    pub search_in_commands: bool,
    /// Blue/green/red command status dots on tabs.
    pub tab_status: bool,
    /// Guess status from prompts and error text when the shell sends no markers.
    pub tab_status_fallback: bool,
    /// Disconnect every terminal when the vault locks (manual or auto-lock).
    pub lock_disconnects: bool,
    /// Right-click in a terminal copies the selection, or pastes when nothing
    /// is selected (Shift+right-click shows the menu). Off: right-click shows
    /// the menu.
    pub right_click_paste: bool,
    /// Start a session log for every terminal, in `log_dir`.
    pub log_auto: bool,
    /// Folder for automatic session logs. Set only through the backend's folder
    /// dialog (settings_save keeps the stored value).
    pub log_dir: String,
    // ---- appearance and terminal (0.6)
    /// Name of the chosen theme (a built-in or one of `custom_themes`).
    pub theme_name: String,
    /// 16 ANSI colours (see TerminalTheme::palette). Empty = built-in.
    pub palette: Vec<String>,
    /// App accent colour. Empty = default blue.
    pub accent: String,
    /// Themes the user saved or imported.
    pub custom_themes: Vec<TerminalTheme>,
    /// The app's own colours from the theme (see UI_COLOUR_KEYS).
    pub ui_colors: BTreeMap<String, String>,
    /// Icon pack: "style", "line", "solid", "pixel", "tiles", "neon", "iso", "badges", "doodle" or "emoji".
    pub icon_pack: String,
    /// Pixel icons drawn as round dots.
    pub icon_dots: bool,
    /// Line icons drawn by hand (rough pencil lines).
    pub icon_hand_drawn: bool,
    /// Line thickness of line and sketch icons, in tenths of a pixel (8..=32).
    pub icon_weight: u8,
    pub cursor_style: CursorStyle,
    pub cursor_blink: bool,
    /// Line height in percent (100 = normal).
    pub line_height: u16,
    /// Raise the contrast of text that is hard to read on the background.
    pub min_contrast: bool,
    pub bell: Bell,
    /// Characters that end a word when double-clicking to select.
    pub word_separators: String,
    /// Ask before closing a tab that has more than one open session.
    pub confirm_close_tab: bool,
    // ---- interface (0.6.1)
    /// Interface zoom in percent (90..=150).
    pub ui_scale: u16,
    pub rail_labels: bool,
    /// "compact", "normal" or "wide".
    pub tab_width: String,
    /// Show a tab's close button only when hovering it.
    pub tab_close_on_hover: bool,
    // ---- look and motion (0.7.5)
    /// Interface style: "standard", "glass", "material", "fluent", "dot", "retro" or "minimal".
    pub ui_style: String,
    /// Animation style: "fluid", "bouncy", "slide", "subtle" or "off".
    pub animations: String,
    /// Glass style: how see-through the glass is, in percent (0..=90).
    pub glass_transparency: u8,
    /// Glass style: blur behind the glass, in pixels (0..=60).
    pub glass_blur: u8,
    /// How see-through the terminals are over their wallpaper, in percent (0..=90).
    pub glass_terminal: u8,
    // ---- wallpapers and fonts (0.8.0)
    /// Interface font ("" = the style's own).
    pub ui_font: String,
    /// App wallpaper: "style", "color", "image" or "desktop" (see-through window).
    pub wallpaper: String,
    pub wallpaper_color: String,
    /// Darken the wallpaper picture, in percent (0..=90).
    pub wallpaper_dim: u8,
    /// Blur the wallpaper picture, in pixels (0..=60).
    pub wallpaper_blur: u8,
    /// With the "desktop" wallpaper: "acrylic" (blurred) or "clear".
    pub desktop_effect: String,
    /// Terminal wallpaper: "style", "solid", "color", "image" or "through" (shows the app wallpaper).
    pub term_wallpaper: String,
    pub term_wallpaper_color: String,
    /// Blur the terminal wallpaper picture, in pixels (0..=60).
    pub term_wallpaper_blur: u8,
    /// Space around the text inside a terminal, in pixels.
    pub term_padding: u16,
    // ---- terminal text
    /// "300" light, "normal", "500" medium, "bold".
    pub font_weight: String,
    /// Extra pixels between characters.
    pub letter_spacing: u16,
    pub bold_is_bright: bool,
    /// Colour status words (up, down, error...) left in the default colour, like MobaXterm.
    pub highlight_keywords: bool,
    /// Cursor when the terminal isn't focused: outline, block, bar, underline, none.
    pub cursor_inactive: String,
    /// Mouse-wheel speed multiplier (1..=10).
    pub scroll_speed: u16,
    pub scroll_on_input: bool,
    pub tab_stop_width: u16,
    // ---- tabs and window
    /// "end" or "next" (right after the current tab).
    pub new_tab_position: String,
    /// Show the title a program sets (e.g. the current folder) on its tab.
    pub program_titles: bool,
    pub middle_click_close: bool,
    /// Ask before closing the window while sessions are open.
    pub confirm_quit: bool,
    /// Show a message when a command finishes in a tab you're not looking at.
    pub notify_background: bool,
    /// Notices when a security key is plugged in, removed, moved to WSL or
    /// back, or waits for a touch while signing in.
    pub key_notices: bool,
    /// Also show notices as system notifications while Siakap is in the background.
    pub system_notifications: bool,
    /// Windows: watch a key attached to WSL for touch requests (inside WSL, as root).
    pub touch_wsl: bool,
    /// The Key button (move a key to WSL): "auto" (only with usbipd-win and
    /// WSL installed), "always" or "never".
    pub key_button: String,
    /// The animation shown while an update installs: "random" or one of
    /// `update::ANIMATIONS`.
    pub update_animation: String,
    /// Serial consoles: pause after each line of a paste or macro (ms), and
    /// after each character (ms, 0 = off). Devices drop input sent too fast.
    pub serial_line_delay_ms: u32,
    pub serial_char_delay_ms: u32,
    /// Keyboard shortcuts changed by the user: action id -> keys such as
    /// "Ctrl+Shift+T" ("" = no shortcut). Actions not listed use their defaults.
    pub keybindings: BTreeMap<String, String>,
    pub start_maximized: bool,
    // ---- connections
    /// SSH keep-alive interval in seconds (0 = off).
    pub ssh_keepalive_secs: u32,
    pub ssh_connect_timeout_secs: u32,
    /// Reconnect a dropped SSH session automatically (up to 3 tries).
    pub auto_reconnect: bool,
    /// Pre-filled in the editor for new SSH sessions.
    pub default_ssh_user: String,
    pub default_ssh_port: u16,
    // ---- clipboard
    /// Drop the trailing line break when pasting a single line, so it isn't run.
    pub trim_paste_newline: bool,
    /// Remove spaces at the ends of copied lines.
    pub trim_copy_whitespace: bool,
    // ---- files and logs
    pub sftp_show_hidden: bool,
    pub log_timestamps: bool,
    // ---- security
    /// Lock when the window is minimised.
    pub lock_on_minimize: bool,
    // ---- sound, skin, screensaver, splash (0.7)
    /// Chime when a command finishes.
    pub sound_chime: bool,
    /// Only chime for commands that ran at least this long (seconds; 0 = every command).
    pub chime_min_secs: u32,
    /// Soft sounds for clicks, Enter, tabs opening and closing, errors.
    pub sound_ui: bool,
    /// 0..=100.
    pub sound_volume: u16,
    /// Colour the whole app (panels, tabs, menus) from the theme, not just terminals.
    pub app_skin: bool,
    /// Colour the window's icon to match the theme.
    pub theme_icon: bool,
    /// Minutes without input before the screensaver (0 = off).
    pub screensaver_minutes: u32,
    /// Welcome splash when Siakap starts.
    pub splash: bool,
    // ---- layout (0.13.0)
    /// SSH / SERIAL badge on tabs.
    pub tab_badges: bool,
    /// Connection bar under an SSH terminal (user@host and cipher).
    pub status_bar: bool,
    /// Settings categories: "left" or "top".
    pub settings_menu: String,
    /// Tab strip: "top", "bottom", "left" or "right".
    pub tabs_position: String,
    /// Rail and side panel: "left" or "right".
    pub side_panel: String,
    // ---- companion (0.14)
    /// Kapi, the pixel siakap in a bowl on the rail.
    pub companion: bool,
    /// Kapi still moves but only speaks for a changed host key or a key touch.
    pub companion_quiet: bool,
    /// "siakap", "cat" or "dog".
    pub companion_pet: String,
    /// Kapi keeps moving when Windows or Siakap animations are turned off.
    pub companion_motion: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            font_family: "Cascadia Mono, Consolas, monospace".into(),
            font_size: 14,
            background: "#11151c".into(),
            foreground: "#d8dee9".into(),
            cursor: "#88c0d0".into(),
            selection: "#3b4252".into(),
            scrollback: 10_000,
            copy_on_select: false,
            line_delay_ms: 100,
            validation_mode: ValidationMode::Safe,
            auto_lock_minutes: 15,
            confirm_multiline_paste: true,
            startup_action: StartupAction::Shell,
            startup_shell: String::new(),
            startup_session: String::new(),
            startup_workspace: String::new(),
            default_shell: String::new(),
            startup_panes: 1,
            review_all: false,
            new_macro_review: false,
            startup_macros_enabled: true,
            dev_mode: false,
            startup_timeout_ms: 10_000,
            macro_sort: MacroSort::Manual,
            activation: Activation::Single,
            search_in_commands: true,
            tab_status: true,
            tab_status_fallback: true,
            lock_disconnects: false,
            right_click_paste: true,
            log_auto: false,
            log_dir: String::new(),
            theme_name: "Siakap Dark".into(),
            palette: Vec::new(),
            accent: String::new(),
            custom_themes: Vec::new(),
            ui_colors: BTreeMap::new(),
            icon_pack: "style".into(),
            icon_weight: 18,
            icon_dots: false,
            icon_hand_drawn: false,
            cursor_style: CursorStyle::Block,
            cursor_blink: true,
            line_height: 100,
            min_contrast: false,
            bell: Bell::Flash,
            word_separators: " ()[]{}',\"`".into(),
            confirm_close_tab: true,
            ui_scale: 100,
            rail_labels: true,
            tab_width: "normal".into(),
            tab_close_on_hover: false,
            ui_style: "standard".into(),
            animations: "fluid".into(),
            glass_transparency: 42,
            glass_blur: 30,
            glass_terminal: 30,
            ui_font: String::new(),
            wallpaper: "style".into(),
            wallpaper_color: "#1b2233".into(),
            wallpaper_dim: 30,
            wallpaper_blur: 0,
            desktop_effect: "acrylic".into(),
            term_wallpaper: "style".into(),
            term_wallpaper_color: "#101820".into(),
            term_wallpaper_blur: 0,
            term_padding: 6,
            font_weight: "normal".into(),
            letter_spacing: 0,
            bold_is_bright: true,
            highlight_keywords: true,
            cursor_inactive: "outline".into(),
            scroll_speed: 1,
            scroll_on_input: true,
            tab_stop_width: 8,
            new_tab_position: "end".into(),
            program_titles: false,
            middle_click_close: true,
            confirm_quit: true,
            notify_background: true,
            key_notices: true,
            system_notifications: true,
            touch_wsl: true,
            key_button: "auto".into(),
            update_animation: "random".into(),
            serial_line_delay_ms: 25,
            serial_char_delay_ms: 0,
            keybindings: BTreeMap::new(),
            start_maximized: false,
            ssh_keepalive_secs: 30,
            ssh_connect_timeout_secs: 20,
            auto_reconnect: false,
            default_ssh_user: String::new(),
            default_ssh_port: 22,
            trim_paste_newline: true,
            trim_copy_whitespace: true,
            sftp_show_hidden: true,
            log_timestamps: false,
            lock_on_minimize: false,
            sound_chime: true,
            chime_min_secs: 5,
            sound_ui: true,
            sound_volume: 40,
            app_skin: true,
            theme_icon: true,
            screensaver_minutes: 10,
            splash: true,
            tab_badges: true,
            status_bar: true,
            settings_menu: "left".into(),
            tabs_position: "top".into(),
            side_panel: "left".into(),
            companion: true,
            companion_quiet: false,
            companion_pet: "siakap".into(),
            companion_motion: false,
        }
    }
}

impl Settings {
    /// Clamp values to sane ranges so a bad import can't wedge the UI.
    pub fn sanitized(mut self) -> Self {
        self.startup_timeout_ms = self.startup_timeout_ms.clamp(1000, 60_000);
        if !matches!(self.startup_panes, 1 | 2 | 4) {
            self.startup_panes = 1;
        }
        for id in [&mut self.startup_shell, &mut self.startup_session, &mut self.startup_workspace, &mut self.default_shell] {
            if id.len() > 200 || id.chars().any(char::is_control) {
                id.clear();
            }
        }
        self.font_size = self.font_size.clamp(6, 48);
        self.scrollback = self.scrollback.min(200_000);
        self.line_delay_ms = self.line_delay_ms.min(60_000);
        self.auto_lock_minutes = self.auto_lock_minutes.min(24 * 60);
        for c in [&mut self.background, &mut self.foreground, &mut self.cursor, &mut self.selection] {
            if !is_hex_colour(c) {
                *c = String::new();
            }
        }
        let d = Settings::default();
        if self.background.is_empty() {
            self.background = d.background.clone();
        }
        if self.foreground.is_empty() {
            self.foreground = d.foreground.clone();
        }
        if self.cursor.is_empty() {
            self.cursor = d.cursor.clone();
        }
        if self.selection.is_empty() {
            self.selection = d.selection;
        }
        self.theme_name = self.theme_name.chars().filter(|c| !c.is_control()).take(60).collect();
        if self.palette.len() != 16 || !self.palette.iter().all(|c| is_hex_colour(c)) {
            self.palette.clear();
        }
        if !is_hex_colour(&self.accent) {
            self.accent.clear();
        }
        let mut seen = std::collections::HashSet::new();
        self.custom_themes = std::mem::take(&mut self.custom_themes)
            .into_iter()
            .filter_map(TerminalTheme::sanitized)
            .filter(|t| seen.insert(t.name.to_lowercase()))
            .take(100)
            .collect();
        self.line_height = self.line_height.clamp(100, 200);
        self.ui_scale = self.ui_scale.clamp(80, 150);
        self.sound_volume = self.sound_volume.min(100);
        self.glass_transparency = self.glass_transparency.min(90);
        self.glass_blur = self.glass_blur.min(60);
        self.glass_terminal = self.glass_terminal.min(90);
        self.wallpaper_dim = self.wallpaper_dim.min(90);
        self.wallpaper_blur = self.wallpaper_blur.min(60);
        self.term_wallpaper_blur = self.term_wallpaper_blur.min(60);
        self.ui_font.retain(|c| !c.is_control() && !matches!(c, ';' | '{' | '}' | '<' | '>' | '\\' | '"'));
        truncate_utf8_bytes(&mut self.ui_font, 200);
        let colour = |v: &mut String, default: &str| {
            let ok = v.len() == 7 && v.starts_with('#') && v[1..].chars().all(|c| c.is_ascii_hexdigit());
            if !ok {
                *v = default.into();
            }
        };
        colour(&mut self.wallpaper_color, "#1b2233");
        colour(&mut self.term_wallpaper_color, "#101820");
        self.chime_min_secs = self.chime_min_secs.min(3600);
        self.screensaver_minutes = self.screensaver_minutes.min(240);
        self.term_padding = self.term_padding.min(32);
        self.letter_spacing = self.letter_spacing.min(8);
        self.scroll_speed = self.scroll_speed.clamp(1, 10);
        self.tab_stop_width = self.tab_stop_width.clamp(1, 16);
        self.ssh_keepalive_secs = self.ssh_keepalive_secs.min(3600);
        self.ssh_connect_timeout_secs = self.ssh_connect_timeout_secs.clamp(3, 120);
        if self.default_ssh_port == 0 {
            self.default_ssh_port = 22;
        }
        self.default_ssh_user = self.default_ssh_user.chars().filter(|c| !c.is_control()).take(64).collect();
        let pick = |v: &mut String, allowed: &[&str], default: &str| {
            if !allowed.contains(&v.as_str()) {
                *v = default.into();
            }
        };
        pick(&mut self.tab_width, &["compact", "normal", "wide"], "normal");
        pick(&mut self.settings_menu, &["left", "top"], "left");
        pick(&mut self.tabs_position, &["top", "bottom", "left", "right"], "top");
        pick(&mut self.side_panel, &["left", "right"], "left");
        pick(&mut self.companion_pet, &["siakap", "cat", "dog"], "siakap");
        pick(&mut self.ui_style, &["standard", "glass", "material", "fluent", "dot", "retro", "minimal"], "standard");
        pick(&mut self.animations, &["fluid", "bouncy", "slide", "subtle", "off"], "fluid");
        pick(&mut self.wallpaper, &["style", "color", "image", "desktop"], "style");
        pick(&mut self.desktop_effect, &["acrylic", "clear"], "acrylic");
        clean_ui_colours(&mut self.ui_colors);
        // 0.8.1 had thickness variants as packs; they became the slider.
        match self.icon_pack.as_str() {
            "bold" => (self.icon_pack, self.icon_weight) = ("line".into(), 24),
            "thin" => (self.icon_pack, self.icon_weight) = ("line".into(), 12),
            "outline" | "sharp" | "duotone" => self.icon_pack = "line".into(),
            // 0.8.2's Dot matrix and Sketch packs became options of Pixel and Line.
            "dot" => (self.icon_pack, self.icon_dots) = ("pixel".into(), true),
            "sketch" => (self.icon_pack, self.icon_hand_drawn) = ("line".into(), true),
            _ => {}
        }
        if self.icon_weight == 0 {
            self.icon_weight = 18;
        }
        self.icon_weight = self.icon_weight.clamp(8, 32);
        pick(
            &mut self.icon_pack,
            &["style", "line", "solid", "pixel", "tiles", "neon", "iso", "badges", "doodle", "emoji"],
            "style",
        );
        pick(&mut self.term_wallpaper, &["style", "solid", "color", "image", "through"], "style");
        pick(&mut self.font_weight, &["300", "normal", "500", "bold"], "normal");
        pick(&mut self.cursor_inactive, &["outline", "block", "bar", "underline", "none"], "outline");
        pick(&mut self.new_tab_position, &["end", "next"], "end");
        self.serial_line_delay_ms = self.serial_line_delay_ms.min(1000);
        self.serial_char_delay_ms = self.serial_char_delay_ms.min(100);
        self.keybindings.retain(|id, keys| {
            id.len() <= 24
                && id.bytes().all(|b| b.is_ascii_alphabetic())
                && keys.len() <= 40
                && keys.chars().all(|c| c.is_ascii_graphic())
        });
        while self.keybindings.len() > 64 {
            let last = self.keybindings.keys().next_back().cloned();
            if let Some(k) = last {
                self.keybindings.remove(&k);
            }
        }
        if self.update_animation != "random" && !crate::update::is_animation(&self.update_animation) {
            self.update_animation = "random".into();
        }
        self.word_separators = self.word_separators.chars().filter(|c| !c.is_control()).take(64).collect();
        self.font_family.retain(|c| !c.is_control() && !matches!(c, ';' | '{' | '}' | '<' | '>'));
        truncate_utf8_bytes(&mut self.font_family, 200);
        if self.font_family.trim().is_empty() {
            self.font_family = d.font_family;
        }
        self
    }
}

// Preserve the existing byte limit without splitting a UTF-8 code point.
fn truncate_utf8_bytes(value: &mut String, limit: usize) {
    let mut end = value.len().min(limit);
    while !value.is_char_boundary(end) {
        end -= 1;
    }
    value.truncate(end);
}

fn is_hex_colour(s: &str) -> bool {
    let b = s.as_bytes();
    (b.len() == 7 || b.len() == 4) && b[0] == b'#' && b[1..].iter().all(u8::is_ascii_hexdigit)
}

/// A bounded split tree containing only saved session references.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum WorkspaceNode {
    Leaf {
        session: Option<String>,
        /// The shell a local pane ran (for example `wsl:Ubuntu`), when it wasn't a saved session.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        shell: Option<String>,
    },
    Split { dir: String, ratio: f64, a: Box<WorkspaceNode>, b: Box<WorkspaceNode> },
}

impl WorkspaceNode {
    pub fn validate(&self, depth: usize) -> Result<usize> {
        if depth > 3 {
            return Err(CoreError::invalid("Workspace is too deeply split."));
        }
        match self {
            Self::Leaf { session, shell } => {
                if session.as_ref().is_some_and(|s| s.is_empty() || s.len() > 128 || s.chars().any(char::is_control)) {
                    return Err(CoreError::invalid("Invalid workspace session reference."));
                }
                // A shell id is a name like pwsh, cmd or wsl:<distro>, never a command line.
                if shell.as_ref().is_some_and(|s| s.is_empty() || s.len() > 64 || !s.chars().all(|c| c.is_ascii_alphanumeric() || "._-: ".contains(c))) {
                    return Err(CoreError::invalid("Invalid workspace shell."));
                }
                Ok(1)
            }
            Self::Split { dir, ratio, a, b } => {
                if !matches!(dir.as_str(), "h" | "v") || !(0.1..=0.9).contains(ratio) {
                    return Err(CoreError::invalid("Invalid workspace split."));
                }
                let count = a.validate(depth + 1)? + b.validate(depth + 1)?;
                if count > 4 {
                    return Err(CoreError::invalid("A workspace holds at most four panes."));
                }
                Ok(count)
            }
        }
    }
}

/// A saved desktop: its tabs, each a split tree of session references.
/// Opening it makes a desktop with that name and connects every pane.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Workspace {
    pub id: String,
    pub name: String,
    /// The first tab (kept for workspaces saved before `tabs`).
    pub root: WorkspaceNode,
    /// Every tab, `root` first. Empty in older saves: then just `root`.
    #[serde(default)]
    pub tabs: Vec<WorkspaceNode>,
}

pub const MAX_WORKSPACE_TABS: usize = 16;

/// Everything stored (encrypted) in the vault.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct VaultData {
    pub workspaces: Vec<Workspace>,
    pub sessions: Vec<Session>,
    pub folders: Vec<String>,
    pub macro_folders: Vec<String>,
    pub macros: Vec<Macro>,
    pub known_hosts: Vec<KnownHost>,
    pub settings: Settings,
    /// Session id → secret.
    pub secrets: BTreeMap<String, SessionSecret>,
    /// Created without a master password: the key exists only in the
    /// Windows-protected `remember.json`. Lets the user set a password
    /// later without knowing the random one.
    pub passwordless: bool,
    /// A GitHub access token for updates while the repository is private.
    /// Only ever sent to api.github.com; never shown to the web view.
    pub github_token: Option<String>,
    /// In-house plugins: JavaScript run in the app with full access. Only the
    /// admin can turn them on (`plugins_on`); never changed through settings.
    pub plugins: Vec<Plugin>,
    pub plugins_on: bool,
    /// Repositories that list plugins (Settings → Plugins → Sources).
    pub plugin_sources: Vec<crate::plugin_market::PluginSource>,
}

/// One plugin. `code` runs as a classic script in the app window.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Plugin {
    pub id: String,
    pub name: String,
    pub code: String,
    pub enabled: bool,
    /// Signed plugins (installed from a `.siakap-plugin` file) run without the
    /// admin switch; these four come from the file and are what was signed.
    pub version: String,
    pub author: String,
    pub description: String,
    pub signature: String,
    /// "full": runs in the app window with full access (admin-pasted, or signed
    /// by a trusted key). Empty: limited, runs in a sandboxed frame.
    pub grant: String,
    /// Installed from a file by the user, after the full-access warning.
    pub from_file: bool,
}

impl Plugin {
    pub fn full(&self) -> bool {
        self.grant == crate::plugin_sign::GRANT_FULL
    }
    /// Signed by a trusted key, and unchanged since.
    pub fn signed_by(&self, keys: &[[u8; 32]]) -> bool {
        !self.signature.is_empty() && crate::plugin_sign::verify(&self.as_signed(), keys).is_ok()
    }
    pub fn as_signed(&self) -> crate::plugin_sign::SignedPlugin {
        crate::plugin_sign::SignedPlugin {
            format: 1,
            name: self.name.clone(),
            version: self.version.clone(),
            author: self.author.clone(),
            description: self.description.clone(),
            grant: self.grant.clone(),
            code: self.code.clone(),
            signature: self.signature.clone(),
        }
    }
}

pub const MAX_PLUGINS: usize = 64;
pub const MAX_PLUGIN_CODE: usize = 512 * 1024;

impl VaultData {
    pub fn redacted_sessions(&self) -> Vec<RedactedSession> {
        self.sessions
            .iter()
            .map(|s| RedactedSession {
                session: s.clone(),
                has_password: self
                    .secrets
                    .get(&s.id)
                    .is_some_and(|x| x.password.as_deref().is_some_and(|p| !p.is_empty())),
            })
            .collect()
    }

    /// Delete sessions by id, with everything that points at them: their saved
    /// passwords, other sessions' jump host, and the startup settings. Returns
    /// how many were deleted.
    pub fn delete_sessions(&mut self, ids: &std::collections::HashSet<String>) -> usize {
        let before = self.sessions.len();
        self.sessions.retain(|s| !ids.contains(&s.id));
        for id in ids {
            self.secrets.remove(id);
        }
        for s in self.sessions.iter_mut() {
            if s.jump_session.as_ref().is_some_and(|j| ids.contains(j)) {
                s.jump_session = None;
            }
        }
        if ids.contains(&self.settings.startup_session) {
            self.settings.startup_session.clear();
            if self.settings.startup_action == StartupAction::Session {
                self.settings.startup_action = StartupAction::Shell;
            }
        }
        if self.settings.default_shell.strip_prefix("session:").is_some_and(|id| ids.contains(id)) {
            self.settings.default_shell.clear();
        }
        before - self.sessions.len()
    }

    /// Turn "edit the whole command before run" on or off for every macro in
    /// `folder` and its subfolders ("" = all). Returns how many changed.
    pub fn set_macro_review(&mut self, folder: &str, review: bool) -> usize {
        let mut n = 0;
        for m in self.macros.iter_mut().filter(|m| in_folder(&m.folder, folder)) {
            if m.edit_before_run != review {
                m.edit_before_run = review;
                n += 1;
            }
        }
        n
    }

    /// Delete macros by id, and clear sessions' post-connect macro pointing at them.
    pub fn delete_macros(&mut self, ids: &std::collections::HashSet<String>) -> usize {
        let before = self.macros.len();
        self.macros.retain(|m| !ids.contains(&m.id));
        for s in self.sessions.iter_mut() {
            if s.post_connect_macro.as_ref().is_some_and(|m| ids.contains(m)) {
                s.post_connect_macro = None;
            }
        }
        before - self.macros.len()
    }
}

/// Is `folder` the folder `path` or inside it? ("" = everything.)
pub fn in_folder(folder: &str, path: &str) -> bool {
    path.is_empty() || folder == path || folder.starts_with(&format!("{path}/"))
}

/// Normalise a folder path: accepts `/` or `\` separators, trims segments,
/// drops empty ones, rejects `.`/`..`, control characters, over-long names and
/// more than [`MAX_FOLDER_DEPTH`] levels. The root folder is `""`.
pub fn normalize_folder(input: &str) -> Result<String> {
    if input.chars().any(char::is_control) {
        return Err(CoreError::invalid("Folder names cannot contain control characters."));
    }
    let mut parts: Vec<&str> = Vec::new();
    for seg in input.split(['/', '\\']) {
        let seg = seg.trim();
        if seg.is_empty() {
            continue;
        }
        if seg == "." || seg == ".." {
            return Err(CoreError::invalid("Folder names cannot be '.' or '..'."));
        }
        if seg.chars().any(char::is_control) {
            return Err(CoreError::invalid("Folder names cannot contain control characters."));
        }
        if seg.chars().count() > MAX_SEGMENT_LEN {
            return Err(CoreError::invalid(format!("Folder names are limited to {MAX_SEGMENT_LEN} characters.")));
        }
        parts.push(seg);
    }
    if parts.len() > MAX_FOLDER_DEPTH {
        return Err(CoreError::invalid(format!("Folders can be nested at most {MAX_FOLDER_DEPTH} levels deep.")));
    }
    Ok(parts.join("/"))
}

/// Validate a free-text name (session or macro).
pub fn validate_name(name: &str) -> Result<String> {
    let n = name.trim();
    if n.is_empty() {
        return Err(CoreError::invalid("A name is required."));
    }
    if n.chars().any(char::is_control) {
        return Err(CoreError::invalid("Names cannot contain control characters."));
    }
    if n.chars().count() > 128 {
        return Err(CoreError::invalid("Names are limited to 128 characters."));
    }
    Ok(n.to_string())
}

/// Validate a hostname / IP literal for SSH.
pub fn validate_host(host: &str) -> Result<String> {
    let h = host.trim();
    if h.is_empty() || h.len() > 253 {
        return Err(CoreError::invalid("A host name is required (at most 253 characters)."));
    }
    let ok = h.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ':' | '[' | ']' | '%'));
    if !ok || h.starts_with('-') {
        return Err(CoreError::invalid("The host name contains invalid characters."));
    }
    Ok(h.trim_start_matches('[').trim_end_matches(']').to_string())
}

/// Validate an SSH user name.
pub fn validate_user(user: &str) -> Result<String> {
    let u = user.trim();
    if u.is_empty() || u.len() > 64 {
        return Err(CoreError::invalid("A user name is required (at most 64 characters)."));
    }
    if u.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err(CoreError::invalid("The user name contains invalid characters."));
    }
    Ok(u.to_string())
}

pub fn new_id() -> String {
    use rand::RngCore;
    let mut b = [0u8; 12];
    rand::rngs::OsRng.fill_bytes(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}

pub fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

#[cfg(test)]
mod tests {
    #[test]
    fn workspace_defaults_and_bounds() {
        let old: VaultData = serde_json::from_str("{}").unwrap();
        assert!(old.workspaces.is_empty());
        let leaf = WorkspaceNode::Leaf { session: Some("saved-id".into()), shell: None };
        let wsl: WorkspaceNode = serde_json::from_str(r#"{"type":"leaf","session":null,"shell":"wsl:Ubuntu-22.04"}"#).unwrap();
        assert_eq!(wsl.validate(0).unwrap(), 1);
        let old: WorkspaceNode = serde_json::from_str(r#"{"type":"leaf","session":null}"#).unwrap();
        assert_eq!(old.validate(0).unwrap(), 1);
        for bad in ["wsl:Ubuntu;rm -rf /", "a\nb", ""] {
            let n = WorkspaceNode::Leaf { session: None, shell: Some(bad.into()) };
            assert!(n.validate(0).is_err(), "{bad}");
        }
        let split =
            WorkspaceNode::Split { dir: "h".into(), ratio: 0.5, a: Box::new(leaf.clone()), b: Box::new(leaf.clone()) };
        assert_eq!(split.validate(0).unwrap(), 2);
        let invalid =
            WorkspaceNode::Split { dir: "h".into(), ratio: 1.0, a: Box::new(leaf.clone()), b: Box::new(leaf) };
        assert!(invalid.validate(0).is_err());
    }

    #[test]
    fn deleting_sessions_cleans_up_what_points_at_them() {
        use std::collections::HashSet;
        let mut d = VaultData::default();
        for (id, folder) in [("a", "Prod/Web"), ("b", "Prod"), ("c", "Lab")] {
            d.sessions.push(Session { id: id.into(), name: id.into(), folder: folder.into(), ..Default::default() });
            d.secrets.insert(id.into(), SessionSecret { password: Some("pw".into()) });
        }
        d.sessions[2].jump_session = Some("b".into());
        d.settings.startup_action = StartupAction::Session;
        d.settings.startup_session = "a".into();
        d.settings.default_shell = "session:b".into();
        let prod: HashSet<String> =
            d.sessions.iter().filter(|s| in_folder(&s.folder, "Prod")).map(|s| s.id.clone()).collect();
        assert_eq!(d.delete_sessions(&prod), 2);
        assert_eq!(d.sessions.len(), 1);
        assert!(!d.secrets.contains_key("a") && !d.secrets.contains_key("b") && d.secrets.contains_key("c"));
        assert_eq!(d.sessions[0].jump_session, None, "jump host pointed at a deleted session");
        assert_eq!(d.settings.startup_action, StartupAction::Shell);
        assert!(d.settings.startup_session.is_empty() && d.settings.default_shell.is_empty());
    }

    #[test]
    fn deleting_macros_clears_post_connect_and_folder_matching_is_exact() {
        use std::collections::HashSet;
        let mut d = VaultData::default();
        d.macros.push(Macro {
            id: "m1".into(),
            name: "x".into(),
            folder: "NCP".into(),
            script: "ls".into(),
            ..Default::default()
        });
        d.macros.push(Macro {
            id: "m2".into(),
            name: "y".into(),
            folder: "NCP/NV".into(),
            script: "pwd".into(),
            ..Default::default()
        });
        d.macros.push(Macro {
            id: "m3".into(),
            name: "z".into(),
            folder: "NCPX".into(),
            script: "id".into(),
            ..Default::default()
        });
        d.sessions.push(Session { id: "s".into(), post_connect_macro: Some("m2".into()), ..Default::default() });
        let ids: HashSet<String> =
            d.macros.iter().filter(|m| in_folder(&m.folder, "NCP")).map(|m| m.id.clone()).collect();
        assert_eq!(ids.len(), 2, "NCPX is a different folder");
        assert_eq!(d.delete_macros(&ids), 2);
        assert_eq!(d.macros[0].id, "m3");
        assert_eq!(d.sessions[0].post_connect_macro, None);
        assert!(in_folder("anything", ""));
        // Edit-before-run for a folder (and below) only.
        let mut d = VaultData::default();
        for (id, f, r) in [("a", "NCP", true), ("b", "NCP/NV", true), ("c", "NCPX", true), ("d", "NCP", false)] {
            d.macros.push(Macro {
                id: id.into(),
                name: id.into(),
                folder: f.into(),
                script: id.into(),
                edit_before_run: r,
                ..Default::default()
            });
        }
        assert_eq!(d.set_macro_review("NCP", false), 2, "d was already off; NCPX is another folder");
        assert!(d.macros.iter().find(|m| m.id == "c").unwrap().edit_before_run);
        assert_eq!(d.set_macro_review("", false), 1);
        assert_eq!(d.set_macro_review("", true), 4);
    }

    use super::*;

    #[test]
    fn folder_normalisation() {
        assert_eq!(normalize_folder("").unwrap(), "");
        assert_eq!(normalize_folder("  /  ").unwrap(), "");
        assert_eq!(normalize_folder("Prod").unwrap(), "Prod");
        assert_eq!(normalize_folder("/Prod//Web/ ").unwrap(), "Prod/Web");
        assert_eq!(normalize_folder("Prod\\Web\\db 1").unwrap(), "Prod/Web/db 1");
        assert_eq!(normalize_folder(" a / b ").unwrap(), "a/b");
    }

    #[test]
    fn folder_rejects_dots_and_controls() {
        assert!(normalize_folder("a/../b").is_err());
        assert!(normalize_folder("./a").is_err());
        assert!(normalize_folder("..").is_err());
        assert!(normalize_folder("a/b\u{0}c").is_err());
        assert!(normalize_folder("a/\nb").is_err());
        // "..." is a legitimate name
        assert_eq!(normalize_folder("a/...").unwrap(), "a/...");
    }

    #[test]
    fn folder_depth_limit() {
        let ok = (0..16).map(|i| format!("f{i}")).collect::<Vec<_>>().join("/");
        assert_eq!(normalize_folder(&ok).unwrap(), ok);
        let too_deep = (0..17).map(|i| format!("f{i}")).collect::<Vec<_>>().join("/");
        assert!(normalize_folder(&too_deep).is_err());
        assert!(normalize_folder(&"x".repeat(65)).is_err());
    }

    #[test]
    fn redaction_never_exposes_password() {
        let mut d = VaultData::default();
        d.sessions.push(Session { id: "s1".into(), name: "a".into(), ..Default::default() });
        d.sessions.push(Session { id: "s2".into(), name: "b".into(), ..Default::default() });
        d.secrets.insert("s1".into(), SessionSecret { password: Some("hunter2".into()) });
        let r = d.redacted_sessions();
        assert!(r[0].has_password);
        assert!(!r[1].has_password);
        let json = serde_json::to_string(&r).unwrap();
        assert!(!json.contains("hunter2"));
        assert!(json.contains("\"hasPassword\":true"));
    }

    #[test]
    fn host_and_user_validation() {
        assert_eq!(validate_host(" example.com ").unwrap(), "example.com");
        assert_eq!(validate_host("[::1]").unwrap(), "::1");
        assert!(validate_host("-oProxyCommand=x").is_err());
        assert!(validate_host("a b").is_err());
        assert!(validate_user("root").is_ok());
        assert!(validate_user("ro ot").is_err());
    }

    #[test]
    fn settings_sanitized() {
        let s = Settings { font_size: 200, background: "red;x".into(), ..Default::default() }.sanitized();
        assert_eq!(s.font_size, 48);
        assert_eq!(s.background, Settings::default().background);
        let s =
            Settings { default_shell: "wsl:Ubuntu\n".into(), startup_shell: "wsl:Debian".into(), ..Default::default() }
                .sanitized();
        assert_eq!(s.default_shell, "");
        assert_eq!(s.startup_shell, "wsl:Debian");
        assert_eq!(Settings { startup_panes: 3, ..Default::default() }.sanitized().startup_panes, 1);
        assert_eq!(clean_warning("  Careful\u{7}!  ", "loud"), ("Careful!".into(), "caution".into()));
        assert_eq!(clean_warning("   ", "danger"), (String::new(), String::new()));
        assert_eq!(clean_warning(&"x".repeat(400), "danger").0.len(), 300);
        assert_eq!(Settings { startup_panes: 4, ..Default::default() }.sanitized().startup_panes, 4);
        let l = Settings { tabs_position: "diagonal".into(), side_panel: "top".into(), settings_menu: "right".into(), ..Default::default() }.sanitized();
        assert_eq!((l.tabs_position.as_str(), l.side_panel.as_str(), l.settings_menu.as_str()), ("top", "left", "left"));
        let p = Settings { companion_pet: "dragon".into(), ..Default::default() }.sanitized();
        assert_eq!(p.companion_pet, "siakap");
        let mut kb = BTreeMap::new();
        kb.insert("newTab".to_string(), "Alt+T".to_string());
        kb.insert("zoomIn".to_string(), String::new());
        kb.insert("bad id!".to_string(), "Ctrl+X".to_string());
        kb.insert("find".to_string(), "Ctrl+\u{7}".to_string());
        let k = Settings { keybindings: kb, ..Default::default() }.sanitized().keybindings;
        assert_eq!(k.keys().map(String::as_str).collect::<Vec<_>>(), ["newTab", "zoomIn"]);
        assert_eq!(
            Settings { update_animation: "storm".into(), ..Default::default() }.sanitized().update_animation,
            "storm"
        );
        assert_eq!(
            Settings { update_animation: "nope".into(), ..Default::default() }.sanitized().update_animation,
            "random"
        );
    }

    #[test]
    fn font_names_are_truncated_at_utf8_boundaries() {
        for suffix in ["é", "界", "😀"] {
            let prefix = "x".repeat(199);
            let name = format!("{prefix}{suffix}more");
            let settings = Settings { ui_font: name.clone(), font_family: name, ..Default::default() }.sanitized();
            assert_eq!(settings.ui_font, prefix);
            assert_eq!(settings.font_family, prefix);
        }
        let name = "界".repeat(100);
        let settings = Settings { ui_font: name.clone(), font_family: name, ..Default::default() }.sanitized();
        assert_eq!(settings.ui_font, "界".repeat(66));
        assert_eq!(settings.font_family, "界".repeat(66));
        let name = "x".repeat(200);
        let settings = Settings { ui_font: name.clone(), font_family: name.clone(), ..Default::default() }.sanitized();
        assert_eq!(settings.ui_font, name);
        assert_eq!(settings.font_family, name);
    }

    #[test]
    fn themes_and_terminal_options_are_sanitized() {
        let good = TerminalTheme {
            name: "  Mine  ".into(),
            background: "#000000".into(),
            foreground: "#ffffff".into(),
            cursor: "red".into(),
            selection: "#333".into(),
            palette: vec!["#111111".into(); 16],
            accent: "#12345g".into(),
            ui: [("panel", "#202020"), ("text", "url(x)"), ("evil", "#000000")]
                .into_iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
        };
        let t = good.clone().sanitized().unwrap();
        assert_eq!(t.name, "Mine");
        assert_eq!(t.ui.len(), 1, "only known app colours with valid values are kept");
        assert_eq!(t.ui["panel"], "#202020");
        let old = Settings { icon_pack: "bold".into(), ..Default::default() }.sanitized();
        assert_eq!((old.icon_pack.as_str(), old.icon_weight), ("line", 24), "old bold pack becomes a thick line");
        assert_eq!(Settings { icon_weight: 200, ..Default::default() }.sanitized().icon_weight, 32);
        let dot = Settings { icon_pack: "dot".into(), ..Default::default() }.sanitized();
        assert!(dot.icon_pack == "pixel" && dot.icon_dots, "the old Dot matrix pack becomes Pixel drawn as dots");
        let sk = Settings { icon_pack: "sketch".into(), ..Default::default() }.sanitized();
        assert!(sk.icon_pack == "line" && sk.icon_hand_drawn);
        assert_eq!(t.cursor, "", "invalid colours are dropped");
        assert_eq!(t.accent, "");
        assert_eq!(t.palette.len(), 16);
        let short = TerminalTheme { palette: vec!["#111111".into(); 15], ..good.clone() }.sanitized().unwrap();
        assert!(short.palette.is_empty(), "a palette must have exactly 16 colours");
        assert!(TerminalTheme { background: "javascript:".into(), ..good.clone() }.sanitized().is_none());
        assert!(TerminalTheme { name: " ".into(), ..good.clone() }.sanitized().is_none());

        let s = Settings {
            palette: vec!["#fff".into(); 3],
            accent: "url(x)".into(),
            custom_themes: vec![good.clone(), TerminalTheme { name: "mine".into(), ..good.clone() }],
            line_height: 900,
            word_separators: "ab\ncd".into(),
            ..Default::default()
        }
        .sanitized();
        assert!(s.palette.is_empty() && s.accent.is_empty());
        assert_eq!(s.custom_themes.len(), 1, "duplicate names (any case) are dropped");
        assert_eq!(s.line_height, 200);
        assert_eq!(s.word_separators, "abcd");
    }

    #[test]
    fn old_settings_without_startup_fields_still_load() {
        let s: Settings = serde_json::from_str(r#"{"fontSize": 13}"#).unwrap();
        assert_eq!(s.font_size, 13);
        assert_eq!(s.startup_action, StartupAction::Shell);
        let s: Settings = serde_json::from_str(r#"{"startupAction": "session", "startupSession": "abc"}"#).unwrap();
        assert_eq!(s.startup_action, StartupAction::Session);
    }
}

#[cfg(test)]
mod organization_tests {
    use super::*;

    #[test]
    fn old_session_defaults_and_metadata_roundtrip() {
        let mut s: Session = serde_json::from_str(r#"{"id":"old","name":"Old"}"#).unwrap();
        assert!(!s.favorite && s.tags.is_empty() && s.environment.is_empty() && s.color.is_empty());
        s.favorite = true;
        s.tags = vec![" Network ".into(), "network".into()];
        s.environment = "Production".into();
        s.color = "red".into();
        s.validate_organization().unwrap();
        assert_eq!(s.tags, vec!["Network".to_string()]);
        let restored: Session = serde_json::from_str(&serde_json::to_string(&s).unwrap()).unwrap();
        assert_eq!(restored, s);
        s.color = "invalid".into();
        assert!(s.validate_organization().is_err());
    }
}
