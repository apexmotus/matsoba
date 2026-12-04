import { priceShort, productSchema } from '@shared/schema.mjs';
import { ListEditor } from '../components/ListEditor';
import { Badge, PageHeader } from '../components/ui';
import type { Product } from '../lib/types';

export default function Catalog() {
  return (
    <>
      <PageHeader
        title="Catalog & prices"
        description="Bouquets on the catalog page. Turn on “Show on home page” to feature a bouquet under Popular Bouquets."
      />
      <ListEditor<Product>
        table="products"
        noun="bouquet"
        schema={productSchema}
        fields={[
          { type: 'text', name: 'name', label: 'Name' },
          { type: 'price', name: 'price_cents', label: 'Price', hint: 'In rand. Cents are optional, e.g. 850 or 849.99.' },
          { type: 'image', name: 'media_id', label: 'Photo', optional: true },
          { type: 'textarea', name: 'description', label: 'Description (catalog page)', rows: 3 },
          { type: 'textarea', name: 'teaser_text', label: 'Short description (home page)', rows: 2, hint: 'Leave empty to use the catalog description.' },
          { type: 'bool', name: 'is_active', label: 'Show on the website' },
          { type: 'bool', name: 'is_featured', label: 'Show on home page (Popular Bouquets)' },
          { type: 'section', label: 'Advanced' },
          { type: 'slug', name: 'slug', label: 'Link name', from: 'name' },
          {
            type: 'textarea', name: 'wa_message', label: 'Custom WhatsApp order message', rows: 2,
            hint: 'Optional. When empty: “Hi Matšoba Floral & Gifting! I\'d like to order: [name] (R[price]). Please confirm availability and delivery.”',
          },
        ]}
        newItem={() => ({ name: '', slug: '', description: '', teaser_text: '', price_cents: null, media_id: null, wa_message: '', is_active: true, is_featured: false })}
        title={(r) => r.name}
        subtitle={(r) => (
          <span className="inline-flex flex-wrap items-center gap-2">
            {r.price_cents != null ? priceShort(r.price_cents) : 'No price'}
            {!r.is_active && <Badge>Hidden</Badge>}
            {r.is_featured && <Badge tone="ok">Home page</Badge>}
          </span>
        )}
        thumb={(r) => r.media_id}
      />
    </>
  );
}
