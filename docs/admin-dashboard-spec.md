# Admin Dashboard — Implementation Spec

**Project:** Matšoba Floral & Gifting website
**Status:** Draft for review
**Date:** 2026-12-04

## 1. Goal

Give the owner a React dashboard, backed by Supabase, where they can:

1. Upload, replace, reorder, and remove images across the site (hero, gallery, catalog products, branding where it makes sense).
2. Edit all text on the site: headings, body copy, the "Why us" cards, the FAQ, catalog products and prices, quote form options, and business details (branches, WhatsApp number, map pins).

The public site has to stay fast, static, and SEO-friendly. Today it relies on hand-written HTML, JSON-LD, `sitemap.xml`, and `llms.txt`.

## 2. Decisions (from interview)

| Topic | Decision |
|---|---|
| How the public site gets content | **Publish → rebuild.** The admin edits drafts in Supabase and clicks **Publish**, which triggers a Vercel deploy hook. A build script renders static HTML from the published content. |
| Users | **One owner account.** No roles. Public sign-up is disabled. |
| Editable scope | Gallery and hero images, catalog products and prices, page copy and FAQ, and business details (branches, WhatsApp, JSON-LD, `llms.txt`, sitemap). |
| Devices | **Phone and laptop equally.** Fully responsive. Drag-to-reorder must work by touch. |
| Editing style | **Structured forms.** Each section has fixed fields, so the layout and SEO can't be broken. |
| Safety net | **Preview before publish** and **version history / rollback**. |
| Images | **Auto-optimise in the browser:** resize and convert to WebP before upload. |
| Location | **Same repo**, as an `/admin` app served at `matsobafloral.co.za/admin`. |

## 3. Architecture

```
┌──────────────────────┐   supabase-js (owner JWT)   ┌────────────────────────────┐
│  /admin  React SPA   │ ──────────────────────────► │ Supabase                   │
│  (Vite + TS)         │                             │  • Postgres (draft tables) │
│                      │  POST /functions/v1/publish │  • Storage: media bucket   │
│  [Preview] [Publish] │ ──────────────────────────► │  • Edge Fn: publish        │
└──────────────────────┘                             │  • publications (snapshots)│
                                                     └─────────────┬──────────────┘
                                                                   │ calls Vercel deploy hook
                                                                   ▼
                                   ┌─────────────────────────────────────────────────┐
                                   │ Vercel build: scripts/build-site.mjs            │
                                   │  1. fetch latest publication for this channel   │
                                   │  2. download referenced images → dist/media/    │
                                   │  3. render templates → dist/*.html, JSON-LD,    │
                                   │     sitemap.xml, llms.txt                       │
                                   │  4. vite build admin → dist/admin/              │
                                   └─────────────────────────────────────────────────┘
```

Key ideas:

- **The tables are the draft.** The dashboard reads and writes ordinary tables (`products`, `faqs`, and so on). Edits never reach the live site until they are published.
- **Publishing freezes a snapshot.** Publish serialises every content table into one JSON document, stores it in `publications`, and triggers a build. The build reads **only** snapshots, never the draft tables. Every live version is therefore reproducible, and rollback is "publish an old snapshot again".
- **Preview and production are two channels.** They use the same mechanism with a different deploy hook (see §8).
- **The public site keeps no runtime dependency on Supabase.** If Supabase goes down, the live site still works.

## 4. Repository layout

```
/
├─ package.json                # new: workspace root (build scripts, deps)
├─ vercel.json                 # updated: buildCommand, outputDirectory, /admin rewrite
├─ templates/                  # NEW: today's HTML turned into templates
│  ├─ layout.eta               # <head>, header, footer, WhatsApp float
│  ├─ index.eta
│  ├─ catalog.eta
│  ├─ jsonld.eta
│  ├─ sitemap.xml.eta
│  └─ llms.txt.eta
├─ static/                     # files copied as-is: assets/css, assets/js, brand icons, robots.txt, favicon …
├─ scripts/
│  ├─ build-site.mjs           # snapshot → dist/
│  └─ seed-from-html.mjs       # one-off: import current content + images into Supabase
├─ supabase/
│  ├─ migrations/*.sql
│  └─ functions/publish/index.ts
├─ admin/                      # Vite + React + TS SPA
│  ├─ index.html
│  ├─ vite.config.ts           # base: '/admin/'
│  └─ src/…
└─ docs/admin-dashboard-spec.md
```

`index.html`, `catalog/index.html`, `sitemap.xml`, and `llms.txt` stop being hand-edited. They become build output. The README's "Common edits" section gets rewritten to point at the dashboard.

## 5. Data model (Postgres)

Every table has `id uuid pk default gen_random_uuid()`, `created_at` and `updated_at timestamptz`, and RLS enabled. Ordered lists use `position int`.

### 5.1 Media

```sql
create table media (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text not null unique,      -- e.g. 'library/2026/12/<uuid>.webp'
  width         int  not null,
  height        int  not null,
  bytes         int  not null,
  alt           text not null default '',  -- required before publish (validation)
  original_name text,
  created_at    timestamptz default now(),
  deleted_at    timestamptz                -- soft delete; hidden from pickers
);
```

Storage bucket: **`media`**, private. The build reads it with the service role key. The admin displays images through short-lived signed URLs.

### 5.2 Content

| Table | Columns (besides id/position/timestamps) | Drives |
|---|---|---|
| `site_settings` (single row, `id = 1`) | `business_name`, `whatsapp_number` (digits only, e.g. `27713291054`), `email`, `opening_hours jsonb`, `logo_media_id`, `og_media_id`, `seo_title`, `seo_description` | Header/footer WhatsApp links, `main.js` constant, `<head>` meta, JSON-LD org |
| `content_blocks` | `key text pk`, `data jsonb` | Section copy. Shape per key is fixed in code (see §5.3) |
| `gallery_items` | `media_id fk`, `position` | Gallery carousel |
| `features` | `title`, `body`, `position` | "Flowers, Made With Care" cards |
| `faqs` | `question`, `answer`, `position` | FAQ section and FAQPage JSON-LD |
| `branches` | `name`, `slug`, `street`, `town`, `postal_code`, `lat numeric`, `lng numeric`, `map_url`, `position` | Location cards, quote form branch `<select>`, JSON-LD `LocalBusiness` entries, `llms.txt` |
| `products` | `slug`, `name`, `description`, `price_cents int`, `media_id fk`, `wa_message text`, `is_active bool`, `is_featured bool`, `position` | Catalog page, home "Popular Bouquets" (`is_featured`), sitemap image entries |
| `quote_options` | `label`, `value`, `position` | Quote form bouquet `<select>` (kept separate because it includes non-product items like "Sympathy Arrangement" and "Other / Not sure yet") |

### 5.3 `content_blocks` keys

Each key is validated by a zod schema shared between the admin and the build script (`admin/src/content/schemas.ts`, imported by the build):

| Key | Fields |
|---|---|
| `home.hero` | `eyebrow`, `title`, `subtitle`, `cta_label`, `image_media_id` |
| `home.story` | `eyebrow`, `title`, `paragraphs: string[]`, `image_media_id` |
| `home.gallery` | `eyebrow`, `title`, `intro` |
| `home.features` | `eyebrow`, `title` |
| `home.catalog_teaser` | `eyebrow`, `title`, `cta_label` |
| `home.faq` | `eyebrow`, `title` |
| `home.quote` | `eyebrow`, `title`, `intro`, `submit_label` |
| `catalog.hero` | `title`, `intro` |
| `footer` | `tagline`, `copyright_name` |

When the templates are converted, check that every visible string on both pages maps to exactly one field. Anything left out stays hard-coded on purpose and gets listed in the README.

### 5.4 Publications (versioning)

```sql
create type publish_channel as enum ('preview', 'production');
create type publish_status  as enum ('queued', 'triggered', 'failed');

create table publications (
  id          bigint generated always as identity primary key,
  channel     publish_channel not null,
  snapshot    jsonb not null,          -- full content (see §6)
  note        text,                    -- optional "what changed"
  restored_from bigint references publications(id),
  status      publish_status not null default 'queued',
  created_by  uuid references auth.users(id),
  created_at  timestamptz default now()
);
create index on publications (channel, id desc);
```

The build always uses `select snapshot from publications where channel = $1 order by id desc limit 1`.

### 5.5 Auth and RLS

- Supabase Auth with email and password. **Disable sign-ups.** Create the owner user manually.
- `admins(user_id uuid pk references auth.users)` plus a `is_admin()` SQL function (`security definer`, `stable`).
- Every content table, `media`, and `publications` gets one policy: `for all to authenticated using (is_admin()) with check (is_admin())`.
- `anon` gets **no** access. The public site never talks to Supabase.
- Storage `media` bucket policies: insert, update, delete, and select only when `is_admin()`.
- The build uses `SUPABASE_SERVICE_ROLE_KEY`, stored only in Vercel's build environment and never exposed to the client.

## 6. Snapshot format

The `publish` edge function produces this. The build consumes it.

```jsonc
{
  "version": 1,
  "settings": { ... site_settings row ... },
  "blocks":   { "home.hero": {...}, ... },
  "gallery":  [ { "media": MediaRef } ],
  "features": [ {...} ],
  "faqs":     [ {...} ],
  "branches": [ {...} ],
  "products": [ { ..., "media": MediaRef } ],      // only is_active = true
  "quoteOptions": [ {...} ],
  "media": { "<media_id>": { "path": "...", "width": 1100, "height": 1375, "alt": "..." } }
}
```

All `*_media_id` references resolve through the `media` map, which contains only the images actually used. Lists are pre-sorted by `position`.

## 7. Build script (`scripts/build-site.mjs`)

Runs on Vercel as `buildCommand: "npm run build"`, which runs `node scripts/build-site.mjs && npm --prefix admin run build`.

1. Read `CONTENT_CHANNEL`. Vercel sets it to `production` in the Production environment and `preview` in the Preview environment.
2. Fetch the latest snapshot for that channel with the service role key. If none exists (for example, a fresh clone), **fail the build** with a clear message. Never deploy an empty site.
3. Validate the snapshot with the shared zod schemas and fail loudly on any error.
4. For each entry in `snapshot.media`, download it from Storage to `dist/media/<media_id>.webp`. The filename is content-addressed by id, so it stays compatible with the existing immutable cache header. Add `/media/(.*)` to the long-cache rule in `vercel.json`.
5. Render the Eta templates (escaping on by default) to:
   - `dist/index.html`, `dist/catalog/index.html`
   - JSON-LD inside `<head>`: Organization plus one `Florist`/`LocalBusiness` per branch, plus `FAQPage`
   - `dist/sitemap.xml` with image entries for gallery, hero, and products
   - `dist/llms.txt`
   - `<meta name="robots" content="noindex">` on every page when `CONTENT_CHANNEL=preview`
6. Inject the WhatsApp number into the JS through a generated `dist/assets/js/config.js` (`window.MATSOBA = { whatsapp: "27…" }`). `main.js` reads it instead of its hard-coded `WHATSAPP_NUMBER`.
7. Copy `static/` to `dist/`.
8. Every `<img>` gets `width`/`height` from the media record. Today's `loading`/`fetchpriority` choices are kept (eager for the hero, lazy elsewhere).

`vercel.json` additions:

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [{ "source": "/admin/(.*)", "destination": "/admin/index.html" }]
}
```

`robots.txt` gets `Disallow: /admin`.

## 8. Publish, preview, rollback

### Edge function `publish` (Supabase, Deno)

`POST { channel: 'preview' | 'production', note?: string, restore_from?: number }`

1. Verify the caller's JWT and check `is_admin()`. Otherwise return 403.
2. If `restore_from` is set, copy that publication's snapshot. Otherwise build a snapshot from the draft tables in one transaction (SQL function `build_snapshot()` returning jsonb).
3. **Validate before triggering:** every used media item has non-empty `alt`, every product has a price and an image, and the WhatsApp number matches `^27\d{9}$`. Return a 422 with a list of problems the dashboard can show.
4. Insert the `publications` row.
5. `POST` to the deploy hook for the channel. The secrets `VERCEL_HOOK_PRODUCTION` and `VERCEL_HOOK_PREVIEW` live in the edge function's secrets. Set `status` to `triggered` or `failed`.
6. Return `{ publication_id }`.

### Preview

- Create a long-lived git branch `content-preview`, kept equal to `main`. The preview deploy hook targets that branch. In Vercel, set the Preview environment's `CONTENT_CHANNEL=preview`.
- Its stable URL is the branch alias (`matsoba-git-content-preview-<team>.vercel.app`). The dashboard's **Preview** button publishes to the preview channel and opens that URL. Preview builds carry `noindex`.
- Default: protect the preview URL with Vercel Deployment Protection, or rely on `noindex` if the plan doesn't include it. **Open question, see §13.**

### Rollback

The **History** screen lists `publications` for production with date, note, and a "Restore" button. Restore calls `publish` with `restore_from`. This creates a new publication, so history is append-only. A second action, "Load into draft", writes an old snapshot back into the draft tables so it can be edited.

### Deploy status

v1: after Publish, the dashboard shows "Publishing… live in about a minute" and the time of the last publish. v2 (optional): a Vercel webhook (`deployment.succeeded` / `deployment.error`) calls a second edge function that updates `publications.status`, and the dashboard shows Live or Failed.

## 9. Admin app

**Stack:** Vite, React 18, TypeScript, React Router, TanStack Query, `@supabase/supabase-js` v2, react-hook-form with zod, `@dnd-kit/core` and `@dnd-kit/sortable` (pointer, touch, and keyboard sensors), Tailwind CSS using the site's colour tokens from `style.css`.

**Env (public, build-time):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key).

### 9.1 Screens

| Route | Purpose |
|---|---|
| `/admin/login` | Email and password, plus "forgot password" (Supabase reset email) |
| `/admin` | Home: "You have unpublished changes" banner, **Preview** and **Publish** buttons, last published time, shortcuts to each section |
| `/admin/media` | Media library: grid, upload (multi-file, drag-drop, or camera roll), edit alt text, see where each image is used, delete |
| `/admin/gallery` | Sortable grid of gallery images. Add from library or upload, drag to reorder, remove from gallery (the image stays in the library) |
| `/admin/home` | One form card per `home.*` block, with image pickers for hero and story |
| `/admin/features` | Sortable list editor |
| `/admin/faq` | Sortable list editor (question, answer) |
| `/admin/catalog` | Sortable product list. Product form: name, slug (auto-generated), description, price (rand input, stored in cents), image, WhatsApp message (prefilled template), active, featured |
| `/admin/quote-options` | Sortable list editor |
| `/admin/business` | Settings plus a sortable branches editor. A map-pin helper parses a Google Maps share link into lat/lng and warns when it detects a **directions** link (see README) |
| `/admin/history` | Production publications: restore, or load into draft |

### 9.2 Shared components

- `ImagePicker`: opens the library in a modal. Tabs: "Library" and "Upload new". Returns a `media_id`.
- `SortableList<T>`: built on dnd-kit with drag handles big enough for touch (at least 44 px). Also shows ▲/▼ buttons as an accessible fallback. On drop it optimistically reorders, then calls `rpc('reorder', { tbl, ids })`.
- `DirtyGuard`: warns before navigating away from an unsaved form.
- Toasts for save, error, and publish.

### 9.3 Unpublished-changes detection

A `content_changed_at` timestamp is bumped by a trigger on every content table and on `media`. When it is later than the newest production publication's `created_at`, the banner shows.

### 9.4 Reorder RPC

```sql
create function reorder(tbl text, ids uuid[]) returns void
language plpgsql security invoker as $$
begin
  if tbl not in ('gallery_items','features','faqs','branches','products','quote_options') then
    raise exception 'bad table';
  end if;
  execute format(
    'update %I t set position = x.ord from unnest($1) with ordinality as x(id, ord) where t.id = x.id',
    tbl) using ids;
end $$;
```

## 10. Image pipeline (in browser)

1. The user selects files. Accept `image/*`. iOS converts HEIC to JPEG on selection.
2. Decode with `createImageBitmap` (honour EXIF orientation with `imageOrientation: 'from-image'`).
3. Resize so the longest side is **1100 px**, or **1920 px** for images picked as hero or OG. Never upscale.
4. Encode with `canvas.toBlob('image/webp', 0.8)`. **Safari fallback:** if the result isn't `image/webp` (older Safari), retry as `image/jpeg` at 0.82 and store `.jpg`. The build handles both extensions.
5. Upload to `media/library/YYYY/MM/<uuid>.<ext>` and insert the `media` row with width, height, and bytes.
6. Prompt for alt text right away. Publish validation also requires it.
7. Show per-file progress. Uploads run in parallel, at most 3 at a time.

Brand icons (favicon, apple-touch, 192/512) **stay in `static/`** and are not editable in v1. They need exact sizes and transparency.

### Deleting

- **Remove from gallery or product:** unlinks only.
- **Delete from library:** blocked while the image is referenced. The dialog lists where it's used. Otherwise it sets `deleted_at` (soft delete). Old snapshots can still reference it, so **storage objects are never removed while any publication references them.** A monthly cleanup can delete objects that are soft-deleted and unreferenced. This is optional.

## 11. Migration (one-off)

`scripts/seed-from-html.mjs`:

1. Parses the current `index.html` and `catalog/index.html` with `node-html-parser`. Extracts copy into `content_blocks`, plus features, FAQs, branches (and the JSON-LD geo), products and prices, and quote options.
2. Uploads every image in `assets/img/gallery`, `assets/img/catalog`, and the hero to Storage. Creates `media` rows using alt text from `manifest.json` or the `<img alt>`.
3. Creates the first production publication.
4. **Acceptance check:** `CONTENT_CHANNEL=production npm run build`, then diff `dist/index.html` against the current `index.html` (after normalising whitespace). Expected differences are image URLs only.

After that, remove the content images from git (keep them in a backup branch or tag) and move CSS, JS, and brand files into `static/`.

## 12. Delivery phases

| Phase | Scope | Done when |
|---|---|---|
| **0. Foundations** | Supabase project, migrations, RLS, owner user, `package.json`, templates converted, build script, seed script | The live site is built from Supabase and is visually identical, with JSON-LD, sitemap, and `llms.txt` unchanged apart from image URLs |
| **1. Admin shell and media** | Login, layout, media library, image pipeline, gallery reorder | The owner can upload a phone photo, reorder the gallery, and see it in the database |
| **2. Publishing** | `publish` edge function, deploy hooks, preview branch, History and restore | Publish puts the gallery change on the live site within about 2 minutes. Preview works and is `noindex`. Restore brings back the previous version |
| **3. Content editors** | Home blocks, features, FAQ, catalog, quote options, business and branches | Every visible string and price on both pages can be edited and published |
| **4. Polish** | Unpublished-changes banner, deploy status webhook, dirty-form guard, README rewrite | Owner walkthrough passes on an iPhone and a laptop |

## 13. Open questions (defaults assumed)

1. **Supabase project:** reuse an existing one or create a new one? *Default: create `matsoba` (free tier) in the nearest region (e.g. eu-west / af-south if available).*
2. **Owner login email:** which address? *Default: set it during phase 0.*
3. **Vercel plan:** is Deployment Protection for the preview URL and account webhooks for deploy status available on your plan? *Default: `noindex` only for preview, and the v1 "about a minute" message instead of live status.*
4. **Admin URL:** `/admin` on the main domain, or `admin.matsobafloral.co.za`? *Default: `/admin`.*
5. **Content images in git:** delete them after migration (Supabase becomes the source of truth) or keep them as a backup? *Default: move to a `pre-cms` tag and remove from `main`.*
6. **Prices:** always whole rands, or are cents needed? *Default: store cents, show whole rands when `cents % 100 = 0`.*

## 14. Risks

| Risk | Mitigation |
|---|---|
| A bad publish breaks the live site | The snapshot is validated in the edge function **and** in the build. A failed Vercel build leaves the previous deployment live. One-click restore |
| Service role key leaks | It exists only in the Vercel build env and edge function secrets, never in `VITE_*`. Anon has zero table access |
| Pushes to `main` also trigger builds | Harmless, since builds always read the latest snapshot for their channel |
| Large phone photos fail on slow mobile data | Images are shrunk to about 150 KB **before** upload. Uploads can be retried individually |
| Supabase is unavailable during a build | The build fails and the current site stays live. The public site never depends on Supabase at runtime |
