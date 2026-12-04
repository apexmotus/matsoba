import { faqSchema } from '@shared/schema.mjs';
import { ListEditor } from '../components/ListEditor';
import { PageHeader } from '../components/ui';
import type { Faq } from '../lib/types';

export default function FaqPage() {
  return (
    <>
      <PageHeader
        title="FAQ"
        description="Questions and answers on the home page. Google can also show these in search results, so keep answers short and factual."
      />
      <ListEditor<Faq>
        table="faqs"
        noun="question"
        schema={faqSchema}
        fields={[
          { type: 'text', name: 'question', label: 'Question' },
          { type: 'textarea', name: 'answer', label: 'Answer', rows: 4 },
        ]}
        newItem={() => ({ question: '', answer: '' })}
        title={(r) => r.question}
        subtitle={(r) => r.answer}
      />
    </>
  );
}
