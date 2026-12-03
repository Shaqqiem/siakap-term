/** Decorative motion follows both Windows accessibility and interface settings. */
export function decorativeMotionAllowed(): boolean {
  return document.documentElement.dataset.anim !== "off" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}
