#!/usr/bin/env node
// Creates (or promotes) the single owner account for the admin dashboard (spec §5.5).
//
//   npm run create-owner -- owner@example.com
//
// Supabase emails the owner an invite link to set a password. Sign-ups stay disabled.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_URL (defaults to the live /admin).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no local .env */ }

const email = process.argv[2];
if (!email || !email.includes('@')) {
  console.error('Usage: npm run create-owner -- owner@example.com');
  process.exit(1);
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
const adminUrl = process.env.ADMIN_URL || 'https://matsobafloral.co.za/admin';
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let userId;
const { data: invited, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${adminUrl}/set-password` });
if (invited?.user) {
  userId = invited.user.id;
  console.log(`Invite email sent to ${email}.`);
} else {
  // Already registered: look the user up instead.
  const { data: list, error: listError } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  userId = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  if (!userId) {
    console.error(`Could not invite ${email}: ${error?.message}`);
    process.exit(1);
  }
  console.log(`${email} already has an account.`);
}

const { error: adminError } = await db.from('admins').upsert({ user_id: userId });
if (adminError) throw adminError;
console.log(`✔ ${email} is the dashboard owner.`);
