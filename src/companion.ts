// Kapi, the companion: a pixel siakap in a bowl on the rail that reacts to what
// happens in Siakap. It only ever gets event types (a command finished, a
// connection dropped); never terminal text, server names, commands or keys.
// No network, nothing logged. Its few numbers live in this PC's local storage.
import { decorativeMotionAllowed } from "./motion";
import { specialDay } from "./eggs";
import { COLOURS, FISH, GOLD, paintCrown } from "./screensaver";
import { buy, care, cleanName, cleanRun, coinsFor, dailyCoins, dayNumber, eat, feed, festivals, growth, isRoyal, neediest, NEEDS, parseSave, SHOP, STAGES, stageOf, tick, type Festival, type KapiSave, type Need, type Unlock } from "./kapistate";
import { h, isModalOpen } from "./ui";
import { CAT, CAT_COLOURS, DOG, DOG_COLOURS, type Pose } from "./pets";

export type Pet = "siakap" | "cat" | "dog";
const STAGE_NAMES: Record<Pet, string[]> = {
  siakap: ["fry", "juvenile", "big siakap"],
  cat: ["kitten", "young cat", "big cat"],
  dog: ["puppy", "young dog", "big dog"],
};
/** The few lines that differ between a fish, a cat and a dog. */
const PET_LINES: Record<Pet, { fail: string[]; siakap: string; late: string; gold: string }> = {
  siakap: { fail: ["Blub... that one failed.", "Hmm. Try again?"], siakap: "That's... a cousin. Let it go.", late: "Sudah lewat ni. Headlamp on.", gold: "Key-shaped rock" },
  cat: { fail: ["Mrrp... that one failed.", "Hmm. Try again?"], siakap: "A whole siakap. Sedap!", late: "Sudah lewat ni. I'll keep you company.", gold: "Golden coat" },
  dog: { fail: ["Woof? That one failed.", "Hmm. Try again?"], siakap: "A whole siakap. Best day ever.", late: "Sudah lewat ni. I'll keep watch.", gold: "Golden coat" },
};
const SPRITE_H = 13;
const SPRITE_W = 18;
const GOLD_FUR: Record<string, string> = { F: "#f5c542", D: "#d4a017", L: "#fff1a8" };

export type KapiEvent =
  | { e: "running" | "ok" | "fail" }
  | { e: "connect" | "drop" | "unlock" }
  | { e: "newkey" | "changed" | "changedDone" | "touch" | "touchDone" }
  | { e: "newkeyDone"; trusted: boolean }
  | { e: "macroStart" | "macroLine" | "macroEnd" }
  | { e: "catch"; kind: string; points?: number }
  | { e: "ghost" };

let sink: ((ev: KapiEvent) => void) | null = null;
/** Tell Kapi something happened. Does nothing while it's switched off. */
let tap: ((ev: KapiEvent) => void) | null = null;
export const kapi = (ev: KapiEvent) => {
  sink?.(ev);
  tap?.(ev);
};
/** Plugins hear the same events (even with Kapi switched off). */
export const kapiTap = (f: (ev: KapiEvent) => void) => {
  tap = f;
};

type Mood = "swim" | "happy" | "fail" | "watch" | "careful" | "alarm" | "touch" | "macro" | "sleep" | "up" | "down" | "eat";
const MOODS: Record<Mood, string> = {
  swim: "Swimming about",
  happy: "Happy: that worked",
  fail: "Worried: something failed",
  watch: "Watching a long command",
  careful: "Careful: a server it hasn't met",
  alarm: "Hiding: a server's key changed",
  touch: "Pointing at your security key",
  macro: "Swimming along with the macro",
  sleep: "Asleep",
  up: "Happy: connected",
  down: "Sad: connection dropped",
  eat: "Eating",
};
const SPEED: Record<Mood, number> = { swim: 0.22, happy: 0.45, up: 0.4, fail: 0.08, down: 0.05, watch: 0, careful: 0.1, alarm: 0, touch: 0, macro: 0.15, sleep: 0, eat: 0.3 };
const TILT: Partial<Record<Mood, number>> = { fail: 0.9, down: 0.9, touch: 1.6, careful: -0.4 };
const TIPS = [
  "Type user@host in the Sessions search and press Enter to connect.",
  "Right-click a quick-connect tab and pick Save as session to keep it.",
  "Settings search looks through every category at once.",
  "Backups are scrambled, and saved passwords are never in them.",
  "Ctrl+Shift+P opens the command palette.",
];
const UNLOCK_LINE: Record<Unlock, string> = {
  coral: "Found some coral for the bowl.",
  router: "Five clean runs. I got a tiny router.",
  rock: "A golden one... I feel shiny.",
};
const DECOS: [Unlock, string, string][] = [
  ["coral", "Coral", "2 fish"],
  ["router", "Tiny router", "5 clean runs"],
  ["rock", "", "golden siakap"],
];
const KEY = "siakap.kapi";
const NEED_LINES: Record<Need, string> = {
  hunger: "Lapar... is there fish in the pantry?",
  fun: "Bosan lah. Play with me?",
  energy: "So sleepy. Lights off for a bit?",
  clean: "The water's getting murky.",
};
const NEED_NAMES: Record<Need, string> = { hunger: "Food", fun: "Fun", energy: "Energy", clean: "Clean" };
const FOOD_LINES: Record<string, string> = { kembung: "Kembung! My favourite.", tilapia: "Tilapia again? Okay lah.", keli: "Keli. Crunchy.", giant: "A whole gergasi. I'm stuffed." };
// Words typed outside a terminal or a field that Kapi reacts to (spaces ignored).
const WORDS: [string, string][] = [
  ["durian", "Bau apa ni?! Close the window!"],
  ["tehtarik", "Teh tarik kurang manis, satu. For me?"],
  ["goodnight", "Selamat malam. Lights off?"],
  ["selamatmalam", "Selamat malam. Lights off?"],
  ["makan", "Makan? I'm in."],
  ["kopi", "Kopi O? You're up late again."],
];
const IDLE_MS = 5 * 60_000;
const LONG_MS = 5000;
const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

interface Look {
  gold?: boolean;
  sleep?: boolean;
  squint?: boolean;
  wag?: number;
  tilt?: number;
  lamp?: boolean;
  crown?: boolean;
  songkok?: boolean;
}

function songkok(g: CanvasRenderingContext2D, x: number, y: number, px: number) {
  g.fillStyle = "#121212";
  g.fillRect(x, y, 5 * px, 2.2 * px);
  g.fillStyle = "#2c2c2c";
  g.fillRect(x, y, 5 * px, 0.6 * px);
}

/** The screensaver's siakap, with closed eyes, a squint, a tilt and a headlamp. */
function paint(g: CanvasRenderingContext2D, x: number, y: number, px: number, dir: 1 | -1, o: Look) {
  const col = o.gold ? GOLD : COLOURS;
  FISH.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      let k = row[rx];
      if (k === ".") continue;
      if (o.sleep && (k === "E" || k === "P")) k = "B";
      if (o.squint && k === "E") k = "P";
      const sx = dir === 1 ? rx : row.length - 1 - rx;
      const dy = (k === "T" ? (o.wag ?? 0) * 0.5 : 0) + ((o.tilt ?? 0) * (rx - 11)) / 11;
      g.fillStyle = col[k];
      g.fillRect(x + sx * px, y + (ry + dy) * px, px, px);
    }
  });
  if (o.crown) paintCrown(g, x, y, px, dir);
  else if (o.songkok) songkok(g, x + (dir === 1 ? 12 : 4) * px, y - 2 * px, px);
  if (o.lamp) {
    const ex = dir === 1 ? x + 17 * px : x + 4 * px;
    g.fillStyle = "#3a3f47";
    g.fillRect(ex - px, y, px * 3, px);
    g.fillStyle = "#ffe27a";
    g.fillRect(ex, y - px, px, px);
    const gr = g.createLinearGradient(ex, y, ex + dir * 20 * px, y);
    gr.addColorStop(0, "rgba(255,226,122,.35)");
    gr.addColorStop(1, "rgba(255,226,122,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(ex, y);
    g.lineTo(ex + dir * 22 * px, y - 6 * px);
    g.lineTo(ex + dir * 22 * px, y + 8 * px);
    g.fill();
  }
}

let wallet: Companion | null = null;
/** Kapi's coins, shared with the fishing game's tackle shop. Works with Kapi switched off too. */
export const coins = () => wallet?.purse(0) ?? 0;
export const addCoins = (n: number) => void wallet?.purse(Math.max(0, Math.floor(n)));
/** Spend coins; false (and nothing spent) when there aren't enough. */
export const spendCoins = (n: number) => !!wallet && wallet.coinsLeft() >= n && (wallet.purse(-n), true);

export class Companion {
  readonly el: HTMLButtonElement;
  private label = h("div", { class: "kapi-label", "aria-hidden": "true" }, "Kapi");
  private canvas = h("canvas", { "aria-hidden": "true" }) as HTMLCanvasElement;
  // Decorative: Narrator users get the same news from toasts and dialogs.
  private bubble = h("div", { class: "kapi-say", "aria-hidden": "true" });
  private card: HTMLElement | null = null;
  private save: KapiSave;
  private on = false;
  private quiet = false;
  private pet: Pet = "siakap";
  private mood: Mood = "swim";
  private until = 0;
  private hide = false;
  private macro = false;
  private x = 12;
  private y = 18;
  private vy = 0;
  private dir: 1 | -1 = 1;
  private bubbles: { x: number; y: number; r: number }[] = [];
  private runs = 0;
  private unlocks = 0;
  private isNew = false;
  private ssh = 0;
  private lastInput = Date.now();
  private watchTimer = 0;
  private watching = false;
  private sayTimer = 0;
  private lastSaid = 0;
  private lampSaid = false;
  private raf = 0;
  private last = 0;
  // Small extras.
  private royal = isRoyal(); // one siakap Kapi in ten thousand, for this run
  private clicks: number[] = [];
  private spinUntil = 0;
  private typed = "";
  private greetedDay = 0;
  private midnightDay = 0;
  private tehDay = -1;
  private lastNeed: Need | null = null;
  private shopOpen = false;
  private scrub = 0;
  private openedAt = Date.now();
  private restSaid = false;
  private thermosDay = 0;
  private fest: { day: number; list: Festival[] } = { day: -1, list: [] };

  /** Change the coin count by `n` and return it. */
  purse(n: number): number {
    if (n) {
      this.save.coins = Math.max(0, this.save.coins + n);
      this.store();
      this.refreshCard();
    }
    return this.save.coins;
  }
  coinsLeft = () => this.save.coins;

  constructor() {
    wallet = this;
    this.save = this.load();
    if (this.isNew) this.store();
    this.el = h("button", { class: "kapi-bowl", "aria-haspopup": "dialog", title: "" }, this.canvas) as HTMLButtonElement;
    this.el.addEventListener("click", () => {
      // Seven quick clicks: a somersault.
      const now = Date.now();
      this.clicks = [...this.clicks.filter((t) => now - t < 2500), now];
      if (this.clicks.length >= 7) {
        this.clicks = [];
        this.closeCard();
        this.spinUntil = performance.now() + 900;
        this.say("Again? I'm getting dizzy.", false, 2500, true);
        return this.kick();
      }
      this.toggleCard();
    });
    // Typing its name anywhere outside a terminal or a field calls it.
    window.addEventListener(
      "keydown",
      (e) => {
        const t = e.target as HTMLElement | null;
        if (!this.on || e.key.length !== 1 || t?.closest?.(".xterm, input, textarea, select, [contenteditable]")) return void (this.typed = "");
        if (e.key === " ") return;
        this.typed = (this.typed + e.key.toLowerCase()).slice(-16);
        if (this.typed.endsWith(this.save.name.toLowerCase().replace(/ /g, ""))) {
          this.typed = "";
          this.setMood("happy");
          this.vy = -1.8;
          this.say("You called?", false, 2000, true);
          return;
        }
        const w = WORDS.find(([word]) => this.typed.endsWith(word));
        if (!w) return;
        this.typed = "";
        this.say(w[1], false, 3500, true);
        if (w[0] === "durian") ((this.hide = true), window.setTimeout(() => (this.hide = false), 4000));
        else if (w[0] === "tehtarik") this.tehDay = dayNumber();
        else if (w[0] === "makan") ((this.save.hunger = Math.max(0, this.save.hunger - 1)), this.setMood("happy"));
        else this.setMood("happy");
        this.kick();
      },
      true,
    );
    this.named();
    const seen = () => {
      this.lastInput = Date.now();
      if (this.mood === "sleep" && !this.save.asleep) this.setMood("swim");
    };
    window.addEventListener("keydown", seen, { capture: true, passive: true });
    window.addEventListener("pointerdown", seen, { capture: true, passive: true });
    window.setInterval(() => {
      this.care();
      if (this.on && this.mood !== "sleep" && !this.until && Date.now() - this.lastInput > IDLE_MS) this.setMood("sleep", 0);
      const d = new Date();
      if (this.on && d.getHours() === 0 && d.getMinutes() === 0 && this.midnightDay !== dayNumber(d) && this.el.offsetParent) {
        this.midnightDay = dayNumber(d);
        this.say("Tengah malam. Esok kerja, tau.", false, 4000, true);
      }
    }, 15_000);
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => this.kick());
    document.addEventListener("visibilitychange", () => this.kick());
  }

  configure(on: boolean, quiet: boolean, pet: Pet) {
    this.on = on;
    this.quiet = quiet;
    if (pet !== this.pet) {
      this.pet = pet;
      this.y = pet === "siakap" ? 18 : 0;
      this.vy = 0;
      this.bubbles = [];
      this.refreshCard();
    }
    this.el.classList.toggle("hidden", !on);
    this.label.classList.toggle("hidden", !on);
    if (!on) {
      this.closeCard();
      this.bubble.classList.remove("show");
      sink = null;
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      return;
    }
    if (!this.bubble.isConnected) document.getElementById("app")?.append(this.bubble);
    this.el.after(this.label);
    sink = (ev) => this.onEvent(ev);
    this.kick();
  }

  // ------------------------------------------------------------ events

  private onEvent(ev: KapiEvent) {
    // Lights off: only catches and anything about keys or servers get through.
    if (this.save.asleep && !/^(catch|newkey|changed|touch)/.test(ev.e)) return;
    if (this.mood === "sleep" && ev.e !== "running" && !this.save.asleep) this.setMood("swim");
    switch (ev.e) {
      case "running":
        if (this.macro) return;
        window.clearTimeout(this.watchTimer);
        this.watchTimer = window.setTimeout(() => {
          this.watching = true;
          this.setMood("watch", 0);
          this.say("I'll keep an eye on it.");
        }, LONG_MS);
        return;
      case "ok":
      case "fail": {
        window.clearTimeout(this.watchTimer);
        const long = this.watching;
        this.watching = false;
        if (this.macro) return;
        if (ev.e === "fail") {
          this.setMood("fail", 3200);
          this.say(long ? "That long one failed." : pick(PET_LINES[this.pet].fail));
          return;
        }
        this.runs++;
        this.setMood("happy");
        this.vy = -1.6;
        if (long) this.say(pick(["Done. Took a while, that one.", "Finished. Sedap."]));
        this.unlocked(cleanRun(this.save, this.runs));
        return;
      }
      case "connect":
        this.ssh++;
        this.setMood("up");
        this.vy = -1.3;
        this.say(pick(["Connected. Selamat datang.", "We're in."]));
        return;
      case "drop":
        this.setMood("down", 3500);
        this.say("Lost the connection.");
        return;
      case "unlock":
        // The first unlock after starting is just opening the app.
        if (this.unlocks++ === 0) {
          const day = specialDay();
          if (this.isNew) window.setTimeout(() => this.say(`Hi. I'm ${this.save.name}. I live down here.`, false, 4000, true), 1500);
          else if (this.royal && this.pet === "siakap") window.setTimeout(() => this.say("Beta berangkat hari ini. (Yes, that's a crown.)", false, 5000, true), 1500);
          else if (day && this.greetedDay !== dayNumber()) {
            this.greetedDay = dayNumber();
            window.setTimeout(() => this.say(day.greeting, false, 4000, true), 1500);
          }
          return;
        }
        this.setMood("happy");
        this.vy = -1.3;
        this.say("Welcome back.");
        return;
      case "newkey":
        this.setMood("careful", 0);
        this.say("Haven't met this one. Check the fingerprint.", false, 4000);
        return;
      case "newkeyDone":
        this.setMood("swim");
        this.say(ev.trusted ? "Okay, noted." : "Fair enough.");
        return;
      case "changed":
        this.hide = true;
        this.el.classList.add("alarm");
        this.setMood("alarm", 0);
        this.say("Its key changed. I'm not going out there.", true, 6000);
        return;
      case "changedDone":
        this.hide = false;
        this.el.classList.remove("alarm");
        this.setMood("careful", 2500);
        this.say("Phew. Good call.", true, 2000);
        return;
      case "touch":
        this.setMood("touch", 0);
        this.say("Touch your security key.", true, 4000);
        return;
      case "touchDone":
        if (this.mood === "touch") this.setMood("swim");
        return;
      case "macroStart":
        this.macro = true;
        this.setMood("macro", 0);
        return;
      case "macroLine":
        this.vy = -0.8;
        return;
      case "macroEnd":
        this.macro = false;
        this.setMood("happy");
        this.vy = -1.3;
        this.say("Macro done. I stayed quiet.");
        return;
      case "catch":
        return this.caught(ev.kind, ev.points ?? 0);
      case "ghost":
        this.setMood("careful");
        return this.say(pick(["Hiii... did you see that?", "Something just swam past. Not me.", "Jangan tegur. Just keep typing."]), false, 3500, true);
    }
  }

  /** A catch from the fishing game goes into the pantry, with coins for the shop. */
  private caught(kind: string, pts: number) {
    const coins = coinsFor(pts); // already added by the game (addCoins)
    this.save.fun = Math.min(100, this.save.fun + 3);
    if (kind === "boot") this.say("A boot. I'll pass.");
    else if (kind === "royal" && this.pet === "siakap") this.say("Tuanku! I'm not eating royalty.", false, 4000, true);
    else if (kind === "ghost") this.say("Hiii! Don't put that in my bowl.", false, 3000, true);
    else if (kind === "chest") this.say(`Treasure! ${coins} coins for the shop.`, false, 3000, true);
    else if (kind === "siakap" && this.pet === "siakap") this.say(PET_LINES.siakap.siakap);
    else {
      const k = kind === "royal" ? "siakap" : kind;
      this.save.pantry[k] = (this.save.pantry[k] ?? 0) + 1;
      this.say(this.save.hunger < 50 ? "Ooh, food! Feed me from my card." : `Into the pantry. ${coins ? `+${coins} coins.` : ""}`);
    }
    this.store();
    this.refreshCard();
  }

  /** The Feed button: one fish from the pantry. */
  private feedNow() {
    if (this.save.hunger >= 95) return this.say("I'm full. Maybe later.", false, 2000, true);
    const kind = eat(this.save);
    if (!kind) return this.say("The pantry's empty. Go fishing?", false, 2500, true);
    const golden = kind === "golden";
    const r = feed(this.save, golden);
    this.store();
    this.setMood("eat", 1600);
    this.vy = -0.8;
    if (!golden) this.say(kind === "siakap" ? PET_LINES[this.pet].siakap : (FOOD_LINES[kind] ?? "Sedap."), false, 2500, true);
    if (r.grew) window.setTimeout(() => this.say(`I grew. ${cap(STAGE_NAMES[this.pet][stageOf(this.save.fish)])} now.`, false, 3000, true), 1800);
    this.unlocked(r.unlocked);
    this.refreshCard();
  }

  private act(what: "play" | "clean" | "lights") {
    if (what === "play" && this.save.asleep) return this.say("Zzz...", false, 1500, true);
    if (what === "play" && this.save.energy < 10) return this.say("Too tired. Lights off first?", false, 2500, true);
    care(this.save, what);
    this.store();
    if (what === "play") {
      this.spinUntil = performance.now() + 900;
      this.setMood("happy");
      this.vy = -1.8;
      this.say(pick(["Wheee!", "Again! Again!", "Best day."]), false, 1800, true);
    } else if (what === "clean") {
      this.scrub = performance.now() + 1200;
      this.say("Sparkly!", false, 1800, true);
    } else if (this.save.asleep) this.setMood("sleep", 0);
    else ((this.mood = "swim"), this.say("Morning!", false, 1500, true));
    this.kick();
    this.refreshCard();
  }

  /** Needs drop with time; say so once when one gets low. Called every 15 s. */
  private care() {
    tick(this.save, Date.now());
    if (dailyCoins(this.save)) this.refreshCard();
    const n = neediest(this.save);
    if (n && n !== this.lastNeed && this.on) this.say(NEED_LINES[n], false, 4000);
    this.lastNeed = n;
    this.el.classList.toggle("needs", !!n && this.on);
    if (!this.restSaid && Date.now() - this.openedAt > 4 * 3_600_000 && this.on) {
      this.restSaid = true;
      this.say("Dah 4 jam. Stretch, drink some water?", false, 5000);
    }
    this.store();
    this.refreshCard();
  }

  private unlocked(list: Unlock[]) {
    if (!list.length) return;
    this.store();
    list.forEach((u, i) => window.setTimeout(() => this.say(UNLOCK_LINE[u], false, 3200, true), u === "rock" ? 0 : 2400 + i * 2000));
    this.refreshCard();
  }

  private setMood(m: Mood, ms = 2600) {
    this.mood = m;
    this.until = ms ? performance.now() + ms : 0;
    this.refreshCard();
    this.kick();
  }

  /**
   * Routine lines wait 15 s after the last one, stay quiet in quiet mode and
   * while a dialog is open. Loud lines (a changed key, a key touch) always show.
   */
  private say(text: string, loud = false, ms = 3200, force = false) {
    const now = Date.now();
    if (!loud && (this.quiet || this.macro || isModalOpen() || (!force && now - this.lastSaid < 15_000))) return;
    this.lastSaid = now;
    const r = this.el.getBoundingClientRect();
    if (!r.width) return;
    const b = this.bubble;
    b.textContent = text;
    b.classList.toggle("loud", loud);
    const right = r.left > innerWidth / 2;
    b.classList.toggle("from-right", right);
    b.style.bottom = `${Math.max(8, innerHeight - r.bottom)}px`;
    b.style.left = right ? "" : `${r.right + 10}px`;
    b.style.right = right ? `${innerWidth - r.left + 10}px` : "";
    b.classList.add("show");
    window.clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => b.classList.remove("show"), ms);
  }

  // ------------------------------------------------------------ saved state

  private load(): KapiSave {
    try {
      const raw = localStorage.getItem(KEY);
      this.isNew = raw === null;
      const s = parseSave(raw);
      tick(s, Date.now(), true);
      dailyCoins(s);
      return s;
    } catch {
      return parseSave(null);
    }
  }

  private store() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.save));
    } catch {
      /* a convenience only */
    }
  }

  private named() {
    const n = this.save.name;
    this.label.textContent = n;
    this.el.setAttribute("aria-label", `${n}, your companion`);
    this.el.title = n;
  }

  // ------------------------------------------------------------ card

  private toggleCard() {
    if (this.card) return this.closeCard();
    if (this.mood === "sleep") {
      this.setMood("swim");
      this.say("Oh, hi.", false, 2000, true);
    }
    const cv = h("canvas", { "aria-hidden": "true" }) as HTMLCanvasElement;
    const name = h("input", { value: this.save.name, maxlength: 16, "aria-label": "Name", spellcheck: "false" }) as HTMLInputElement;
    name.addEventListener("change", () => {
      this.save.name = cleanName(name.value) || "Kapi";
      name.value = this.save.name;
      this.store();
      this.named();
    });
    const card = h(
      "div",
      { class: "kapi-card", role: "dialog", "aria-label": this.save.name },
      cv,
      h("h3", {}, name, h("span", { class: "muted small", "data-k": "stage" })),
      h("div", { class: "muted small", "data-k": "mood" }),
      h("div", { class: "kapi-needs" }, ...NEEDS.map((n) => h("div", { class: "kapi-need", title: NEED_NAMES[n] }, h("span", { class: "small" }, NEED_NAMES[n]), h("div", { class: "kapi-meter" }, h("i", { "data-n": n }))))),
      h(
        "div",
        { class: "kapi-actions" },
        h("button", { type: "button", "data-k": "feed", onclick: () => this.feedNow() }, "Feed"),
        h("button", { type: "button", onclick: () => this.act("play") }, "Play"),
        h("button", { type: "button", onclick: () => this.act("clean") }, "Clean"),
        h("button", { type: "button", "data-k": "lights", onclick: () => this.act("lights") }, "Lights"),
      ),
      h("div", { class: "kapi-coins small" }, h("span", { "data-k": "coins" }), h("button", { type: "button", class: "link", "data-k": "shopbtn", onclick: () => ((this.shopOpen = !this.shopOpen), this.refreshCard()) }, "Shop")),
      h("div", { class: "kapi-shop", "data-k": "shop" }),
      h("div", { class: "kapi-grow", title: "Growth" }, h("i", { "data-k": "bar" })),
      h("div", { class: "muted small", "data-k": "grow" }),
      h(
        "div",
        { class: "kapi-stats" },
        h("span", {}, "Fish eaten ", h("b", { "data-k": "fish" })),
        h("span", {}, "Clean runs ", h("b", { "data-k": "runs" })),
        h("span", {}, "Connections ", h("b", { "data-k": "ssh" })),
        h("span", {}, "Days together ", h("b", { "data-k": "days" })),
      ),
      h("div", { class: "kapi-tip small", "data-k": "tip" }),
      h("div", { class: "kapi-decos", "data-k": "decos" }),
      h("p", { class: "muted small kapi-note" }, "Clean runs and connections count since Siakap started. Kapi only learns that something happened, never what was on screen."),
    );
    document.getElementById("app")?.append(card);
    const r = this.el.getBoundingClientRect();
    const right = r.left > innerWidth / 2;
    card.style.bottom = `${Math.max(8, innerHeight - r.bottom)}px`;
    card.style[right ? "right" : "left"] = `${right ? innerWidth - r.left + 10 : r.right + 10}px`;
    this.card = card;
    this.refreshCard();
    name.focus({ preventScroll: true });
    const away = (e: Event) => {
      if (!card.contains(e.target as Node) && !this.el.contains(e.target as Node)) this.closeCard();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        this.closeCard();
        this.el.focus();
      }
    };
    document.addEventListener("pointerdown", away, true);
    card.addEventListener("keydown", esc);
    this.cardCleanup = () => document.removeEventListener("pointerdown", away, true);
    this.kick();
  }

  private cardCleanup = () => {};
  private tipIndex = Math.floor(Math.random() * TIPS.length);

  private closeCard() {
    this.card?.remove();
    this.card = null;
    this.cardCleanup();
  }

  private refreshCard() {
    const c = this.card;
    if (!c) return;
    const set = (k: string, t: string) => {
      const e = c.querySelector(`[data-k=${k}]`);
      if (e) e.textContent = t;
    };
    const s = this.save;
    const g = growth(s.fish);
    set("stage", (s.fish >= 100 ? "legendary " : "") + (this.royal && this.pet === "siakap" ? "royal " : "") + (s.gold ? "golden " : "") + STAGE_NAMES[this.pet][stageOf(s.fish)]);
    set("mood", (this.pet === "siakap" ? MOODS[this.mood] : MOODS[this.mood].replace("Swimming", "Walking").replace("Hiding", "Hiding in the box")) + (this.night() && this.mood !== "sleep" && this.pet === "siakap" ? ", headlamp on" : ""));
    (c.querySelector("[data-k=bar]") as HTMLElement).style.width = `${Math.round(g.progress * 100)}%`;
    set("grow", g.left ? `${g.left} more fish to grow. Catch them in the fishing game.` : "Fully grown. Still hungry.");
    set("fish", String(s.fish));
    set("runs", String(this.runs));
    set("ssh", String(this.ssh));
    set("days", String(dayNumber() - s.since + 1));
    set("tip", "Tip: " + TIPS[this.tipIndex]);
    for (const n of NEEDS) {
      const bar = c.querySelector<HTMLElement>(`[data-n=${n}]`)!;
      bar.style.width = `${s[n]}%`;
      bar.classList.toggle("low", s[n] < 30);
    }
    const stock = Object.values(s.pantry).reduce((a, b) => a + b, 0);
    set("feed", stock ? `Feed (${stock})` : "Feed");
    set("lights", s.asleep ? "Lights on" : "Lights off");
    set("coins", `${s.coins} coins`);
    set("shopbtn", this.shopOpen ? "Close shop" : "Shop");
    c.querySelector("[data-k=shop]")!.replaceChildren(
      ...(this.shopOpen
        ? SHOP.map((it) => {
            const have = s.owned.includes(it.id);
            return h(
              "button",
              {
                type: "button",
                class: `kapi-item${have ? " got" : ""}`,
                disabled: have || s.coins < it.price,
                onclick: () => {
                  if (!buy(s, it.id)) return;
                  this.store();
                  this.say(`A ${it.name.toLowerCase()}! Terima kasih.`, false, 2500, true);
                  this.setMood("happy");
                  this.refreshCard();
                },
              },
              h("span", {}, it.name),
              h("span", { class: "muted" }, have ? "Owned" : `${it.price}`),
            );
          })
        : []),
    );
    const got = { coral: s.coral, router: s.router, rock: s.gold };
    c.querySelector("[data-k=decos]")!.replaceChildren(
      ...DECOS.map(([k, n, how]) => h("span", { class: `kapi-deco${got[k] ? " got" : ""}`, title: got[k] ? "In the bowl" : `Unlock: ${how}` }, got[k] ? n || PET_LINES[this.pet].gold : `? ${how}`)),
    );
  }

  // ------------------------------------------------------------ drawing

  private night() {
    const hr = new Date().getHours();
    return hr < 5;
  }

  /** Still up between 3 and 5 in the morning: Kapi puts a thermos out. */
  private shiftGuard() {
    const hr = new Date().getHours();
    return hr >= 3 && hr < 5;
  }

  /** Murky water or a dusty floor, the scrub after cleaning, and lights off. */
  private overlay(g: CanvasRenderingContext2D, W: number, H: number, u: number, gy: number, now: number, still: boolean, bowl: boolean) {
    const dirt = 1 - this.save.clean / 100;
    if (bowl) {
      g.fillStyle = `rgba(70,110,40,${dirt * 0.4})`;
      g.fillRect(0, 0, W, H);
      g.fillStyle = `rgba(90,140,60,${dirt})`;
      for (let i = 0; i < Math.round(dirt * 10); i++) g.fillRect(((i * 37) % 100) / 100 * W, ((i * 53) % 80) / 100 * gy, u, u);
    } else {
      g.fillStyle = "#6b5236";
      for (let i = 0; i < Math.round(dirt * 8); i++) g.fillRect(((i * 41) % 90 + 5) / 100 * W, gy - u, 1.5 * u, u);
    }
    const left = this.scrub - now;
    if (left > 0 && !still) {
      g.fillStyle = "rgba(230,245,255,.8)";
      for (let i = 0; i < 18; i++) g.fillRect(((i * 29) % 100) / 100 * W + Math.sin(now / 80 + i) * u, gy - ((1200 - left) / 1200) * gy * (0.4 + ((i * 17) % 60) / 100), u, u);
    }
    if (this.save.asleep) {
      g.fillStyle = "rgba(2,4,12,.55)";
      g.fillRect(0, 0, W, H);
    }
  }

  /** The thermos and the festival decorations, standing on the sand or floor (gy). */
  private props(g: CanvasRenderingContext2D, W: number, u: number, gy: number, ox: number, now: number, still: boolean) {
    const flick = still ? 0 : Math.floor(now / 160) % 2;
    if (this.shiftGuard()) {
      const tx = ox + 8 * u;
      g.fillStyle = "#9aa5b1";
      g.fillRect(tx, gy - 6 * u, 3 * u, 6 * u);
      g.fillStyle = "#c9d2db";
      g.fillRect(tx + 2 * u, gy - 5 * u, u, 4 * u);
      g.fillStyle = "#c8645a";
      g.fillRect(tx, gy - 7 * u, 3 * u, u);
      g.fillStyle = "rgba(216,222,233,.5)";
      if (!still) g.fillRect(tx + (1 + flick) * u, gy - (9 + flick) * u, u, u);
    }
    const today = dayNumber();
    if (this.fest.day !== today) this.fest = { day: today, list: festivals() };
    const flame = (x: number, y: number) => {
      g.fillStyle = flick ? "#ffd166" : "#ffb02e";
      g.fillRect(x, y - flick * u, u, (1 + flick) * u);
    };
    const own = (id: string) => this.save.owned.includes(id as never);
    const bowl = this.pet === "siakap";
    if (this.tehDay === today) {
      const x = ox + 18 * u;
      g.fillStyle = "rgba(220,230,240,.5)";
      g.fillRect(x, gy - 5 * u, 3 * u, 5 * u);
      g.fillStyle = "#c8915a";
      g.fillRect(x, gy - 4 * u, 3 * u, 4 * u);
      g.fillStyle = "#f0e0c8";
      g.fillRect(x, gy - 5 * u, 3 * u, u);
    }
    if (own("castle")) {
      const x = ox + 22 * u;
      g.fillStyle = "#d9c08a";
      g.fillRect(x, gy - 4 * u, 7 * u, 4 * u);
      g.fillRect(x, gy - 6 * u, 2 * u, 2 * u);
      g.fillRect(x + 5 * u, gy - 6 * u, 2 * u, 2 * u);
      g.fillRect(x + 2.5 * u, gy - 7 * u, 2 * u, 3 * u);
      g.fillStyle = "#5a4630";
      g.fillRect(x + 3 * u, gy - 2 * u, u, 2 * u);
    }
    if (own("lamp")) {
      const x = ox + 30 * u;
      g.fillStyle = "#444b55";
      g.fillRect(x, gy - u, 3 * u, u);
      g.fillRect(x + 0.5 * u, gy - 7 * u, 2 * u, u);
      g.fillStyle = "#7a4fc9";
      g.fillRect(x + 0.5 * u, gy - 6 * u, 2 * u, 5 * u);
      g.fillStyle = "#ff7b72";
      const b = still ? 0 : (Math.sin(now / 700) + 1) * 1.5;
      g.fillRect(x + u, gy - (2 + b) * u, u, u);
      g.fillRect(x + 0.5 * u, gy - (5 - b * 0.6) * u, u, u);
    }
    if (own("chest")) {
      const x = ox + (bowl ? 3 : 7) * u;
      const y = bowl ? gy - 3 * u : gy - 3 * u;
      g.fillStyle = "#6b4423";
      g.fillRect(x, y, 5 * u, 3 * u);
      g.fillStyle = "#f5c542";
      g.fillRect(x + 2 * u, y + u, u, u);
      if (!still && Math.sin(now / 400) > 0.8) g.fillRect(x + 4 * u, y - u, u, u);
    }
    if (own("duck")) {
      const x = bowl ? (W / 2 + Math.sin(now / 1500) * W * 0.3) : ox + 26 * u;
      const y = bowl ? u + (still ? 0 : Math.sin(now / 500) * u * 0.4) : gy - 3 * u;
      g.fillStyle = "#f5c542";
      g.fillRect(x, y + u, 4 * u, 2 * u);
      g.fillRect(x + 2.5 * u, y, 1.5 * u, 1.5 * u);
      g.fillStyle = "#f08a24";
      g.fillRect(x + 4 * u, y + 0.5 * u, u, 0.6 * u);
    }
    if (own("disco") && !this.save.asleep) {
      const x = W / 2;
      g.fillStyle = "#8b949e";
      g.fillRect(x, 0, 0.5 * u, 2 * u);
      g.fillStyle = "#c9d1d9";
      g.fillRect(x - 1.25 * u, 2 * u, 3 * u, 3 * u);
      if (!still)
        ["#ff7b72", "#7ee787", "#79c0ff", "#d2a8ff"].forEach((c, i) => {
          const a = now / 900 + i * 1.57;
          g.fillStyle = c;
          g.fillRect(x + Math.cos(a) * W * 0.35, gy * 0.55 + Math.sin(a * 1.3) * gy * 0.35, u, u);
        });
    }
    for (const f of this.fest.list) {
      const x = ox + 13 * u;
      if (f === "raya") {
        // A ketupat, woven green and yellow, and a pelita beside it.
        [1, 3, 5, 3, 1].forEach((w, row) => {
          for (let i = 0; i < w; i++) {
            g.fillStyle = (i + row) % 2 ? "#d9c35a" : "#7fb24a";
            g.fillRect(x + (2 - (w - 1) / 2 + i) * u, gy - (6 - row) * u, u, u);
          }
        });
        g.fillStyle = "#7fb24a";
        g.fillRect(x + 2 * u, gy - 8 * u, u, 2 * u);
        g.fillStyle = "#8a5a3c";
        g.fillRect(x + 7 * u, gy - 4 * u, u, 4 * u);
        flame(x + 7 * u, gy - 5 * u);
      } else if (f === "deepavali") {
        // A clay diya.
        g.fillStyle = "#b5653a";
        g.fillRect(x, gy - 2 * u, 5 * u, u);
        g.fillRect(x + u, gy - u, 3 * u, u);
        flame(x + 2 * u, gy - 3 * u);
      } else {
        // A red lantern hanging from the top.
        const lx = Math.min(W - 8 * u, ox + 22 * u);
        g.fillStyle = "#c9a46a";
        g.fillRect(lx + 2 * u, 0, u, 3 * u);
        g.fillStyle = "#d6453d";
        g.fillRect(lx, 4 * u, 5 * u, 5 * u);
        g.fillRect(lx + u, 3 * u, 3 * u, 7 * u);
        g.fillStyle = "#f5c542";
        g.fillRect(lx + u, 3 * u, 3 * u, u);
        g.fillRect(lx + u, 9 * u, 3 * u, u);
        g.fillRect(lx + 2 * u, 10 * u, u, 2 * u);
      }
    }
  }

  /** Start the animation loop (or draw one still frame when motion is off). */
  private kick() {
    if (!this.on) return;
    if (!decorativeMotionAllowed()) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.frame(performance.now(), true);
      return;
    }
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame((t) => this.tick(t));
    }
  }

  private tick(now: number) {
    this.raf = 0;
    if (!this.on) return;
    if (!decorativeMotionAllowed()) return this.kick();
    // Hidden (locked, minimised): stop; the next event or unlock restarts it.
    if (document.hidden || !this.el.offsetParent) return;
    this.frame(now, false);
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  private frame(now: number, still: boolean) {
    if (this.save.asleep && this.mood === "swim") this.mood = "sleep";
    const dt = Math.min(50, now - this.last) / 16.7;
    this.last = now;
    if (this.until && now > this.until) {
      this.until = 0;
      this.mood = this.watching ? "watch" : "swim";
      this.refreshCard();
    }
    if (this.night() && !this.lampSaid && this.mood !== "sleep") {
      this.lampSaid = true;
      this.say(PET_LINES[this.pet].late);
    } else if (this.shiftGuard() && this.thermosDay !== dayNumber() && this.mood !== "sleep") {
      this.thermosDay = dayNumber();
      this.say("Pukul 3 pagi dah. Jaga mata.", false, 4000);
    }
    const W = 48,
      H = 52;
    const px = STAGES[stageOf(this.save.fish)].px;
    const land = this.pet !== "siakap";
    const fw = (land ? SPRITE_W : FISH[0].length) * px;
    // Cat and dog stand on the floor: y is how far above it they are (negative = up).
    if (land && !still) {
      const speed = this.hide ? 0 : SPEED[this.mood] * 0.8;
      if (this.hide) this.x += (W - fw - 3 - this.x) * 0.12 * dt;
      this.x += this.dir * speed * dt;
      if (this.x < 1) [this.x, this.dir] = [1, 1];
      if (this.x > W - fw - 1) [this.x, this.dir] = [W - fw - 1, -1];
      if (this.y > 0) this.y = 0;
      this.vy += 0.12 * dt;
      this.y += this.vy * dt;
      if (this.y >= 0) [this.y, this.vy] = [0, 0];
    } else if (land) {
      this.x = Math.min(this.x, W - fw - 1);
      this.y = 0;
    } else if (!still) {
      let speed = SPEED[this.mood];
      if (this.hide) {
        this.x += (W - fw - 3 - this.x) * 0.12 * dt;
        this.dir = 1;
        speed = 0;
      }
      this.x += this.dir * speed * dt;
      if (this.x < 1) [this.x, this.dir] = [1, 1];
      if (this.x > W - fw - 1) [this.x, this.dir] = [W - fw - 1, -1];
      const target = this.mood === "sleep" || this.mood === "down" ? H - 7 - FISH.length * px : this.mood === "up" ? 9 : this.mood === "touch" ? 11 : 18;
      this.vy += (target - this.y) * 0.015 * dt;
      this.vy *= 0.92;
      this.y += this.vy * dt + Math.sin(now / 900) * 0.04;
      const rate = this.mood === "fail" ? 0.12 : this.mood === "sleep" ? 0.03 : 0.025;
      if (Math.random() < rate * dt && this.bubbles.length < 12) this.bubbles.push({ x: this.x + (this.dir === 1 ? fw : 0), y: this.y + 3, r: Math.random() < 0.3 ? 2 : 1 });
      for (const b of this.bubbles) {
        b.y -= 0.3 * dt;
        b.x += Math.sin((b.y + now / 40) / 3) * 0.1;
      }
      this.bubbles = this.bubbles.filter((b) => b.y > 0);
    } else {
      this.bubbles = [];
      this.x = Math.min(this.x, W - fw - 1);
      this.vy = 0;
      this.y = this.mood === "sleep" || this.mood === "down" ? H - 7 - FISH.length * px : 18;
    }
    this.draw(this.canvas, W, H, px, now, still, false);
    const cv = this.card?.querySelector("canvas");
    if (cv) this.draw(cv, 262, 120, px * 2.6, now, still, true);
  }

  private draw(cv: HTMLCanvasElement, W: number, H: number, px: number, now: number, still: boolean, big: boolean) {
    const dpr = Math.max(1, devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    if (this.pet !== "siakap") return this.drawRoom(g, W, H, px, now, still, big);
    const s = this.save;
    const night = this.night();
    const water = g.createLinearGradient(0, 0, 0, H);
    water.addColorStop(0, night ? "#0b1018" : "#1a2533");
    water.addColorStop(1, night ? "#06090e" : "#101720");
    g.fillStyle = water;
    g.fillRect(0, 0, W, H);
    const u = big ? 2 : 1;
    // sand
    g.fillStyle = night ? "#2a2418" : "#4a4030";
    g.fillRect(0, H - 4 * u, W, 4 * u);
    g.fillStyle = night ? "#3a3222" : "#6b5d44";
    for (let i = 0; i < W; i += 3 * u) g.fillRect(i, H - 4 * u, u, u);
    if (s.coral) {
      const ox = big ? 10 : 0;
      g.fillStyle = "#c8645a";
      for (const [cx, hh] of [[2, 6], [3, 9], [4, 5], [5, 8]]) g.fillRect(cx * u + ox, H - (4 + hh) * u, u, hh * u);
      g.fillRect(2 * u + ox, H - 8 * u, 4 * u, u);
    }
    if (s.router) {
      const rx = W - 14 * u;
      g.fillStyle = "#2b3442";
      g.fillRect(rx, H - 7 * u, 9 * u, 3 * u);
      g.fillRect(rx + 7 * u, H - 11 * u, u, 4 * u);
      g.fillStyle = "#6cc07a";
      g.fillRect(rx + u, H - 6 * u, u, u);
      g.fillStyle = "#5aa9e6";
      g.fillRect(rx + 3 * u, H - 6 * u, u, u);
    }
    this.props(g, W, big ? 2.6 : 1, H - 4 * u, big ? 10 : 0, now, still);
    // The rock is always there (Kapi hides behind it); key-shaped once unlocked.
    const rockX = W - 9 * u;
    const rock = (front: boolean) => {
      g.fillStyle = "#3b4350";
      if (front) {
        g.fillRect(rockX - 6 * u, H - 15 * u, 14 * u, 11 * u);
        g.fillStyle = "#4a5361";
        g.fillRect(rockX - 5 * u, H - 15 * u, 12 * u, u);
      } else if (s.gold) {
        g.fillRect(rockX - 4 * u, H - 9 * u, 5 * u, 5 * u);
        g.fillRect(rockX, H - 7 * u, 7 * u, 2 * u);
        g.fillRect(rockX + 5 * u, H - 7 * u, u, 3 * u);
        g.fillStyle = "#2a3039";
        g.fillRect(rockX - 3 * u, H - 8 * u, 2 * u, 2 * u);
      } else {
        g.fillRect(rockX - 3 * u, H - 9 * u, 8 * u, 5 * u);
        g.fillRect(rockX - u, H - 11 * u, 5 * u, 2 * u);
      }
    };
    rock(false);
    const fw = FISH[0].length * px;
    const x = big ? (this.x / Math.max(1, 47 - fw / 2.6)) * (W - fw - 8) + 4 : this.x;
    const y = big ? this.y * 2.3 : this.y;
    const sleep = this.mood === "sleep";
    const wag = still || sleep ? 0 : Math.round(Math.sin(now / (this.mood === "watch" ? 520 : 160)));
    const tilt = TILT[this.mood] ?? 0;
    const spin = this.spinTransform(g, x + fw / 2, y + 5 * px, now);
    paint(g, x, y, px, this.dir, { gold: s.gold, sleep, wag, tilt, lamp: night && !sleep && !this.royal && !s.asleep, squint: this.mood === "careful", crown: this.royal, songkok: s.owned.includes("songkok") });
    if (spin) g.restore();
    if (this.hide) rock(true);
    g.fillStyle = "rgba(200,225,255,.55)";
    for (const b of this.bubbles) g.fillRect(big ? (b.x / 48) * W : b.x, big ? (b.y / 52) * H : b.y, (b.r + 1) * u * 0.5, (b.r + 1) * u * 0.5);
    this.overlay(g, W, H, big ? 2.6 : 1, H - 4 * u, now, still, true);
    if (sleep) {
      g.fillStyle = "rgba(216,222,233,.7)";
      g.font = `${big ? 18 : 8}px monospace`;
      g.fillText("z".repeat((still ? 2 : Math.floor(now / 700) % 3) + 1), x + fw * (this.dir === 1 ? 0.75 : 0.05), y - 1);
    }
    // The Key button sits above the bowl: point up at it.
    if (this.mood === "touch" && !big) {
      const ax = W / 2,
        ay = 3 + (still ? 0 : Math.round(Math.sin(now / 200)));
      g.fillStyle = "#e5a83b";
      g.fillRect(ax - 0.5, ay, 1.5, 5);
      g.fillRect(ax - 2, ay + 1.5, 4.5, 1);
      g.fillRect(ax - 1.5, ay + 0.5, 3.5, 1);
    }
  }

  /** The somersault: a full turn around the pet's middle. Returns true when it saved the canvas. */
  private spinTransform(g: CanvasRenderingContext2D, cx: number, cy: number, now: number): boolean {
    const left = this.spinUntil - now;
    if (left <= 0 || !decorativeMotionAllowed()) return false;
    g.save();
    g.translate(cx, cy);
    g.rotate(this.dir * (1 - left / 900) * Math.PI * 2);
    g.translate(-cx, -cy);
    return true;
  }

  /** The cat's and dog's room: a window, a floor and the box they hide in. */
  private drawRoom(g: CanvasRenderingContext2D, W: number, H: number, px: number, now: number, still: boolean, big: boolean) {
    const s = this.save;
    const night = this.night();
    const u = big ? 2.6 : 1; // the card shows the room at the pet's scale
    const floorY = H - 7 * u;
    g.fillStyle = night ? "#10151d" : "#1a2230";
    g.fillRect(0, 0, W, H);
    const wx = W - 18 * u,
      wy = 7 * u;
    g.fillStyle = "#253041";
    g.fillRect(wx, wy, 12 * u, 10 * u);
    g.fillStyle = night ? "#070b12" : "#0e1520";
    for (const [a, b, c, d] of [[1, 1, 4, 3], [6, 1, 5, 3], [1, 5, 4, 4], [6, 5, 5, 4]]) g.fillRect(wx + a * u, wy + b * u, c * u, d * u);
    if (night) {
      g.fillStyle = "#e8e2c8";
      g.fillRect(wx + 8 * u, wy + 2 * u, 2 * u, u);
      g.fillRect(wx + 9 * u, wy + u, u, u);
    }
    g.fillStyle = night ? "#2a221b" : "#3a2f25";
    g.fillRect(0, floorY, W, H - floorY);
    g.fillStyle = night ? "#342a21" : "#4a3c2e";
    for (let i = 3 * u; i < W; i += 8 * u) g.fillRect(i, floorY, u, H - floorY);
    if (s.coral) {
      // a potted plant
      const ox = big ? 10 : 1;
      g.fillStyle = "#8a5a3c";
      g.fillRect(ox + u, floorY - 4 * u, 4 * u, 4 * u);
      g.fillStyle = "#5aa86a";
      g.fillRect(ox + 2 * u, floorY - 9 * u, u, 5 * u);
      g.fillRect(ox, floorY - 8 * u, 2 * u, u);
      g.fillRect(ox + 3 * u, floorY - 7 * u, 2 * u, u);
    }
    const bx = W - 18 * u,
      by = floorY - 13 * u;
    const box = () => {
      g.fillStyle = "#a07a4a";
      g.fillRect(bx, by, 17 * u, 13 * u);
      g.fillStyle = "#86643a";
      g.fillRect(bx, by, 17 * u, 2 * u);
      g.fillRect(bx + 8 * u, by + 2 * u, u, 11 * u);
    };
    box();
    if (s.router) {
      // on top of the box
      const rx = bx + 4 * u;
      g.fillStyle = "#2b3442";
      g.fillRect(rx, by - 3 * u, 9 * u, 3 * u);
      g.fillRect(rx + 7 * u, by - 7 * u, u, 4 * u);
      g.fillStyle = "#6cc07a";
      g.fillRect(rx + u, by - 2 * u, u, u);
      g.fillStyle = "#5aa9e6";
      g.fillRect(rx + 3 * u, by - 2 * u, u, u);
    }
    this.props(g, W, u, floorY, big ? 10 : 1, now, still);
    const sprite = this.pet === "cat" ? CAT : DOG;
    const colours = { ...(this.pet === "cat" ? CAT_COLOURS : DOG_COLOURS), ...(s.gold ? GOLD_FUR : {}) };
    const fw = SPRITE_W * px;
    const x = big ? (this.x / Math.max(1, 47 - fw / 2.6)) * (W - fw - 8) + 4 : this.x;
    const y = floorY - SPRITE_H * px + this.y * (big ? 2.3 : 1);
    const pose = POSE[this.mood] ?? "walk";
    const shut = this.mood === "fail" || this.mood === "down" || this.mood === "careful";
    const moving = !still && pose === "walk" && SPEED[this.mood] > 0 && !this.hide;
    const step = moving ? Math.floor(now / 180) % 2 : 0;
    const wag = !still && this.pet === "dog" && this.mood !== "sleep" ? Math.round(Math.sin(now / 120)) : 0;
    const spin = this.spinTransform(g, x + fw / 2, y + 6.5 * px, now);
    sprite[pose].forEach((row, ry) => {
      for (let rx = 0; rx < SPRITE_W; rx++) {
        let k = row[rx];
        if (k === ".") continue;
        if (shut && k === "E") k = "O";
        const sx = this.dir === 1 ? rx : SPRITE_W - 1 - rx;
        const dx = ry >= 11 && pose === "walk" ? step * (rx < 9 ? 1 : -1) * 0.5 : 0;
        const dy = rx <= 3 && ry <= 7 && pose === "walk" ? wag * 0.5 : 0;
        g.fillStyle = colours[k];
        g.fillRect(x + (sx + dx) * px, y + (ry + dy) * px, px, px);
      }
    });
    if (s.owned.includes("songkok") && pose !== "curl") songkok(g, x + (this.dir === 1 ? 11 : SPRITE_W - 16) * px, y - 2 * px, px);
    if (spin) g.restore();
    this.overlay(g, W, H, u, floorY, now, still, false);
    if (this.mood === "eat") {
      const ex = this.dir === 1 ? x + fw : x - 7 * u;
      g.fillStyle = "#5aa9e6";
      g.fillRect(ex, floorY - 2 * u, 7 * u, 2 * u);
      g.fillStyle = "#b9c6d2";
      g.fillRect(ex + u, floorY - 4 * u, 5 * u, 2 * u);
    }
    if (this.hide) box();
    if (this.mood === "sleep") {
      g.fillStyle = "rgba(216,222,233,.7)";
      g.font = `${big ? 18 : 8}px monospace`;
      g.fillText("z".repeat((still ? 2 : Math.floor(now / 700) % 3) + 1), x + fw * (this.dir === 1 ? 0.6 : 0.1), y + 4 * px);
    }
    if (this.mood === "touch" && !big) {
      const ax = W / 2,
        ay = 3 + (still ? 0 : Math.round(Math.sin(now / 200)));
      g.fillStyle = "#e5a83b";
      g.fillRect(ax - 0.5, ay, 1.5, 5);
      g.fillRect(ax - 2, ay + 1.5, 4.5, 1);
      g.fillRect(ax - 1.5, ay + 0.5, 3.5, 1);
    }
  }
}

const POSE: Partial<Record<Mood, Pose>> = { sleep: "curl", watch: "sit", careful: "sit", fail: "sit", down: "sit", touch: "sit", alarm: "sit" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
