// docs/10-critique.md C1, C3, C6, C7: nobody loses their place, and nothing moves the page but the reader.
// Against a running production server.
//   place    Home: reload, Back and a language switch land in the same section, the same share of it, with no loader
//   twice    a page visited twice keeps two places; a link to it still opens at its top
//   early    a reader who scrolls before the scripts arrive is left where they are (after a # link and a reload)
//   hash     a malformed # does not take the page down
//   storage  with sessionStorage blocked, a reload and a # link still skip the loader
//   focus    Tab onto a hero button shows its line; the window coming back to the front moves nothing
//   click    a hero button pressed just after the pin lets go opens its page, by mouse and by touch
//   films    a film cut on a long jump does not start again off screen; slow headers do not count as a stall
//   queue    one film at a time on an ordinary scroll; a manifest that never comes holds no other film up
//   copy     the contact page's copy button stays put, speaks on every press, and works without the clipboard
//   404      a wrong address links to each language's own pages, whatever language the cookie names
//
// Usage: node scripts/qa-return.mjs [check ...] [--base http://localhost:3101]      Exit 1 when a check fails.
import { chromium } from 'playwright';

const argv = process.argv.slice(2);
const at = argv.indexOf('--base');
const base = (at >= 0 ? argv.splice(at, 2)[1] : 'http://localhost:3101').replace(/\/+$/, '');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let failed = 0;
const say = (ok, name, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(34)} ${detail}`);
};

async function open(w = 390, h = 844) {
  const context = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  return page;
}
const ready = async (page) => {
  await page.waitForFunction(() => 'motionReady' in document.documentElement.dataset, null, { timeout: 20000 });
  await page.waitForTimeout(400);
};
const y = (page) => page.evaluate(() => Math.round(scrollY));
const go = async (page, to) => {
  await page.evaluate((v) => window.scrollTo(0, v), to);
  await page.waitForTimeout(500);
};
const follow = async (page, end) => {
  await page.evaluate((e) => [...document.querySelectorAll('a')].find((a) => new URL(a.href).pathname.replace(/\/$/, '').endsWith(e)).click(), end);
  await page.waitForFunction((e) => location.pathname.replace(/\/$/, '').endsWith(e), end);
  await ready(page);
};
// how far into the pillars the top of the screen stands: the same number in both languages
const share = (page) =>
  page.evaluate(() => {
    const r = document.querySelector('#pillars').getBoundingClientRect();
    return +(-r.top / r.height).toFixed(2);
  });
const loader = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.site-loader');
    return !!el && getComputedStyle(el).display !== 'none';
  });

const film = (r) => r.url().match(/film\/(\w+\/\w+\.(?:h264|mp4))$/)?.[1];

const checks = {
  async place() {
    for (const [w, h, tier] of [[390, 844, 'lite'], [1440, 900, 'full']]) {
      const page = await open(w, h);
      await page.goto(`${base}/en?tier=${tier}`);
      await ready(page);
      // a first visit gets the italic face late, and it changes the height of a quote above: measure after it
      await page.waitForFunction(() => [...document.fonts].some((f) => f.style === 'italic' && f.status === 'loaded'));
      await go(page, await page.evaluate(() => document.querySelector('#pillars').getBoundingClientRect().top + scrollY + 300));
      const was = await share(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      const covered = await loader(page);
      await ready(page);
      const top = () => page.evaluate(() => document.querySelector('#pillars').getBoundingClientRect().top);
      const landed = await top();
      await page.waitForTimeout(2000); // the last fonts are in by now, and must not have moved the page
      say(!covered && (await share(page)) === was && Math.abs((await top()) - landed) < 2, `place: reload ${w}`, `share ${was} → ${await share(page)}, moved ${Math.round((await top()) - landed)} px after, loader ${covered}`);
      await follow(page, '/about');
      say((await y(page)) === 0, `place: a new page ${w}`, `opens at ${await y(page)}`);
      await page.goBack();
      await page.waitForSelector('#pillars');
      await ready(page);
      say((await share(page)) === was, `place: Back ${w}`, `share ${was} → ${await share(page)}`);
      await page.evaluate(() => document.querySelector('header a[lang="vi"]').click());
      await page.waitForFunction(() => document.documentElement.lang === 'vi');
      await page.waitForTimeout(300);
      await ready(page);
      say(Math.abs((await share(page)) - was) <= 0.01, `place: language ${w}`, `share ${was} → ${await share(page)}, errors ${page.errors.length}`);
      await page.context().close();
    }
  },
  async twice() {
    const page = await open();
    await page.goto(`${base}/en/about?tier=lite`);
    await ready(page);
    await go(page, 4000);
    await follow(page, '/collections');
    await follow(page, '/about');
    const top = await y(page);
    await go(page, 300);
    await page.goBack();
    await page.waitForFunction(() => location.pathname.includes('collections'));
    await ready(page);
    await page.goBack();
    await page.waitForFunction(() => location.pathname.includes('about'));
    await ready(page);
    say(top === 0 && Math.abs((await y(page)) - 4000) < 60, 'twice', `second visit opened at ${top}; Back to the first at ${await y(page)} (was 4000)`);
    await page.context().close();
  },
  async early() {
    for (const [name, path, reload] of [['# link', '/en/get-involved?tier=lite#mentor', false], ['reload', '/en/about?tier=lite', true]]) {
      const page = await open(1280, 800);
      if (reload) {
        await page.goto(base + path);
        await ready(page);
        await go(page, 3000);
      }
      await page.route('**/_next/static/chunks/**', async (r) => {
        await new Promise((d) => setTimeout(d, 2500));
        await r.continue().catch(() => {});
      });
      if (reload) await page.reload({ waitUntil: 'commit' });
      else await page.goto(base + path, { waitUntil: 'commit' });
      await page.waitForSelector('footer', { state: 'attached' });
      await page.waitForTimeout(500);
      const from = await y(page);
      await page.mouse.move(640, 400);
      await page.mouse.wheel(0, reload ? -1500 : 1200);
      await page.waitForFunction((v) => Math.round(scrollY) !== v, from, { timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(400);
      const to = await y(page);
      await ready(page);
      say(from !== to && Math.abs((await y(page)) - to) < 60, `early: ${name}`, `${from}, wheeled to ${to}, after the scripts ${await y(page)}`);
      await page.context().close();
    }
  },
  async hash() {
    for (const h of ['#%', '#50%25-off%', '#%E0%A4%A', '#nothing']) {
      const page = await open();
      await page.goto(`${base}/en/about?tier=lite${h}`);
      await ready(page).catch(() => {});
      say((await page.locator('main h1').count()) === 1 && !page.errors.length, `hash: ${h}`, page.errors[0] ?? 'the page stands');
      await page.context().close();
    }
  },
  async storage() {
    const page = await open();
    await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
    await page.goto(`${base}/en?tier=lite`);
    await ready(page);
    await go(page, 5000);
    await page.reload({ waitUntil: 'domcontentloaded' });
    const again = await loader(page);
    await page.goto('about:blank');
    await page.goto(`${base}/en?tier=lite#pillars`, { waitUntil: 'domcontentloaded' });
    const linked = await loader(page);
    await ready(page);
    say(!again && !linked && !page.errors.length, 'storage', `loader on a reload ${again}, on a # link ${linked}, errors ${page.errors.length}`);
    await page.context().close();
  },
  async focus() {
    const page = await open(1440, 900);
    await page.goto(`${base}/en?tier=lite`);
    await ready(page);
    const beat = () => page.evaluate(() => Number(getComputedStyle(document.activeElement.closest('[data-hero-beat]') ?? document.documentElement).opacity) * Number(!!document.activeElement.closest('[data-hero-beat]')));
    for (let i = 0; i < 14 && !(await page.evaluate(() => !!document.activeElement.closest('[data-hero-beat]'))); i++) await page.keyboard.press('Tab');
    await page.waitForTimeout(500);
    say((await beat()) === 1, 'focus: Tab', `at ${await y(page)} its line stands at opacity ${await beat()}`);
    await go(page, 7000);
    // what the browser sends when its window returns to the front
    await page.evaluate(() => {
      const el = document.activeElement;
      window.dispatchEvent(new FocusEvent('blur'));
      window.dispatchEvent(new FocusEvent('focus'));
      el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    });
    await page.waitForTimeout(400);
    say(Math.abs((await y(page)) - 7000) < 5, 'focus: the window returns', `7000 → ${await y(page)}`);
    await page.context().close();
  },
  async click() {
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      const page = await context.newPage();
      for (const past of [60, 100]) {
        await page.goto(`${base}/en?tier=lite`);
        await ready(page);
        const link = page.locator('[data-hero-beat] a').filter({ hasText: 'See the collection' }).first();
        const end = await page.evaluate(() => {
          const r = document.querySelector('[data-hero-pin]').parentElement.getBoundingClientRect();
          return Math.round(r.bottom + scrollY - innerHeight);
        });
        await go(page, end + past);
        const box = await link.boundingBox();
        const spot = [box.x + box.width / 2, box.y + box.height / 2];
        if (touch) await page.touchscreen.tap(...spot);
        else await page.mouse.click(...spot);
        const went = await page.waitForURL(/collections/, { timeout: 5000 }).then(() => true, () => false);
        say(went, `click: ${touch ? 'tap' : 'mouse'} +${past}`, went ? 'opens Collections' : `the click is lost, page at ${await y(page)} (was ${end + past})`);
      }
      await context.close();
    }
  },
  async queue() {
    const page = await open();
    const line = await page.context().newCDPSession(page);
    await line.send('Network.enable');
    await page.goto(`${base}/en?tier=still`); // puts the scripts in the cache, and no film
    await ready(page);
    await line.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 200_000, uploadThroughput: 200_000 });
    const busy = new Set();
    const log = [];
    page.on('request', (r) => film(r) && (busy.add(film(r)), log.push(`start ${film(r)}`)));
    page.on('requestfailed', (r) => film(r) && (busy.delete(film(r)), log.push(`cut ${film(r)}`)));
    page.on('requestfinished', (r) => film(r) && busy.delete(film(r)));
    await page.goto(`${base}/en?tier=lite`);
    await ready(page);
    await page.waitForTimeout(1500);
    for (const to of [900, 1800, 2600, 3300, 3900]) {
      await go(page, to);
      await page.waitForTimeout(400);
    }
    await page.waitForTimeout(3000);
    // the order of a cut and the start after it varies by an event: what counts is what is open now
    say(busy.size === 1 && [...busy][0].startsWith('weave'), 'queue: scrolling on', `on the weave, downloading: ${[...busy].join(', ') || 'nothing'} (${log.join(', ')})`);
    await page.context().close();

    const hung = await open();
    const asked = [];
    hung.on('request', (r) => film(r) && asked.push(film(r)));
    await hung.route(/seed\/manifest\.json/, () => {}); // never answered
    await hung.goto(`${base}/en?tier=lite`);
    await ready(hung);
    await go(hung, 1000);
    await hung.waitForTimeout(9000);
    say(asked.some((f) => f.startsWith('weave')), 'queue: a hung manifest', asked.join(', ') || 'no other film asked for');
    await hung.context().close();
  },
  async copy() {
    const context = await browser.newContext({ viewport: { width: 1080, height: 810 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    await page.goto(`${base}/vi/contact?tier=lite`);
    await ready(page);
    const button = page.locator('main form button[type=button]');
    const said = () => page.locator('main form [role=status]').first().innerText();
    await button.scrollIntoViewIfNeeded();
    await button.hover(); // it lifts 2 px under the pointer
    await page.waitForTimeout(600);
    const before = await button.boundingBox();
    await button.click();
    await page.waitForTimeout(300);
    const after = await button.boundingBox();
    const first = await said();
    say(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1 && Math.abs(after.width - before.width) < 1, 'copy: the button stays put', `x ${before.x | 0} → ${after.x | 0}, y ${before.y | 0} → ${after.y | 0}`);
    await page.waitForTimeout(2500);
    await button.click(); // a second press inside the four seconds
    await page.waitForTimeout(2500);
    const second = await said();
    say(!!first && !!second, 'copy: said on every press', `"${first}", then "${second}" 2.5 s after the second press`);
    await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new DOMException('no', 'NotAllowedError'))));
    await page.waitForTimeout(2000);
    await button.click();
    await page.waitForTimeout(400);
    say(!!(await said()), 'copy: clipboard refused', `"${await said()}"`);
    await context.close();
  },
  async films() {
    let page = await open(390, 800);
    const log = [];
    const watch = () => {
      page.on('request', (r) => film(r) && log.push(`start ${film(r)}`));
      page.on('requestfailed', (r) => film(r) && log.push(`cut ${film(r)}`));
      page.on('requestfinished', (r) => film(r) && log.push(`done ${film(r)}`));
    };
    watch();
    const line = await page.context().newCDPSession(page);
    await line.send('Network.enable');
    await page.goto(`${base}/en?tier=lite`);
    await ready(page);
    await line.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 60_000, uploadThroughput: 60_000 });
    await page.reload();
    await ready(page);
    log.length = 0;
    // the order of the two observers varies, so several jumps; after each, no seed film may be on its way
    const loose = [];
    for (let i = 0; i < 6; i++) {
      const had = log.length;
      await go(page, 0);
      for (let t = 0; t < 40 && !log.slice(had).some((l) => l.startsWith('start seed')); t++) await page.waitForTimeout(100);
      await page.evaluate(() => document.querySelector('#craft').scrollIntoView({ behavior: 'instant' }));
      await page.waitForTimeout(250);
      await page.evaluate(() => document.querySelector('#pillars').scrollIntoView({ behavior: 'instant' }));
      await page.waitForTimeout(700);
      // up to 3 s for the browser to report the cut; the film itself would take a minute on this line
      const running = () => log.filter((l) => l.includes('seed')).pop()?.startsWith('start');
      for (let t = 0; t < 23 && running(); t++) await page.waitForTimeout(100);
      if (running()) loose.push(i + 1);
    }
    const cuts = log.filter((l) => l.startsWith('cut seed')).length;
    say(cuts > 0 && !loose.length, 'films: a long jump', `6 jumps away from the seed film, cut ${cuts} times; still downloading off screen after ${loose.length}`);
    await page.context().close();

    page = await open();
    log.length = 0;
    watch();
    await page.route(/seed\/\w+\.h264/, async (r) => {
      await new Promise((d) => setTimeout(d, 3500));
      await r.continue().catch(() => {});
    });
    await page.goto(`${base}/en?tier=lite`);
    await page.waitForTimeout(11000);
    say(!log.some((l) => /mp4|cut/.test(l)), 'films: slow headers', log.join(', '));
    await page.context().close();
  },
  async 404() {
    const page = await open();
    for (const [name, path, lang] of [['Trang chủ', '/vi', 'vi'], ['Bộ sưu tập', '/vi/collections', 'vi'], ['Home', '/en', 'en'], ['Collections', '/en/collections', 'en']]) {
      const res = await page.goto(`${base}/en/nope/deep`);
      const link = page.getByRole('link', { name, exact: true });
      const href = await link.getAttribute('href');
      await link.click();
      await page.waitForSelector('footer');
      const got = await page.evaluate(() => document.documentElement.lang);
      say(res.status() === 404 && got === lang && href.replace(/\/$/, '').endsWith(path), `404: ${name}`, `${href} opens ${new URL(page.url()).pathname} in ${got}`);
    }
    await page.context().close();
  },
};

const wanted = argv.length ? argv : Object.keys(checks);
await Promise.all(wanted.map((name) => checks[name]().catch((e) => say(false, name, e.message.split('\n')[0]))));
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
