// The site on a phone, against a running production server.
//   layout   every page, both languages, eleven phone and tablet sizes: nothing wider than the screen, no text
//            under 12 px, no tap target under 44 px, no field under 16 px (iOS zooms into those), no script error
//   bar      the browser bar slides away and back (svh and lvh are pinned to the two heights, which Chromium
//            alone does not do): the page keeps its length, the reader their place, and the hero its foot
//   lines    the hero never shows two of its lines at once
//   notch    held sideways with a notch: colour runs to both edges, copy and buttons stay clear of it
//   sideways the hero's word, the lotus and each product fit a screen 340 px high
//   roots    on the Full tier the roots are drawn only where the hero pins: elsewhere they would cross its copy
//   light    on the Lite tier no 3D code is downloaded
//
// Usage: node scripts/qa-phone.mjs [check ...] [--base http://localhost:3101] [--tier lite|full] [--part 1/3]
// `layout` takes about 90 s for one tier; --part splits its views so the parts can run side by side.
// Exit 1 when a check fails.
import { chromium } from 'playwright';
import sharp from 'sharp';

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv.splice(i, 2)[1] : fallback;
};
const base = opt('base', 'http://localhost:3101').replace(/\/+$/, '');
const tier = opt('tier', 'lite');
const [part, parts] = opt('part', '1/1').split('/').map(Number);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let failed = 0;
const say = (ok, name, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(30)} ${detail}`);
};

const phone = (width, height) => browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
async function open(page, route, as = tier) {
  await page.goto(`${base}${route}?tier=${as}`, { waitUntil: 'load' });
  await page.waitForSelector('html[data-motion-ready]', { state: 'attached', timeout: 20000 });
  await page.waitForFunction(() => !('loading' in document.documentElement.dataset), null, { timeout: 15000 });
  await page.waitForTimeout(600);
}
const scrollTo = async (page, y, wait = 300) => {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await page.waitForTimeout(wait);
};

// Runs in the page: what a reader could not read, reach or hit.
function survey(edge) {
  const slack = edge ? 8 : 1; // next to a notch the big word may hang out by its optical margin
  const vw = document.documentElement.clientWidth;
  const out = { wide: document.documentElement.scrollWidth - vw, zoom: visualViewport.scale, over: [], small: [], taps: [], fields: [] };
  const name = (el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 32)}"`;
  const seen = (el) => {
    const c = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    return c.display !== 'none' && c.visibility !== 'hidden' && b.width > 0 && b.height > 0 && !el.closest('[aria-hidden="true"], [data-ornament], .sr-only');
  };
  // Bands, sliding lines, the marquee and the Collections row leave the screen on purpose.
  // Next to a notch, a tilted print's corner may too: it is a picture, and most of it is clear.
  const moves = `[data-band], [data-slide], [data-showroom-track], .marquee-track${edge ? ', .print' : ''}`;
  for (const el of document.body.querySelectorAll('*')) {
    const text = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!text.length || !seen(el)) continue;
    if (parseFloat(getComputedStyle(el).fontSize) < 12) out.small.push(name(el));
    if (el.closest(moves)) continue;
    const range = document.createRange();
    if (text.some((n) => (range.selectNodeContents(n), [...range.getClientRects()].some((b) => b.width && (b.left < edge - slack || b.right > vw - edge + slack))))) out.over.push(name(el));
  }
  for (const el of document.querySelectorAll('a[href], button, input, textarea, select, summary')) {
    if (!seen(el)) continue;
    const b = el.getBoundingClientRect();
    // half a pixel of tolerance; a link inside a sentence is exempt (WCAG 2.5.8)
    if ((b.height < 43.5 || b.width < 43.5) && !el.closest('p')) out.taps.push(`${Math.round(b.width)}x${Math.round(b.height)} ${name(el)}`);
    if (!el.closest(moves) && (b.left < edge - slack || b.right > vw - edge + slack)) out.over.push(name(el));
    if (el.matches('input, textarea, select') && parseFloat(getComputedStyle(el).fontSize) < 16) out.fields.push(name(el));
  }
  return out;
}

const SIZES = [[320, 568], [360, 640], [375, 553], [390, 664], [390, 844], [412, 915], [430, 932], [844, 340], [667, 375], [768, 1024], [820, 1180]];
const ROUTES = ['', '/about', '/collections', '/get-involved', '/contact'];

async function layout() {
  const jobs = SIZES.flatMap((size) => ['/en', '/vi'].flatMap((l) => ROUTES.map((r) => [size, l + r]))).filter((_, i) => i % parts === part - 1);
  const total = jobs.length;
  const bad = [];
  const one = async ([[w, h], route]) => {
    const context = await phone(w, h);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`script: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
    try {
      await open(page, route);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += h * 0.8) await scrollTo(page, y, 40); // whatever arrives on scroll has arrived
      const s = await page.evaluate(survey, 0);
      if (s.wide > 0 || s.zoom !== 1) errors.push(`page ${s.wide}px wider than the screen (zoom ${s.zoom})`);
      for (const k of ['over', 'small', 'taps', 'fields']) errors.push(...new Set(s[k].map((x) => `${k}: ${x}`)));
    } catch (e) {
      errors.push(e.message.split('\n')[0]);
    }
    if (errors.length) bad.push(`${w}x${h} ${route}: ${[...new Set(errors)].slice(0, 5).join(' | ')}`);
    await context.close();
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await one(jobs.shift()); }));
  say(!bad.length, 'layout', `${total - bad.length} of ${total} views (${tier})`);
  bad.forEach((b) => console.log(`      ${b}`));
}

/** A page whose svh and lvh are pinned to the heights a phone has with its browser bar showing and gone. */
async function barPhone(width, small, large) {
  const context = await phone(width, small);
  const page = await context.newPage();
  const fix = (css) =>
    css.replace(/\{[^{}]*\}/g, (block) => block.replace(/(\d*\.?\d+)([sl])vh/g, (_, n, k) => `calc(${n} * ${(k === 's' ? small : large) / 100}px)`));
  await page.route('**/*', async (route) => {
    if (!['document', 'stylesheet'].includes(route.request().resourceType())) return route.fallback();
    const response = await route.fetch();
    const body = await response.text();
    const html = /html/.test(response.headers()['content-type'] ?? '');
    return route.fulfill({ response, body: html ? body.replace(/<style[\s\S]*?<\/style>/g, fix) : fix(body) });
  });
  await page.addInitScript(([s, l]) => {
    const px = (v) => String(v).replace(/(\d*\.?\d+)([sl])vh/g, (_, n, k) => `${(n * (k === 's' ? s : l)) / 100}px`);
    const proto = CSSStyleDeclaration.prototype;
    const text = Object.getOwnPropertyDescriptor(proto, 'cssText');
    Object.defineProperty(proto, 'cssText', { ...text, set(v) { text.set.call(this, px(v)); } });
    const set = proto.setProperty;
    proto.setProperty = function (k, v, p) { return set.call(this, k, px(v), p ?? ''); };
  }, [small, large]);
  return page;
}

async function bar() {
  for (const [w, small, large] of [[375, 553, 628], [360, 590, 646], [390, 664, 745], [412, 780, 836]]) {
    const page = await barPhone(w, small, large);
    await open(page, '/en');
    await page.evaluate(() => document.querySelector('#vision-mission').scrollIntoView());
    const at = () => page.evaluate(() => [document.documentElement.scrollHeight, Math.round(document.querySelector('#vision-mission').getBoundingClientRect().top)]);
    await page.waitForTimeout(500);
    const seen = [await at()];
    for (const height of [large, small]) {
      await page.setViewportSize({ width: w, height });
      await page.waitForTimeout(800);
      seen.push(await at());
    }
    const still = seen.every(([h, top]) => Math.abs(h - seen[0][0]) <= 1 && Math.abs(top - seen[0][1]) <= 2);
    say(still, `bar ${w}x${small}-${large} place`, seen.map((s) => s.join('@')).join('  '));

    // With the bar gone the film must still reach the foot of the screen: soil or plum there, never the page's cream.
    await page.setViewportSize({ width: w, height: large });
    const pinned = await page.evaluate(() => getComputedStyle(document.querySelector('[data-hero-pin]')).position === 'sticky');
    if (pinned) {
      const run = await page.evaluate(() => document.querySelector('#hero').offsetHeight - innerHeight);
      const pale = [];
      for (let p = 0.4; p <= 1; p += 0.05) {
        await scrollTo(page, p * run, p < 0.45 ? 2500 : 450);
        const { channels } = await sharp(await page.screenshot({ clip: { x: 0, y: large - 4, width: w, height: 4 } })).stats();
        const light = channels.slice(0, 3).reduce((a, c) => a + c.mean, 0) / 3;
        if (light > 120) pale.push(`${p.toFixed(2)}: ${Math.round(light)}`);
      }
      say(!pale.length, `bar ${w}x${small}-${large} foot`, pale.length ? `pale at ${pale.join(', ')}` : 'dark from the soil to the plum');
    }
    await page.context().close();
  }
}

async function lines() {
  for (const [w, h, route] of [[390, 664, '/vi'], [412, 915, '/en'], [1440, 900, '/en']]) {
    const context = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await context.newPage();
    await open(page, route);
    const run = await page.evaluate(() => document.querySelector('#hero').offsetHeight - innerHeight);
    let worst = 0;
    const shown = new Set();
    for (let i = 0; i <= 80; i++) {
      await scrollTo(page, (run * i) / 80, 50);
      const on = await page.evaluate(() => [...document.querySelectorAll('[data-hero-beat]')].map((el) => +getComputedStyle(el).opacity));
      worst = Math.max(worst, on.filter((o) => o > 0.03).length);
      on.forEach((o, k) => o > 0.97 && shown.add(k));
    }
    say(worst === 1 && shown.size === 4, `lines ${w}x${h} ${route}`, `${shown.size} of 4 lines shown, at most ${worst} at once`);
    await context.close();
  }
}

async function notch() {
  for (const route of ['/en', '/vi/about', '/en/collections', '/vi/contact']) {
    const context = await phone(852, 340);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59, bottom: 21, top: 0 } });
    await open(page, route);
    const s = await page.evaluate(survey, 59);
    const cover = await page.evaluate(() => /viewport-fit=cover/.test(document.querySelector('meta[name=viewport]')?.content ?? ''));
    say(cover && !s.over.length && s.wide <= 0, `notch ${route}`, cover ? (s.over.slice(0, 4).join(' | ') || 'clear of 59 px on both sides') : 'no viewport-fit=cover');
    await context.close();
  }
}

async function sideways() {
  const context = await phone(844, 340);
  const page = await context.newPage();
  await open(page, '/en');
  const word = await page.evaluate(() => { const r = document.querySelector('[data-hero-word]').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.height)]; });
  say(word[0] >= 60 && word[1] <= 340 && word[2] >= 100, 'sideways word', `from ${word[0]} to ${word[1]} of 340`);
  const lotus = await page.evaluate(() => Math.round(document.querySelector('[data-film="lotus"]').getBoundingClientRect().height));
  say(lotus >= 200 && lotus <= 340, 'sideways lotus', `${lotus} px`);
  await open(page, '/vi/collections');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.showroom-product')].map((el) => Math.round(el.getBoundingClientRect().height)));
  say(rows.length > 0 && rows.every((h) => h <= 340), 'sideways products', rows.join(', '));
  await context.close();
}

async function roots() {
  for (const [w, h, drawn] of [[360, 590, false], [844, 340, false], [390, 664, true]]) {
    const context = await phone(w, h);
    const page = await context.newPage();
    await open(page, '/en', 'full');
    const on = await page.evaluate(() => !!document.querySelector('[data-roots-stage]'));
    say(on === drawn, `roots ${w}x${h}`, on ? 'drawn' : 'not drawn');
    await context.close();
  }
}

async function light() {
  const context = await phone(390, 664);
  const page = await context.newPage();
  const three = [];
  page.on('response', async (r) => {
    if (r.request().resourceType() !== 'script') return;
    const body = await r.text().catch(() => '');
    if (body.includes('WebGLRenderer')) three.push(`${r.url().split('/').pop()} ${Math.round(body.length / 1024)} KB`);
  });
  await open(page, '/en');
  await page.waitForTimeout(1500);
  say(tier === 'full' ? three.length > 0 : !three.length, `light (${tier})`, three.join(', ') || 'no three.js');
  await context.close();
}

const checks = { layout, bar, lines, notch, sideways, roots, light };
const wanted = argv.length ? argv : Object.keys(checks);
for (const name of wanted) {
  if (!checks[name]) { console.error(`unknown check: ${name}`); process.exit(2); }
  await checks[name]();
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
