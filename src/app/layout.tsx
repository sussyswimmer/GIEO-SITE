import type { Viewport } from 'next';
import type { ReactNode } from 'react';

// The page runs under an iPhone's notch when it is held sideways; --gutter (tokens.css) keeps the copy clear of it.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

// Required because src/app/not-found.tsx exists (next-intl's documented setup): without it the first 404
// outside a locale (a film manifest that is not rendered yet) fails to compile and takes the dev server down.
// <html> and <body> come from [locale]/layout.tsx and from not-found.tsx.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
