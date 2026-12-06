export type Tier = 'full' | 'lite' | 'still';

export type TierSignals = {
  override?: string | null; // ?tier=full|lite|still (QA)
  reducedMotion: boolean;
  saveData: boolean;
  deviceMemory?: number; // undefined on Safari/Firefox: not a low-end signal
  cores: number;
  avgFrameMs?: number; // undefined until measured
  frameMs?: number; // the usual gap between frames while measuring (their median): the pace the display is drawn at
};

// docs/07-redesign.md §4: Full and Lite both scrub the films (Lite takes the smaller set); Still shows key frames.
// WebGL2 is no longer a signal: an opaque film needs only a 2D canvas.
export function pickTier(s: TierSignals): Tier {
  if (s.override === 'full' || s.override === 'lite' || s.override === 'still') return s.override;
  // Save-Data asks for less: a film is megabytes of video, its key frames a few hundred KB.
  if (s.reducedMotion || s.saveData) return 'still';
  if ((s.deviceMemory !== undefined && s.deviceMemory <= 4) || s.cores <= 4) return 'lite';
  // Slow means frames falling behind the display's pace, not the pace itself: Low Power Mode and browsers'
  // energy savers draw at 30 fps, a steady 33 ms on a machine that runs the scenes easily. So the 22 ms line
  // holds at 60 fps and above, moves with a slower pace, and a pace under 25 fps is slow whatever the cause.
  if (s.avgFrameMs !== undefined) {
    const pace = s.frameMs ?? 1000 / 60;
    if (pace > 40 || s.avgFrameMs >= Math.max(22, pace * 1.3)) return 'lite';
  }
  return 'full';
}
