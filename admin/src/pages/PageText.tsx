import { useState } from 'react';
import { blockSchemas } from '@shared/schema.mjs';
import { RecordForm, type FieldDef } from '../components/RecordForm';
import { useToast } from '../components/Toast';
import { Card, ErrorBox, Loading, PageHeader, cx } from '../components/ui';
import { useBlocks, useSaveBlock } from '../lib/data';

type BlockKey = keyof typeof blockSchemas;

const eyebrow: FieldDef = { type: 'text', name: 'eyebrow', label: 'Small label above the heading' };
const heading: FieldDef = { type: 'text', name: 'title', label: 'Heading' };

const BLOCKS: { group: string; key: BlockKey; title: string; fields: FieldDef[] }[] = [
  {
    group: 'Home page', key: 'home.hero', title: 'Top banner',
    fields: [
      eyebrow,
      { type: 'textarea', name: 'title', label: 'Main heading', rows: 2 },
      { type: 'textarea', name: 'lead', label: 'Text under the heading', rows: 3 },
      { type: 'text', name: 'cta_primary', label: 'First button', hint: 'Scrolls to the quote form.' },
      { type: 'text', name: 'cta_secondary', label: 'Second button', hint: 'Opens the catalog.' },
      { type: 'image', name: 'image_media_id', label: 'Background photo', large: true, hint: 'A wide, landscape photo works best.' },
    ],
  },
  {
    group: 'Home page', key: 'home.story', title: 'Our story',
    fields: [eyebrow, heading, { type: 'paragraphs', name: 'paragraphs', label: 'Paragraphs' }, { type: 'image', name: 'image_media_id', label: 'Photo' }],
  },
  {
    group: 'Home page', key: 'home.gallery', title: 'Gallery heading',
    fields: [eyebrow, heading, { type: 'textarea', name: 'intro', label: 'Intro text' }],
  },
  { group: 'Home page', key: 'home.features', title: '“Why choose us” heading', fields: [eyebrow, heading] },
  {
    group: 'Home page', key: 'home.catalog_teaser', title: 'Popular bouquets heading',
    fields: [eyebrow, heading, { type: 'textarea', name: 'intro', label: 'Intro text' }, { type: 'text', name: 'cta_label', label: 'Button' }],
  },
  { group: 'Home page', key: 'home.faq', title: 'FAQ heading', fields: [eyebrow, heading] },
  {
    group: 'Home page', key: 'home.quote', title: 'Quote form',
    fields: [
      eyebrow, heading,
      { type: 'textarea', name: 'intro', label: 'Intro text' },
      { type: 'text', name: 'submit_label', label: 'Send button' },
      { type: 'textarea', name: 'note', label: 'Small print under the button', rows: 2 },
    ],
  },
  {
    group: 'Catalog page', key: 'catalog.hero', title: 'Catalog page',
    fields: [
      eyebrow,
      { type: 'text', name: 'title', label: 'Main heading' },
      { type: 'textarea', name: 'intro', label: 'Intro text' },
      { type: 'section', label: 'Note under the bouquets', hint: 'Shown as: [text before] [link to quote form] [text after].' },
      { type: 'textarea', name: 'note_before', label: 'Text before the link', rows: 2 },
      { type: 'text', name: 'note_link', label: 'Link text' },
      { type: 'text', name: 'note_after', label: 'Text after the link' },
    ],
  },
  {
    group: 'Every page', key: 'footer', title: 'Footer',
    fields: [
      { type: 'textarea', name: 'about', label: 'About text under the logo' },
      { type: 'text', name: 'tagline', label: 'Tagline (bottom right)' },
      { type: 'text', name: 'copyright_name', label: 'Copyright name', hint: 'Shown as “© 2026 [name]. All rights reserved.”' },
    ],
  },
  {
    group: 'Search & AI assistants', key: 'llms', title: 'Business summary (llms.txt)',
    fields: [
      { type: 'textarea', name: 'summary', label: 'One-paragraph summary', rows: 4, hint: 'Read by AI assistants like ChatGPT and Claude. Branches, prices and the WhatsApp number are added automatically.' },
      { type: 'textarea', name: 'occasions', label: 'Occasions you cater for', rows: 2 },
      { type: 'textarea', name: 'delivery', label: 'Delivery information', rows: 2 },
    ],
  },
];

const EMPTY: Record<BlockKey, Record<string, unknown>> = {
  'home.hero': { eyebrow: '', title: '', lead: '', cta_primary: 'Request a Quote', cta_secondary: 'View Catalog & Prices', image_media_id: null },
  'home.story': { eyebrow: '', title: '', paragraphs: [''], image_media_id: null },
  'home.gallery': { eyebrow: '', title: '', intro: '' },
  'home.features': { eyebrow: '', title: '' },
  'home.catalog_teaser': { eyebrow: '', title: '', intro: '', cta_label: '' },
  'home.faq': { eyebrow: '', title: '' },
  'home.quote': { eyebrow: '', title: '', intro: '', submit_label: 'Send via WhatsApp', note: '' },
  'catalog.hero': { eyebrow: '', title: '', intro: '', note_before: '', note_link: '', note_after: '' },
  footer: { about: '', tagline: '', copyright_name: '' },
  llms: { summary: '', occasions: '', delivery: '' },
};

export default function PageText() {
  const blocks = useBlocks();
  const save = useSaveBlock();
  const toast = useToast();
  const [open, setOpen] = useState<BlockKey | null>('home.hero');

  if (blocks.isLoading) return <Loading />;
  if (blocks.error) return <ErrorBox error={blocks.error} />;

  const groups = [...new Set(BLOCKS.map((b) => b.group))];
  return (
    <>
      <PageHeader title="Page text" description="Headings, paragraphs and buttons on the website. Each section is saved separately." />
      {groups.map((g) => (
        <section key={g} className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{g}</h2>
          <div className="flex flex-col gap-2">
            {BLOCKS.filter((b) => b.group === g).map((b) => {
              const isOpen = open === b.key;
              const data = blocks.data?.[b.key];
              return (
                <Card key={b.key} className={cx('p-0 sm:p-0', isOpen && 'ring-sage/40')}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : b.key)} aria-expanded={isOpen}
                    className="flex min-h-14 w-full items-center justify-between px-4 text-left sm:px-6">
                    <span className="font-medium">{b.title}</span>
                    <i className={isOpen ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'} aria-hidden="true" />
                  </button>
                  {isOpen && (
                    <div className="border-t border-ink/10 p-4 sm:p-6">
                      <RecordForm
                        formId={`block:${b.key}`}
                        schema={blockSchemas[b.key]}
                        fields={b.fields}
                        defaultValues={{ ...EMPTY[b.key], ...data }}
                        isNew={!data}
                        onSubmit={async (values) => {
                          try {
                            await save.mutateAsync({ key: b.key, data: values });
                            toast(`Saved “${b.title}”`);
                          } catch (e) {
                            toast(`Couldn't save: ${(e as Error).message}`, 'error');
                            throw e;
                          }
                        }}
                      />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
