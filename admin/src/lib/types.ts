export type Media = {
  id: string;
  storage_path: string;
  width: number;
  height: number;
  bytes: number;
  alt: string;
  original_name: string | null;
  created_at: string;
  deleted_at: string | null;
};
export type MediaWithUrl = Media & { url: string };

export type Settings = {
  id: 1;
  business_name: string;
  alt_names: string[];
  whatsapp_number: string;
  email: string | null;
  org_description: string;
  knows_about: string[];
  og_media_id: string | null;
  seo_title: string;
  seo_description: string;
  og_title: string;
  og_description: string;
  twitter_description: string;
  catalog_seo_title: string;
  catalog_seo_description: string;
  catalog_og_description: string;
};

type Row = { id: string; position: number; updated_at?: string };
export type GalleryItem = Row & { media_id: string; caption: string };
export type Feature = Row & { title: string; body: string; icon: string };
export type Faq = Row & { question: string; answer: string };
export type QuoteOption = Row & { label: string; value: string };
export type Branch = Row & {
  name: string; slug: string; street: string; town: string; postal_code: string; region: string;
  address_note: string; lat: number | null; lng: number | null; map_url: string; extra_areas: string[];
};
export type Product = Row & {
  slug: string; name: string; description: string; teaser_text: string; price_cents: number | null;
  media_id: string | null; wa_message: string; is_active: boolean; is_featured: boolean;
};

export type ListTable = 'gallery_items' | 'features' | 'faqs' | 'branches' | 'products' | 'quote_options';

export type Publication = {
  id: number;
  channel: 'preview' | 'production';
  note: string | null;
  restored_from: number | null;
  status: 'queued' | 'triggered' | 'failed';
  created_at: string;
};

export type Problem = { where: string; message: string };
