import type { SceneName } from '@/components/ui/SceneStage';
import { timeOf } from './fallback-timeline';
import { frameOf, keyUrl, nearestKey, pickSet, type FilmManifest, type FilmSet } from './film';
import { useMotionStore } from './motion-store';

/**
 * Film playback (docs/07-redesign.md §4). Each [data-film] stage reads public/film/<scene>/manifest.json
 * once it is within 1.5 screens, draws the key frame nearest the scroll position into a canvas (the
 * poster; never an <img>, so it cannot become the LCP element), then scrubs the film with one resident
 * frame: decoded straight from the raw stream where the browser has WebCodecs (mountFrames: any frame in a
 * few ms), by seeking an all-intra mp4 where it has not (mountVideo). Opaque films draw to a 2D canvas; alpha films go through a small WebGL compositor.
 * Still tier (reduced motion, Save-Data, a video error or 6 s with no data) crossfades the key frames instead.
 * Films download one at a time, the one nearest the screen first. A film that starts cuts off any other still on
 * its way, which starts over when its turn comes, and a download that is given up is cut off too: on a slow
 * line two at once starved each other, timed out, and were each fetched again as mp4.
 * No manifest: the stage keeps its gradient and reports data-media="none".
 */

const FADE_MS = 300; // --dur-fade
const STALL_MS = 6000; // without a single new byte; a slow line that is still delivering is left to finish

type Video = { update(frame: number): void; redraw(): void; destroy(): void };
type Stage = { away(): number; waiting(): boolean; loading(): boolean; giveWay(): void; start(): void; sync(): void; destroy(): void };

// The hero's vista (docs/08 H0): pale ridges drawn into the seed film's own canvas, under the frame. The
// frame goes on with `darken`, so the film's cream ground keeps the ridges while the seed, soil and sprout,
// all darker than the art, cover them. A canvas, never an <img>: it cannot become the LCP element.
const BACKDROP: Partial<Record<SceneName, string>> = { seed: '/art/hero/vista.webp' };
const VISTA_GONE = 80; // by this frame (the sprout beat's copy arrives at about 90) only a faint horizon is left
const VISTA_FAINT = 0.2; // what is left of it: under the beat copy it must stay below 25 %
const smooth = (x: number) => x * x * (3 - 2 * x);
let cream = ''; // the --cream token, read once

/** Cream, then the vista as the camera has it at this frame: it rises and thins out as the seed falls. */
// Exported for the hero's Act 1 (VineScene), which paints the same backdrop under its tree.
export function backdrop(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, set: FilmSet, frame: number) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = cream ||= getComputedStyle(document.documentElement).getPropertyValue('--cream').trim();
  ctx.fillRect(0, 0, set.w, set.h);
  if (!img) return;
  const k = smooth(Math.min(1, frame / VISTA_GONE));
  const portrait = set.h > set.w;
  // The art is hung on what the screen shows of the frame (the cover fit crops the rest), from its left
  // edge, so the sun stays on screen at every shape. Landscape: the panorama a little over the frame's
  // height, the valley under the seed. Portrait: a window of it (the sun and the terraces falling to the
  // valley), never the whole thing squashed.
  const box = ctx.canvas;
  const fit = Math.max(box.clientWidth / set.w, box.clientHeight / set.h) || 1;
  const seen = Math.min(set.w, box.clientWidth / fit || set.w);
  const left = (set.w - seen) * (set.focus?.[0] ?? 0.5);
  const s = Math.max((set.h / img.naturalHeight) * (portrait ? 0.86 : 1.04), seen / img.naturalWidth);
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  ctx.globalAlpha = 1 - (1 - VISTA_FAINT) * k;
  ctx.drawImage(img, left - (portrait ? 0.02 * w : 0), set.h * ((portrait ? 0.1 : 0.02) - 0.13 * k), w, h);
  ctx.globalAlpha = 1;
}

const VERT = `attribute vec2 p; varying vec2 uv;
void main() { uv = vec2(0.5 + 0.5 * p.x, 0.5 - 0.5 * p.y); gl_Position = vec4(p, 0.0, 1.0); }`;
// Half a texel of clamp keeps LINEAR filtering from bleeding one half of the frame into the other.
const frag = (videoW: number) => `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D tex; varying vec2 uv;
const float H = 0.5 / ${videoW.toFixed(1)};
void main() {
  vec3 c = texture2D(tex, vec2(min(uv.x * 0.5, 0.5 - H), uv.y)).rgb;
  float a = texture2D(tex, vec2(max(0.5 + uv.x * 0.5, 0.5 + H), uv.y)).r;
  gl_FragColor = vec4(min(c, vec3(a)), a); // codec noise can push rgb above a, which a premultiplied canvas would add as glow
}`;

type Source = HTMLVideoElement | VideoFrame;

/** Copies a video frame into a canvas of its own first, for a browser that cannot use the frame directly. */
function copier(w: number, h: number): (v: Source) => HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = w;
  copy.height = h;
  const ctx = copy.getContext('2d', { alpha: false });
  return (v) => {
    ctx?.drawImage(v, 0, 0, w, h);
    return copy;
  };
}

/** WebKit draws a video frame as if `darken` were not set (a canvas or an image it blends). Black stays black if it is. */
function blendsVideo(v: Source): boolean {
  const dot = document.createElement('canvas');
  dot.width = dot.height = 1;
  const ctx = dot.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) return true;
  ctx.fillRect(0, 0, 1, 1);
  ctx.globalCompositeOperation = 'darken';
  ctx.drawImage(v, 0, 0, 1, 1);
  return ctx.getImageData(0, 0, 1, 1).data[0] < 8;
}

/** Returns a paint(video) for the canvas, or null when the alpha compositor cannot start. */
function painter(
  canvas: HTMLCanvasElement,
  set: FilmSet,
  alpha: boolean,
  vista?: () => HTMLImageElement | null,
): ((v: Source, frame: number) => void) | null {
  if (!alpha) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx || !vista) return ctx && ((v) => ctx.drawImage(v, 0, 0, set.w, set.h));
    let copy: ReturnType<typeof copier> | null | undefined; // undefined until the first frame has been tried
    return (v, frame) => {
      if (copy === undefined) copy = blendsVideo(v) ? null : copier(set.w, set.h);
      const src = copy ? copy(v) : v;
      backdrop(ctx, vista(), set, frame);
      ctx.globalCompositeOperation = 'darken';
      ctx.drawImage(src, 0, 0, set.w, set.h);
    };
  }
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, frag(2 * set.w)));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.clearColor(0, 0, 0, 0);
  gl.viewport(0, 0, set.w, set.h);
  const upload = (v: TexImageSource) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
  // A browser may take the first video frame as a texture and refuse the next (WebKitGTK does), which leaves the
  // film standing on an old frame. So the first few uploads are checked (asking costs a GPU round trip), and a
  // browser that refuses one gets a canvas copy from then on.
  let checks = 8;
  let copy: ReturnType<typeof copier> | null = null;
  return (v) => {
    upload(copy ? copy(v) : v);
    if (!copy && checks > 0) {
      checks--;
      if (gl.getError() !== gl.NO_ERROR && !gl.isContextLost()) {
        copy = copier(2 * set.w, set.h);
        upload(copy(v));
      }
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

/** Scrubs <scene>/<set>.mp4: one seek in flight, followed by at most one more (the latest target). */
function mountVideo(
  m: FilmManifest,
  set: FilmSet,
  stage: HTMLElement,
  onShown: () => void,
  fail: () => void,
  vista?: () => HTMLImageElement | null,
): Video | null {
  const canvas = document.createElement('canvas');
  canvas.width = set.w;
  canvas.height = set.h;
  const paint = painter(canvas, set, m.alpha, vista);
  if (!paint) return null;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  let dead = false;
  let seeking = false;
  let target = 0;
  let pending = 0;
  let shown = -1;

  const seek = () => {
    if (seeking || target === shown || video.readyState < 2) return;
    seeking = true;
    pending = target;
    video.currentTime = (target + 0.5) / m.fps; // mid-frame, so rounding never lands on a neighbour
  };
  const die = () => {
    if (!dead) fail();
  };
  const on = <K extends keyof HTMLVideoElementEventMap>(type: K, fn: () => void) =>
    video.addEventListener(type, () => !dead && fn());
  on('loadedmetadata', () => {
    // iOS decodes nothing until playback has started once.
    if (video.readyState < 2) video.play().then(() => video.pause(), () => {});
  });
  // The first frame shown is the seeked target, so a reader arriving mid-scene never sees frame 0 first.
  on('loadeddata', seek);
  on('canplay', seek); // a seek finishing below HAVE_CURRENT_DATA leaves its target pending
  on('seeked', () => {
    seeking = false;
    if (video.readyState >= 2) {
      paint(video, pending);
      if (shown < 0) {
        canvas.dataset.on = '';
        onShown();
      }
      shown = pending;
      canvas.dataset.frame = String(shown);
    }
    seek();
  });
  on('error', die);
  canvas.addEventListener('webglcontextlost', die);
  // iOS Low Power Mode rejects play() and ignores preload; a stalled network sends no event either.
  let stall: ReturnType<typeof setTimeout>;
  const wait = () => {
    clearTimeout(stall);
    if (shown < 0) stall = setTimeout(() => shown < 0 && die(), STALL_MS);
  };
  wait();
  on('progress', wait);

  stage.append(canvas);
  video.src = `/film/${m.scene}/${set.id}.mp4`;

  return {
    update(frame) {
      target = frame;
      seek();
    },
    redraw() {
      if (shown >= 0 && !seeking && video.readyState >= 2) paint(video, shown);
    },
    destroy() {
      dead = true;
      clearTimeout(stall);
      canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
      video.removeAttribute('src');
      video.load();
    },
  };
}

/**
 * Scrubs <scene>/<set>.h264 (scripts/index-film.mjs): every frame is a key frame, so the frame the scroll
 * asks for is decoded on its own, in a few ms, with no seek. Seeking a <video> took 25 to 100 ms a frame,
 * which showed as a film that stutters behind the scroll (Maxwell, 2026-11-19: "super laggy"). Anything
 * missing or failing (no WebCodecs, no stream on the server, an unsupported codec) hands over to mountVideo.
 */
function mountFrames(
  m: FilmManifest,
  set: FilmSet,
  stage: HTMLElement,
  onShown: () => void,
  fail: () => void,
  onLost: () => void,
  vista?: () => HTMLImageElement | null,
): Video | null {
  const seekInstead = () => mountVideo(m, set, stage, onShown, fail, vista);
  if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined') return seekInstead();

  let dead = false;
  let other: Video | null = null; // the mp4 player, once this one has given up
  let canvas: HTMLCanvasElement | null = null;
  let paint: ReturnType<typeof painter> = null;
  let decoder: VideoDecoder | null = null;
  let data: Uint8Array | null = null;
  let offsets: number[] = [];
  let target = 0;
  let shown = -1;
  let busy = false;
  let got: VideoFrame | null = null; // what the decoder gave for the frame in flight
  let held: VideoFrame | null = null; // the frame on screen, kept for a redraw
  const download = new AbortController();

  const giveUp = () => {
    if (dead || other) return;
    clearTimeout(stall);
    download.abort();
    try {
      if (decoder?.state !== 'closed') decoder?.close();
    } catch {}
    decoder = null;
    got?.close();
    held?.close();
    got = held = null;
    canvas?.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas?.remove();
    canvas = null;
    if (shown >= 0) onLost(); // it was on screen (the GPU went away): the key frame stands in until the mp4 paints
    other = seekInstead();
    if (other) other.update(target);
    else fail();
  };

  const show = async () => {
    if (dead || other || busy || !decoder || !data || !paint || !canvas || target === shown) return;
    busy = true;
    const want = target;
    try {
      decoder.decode(new EncodedVideoChunk({ type: 'key', timestamp: want, data: data.subarray(offsets[want], offsets[want + 1]) }));
      await decoder.flush(); // every frame stands alone: the decoder gives it now, not after the next
    } catch {
      return giveUp();
    }
    if (dead || other) return;
    busy = false;
    const frame = got;
    got = null;
    if (!frame) return giveUp();
    paint(frame, want);
    held?.close();
    held = frame;
    if (shown < 0) {
      canvas.dataset.on = '';
      onShown();
    }
    shown = want;
    canvas.dataset.frame = String(shown);
    void show(); // the scroll has moved on meanwhile: straight to where it is now
  };

  const base = `/film/${m.scene}/${set.id}.h264`;
  let stall: ReturnType<typeof setTimeout>;
  const wait = () => {
    clearTimeout(stall);
    if (shown < 0 && !dead && !other) stall = setTimeout(() => shown < 0 && giveUp(), STALL_MS);
  };
  wait();
  void (async () => {
    try {
      const { signal } = download;
      const index = await fetch(`${base}.json`, { signal });
      wait();
      if (!index.ok) {
        void index.body?.cancel();
        throw new Error(String(index.status));
      }
      const { codec, offsets: at } = (await index.json()) as { codec: string; offsets: number[] };
      const config: VideoDecoderConfig = { codec, optimizeForLatency: true };
      if (at.length !== m.frames + 1 || !(await VideoDecoder.isConfigSupported(config)).supported) throw new Error('unsupported');
      const res = await fetch(base, { signal });
      wait();
      if (!res.ok) {
        void res.body?.cancel();
        throw new Error(String(res.status));
      }
      const bytes = new Uint8Array(at[at.length - 1]);
      let filled = 0;
      const body = res.body!.getReader();
      for (;;) {
        const { done, value } = await body.read();
        if (dead || other) return;
        if (done) break;
        if (filled + value.length > bytes.length) throw new Error('longer than its index');
        bytes.set(value, filled);
        filled += value.length;
        wait();
      }
      if (filled !== bytes.length) throw new Error('truncated');
      canvas = document.createElement('canvas');
      canvas.width = set.w;
      canvas.height = set.h;
      paint = painter(canvas, set, m.alpha, vista);
      if (!paint) throw new Error('no compositor');
      canvas.addEventListener('webglcontextlost', giveUp);
      decoder = new VideoDecoder({
        output: (frame) => {
          got?.close();
          got = frame;
        },
        error: giveUp,
      });
      decoder.configure(config);
      offsets = at;
      data = bytes;
      stage.append(canvas);
      void show();
    } catch {
      giveUp();
    }
  })();

  return {
    update(frame) {
      target = frame;
      if (other) other.update(frame);
      else void show();
    },
    redraw() {
      if (other) other.redraw();
      else if (held && paint && !busy) paint(held, shown);
    },
    destroy() {
      clearTimeout(stall);
      download.abort();
      other?.destroy();
      if (other) return void (dead = true);
      dead = true;
      try {
        if (decoder?.state !== 'closed') decoder?.close();
      } catch {}
      got?.close();
      held?.close();
      canvas?.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
      canvas?.remove();
    },
  };
}

/** `rest`: the page's other stages. `next`: this film has arrived or been let go, so another may start. */
function mountStage(stage: HTMLElement, rest: () => Stage[], next: () => void) {
  const scene = stage.dataset.film as SceneName;
  let m: FilmManifest | null = null;
  let set: FilmSet;
  let keys: HTMLCanvasElement;
  let video: Video | null = null;
  let videoOn = false; // the video has painted, so the key layer is off
  let still = false; // forced: a video error or stall
  let near = false;
  let asked = false;
  let slow = false; // the manifest has been out for longer than a stall
  let dead = false;
  let frame = 0;
  let wantKey = -1;
  let drawnKey = -1;
  let raf = 0;
  const imgs = new Map<number, HTMLImageElement>();
  // The art under an opaque film (BACKDROP). The poster waits for it, so the ridges never pop in after the seed.
  const art = BACKDROP[scene];
  let vista: HTMLImageElement | null = null;
  let vistaDone = !art;

  const tier = () => useMotionStore.getState().tier;
  const ready = () => {
    if (stage.dataset.media !== 'ready') stage.dataset.media = 'ready';
  };

  // Key layer: the poster, and the whole show on the Still tier (where a change of key crossfades).
  const paintKey = () => {
    const img = imgs.get(wantKey);
    if (dead || !m || !vistaDone || wantKey === drawnKey || !img?.complete || !img.naturalWidth) return;
    const ctx = keys.getContext('2d')!;
    const at = m.keys[wantKey];
    const from = drawnKey >= 0 && !video ? imgs.get(drawnKey) : undefined;
    drawnKey = wantKey;
    stage.dataset.key = String(drawnKey);
    const t0 = performance.now();
    cancelAnimationFrame(raf);
    const step = (now: number) => {
      const p = from ? Math.min(1, (now - t0) / FADE_MS) : 1;
      if (art) {
        // Darkened onto the vista like the video; the two stills each darken by their share of the fade.
        backdrop(ctx, vista, set, at);
        ctx.globalCompositeOperation = 'darken';
        ctx.globalAlpha = 1 - p;
      } else ctx.clearRect(0, 0, set.w, set.h);
      if (from && p < 1) ctx.drawImage(from, 0, 0, set.w, set.h);
      ctx.globalAlpha = p;
      ctx.drawImage(img, 0, 0, set.w, set.h);
      ctx.globalAlpha = 1;
      if (p < 1 && !dead) raf = requestAnimationFrame(step);
    };
    step(t0);
    if (!videoOn) keys.dataset.on = '';
    ready();
  };
  const showKey = () => {
    if (!m || videoOn) return;
    wantKey = nearestKey(m.keys, frame);
    if (!imgs.has(wantKey)) {
      const img = new Image();
      img.fetchPriority = 'low';
      img.src = keyUrl(m.scene, set, m.keys[wantKey]);
      img.decode().then(paintKey, () => {});
      imgs.set(wantKey, img);
    }
    paintKey();
  };

  /** How far the stage is from the screen, in px: 0 while any of it shows. */
  const away = () => {
    const r = stage.getBoundingClientRect();
    return Math.max(0, r.top - window.innerHeight, -r.bottom);
  };
  /** Near enough to want its film, and has not got it yet. */
  const waiting = () => near && !videoOn && !still && !dead && stage.dataset.media !== 'none' && (!!m || !slow);
  const loading = () => !!video && !videoOn;

  const startVideo = () => {
    const t = tier();
    if (!m || video || still || !near || (t !== 'full' && t !== 'lite')) return;
    const mine = away();
    // Its turn comes through next(). Of two on the screen the one already on its way goes first, or each would
    // cut the other off in turn.
    if (rest().some((s) => s.waiting() && (s.away() < mine || (s.away() === mine && s.loading())))) return;
    rest().forEach((s) => s.giveWay());
    video = mountFrames(
      m,
      pickSet(m.sets, stage.clientWidth, stage.clientHeight, t === 'lite'), // the tier is only known here
      stage,
      () => {
        videoOn = true;
        // The video canvas sits on top: keep the poster until its fade-in is done, or the page shows through.
        setTimeout(() => videoOn && !dead && delete keys.dataset.on, FADE_MS);
        ready();
        next();
      },
      () => {
        still = true;
        stopVideo();
        next();
      },
      () => {
        videoOn = false;
        drawnKey = -1;
        showKey();
      },
      art ? () => vista : undefined,
    );
    if (!video) {
      still = true; // no alpha compositor: stop retrying on every store change
      next();
      return;
    }
    video.update(frame);
  };
  const stopVideo = () => {
    video?.destroy();
    video = null;
    videoOn = false;
    drawnKey = -1; // the key layer may be stale: repaint it for where the reader is now
    showKey();
  };

  const load = async () => {
    asked = true;
    // A manifest that is slow to come holds no other film up. It is still waited for: late is better than never.
    setTimeout(() => {
      if (m || dead) return;
      slow = true;
      next();
    }, STALL_MS);
    if (art) {
      const img = new Image();
      img.fetchPriority = 'low';
      img.src = art;
      const done = (ok: boolean) => {
        if (ok) vista = img;
        vistaDone = true;
        paintKey();
        video?.redraw();
      };
      img.decode().then(() => done(true), () => done(false));
      // a stalled vista image must not keep the poster from painting
      setTimeout(() => !vistaDone && done(false), 2500);
    }
    try {
      const res = await fetch(`/film/${scene}/manifest.json`);
      if (!res.ok) {
        void res.body?.cancel(); // an unread 404 page would hold its connection open
        throw new Error(String(res.status));
      }
      const data = (await res.json()) as FilmManifest;
      if (dead) return;
      // shortcut: the sets are picked once from the box (poster at load, video at start); upgrade if a phone-to-desktop resize must swap them.
      set = pickSet(data.sets, stage.clientWidth, stage.clientHeight, false);
      const [fx, fy] = set.focus ?? [0.5, 0.5];
      stage.style.setProperty('--film-focus', `${fx * 100}% ${fy * 100}%`);
      if (data.alpha) stage.dataset.alpha = '';
      // For the page thread and the QA scripts.
      Object.assign(stage.dataset, { set: set.id, size: `${set.w},${set.h}`, focus: `${fx},${fy}` });
      if (set.threadExit) stage.dataset.threadExit = set.threadExit.join(',');
      keys = document.createElement('canvas');
      keys.width = set.w;
      keys.height = set.h;
      stage.append(keys);
      m = data;
      window.dispatchEvent(new Event('gieo:film'));
      update();
      next(); // not only this one: another may have deferred to it, or be nearer by now
    } catch {
      if (!dead) stage.dataset.media = 'none';
      next();
    }
  };

  const update = () => {
    if (!m) return;
    frame = frameOf(m, timeOf(scene, useMotionStore.getState()));
    video?.update(frame);
    showKey();
  };

  // Load within 1.5 screens; give the video back beyond 3.
  const nearIo = new IntersectionObserver(
    (entries) => {
      const e = entries[entries.length - 1];
      near = e.isIntersecting;
      if (near && !asked) void load();
      else if (near) startVideo();
      else next(); // out of the running: a film further on need not wait for this one
    },
    { rootMargin: '150% 0px' },
  );
  const farIo = new IntersectionObserver(
    (entries) => {
      const e = entries[entries.length - 1];
      if (!e.isIntersecting && video) {
        near = false; // on a long jump this can come before nearIo's word: next() must not start it again
        stopVideo();
        next();
      }
    },
    { rootMargin: '300% 0px' },
  );
  nearIo.observe(stage);
  farIo.observe(stage);

  return {
    away,
    waiting,
    loading,
    giveWay: () => {
      if (loading()) stopVideo();
    },
    start: startVideo,
    sync() {
      startVideo(); // the tier may have just arrived
      update();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      nearIo.disconnect();
      farIo.disconnect();
      video?.destroy();
      stage.querySelectorAll('canvas').forEach((c) => c.remove());
      for (const key of ['media', 'alpha', 'key', 'set', 'size', 'focus', 'threadExit']) delete stage.dataset[key];
    },
  };
}

/** Mounts every film stage on the page. Call after `load`; returns the cleanup. */
export function mountFilms(): () => void {
  const stages: Stage[] = [];
  const next = () => stages.forEach((s) => s.start());
  document.querySelectorAll<HTMLElement>('[data-film]').forEach((el) => {
    const s: Stage = mountStage(el, () => stages.filter((o) => o !== s), next);
    stages.push(s);
  });
  const unsubscribe = useMotionStore.subscribe(() => stages.forEach((s) => s.sync()));
  return () => {
    unsubscribe();
    stages.forEach((s) => s.destroy());
  };
}
