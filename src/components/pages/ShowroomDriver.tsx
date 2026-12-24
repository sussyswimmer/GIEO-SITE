'use client';

import { useEffect } from 'react';
import { approach, focus, slotOffset, trackProgress } from '@/lib/showroom';

/**
 * The row needs a screen's height (600 px) for a name and its product. A wide window has room beside them instead.
 * Measured in svh, not asked of a media query: a phone's browser bar sliding away changes the query's height, and
 * the row would become a list, and back, under the reader's thumb.
 */
function fits(): boolean {
  if (matchMedia('(min-width: 64rem)').matches) return true;
  const probe = document.body.appendChild(document.createElement('div'));
  probe.style.cssText = 'position:fixed;visibility:hidden;height:100svh';
  const { height } = probe.getBoundingClientRect();
  probe.remove();
  return height >= 600;
}

/**
 * Moves the Collections track: while the run is pinned, scrolling down slides the row left (eased, never
 * snapped), and each slot gets --f, how centred it is (its name brightens as it arrives). The run gets --p, how
 * far along the row is, which brings the partner credit in with the first product. It turns the
 * track layout on (html[data-track]) only when motion is welcome and the row fits (a phone held sideways
 * gets the list); without it, or without JS, the products stack as a plain list. ShowroomScene reads the
 * slots' boxes, so the 3D follows the row with no extra state.
 */
export function ShowroomDriver() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let stop: (() => void) | undefined;
    const turn = () => {
      if (fits() === !!stop) return;
      stop?.();
      stop = stop ? undefined : drive();
    };
    turn();
    window.addEventListener('resize', turn);
    return () => {
      window.removeEventListener('resize', turn);
      stop?.();
    };
  }, []);

  return null;
}

function drive(): (() => void) | undefined {
  const run = document.querySelector<HTMLElement>('[data-showroom-run]');
  const track = document.querySelector<HTMLElement>('[data-showroom-track]');
  if (!run || !track) return;
  const root = document.documentElement;
  root.dataset.track = 'on';
  const slots = [...track.querySelectorAll<HTMLElement>('[data-showroom-slot]')];

  let shown = -1;
  let raf = 0;
  const tick = () => {
    raf = 0;
    const r = run.getBoundingClientRect();
    const vw = root.clientWidth;
    const target = trackProgress(r.top, r.height, window.innerHeight);
    shown = shown < 0 ? target : approach(shown, target);
    run.style.setProperty('--p', shown.toFixed(3));
    track.style.translate = `${(-shown * Math.max(0, track.scrollWidth - vw)).toFixed(1)}px 0`;
    for (const s of slots) {
      const b = s.getBoundingClientRect();
      s.style.setProperty('--f', focus(slotOffset(b.left, b.width, vw)).toFixed(3));
    }
    if (shown !== target) raf = requestAnimationFrame(tick);
  };
  const ask = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };
  ask();
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', ask);
    window.removeEventListener('resize', ask);
    track.style.translate = '';
    run.style.removeProperty('--p');
    slots.forEach((s) => s.style.removeProperty('--f'));
    delete root.dataset.track;
  };
}
