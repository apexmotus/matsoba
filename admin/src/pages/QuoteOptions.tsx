import { quoteOptionSchema } from '@shared/schema.mjs';
import { ListEditor } from '../components/ListEditor';
import { PageHeader } from '../components/ui';
import type { QuoteOption } from '../lib/types';

export default function QuoteOptions() {
  return (
    <>
      <PageHeader
        title="Quote form"
        description="Choices in the “Bouquet style” list on the quote form. The branch list comes from Business & branches."
      />
      <ListEditor<QuoteOption>
        table="quote_options"
        noun="option"
        schema={quoteOptionSchema}
        fields={[
          { type: 'text', name: 'label', label: 'Shown as' },
          { type: 'slug', name: 'value', label: 'Internal name', from: 'label', hint: 'Generated from the label. Not shown to customers.' },
        ]}
        newItem={() => ({ label: '', value: '' })}
        title={(r) => r.label}
      />
    </>
  );
}
