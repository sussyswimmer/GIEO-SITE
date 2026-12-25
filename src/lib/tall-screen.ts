/**
 * Whether the screen is tall enough to pin anything over (600 px: a name and its product, or a beat over the
 * hero film). Measured in svh, not asked of a media query: a phone's browser bar sliding away changes the
 * query's height, and on an iPhone SE (553 px with the bar, 628 without) a pinned section would let go, and
 * pin again, under the reader's thumb. svh is the height with the bar showing and does not move with it.
 */
const PIN_MIN_REM = 37.5;

export function isTallScreen(): boolean {
  const probe = document.body.appendChild(document.createElement('div'));
  probe.style.cssText = 'position:fixed;visibility:hidden;height:100svh';
  const { height } = probe.getBoundingClientRect();
  probe.remove();
  return height >= PIN_MIN_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
}

const watchers = new Set<(tall: boolean) => void>();
let tall = false;
const check = () => {
  const now = isTallScreen();
  if (now === tall) return;
  tall = now;
  watchers.forEach((fn) => fn(now));
};

/** Calls `fn` now and again whenever the answer changes (a rotated phone, a resized window), in the order watched. */
export function watchTallScreen(fn: (tall: boolean) => void): () => void {
  if (!watchers.size) {
    tall = isTallScreen();
    window.addEventListener('resize', check);
  }
  watchers.add(fn);
  fn(tall);
  return () => {
    watchers.delete(fn);
    if (!watchers.size) window.removeEventListener('resize', check);
  };
}
