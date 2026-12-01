// The update animations: one plays in the small window while an update
// installs (random, or the one picked in Settings -> About).
import * as sampan from "./sampan.anim.js";
import * as six from "./six.anim.js";
import * as legend from "./legend.anim.js";
import * as local from "./local.anim.js";
import * as views from "./views.anim.js";
import * as final from "./final.anim.js";
import IDS from "./ids.json";

interface Pack {
  CTL: { loading: boolean | null; prog: number | null; version: string; startup?: boolean };
  designs: Record<string, unknown>;
  run: (d: unknown, ctx: CanvasRenderingContext2D, t: number, dt: number, st: Record<string, unknown>, now: number) => string;
}

export interface UpdateAnim {
  id: string;
  name: string;
  blurb: string;
  pack: Pack;
  key: string;
  /** Logical size; smooth ones are drawn at twice this. */
  W: number;
  H: number;
  pixel: boolean;
  /** When "installing" ends in the preview timeline (seconds). */
  L: number;
  /** When the ending (the "boom") starts. */
  BOOM: number;
  /** When the new window is fully shown. */
  END: number;
  /** Preview loop length. */
  TOTAL: number;
}

type Row = [id: string, name: string, blurb: string, pack: Pack, key: string, W: number, H: number, pixel: boolean, phases: [number, number, number, number], hold: number];
const ROWS: Row[] = [
  ["sampan-first", "Sampan (first draft)", "The very first one: a jetty at dusk, a speech bubble and a white flash.", sampan, "sampanFirst", 180, 120, true, [7, 3.2, 2.6, 1.4], 1.2],
  ["sampan", "Sampan", "A sunset sampan, a camera-flash photo of the catch, and a confetti boom.", sampan, "sampan", 180, 120, true, [7, 4.4, 3.6, 2.8], 1.4],
  ["pocket", "Pocket", "A four-colour handheld: a pellet trail, a typed-out dialog box, stars.", six, "pocket", 160, 100, true, [5, 2.6, 2.4, 2.2], 1.4],
  ["ink", "Ink", "Ink silhouettes and a red sun; a red seal stamps the version.", six, "ink", 160, 100, true, [5, 2.6, 2.4, 2.2], 1.4],
  ["terminal", "Terminal", "Green phosphor with a typing log; the screen switches off and on.", six, "term", 160, 100, true, [5, 2.6, 2.4, 2.2], 1.4],
  ["sunset", "Sunset", "Flat sunset bands, wavy letters, confetti and shockwaves.", six, "sunset", 160, 100, true, [5, 2.6, 2.4, 2.2], 1.4],
  ["ice", "Ice fishing", "A red parka over an ice hole; the ice cracks and shatters.", six, "ice", 160, 100, true, [5, 2.6, 2.4, 2.2], 1.4],
  ["arcade", "Arcade", "Neon, a running score, NEW RECORD! and a chunky pixel blast.", six, "arcade", 160, 100, true, [5, 2.6, 2.4, 2.2], 1.4],
  ["abyss", "Abyss", "Glowing deep sea; the camera rides the catch up, then light builds the window.", legend, "abyss", 192, 120, true, [5.5, 3.6, 2.6, 2.6], 1.4],
  ["storm", "Storm", "A golden legend, lightning on the rod, a rainbow, and a shower of coins.", legend, "storm", 192, 120, true, [5.5, 4.0, 2.8, 2.6], 1.4],
  ["kampung", "Kampung", "Lanterns light up over the river; fireworks spell the version.", local, "kampung", 192, 120, true, [5.5, 3.4, 3.0, 3.0], 1.4],
  ["wayang", "Wayang", "Shadow puppets behind a lamp-lit screen; the gunungan opens the window.", local, "wayang", 192, 120, true, [5.5, 3.4, 2.8, 3.0], 1.4],
  ["cosmic", "Cosmic", "An astronaut fishing off a tiny planet; a black hole, then a big bang.", local, "cosmic", 192, 120, true, [5.5, 3.2, 3.0, 3.2], 1.4],
  ["koi", "Koi pond", "Straight down from above: lotus flowers bloom, ripples freeze into glass.", views, "pond", 160, 120, true, [6, 3.6, 2.8, 3.4], 1.6],
  ["first-person", "First person", "Your own hands and rod at dawn; it slaps the lens, then you blink awake.", views, "pov", 192, 108, true, [6, 3.4, 2.8, 3.0], 1.6],
  ["paper", "Paper craft", "Folded paper: a fan unfolds, and the origami fish unfolds into the window.", views, "paper", 480, 300, false, [6, 3.6, 3.0, 3.6], 1.6],
  ["island", "Tiny island", "An isometric island: a pier built plank by plank, then the island flips.", final, "island", 192, 120, true, [6, 3.6, 2.8, 2.8], 1.6],
  ["below", "From below", "From the riverbed: a rising bubble, bubble letters, and the sky opening.", final, "below", 192, 120, true, [6, 3.4, 3.0, 2.8], 1.6],
  ["comic", "Comic", "Inked panels, SPLASH! and BOOM!, then the page turns.", final, "comic", 480, 300, false, [6, 3.2, 2.8, 3.2], 1.6],
  ["led", "LED board", "A dot-matrix sign that glitches, powers down and spins away.", final, "led", 480, 300, false, [6, 3.2, 3.0, 3.2], 1.6],
  ["watercolour", "Watercolour", "The painting is the progress bar; a wash dries into the window.", final, "water", 480, 300, false, [6.5, 3.2, 3.0, 3.2], 1.6],
  ["hologram", "Hologram", "A 3D wireframe scan; the scene breaks into points that build the window.", final, "holo", 480, 300, false, [6, 3.4, 3.0, 3.2], 1.6],
];

export const UPDATE_ANIMATIONS: UpdateAnim[] = ROWS.map(([id, name, blurb, pack, key, W, H, pixel, [l, c, s, b], hold]) => ({
  id, name, blurb, pack, key, W, H, pixel, L: l, BOOM: l + c + s, END: l + c + s + b, TOTAL: l + c + s + b + hold,
}));

/** Used as the loading screen when Siakap starts (designs 1-8). */
export const STARTUP_IDS = ["pocket", "ink", "terminal", "sunset", "ice", "arcade", "abyss", "storm"];

/** The ids in the same order as ids.json (which the backend checks too). */
export const ANIMATION_IDS: string[] = IDS;

export function animById(id: string): UpdateAnim | undefined {
  return UPDATE_ANIMATIONS.find((a) => a.id === id);
}

/** The setting's choice, or a random one for "random" (or anything unknown). */
export function pickAnimation(setting: string, rnd = Math.random): UpdateAnim {
  return animById(setting) ?? UPDATE_ANIMATIONS[Math.floor(rnd() * UPDATE_ANIMATIONS.length) % UPDATE_ANIMATIONS.length];
}

export interface PlayOptions {
  version: string;
  /** While an update installs: real progress. Without it, the preview timeline plays. */
  progress?: () => { done: boolean; prog: number };
  /** Hold the installing part (failed install). */
  frozen?: () => boolean;
  onCaption?: (text: string) => void;
  /** Called once when the new window has been shown for a moment. */
  onEnd?: () => void;
  loop?: boolean;
  speed?: () => number;
  /**
   * Siakap starting: about a second of the opening scene, then straight to the
   * ending (the new window appearing). `onEnd` when it has played.
   */
  startup?: boolean;
}

export interface Player {
  stop(): void;
  restart(from?: number): void;
}

/** Play an animation on a canvas until stopped. */
export function play(canvas: HTMLCanvasElement, anim: UpdateAnim, opts: PlayOptions): Player {
  const scale = anim.pixel ? 1 : 2;
  canvas.width = anim.W * scale;
  canvas.height = anim.H * scale;
  canvas.classList.toggle("pixel", anim.pixel);
  canvas.style.aspectRatio = `${anim.W} / ${anim.H}`;
  const ctx = canvas.getContext("2d")!;
  const design = anim.pack.designs[anim.key];
  let t = 0;
  let st: Record<string, unknown> = { parts: [] };
  let doneAt: number | null = null;
  let fillFrom: number | null = null;
  let fillAt = 0;
  let lastProg = 0;
  let ended = false;
  let raf = 0;
  let last = performance.now();
  let lastCap = "";
  let broken = false;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000) * (opts.speed?.() ?? 1);
    last = now;
    const ctl = anim.pack.CTL;
    ctl.version = opts.version;
    ctl.startup = !!opts.startup;
    let tv: number;
    if (opts.startup) {
      t += dt;
      const OPEN = 0.8;
      if (t < OPEN) {
        ctl.loading = true;
        ctl.prog = Math.min(1, t / OPEN);
        tv = t;
      } else {
        ctl.loading = false;
        ctl.prog = null;
        tv = anim.BOOM + (t - OPEN);
      }
    } else if (opts.progress) {
      const p = opts.progress();
      // When the install finishes, the bar first fills up to 100 % (0.8 s).
      if (p.done && fillFrom === null) ((fillFrom = lastProg), (fillAt = t));
      if (fillFrom !== null && doneAt === null && t - fillAt >= 0.8) doneAt = t;
      if (doneAt === null || opts.frozen?.()) {
        ctl.loading = true;
        if (fillFrom !== null) ctl.prog = fillFrom + (1 - fillFrom) * Math.min(1, (t - fillAt) / 0.6);
        else ctl.prog = lastProg = Math.max(lastProg, Math.max(0, Math.min(1, p.prog)));
        if (!opts.frozen?.()) t += dt;
        tv = t;
      } else {
        t += dt;
        ctl.loading = false;
        ctl.prog = null;
        tv = anim.L + (t - doneAt);
      }
    } else {
      t += dt;
      ctl.loading = null;
      ctl.prog = null;
      tv = t;
      if (opts.loop && tv > anim.TOTAL) {
        t = 0;
        tv = 0;
        st = { parts: [] };
      }
    }
    if (!broken) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.filter = "none";
      ctx.imageSmoothingEnabled = !anim.pixel;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      try {
        const cap = anim.pack.run(design, ctx, tv, dt, st, now / 1000) ?? "";
        if (cap !== lastCap) opts.onCaption?.((lastCap = cap));
      } catch (e) {
        // A drawing bug must never hold up an update: stop drawing, and still
        // finish as soon as the install has.
        broken = true;
        console.error("update animation", anim.id, e);
        opts.onCaption?.("Installing…");
      }
    }
    const shown = broken ? !opts.progress || doneAt !== null : tv >= anim.END + (opts.startup ? 0.1 : 0.8);
    if (!ended && shown && (opts.startup || (opts.progress ? doneAt !== null && !opts.frozen?.() : !opts.loop))) {
      ended = true;
      opts.onEnd?.();
    }
  };
  raf = requestAnimationFrame(frame);
  return {
    stop: () => cancelAnimationFrame(raf),
    restart: (from = 0) => {
      t = from;
      st = { parts: [] };
      doneAt = null;
      fillFrom = null;
      lastProg = 0;
      ended = false;
      broken = false;
    },
  };
}
