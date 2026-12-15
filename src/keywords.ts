// Keyword highlighting, like MobaXterm's: colours common status words in text
// the program left in the default colour. Text a program coloured itself is never touched.
import type { IDecoration, IMarker, Terminal } from "@xterm/xterm";

export type KeywordTone = "good" | "bad" | "warn";

const WORDS: Record<KeywordTone, string[]> = {
  good: ["up", "ok", "success", "successful", "pass", "passed", "match", "matched", "connected", "online", "enabled", "excellent", "in-service"],
  bad: ["down", "error", "errors", "fail", "failed", "failure", "fatal", "mismatch", "unmatched", "denied", "refused", "disconnected", "offline", "timeout", "unreachable", "out-of-service"],
  warn: ["warn", "warning", "warnings", "degraded", "unknown", "unverified"],
};
const TONE = new Map(Object.entries(WORDS).flatMap(([tone, ws]) => ws.map((w) => [w, tone as KeywordTone])));
// Whole words only: "up" in "update" or "backup" stays plain. Hyphenated words are looked up whole
// ("in-service"), then part by part ("link-down" colours "down").
const WORD_RE = /(?<![A-Za-z0-9_-])[A-Za-z]+(?:-[A-Za-z]+)*(?![A-Za-z0-9_])/g;

export interface KeywordHit { start: number; end: number; tone: KeywordTone }

/** Status words in one line of text (indexes are character positions). */
export function findKeywords(line: string): KeywordHit[] {
  const out: KeywordHit[] = [];
  for (const m of line.matchAll(WORD_RE)) {
    const tone = TONE.get(m[0].toLowerCase());
    if (tone) {
      out.push({ start: m.index, end: m.index + m[0].length, tone });
      continue;
    }
    let at = m.index;
    for (const part of m[0].split("-")) {
      const t = TONE.get(part.toLowerCase());
      if (t) out.push({ start: at, end: at + part.length, tone: t });
      at += part.length + 1;
    }
  }
  return out;
}

/** Re-colours the visible screen of one terminal shortly after output arrives. */
export class KeywordHighlighter {
  private marks: { marker: IMarker; deco: IDecoration | undefined }[] = [];
  private timer = 0;
  private term: Terminal;
  private colours: () => Record<KeywordTone, string> | null;

  constructor(term: Terminal, colours: () => Record<KeywordTone, string> | null) {
    this.term = term;
    this.colours = colours;
    term.onWriteParsed(() => this.schedule());
  }

  schedule() {
    if (this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      try {
        this.scan();
      } catch {
        // The pane was closed while the timer was pending.
      }
    }, 60);
  }

  private scan() {
    const colours = this.colours();
    const b = this.term.buffer.active;
    // Scrollback keeps its colours; the live screen is redone because programs rewrite it.
    const top = colours ? b.baseY : -1;
    this.marks = this.marks.filter((m) => {
      if (m.marker.isDisposed || m.marker.line >= top) {
        m.deco?.dispose();
        m.marker.dispose();
        return false;
      }
      return true;
    });
    // Full-screen programs (vim, htop) draw their own screen.
    if (!colours || b.type === "alternate") return;
    const cursorLine = b.baseY + b.cursorY;
    for (let y = b.baseY; y < b.baseY + this.term.rows; y++) {
      const line = b.getLine(y);
      if (!line) continue;
      // One character per cell, so a string index is a column (wide or combined glyphs become placeholders).
      let text = "";
      for (let x = 0; x < line.length; x++) {
        const ch = line.getCell(x)?.getChars() ?? "";
        text += ch.length === 1 ? ch : ch ? "\u0000" : " ";
      }
      for (const hit of findKeywords(text)) {
        let plain = true;
        for (let x = hit.start; x < hit.end && plain; x++) plain = line.getCell(x)?.isFgDefault() ?? false;
        if (!plain) continue;
        const marker = this.term.registerMarker(y - cursorLine);
        const deco = this.term.registerDecoration({ marker, x: hit.start, width: hit.end - hit.start, foregroundColor: colours[hit.tone] });
        this.marks.push({ marker, deco });
      }
    }
  }
}
