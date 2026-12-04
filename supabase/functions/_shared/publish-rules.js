// Publish-time content rules (spec §8 step 3). Dependency-free so the same file runs in
// the Supabase edge function (Deno), the build script (Node) and the admin app (browser).

export const WHATSAPP_RE = /^27\d{9}$/;

export const REQUIRED_BLOCKS = [
  'home.hero',
  'home.story',
  'home.gallery',
  'home.features',
  'home.catalog_teaser',
  'home.faq',
  'home.quote',
  'catalog.hero',
  'footer',
  'llms',
];

/** Returns a list of `{ where, message }` problems; empty means the snapshot can be published. */
export function checkSnapshot(s) {
  const problems = [];
  const add = (where, message) => problems.push({ where, message });
  const media = s.media || {};

  const useImage = (where, id, { required = false } = {}) => {
    if (!id) {
      if (required) add(where, 'Choose an image.');
      return;
    }
    const m = media[id];
    if (!m) add(where, 'The image is missing from the library.');
    else if (m.deleted) add(where, 'The image was deleted from the library. Choose another one.');
    else if (!String(m.alt || '').trim()) add(where, 'The image needs a description (alt text).');
  };

  if (!s.settings) {
    add('Business details', 'Business details have not been filled in.');
  } else {
    if (!WHATSAPP_RE.test(s.settings.whatsapp_number || '')) {
      add('Business details', 'The WhatsApp number must look like 27713291054 (27 followed by 9 digits).');
    }
    if (!String(s.settings.business_name || '').trim()) add('Business details', 'Business name is empty.');
    useImage('Business details → social share image', s.settings.og_media_id);
  }

  for (const key of REQUIRED_BLOCKS) {
    if (!s.blocks || !s.blocks[key]) add(`Page text (${key})`, 'This section has never been saved.');
  }
  useImage('Home → hero', s.blocks?.['home.hero']?.image_media_id, { required: true });
  useImage('Home → our story', s.blocks?.['home.story']?.image_media_id, { required: true });

  (s.gallery || []).forEach((g, i) => useImage(`Gallery → photo ${i + 1}`, g.media_id, { required: true }));

  (s.products || []).forEach((p) => {
    const where = `Catalog → ${p.name || 'unnamed product'}`;
    if (p.price_cents == null) add(where, 'Set a price.');
    useImage(where, p.media_id, { required: true });
  });

  if (!(s.branches || []).length) add('Branches', 'Add at least one branch.');
  (s.branches || []).forEach((b) => {
    if (!b.map_url) add(`Branches → ${b.name}`, 'Add a Google Maps link.');
  });

  if (!(s.quoteOptions || []).length) add('Quote form options', 'Add at least one bouquet option.');

  return problems;
}
