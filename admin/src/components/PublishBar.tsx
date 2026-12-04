import { useState } from 'react';
import { usePublishState } from '../lib/data';
import { timeAgo } from '../lib/format';
import { PREVIEW_URL, PublishError, usePublish } from '../lib/publish';
import type { Problem } from '../lib/types';
import { useToast } from './Toast';
import { Button, Field, Modal, Textarea, cx } from './ui';

export function PublishBar() {
  const state = usePublishState();
  const publish = usePublish();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [note, setNote] = useState('');
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [busy, setBusy] = useState<'preview' | 'production' | null>(null);

  async function run(channel: 'preview' | 'production') {
    // Open the tab synchronously so the popup isn't blocked, then point it at the preview once triggered.
    const tab = channel === 'preview' && PREVIEW_URL ? window.open('about:blank', '_blank') : null;
    setBusy(channel);
    try {
      await publish.mutateAsync({ channel, note: channel === 'production' ? note : undefined });
      if (channel === 'production') {
        setConfirmOpen(false);
        setNote('');
        toast('Publishing… your changes will be live in about a minute.');
      } else {
        toast('Building preview… it will be ready in about a minute.', 'info');
        if (tab) tab.location.href = PREVIEW_URL;
      }
    } catch (e) {
      tab?.close();
      if (e instanceof PublishError && e.problems.length) {
        setConfirmOpen(false);
        setProblems(e.problems);
      } else {
        toast(e instanceof Error ? e.message : String(e), 'error');
      }
    } finally {
      setBusy(null);
    }
  }

  const unpublished = state.data?.unpublished;

  return (
    <div className={cx('sticky top-0 z-30 border-b px-4 py-2 backdrop-blur sm:px-8',
      unpublished ? 'border-rose-light bg-rose-light/40' : 'border-ink/10 bg-cream/90')}>
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
        <p className="mr-auto text-sm">
          {unpublished ? (
            <><i className="fa-solid fa-circle text-[8px] text-rose-dark" aria-hidden="true" /> <strong>You have unpublished changes.</strong></>
          ) : (
            <span className="text-ink-soft">Everything is published.</span>
          )}
          <span className="ml-1 text-xs text-ink-soft">Last published {timeAgo(state.data?.lastProduction)}.</span>
        </p>
        <Button variant="secondary" busy={busy === 'preview'} disabled={busy !== null} onClick={() => run('preview')}>
          <i className="fa-regular fa-eye" aria-hidden="true" /> Preview
        </Button>
        <Button variant="publish" disabled={busy !== null} onClick={() => setConfirmOpen(true)}>
          <i className="fa-solid fa-rocket" aria-hidden="true" /> Publish
        </Button>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Publish to the live site?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button variant="publish" busy={busy === 'production'} onClick={() => run('production')}>Publish now</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 text-sm">
          <p className="text-ink-soft">Everything you've saved will go live on matsobafloral.co.za in about a minute. You can restore the previous version from History at any time.</p>
          <Field label="What changed? (optional)" hint="Helps you find this version in History later.">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. New Valentine's prices" />
          </Field>
        </div>
      </Modal>

      <Modal open={Boolean(problems)} onClose={() => setProblems(null)} title="Fix these first" footer={<Button onClick={() => setProblems(null)}>OK</Button>}>
        <p className="mb-3 text-sm text-ink-soft">Nothing was published. Please fix the following and try again:</p>
        <ul className="flex flex-col gap-2 text-sm">
          {problems?.map((p, i) => (
            <li key={i} className="rounded-lg bg-white p-3">
              <strong>{p.where}</strong>
              <br />
              {p.message}
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
