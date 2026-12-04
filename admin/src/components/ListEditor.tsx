/* eslint-disable @typescript-eslint/no-explicit-any -- generic over each table's own row shape */
import { useState, type ReactNode } from 'react';
import { useDeleteRow, useList, useReorder, useSaveRow } from '../lib/data';
import { useMediaById } from '../lib/media';
import type { ListTable } from '../lib/types';
import { useConfirm } from './Confirm';
import { RecordForm, type FieldDef, type FormSchema } from './RecordForm';
import { SortableList } from './SortableList';
import { useToast } from './Toast';
import { Button, Card, ErrorBox, Loading, cx } from './ui';

type Row = { id: string; position: number };

type Props<T extends Row> = {
  table: ListTable;
  noun: string;                 // "question", "product" …
  schema: FormSchema;
  fields: FieldDef[];
  newItem: () => Partial<T>;
  title: (row: T) => string;
  subtitle?: (row: T) => ReactNode;
  thumb?: (row: T) => string | null | undefined; // media id
  toValues?: (row: T) => Record<string, any>;   // row → form defaults
  empty?: ReactNode;
};

/** Sortable list of records, each expandable into an inline form (features, FAQ, products, branches …). */
export function ListEditor<T extends Row>({ table, noun, schema, fields, newItem, title, subtitle, thumb, toValues, empty }: Props<T>) {
  const list = useList<T>(table);
  const save = useSaveRow<T>(table);
  const del = useDeleteRow(table);
  const reorder = useReorder<T>(table);
  const confirm = useConfirm();
  const toast = useToast();
  const { byId } = useMediaById();
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  if (list.isLoading) return <Loading />;
  if (list.error) return <ErrorBox error={list.error} />;
  const rows = list.data ?? [];
  const defaults = (row: T) => (toValues ? toValues(row) : row);

  async function onSave(values: any, existing?: T) {
    try {
      const { id: _ignored, ...rest } = values;
      await save.mutateAsync(existing ? { ...rest, id: existing.id } : { ...rest, position: rows.length + 1 });
      toast(`Saved ${existing ? title({ ...existing, ...values }) : noun}`);
      if (!existing) setAdding(false);
    } catch (e: any) {
      toast(e.code === '23505' ? `Another ${noun} already uses that link name (slug).` : `Couldn't save: ${e.message}`, 'error');
      throw e;
    }
  }

  async function onDelete(row: T) {
    const ok = await confirm({
      title: `Delete this ${noun}?`,
      body: <>“{title(row)}” will be removed from the dashboard. The live site keeps it until you publish.</>,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await del.mutateAsync(row.id);
      setOpenId(null);
      toast(`Deleted ${noun}`);
    } catch (e: any) {
      toast(`Couldn't delete: ${e.message}`, 'error');
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {rows.length === 0 && !adding && (
        <Card className="text-center text-sm text-ink-soft">{empty ?? `No ${noun}s yet.`}</Card>
      )}

      <SortableList
        items={rows}
        label={title}
        onReorder={(ids) => reorder.mutate(ids, { onError: (e) => toast(`Couldn't reorder: ${e.message}`, 'error') })}
        renderItem={(row, { handle, arrows }) => {
          const open = openId === row.id;
          const mediaId = thumb?.(row);
          const m = mediaId ? byId.get(mediaId) : undefined;
          return (
            <div className={cx('rounded-2xl bg-white shadow-sm ring-1', open ? 'ring-sage/40' : 'ring-ink/5')}>
              <div className="flex items-center gap-1 p-2">
                {handle}
                {thumb && (
                  <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-cream-deep">
                    {m && <img src={m.url} alt="" className="size-full object-cover" />}
                  </div>
                )}
                <button type="button" className="min-h-11 min-w-0 flex-1 px-2 text-left" onClick={() => setOpenId(open ? null : row.id)} aria-expanded={open}>
                  <span className="block truncate font-medium">{title(row)}</span>
                  {subtitle && <span className="block truncate text-xs text-ink-soft">{subtitle(row)}</span>}
                </button>
                <span className="hidden sm:inline-flex">{arrows}</span>
                <Button variant="ghost" className="px-3" onClick={() => setOpenId(open ? null : row.id)} aria-label={open ? 'Close' : `Edit ${title(row)}`}>
                  <i className={open ? 'fa-solid fa-chevron-up' : 'fa-regular fa-pen-to-square'} aria-hidden="true" />
                </Button>
              </div>
              {open && (
                <div className="border-t border-ink/10 p-4">
                  <div className="mb-3 sm:hidden">{arrows}</div>
                  <RecordForm
                    formId={`${table}:${row.id}`}
                    schema={schema}
                    fields={fields}
                    defaultValues={defaults(row)}
                    onSubmit={(v) => onSave(v, row)}
                    onCancel={() => setOpenId(null)}
                    onDelete={() => onDelete(row)}
                  />
                </div>
              )}
            </div>
          );
        }}
      />

      {adding ? (
        <Card>
          <h3 className="mb-4 text-lg font-semibold">New {noun}</h3>
          <RecordForm
            formId={`${table}:new`}
            isNew
            schema={schema}
            fields={fields}
            defaultValues={newItem()}
            onSubmit={(v) => onSave(v)}
            onCancel={() => setAdding(false)}
            submitLabel={`Add ${noun}`}
          />
        </Card>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => { setAdding(true); setOpenId(null); }}>
          <i className="fa-solid fa-plus" aria-hidden="true" /> Add {noun}
        </Button>
      )}
    </div>
  );
}
