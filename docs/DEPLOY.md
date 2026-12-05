# Deploying

Two kinds of change reach the site, on two paths:

```
Code (push to main)
  deploy.yml:  DEV (auto) ─▶ smoke test ─▶ UAT (approval) ─▶ PROD (approval) ─▶ moves the `prod` tag

Content (dashboard Publish / Preview)
  Supabase `publish` function ─▶ repository_dispatch ─▶ publish-content.yml
     production: rebuild the `prod` tag with the new content ─▶ matsobafloral.co.za (no approval)
     preview:    rebuild the `prod` tag with the draft content ─▶ matsoba-floral-preview.vercel.app
```

- **GitHub Actions owns every deploy**, through the Vercel CLI. The Vercel Git integration is disconnected, and `vercel.json` sets `git.deploymentEnabled: false` as a second guard.
- **UAT is not a rebuild.** It points a second alias at the exact DEV deployment. PROD rebuilds, because the DEV build is marked `noindex` (`SITE_NOINDEX=1`).
- **Content publishes build the code at the `prod` tag**, not `main`, so code that is still waiting for approval never goes live through the dashboard.
- `deploy-prod` and the production publish share the `production-site` concurrency group, so they never deploy over each other.
- All stages use the same Supabase project. DEV and UAT show the live published content, and their `/admin` edits the real drafts.

| Stage | URL |
|---|---|
| DEV | https://matsoba-floral-dev.vercel.app |
| UAT | https://matsoba-floral-uat.vercel.app |
| PROD | https://matsobafloral.co.za |
| Content preview | https://matsoba-floral-preview.vercel.app |

## Configuration

All values live in GitHub (**Settings → Secrets and variables → Actions**), at repository level. Keep the Vercel project's own environment variables empty.

| Name | Kind | Value |
|---|---|---|
| `VERCEL_TOKEN` | secret | vercel.com → Account Settings → Tokens (scope: the apex-motus team) |
| `VERCEL_ORG_ID` | secret | `team_qeR3G5NiUqVlJZHl8YKwqReu` |
| `VERCEL_PROJECT_ID` | secret | `prj_m2vAVHtxwyFcZ8OAdANoZokGCYTI` (matsoba-floral) |
| `SUPABASE_SERVICE_ROLE_KEY` | secret | Supabase → Project Settings → API keys → secret key |
| `SUPABASE_URL` | variable | `https://pwtwmrxwsmsgqnmjvyqe.supabase.co` |
| `VITE_SUPABASE_URL` | variable | `https://pwtwmrxwsmsgqnmjvyqe.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | variable | the publishable key (`sb_publishable_…`) |
| `VITE_PREVIEW_URL` | variable | `https://matsoba-floral-preview.vercel.app` |

The `publish` edge function's secrets (Supabase → Edge Functions → Secrets):

| Name | Value |
|---|---|
| `GITHUB_DISPATCH_TOKEN` | Fine-grained GitHub token. Resource owner: apexmotus, repository: `apexmotus/matsoba` only, permission **Contents: Read and write**. Set an expiry and a reminder to renew it, because publishing fails once it expires. |
| `GITHUB_REPO` | Optional. Defaults to `apexmotus/matsoba`. |

**GitHub environments** (Settings → Environments):

- `dev` and `content-preview` have no protection.
- `uat` and `production` have required reviewers and are limited to the `main` branch.

**Vercel project** `matsoba-floral`:

- Git integration disconnected.
- Deployment Protection → Vercel Authentication **off**. If it's on, the DEV, UAT and preview aliases redirect to a Vercel login, and the smoke test fails.

## Releasing code

1. Merge a PR into `main`. CI (`lint-and-build`) must pass first: it type-checks, builds, and runs the smoke test against the build.
2. **Deploy** runs. DEV is deployed and smoke-tested automatically.
3. Check https://matsoba-floral-dev.vercel.app. Then go to **Actions → the run → Review deployments**, tick `uat`, and approve.
4. Check UAT, then approve `production` the same way. The live site updates, and the `prod` tag moves to that commit.

Run the smoke test yourself at any time: `npm run smoke -- https://matsobafloral.co.za`.

## Rollback

- **Fastest:** Vercel → matsoba-floral → Deployments → an earlier production deployment → **Promote to Production**. It's instant, but the next content publish rebuilds from the `prod` tag. To make the rollback stick, revert the commit on `main` and release it.
- **Reproducible:** revert on `main` and release through the pipeline.
- **Content only:** use the dashboard's **History → Restore**.

## If something fails

| Symptom | Cause and fix |
|---|---|
| "Missing repo secrets/variables" in `deploy-dev` | Add the values in the table above. |
| The dashboard says "Publishing is not configured" or "GitHub responded 401/403/404" | `GITHUB_DISPATCH_TOKEN` is missing, expired, or lacks Contents write. |
| The publish run fails at checkout with `prod` not found | No code release has reached PROD yet. Approve one, or create the tag: `git tag prod <sha> && git push origin prod`. |
| DEV, UAT or preview redirects to vercel.com/login | Vercel Deployment Protection is on. Turn it off (see above). |
| Production updated on a push without approval | The Vercel Git integration is still connected. Disconnect it. |
