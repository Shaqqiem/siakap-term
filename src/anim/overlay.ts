// A preview of an update animation over the app (Settings and the preview panel).
import { h } from "../ui";
import { UPDATE_ANIMATIONS, animById, play, type Player } from "./index";

export interface PreviewOptions {
  version: string;
  /** Pretend an install is running: progress follows a made-up curve with a pause. */
  simulateInstall?: boolean;
}

let open: (() => void) | null = null;

/** Show `id` in a preview; arrows step through all of them. */
export function previewAnimation(id: string, opts: PreviewOptions): void {
  open?.();
  let index = Math.max(0, UPDATE_ANIMATIONS.findIndex((a) => a.id === id));
  const canvas = h("canvas", { class: "anim-canvas" }) as HTMLCanvasElement;
  const caption = h("div", { class: "anim-caption" });
  const title = h("div", { class: "anim-title" });
  const count = h("span", { class: "muted small" });
  let player: Player | null = null;
  let started = 0;
  const fakeProgress = () => {
    // 0 -> 60 % in 4 s, a 1.5 s pause, then on to 100 % at 8 s.
    const s = (performance.now() - started) / 1000;
    const p = s < 4 ? (s / 4) * 0.6 : s < 5.5 ? 0.6 : Math.min(1, 0.6 + ((s - 5.5) / 2.5) * 0.4);
    return { done: s >= 8, prog: p };
  };
  const start = () => {
    player?.stop();
    const a = UPDATE_ANIMATIONS[index];
    title.textContent = a.name;
    count.textContent = `${index + 1} of ${UPDATE_ANIMATIONS.length}`;
    started = performance.now();
    player = play(canvas, a, {
      version: opts.version,
      loop: !opts.simulateInstall,
      progress: opts.simulateInstall ? fakeProgress : undefined,
      onCaption: (c) => (caption.textContent = c),
      onEnd: () => {
        if (opts.simulateInstall) caption.textContent = "(In a real update, the new Siakap window opens now.)";
      },
    });
  };
  const step = (d: number) => {
    index = (index + d + UPDATE_ANIMATIONS.length) % UPDATE_ANIMATIONS.length;
    start();
  };
  const close = () => {
    player?.stop();
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
    open = null;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), close());
    else if (e.key === "ArrowRight") (e.preventDefault(), step(1));
    else if (e.key === "ArrowLeft") (e.preventDefault(), step(-1));
  };
  const overlay = h(
    "div",
    { class: "anim-overlay", role: "dialog", "aria-label": "Update animation preview", onclick: (e: Event) => e.target === overlay && close() },
    h(
      "div",
      { class: "anim-card" },
      h("div", { class: "anim-head" }, title, count, h("button", { type: "button", class: "icon anim-x", title: "Close (Esc)", onclick: close }, "×")),
      h("div", { class: "anim-stage" }, canvas),
      caption,
      h(
        "div",
        { class: "anim-controls" },
        h("button", { type: "button", title: "Previous (←)", onclick: () => step(-1) }, "‹ Previous"),
        h("button", { type: "button", onclick: () => (player?.restart(0), (started = performance.now())) }, "Replay"),
        opts.simulateInstall ? null : h("button", { type: "button", onclick: () => player?.restart(animById(UPDATE_ANIMATIONS[index].id)!.L) }, "Skip to the catch"),
        h("button", { type: "button", title: "Next (→)", onclick: () => step(1) }, "Next ›"),
      ),
    ),
  );
  document.body.append(overlay);
  document.addEventListener("keydown", onKey, true);
  open = close;
  start();
}
