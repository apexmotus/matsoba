#!/usr/bin/env node
// One-off migration (spec §11): imports the hand-written site in legacy/ into Supabase,
// uploads its content images to Storage and creates the first production + preview publications.
//
//   node scripts/seed-from-html.mjs           # refuses if content already exists
//   node scripts/seed-from-html.mjs --force   # wipes the draft tables first (media rows are kept/upserted)
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { parse } from 'node-html-parser';
import { imageSize } from 'image-size';
import { blockSchemas, settingsSchema } from '../shared/schema.mjs';
import { checkSnapshot } from '../supabase/functions/_shared/publish-rules.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no local .env */ }
const { values: args } = parseArgs({ options: { force: { type: 'boolean' } } });

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. in .env).');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};
const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

const home = parse(await fs.readFile(path.join(ROOT, 'legacy/index.html'), 'utf8'));
const catalog = parse(await fs.readFile(path.join(ROOT, 'legacy/catalog/index.html'), 'utf8'));
const llms = await fs.readFile(path.join(ROOT, 'legacy/llms.txt'), 'utf8');
const homeLd = JSON.parse(home.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
const catalogLd = JSON.parse(catalog.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
const meta = (doc, sel) => doc.querySelector(sel)?.getAttribute('content') ?? '';

// ─── Guard ───
const existing = must(await db.from('site_settings').select('id'), 'read settings');
if (existing.length && !args.force) {
  console.error('Content already exists. Re-run with --force to wipe the draft tables and re-import.');
  process.exit(1);
}
if (args.force) {
  for (const t of ['gallery_items', 'features', 'faqs', 'branches', 'products', 'quote_options']) {
    must(await db.from(t).delete().not('id', 'is', null), `clear ${t}`);
  }
  must(await db.from('content_blocks').delete().not('key', 'is', null), 'clear blocks');
  must(await db.from('site_settings').delete().eq('id', 1), 'clear settings');
}

// ─── Images ───
const mediaByFile = new Map();
async function upload(rel, alt) {
  if (mediaByFile.has(rel)) return mediaByFile.get(rel);
  const file = path.join(ROOT, 'static', rel.replace(/^\//, ''));
  const buf = await fs.readFile(file);
  const { width, height } = imageSize(buf);
  const ext = path.extname(file).toLowerCase();
  const contentType = ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : 'image/jpeg';
  const storagePath = `library/seed/${path.basename(file).replace(/\.jpeg$/, '.jpg')}`;
  must(await db.storage.from('media').upload(storagePath, buf, { contentType, upsert: true }), `upload ${rel}`);
  const row = must(
    await db.from('media')
      .upsert({ storage_path: storagePath, width, height, bytes: buf.length, alt, original_name: path.basename(file), deleted_at: null },
        { onConflict: 'storage_path' })
      .select('id').single(),
    `media row ${rel}`,
  );
  mediaByFile.set(rel, row.id);
  console.log(`  ↑ ${storagePath} (${width}×${height}, ${Math.round(buf.length / 1024)} KB)`);
  return row.id;
}

console.log('Uploading images…');
const heroSrc = home.querySelector('.hero-bg').getAttribute('style').match(/url\('([^']+)'\)/)[1];
const heroId = await upload(heroSrc, 'Bouquet of fresh flowers from Matšoba Floral & Gifting');

const gallerySlides = home.querySelectorAll('.carousel-slide');
const gallery = [];
for (const slide of gallerySlides) {
  const im = slide.querySelector('img');
  gallery.push({ media_id: await upload(im.getAttribute('src'), im.getAttribute('alt')), caption: txt(slide.querySelector('.carousel-caption')) });
}
const storyImg = home.querySelector('.intro-art img');
const storyId = await upload(storyImg.getAttribute('src'), storyImg.getAttribute('alt'));

// ─── Settings ───
const org = homeLd.find((n) => n['@type'] === 'Organization');
const website = homeLd.find((n) => n['@type'] === 'WebSite');
const settings = settingsSchema.parse({
  business_name: org.name,
  alt_names: website.alternateName,
  whatsapp_number: org.contactPoint.url.match(/wa\.me\/(\d+)/)[1],
  email: null,
  org_description: org.description,
  knows_about: org.knowsAbout,
  og_media_id: null,
  seo_title: txt(home.querySelector('title')),
  seo_description: meta(home, 'meta[name="description"]'),
  og_title: meta(home, 'meta[property="og:title"]'),
  og_description: meta(home, 'meta[property="og:description"]'),
  twitter_description: meta(home, 'meta[name="twitter:description"]'),
  catalog_seo_title: txt(catalog.querySelector('title')),
  catalog_seo_description: meta(catalog, 'meta[name="description"]'),
  catalog_og_description: meta(catalog, 'meta[property="og:description"]'),
});
must(await db.from('site_settings').insert({ id: 1, ...settings }), 'insert settings');

// ─── Blocks ───
const head = (doc, section) => {
  const h = doc.querySelector(`${section} .section-head`);
  return { eyebrow: txt(h.querySelector('.eyebrow')), title: txt(h.querySelector('h2')), intro: txt(h.querySelector('p')) };
};
const heroActions = home.querySelectorAll('.hero-actions a');
const quoteHead = head(home, '.quote');
const catHero = catalog.querySelector('.catalog-page-hero');
const note = catalog.querySelector('.catalog-note');
const noteLink = note.querySelector('a');
const [noteBefore, noteAfter] = note.textContent.split(noteLink.textContent).map((p) => p.replace(/\s+/g, ' ').trim());
const footerSpans = home.querySelectorAll('.footer-bottom > span');
const llmsSummary = llms.match(/^> (.*?) Orders and quotes/m)[1];
const llmsSection = (name) => llms.split(`## ${name}`)[1].split('\n## ')[0].trim();

const blocks = {
  'home.hero': {
    eyebrow: txt(home.querySelector('.hero .eyebrow')),
    title: txt(home.querySelector('.hero h1')),
    lead: txt(home.querySelector('.hero .lead')),
    cta_primary: txt(heroActions[0]),
    cta_secondary: txt(heroActions[1]),
    image_media_id: heroId,
  },
  'home.story': {
    eyebrow: txt(home.querySelector('.intro-copy .eyebrow')),
    title: txt(home.querySelector('.intro-copy h2')),
    paragraphs: home.querySelectorAll('.intro-copy > p').map(txt),
    image_media_id: storyId,
  },
  'home.gallery': head(home, '.gallery'),
  'home.features': (({ eyebrow, title }) => ({ eyebrow, title }))(head(home, '.why')),
  'home.catalog_teaser': { ...head(home, '.catalog-teaser'), cta_label: txt(home.querySelector('.teaser-cta a')) },
  'home.faq': (({ eyebrow, title }) => ({ eyebrow, title }))(head(home, '.faq')),
  'home.quote': {
    ...quoteHead,
    submit_label: txt(home.querySelector('#quote-form button[type="submit"]')),
    note: txt(home.querySelector('.form-note')),
  },
  'catalog.hero': {
    eyebrow: txt(catHero.querySelector('.eyebrow')),
    title: txt(catHero.querySelector('h1')),
    intro: txt(catHero.querySelector('p')),
    note_before: noteBefore,
    note_link: txt(noteLink),
    note_after: noteAfter,
  },
  footer: {
    about: txt(home.querySelector('.footer-brand p')),
    tagline: txt(footerSpans[1]),
    copyright_name: txt(footerSpans[0]).replace(/^©\s*\d{4}\s*/, '').replace(/\. All rights reserved\.$/, ''),
  },
  llms: {
    summary: llmsSummary,
    occasions: llmsSection('Occasions'),
    delivery: llmsSection('How to order').split('\n\n').slice(1).join('\n\n').trim(),
  },
};
for (const [key, data] of Object.entries(blocks)) {
  must(await db.from('content_blocks').insert({ key, data: blockSchemas[key].parse(data) }), `block ${key}`);
}

// ─── Lists ───
const withPos = (rows) => rows.map((r, i) => ({ ...r, position: i + 1 }));

must(await db.from('gallery_items').insert(withPos(gallery)), 'gallery');

must(await db.from('features').insert(withPos(home.querySelectorAll('.why-card').map((c) => ({
  title: txt(c.querySelector('h3')),
  body: txt(c.querySelector('p')),
  icon: c.querySelector('.icon i').getAttribute('class'),
})))), 'features');

must(await db.from('faqs').insert(withPos(home.querySelectorAll('.faq-item').map((d) => ({
  question: txt(d.querySelector('summary')),
  answer: txt(d.querySelector('p')),
})))), 'faqs');

const florists = homeLd.filter((n) => n['@type'] === 'Florist');
must(await db.from('branches').insert(withPos(home.querySelectorAll('.location-card').map((card, i) => {
  const ld = florists[i];
  const parts = txt(card.querySelectorAll('span')[0]).split(', ');
  const areas = [].concat(ld.areaServed).map((a) => a.name);
  return {
    name: txt(card.querySelector('h4')),
    slug: ld['@id'].split('#')[1],
    street: parts.length === 3 ? parts[0] : '',
    town: ld.address.addressLocality,
    postal_code: ld.address.postalCode ?? '',
    region: ld.address.addressRegion,
    address_note: ld.address.postalCode ? '' : parts.at(-1),
    lat: ld.geo.latitude,
    lng: ld.geo.longitude,
    map_url: card.getAttribute('href'),
    extra_areas: areas.filter((a) => a !== ld.address.addressLocality),
  };
}))), 'branches');

const products = catalogLd.find((n) => n['@type'] === 'ItemList').itemListElement.map((li) => li.item);
const teasers = home.querySelectorAll('.teaser-card');
const productRows = [];
for (const card of catalog.querySelectorAll('.catalog-card')) {
  const name = txt(card.querySelector('h3'));
  const ld = products.find((p) => p.name === name);
  const im = card.querySelector('img');
  const teaser = teasers.find((t) => txt(t.querySelector('h3')) === name);
  productRows.push({
    slug: ld['@id'].split('#')[1],
    name,
    description: txt(card.querySelector('p')),
    teaser_text: teaser ? txt(teaser.querySelector('p')) : '',
    price_cents: Math.round(Number(card.querySelector('[data-wa-price]').getAttribute('data-wa-price')) * 100),
    media_id: await upload(im.getAttribute('src'), im.getAttribute('alt')),
    is_active: true,
    is_featured: Boolean(teaser),
  });
}
must(await db.from('products').insert(withPos(productRows)), 'products');

must(await db.from('quote_options').insert(withPos(home.querySelectorAll('#q-bouquet option').map((o) => ({
  label: txt(o),
  value: o.getAttribute('value'),
})))), 'quote options');

// ─── First publications ───
const snapshot = must(await db.rpc('build_snapshot'), 'build_snapshot');
const problems = checkSnapshot(snapshot);
if (problems.length) {
  console.error('Imported content fails publish rules:\n' + problems.map((p) => `  • ${p.where}: ${p.message}`).join('\n'));
  process.exit(1);
}
for (const channel of ['production', 'preview']) {
  must(await db.from('publications').insert({ channel, snapshot, note: 'Initial import from the hand-written site', status: 'triggered', created_by: null }), `publish ${channel}`);
}
console.log(`\n✔ Seeded: ${gallery.length} gallery images, ${productRows.length} products, ${Object.keys(blocks).length} text blocks.`);
console.log('  First production and preview publications created. Next: npm run build:site && npm run check:legacy');
