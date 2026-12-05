# Matšoba Floral & Gifting

Website for **Matšoba Floral & Gifting**, a florist with three branches in Limpopo: Lebowakgomo, Burgersfort and Ga-Nkwana.

Live site: https://matsobafloral.co.za · Dashboard: https://matsobafloral.co.za/admin

The public site is static HTML, CSS and JavaScript, generated at build time. Its text, photos, prices and business details are edited in a **dashboard** (`/admin`), stored in **Supabase**, and published to the site by a **GitHub Actions** build deployed to **Vercel**. Customers still order and request quotes through WhatsApp. The public site makes no calls to Supabase, so it keeps working if Supabase is down.

The full design is in [`docs/admin-dashboard-spec.md`](docs/admin-dashboard-spec.md).

## How content gets to the site

```
Dashboard (React, /admin) ──save──► Supabase draft tables + Storage "media" bucket
        │
        └─Preview / Publish──► edge function "publish"
                                 1. builds a snapshot of all content (build_snapshot())
                                 2. checks it (alt text, prices, WhatsApp number…)
                                 3. stores it in `publications`
                                 4. dispatches the "Publish content" GitHub workflow
                                        │
                                        ▼
                     GitHub Actions (code at the `prod` tag) → vercel build:
                       scripts/build-site.mjs
                       latest snapshot for the channel → templates/*.eta
                       → dist/index.html, dist/catalog/index.html, JSON-LD,
                         sitemap.xml, llms.txt, dist/media/<id>.webp
                     then the admin app is built into dist/admin/
```

- **Saving** in the dashboard only changes drafts. The live site changes only when you press **Publish**.
- **Preview** builds the current drafts to https://matsoba-floral-preview.vercel.app. That build is marked `noindex`.
- Code changes are released separately, through DEV → UAT → PROD with approvals. See [`docs/DEPLOY.md`](docs/DEPLOY.md).
- **History** lists every version that was published. **Restore** republishes an old version. **Load into drafts** copies an old version into the dashboard so you can edit it.

## Editing the site (owner)

Sign in at `/admin` and use the menu:

| Screen | What it edits |
|---|---|
| Photo library | Upload photos (resized and converted to WebP in the browser) and write their descriptions (alt text). |
| Gallery | Which photos appear in the portfolio carousel, their order and their captions. |
| Page text | Every heading, paragraph and button on the home and catalog pages, the footer, and the AI summary (`llms.txt`). |
| Why choose us | The cards in "Flowers, Made With Care". |
| FAQ | Questions and answers. They are also added to Google's FAQ structured data automatically. |
| Catalog & prices | Bouquets, prices, photos, and which ones appear on the home page. |
| Quote form | The "Bouquet style" options. |
| Business & branches | WhatsApp number, branch addresses and map pins, and Google and social-sharing text. |
| History | Published versions: restore one, or load it back into the drafts. |

Drag handles work with a mouse or a finger. Each list also has ▲/▼ buttons.

**Map links:** paste the Google Maps link for the shop itself, using **Share** on the place. The dashboard warns you if you paste a **directions** link, because those have your own location built in as the starting point. It also reads the pin's latitude and longitude from the link.

### What is still hard-coded

These need a code change, in `templates/` or `static/`:

- Navigation labels, quote form field labels ("Number of stems", "Your name"…) and the "Not sure" branch option.
- The logo, favicons and app icons in `static/assets/img/brand/`. They need exact sizes and transparency.
- The default social share image `og-image.jpg`. You can override it in Business details → Share image.
- Colours and layout in `static/assets/css/style.css`, and site behaviour in `static/assets/js/main.js`.
- Opening hours. There is a column for them, but they aren't shown or edited yet.

## Project structure

```
templates/            Eta templates: layout, home, catalog, sitemap.xml, llms.txt
static/               Copied into dist/ unchanged: CSS, JS, brand icons, robots.txt, favicon, manifest
scripts/
  build-site.mjs      Snapshot → dist/ (Vercel build step)
  lib/jsonld.mjs      schema.org JSON-LD for both pages
  seed-from-html.mjs  One-off import of legacy/ into Supabase
  compare-legacy.mjs  Compares dist/ with the hand-written pages in legacy/
  create-owner.mjs    Invites the dashboard owner
  smoke.mjs           Read-only Playwright checks of a deployed site (npm run smoke -- <url>)
.github/workflows/    ci.yml (PRs), deploy.yml (code releases), publish-content.yml (dashboard publishes)
shared/schema.mjs     Content schemas (zod) + price/phone helpers, shared by admin and build
supabase/
  migrations/         Database schema, RLS, RPCs, storage bucket
  functions/publish/  Publish edge function
  functions/_shared/publish-rules.js   Publish checks, shared by edge function, build and admin
admin/                Dashboard (Vite + React + TypeScript + Tailwind)
legacy/               The last hand-written version of the pages (reference for the import)
```

## Local development

Requires Node 22 or later.

```bash
npm install
cp .env.example .env          # add SUPABASE_SERVICE_ROLE_KEY (Supabase → Project Settings → API keys → secret)
npm run build:site            # renders dist/ from the latest production snapshot
npm run serve                 # http://localhost:8080
CONTENT_CHANNEL=preview npm run build:site   # build from the latest preview snapshot instead

npm run dev:admin             # dashboard at http://localhost:5174/admin (uses admin/.env)
```

`admin/.env` holds only public values: the Supabase URL, the publishable key and the preview URL. **Never put the secret / service role key in a `VITE_*` variable.**

## Setup (one-off)

Supabase project: **matsoba** (`pwtwmrxwsmsgqnmjvyqe`, eu-west-1). The migrations in `supabase/migrations/` have already been applied, and the `publish` function is deployed.

1. **Supabase Auth:** in Authentication → Sign In / Providers, turn off **Allow new users to sign up**. In Authentication → URL Configuration, set the Site URL to `https://matsobafloral.co.za/admin` and add `https://matsobafloral.co.za/admin/**`, `https://matsoba-floral-*.vercel.app/admin/**` and `http://localhost:5174/admin/**` to the redirect URLs.
2. **Import the current site:** `npm run seed`. This uploads the gallery, catalog and hero photos, fills every table, and creates the first production and preview publications. Then run `npm run build:site && npm run check:legacy` to compare the generated pages with `legacy/`.
3. **Owner account:** `npm run create-owner -- owner@example.com`. The owner gets an email to set a password.
4. **Deployments:** GitHub secrets and variables, approval environments, Vercel project settings and the `publish` function's secrets are described in [`docs/DEPLOY.md`](docs/DEPLOY.md).

Redeploy the edge function after changing it, or after changing `publish-rules.js`: `supabase functions deploy publish --project-ref pwtwmrxwsmsgqnmjvyqe`.

## SEO and AI search

The build generates all of these from the same content, so they can't drift apart:

1. Visible page text.
2. JSON-LD on the home page: the business, one `Florist` per branch (address, geo, map link), the price range calculated from the catalog, and `FAQPage` built from the FAQ.
3. JSON-LD on the catalog page: one `Product` with an `Offer` per active bouquet.
4. `llms.txt`: the summary, branches, prices and how to order.
5. `sitemap.xml`: `lastmod` is the publish date, and it includes image entries.

Preview builds get `noindex` and a `Disallow: /` robots.txt. `/admin` is disallowed in `robots.txt` and served with `X-Robots-Tag: noindex`.

After a big change, check the live site with Google's [Rich Results Test](https://search.google.com/test/rich-results).

Things outside the code that help ranking:
- Verify the site in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters), and submit `https://matsobafloral.co.za/sitemap.xml`. Bing also feeds ChatGPT search and Copilot.
- Create Google Business Profiles for Burgersfort and Ga-Nkwana. Only Lebowakgomo has one so far.

## Deployment notes

Hosted on Vercel (project `matsoba-floral`), deployed only by GitHub Actions; see [`docs/DEPLOY.md`](docs/DEPLOY.md). The source is at [apexmotus/matsoba](https://github.com/apexmotus/matsoba). `vercel.json` sets the build (`npm run build` → `dist/`), clean URLs, the `/admin` SPA rewrite, and a one-year immutable cache on `/assets`, `/media` and `/admin/assets`.

- Photos are served from `/media/<id>.webp`. A replaced photo gets a new id, so the cache is never stale.
- CSS and JS get a `?v=<hash>` cache-buster from the build. You can edit `style.css` and `main.js` in place.
- Brand images in `/assets` are still cached forever, so give a changed brand image a new file name.

**Analytics:** Vercel Web Analytics loads from `/_vercel/insights/script.js` (in `templates/layout.eta`). View it in the Vercel dashboard under **Analytics**.
