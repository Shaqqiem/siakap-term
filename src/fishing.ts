// Fishing (Beta): a small pixel-art fishing game in its own tab.
//
// Hold to cast (longer = further), move the hook with the mouse or ↑ ↓,
// strike when a fish bites ("!"), then hold to reel in: ease off when the
// line gets tight or it snaps. Runs only while its tab is in front.
import { kapi } from "./companion";
import { FISH_SPECS, fightStep, pickKind, points, record, rollWeight, streakBonus, type Book, type BookKey, type Fight, type FishKind } from "./fishlogic";
import { FISH, GOLD, paintFish } from "./screensaver";
import { isRoyal } from "./kapistate";
import { play } from "./sound";
import { h, modal } from "./ui";

type State = "ready" | "charging" | "flying" | "waiting" | "bite" | "reeling" | "result";

interface Swimmer {
  kind: FishKind;
  kg: number;
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  wag: number;
  /** Seconds until it may be interested in the hook again. */
  calm: number;
  mode: "swim" | "approach" | "nibble" | "flee";
  timer: number;
  /** The 1-in-10,000 crowned siakap. */
  crown: boolean;
}

const PALETTES: Record<FishKind, Record<string, string> | null> = {
  siakap: null,
  golden: GOLD,
  tilapia: { B: "#55705a", S: "#9db59c", L: "#d7e3cf", F: "#6b8a6b", T: "#7a9878", E: "#e05a47", P: "#1b1b1b" },
  keli: { B: "#2f2b29", S: "#4b4440", L: "#8b7f75", F: "#3a3431", T: "#3a3431", E: "#d9c36a", P: "#111111" },
  kembung: { B: "#2c5b8f", S: "#7fb0d8", L: "#e8f1f8", F: "#3d6fa3", T: "#3d6fa3", E: "#f1c40f", P: "#111111" },
  boot: null,
};
const SCALE: Record<FishKind, number> = { siakap: 1, golden: 1.15, tilapia: 0.7, keli: 0.85, kembung: 0.6, boot: 1 };
const BOOT = ["..BBBB....", "..BBBB....", "..BBBB....", "..BBBBBBB.", ".BBBBBBBBB", "SSSSSSSSSS"];

const BEST_KEY = "siakap.fishing.best";
const BOOK_KEY = "siakap.fishing.book";
type Best = { score: number; kg: number; name: string; streak?: number };
function load<T>(key: string, ok: (v: any) => boolean, empty: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    if (v && ok(v)) return v;
  } catch {
    /* storage unavailable */
  }
  return empty;
}
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
}

const SHADOW = { B: "#232c38", S: "#232c38", L: "#2b3542", F: "#232c38", T: "#232c38", E: "#2b3542", P: "#2b3542" };
/** A small picture of a kind for the book; a dark shape until it has been caught. */
function bookArt(kind: FishKind, caught: boolean, crown = false): HTMLCanvasElement {
  const s = 3;
  const cv = h("canvas", { class: "fish-book-art", "aria-hidden": "true" }) as HTMLCanvasElement;
  cv.width = FISH[0].length * s + 4;
  cv.height = (FISH.length + 3) * s;
  const g = cv.getContext("2d")!;
  if (kind === "boot") BOOT.forEach((row, ry) => [...row].forEach((c, rx) => c !== "." && ((g.fillStyle = !caught ? SHADOW.B : c === "B" ? "#4a3a2a" : "#2a2a2a"), g.fillRect(14 + rx * s, 6 + ry * s, s, s))));
  else paintFish(g, 2, 3 * s, s, 1, null, 0, caught ? (PALETTES[kind] ?? undefined) : SHADOW, crown);
  return cv;
}

function openBook(book: Book, best: Best) {
  const keys: BookKey[] = [...(Object.keys(FISH_SPECS) as FishKind[]), ...(book.royal ? ["royal" as const] : [])];
  const found = keys.filter((k) => k !== "royal" && book[k]).length;
  void modal<void>(
    "Fish book",
    (close) => {
      const ok = h("button", { class: "primary", onclick: () => close() }, "Close");
      const rows = keys.map((k) => {
        const p = book[k];
        const kind: FishKind = k === "royal" ? "siakap" : k;
        const name = k === "royal" ? "Royal siakap" : FISH_SPECS[k].name;
        return h(
          "div",
          { class: `fish-book-row${p ? "" : " unknown"}` },
          bookArt(kind, !!p, k === "royal"),
          h("div", {}, h("div", { class: "fish-book-name" }, p ? name : "???"), h("div", { class: "muted small" }, p ? `Caught ${p.n} · biggest ${p.bestKg} kg · first on ${p.first}` : "Not caught yet")),
        );
      });
      return {
        body: h(
          "div",
          { class: "fish-book" },
          h("p", { class: "muted small" }, `${found} of ${Object.keys(FISH_SPECS).length} found${best.streak ? ` · longest streak ${best.streak}` : ""}`),
          ...rows,
        ),
        actions: [ok],
        focus: ok,
      };
    },
    { dismissValue: undefined },
  );
}

export function buildFishing(accent: () => string): HTMLElement {
  const canvas = h("canvas", { class: "fish-canvas", role: "img", "aria-label": "Fishing game", tabindex: 0 }) as HTMLCanvasElement;
  const status = h("div", { class: "fish-status", "aria-live": "polite" }, "Hold the mouse button (or Space) to cast.");
  const scoreEl = h("span", { class: "fish-score mono" });
  const log = h("div", { class: "fish-log small" });
  const g = canvas.getContext("2d")!;
  const rng = Math.random;

  let best = load<Best>(BEST_KEY, (v) => typeof v.score === "number", { score: 0, kg: 0, name: "" });
  const book = load<Book>(BOOK_KEY, (v) => typeof v === "object", {});
  let score = 0;
  let streak = 0;
  let state: State = "ready";
  let power = 0;
  let powerDir = 1;
  let holding = false;
  let hook = { x: 0, y: 0, tx: 0, ty: 0, depth: 0.5 };
  let fish: Swimmer[] = [];
  let hooked: Swimmer | null = null;
  let fight: Fight | null = null;
  let resultUntil = 0;
  let W = 0, H = 0, px = 3;
  const bubbles: { x: number; y: number; v: number }[] = [];

  const surface = () => H * 0.26;
  const bottom = () => H - px * 6;
  const rod = () => ({ x: W * 0.12, y: surface() - px * 22 });
  const depthY = (d: number) => surface() + 12 + d * (bottom() - surface() - 24);

  const setStatus = (t: string) => {
    if (status.textContent !== t) status.textContent = t;
  };
  const showScore = () => {
    scoreEl.textContent = `Score ${score}${streak > 1 ? ` · Streak ${streak} (×${streakBonus(streak)})` : ""} · Best ${best.score}${best.kg ? ` · Biggest ${best.name} ${best.kg} kg` : ""}`;
  };
  showScore();

  function spawn(initial = false): Swimmer {
    const kind = pickKind(rng);
    const s = FISH_SPECS[kind];
    const dir: 1 | -1 = rng() < 0.5 ? 1 : -1;
    const d = s.depth[0] + (s.depth[1] - s.depth[0]) * rng();
    return {
      kind,
      kg: rollWeight(kind, rng),
      x: initial ? W * (0.25 + 0.7 * rng()) : dir === 1 ? -80 : W + 80,
      y: depthY(d),
      dir,
      speed: s.speed * W * (0.7 + 0.6 * rng()),
      wag: rng() * 6,
      calm: 1 + rng() * 3,
      mode: "swim",
      timer: 0,
      crown: kind === "siakap" && isRoyal(rng()),
    };
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    W = Math.max(320, Math.round(r.width));
    H = Math.max(240, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    px = Math.max(2, Math.round(H / 170));
    if (!fish.length) fish = Array.from({ length: 8 }, () => spawn(true));
    if (state === "ready") resetHook();
  }
  function resetHook() {
    const r = rod();
    hook = { x: r.x + px * 10, y: r.y, tx: r.x + px * 10, ty: r.y, depth: hook.depth || 0.5 };
  }

  // ---- input
  const press = () => {
    canvas.focus();
    holding = true;
    if (state === "ready") {
      state = "charging";
      power = 0;
      powerDir = 1;
    } else if (state === "bite" && hooked) {
      // Struck in time: the fight starts.
      play("click");
      const spec = FISH_SPECS[hooked.kind];
      fight = { distance: hook.x - rod().x, maxLine: W * 1.1, tension: 0.15, strength: spec.strength, surge: 0 };
      state = "reeling";
    } else if (state === "waiting") {
      // Too early: anything nibbling swims off.
      for (const f of fish) if (f.mode === "nibble" || f.mode === "approach") ((f.mode = "flee"), (f.calm = 4));
    } else if (state === "result" && performance.now() > resultUntil) {
      state = "ready";
      resetHook();
    }
  };
  const release = () => {
    holding = false;
    if (state === "charging") {
      state = "flying";
      play("click");
      const r = rod();
      hook.tx = r.x + px * 14 + power * (W * 0.82 - r.x);
      hook.ty = depthY(hook.depth);
    }
  };
  canvas.addEventListener("pointerdown", (e) => (e.preventDefault(), canvas.setPointerCapture(e.pointerId), press()));
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointermove", (e) => {
    if (state !== "waiting" && state !== "flying") return;
    const r = canvas.getBoundingClientRect();
    const y = e.clientY - r.top;
    hook.depth = Math.min(1, Math.max(0, (y - surface() - 12) / (bottom() - surface() - 24)));
  });
  canvas.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) press();
    } else if (e.key === "ArrowUp" || e.key === "w") (e.preventDefault(), (hook.depth = Math.max(0, hook.depth - 0.08)));
    else if (e.key === "ArrowDown" || e.key === "s") (e.preventDefault(), (hook.depth = Math.min(1, hook.depth + 0.08)));
    else if (e.key === "Escape" && state !== "ready") {
      e.preventDefault();
      if (state === "reeling") setStatus(lose("Reeled in empty."));
      ((state = "ready"), (hooked = null), (fight = null), resetHook());
    }
  });
  canvas.addEventListener("keyup", (e) => {
    if (e.key === " " || e.key === "Enter") (e.preventDefault(), release());
  });

  function finish(text: string, kind: "ok" | "fail") {
    if (kind === "fail") text = lose(text);
    state = "result";
    resultUntil = performance.now() + 700;
    play(kind === "ok" ? "chime" : "fail");
    setStatus(`${text} Click or press Space to cast again.`);
    if (hooked) {
      hooked.mode = "flee";
      hooked.calm = 6;
      if (kind === "ok") fish = fish.filter((f) => f !== hooked).concat(spawn());
    }
    hooked = null;
    fight = null;
  }

  /** A lost fish ends the streak. */
  function lose(text: string): string {
    const had = streak;
    streak = 0;
    showScore();
    return had > 1 ? `${text} Streak of ${had} over.` : text;
  }

  // ---- update
  function update(dt: number) {
    const t = performance.now() / 1000;
    for (const f of fish) {
      f.wag = Math.sin(t * 8 + f.x * 0.05);
      f.calm = Math.max(0, f.calm - dt);
      if (f === hooked) continue;
      const spec = FISH_SPECS[f.kind];
      if (f.mode === "flee") {
        f.x += f.dir * spec.speed * W * 3 * dt;
        if (f.calm <= 0) f.mode = "swim";
      } else if (f.mode === "approach" || f.mode === "nibble") {
        const dx = hook.x - (f.x + (f.dir === 1 ? 20 * px * SCALE[f.kind] : 0));
        const dy = hook.y - (f.y + 5 * px);
        if (f.mode === "approach") {
          // The facing is set once when it turns towards the hook; flipping it
          // here would move its mouth to the other end and it would never arrive.
          f.x += Math.sign(dx) * Math.min(Math.abs(dx), spec.speed * W * 1.6 * dt + 10 * dt);
          f.y += Math.sign(dy) * Math.min(Math.abs(dy), 40 * dt);
          if (Math.abs(dx) < 6 && Math.abs(dy) < 8) ((f.mode = "nibble"), (f.timer = 0.6 + rng() * 1.4));
        } else {
          f.timer -= dt;
          if (f.timer <= 0 && state === "waiting") {
            state = "bite";
            hooked = f;
            f.timer = 0.9; // the strike window
            play("enter");
          }
        }
      } else {
        f.x += f.dir * spec.speed * W * dt * (f.kind === "boot" ? 0 : 1);
        if (f.x < -120 || f.x > W + 120) Object.assign(f, spawn());
        // Interested in a hook close by?
        if (state === "waiting" && !hooked && f.calm <= 0 && Math.abs(f.x - hook.x) < W * 0.25 && Math.abs(f.y - hook.y) < H * 0.22) {
          const turn = () => {
            f.mode = "approach";
            f.dir = hook.x >= f.x + 10 * px * SCALE[f.kind] ? 1 : -1;
          };
          const busy = fish.some((o) => o.mode === "approach" || o.mode === "nibble");
          if (!busy && f.kind !== "boot" && rng() < 0.55 * dt) turn();
          else if (!busy && f.kind === "boot" && rng() < 0.15 * dt) turn();
        }
      }
    }
    if (rng() < 2 * dt) bubbles.push({ x: rng() * W, y: bottom(), v: 20 + rng() * 30 });
    for (const b of bubbles) b.y -= b.v * dt;
    while (bubbles.length && bubbles[0].y < surface()) bubbles.shift();

    const r = rod();
    switch (state) {
      case "ready":
        setStatus("Hold the mouse button (or Space) to cast. Longer = further.");
        break;
      case "charging":
        power += powerDir * dt * 0.9;
        if (power >= 1) ((power = 1), (powerDir = -1));
        if (power <= 0) ((power = 0), (powerDir = 1));
        setStatus("Let go to cast.");
        break;
      case "flying": {
        hook.x += (hook.tx - hook.x) * Math.min(1, dt * 3);
        const target = hook.x >= hook.tx - 4 ? depthY(hook.depth) : Math.min(hook.ty, surface());
        hook.y += (target - hook.y) * Math.min(1, dt * 2.5);
        if (Math.abs(hook.x - hook.tx) < 4 && hook.y > surface()) {
          state = "waiting";
          play("splash");
        }
        break;
      }
      case "waiting":
        hook.y += (depthY(hook.depth) - hook.y) * Math.min(1, dt * 3);
        setStatus("Waiting for a bite. Move the hook up or down with the mouse or ↑ ↓.");
        break;
      case "bite":
        if (hooked) {
          hooked.timer -= dt;
          if (hooked.timer <= 0) {
            hooked.mode = "flee";
            hooked.calm = 4;
            hooked = null;
            state = "waiting";
            setStatus(lose("Too slow, it got away. Wait for the next one."));
            break;
          }
        }
        setStatus("! A bite! Click or press Space now!");
        break;
      case "reeling":
        if (fight && hooked) {
          const res = fightStep(fight, holding, dt, rng);
          hook.x = r.x + px * 10 + Math.max(0, fight.distance);
          hook.y += (surface() + 6 - hook.y) * Math.min(1, dt * (holding ? 0.8 : 0.3)) + (fight.surge > 0 ? Math.sin(t * 40) * 1.5 : 0);
          hooked.x = hook.x - (hooked.dir === 1 ? 20 * px * SCALE[hooked.kind] : 0);
          hooked.y = hook.y - 5 * px;
          hooked.dir = -1;
          const spec = FISH_SPECS[hooked.kind];
          if (res === "caught") {
            // A boot keeps the streak going but doesn't add to it.
            if (hooked.kind !== "boot") streak++;
            const pts = Math.round(points(hooked.kind, hooked.kg) * (hooked.crown ? 10 : 1) * streakBonus(streak));
            score += pts;
            const page = record(book, hooked.crown ? "royal" : hooked.kind, hooked.kg, new Date().toLocaleDateString("en-CA"));
            save(BOOK_KEY, book);
            const extra = page.isNew ? " New in your fish book!" : page.isRecord ? " A new record for your book!" : "";
            const line = hooked.kind === "boot" ? `An old boot. No points, but well reeled.` : `${spec.name}, ${hooked.kg} kg: ${pts} points.`;
            log.prepend(h("div", {}, hooked.crown ? `♛ ${line}` : hooked.kind === "golden" ? `★ ${line}` : line));
            while (log.childElementCount > 6) log.lastElementChild?.remove();
            if (hooked.kind !== "boot" && hooked.kg > best.kg) best = { ...best, kg: hooked.kg, name: spec.name };
            if (score > best.score) best = { ...best, score };
            if (streak > (best.streak ?? 0)) best = { ...best, streak };
            save(BEST_KEY, best);
            showScore();
            kapi({ e: "catch", kind: hooked.crown ? "royal" : hooked.kind });
            finish((hooked.crown ? `♛ A royal siakap! One in ten thousand. ${hooked.kg} kg, ${pts} points!` : hooked.kind === "golden" ? `★ A golden siakap! ${hooked.kg} kg, ${pts} points!` : `Caught: ${line}`) + extra, "ok");
          } else if (res === "snapped") finish("Snap! The line was too tight.", "fail");
          else if (res === "escaped") finish("It took all your line and got away.", "fail");
          else setStatus(fight.tension > 0.75 ? "Too tight! Let go!" : holding ? "Reeling in... ease off when the line goes red." : "Hold to reel in.");
        }
        break;
      case "result":
        hook.y += (r.y - hook.y) * Math.min(1, dt * 2);
        hook.x += (r.x + px * 10 - hook.x) * Math.min(1, dt * 2);
        break;
    }
  }

  // ---- draw
  function draw() {
    const acc = accent() || "#4ea1ff";
    const css = getComputedStyle(document.documentElement);
    const fg = css.getPropertyValue("--fg").trim() || "#e6edf3";
    const S = surface();
    // Sky and water.
    const sky = g.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, "#1a2740");
    sky.addColorStop(1, "#3c5a7d");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, S);
    const sea = g.createLinearGradient(0, S, 0, H);
    sea.addColorStop(0, "#1f5f7a");
    sea.addColorStop(1, "#08202c");
    g.fillStyle = sea;
    g.fillRect(0, S, W, H - S);
    // Moon and a few clouds.
    g.fillStyle = "#f3efd6";
    g.fillRect(W * 0.8, S * 0.25, px * 6, px * 6);
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.fillRect(W * 0.3, S * 0.3, px * 30, px * 3);
    g.fillRect(W * 0.55, S * 0.5, px * 22, px * 3);
    // Surface ripples.
    const tt = performance.now() / 600;
    g.fillStyle = "rgba(255,255,255,0.18)";
    for (let x = 0; x < W; x += px * 8) g.fillRect(x + ((tt * px * 4) % (px * 8)), S + Math.sin(x * 0.03 + tt) * px, px * 3, px);
    // Bottom: sand and weed.
    g.fillStyle = "#3b3324";
    g.fillRect(0, bottom(), W, H - bottom());
    g.fillStyle = "#2f6b3a";
    for (let i = 0; i < 14; i++) {
      const bx = ((i * 97) % 100) / 100 * W;
      for (let k = 0; k < 6; k++) g.fillRect(bx + Math.sin(tt + k + i) * px, bottom() - k * px * 2, px, px * 2);
    }
    g.fillStyle = "rgba(255,255,255,0.35)";
    for (const b of bubbles) g.fillRect(b.x, b.y, Math.max(2, px - 1), Math.max(2, px - 1));
    // Jetty and angler.
    const r = rod();
    g.fillStyle = "#5a4330";
    g.fillRect(0, S - px * 4, r.x + px * 6, px * 3);
    for (let x = px * 2; x < r.x + px * 6; x += px * 10) g.fillRect(x, S - px * 2, px * 2, px * 10);
    g.fillStyle = acc;
    g.fillRect(r.x - px * 8, S - px * 16, px * 5, px * 8); // body
    g.fillStyle = "#e0b48a";
    g.fillRect(r.x - px * 7, S - px * 20, px * 4, px * 4); // head
    g.fillStyle = "#2a2a2a";
    g.fillRect(r.x - px * 8, S - px * 21, px * 6, px * 2); // hat
    g.fillRect(r.x - px * 8, S - px * 8, px * 2, px * 4);
    g.fillRect(r.x - px * 5, S - px * 8, px * 2, px * 4);
    // Rod.
    g.strokeStyle = "#c9a46a";
    g.lineWidth = Math.max(2, px * 0.7);
    g.beginPath();
    g.moveTo(r.x - px * 4, S - px * 12);
    g.lineTo(r.x + px * 10, r.y);
    g.stroke();
    // Fish.
    for (const f of fish) {
      const s = Math.max(1, Math.round(px * SCALE[f.kind]));
      if (f.kind === "boot") {
        BOOT.forEach((row, ry) => [...row].forEach((c, rx) => c !== "." && ((g.fillStyle = c === "B" ? "#4a3a2a" : "#2a2a2a"), g.fillRect(f.x + rx * s, f.y + ry * s, s, s))));
        continue;
      }
      paintFish(g, f.x, f.y, s, f.dir, null, f.mode === "nibble" ? Math.sin(performance.now() / 60) : f.wag, PALETTES[f.kind] ?? undefined, f.crown);
      if (f.kind === "golden" && Math.sin(performance.now() / 200 + f.x) > 0.6) {
        g.fillStyle = "#fff8c0";
        g.fillRect(f.x + FISH[0].length * s * 0.5, f.y - s * 2, s, s);
      }
    }
    // Line and hook.
    if (state !== "ready" && state !== "charging") {
      g.strokeStyle = fight && fight.tension > 0.75 ? "#ff5a4f" : "rgba(230,230,230,0.8)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(r.x + px * 10, r.y);
      g.quadraticCurveTo((r.x + hook.x) / 2, Math.min(r.y, hook.y) + (state === "reeling" ? 10 : 60), hook.x, hook.y);
      g.stroke();
      g.fillStyle = "#d0d0d0";
      g.fillRect(hook.x - px / 2, hook.y, px, px * 2);
      g.fillStyle = "#e24a3b";
      g.fillRect(hook.x - px, hook.y - px * 2, px * 2, px * 2); // float/bait
    }
    // Bite marker.
    if (state === "bite") {
      g.fillStyle = "#ffd166";
      g.font = `bold ${px * 9}px monospace`;
      g.fillText("!", hook.x + px * 3, hook.y - px * 4);
    }
    // Cast power bar.
    if (state === "charging") bar(r.x - px * 10, r.y - px * 8, px * 30, px * 3, power, acc, "Cast");
    // Fight bars.
    if (state === "reeling" && fight) {
      const tension = Math.min(1, fight.tension);
      bar(W * 0.5 - W * 0.18, px * 6, W * 0.36, px * 4, tension, tension > 0.75 ? "#ff5a4f" : tension > 0.5 ? "#ffb02e" : "#3fb950", "Line tension");
      bar(W * 0.5 - W * 0.18, px * 16, W * 0.36, px * 3, 1 - Math.max(0, fight.distance) / fight.maxLine, acc, "Distance");
    }
    g.fillStyle = fg;
  }
  function bar(x: number, y: number, w: number, hgt: number, v: number, col: string, label: string) {
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fillRect(x - 2, y - 2, w + 4, hgt + 4);
    g.fillStyle = col;
    g.fillRect(x, y, w * Math.max(0, Math.min(1, v)), hgt);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.font = `${Math.max(10, px * 3.5)}px sans-serif`;
    g.fillText(label, x, y - 4);
  }

  // ---- loop: only while the tab is in front
  let last = 0;
  let raf = 0;
  const frame = (now: number) => {
    if (!canvas.isConnected) return; // tab closed
    raf = requestAnimationFrame(frame);
    const visible = canvas.offsetParent !== null && !document.hidden;
    if (!visible) {
      last = 0;
      holding = false;
      return;
    }
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    update(dt);
    draw();
    canvas.dataset.state = state;
  };
  raf = requestAnimationFrame(frame);
  void raf;

  return h(
    "div",
    { class: "fish-page" },
    h(
      "div",
      { class: "fish-head" },
      h("h1", {}, "Fishing ", h("span", { class: "badge beta" }, "Beta")),
      h("div", { class: "fish-head-right" }, scoreEl, h("button", { type: "button", onclick: () => openBook(book, best) }, "Fish book")),
    ),
    h("p", { class: "muted small fish-help" }, "Hold to cast (longer = further) · move the hook with the mouse or ↑ ↓ · when you see ! click or press Space · hold to reel in, let go when the line turns red · Esc reels in."),
    canvas,
    status,
    log,
  );
}
