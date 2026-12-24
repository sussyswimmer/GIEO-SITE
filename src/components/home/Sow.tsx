import { getTranslations } from 'next-intl/server';
import { ButtonLink, Container, FilmStage, Hairline, Section } from '@/components/ui';
import { VineStage } from '@/components/motion/VineStage';
import { ScrollCue } from './ScrollCue';

/**
 * S0 Sow: the hero and the meaning of "gieo" in one pin (docs/07 §3, docs/08 H0 and H1). The first screen
 * is the vista: pale ridges behind the seed film (film-stage.ts draws both into one canvas), the headline
 * standing in front of them (live HTML text and the LCP element; the seed hangs in its last letters), then
 * one row with the sub line, the two ways in and the IB line, and a slim band of the word and its gloss.
 *
 * Once the motion runtime is up (html[data-motion="on"], globals.css) the screen sticks for the length of
 * [data-hero-run] and the three beats take turns inside the film's textSafe box, which the runtime sizes
 * from the manifest (--safe-x, --safe-y): they crossfade in place and never travel over the soil or the
 * sprout. In the last beat [data-hero-ground] lifts, the soil sinks into plum ([data-hero-sink]) and the
 * runtime draws roots into [data-hero-roots]: one of them is the page thread. Without JS, or with reduced
 * motion, nothing sticks, nothing sinks, and the same copy reads top to bottom under the first screen.
 * All copy here is ink or plum: it sits on a film.
 *
 * On a phone the film is as tall as the screen gets (lvh) while the words are laid out in what shows with the
 * browser bar up (svh): when the bar slides away the soil still reaches the foot of the screen, and nothing moves.
 *
 * Beat type is sized to fit the box on a 375×667 phone in Vietnamese; the svh caps keep the dictionary
 * entry inside it on wide, short screens.
 */
export async function Sow() {
  const t = await getTranslations('home.hero');
  const m = await getTranslations('home.meaning');
  const nav = await getTranslations('nav');
  const craft = await getTranslations('home.craft');

  return (
    <Section tone="cream" glow="dawn" glowClassName="bottom-auto h-lvh" pad="none" id="hero" labelledBy="hero-title">
      <div data-hero-pin>
        <div data-hero-ground className="absolute inset-x-0 top-0 h-lvh min-h-(--hero-min)">
          <FilmStage scene="seed" className="!absolute inset-0" />
          {/* Act 1 (Full tier): the vine, the tree and the seed it drops, over the film and under the word. */}
          <VineStage />
          <div data-hero-sink aria-hidden="true" />
          <svg data-hero-roots data-ornament aria-hidden="true" />
        </div>

        <div className="relative flex h-svh min-h-(--hero-min) flex-col">
          <Container className="flex flex-1 flex-col pt-(--nav-offset)">
            {/* The first screen is the word alone (Maxwell, 2026-11-17: nothing pops up on load). The full
                name stays in the heading for screen readers and search; the sub line and the ways in come
                at the end of the hero, in the last beat. Where it stands is #hero-title in globals.css. */}
            <h1 id="hero-title" className="flex flex-1 flex-col">
              <span lang="en" className="sr-only">
                {t('eyebrow')}
              </span>
              <span data-hero-word className="word-in -ml-[0.04em] block font-serif text-hero whitespace-nowrap text-plum-ink">
                {t('headline')}
              </span>
            </h1>
          </Container>
          <ScrollCue />
        </div>

        <Container>
          <div data-hero-beats>
            <article data-hero-beat aria-labelledby="meaning-title">
              <div className="flex flex-wrap items-baseline gap-x-4">
                <h2 id="meaning-title" lang="vi" className="font-serif text-[min(var(--fs-mega),20svh)] leading-(--lh-mega) italic text-plum-ink">
                  {m('word')}
                </h2>
                {/* Pronunciation in the sans face: the ɛ glyph is in neither web font (DESIGN.md §3). */}
                <span className="font-sans text-body text-ink">{m('pos')}</span>
                <span className="font-sans text-body text-ink">{m('pron')}</span>
              </div>
              <p className="font-serif text-[min(var(--fs-quote),8svh)] leading-(--lh-quote) text-plum-ink">{m('gloss')}</p>
            </article>

            <p data-hero-beat className="text-body text-ink lg:text-lead">
              {m('body')}
            </p>

            <div data-hero-beat>
              {/* 18 px on a 667-high phone, 20 px from about 740: the Vietnamese beat has to end above the soil */}
              <p className="font-serif text-[clamp(1.125rem,2.7svh,1.25rem)] leading-(--lh-h3) text-plum-ink lg:text-h3">{m('intro')}</p>
              {/* 4 px on a 667-high phone, more as the screen allows: tight against the type the stitch reads as an underline */}
              <Hairline className="my-[max(0.25rem,3svh_-_1rem)] max-w-40 lg:mt-6 lg:mb-4" />
              <p className="text-body font-medium text-ink">{m('ibNote')}</p>
            </div>

            {/* The last beat: the sub line and the two ways in, once the sprout is up. */}
            <div data-hero-beat>
              <p className="max-w-[22ch] font-serif text-h3 italic text-plum-ink lg:max-w-[26ch]">{t('sub')}</p>
              <div className="mt-6 flex flex-col items-start gap-2 min-[26rem]:flex-row">
                <ButtonLink variant="primary" href="/collections">
                  {craft('cta')}
                </ButtonLink>
                <ButtonLink variant="secondary" href="/get-involved" className="bg-(--cream-a86)">
                  {nav('getInvolved')}
                </ButtonLink>
              </div>
            </div>
          </div>
        </Container>
      </div>
      {/* The pin's run: how long the screen holds while the film plays and the beats take their turns. */}
      <div data-hero-run aria-hidden="true" />
    </Section>
  );
}
