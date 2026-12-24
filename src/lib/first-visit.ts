/** What a reader does to move the page. */
export const READER_INPUTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * The home page's loader plays once a visit, and only for a reader who starts at the top of the page. A reload,
 * Back or Forward, or a link to a place on the page skips it: the vine is off screen there, so the loader had
 * nothing to finish on and held the page for ten seconds.
 */
const SEEN = 'gieo:seen';
const TIER = 'gieo:tier';

let seen = false; // for a browser that refuses sessionStorage, and for a language switch, which rebuilds <html>

/**
 * Runs inline before the first paint ([locale]/layout.tsx), so a loader that is not wanted is never painted
 * (globals.css: html[data-loader="off"]). It also puts back the tier this visit has already measured, so the
 * hero word starts in the place that tier gives it. And it notes (window.gieoMoved) a reader who scrolls, taps
 * or types before the app is up, so that return-spot leaves them where they are.
 */
export const FIRST_PAINT = `(function(w,d){['${READER_INPUTS.join("','")}'].forEach(function(e){w.addEventListener(e,function(){w.gieoMoved=true},{once:true,passive:true})});var n=performance.getEntriesByType('navigation')[0];if(location.hash||(n&&n.type!=='navigate'))d.loader='off';try{var s=sessionStorage,t=s.getItem('${TIER}');if(s.getItem('${SEEN}'))d.loader='off';if(t&&location.search.indexOf('tier=')<0)d.tier=t}catch(e){}})(window,document.documentElement.dataset)`;

/** Whether the loader should be left out, asked in the browser. */
export function skipLoader(): boolean {
  if (seen || document.documentElement.dataset.loader === 'off' || location.hash) return true;
  try {
    return !!sessionStorage.getItem(SEEN);
  } catch {
    return false;
  }
}

export function loaderSeen() {
  seen = true;
  document.documentElement.dataset.loader = 'off';
  try {
    sessionStorage.setItem(SEEN, '1');
  } catch {}
}

export function rememberTier(tier: string) {
  try {
    sessionStorage.setItem(TIER, tier);
  } catch {}
}
