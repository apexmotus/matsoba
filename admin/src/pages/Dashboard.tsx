import { Link } from 'react-router-dom';
import { NAV } from '../components/Layout';
import { Card, PageHeader } from '../components/ui';
import { usePublishState } from '../lib/data';
import { timeAgo } from '../lib/format';
import { PREVIEW_URL } from '../lib/publish';

const HELP: Record<string, string> = {
  '/media': 'Upload photos and describe them',
  '/gallery': 'Choose and order the portfolio photos',
  '/home': 'Headings and text on the home and catalog pages',
  '/features': 'The four “Flowers, Made With Care” cards',
  '/faq': 'Questions and answers',
  '/catalog': 'Bouquets, prices and photos',
  '/quote-options': 'Bouquet choices in the quote form',
  '/business': 'WhatsApp number, branches, map pins, search text',
  '/history': 'Published versions and restore',
};

export default function Dashboard() {
  const state = usePublishState();
  return (
    <>
      <PageHeader
        title="Dumelang! 🌸"
        description="Edit anything below and press Save. Your changes only appear on the website after you press Publish. Use Preview to check them first."
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-soft">Live site</p>
          <p className="mt-1 text-lg font-semibold">Published {timeAgo(state.data?.lastProduction)}</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-soft">Preview</p>
          <p className="mt-1 text-lg font-semibold">Built {timeAgo(state.data?.lastPreview)}</p>
          {PREVIEW_URL && <a className="text-sm text-rose-dark underline" href={PREVIEW_URL} target="_blank" rel="noopener">Open preview</a>}
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-soft">Drafts</p>
          <p className="mt-1 text-lg font-semibold">{state.data?.unpublished ? 'Unpublished changes' : 'All published'}</p>
          <p className="text-xs text-ink-soft">Last edit {timeAgo(state.data?.changedAt)}</p>
        </Card>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {NAV.filter((n) => n.to !== '/').map((n) => (
          <li key={n.to}>
            <Link to={n.to} className="flex min-h-20 items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink/5 hover:ring-sage/40">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sage/15 text-sage-dark"><i className={n.icon} aria-hidden="true" /></span>
              <span>
                <span className="block font-medium">{n.label}</span>
                <span className="block text-xs text-ink-soft">{HELP[n.to]}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
