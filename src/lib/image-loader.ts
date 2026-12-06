// The static export only (next.config.ts, GIEO_STATIC): GitHub Pages has no image optimiser, so next/image
// asks this for the file to use at each width. A photo under /img already has its sizes on disk
// (scripts/process-images.mjs: 640, 1024, 1600, and its own width when it is narrower), and the file a page
// names is the widest of them, so the others follow from its name. Anything else is returned as it is.
const STEPS = [640, 1024, 1600];
const PHOTO = /^((?:\/[^/]+)*\/img\/.+-)(\d+)\.webp$/;

export default function staticImage({ src, width }: { src: string; width: number }): string {
  const m = PHOTO.exec(src);
  if (!m) return src;
  const top = Number(m[2]);
  const fit = STEPS.find((w) => w >= width && w < top) ?? top;
  return `${m[1]}${fit}.webp`;
}
