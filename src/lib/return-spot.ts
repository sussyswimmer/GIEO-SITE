import { READER_INPUTS } from './first-visit';

/**
 * Where the reader was on a page, kept as "this far into that section" and not in pixels: the pinned scenes
 * add several screens of height once the motion runtime is up, and the two languages differ in length, so a
 * pixel position from before points somewhere else after. MotionBoot starts the watch on every page; while the
 * runtime puts its scenes in, it calls holdSpot so the reader stays where they were.
 */
type Spot = { section: number; at: number };

/** One place per history entry, so that a page visited twice has two; per page where the browser has no such key. */
const key = () => {
  const { navigation } = window as { navigation?: { currentEntry?: { key: string } | null } };
  return `gieo:spot:${navigation?.currentEntry?.key ?? ''}:${location.pathname}`;
};
let onPath = ''; // the page being watched
let backTo = ''; // the page the reader came back to with Back, Forward or a reload
let carried: Spot | null = null; // kept across a language switch
let hold: (() => number | null) | null = null; // where the page should stand; null once it is settled

const sections = () =>
  [...(document.getElementById('main')?.children ?? [])].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.offsetHeight > 0 && !/absolute|fixed/.test(getComputedStyle(el).position),
  );

function read(): Spot | null {
  if (window.scrollY < 1) return { section: 0, at: 0 };
  const list = sections();
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i].getBoundingClientRect();
    if (r.top <= 0 || i === 0) return { section: i, at: -r.top / r.height };
  }
  return null;
}

function offsetOf(spot: Spot): number | null {
  const r = sections()[spot.section]?.getBoundingClientRect();
  return r ? r.top + window.scrollY + spot.at * r.height : null;
}

function saved(): Spot | null {
  try {
    return JSON.parse(sessionStorage.getItem(key()) ?? 'null') as Spot | null;
  } catch {
    return null;
  }
}

/** The element the address points to. Not every # is one, and a malformed one must not take the page down. */
function target(): HTMLElement | null {
  try {
    return document.getElementById(decodeURIComponent(location.hash.slice(1)));
  } catch {
    return null;
  }
}

let opened = false; // the first page of this load has been placed
if (typeof window !== 'undefined') {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (nav && nav.type !== 'navigate') backTo = location.pathname;
  // Back to a #place on the same page is not a return to it.
  window.addEventListener('popstate', () => location.pathname !== onPath && (backTo = location.pathname));
}

/** The page is where it should be, or the reader has started to move it themselves. */
export function settleSpot() {
  hold = null;
  carried = null;
  backTo = '';
}

/** Moves the page back to its spot if the layout has shifted under it; does nothing once settled. */
export function holdSpot(scrollTo: (y: number) => void = (y) => window.scrollTo({ top: y, behavior: 'instant' })) {
  const y = hold?.();
  if (y != null && Math.abs(Math.max(0, y) - window.scrollY) > 1) scrollTo(Math.max(0, Math.round(y)));
}

/** The language toggle calls this: the next page opens at the same place. */
export function carrySpot() {
  carried = read();
}

/** Remembers the spot on this page as the reader scrolls, and works out where the page should open. */
export function watchSpot(): () => void {
  const path = (onPath = location.pathname);
  // On a slow phone the reader may have scrolled before this script arrived: then the page is theirs already.
  const moved = !opened && (window as { gieoMoved?: boolean }).gieoMoved;
  opened = true;
  const spot = carried ?? (backTo === path ? saved() : null);
  const place = !spot && backTo !== path ? target() : null;
  if (moved) settleSpot();
  else if (spot) hold = () => offsetOf(spot);
  else if (place) hold = () => place.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(place).scrollMarginTop) || 0);
  else settleSpot();
  holdSpot();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    if (hold || location.pathname !== path) return; // still settling, or already another page
    try {
      sessionStorage.setItem(key(), JSON.stringify(read()));
    } catch {}
  };
  const later = () => (timer ??= setTimeout(save, 150));
  const again = () => holdSpot(); // the browser puts its own pixel position back around `load`
  READER_INPUTS.forEach((e) => window.addEventListener(e, settleSpot, { passive: true }));
  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('pagehide', save);
  window.addEventListener('load', again);
  return () => {
    clearTimeout(timer);
    READER_INPUTS.forEach((e) => window.removeEventListener(e, settleSpot));
    window.removeEventListener('scroll', later);
    window.removeEventListener('pagehide', save);
    window.removeEventListener('load', again);
  };
}
