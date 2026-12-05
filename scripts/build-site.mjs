#!/usr/bin/env node
// Builds the public site from the latest published content snapshot (spec §7).
//
//   node scripts/build-site.mjs                      # fetch latest snapshot for CONTENT_CHANNEL from Supabase
//   node scripts/build-site.mjs --snapshot s.json    # build from a local snapshot (images still come from Storage)
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (secret key), CONTENT_CHANNEL=production|preview.
// When CONTENT_CHANNEL is unset it follows VERCEL_ENV (production → production, otherwise preview).
// SITE_NOINDEX=1 marks the build noindex without changing the content (DEV/UAT builds).
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { Eta } from 'eta';
import {
  snapshotSchema, branchAddress, localPhone, intlPhone, priceLong, priceShort, priceNumber,
} from '../shared/schema.mjs';
import { checkSnapshot } from '../supabase/functions/_shared/publish-rules.js';
import { homeJsonLd, catalogJsonLd, scriptJson } from './lib/jsonld.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const BASE = 'https://matsobafloral.co.za';
const DEFAULT_OG = { url: `${BASE}/assets/img/brand/og-image.jpg`, width: 1200, height: 630,
  alt: 'Matšoba Floral & Gifting logo beside a bouquet of red roses' };

try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no local .env */ }

const { values: args } = parseArgs({ options: { snapshot: { type: 'string' } } });

function fail(msg) {
  console.error(`\n✖ build-site: ${msg}\n`);
  process.exit(1);
}

const channel = process.env.CONTENT_CHANNEL
  || (process.env.VERCEL_ENV ? (process.env.VERCEL_ENV === 'production' ? 'production' : 'preview') : 'production');
if (!['production', 'preview'].includes(channel)) fail(`CONTENT_CHANNEL must be production or preview (got "${channel}")`);

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (Vercel build env or .env).');
const supabase = createClient(url, key, { auth: { persistSession: false } });

// ─── 1–2. Load snapshot ───
let snapshot, publishedAt, publicationId;
if (args.snapshot) {
  snapshot = JSON.parse(await fs.readFile(args.snapshot, 'utf8'));
  publishedAt = new Date();
  publicationId = 'local';
} else {
  const { data, error } = await supabase
    .from('publications')
    .select('id, snapshot, created_at')
    .eq('channel', channel)
    .neq('status', 'failed')
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) fail(`could not read publications: ${error.message}`);
  if (!data) fail(`no "${channel}" publication exists yet. Publish from the dashboard (or run npm run seed) first.`);
  snapshot = data.snapshot;
  publishedAt = new Date(data.created_at);
  publicationId = data.id;
}
console.log(`build-site: channel=${channel} publication=${publicationId}`);

// ─── 3. Validate ───
const problems = checkSnapshot(snapshot);
if (problems.length) fail('snapshot failed publish rules:\n' + problems.map((p) => `  • ${p.where}: ${p.message}`).join('\n'));
const parsed = snapshotSchema.safeParse(snapshot);
if (!parsed.success) {
  fail('snapshot failed schema validation:\n' + parsed.error.issues.map((i) => `  • ${i.path.join('.')}: ${i.message}`).join('\n'));
}
const s = parsed.data;

// ─── 4. Media ───
await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(path.join(DIST, 'media'), { recursive: true });

const mediaFile = (id) => `${id}${path.extname(s.media[id].path).toLowerCase() || '.webp'}`;
const entries = Object.keys(s.media);
let next = 0;
async function worker() {
  while (next < entries.length) {
    const id = entries[next++];
    const { data, error } = await supabase.storage.from('media').download(s.media[id].path);
    if (error) throw new Error(`download ${s.media[id].path}: ${error.message}`);
    await fs.writeFile(path.join(DIST, 'media', mediaFile(id)), Buffer.from(await data.arrayBuffer()));
  }
}
try {
  await Promise.all(Array.from({ length: 6 }, worker));
} catch (e) {
  fail(e.message);
}
console.log(`build-site: downloaded ${entries.length} images`);

// ─── 5. Render ───
const img = (id) => {
  const m = s.media[id];
  if (!m) throw new Error(`unknown media ${id}`);
  return { src: `/media/${mediaFile(id)}`, width: m.width, height: m.height, alt: m.alt };
};
const abs = (p) => BASE + p;
const preview = channel === 'preview' || process.env.SITE_NOINDEX === '1';
const lastmod = publishedAt.toISOString().slice(0, 10);
const waLink = `https://wa.me/${s.settings.whatsapp_number}`;
const ogImage = s.settings.og_media_id
  ? { ...img(s.settings.og_media_id), url: abs(img(s.settings.og_media_id).src) }
  : DEFAULT_OG;
const heroSrc = img(s.blocks['home.hero'].image_media_id).src;

// Cache-buster for /assets (served with an immutable cache header).
const assetVersion = createHash('sha256')
  .update(await fs.readFile(path.join(ROOT, 'static/assets/css/style.css')))
  .update(await fs.readFile(path.join(ROOT, 'static/assets/js/main.js')))
  .digest('hex').slice(0, 10);

const ctx = {
  base: BASE,
  assetVersion,
  preview,
  site: s.settings,
  blocks: s.blocks,
  gallery: s.gallery,
  features: s.features,
  faqs: s.faqs,
  branches: s.branches,
  products: s.products,
  featured: s.products.filter((p) => p.is_featured),
  quoteOptions: s.quoteOptions,
  year: publishedAt.getFullYear(),
  waLink,
  phoneLocal: localPhone(s.settings.whatsapp_number),
  phoneIntl: intlPhone(s.settings.whatsapp_number),
  clientConfig: scriptJson({ whatsapp: s.settings.whatsapp_number, business: s.settings.business_name }, 0),
  lastmod,
  ogImage,
  heroUrl: abs(heroSrc),
  img,
  abs,
  branchAddress,
  priceLong,
  priceShort,
  priceNumber,
};

const html = new Eta({ views: path.join(ROOT, 'templates'), autoEscape: true, cache: true });
const text = new Eta({ views: path.join(ROOT, 'templates'), autoEscape: false, autoTrim: false });

async function write(rel, content) {
  const file = path.join(DIST, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content);
}

await write('index.html', html.render('./index', {
  ...ctx,
  page: {
    key: 'home',
    hashBase: '',
    url: `${BASE}/`,
    title: s.settings.seo_title,
    description: s.settings.seo_description,
    ogTitle: s.settings.og_title,
    ogDescription: s.settings.og_description,
    twitterDescription: s.settings.twitter_description,
    ogImage,
    geo: true,
    preload: heroSrc,
    jsonld: scriptJson(homeJsonLd(ctx)),
  },
}));

const catalogOg = s.products.length
  ? { ...img(s.products[0].media_id), url: abs(img(s.products[0].media_id).src) }
  : ogImage;
await write('catalog/index.html', html.render('./catalog', {
  ...ctx,
  page: {
    key: 'catalog',
    hashBase: '/',
    url: `${BASE}/catalog`,
    title: s.settings.catalog_seo_title,
    description: s.settings.catalog_seo_description,
    ogTitle: s.settings.catalog_seo_title,
    ogDescription: s.settings.catalog_og_description,
    twitterDescription: s.settings.catalog_og_description,
    ogImage: catalogOg,
    jsonld: scriptJson(catalogJsonLd(ctx)),
  },
}));

const productImages = s.products.map((p) => abs(img(p.media_id).src));
const homeImages = [
  abs(heroSrc),
  abs(img(s.blocks['home.story'].image_media_id).src),
  ...s.gallery.map((g) => abs(img(g.media_id).src)),
  ...productImages,
];
await write('sitemap.xml', html.render('./sitemap.xml.eta', {
  lastmod,
  pages: [
    { url: `${BASE}/`, images: [...new Set(homeImages)] },
    { url: `${BASE}/catalog`, images: productImages },
  ],
}));

await write('llms.txt', text.render('./llms.txt.eta', ctx));

// ─── 7. Static files ───
await fs.cp(path.join(ROOT, 'static'), DIST, { recursive: true });
if (preview) {
  await write('robots.txt', 'User-agent: *\nDisallow: /\n');
}

console.log(`build-site: wrote dist/ (${preview ? 'preview, noindex' : 'production'})`);
