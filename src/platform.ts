// Which desktop the app runs on, and the app-shortcut modifier for it.

const ua = typeof navigator === "undefined" ? "" : `${navigator.platform} ${navigator.userAgent}`;
export const isMac = /Mac/.test(ua) && !/iPhone|iPad/.test(ua);
export const isWindows = /Win/.test(ua);

/**
 * App shortcuts: Ctrl+Shift+<key> everywhere, and also ⌘+<key> on a Mac
 * (⌘T new tab, ⌘C copy, ⌘V paste, ⌘F find...). Ctrl alone always goes to the
 * terminal, so Ctrl+C still interrupts the program.
 */
export function appShortcut(e: KeyboardEvent): boolean {
  if (e.altKey) return false;
  if (e.ctrlKey && e.shiftKey && !e.metaKey) return true;
  return isMac && e.metaKey && !e.ctrlKey;
}

/** How to write a shortcut on this computer: "Ctrl+Shift+T" or "⌘T". */
export function keyLabel(ctrlShift: string): string {
  if (!isMac) return ctrlShift;
  return ctrlShift.replace(/Ctrl\+Shift\+([A-Z])\b/g, "⌘$1");
}

/**
 * Show the Key button (move a security key between Windows and WSL)? Only on
 * Windows. "auto": only when usbipd-win and WSL are both installed, since
 * without them the button can't do anything (e.g. a key used in a VM instead).
 */
export function keyButtonVisible(windows: boolean, mode: string | undefined, avail: { usbipd: boolean; wsl: boolean } | null): boolean {
  if (!windows || mode === "never") return false;
  if (mode === "always") return true;
  return !!avail && avail.usbipd && avail.wsl;
}

/**
 * The Key button's colour: "on" (green) = a key is attached to WSL, "off"
 * (amber) = a key is plugged in but on Windows, "na" (grey) = no key found,
 * or usbipd-win / WSL missing. "" while not known yet.
 */
export function keyState(usable: boolean, presence: { connected: boolean; attached: boolean } | null): { state: "on" | "off" | "na" | ""; title: string } {
  if (!usable) return { state: "na", title: "Security key: not available here (needs usbipd-win and WSL)" };
  if (!presence) return { state: "", title: "Move your security key between Windows and WSL (usbipd)" };
  if (presence.attached) return { state: "on", title: "Security key: attached to WSL. Click to detach it back to Windows." };
  if (presence.connected) return { state: "off", title: "Security key: on Windows, not attached to WSL. Click to attach it." };
  return { state: "na", title: "Security key: none found. Plug it in." };
}

/**
 * Where a local shell is, for the status bar: the WSL distro from the shell id
 * and the folder from the window title most shells set ("user@host: ~/src").
 */
export function localWhere(shellId: string, title: string): { distro: string; folder: string } {
  const distro = shellId.startsWith("wsl:") ? shellId.slice(4) : "";
  const m = /^[^@\s]+@[^:\s]+:\s*(.+)$/.exec(title.trim());
  return { distro, folder: m ? m[1] : title };
}
