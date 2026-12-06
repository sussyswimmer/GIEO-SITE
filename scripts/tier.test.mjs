import { test } from 'node:test';
import assert from 'node:assert';
import { pickTier } from '../src/lib/tier.ts';

const base = { reducedMotion: false, saveData: false, cores: 8 };

test('valid override wins over every signal', () => {
  assert.equal(pickTier({ ...base, override: 'full', reducedMotion: true }), 'full');
  assert.equal(pickTier({ ...base, override: 'still' }), 'still');
  assert.equal(pickTier({ ...base, override: 'lite' }), 'lite');
});
test('invalid override is ignored', () => {
  assert.equal(pickTier({ ...base, override: 'ultra' }), 'full');
  assert.equal(pickTier({ ...base, override: null }), 'full');
});
test('reduced motion gives still', () => assert.equal(pickTier({ ...base, reducedMotion: true }), 'still'));
// docs/07 §4: films need no WebGL2 (an opaque film is a 2D canvas), so it is no longer a signal.
test('WebGL2 is not a signal', () => assert.equal(pickTier({ ...base, webgl2: false }), 'full'));
test('Save-Data gives still', () => assert.equal(pickTier({ ...base, saveData: true }), 'still'));
test('deviceMemory 4 gives lite', () => assert.equal(pickTier({ ...base, deviceMemory: 4 }), 'lite'));
test('deviceMemory undefined with 8 cores gives full', () =>
  assert.equal(pickTier({ ...base, deviceMemory: undefined }), 'full'));
test('cores 4 gives lite', () => assert.equal(pickTier({ ...base, cores: 4 }), 'lite'));
test('avgFrameMs 22 gives lite', () => assert.equal(pickTier({ ...base, avgFrameMs: 22 }), 'lite'));
test('avgFrameMs 16 gives full', () => assert.equal(pickTier({ ...base, avgFrameMs: 16 }), 'full'));
// Low Power Mode and energy savers draw at 30 fps: a steady 33 ms is the display's pace, not a slow machine.
test('a steady 30 fps gives full', () => assert.equal(pickTier({ ...base, avgFrameMs: 33.4, frameMs: 33.3 }), 'full'));
test('30 fps with dropped frames gives lite', () => assert.equal(pickTier({ ...base, avgFrameMs: 45, frameMs: 33.3 }), 'lite'));
test('a pace under 25 fps gives lite', () => assert.equal(pickTier({ ...base, avgFrameMs: 50, frameMs: 50 }), 'lite'));
test('60 fps with dropped frames still gives lite', () => assert.equal(pickTier({ ...base, avgFrameMs: 22, frameMs: 16.7 }), 'lite'));
test('120 fps keeps the 22 ms line', () => {
  assert.equal(pickTier({ ...base, avgFrameMs: 21, frameMs: 8.3 }), 'full');
  assert.equal(pickTier({ ...base, avgFrameMs: 22, frameMs: 8.3 }), 'lite');
});
test('reduced motion beats Save-Data', () =>
  assert.equal(pickTier({ ...base, reducedMotion: true, saveData: true }), 'still'));
