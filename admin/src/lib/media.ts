import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { processImage, MAX_SIDE } from './image';
import type { Media, MediaWithUrl } from './types';

const SIGNED_URL_TTL = 60 * 60; // seconds

/** The whole (non-deleted) library with short-lived signed URLs for display. */
export function useMediaLibrary() {
  return useQuery({
    queryKey: ['media'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('media').select('*').is('deleted_at', null).order('created_at', { ascending: false });
      if (error) throw error;
      const rows = data as Media[];
      if (!rows.length) return [] as MediaWithUrl[];
      const { data: signed, error: signError } = await supabase.storage
        .from('media').createSignedUrls(rows.map((r) => r.storage_path), SIGNED_URL_TTL);
      if (signError) throw signError;
      const urls = new Map(signed.map((s) => [s.path, s.signedUrl]));
      return rows.map((r) => ({ ...r, url: urls.get(r.storage_path) ?? '' }));
    },
    staleTime: (SIGNED_URL_TTL - 10 * 60) * 1000, // refresh before URLs expire
  });
}

export function useMediaById() {
  const q = useMediaLibrary();
  const map = new Map((q.data ?? []).map((m) => [m.id, m]));
  return { ...q, byId: map };
}

export type Usage = { media_id: string; kind: 'gallery' | 'product' | 'settings' | 'block'; label: string };

export function useMediaUsage() {
  return useQuery({
    queryKey: ['media-usage'],
    queryFn: async () => {
      const { data, error } = await supabase.from('media_usage').select('*');
      if (error) throw error;
      const map = new Map<string, Usage[]>();
      (data as Usage[]).forEach((u) => map.set(u.media_id, [...(map.get(u.media_id) ?? []), u]));
      return map;
    },
  });
}

const BLOCK_LABELS: Record<string, string> = {
  'home.hero': 'Home page → top banner',
  'home.story': 'Home page → our story',
};
export function usageLabel(u: Usage) {
  if (u.kind === 'gallery') return `Gallery → ${u.label}`;
  if (u.kind === 'product') return `Catalog → ${u.label}`;
  if (u.kind === 'block') return BLOCK_LABELS[u.label] ?? u.label;
  return u.label;
}

export function useUpdateMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: { id: string; alt?: string; deleted_at?: string | null }) => {
      const { error } = await supabase.from('media').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['media'] });
      qc.invalidateQueries({ queryKey: ['publish-state'] });
    },
  });
}

// ─── Upload ───
export type UploadState = { name: string; status: 'waiting' | 'processing' | 'uploading' | 'done' | 'error'; error?: string; id?: string };

async function uploadOne(file: File, large: boolean, onUploading?: () => void): Promise<string> {
  const img = await processImage(file, large ? MAX_SIDE.large : MAX_SIDE.normal);
  onUploading?.();
  const now = new Date();
  const path = `library/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${img.ext}`;
  const { error: upError } = await supabase.storage.from('media').upload(path, img.blob, { contentType: img.type, cacheControl: '31536000' });
  if (upError) throw upError;
  const { data, error } = await supabase.from('media').insert({
    storage_path: path, width: img.width, height: img.height, bytes: img.blob.size, alt: '', original_name: file.name,
  }).select('id').single();
  if (error) {
    await supabase.storage.from('media').remove([path]);
    throw error;
  }
  return data.id as string;
}

/**
 * Uploads files at most 3 at a time, reporting per-file progress through `onChange`.
 * Resolves with the ids of the files that succeeded (in the original order).
 */
export async function uploadFiles(files: File[], opts: { large?: boolean; onChange: (states: UploadState[]) => void }) {
  const states: UploadState[] = files.map((f) => ({ name: f.name, status: 'waiting' }));
  const emit = () => opts.onChange(states.map((s) => ({ ...s })));
  emit();
  let next = 0;
  async function worker() {
    while (next < files.length) {
      const i = next++;
      try {
        states[i].status = 'processing';
        emit();
        const id = await uploadOne(files[i], Boolean(opts.large), () => {
          states[i].status = 'uploading';
          emit();
        });
        states[i] = { ...states[i], status: 'done', id };
      } catch (e) {
        states[i] = { ...states[i], status: 'error', error: e instanceof Error ? e.message : String(e) };
      }
      emit();
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, worker));
  return states.filter((s) => s.id).map((s) => s.id!);
}

/** Retry a single failed file. */
export async function retryUpload(file: File, large = false) {
  return uploadOne(file, large);
}
