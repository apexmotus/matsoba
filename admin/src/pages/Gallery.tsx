import { useState } from 'react';
import { ImagePickerModal } from '../components/ImagePicker';
import { AltInput } from '../components/MediaUploader';
import { SortableList } from '../components/SortableList';
import { useToast } from '../components/Toast';
import { Badge, Button, ErrorBox, IconButton, Input, Loading, PageHeader } from '../components/ui';
import { useDeleteRow, useList, useReorder, useSaveRow } from '../lib/data';
import { useMediaById } from '../lib/media';
import { supabase } from '../lib/supabase';
import type { GalleryItem } from '../lib/types';
import { useQueryClient } from '@tanstack/react-query';

export default function GalleryPage() {
  const list = useList<GalleryItem>('gallery_items');
  const reorder = useReorder<GalleryItem>('gallery_items');
  const save = useSaveRow<GalleryItem>('gallery_items');
  const del = useDeleteRow('gallery_items');
  const { byId } = useMediaById();
  const toast = useToast();
  const qc = useQueryClient();
  const [picking, setPicking] = useState(false);

  if (list.isLoading) return <Loading />;
  if (list.error) return <ErrorBox error={list.error} />;
  const rows = list.data ?? [];

  async function add(ids: string[]) {
    const fresh = ids.filter((id) => !rows.some((r) => r.media_id === id));
    if (!fresh.length) return;
    const { error } = await supabase.from('gallery_items').insert(
      fresh.map((media_id, i) => ({ media_id, caption: '', position: rows.length + i + 1 })),
    );
    if (error) return toast(`Couldn't add: ${error.message}`, 'error');
    qc.invalidateQueries({ queryKey: ['gallery_items'] });
    qc.invalidateQueries({ queryKey: ['media-usage'] });
    qc.invalidateQueries({ queryKey: ['publish-state'] });
    toast(`Added ${fresh.length} photo${fresh.length > 1 ? 's' : ''} to the gallery`);
  }

  return (
    <>
      <PageHeader
        title="Gallery"
        description="The portfolio carousel on the home page. Drag photos (or use the arrows) to change the order. Removing a photo here keeps it in the library."
        actions={<Button onClick={() => setPicking(true)}><i className="fa-solid fa-plus" /> Add photos</Button>}
      />
      <SortableList
        layout="grid"
        items={rows}
        label={(r) => r.caption || byId.get(r.media_id)?.alt || 'photo'}
        onReorder={(ids) => reorder.mutate(ids, { onError: (e) => toast(`Couldn't reorder: ${e.message}`, 'error') })}
        renderItem={(r, { handle, arrows, index }) => {
          const m = byId.get(r.media_id);
          return (
            <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-ink/5">
              <div className="relative aspect-square bg-cream-deep">
                {m && <img src={m.url} alt={m.alt} className="size-full object-cover" draggable={false} />}
                <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 text-xs font-medium">{index + 1}</span>
                {m && !m.alt && <span className="absolute bottom-2 left-2"><Badge tone="warn">No description</Badge></span>}
              </div>
              <div className="flex items-center justify-between gap-1 p-1">
                {handle}
                <span className="flex">{arrows}</span>
                <IconButton
                  label="Remove from gallery"
                  icon="fa-regular fa-trash-can"
                  onClick={() => del.mutate(r.id, { onSuccess: () => toast('Removed from gallery'), onError: (e) => toast(e.message, 'error') })}
                />
              </div>
              <div className="flex flex-col gap-2 px-2 pb-2">
                {m && !m.alt.trim() && <AltInput id={m.id} value={m.alt} />}
                <CaptionInput row={r} onSave={(caption) => save.mutate({ id: r.id, caption }, { onError: (e) => toast(e.message, 'error') })} />
              </div>
            </div>
          );
        }}
      />
      {!rows.length && <p className="py-10 text-center text-sm text-ink-soft">The gallery is empty. Add some photos.</p>}
      <ImagePickerModal open={picking} onClose={() => setPicking(false)} onPick={add} multiple title="Add photos to the gallery" />
    </>
  );
}

function CaptionInput({ row, onSave }: { row: GalleryItem; onSave: (caption: string) => void }) {
  const [v, setV] = useState(row.caption);
  return (
    <Input
      aria-label="Caption"
      placeholder="Caption (optional)"
      value={v}
      maxLength={80}
      className="min-h-9 py-1.5 text-sm"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() !== row.caption && onSave(v.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
    />
  );
}
