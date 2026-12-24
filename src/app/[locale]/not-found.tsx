import { getLocale } from 'next-intl/server';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { Section } from '@/components/ui';
import type { routing } from '@/i18n/routing';

// For a page that calls notFound() itself: inside the locale layout's <main>, with its menu and footer.
export default async function LocaleNotFound() {
  const locale = (await getLocale()) as (typeof routing.locales)[number];
  return (
    <Section tone="cream" glow="dawn" pad="none">
      <NotFoundPage locales={[locale]} />
    </Section>
  );
}
