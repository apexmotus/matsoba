import { branchAddress, branchSchema, settingsSchema } from '@shared/schema.mjs';
import { ListEditor } from '../components/ListEditor';
import { RecordForm, type FieldDef } from '../components/RecordForm';
import { useToast } from '../components/Toast';
import { Card, ErrorBox, Loading, PageHeader } from '../components/ui';
import { useSaveSettings, useSettings } from '../lib/data';
import type { Branch } from '../lib/types';

const SETTINGS_FIELDS: FieldDef[] = [
  { type: 'text', name: 'business_name', label: 'Business name' },
  {
    type: 'tel', name: 'whatsapp_number', label: 'WhatsApp number',
    hint: 'International format without + or spaces, e.g. 27713291054 for 071 329 1054. Used by every WhatsApp button.',
  },
  { type: 'email', name: 'email', label: 'Email (optional)' },
  { type: 'tags', name: 'alt_names', label: 'Other ways people write the name', placeholder: 'Matsoba Floral, Matšoba Floral' },
  { type: 'section', label: 'Google & social sharing', hint: 'What appears in Google results and when the site is shared on WhatsApp or Facebook.' },
  { type: 'text', name: 'seo_title', label: 'Home page title (Google)', hint: 'Up to about 60 characters.' },
  { type: 'textarea', name: 'seo_description', label: 'Home page description (Google)', rows: 2, hint: 'Up to about 155 characters.' },
  { type: 'text', name: 'og_title', label: 'Share title' },
  { type: 'textarea', name: 'og_description', label: 'Share description', rows: 2 },
  { type: 'textarea', name: 'twitter_description', label: 'Share description (X / Twitter)', rows: 2 },
  { type: 'image', name: 'og_media_id', label: 'Share image', optional: true, large: true, hint: 'Optional. 1200 × 630 px works best. Leave empty to use the logo + roses image.' },
  { type: 'text', name: 'catalog_seo_title', label: 'Catalog page title (Google)' },
  { type: 'textarea', name: 'catalog_seo_description', label: 'Catalog page description (Google)', rows: 2 },
  { type: 'textarea', name: 'catalog_og_description', label: 'Catalog share description', rows: 2 },
  { type: 'section', label: 'About the business (for search engines)' },
  { type: 'textarea', name: 'org_description', label: 'Business description', rows: 3 },
  { type: 'tags', name: 'knows_about', label: 'Specialities', placeholder: 'Bridal bouquets, Gift hampers' },
];

const BRANCH_FIELDS: FieldDef[] = [
  { type: 'text', name: 'name', label: 'Branch name' },
  { type: 'slug', name: 'slug', label: 'Link name', from: 'name' },
  { type: 'text', name: 'street', label: 'Street / stand', placeholder: 'e.g. R37' },
  { type: 'text', name: 'town', label: 'Town' },
  { type: 'text', name: 'postal_code', label: 'Postal code' },
  { type: 'text', name: 'address_note', label: 'Area (shown when there is no postal code)', placeholder: 'e.g. Fetakgomo Tubatse' },
  { type: 'text', name: 'region', label: 'Province' },
  { type: 'mapurl', name: 'map_url', label: 'Google Maps link', lat: 'lat', lng: 'lng' },
  { type: 'coord', name: 'lat', label: 'Latitude', hint: 'e.g. -24.66725' },
  { type: 'coord', name: 'lng', label: 'Longitude', hint: 'e.g. 30.320583' },
  { type: 'tags', name: 'extra_areas', label: 'Nearby areas served (optional)', placeholder: 'Ga-Nchabeleng, Fetakgomo Tubatse' },
];

export default function Business() {
  const settings = useSettings();
  const saveSettings = useSaveSettings();
  const toast = useToast();

  return (
    <>
      <PageHeader title="Business & branches" description="Contact details, branch locations and the text search engines show." />

      <h2 className="mb-3 text-lg font-semibold">Branches</h2>
      <p className="mb-3 text-sm text-ink-soft">Shown as location cards on the home page, in the quote form's branch list and in Google's business info.</p>
      <div className="mb-10">
        <ListEditor<Branch>
          table="branches"
          noun="branch"
          schema={branchSchema}
          fields={BRANCH_FIELDS}
          newItem={() => ({ name: '', slug: '', street: '', town: '', postal_code: '', region: 'Limpopo', address_note: '', lat: null, lng: null, map_url: '', extra_areas: [] })}
          toValues={(r) => ({ ...r, lat: r.lat == null ? '' : String(r.lat), lng: r.lng == null ? '' : String(r.lng) })}
          title={(r) => r.name}
          subtitle={(r) => branchAddress(r)}
        />
      </div>

      <h2 className="mb-3 text-lg font-semibold">Business details</h2>
      {settings.isLoading ? <Loading /> : settings.error ? <ErrorBox error={settings.error} /> : (
        <Card>
          <RecordForm
            formId="settings"
            schema={settingsSchema}
            fields={SETTINGS_FIELDS}
            isNew={!settings.data}
            defaultValues={settings.data ?? { alt_names: [], knows_about: [], og_media_id: null, email: '' }}
            onSubmit={async (values) => {
              try {
                await saveSettings.mutateAsync(values);
                toast('Saved business details');
              } catch (e) {
                toast(`Couldn't save: ${(e as Error).message}`, 'error');
                throw e;
              }
            }}
          />
        </Card>
      )}
    </>
  );
}
