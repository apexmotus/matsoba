// Content schemas shared by the admin app (form validation) and the build script
// (snapshot validation). Plain JS so Node can import it without a TypeScript step.
import { z } from 'zod';

const text = (max = 300) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max = 300) => z.string().trim().max(max).default('');
const mediaId = z.string().uuid('Choose an image');
const optionalMediaId = z.string().uuid().nullable().or(z.literal('')).transform((v) => v || null);
const slug = z.string().trim().min(1, 'Required').regex(/^[a-z0-9-]+$/, 'Lowercase letters, numbers and dashes only');

// ─── content_blocks (spec §5.3) ───
export const blockSchemas = {
  'home.hero': z.object({
    eyebrow: text(120),
    title: text(160),
    lead: text(400),
    cta_primary: text(40),
    cta_secondary: text(40),
    image_media_id: mediaId,
  }),
  'home.story': z.object({
    eyebrow: text(60),
    title: text(120),
    paragraphs: z.array(text(1200)).min(1, 'Add at least one paragraph').max(6),
    image_media_id: mediaId,
  }),
  'home.gallery': z.object({ eyebrow: text(60), title: text(120), intro: optionalText(400) }),
  'home.features': z.object({ eyebrow: text(60), title: text(120) }),
  'home.catalog_teaser': z.object({ eyebrow: text(60), title: text(120), intro: optionalText(400), cta_label: text(60) }),
  'home.faq': z.object({ eyebrow: text(60), title: text(120) }),
  'home.quote': z.object({
    eyebrow: text(60),
    title: text(120),
    intro: optionalText(400),
    submit_label: text(40),
    note: optionalText(300),
  }),
  'catalog.hero': z.object({
    eyebrow: text(60),
    title: text(120),
    intro: optionalText(600),
    note_before: optionalText(300),
    note_link: optionalText(60),
    note_after: optionalText(300),
  }),
  footer: z.object({ about: text(400), tagline: optionalText(160), copyright_name: text(120) }),
  llms: z.object({
    summary: text(800),
    occasions: text(600),
    delivery: optionalText(600),
  }),
};

// ─── rows ───
export const settingsSchema = z.object({
  business_name: text(120),
  alt_names: z.array(text(120)).default([]),
  whatsapp_number: z.string().trim().regex(/^27\d{9}$/, 'Use 27 followed by 9 digits, e.g. 27713291054'),
  email: z.string().trim().email().nullable().or(z.literal('')).transform((v) => v || null),
  opening_hours: z.any().nullable().optional(),
  org_description: text(600),
  knows_about: z.array(text(80)).default([]),
  og_media_id: optionalMediaId,
  seo_title: text(120),
  seo_description: text(300),
  og_title: text(100),
  og_description: text(220),
  twitter_description: text(220),
  catalog_seo_title: text(120),
  catalog_seo_description: text(300),
  catalog_og_description: text(220),
});

export const galleryItemSchema = z.object({ id: z.string().uuid(), media_id: mediaId, caption: optionalText(80) });
export const featureSchema = z.object({ id: z.string().uuid().optional(), title: text(80), body: text(240), icon: text(60) });
export const faqSchema = z.object({ id: z.string().uuid().optional(), question: text(200), answer: text(1200) });

const coord = (min, max) =>
  z.union([z.number(), z.string()]).nullable()
    .transform((v) => (v === '' || v == null ? null : Number(v)))
    .refine((v) => v == null || (Number.isFinite(v) && v >= min && v <= max), 'Invalid coordinate');

export const branchSchema = z.object({
  id: z.string().uuid().optional(),
  name: text(60),
  slug,
  street: optionalText(120),
  town: text(80),
  postal_code: optionalText(10),
  region: text(60),
  address_note: optionalText(120),
  lat: coord(-90, 90),
  lng: coord(-180, 180),
  map_url: z.string().trim().url('Paste a Google Maps link'),
  extra_areas: z.array(text(80)).default([]),
});

const productFields = z.object({
  id: z.string().uuid().optional(),
  slug,
  name: text(80),
  description: text(400),
  teaser_text: optionalText(200),
  price_cents: z.number().int().min(0).nullable(),
  media_id: optionalMediaId,
  wa_message: optionalText(400),
  is_active: z.boolean(),
  is_featured: z.boolean(),
});

/** A hidden bouquet can be saved unfinished; one shown on the website needs a price and a photo. */
export const productSchema = productFields.superRefine((p, ctx) => {
  if (!p.is_active) return;
  if (p.price_cents == null) ctx.addIssue({ code: 'custom', path: ['price_cents'], message: 'Set a price, or turn off “Show on the website”' });
  if (!p.media_id) ctx.addIssue({ code: 'custom', path: ['media_id'], message: 'Choose a photo, or turn off “Show on the website”' });
});

export const quoteOptionSchema = z.object({ id: z.string().uuid().optional(), label: text(60), value: slug });

// ─── snapshot (spec §6) ───
const mediaRef = z.object({
  path: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alt: z.string(),
  deleted: z.boolean().optional(),
});

export const snapshotSchema = z.object({
  version: z.literal(1),
  settings: settingsSchema,
  blocks: z.object(blockSchemas),
  gallery: z.array(galleryItemSchema),
  features: z.array(featureSchema),
  faqs: z.array(faqSchema),
  branches: z.array(branchSchema).min(1),
  products: z.array(productFields.extend({ price_cents: z.number().int().min(0), media_id: mediaId })),
  quoteOptions: z.array(quoteOptionSchema).min(1),
  media: z.record(z.string().uuid(), mediaRef),
});

// ─── formatting helpers shared by build + admin ───
export function slugify(s) {
  return String(s)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** 85000 → "850"; 85050 → "850.50" (plain number used in JSON-LD and WhatsApp messages). */
export function priceNumber(cents) {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** Short price: "R 850" (or "R 850,50" when cents are needed). */
export function priceShort(cents) {
  return 'R ' + priceNumber(cents).replace('.', ',');
}

/** Catalog price: always two decimals, "R 850,00". */
export function priceLong(cents) {
  return 'R ' + (cents / 100).toFixed(2).replace('.', ',');
}

/** "27713291054" → "071 329 1054" */
export function localPhone(intl) {
  const d = '0' + String(intl).replace(/^27/, '');
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

/** "27713291054" → "+27 71 329 1054" */
export function intlPhone(intl) {
  const d = String(intl).replace(/^27/, '');
  return `+27 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
}

/** Address line shown on branch cards, e.g. "R37, Burgersfort, 1150". */
export function branchAddress(b) {
  return [b.street, b.town, b.postal_code || b.address_note].filter(Boolean).join(', ');
}
