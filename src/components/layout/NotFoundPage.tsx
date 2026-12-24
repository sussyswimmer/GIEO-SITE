import en from '@/content/en.json';
import vi from '@/content/vi.json';
import type { routing } from '@/i18n/routing';

type Locale = (typeof routing.locales)[number];
const COPY = { vi, en };

// Plain links get no base path from Next; only the static build (GitHub Pages) has one.
const BASE = process.env.GIEO_STATIC === '1' ? (process.env.GIEO_BASE_PATH ?? '') : '';

const LINK =
  'inline-flex min-h-12 items-center justify-center rounded-pill px-6 py-3 text-center text-ui font-medium transition-[background-color] duration-(--dur-hover) ease-out';

/**
 * What a wrong address shows: one line and two ways on, in each language asked for. The address says nothing
 * certain about the reader's language, so the site-wide page (src/app/not-found.tsx) gives both. The links
 * name their language (/vi, not /) and load the page afresh: the middleware sends a bare address, or a page fetched
 * from inside the app, to whichever language the cookie remembers.
 */
export function NotFoundPage({ locales }: { locales: readonly Locale[] }) {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-(--wrap-max) flex-col justify-center gap-14 px-gutter py-section lg:flex-row lg:items-center lg:gap-gutter">
      {locales.map((l, i) => {
        const Title = i ? 'h2' : 'h1';
        return (
          <div key={l} lang={l} className="lg:flex-1">
            <Title className="max-w-[18ch] font-serif text-h3 text-fg-heading">{COPY[l].notFound.title}</Title>
            <div className="mt-8 flex flex-wrap gap-4">
              <a href={`${BASE}/${l}`} className={`${LINK} bg-fill-primary text-fg-on-fill`}>
                {COPY[l].nav.home}
              </a>
              <a
                href={`${BASE}/${l}/collections`}
                className={`${LINK} border border-fg-heading text-fg-heading hover:bg-(--petal-soft-a40)`}
              >
                {COPY[l].nav.collections}
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}
