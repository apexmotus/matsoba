#!/usr/bin/env node
// Read-only smoke test for a deployed site: node scripts/smoke.mjs https://matsoba-floral-dev.vercel.app
//
// Checks that each route renders real content from the target host. A page that 302s to a
// Vercel login (Deployment Protection) or to another host fails, even though it answers 200.
import { chromium } from 'playwright';

const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/smoke.mjs <base-url>');
  process.exit(2);
}
const base = new URL(target);
const failures = [];
const check = (ok, msg) => {
  console.log(`${ok ? '✔' : '✖'} ${msg}`);
  if (!ok) failures.push(msg);
};

const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [];
// Vercel Web Analytics only exists on Vercel; ignore it so the script also runs against `npm run serve`.
page.on('console', (m) => {
  if (m.type() === 'error' && !m.location().url.includes('/_vercel/')) consoleErrors.push(`${page.url()}: ${m.text()}`);
});
page.on('pageerror', (e) => consoleErrors.push(`${page.url()}: ${e.message}`));

async function open(path) {
  const res = await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
  const finalHost = new URL(page.url()).host;
  check(res?.ok() && finalHost === base.host, `${path} → ${res?.status()} on ${finalHost}`);
  return res;
}

// Home: business name, hero heading, hero photo from /media actually loads.
await open('/');
check((await page.title()).includes('Matšoba'), '/ title names the business');
check(((await page.locator('h1').first().textContent()) ?? '').trim().length > 10, '/ has a hero heading');
const heroLoaded = await page.locator('img[src^="/media/"]').first()
  .evaluate((img) => img.complete && img.naturalWidth > 0).catch(() => false);
check(heroLoaded, '/ loads a photo from /media');
check(await page.locator('script[type="application/ld+json"]').count() > 0, '/ has JSON-LD');

// Catalog: at least one bouquet with a price.
await open('/catalog');
check(/R\s?\d/.test((await page.locator('main').textContent()) ?? ''), '/catalog shows prices');

// Dashboard: the SPA boots and shows the sign-in form (no data access without login).
await open('/admin');
await page.getByRole('heading', { name: 'Sign in to the dashboard' })
  .waitFor({ timeout: 15000 }).then(() => check(true, '/admin shows the sign-in form'),
    () => check(false, '/admin shows the sign-in form'));

// Generated text files.
for (const [path, re] of [['/llms.txt', /^# Matšoba/], ['/sitemap.xml', /<urlset/], ['/robots.txt', /User-agent/]]) {
  const res = await page.request.get(new URL(path, base).href, { maxRedirects: 0 });
  check(res.ok() && re.test(await res.text()), `${path} → ${res.status()}`);
}

await browser.close();

check(consoleErrors.length === 0, `no console errors${consoleErrors.length ? `:\n  ${consoleErrors.join('\n  ')}` : ''}`);

if (failures.length) {
  console.error(`\n${failures.length} smoke check(s) failed against ${base.origin}`);
  process.exit(1);
}
console.log(`\nAll smoke checks passed against ${base.origin}`);
