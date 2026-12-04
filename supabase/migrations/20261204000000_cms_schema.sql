-- Matšoba CMS: draft content tables, media library, publications, auth/RLS.
-- See docs/admin-dashboard-spec.md §5.

-- ───────────────────────── Helpers ─────────────────────────

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
-- No policies: the admins list is only readable through is_admin().

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- One row that records when draft content last changed (unpublished-changes banner).
create table public.content_state (
  id         int primary key default 1 check (id = 1),
  changed_at timestamptz not null default now()
);
insert into public.content_state default values;
alter table public.content_state enable row level security;
create policy admin_read on public.content_state for select to authenticated using (public.is_admin());

create function public.touch_content() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.content_state set changed_at = now() where id = 1;
  return null;
end $$;

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ───────────────────────── Media ─────────────────────────

create table public.media (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text not null unique,
  width         int  not null check (width > 0),
  height        int  not null check (height > 0),
  bytes         int  not null check (bytes >= 0),
  alt           text not null default '',
  original_name text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- ───────────────────────── Content ─────────────────────────

create table public.site_settings (
  id                      int primary key default 1 check (id = 1),
  business_name           text not null,
  alt_names               text[] not null default '{}',
  whatsapp_number         text not null check (whatsapp_number ~ '^\d+$'),
  email                   text,
  opening_hours           jsonb,
  org_description         text not null default '',
  knows_about             text[] not null default '{}',
  og_media_id             uuid references public.media (id),
  seo_title               text not null,
  seo_description         text not null,
  og_title                text not null,
  og_description          text not null,
  twitter_description     text not null,
  catalog_seo_title       text not null,
  catalog_seo_description text not null,
  catalog_og_description  text not null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create table public.content_blocks (
  key        text primary key,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.gallery_items (
  id         uuid primary key default gen_random_uuid(),
  media_id   uuid not null references public.media (id),
  caption    text not null default '',
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.features (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null default '',
  icon       text not null default 'fa-solid fa-leaf',
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.faqs (
  id         uuid primary key default gen_random_uuid(),
  question   text not null,
  answer     text not null,
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.branches (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  street       text not null default '',
  town         text not null,
  postal_code  text not null default '',
  region       text not null default 'Limpopo',
  address_note text not null default '',   -- e.g. municipality, shown when there is no postal code
  lat          numeric,
  lng          numeric,
  map_url      text not null default '',
  extra_areas  text[] not null default '{}', -- extra places served (JSON-LD areaServed)
  position     int  not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.products (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name         text not null,
  description  text not null default '',
  teaser_text  text not null default '',   -- shorter copy for the home page "Popular Bouquets"
  price_cents  int  check (price_cents >= 0),
  media_id     uuid references public.media (id),
  wa_message   text not null default '',   -- optional custom WhatsApp order message
  is_active    boolean not null default true,
  is_featured  boolean not null default false,
  position     int  not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.quote_options (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  value      text not null check (value ~ '^[a-z0-9-]+$'),
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.gallery_items (media_id);
create index on public.products (media_id);
create index on public.site_settings (og_media_id);

-- ───────────────────────── Publications ─────────────────────────

create type public.publish_channel as enum ('preview', 'production');
create type public.publish_status  as enum ('queued', 'triggered', 'failed');

create table public.publications (
  id            bigint generated always as identity primary key,
  channel       public.publish_channel not null,
  snapshot      jsonb not null,
  note          text,
  restored_from bigint references public.publications (id),
  status        public.publish_status not null default 'queued',
  created_by    uuid references auth.users (id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index on public.publications (channel, id desc);
create index on public.publications (restored_from);
create index on public.publications (created_by);

-- ───────────────────────── Triggers + RLS ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['media','site_settings','content_blocks','gallery_items','features','faqs','branches','products','quote_options'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
    execute format('create trigger touch_content after insert or update or delete on public.%I for each statement execute function public.touch_content()', t);
  end loop;

  foreach t in array array['media','site_settings','content_blocks','gallery_items','features','faqs','branches','products','quote_options','publications'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon;

-- Where each media item is used (blocks delete-from-library while referenced).
create view public.media_usage with (security_invoker = true) as
  select media_id, 'gallery' as kind, coalesce(nullif(caption, ''), 'Gallery image') as label from public.gallery_items
  union all
  select media_id, 'product', name from public.products where media_id is not null
  union all
  select og_media_id, 'settings', 'Social share image' from public.site_settings where og_media_id is not null
  union all
  select nullif(data ->> 'image_media_id', '')::uuid, 'block', key from public.content_blocks
   where nullif(data ->> 'image_media_id', '') is not null;
revoke all on public.media_usage from anon;

-- ───────────────────────── RPCs ─────────────────────────

create function public.reorder(tbl text, ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if tbl not in ('gallery_items', 'features', 'faqs', 'branches', 'products', 'quote_options') then
    raise exception 'bad table';
  end if;
  execute format(
    'update public.%I t set position = x.ord from unnest($1) with ordinality as x(id, ord) where t.id = x.id',
    tbl) using ids;
end $$;

-- Serialises the draft tables into one snapshot document (§6).
create function public.build_snapshot() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  s    jsonb;
  used uuid[];
  drop_cols text[] := array['created_at', 'updated_at', 'position'];
begin
  select jsonb_build_object(
    'version',  1,
    'settings', (select to_jsonb(x) - array['id', 'created_at', 'updated_at'] from public.site_settings x where id = 1),
    'blocks',   coalesce((select jsonb_object_agg(key, data) from public.content_blocks), '{}'),
    'gallery',  coalesce((select jsonb_agg(to_jsonb(x) - drop_cols order by position, created_at) from public.gallery_items x), '[]'),
    'features', coalesce((select jsonb_agg(to_jsonb(x) - drop_cols order by position, created_at) from public.features x), '[]'),
    'faqs',     coalesce((select jsonb_agg(to_jsonb(x) - drop_cols order by position, created_at) from public.faqs x), '[]'),
    'branches', coalesce((select jsonb_agg(to_jsonb(x) - drop_cols order by position, created_at) from public.branches x), '[]'),
    'products', coalesce((select jsonb_agg(to_jsonb(x) - drop_cols order by position, created_at) from public.products x where is_active), '[]'),
    'quoteOptions', coalesce((select jsonb_agg(to_jsonb(x) - drop_cols order by position, created_at) from public.quote_options x), '[]')
  ) into s;

  select coalesce(array_agg(distinct v), '{}') into used from (
    select nullif(s -> 'settings' ->> 'og_media_id', '')::uuid
    union all
    select nullif(value ->> 'image_media_id', '')::uuid from jsonb_each(s -> 'blocks')
    union all
    select (e ->> 'media_id')::uuid from jsonb_array_elements(s -> 'gallery') e
    union all
    select nullif(e ->> 'media_id', '')::uuid from jsonb_array_elements(s -> 'products') e
  ) t(v) where v is not null;

  return s || jsonb_build_object('media', coalesce((
    select jsonb_object_agg(id, jsonb_build_object(
      'path', storage_path, 'width', width, 'height', height, 'alt', alt, 'deleted', deleted_at is not null))
    from public.media where id = any (used)), '{}'));
end $$;

-- "Load into draft": writes an old snapshot back into the draft tables (§8 Rollback).
create function public.load_snapshot_into_draft(publication_id bigint) returns void
language plpgsql security invoker set search_path = '' as $$
declare s jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select snapshot into s from public.publications where id = publication_id;
  if s is null then raise exception 'publication % not found', publication_id; end if;

  -- Bring back any images the snapshot uses that were since removed from the library.
  update public.media set deleted_at = null
   where deleted_at is not null and id::text in (select jsonb_object_keys(s -> 'media'));

  update public.site_settings x set (business_name, alt_names, whatsapp_number, email, opening_hours, org_description,
      knows_about, og_media_id, seo_title, seo_description, og_title, og_description, twitter_description,
      catalog_seo_title, catalog_seo_description, catalog_og_description)
    = (select r.business_name, r.alt_names, r.whatsapp_number, r.email, r.opening_hours, r.org_description,
      r.knows_about, r.og_media_id, r.seo_title, r.seo_description, r.og_title, r.og_description, r.twitter_description,
      r.catalog_seo_title, r.catalog_seo_description, r.catalog_og_description
       from jsonb_populate_record(null::public.site_settings, s -> 'settings') r)
   where x.id = 1;

  delete from public.content_blocks;
  insert into public.content_blocks (key, data) select key, value from jsonb_each(s -> 'blocks');

  delete from public.gallery_items;
  insert into public.gallery_items (id, media_id, caption, position)
    select r.id, r.media_id, r.caption, o from jsonb_populate_recordset(null::public.gallery_items, s -> 'gallery') with ordinality as r(id, media_id, caption, position, created_at, updated_at, o);

  delete from public.features;
  insert into public.features (id, title, body, icon, position)
    select r.id, r.title, r.body, r.icon, o from jsonb_populate_recordset(null::public.features, s -> 'features') with ordinality as r(id, title, body, icon, position, created_at, updated_at, o);

  delete from public.faqs;
  insert into public.faqs (id, question, answer, position)
    select r.id, r.question, r.answer, o from jsonb_populate_recordset(null::public.faqs, s -> 'faqs') with ordinality as r(id, question, answer, position, created_at, updated_at, o);

  delete from public.branches;
  insert into public.branches (id, name, slug, street, town, postal_code, region, address_note, lat, lng, map_url, extra_areas, position)
    select r.id, r.name, r.slug, r.street, r.town, r.postal_code, r.region, r.address_note, r.lat, r.lng, r.map_url, coalesce(r.extra_areas, '{}'), o
      from jsonb_populate_recordset(null::public.branches, s -> 'branches') with ordinality as r(id, name, slug, street, town, postal_code, region, address_note, lat, lng, map_url, extra_areas, position, created_at, updated_at, o);

  -- Snapshots only hold active products: replace those, keep inactive drafts that don't clash.
  delete from public.products
   where is_active
      or slug in (select e ->> 'slug' from jsonb_array_elements(s -> 'products') e)
      or id::text in (select e ->> 'id' from jsonb_array_elements(s -> 'products') e);
  insert into public.products (id, slug, name, description, teaser_text, price_cents, media_id, wa_message, is_active, is_featured, position)
    select r.id, r.slug, r.name, r.description, r.teaser_text, r.price_cents, r.media_id, r.wa_message, true, r.is_featured, o
      from jsonb_populate_recordset(null::public.products, s -> 'products') with ordinality as r(id, slug, name, description, teaser_text, price_cents, media_id, wa_message, is_active, is_featured, position, created_at, updated_at, o);

  delete from public.quote_options;
  insert into public.quote_options (id, label, value, position)
    select r.id, r.label, r.value, o from jsonb_populate_recordset(null::public.quote_options, s -> 'quoteOptions') with ordinality as r(id, label, value, position, created_at, updated_at, o);
end $$;

revoke execute on function public.reorder(text, uuid[]), public.build_snapshot(), public.load_snapshot_into_draft(bigint),
  public.touch_content(), public.set_updated_at() from public, anon;
grant execute on function public.reorder(text, uuid[]), public.build_snapshot(), public.load_snapshot_into_draft(bigint) to authenticated;

-- ───────────────────────── Storage ─────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 10485760, array['image/webp', 'image/jpeg', 'image/png']);

create policy media_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_admin());
create policy media_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
create policy media_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin()) with check (bucket_id = 'media' and public.is_admin());
create policy media_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());
