// Structured data (schema.org JSON-LD) for the generated pages.
import { priceNumber } from '../../shared/schema.mjs';

export function priceRange(products) {
  if (!products.length) return undefined;
  const cents = products.map((p) => p.price_cents);
  const lo = priceNumber(Math.min(...cents));
  const hi = priceNumber(Math.max(...cents));
  return lo === hi ? `R${lo}` : `R${lo}–R${hi}`;
}

export function homeJsonLd(c) {
  const { base, site, branches, products, faqs } = c;
  const org = `${base}/#organization`;
  const tel = '+' + site.whatsapp_number;
  const range = priceRange(products);

  const graph = [
    {
      '@type': 'WebSite',
      '@id': `${base}/#website`,
      url: `${base}/`,
      name: site.business_name,
      alternateName: site.alt_names,
      inLanguage: 'en-ZA',
      publisher: { '@id': org },
    },
    {
      '@type': 'Organization',
      '@id': org,
      name: site.business_name,
      alternateName: site.alt_names,
      url: `${base}/`,
      logo: { '@type': 'ImageObject', url: `${base}/assets/img/brand/logo-square.png`, width: 800, height: 800 },
      image: c.ogImage.url,
      description: site.org_description,
      telephone: tel,
      ...(site.email ? { email: site.email } : {}),
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: tel,
        contactType: 'customer service',
        areaServed: 'ZA',
        url: c.waLink,
      },
      areaServed: [
        ...[...new Set(branches.map((b) => b.region))].map((name) => ({ '@type': 'AdministrativeArea', name })),
        ...branches.map((b) => ({ '@type': 'City', name: b.town })),
      ],
      knowsAbout: site.knows_about,
      subOrganization: branches.map((b) => ({ '@id': `${base}/#${b.slug}` })),
    },
    ...branches.map((b) => ({
      '@type': 'Florist',
      '@id': `${base}/#${b.slug}`,
      name: `${site.business_name} — ${b.name}`,
      parentOrganization: { '@id': org },
      url: `${base}/#about`,
      image: c.ogImage.url,
      logo: `${base}/assets/img/brand/logo-square.png`,
      telephone: tel,
      ...(range ? { priceRange: range } : {}),
      currenciesAccepted: 'ZAR',
      address: {
        '@type': 'PostalAddress',
        ...(b.street ? { streetAddress: b.street } : {}),
        addressLocality: b.town,
        ...(b.postal_code ? { postalCode: b.postal_code } : {}),
        addressRegion: b.region,
        addressCountry: 'ZA',
      },
      ...(b.lat != null && b.lng != null
        ? { geo: { '@type': 'GeoCoordinates', latitude: Number(b.lat), longitude: Number(b.lng) } }
        : {}),
      hasMap: b.map_url,
      areaServed: b.extra_areas.length
        ? [{ '@type': 'City', name: b.town }, ...b.extra_areas.map((name) => ({ '@type': 'Place', name }))]
        : { '@type': 'City', name: b.town },
    })),
    {
      '@type': 'WebPage',
      '@id': `${base}/#webpage`,
      url: `${base}/`,
      name: site.seo_title,
      isPartOf: { '@id': `${base}/#website` },
      about: { '@id': org },
      primaryImageOfPage: { '@type': 'ImageObject', url: c.heroUrl },
      inLanguage: 'en-ZA',
      dateModified: c.lastmod,
    },
  ];

  if (faqs.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${base}/#faq`,
      isPartOf: { '@id': `${base}/#webpage` },
      mainEntity: faqs.map((q) => ({
        '@type': 'Question',
        name: q.question,
        acceptedAnswer: { '@type': 'Answer', text: q.answer },
      })),
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function catalogJsonLd(c) {
  const { base, site, products } = c;
  const url = `${base}/catalog`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url,
        name: site.catalog_seo_title,
        inLanguage: 'en-ZA',
        isPartOf: { '@id': `${base}/#website` },
        about: { '@id': `${base}/#organization` },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        mainEntity: { '@id': `${url}#items` },
        dateModified: c.lastmod,
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: 'Catalog & Prices', item: url },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${url}#items`,
        name: `${site.business_name} Bouquet Catalog`,
        itemListElement: products.map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'Product',
            '@id': `${url}#${p.slug}`,
            name: p.name,
            description: p.description,
            image: c.abs(c.img(p.media_id).src),
            brand: { '@type': 'Brand', name: site.business_name },
            category: 'Flowers > Bouquets',
            offers: {
              '@type': 'Offer',
              price: priceNumber(p.price_cents),
              priceCurrency: 'ZAR',
              url,
              seller: { '@id': `${base}/#organization` },
            },
          },
        })),
      },
      {
        '@type': 'Organization',
        '@id': `${base}/#organization`,
        name: site.business_name,
        url: `${base}/`,
        logo: `${base}/assets/img/brand/logo-square.png`,
      },
    ],
  };
}

/** JSON for embedding inside <script>: escapes "<" so content can't close the tag. */
export function scriptJson(value, indent = 2) {
  return JSON.stringify(value, null, indent).replace(/</g, '\\u003c');
}
