/* eslint-disable @typescript-eslint/no-explicit-any -- generic over each table's own row shape */
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch, type Control, type UseFormRegister, type UseFormSetValue, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodType } from 'zod';
import { slugify } from '@shared/schema.mjs';
import { parseMapsUrl, pinUrl } from '../lib/maps';
import { useDirty } from './DirtyGuard';
import { ImageField } from './ImagePicker';
import { Button, Field, IconButton, Input, Textarea, Toggle } from './ui';

export type FieldDef =
  | { type: 'text' | 'textarea' | 'email' | 'tel'; name: string; label: string; hint?: ReactNode; rows?: number; placeholder?: string; maxLength?: number }
  | { type: 'image'; name: string; label: string; hint?: ReactNode; optional?: boolean; large?: boolean }
  | { type: 'price'; name: string; label: string; hint?: ReactNode }
  | { type: 'bool'; name: string; label: string; hint?: ReactNode }
  | { type: 'slug'; name: string; label: string; from: string; hint?: ReactNode }
  | { type: 'paragraphs'; name: string; label: string; hint?: ReactNode }
  | { type: 'tags'; name: string; label: string; hint?: ReactNode; placeholder?: string }
  | { type: 'icon'; name: string; label: string; hint?: ReactNode }
  | { type: 'coord'; name: string; label: string; hint?: ReactNode }
  | { type: 'mapurl'; name: string; label: string; hint?: ReactNode; lat: string; lng: string }
  | { type: 'section'; label: string; hint?: ReactNode };

/** Any zod object schema whose input/output are plain records (all our content schemas). */
export type FormSchema = ZodType<Record<string, any>, Record<string, any>>;

export const ICONS: { value: string; label: string }[] = [
  { value: 'fa-solid fa-leaf', label: 'Leaf' },
  { value: 'fa-solid fa-seedling', label: 'Seedling' },
  { value: 'fa-solid fa-palette', label: 'Palette' },
  { value: 'fa-solid fa-location-dot', label: 'Map pin' },
  { value: 'fa-brands fa-whatsapp', label: 'WhatsApp' },
  { value: 'fa-solid fa-heart', label: 'Heart' },
  { value: 'fa-solid fa-hand-holding-heart', label: 'Caring hand' },
  { value: 'fa-solid fa-gift', label: 'Gift' },
  { value: 'fa-solid fa-truck', label: 'Delivery truck' },
  { value: 'fa-solid fa-star', label: 'Star' },
  { value: 'fa-solid fa-award', label: 'Award' },
  { value: 'fa-solid fa-clock', label: 'Clock' },
  { value: 'fa-solid fa-ring', label: 'Ring' },
  { value: 'fa-solid fa-camera', label: 'Camera' },
];

type Props = {
  formId: string; // unique id for the dirty guard
  schema: FormSchema;
  fields: FieldDef[];
  defaultValues: Record<string, any>;
  onSubmit: (values: any) => Promise<unknown>;
  onCancel?: () => void;
  onDelete?: () => void;
  submitLabel?: string;
  /** New records start dirty so the guard warns before discarding them. */
  isNew?: boolean;
};

export function RecordForm({ formId, schema, fields, defaultValues, onSubmit, onCancel, onDelete, submitLabel = 'Save', isNew }: Props) {
  const { register, control, handleSubmit, reset, setValue, formState: { errors, isDirty, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues,
  });
  useDirty(formId, isDirty || Boolean(isNew));

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
      reset(values); // saved values become the new baseline (clears dirty)
    } catch {
      // onSubmit reports its own errors (toast); keep the edits so nothing is lost.
    }
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {fields.map((f, i) => (
        <FieldRenderer key={'name' in f ? f.name : `s${i}`} f={f} register={register} control={control} errors={errors} setValue={setValue} isNew={isNew} />
      ))}
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <Button type="submit" busy={isSubmitting} disabled={!isDirty && !isNew}>{submitLabel}</Button>
        {onCancel && <Button variant="secondary" onClick={() => { reset(defaultValues); onCancel(); }}>Cancel</Button>}
        {onDelete && <Button variant="danger" className="ml-auto" onClick={onDelete}><i className="fa-regular fa-trash-can" /> Delete</Button>}
      </div>
    </form>
  );
}

function errorAt(errors: FieldErrors, name: string): string | undefined {
  const e = errors[name] as any;
  if (!e) return undefined;
  if (e.message) return String(e.message);
  if (Array.isArray(e)) return e.find((x) => x?.message)?.message;
  return undefined;
}

function FieldRenderer({ f, register, control, errors, setValue, isNew }: {
  f: FieldDef; register: UseFormRegister<any>; control: Control<any>; errors: FieldErrors; setValue: UseFormSetValue<any>; isNew?: boolean;
}) {
  const id = useId();
  if (f.type === 'section') {
    return (
      <div className="mt-2 border-t border-ink/10 pt-4">
        <h3 className="font-semibold">{f.label}</h3>
        {f.hint && <p className="text-xs text-ink-soft">{f.hint}</p>}
      </div>
    );
  }
  const error = errorAt(errors, f.name);

  switch (f.type) {
    case 'text':
    case 'email':
    case 'tel':
      return (
        <Field label={f.label} hint={f.hint} error={error} htmlFor={id}>
          <Input id={id} type={f.type} placeholder={f.placeholder} maxLength={f.maxLength} aria-invalid={Boolean(error)} {...register(f.name)} />
        </Field>
      );
    case 'textarea':
      return (
        <Field label={f.label} hint={f.hint} error={error} htmlFor={id}>
          <Textarea id={id} rows={f.rows ?? 3} placeholder={f.placeholder} aria-invalid={Boolean(error)} {...register(f.name)} />
        </Field>
      );
    case 'coord':
      return (
        <Field label={f.label} hint={f.hint} error={error} htmlFor={id}>
          <Input id={id} inputMode="decimal" aria-invalid={Boolean(error)} {...register(f.name)} />
        </Field>
      );
    case 'image':
      return (
        <Field label={f.label} hint={f.hint} error={error}>
          <Controller control={control} name={f.name} render={({ field }) => (
            <ImageField value={field.value} onChange={field.onChange} optional={f.optional} large={f.large} invalid={Boolean(error)} />
          )} />
        </Field>
      );
    case 'bool':
      return (
        <div>
          <Controller control={control} name={f.name} render={({ field }) => (
            <Toggle id={id} checked={Boolean(field.value)} onChange={field.onChange} label={f.label} />
          )} />
          {f.hint && <p className="text-xs text-ink-soft">{f.hint}</p>}
        </div>
      );
    case 'price':
      return (
        <Field label={f.label} hint={f.hint} error={error} htmlFor={id}>
          <Controller control={control} name={f.name} render={({ field }) => <PriceInput id={id} value={field.value} onChange={field.onChange} invalid={Boolean(error)} />} />
        </Field>
      );
    case 'slug':
      return <SlugField f={f} id={id} control={control} register={register} setValue={setValue} error={error} auto={Boolean(isNew)} />;
    case 'tags':
      return (
        <Field label={f.label} hint={f.hint ?? 'Separate with commas.'} error={error} htmlFor={id}>
          <Controller control={control} name={f.name} render={({ field }) => (
            <TagsInput id={id} value={field.value ?? []} onChange={field.onChange} placeholder={f.placeholder} />
          )} />
        </Field>
      );
    case 'paragraphs':
      return (
        <Field label={f.label} hint={f.hint} error={error}>
          <Controller control={control} name={f.name} render={({ field }) => <ParagraphsInput value={field.value ?? []} onChange={field.onChange} />} />
        </Field>
      );
    case 'icon':
      return (
        <Field label={f.label} hint={f.hint} error={error} htmlFor={id}>
          <Controller control={control} name={f.name} render={({ field }) => (
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sage/15 text-sage-dark"><i className={field.value} aria-hidden="true" /></span>
              <select id={id} value={field.value} onChange={field.onChange} className="min-h-11 w-full rounded-xl border border-ink/15 bg-white px-3">
                {!ICONS.some((i) => i.value === field.value) && field.value && <option value={field.value}>{field.value}</option>}
                {ICONS.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
              </select>
            </div>
          )} />
        </Field>
      );
    case 'mapurl':
      return <MapUrlField f={f} id={id} control={control} register={register} setValue={setValue} error={error} />;
  }
}

function PriceInput({ id, value, onChange, invalid }: { id: string; value: number | null; onChange: (v: number | null) => void; invalid?: boolean }) {
  const toText = (c: number | null) => (c == null ? '' : c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2));
  const [text, setText] = useState(toText(value));
  useEffect(() => setText((t) => (parse(t) === value ? t : toText(value))), [value]);
  function parse(t: string): number | null {
    const n = Number.parseFloat(t.replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
  }
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-soft">R</span>
      <Input
        id={id}
        inputMode="decimal"
        className="pl-8"
        aria-invalid={invalid}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parse(e.target.value));
        }}
        placeholder="e.g. 850"
      />
    </div>
  );
}

function TagsInput({ id, value, onChange, placeholder }: { id: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState(value.join(', '));
  useEffect(() => setText((t) => (split(t).join('|') === value.join('|') ? t : value.join(', '))), [value]);
  function split(t: string) {
    return t.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return <Input id={id} value={text} placeholder={placeholder} onChange={(e) => { setText(e.target.value); onChange(split(e.target.value)); }} />;
}

function ParagraphsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const set = (i: number, v: string) => onChange(value.map((p, j) => (j === i ? v : p)));
  return (
    <div className="flex flex-col gap-2">
      {value.map((p, i) => (
        <div key={i} className="flex items-start gap-1">
          <Textarea rows={4} value={p} aria-label={`Paragraph ${i + 1}`} onChange={(e) => set(i, e.target.value)} />
          <IconButton label={`Remove paragraph ${i + 1}`} icon="fa-regular fa-trash-can" disabled={value.length <= 1} onClick={() => onChange(value.filter((_, j) => j !== i))} />
        </div>
      ))}
      {value.length < 6 && (
        <Button variant="ghost" className="self-start" onClick={() => onChange([...value, ''])}><i className="fa-solid fa-plus" /> Add paragraph</Button>
      )}
    </div>
  );
}

function SlugField({ f, id, control, register, setValue, error, auto }: {
  f: Extract<FieldDef, { type: 'slug' }>; id: string; control: Control<any>; register: UseFormRegister<any>;
  setValue: UseFormSetValue<any>; error?: string; auto: boolean;
}) {
  const source = useWatch({ control, name: f.from });
  const [touched, setTouched] = useState(!auto);
  useEffect(() => {
    if (!touched && typeof source === 'string') setValue(f.name, slugify(source), { shouldDirty: true });
  }, [source, touched, f.name, setValue]);
  return (
    <Field label={f.label} hint={f.hint ?? 'Used in links. Generated from the name.'} error={error} htmlFor={id}>
      <Input id={id} aria-invalid={Boolean(error)} {...register(f.name, { onChange: () => setTouched(true) })} />
    </Field>
  );
}

function MapUrlField({ f, id, control, register, setValue, error }: {
  f: Extract<FieldDef, { type: 'mapurl' }>; id: string; control: Control<any>; register: UseFormRegister<any>;
  setValue: UseFormSetValue<any>; error?: string;
}) {
  const url: string = useWatch({ control, name: f.name }) ?? '';
  const parsed = url ? parseMapsUrl(url) : null;
  const apply = () => {
    if (parsed?.lat == null || parsed.lng == null) return;
    setValue(f.lat, String(parsed.lat), { shouldDirty: true });
    setValue(f.lng, String(parsed.lng), { shouldDirty: true });
  };
  return (
    <Field
      label={f.label}
      error={error}
      htmlFor={id}
      hint={f.hint ?? 'In Google Maps, open the shop itself and tap Share. Don\'t use a directions link.'}
    >
      <Input id={id} type="url" inputMode="url" aria-invalid={Boolean(error)} placeholder="https://maps.google.com/…" {...register(f.name)} />
      {parsed?.isDirections && (
        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900" role="alert">
          <i className="fa-solid fa-triangle-exclamation" /> This looks like a <strong>directions</strong> link. It contains your own location as the
          starting point. Use <strong>Share</strong> on the place instead.
        </p>
      )}
      {parsed?.isShortLink && parsed.lat == null && (
        <p className="text-xs text-ink-soft">Short links can't be read here. Fill in the latitude and longitude below (long-press the pin in Google Maps to copy them).</p>
      )}
      {parsed?.lat != null && parsed.lng != null && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
          Pin found: {parsed.lat}, {parsed.lng}
          <Button variant="secondary" className="min-h-9 px-3" onClick={apply}>Use these coordinates</Button>
          {parsed.isDirections && (
            <Button variant="secondary" className="min-h-9 px-3" onClick={() => { setValue(f.name, pinUrl(parsed.lat!, parsed.lng!), { shouldDirty: true }); apply(); }}>
              Replace with a pin link
            </Button>
          )}
        </div>
      )}
    </Field>
  );
}
