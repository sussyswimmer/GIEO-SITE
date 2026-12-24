import { useEffect } from 'react';
import { rememberTier } from '@/lib/first-visit';
import { useMotionStore } from '@/lib/motion-store';
import { pickTier, type Tier, type TierSignals } from '@/lib/tier';

type NavigatorExtras = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

/** The first 30 frames: their average gap, and their usual one (the median), which is the display's pace. */
function measureFrames(): Promise<{ avgFrameMs: number; frameMs: number }> {
  return new Promise((resolve) => {
    const deltas: number[] = [];
    let last = 0;
    let raf = 0;
    const timeout = setTimeout(() => {
      cancelAnimationFrame(raf);
      resolve({ avgFrameMs: Infinity, frameMs: Infinity });
    }, 3000);
    const tick = (t: number) => {
      if (last) deltas.push(t - last);
      last = t;
      if (deltas.length >= 30) {
        clearTimeout(timeout);
        const sorted = [...deltas].sort((a, b) => a - b);
        resolve({ avgFrameMs: deltas.reduce((a, b) => a + b, 0) / deltas.length, frameMs: sorted[sorted.length >> 1] });
      } else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}

/** What is known at once, before any frame has been timed. */
function knownSignals(): TierSignals {
  const nav = navigator as NavigatorExtras;
  return {
    override: new URLSearchParams(location.search).get('tier'),
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    saveData: !!nav.connection?.saveData,
    deviceMemory: nav.deviceMemory,
    cores: nav.hardwareConcurrency || 8,
  };
}

/** False once the Full tier is already ruled out: its 3D (three.js, half a megabyte) must not be fetched ahead then. */
export const mayBeFull = () => pickTier(knownSignals()) === 'full';

async function detectTier(): Promise<Tier> {
  const signals = knownSignals();
  const tier = pickTier(signals);
  if (tier !== 'full') return tier;

  // A background tab must not be judged slow.
  if (document.hidden) {
    await new Promise<void>((resolve) => {
      const onVisible = () => {
        if (document.hidden) return;
        document.removeEventListener('visibilitychange', onVisible);
        resolve();
      };
      document.addEventListener('visibilitychange', onVisible);
    });
  }
  return pickTier({ ...signals, ...(await measureFrames()) });
}

export function useMotionTier(start = false) {
  const tier = useMotionStore((s) => s.tier);
  useEffect(() => {
    const known = useMotionStore.getState().tier;
    if (known) document.documentElement.dataset.tier = known; // a language switch rebuilds <html> without it
    if (!start || known) return;
    let cancelled = false;
    void detectTier().then((t) => {
      if (cancelled || useMotionStore.getState().tier) return;
      useMotionStore.setState({ tier: t });
      document.documentElement.dataset.tier = t;
      rememberTier(t);
    });
    return () => {
      cancelled = true;
    };
  }, [start]);
  return tier;
}
