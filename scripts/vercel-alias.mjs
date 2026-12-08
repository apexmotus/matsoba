#!/usr/bin/env node
// Points a *.vercel.app alias at a deployment: node scripts/vercel-alias.mjs <deployment-url> <alias>
//
// Uses the REST API instead of `vercel alias set`, which looks up the token's user account and
// fails with "User not found" for team-scoped tokens.
// Env: VERCEL_TOKEN, VERCEL_ORG_ID (the team id).
const [deployment, alias] = process.argv.slice(2);
const { VERCEL_TOKEN: token, VERCEL_ORG_ID: teamId } = process.env;
if (!deployment || !alias || !token || !teamId) {
  console.error('Usage: VERCEL_TOKEN=… VERCEL_ORG_ID=… node scripts/vercel-alias.mjs <deployment-url> <alias>');
  process.exit(2);
}

const api = async (method, path, body) => {
  const res = await fetch(`https://api.vercel.com${path}${path.includes('?') ? '&' : '?'}teamId=${teamId}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${json.error?.message ?? JSON.stringify(json)}`);
  return json;
};

const host = deployment.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const { id } = await api('GET', `/v13/deployments/${host}`);
await api('POST', `/v2/deployments/${id}/aliases`, { alias });
console.log(`https://${alias} → ${host}`);
