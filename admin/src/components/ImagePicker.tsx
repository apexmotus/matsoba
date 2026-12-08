import { useState } from 'react';
import { useMediaById, useMediaLibrary } from '../lib/media';
import { DescriptionList, MediaUploader, useRequiredDescriptions } from './MediaUploader';
import { Badge, Button, Loading, Modal, cx } from './ui';

/** Library/upload modal. Returns the chosen media id(s). */
export function ImagePickerModal({ open, onClose, onPick, multiple, large, title = 'Choose a photo' }: {
  open: boolean; onClose: () => void; onPick: (ids: string[]) => void; multiple?: boolean; large?: boolean; title?: string;
}) {
  const [tab, setTab] = useState<'library' | 'upload'>('library');
  const [selected, setSelected] = useState<string[]>([]);
  const lib = useMediaLibrary();
  // Photos without a description can be chosen, but have to be described before they're used.
  const undescribed = (lib.data ?? []).filter((m) => selected.includes(m.id) && !m.alt.trim());
  const descriptions = useRequiredDescriptions(undescribed);

  const toggle = (id: string) =>
    setSelected((s) => (multiple ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]));
  const finish = (ids: string[]) => {
    onPick(ids);
    setSelected([]);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      wide
      footer={tab === 'library' ? (
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!selected.length || descriptions.missing > 0}
            busy={descriptions.saving}
            onClick={async () => { if (await descriptions.saveAll()) finish(selected); }}
          >
            {multiple && selected.length > 1 ? `Add ${selected.length} photos` : 'Use photo'}
          </Button>
        </>
      ) : undefined}
    >
      <div className="mb-4 inline-flex rounded-xl bg-ink/5 p-1" role="tablist">
        {(['library', 'upload'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx('min-h-10 rounded-lg px-4 text-sm font-medium', tab === t ? 'bg-white shadow-sm' : 'text-ink-soft')}
          >
            {t === 'library' ? 'Library' : 'Upload new'}
          </button>
        ))}
      </div>

      {tab === 'upload' ? (
        <MediaUploader large={large} multiple={multiple} onUploaded={(ids) => finish(ids)} />
      ) : lib.isLoading ? <Loading /> : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
          {lib.data?.map((m) => {
            const on = selected.includes(m.id);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => toggle(m.id)}
                  aria-pressed={on}
                  className={cx('relative block aspect-square w-full overflow-hidden rounded-xl ring-offset-2', on ? 'ring-4 ring-sage' : 'ring-1 ring-ink/10')}
                >
                  <img src={m.url} alt={m.alt} loading="lazy" className="size-full object-cover" />
                  {on && <span className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-sage text-xs text-white"><i className="fa-solid fa-check" /></span>}
                  {!m.alt && <span className="absolute bottom-1 left-1"><Badge tone="warn">No description</Badge></span>}
                </button>
              </li>
            );
          })}
          {!lib.data?.length && <li className="col-span-full py-8 text-center text-sm text-ink-soft">The library is empty. Upload a photo first.</li>}
        </ul>
      )}

      {tab === 'library' && undescribed.length > 0 && (
        <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-rose-light">
          <h3 className="font-semibold">Describe {undescribed.length > 1 ? 'these photos' : 'this photo'} to use {undescribed.length > 1 ? 'them' : 'it'}</h3>
          <p className="mb-3 text-xs text-ink-soft">Required. A short description helps Google and people using screen readers.</p>
          <DescriptionList items={undescribed} descriptions={descriptions} />
        </div>
      )}
    </Modal>
  );
}

/** A form control showing the chosen image with Change / Remove buttons. */
export function ImageField({ value, onChange, optional, large, invalid }: {
  value: string | null | undefined; onChange: (id: string | null) => void; optional?: boolean; large?: boolean; invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { byId } = useMediaById();
  const m = value ? byId.get(value) : undefined;

  return (
    <div className={cx('flex items-center gap-3 rounded-xl border bg-white p-2', invalid ? 'border-red-400' : 'border-ink/15')}>
      <div className="size-20 shrink-0 overflow-hidden rounded-lg bg-cream-deep">
        {m ? <img src={m.url} alt={m.alt} className="size-full object-cover" /> : (
          <div className="flex size-full items-center justify-center text-ink-soft/50"><i className="fa-regular fa-image text-2xl" /></div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {m && <p className="truncate text-xs text-ink-soft">{m.alt || <Badge tone="warn">No description</Badge>}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setOpen(true)}>{m ? 'Change' : 'Choose photo'}</Button>
          {optional && m && <Button variant="ghost" onClick={() => onChange(null)}>Remove</Button>}
        </div>
      </div>
      <ImagePickerModal open={open} onClose={() => setOpen(false)} large={large} onPick={(ids) => onChange(ids[0] ?? null)} />
    </div>
  );
}
