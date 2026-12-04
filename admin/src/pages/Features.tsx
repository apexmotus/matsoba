import { featureSchema } from '@shared/schema.mjs';
import { ListEditor } from '../components/ListEditor';
import { PageHeader } from '../components/ui';
import type { Feature } from '../lib/types';

export default function Features() {
  return (
    <>
      <PageHeader title="Why choose us" description="The cards in the “Flowers, Made With Care” section on the home page. Four cards fit best." />
      <ListEditor<Feature>
        table="features"
        noun="card"
        schema={featureSchema}
        fields={[
          { type: 'icon', name: 'icon', label: 'Icon' },
          { type: 'text', name: 'title', label: 'Title' },
          { type: 'textarea', name: 'body', label: 'Text', rows: 2 },
        ]}
        newItem={() => ({ icon: 'fa-solid fa-leaf', title: '', body: '' })}
        title={(r) => r.title}
        subtitle={(r) => r.body}
      />
    </>
  );
}
