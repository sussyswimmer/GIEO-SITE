'use client';

import { lazy, Suspense, useEffect, useState } from 'react';
import { useMotionStore } from '@/lib/motion-store';
import { watchTallScreen } from '@/lib/tall-screen';

const RootsCanvas = lazy(() => import('./RootsScene'));

/**
 * The seam's layer (RootsScene): a fixed, see-through canvas over the page, between the hero and the weave.
 * Full tier only. It marks <html data-roots="on"> before the motion runtime mounts, so the weave film knows
 * to wait on its finished cloth (motion-runtime, mountWeave). Elsewhere the film plays as it did.
 *
 * Only on a screen tall enough to pin the hero: on a shorter one the hero's copy stands between the soil and the
 * weave, and the roots would run down over it. A page opened on a short screen stays without them when it is
 * turned upright, because its film is already weaving the cloth itself.
 */
export function RootsStage() {
  const full = useMotionStore((s) => s.tier === 'full');
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    let opened: boolean | undefined;
    const stop = watchTallScreen((tall) => {
      opened ??= tall;
      if (opened && tall) root.dataset.roots = 'on';
      else delete root.dataset.roots;
      setOn(opened && tall);
    });
    return () => {
      stop();
      delete root.dataset.roots;
    };
  }, [full]);
  if (!full || !on) return null;
  return (
    <div data-roots-stage aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 h-lvh z-(--z-content)">
      <Suspense fallback={null}>
        <RootsCanvas />
      </Suspense>
    </div>
  );
}
