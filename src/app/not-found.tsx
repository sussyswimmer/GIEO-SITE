import { NotFoundPage } from '@/components/layout/NotFoundPage';
import en from '@/content/en.json';
import vi from '@/content/vi.json';
import { routing } from '@/i18n/routing';
import './globals.css';

// What every wrong address shows, under /en too: no route matches it, so Next never enters [locale]. The static
// build writes it as 404.html, which GitHub Pages serves.
const line = (s: string) => s.replace(/\.$/, '');
export const metadata = {
  title: `${line(vi.notFound.title)} · ${line(en.notFound.title)} · ${vi.meta.siteName}`,
  icons: { icon: 'data:,' },
};

export default function RootNotFound() {
  return (
    <html lang={routing.defaultLocale}>
      <body>
        <main id="main">
          <NotFoundPage locales={routing.locales} />
        </main>
      </body>
    </html>
  );
}
