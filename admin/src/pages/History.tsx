import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';
import { Badge, Button, Card, ErrorBox, Loading, PageHeader } from '../components/ui';
import { usePublications } from '../lib/data';
import { dateTime } from '../lib/format';
import { PublishError, usePublish } from '../lib/publish';
import { supabase } from '../lib/supabase';
import type { Publication } from '../lib/types';

export default function History() {
  const [channel, setChannel] = useState<Publication['channel']>('production');
  const list = usePublications(channel);
  const publish = usePublish();
  const confirm = useConfirm();
  const toast = useToast();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<number | null>(null);

  async function restore(p: Publication) {
    const ok = await confirm({
      title: `Restore the version from ${dateTime(p.created_at)}?`,
      body: 'The live site goes back to exactly how it looked then, in about a minute. Your drafts are not changed.',
      confirmLabel: 'Restore live site',
    });
    if (!ok) return;
    setBusyId(p.id);
    try {
      await publish.mutateAsync({ channel: 'production', restore_from: p.id, note: `Restored version #${p.id}` });
      toast('Restoring… the live site will update in about a minute.');
    } catch (e) {
      const msg = e instanceof PublishError && e.problems.length ? e.problems.map((x) => `${x.where}: ${x.message}`).join('; ') : (e as Error).message;
      toast(`Couldn't restore: ${msg}`, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function loadIntoDraft(p: Publication) {
    const ok = await confirm({
      title: 'Replace your drafts with this version?',
      body: 'Everything in the dashboard (text, gallery, catalog, branches) is replaced with this version so you can edit it. Unpublished edits are lost. The live site is not changed until you publish.',
      confirmLabel: 'Load into drafts',
      danger: true,
    });
    if (!ok) return;
    setBusyId(p.id);
    const { error } = await supabase.rpc('load_snapshot_into_draft', { publication_id: p.id });
    setBusyId(null);
    if (error) return toast(`Couldn't load: ${error.message}`, 'error');
    await qc.invalidateQueries();
    toast('Drafts replaced. Review them, then publish.');
  }

  return (
    <>
      <PageHeader title="History" description="Every published version. Restore puts an old version back on the live site; nothing is ever deleted." />
      <div className="mb-4 flex gap-2" role="group" aria-label="Channel">
        <Button variant={channel === 'production' ? 'primary' : 'secondary'} aria-pressed={channel === 'production'} onClick={() => setChannel('production')}>Live site</Button>
        <Button variant={channel === 'preview' ? 'primary' : 'secondary'} aria-pressed={channel === 'preview'} onClick={() => setChannel('preview')}>Previews</Button>
      </div>
      {list.isLoading ? <Loading /> : list.error ? <ErrorBox error={list.error} /> : (
        <ul className="flex flex-col gap-2">
          {list.data?.map((p, i) => (
            <li key={p.id}>
              <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {dateTime(p.created_at)}
                    {i === 0 && p.status !== 'failed' && <Badge tone="ok">{channel === 'production' ? 'Live now' : 'Latest'}</Badge>}
                    {p.status === 'failed' && <Badge tone="error">Build not started</Badge>}
                    {p.restored_from && <Badge>Restored #{p.restored_from}</Badge>}
                  </p>
                  <p className="truncate text-sm text-ink-soft">#{p.id} · {p.note || 'No note'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {channel === 'production' && i > 0 && (
                    <Button variant="secondary" busy={busyId === p.id && publish.isPending} disabled={busyId !== null} onClick={() => restore(p)}>
                      <i className="fa-solid fa-rotate-left" /> Restore
                    </Button>
                  )}
                  <Button variant="ghost" disabled={busyId !== null} onClick={() => loadIntoDraft(p)}>Load into drafts</Button>
                </div>
              </Card>
            </li>
          ))}
          {!list.data?.length && <p className="py-10 text-center text-sm text-ink-soft">Nothing published yet.</p>}
        </ul>
      )}
    </>
  );
}
