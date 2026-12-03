// Local keyboard helpers. Keys identify UI controls, never persisted or logged.
export function nextIndex(length: number, current: number, key: string): number | null {
  if (length <= 0) return null;
  switch (key) {
    case "Home": return 0;
    case "End": return length - 1;
    case "ArrowDown": return current < 0 ? 0 : (current + 1) % length;
    case "ArrowUp": return current < 0 ? length - 1 : (current + length - 1) % length;
    default: return null;
  }
}

export function rowActivation(key: string, ownTarget: boolean, repeat: boolean): boolean {
  return ownTarget && !repeat && (key === "Enter" || key === " ");
}

// Snapshot focus only when it is inside the panel. Do not steal focus from a
// modal, a different panel or the lock screen during an asynchronous redraw.
export function rememberFocus(panel: HTMLElement, fallbackKey?: string): () => void {
  const active = document.activeElement;
  const key = active instanceof HTMLElement && panel.contains(active) ? active.dataset.focusKey : undefined;
  return () => {
    if (!key || (document.activeElement !== document.body && document.activeElement !== active)) return;
    const nodes = [...panel.querySelectorAll<HTMLElement>("[data-focus-key]")];
    const target = nodes.find((el) => el.dataset.focusKey === key);
    const visible = (el: HTMLElement | undefined): boolean => !!el && !el.matches(":disabled") && !el.closest("[inert]") && !!el.getClientRects().length;
    // Row actions are deliberately hidden until their parent row has focus.
    if (target && !visible(target)) {
      const row = target.closest<HTMLElement>(".row");
      const parent = row?.tabIndex === 0 ? row : row?.querySelector<HTMLElement>(".folder-toggle") ?? undefined;
      if (parent && visible(parent)) parent.focus({ preventScroll: true });
    }
    const fallback = nodes.find((el) => el.dataset.focusKey === fallbackKey);
    if (target && visible(target)) target.focus({ preventScroll: true });
    else if (fallback && visible(fallback)) fallback.focus({ preventScroll: true });
  };
}

// A context/menu button can be activated by pointer, Enter or Space. Position
// the keyboard menu from the focused row, not the browser's (0,0) mouse event.
export function keyboardMenu(event: KeyboardEvent): boolean {
  return event.key === "ContextMenu" || (event.shiftKey && event.key === "F10");
}
