import { useRef, useState, type DragEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { uploadFiles, useMediaById, useUpdateMedia, type UploadState } from '../lib/media';
import { Badge, Button, Input, Spinner, cx } from './ui';
import { useToast } from './Toast';

/**
 * Drag-drop / camera-roll uploader with per-file progress, then asks for alt text right away.
 * With `onUploaded` (photo pickers), the new photos are only handed back once every one has a description.
 */
export function MediaUploader({ large, multiple = true, onUploaded }: {
  large?: boolean; multiple?: boolean; onUploaded?: (ids: string[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [states, setStates] = useState<UploadState[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [newIds, setNewIds] = useState<string[]>([]);
  const qc = useQueryClient();
  const toast = useToast();

  async function start(list: FileList | File[]) {
    const files = Array.from(list).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    if (!files.length) return;
    setBusy(true);
    const ids = await uploadFiles(multiple ? files : files.slice(0, 1), { large, onChange: setStates });
    setBusy(false);
    await qc.invalidateQueries({ queryKey: ['media'] });
    if (ids.length) {
      setNewIds((prev) => [...ids, ...prev]);
      toast(`${ids.length} photo${ids.length > 1 ? 's' : ''} uploaded. Add a description to continue.`);
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) start(e.dataTransfer.files);
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cx('flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition',
          over ? 'border-sage bg-sage/10' : 'border-ink/15 bg-white')}
      >
        <i className="fa-regular fa-images text-3xl text-sage" aria-hidden="true" />
        <p className="text-sm text-ink-soft">
          {multiple ? 'Choose photos from your phone or computer' : 'Choose a photo'}
          <span className="hidden sm:inline">, or drag them here</span>.
          {' '}They're resized and compressed before uploading.
        </p>
        <Button onClick={() => inputRef.current?.click()} busy={busy}>
          <i className="fa-solid fa-upload" aria-hidden="true" /> {multiple ? 'Upload photos' : 'Upload photo'}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple={multiple}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) start(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {states.some((s) => s.status !== 'done') && (
        <ul className="flex flex-col gap-1 text-sm">
          {states.map((s, i) => (
            <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2">
              <span className="truncate">{s.name}</span>
              {s.status === 'error' ? <Badge tone="error">{s.error ?? 'Failed'}</Badge>
                : s.status === 'done' ? <Badge tone="ok">Done</Badge>
                : <span className="flex items-center gap-2 text-ink-soft"><Spinner className="size-4" />{s.status === 'waiting' ? 'Waiting' : s.status === 'processing' ? 'Compressing' : 'Uploading'}</span>}
            </li>
          ))}
        </ul>
      )}

      {newIds.length > 0 && (
        <DescribeNew
          ids={newIds}
          confirmLabel={onUploaded ? (newIds.length > 1 ? `Use ${newIds.length} photos` : 'Use photo') : 'Done'}
          onDone={() => { onUploaded?.(newIds); setNewIds([]); }}
        />
      )}
    </div>
  );
}

function DescribeNew({ ids, confirmLabel, onDone }: { ids: string[]; confirmLabel: string; onDone: () => void }) {
  const { byId } = useMediaById();
  const items = ids.map((id) => byId.get(id)).filter((m) => m != null);
  const descriptions = useRequiredDescriptions(items);
  if (!items.length) return null;
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-rose-light">
      <h3 className="font-semibold">Describe your new photos</h3>
      <p className="mb-3 text-xs text-ink-soft">Required. A short description helps Google and people using screen readers.</p>
      <DescriptionList items={items} descriptions={descriptions} />
      <div className="mt-4 flex items-center justify-end gap-3">
        {descriptions.missing > 0 && <span className="text-xs text-ink-soft">{descriptions.missing} still need a description</span>}
        <Button disabled={descriptions.missing > 0} busy={descriptions.saving} onClick={async () => { if (await descriptions.saveAll()) onDone(); }}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}

type Described = { id: string; url: string; alt: string };

/** Tracks typed (not yet saved) descriptions for a set of photos, so a button can require them all. */
export function useRequiredDescriptions(items: Described[]) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const update = useUpdateMedia();
  const toast = useToast();
  const current = (m: Described) => (drafts[m.id] ?? m.alt).trim();
  return {
    current,
    setDraft: (id: string, v: string) => setDrafts((d) => ({ ...d, [id]: v })),
    missing: items.filter((m) => !current(m)).length,
    saving,
    /** Saves every changed description; resolves false if any save failed. */
    async saveAll() {
      setSaving(true);
      try {
        await Promise.all(items.filter((m) => current(m) !== m.alt).map((m) => update.mutateAsync({ id: m.id, alt: current(m) })));
        return true;
      } catch (e) {
        toast(`Couldn't save description: ${(e as Error).message}`, 'error');
        return false;
      } finally {
        setSaving(false);
      }
    },
  };
}

export function DescriptionList({ items, descriptions }: {
  items: Described[]; descriptions: ReturnType<typeof useRequiredDescriptions>;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((m) => (
        <li key={m.id} className="flex items-center gap-3">
          <img src={m.url} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
          <AltInput id={m.id} value={m.alt} onDraft={(v) => descriptions.setDraft(m.id, v)} />
        </li>
      ))}
    </ul>
  );
}

/** Alt-text input that saves when it loses focus. A description can be changed but not removed. */
export function AltInput({ id, value, className, onDraft }: {
  id: string; value: string; className?: string; onDraft?: (v: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const update = useUpdateMedia();
  const toast = useToast();
  const save = () => {
    const alt = draft.trim();
    if (alt === value) return;
    if (!alt) {
      if (value) {
        setDraft(value);
        onDraft?.(value);
        toast('A description is required. Type a new one to replace it.', 'error');
      }
      return;
    }
    update.mutate({ id, alt }, { onError: (e) => toast(`Couldn't save description: ${e.message}`, 'error') });
  };
  return (
    <Input
      aria-label="Photo description"
      placeholder="e.g. Red roses bouquet with gypsophila"
      value={draft}
      onChange={(e) => { setDraft(e.target.value); onDraft?.(e.target.value); }}
      onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      aria-invalid={!draft.trim()}
      required
      className={className}
    />
  );
}
