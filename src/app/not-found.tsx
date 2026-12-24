import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { routing } from '@/i18n/routing';
import './globals.css';

// What every wrong address shows, under /en too: no route matches it, so Next never enters [locale]. The static
// build writes it as 404.html, which GitHub Pages serves.
export const metadata = { title: 'GIEO', icons: { icon: 'data:,' } };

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
