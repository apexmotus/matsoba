import { useState } from 'react';
import { useConfirm } from '../components/Confirm';
import { AltInput, MediaUploader } from '../components/MediaUploader';
import { useToast } from '../components/Toast';
import { Badge, Button, ErrorBox, Loading, Modal, PageHeader } from '../components/ui';
import { usageLabel, useMediaLibrary, useMediaUsage, useUpdateMedia } from '../lib/media';
import type { MediaWithUrl } from '../lib/types';

export default function MediaPage() {
  const lib = useMediaLibrary();
  const usage = useMediaUsage();
  const update = useUpdateMedia();
  const confirm = useConfirm();
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | 'unused' | 'nodesc'>('all');
  const [detail, setDetail] = useState<MediaWithUrl | null>(null);

  if (lib.isLoading) return <Loading />;
  if (lib.error) return <ErrorBox error={lib.error} />;

  const items = (lib.data ?? []).filter((m) =>
    filter === 'unused' ? !usage.data?.get(m.id)?.length : filter === 'nodesc' ? !m.alt.trim() : true);

  async function remove(m: MediaWithUrl) {
    const uses = usage.data?.get(m.id) ?? [];
    if (uses.length) {
      await confirm({
        title: "This photo is still in use",
        body: (
          <>
            <p className="mb-2">Remove it from these places first:</p>
            <ul className="list-disc pl-5">{uses.map((u, i) => <li key={i}>{usageLabel(u)}</li>)}</ul>
          </>
        ),
        confirmLabel: 'OK',
      });
      return;
    }
    const ok = await confirm({
      title: 'Delete this photo?',
      body: 'It disappears from the library. Older published versions that used it can still be restored.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    update.mutate({ id: m.id, deleted_at: new Date().toISOString() }, {
      onSuccess: () => { setDetail(null); toast('Photo deleted'); },
      onError: (e) => toast(`Couldn't delete: ${e.message}`, 'error'),
    });
  }

  return (
    <>
      <PageHeader title="Photo library" description="Every photo used on the site. Upload here, then pick photos in the gallery, catalog or page text." />
      <div className="mb-6"><MediaUploader /></div>

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter">
        {([['all', 'All'], ['unused', 'Not used'], ['nodesc', 'Missing description']] as const).map(([v, l]) => (
          <Button key={v} variant={filter === v ? 'primary' : 'secondary'} className="min-h-9 px-3" onClick={() => setFilter(v)} aria-pressed={filter === v}>{l}</Button>
        ))}
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((m) => {
          const uses = usage.data?.get(m.id) ?? [];
          return (
            <li key={m.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-ink/5">
              <button type="button" className="block aspect-square w-full" onClick={() => setDetail(m)} aria-label={`Details for ${m.alt || 'photo'}`}>
                <img src={m.url} alt={m.alt} loading="lazy" className="size-full object-cover" />
              </button>
              <div className="flex flex-col gap-1 p-2">
                <p className="line-clamp-2 min-h-8 text-xs">{m.alt || <Badge tone="warn">No description</Badge>}</p>
                <p className="text-[11px] text-ink-soft">{uses.length ? `Used in ${uses.length} place${uses.length > 1 ? 's' : ''}` : 'Not used'}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {!items.length && <p className="py-10 text-center text-sm text-ink-soft">No photos here.</p>}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="Photo details"
        footer={detail && (
          <>
            <Button variant="danger" onClick={() => remove(detail)}><i className="fa-regular fa-trash-can" /> Delete</Button>
            <Button onClick={() => setDetail(null)}>Done</Button>
          </>
        )}
      >
        {detail && (
          <div className="flex flex-col gap-4">
            <img src={detail.url} alt={detail.alt} className="max-h-[50dvh] w-full rounded-xl object-contain" />
            <div>
              <label className="mb-1.5 block text-sm font-medium">Description (alt text)</label>
              <AltInput key={detail.id} id={detail.id} value={detail.alt} />
              <p className="mt-1 text-xs text-ink-soft">Saved when you leave the box.</p>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs text-ink-soft">
              <dt>Size</dt><dd>{detail.width} × {detail.height}px, {Math.round(detail.bytes / 1024)} KB</dd>
              <dt>Original file</dt><dd className="truncate">{detail.original_name ?? '—'}</dd>
              <dt>Used in</dt>
              <dd>{(usage.data?.get(detail.id) ?? []).map(usageLabel).join(', ') || 'Nowhere yet'}</dd>
            </dl>
          </div>
        )}
      </Modal>
    </>
  );
}
