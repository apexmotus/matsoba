import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Problem } from './types';

export class PublishError extends Error {
  problems: Problem[];
  constructor(message: string, problems: Problem[] = []) {
    super(message);
    this.problems = problems;
  }
}

type PublishInput = { channel: 'preview' | 'production'; note?: string; restore_from?: number };

export function usePublish() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: PublishInput) => {
      const { data, error } = await supabase.functions.invoke('publish', { body: input });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const body = await error.context.json().catch(() => ({}));
          throw new PublishError(body.error ?? 'Publishing failed.', body.problems ?? []);
        }
        throw new PublishError(error.message);
      }
      return data as { publication_id: number };
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['publish-state'] });
      qc.invalidateQueries({ queryKey: ['publications'] });
    },
  });
}

export const PREVIEW_URL = import.meta.env.VITE_PREVIEW_URL || '';
