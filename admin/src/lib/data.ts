import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import type { ListTable, Publication, Settings } from './types';

// Every write bumps content_state, so refresh the "unpublished changes" banner too.
function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => {
    keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    qc.invalidateQueries({ queryKey: ['publish-state'] });
  };
}

export function useList<T>(table: ListTable) {
  return useQuery({
    queryKey: [table],
    queryFn: async () => {
      const { data, error } = await supabase.from(table).select('*').order('position').order('created_at');
      if (error) throw error;
      return data as T[];
    },
  });
}

export function useSaveRow<T extends { id?: string }>(table: ListTable) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (row: Partial<T> & { position?: number }) => {
      const { data, error } = row.id
        ? await supabase.from(table).update(row).eq('id', row.id).select().single()
        : await supabase.from(table).insert(row).select().single();
      if (error) throw error;
      return data as T;
    },
    onSuccess: () => invalidate(table, 'media-usage'),
  });
}

export function useDeleteRow(table: ListTable) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(table, 'media-usage'),
  });
}

export function useReorder<T extends { id: string; position: number }>(table: ListTable) {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.rpc('reorder', { tbl: table, ids });
      if (error) throw error;
    },
    // Optimistic: reorder the cached list straight away.
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: [table] });
      const prev = qc.getQueryData<T[]>([table]);
      if (prev) {
        const byId = new Map(prev.map((r) => [r.id, r]));
        qc.setQueryData<T[]>([table], ids.map((id, i) => ({ ...byId.get(id)!, position: i + 1 })));
      }
      return { prev };
    },
    onError: (_e, _ids, ctx) => ctx?.prev && qc.setQueryData([table], ctx.prev),
    onSettled: () => invalidate(table),
  });
}

// ─── content_blocks ───
export function useBlocks() {
  return useQuery({
    queryKey: ['content_blocks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('content_blocks').select('key, data');
      if (error) throw error;
      return Object.fromEntries(data.map((r) => [r.key, r.data])) as Record<string, Record<string, unknown>>;
    },
  });
}

export function useSaveBlock() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ key, data }: { key: string; data: unknown }) => {
      const { error } = await supabase.from('content_blocks').upsert({ key, data });
      if (error) throw error;
    },
    onSuccess: () => invalidate('content_blocks', 'media-usage'),
  });
}

// ─── site_settings ───
export function useSettings() {
  return useQuery({
    queryKey: ['site_settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('site_settings').select('*').eq('id', 1).maybeSingle();
      if (error) throw error;
      return data as Settings | null;
    },
  });
}

export function useSaveSettings() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (values: Partial<Settings>) => {
      const { error } = await supabase.from('site_settings').upsert({ ...values, id: 1 });
      if (error) throw error;
    },
    onSuccess: () => invalidate('site_settings', 'media-usage'),
  });
}

// ─── publishing state ───
export function usePublishState() {
  return useQuery({
    queryKey: ['publish-state'],
    queryFn: async () => {
      const [state, prod, prev] = await Promise.all([
        supabase.from('content_state').select('changed_at').eq('id', 1).maybeSingle(),
        supabase.from('publications').select('id, created_at, status').eq('channel', 'production').neq('status', 'failed')
          .order('id', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('publications').select('id, created_at, status').eq('channel', 'preview').neq('status', 'failed')
          .order('id', { ascending: false }).limit(1).maybeSingle(),
      ]);
      const changedAt = state.data?.changed_at as string | undefined;
      const lastProd = prod.data?.created_at as string | undefined;
      return {
        changedAt,
        lastProduction: lastProd ?? null,
        lastPreview: (prev.data?.created_at as string | undefined) ?? null,
        unpublished: Boolean(changedAt && (!lastProd || new Date(changedAt) > new Date(lastProd))),
      };
    },
    refetchOnWindowFocus: true,
  });
}

export function usePublications(channel: Publication['channel']) {
  return useQuery({
    queryKey: ['publications', channel],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('publications')
        .select('id, channel, note, restored_from, status, created_at')
        .eq('channel', channel)
        .order('id', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as Publication[];
    },
  });
}
