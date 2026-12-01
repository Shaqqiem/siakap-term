// The small window that shows an update animation while the installer runs.
// It belongs to a temporary copy of Siakap started just before the old one
// closed; it can only ask how the install is going and open the new Siakap.
import { invoke } from "@tauri-apps/api/core";
import { pickAnimation, play } from "./anim/index";

interface Info { anim: string; version: string }
interface Status { stage: "waiting" | "installing" | "done" | "failed"; elapsedMs: number; error: string | null }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function main() {
  const info = await invoke<Info>("updater_info");
  $("ver").textContent = `Updating to ${info.version}`;
  const anim = pickAnimation(info.anim);
  let status: Status = { stage: "waiting", elapsedMs: 0, error: null };
  let failed = false;
  let finishing = false;
  const finish = () => {
    if (finishing) return;
    finishing = true;
    void invoke("updater_finish");
  };
  const poll = async () => {
    try {
      status = await invoke<Status>("updater_status");
    } catch {
      /* keep the last answer */
    }
    if (status.stage === "failed" && !failed) {
      failed = true;
      $("note").classList.add("hidden");
      $("err").textContent = status.error ?? "The update couldn't be installed.";
      $("err").classList.remove("hidden");
      $("actions").classList.remove("hidden");
    }
    if (status.stage !== "done" && status.stage !== "failed") window.setTimeout(poll, 250);
  };
  void poll();
  // The installer reports no progress, so this is an honest estimate: it
  // creeps towards 95 % and only reaches 100 % when the installer has finished.
  const estimate = () => {
    if (status.stage === "done") return 1;
    if (status.stage === "waiting") return 0.02;
    return Math.min(0.95, 0.05 + 0.9 * (1 - Math.exp(-status.elapsedMs / 9000)));
  };
  play($<HTMLCanvasElement>("c"), anim, {
    version: info.version,
    progress: () => ({ done: status.stage === "done", prog: estimate() }),
    frozen: () => failed,
    onCaption: (c) => ($("cap").textContent = failed ? "The update didn't finish." : c),
    onEnd: finish,
  });
  $("open").addEventListener("click", finish);
  $("close").addEventListener("click", () => void invoke("updater_close"));
}

void main().catch((e) => {
  $("cap").textContent = String(e);
});
