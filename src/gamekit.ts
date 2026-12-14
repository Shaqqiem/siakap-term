// Shared bits for the games: screen shake, hit-stop and flashes, and medals.
import { addCoins } from "./companion";
import { parseBook, win, type Medal } from "./medals";
import { decorativeMotionAllowed } from "./motion";
import { play } from "./sound";
import { h, modal, toast } from "./ui";

export type { Medal };
const KEY = "siakap.medals";

function book() {
  try {
    return parseBook(localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

/** Wins a medal once: saves it, pays its coins to Kapi and says so. */
export function award(game: string, list: Medal[], id: string) {
  const m = list.find((x) => x.id === id);
  const b = book();
  if (!m || !win(b, game, id, new Date().toISOString().slice(0, 10))) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    return; // not saved, so don't pay either
  }
  addCoins(m.coins);
  play("chime");
  toast(`Medal: ${m.name} · +${m.coins} coins for Kapi`, "ok");
}

export const medalCount = (game: string, list: Medal[]) => list.filter((m) => book()[game]?.[m.id]).length;

export function showMedals(game: string, list: Medal[]): Promise<void> {
  const won = book()[game] ?? {};
  return modal<void>(
    "Medals",
    (close) => {
      const ok = h("button", { class: "primary", onclick: () => close() }, "Close");
      const body = h(
        "div",
        { class: "tackle" },
        h("p", { class: "muted small" }, `${medalCount(game, list)} of ${list.length} won. Each one pays Kapi coins once.`),
        ...list.map((m) =>
          h(
            "div",
            { class: `tackle-row${won[m.id] ? " used" : ""}` },
            h("div", {}, h("div", { class: "fish-book-name" }, won[m.id] ? m.name : `${m.name} (locked)`), h("div", { class: "muted small" }, m.about)),
            h("span", { class: "muted small mono" }, won[m.id] ?? `${m.coins} coins`),
          ),
        ),
      );
      return { body, actions: [ok], focus: ok };
    },
    { dismissValue: undefined },
  );
}

/** Screen shake, hit-stop (a few frozen frames on a big hit) and full-screen flashes. */
export class Juice {
  shake = 0;
  stop = 0;
  flash = 0;
  flashCol = "#ffffff";
  kick(n: number) {
    if (decorativeMotionAllowed()) this.shake = Math.max(this.shake, n);
  }
  freeze(s: number) {
    this.stop = Math.max(this.stop, s);
  }
  blink(a: number, col = "#ffffff") {
    if (!decorativeMotionAllowed()) return;
    this.flash = Math.max(this.flash, a);
    this.flashCol = col;
  }
  /** The time the game should simulate this frame: none during hit-stop. */
  step(dt: number): number {
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.stop > 0) {
      this.stop -= dt;
      return 0;
    }
    return dt;
  }
  begin(g: CanvasRenderingContext2D) {
    g.save();
    if (this.shake > 0) g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
  }
  end(g: CanvasRenderingContext2D, W: number, H: number) {
    g.restore();
    if (this.flash > 0) {
      g.globalAlpha = Math.min(0.6, this.flash);
      g.fillStyle = this.flashCol;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
  }
}

/** Esc or P: the key games use to pause. */
export const isPauseKey = (e: KeyboardEvent) => e.code === "Escape" || e.code === "KeyP";
