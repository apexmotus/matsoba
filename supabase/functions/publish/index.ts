// Publish edge function (spec §8).
// POST { channel: 'preview' | 'production', note?: string, restore_from?: number }
//
// Secrets: GITHUB_DISPATCH_TOKEN (fine-grained token, Contents: read & write on the repo),
//          GITHUB_REPO (optional, defaults to apexmotus/matsoba).
// The build runs in GitHub Actions (.github/workflows/publish-content.yml).
// SUPABASE_URL / SUPABASE_ANON_KEY are provided by the platform.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkSnapshot } from '../_shared/publish-rules.js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  // 1. Act as the caller so RLS + is_admin() apply to every query below.
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return json(401, { error: 'Not signed in' });

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return json(401, { error: 'Not signed in' });
  const { data: isAdmin } = await supabase.rpc('is_admin');
  if (!isAdmin) return json(403, { error: 'Forbidden' });

  let body: { channel?: string; note?: string; restore_from?: number };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Invalid JSON body' });
  }
  const channel = body.channel;
  if (channel !== 'preview' && channel !== 'production') return json(400, { error: 'channel must be preview or production' });
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) || null : null;

  // 2. Snapshot: copy an old one, or build from the draft tables.
  let snapshot: Record<string, unknown>;
  let restoredFrom: number | null = null;
  if (body.restore_from != null) {
    const { data, error } = await supabase
      .from('publications').select('id, snapshot').eq('id', body.restore_from).maybeSingle();
    if (error || !data) return json(404, { error: 'Version not found' });
    snapshot = data.snapshot;
    restoredFrom = data.id;
  } else {
    const { data, error } = await supabase.rpc('build_snapshot');
    if (error) return json(500, { error: `Could not read content: ${error.message}` });
    snapshot = data;
  }

  // 3. Validate before triggering a build.
  const problems = checkSnapshot(snapshot);
  if (problems.length) return json(422, { error: 'Some content needs fixing before it can be published.', problems });

  // 4. Record the publication.
  const { data: pub, error: insertError } = await supabase
    .from('publications')
    .insert({ channel, snapshot, note, restored_from: restoredFrom, status: 'queued' })
    .select('id')
    .single();
  if (insertError) return json(500, { error: `Could not save the version: ${insertError.message}` });

  // 5. Trigger the GitHub Actions build for this channel.
  const ghToken = Deno.env.get('GITHUB_DISPATCH_TOKEN');
  const repo = Deno.env.get('GITHUB_REPO') ?? 'apexmotus/matsoba';
  let status: 'triggered' | 'failed' = 'failed';
  let hookError: string | null = null;
  if (!ghToken) {
    hookError = 'Publishing is not configured (GITHUB_DISPATCH_TOKEN is missing).';
  } else {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${ghToken}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'matsoba-publish',
        },
        body: JSON.stringify({ event_type: `publish-${channel}`, client_payload: { publication_id: pub.id } }),
      });
      if (res.ok) status = 'triggered';
      else hookError = `GitHub responded ${res.status}`;
    } catch (e) {
      hookError = `Could not reach GitHub: ${(e as Error).message}`;
    }
  }
  await supabase.from('publications').update({ status }).eq('id', pub.id);

  if (status === 'failed') return json(502, { error: hookError, publication_id: pub.id });

  // 6.
  return json(200, { publication_id: pub.id });
});
