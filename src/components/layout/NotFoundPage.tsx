import Link from 'next/link';
import en from '@/content/en.json';
import vi from '@/content/vi.json';
import { getPathname } from '@/i18n/navigation';
import type { routing } from '@/i18n/routing';

type Locale = (typeof routing.locales)[number];
const COPY = { vi, en };

const LINK =
  'inline-flex min-h-12 items-center justify-center rounded-pill px-6 py-3 text-center text-ui font-medium transition-[background-color] duration-(--dur-hover) ease-out';

/**
 * What a wrong address shows: one line and two ways on, in each language asked for. The address says nothing
 * certain about the reader's language, so the site-wide page (src/app/not-found.tsx) gives both. The links
 * carry their own locale and need no provider around them.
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
              <Link href={getPathname({ href: '/', locale: l })} className={`${LINK} bg-fill-primary text-fg-on-fill`}>
                {COPY[l].nav.home}
              </Link>
              <Link
                href={getPathname({ href: '/collections', locale: l })}
                className={`${LINK} border border-fg-heading text-fg-heading hover:bg-(--petal-soft-a40)`}
              >
                {COPY[l].nav.collections}
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
