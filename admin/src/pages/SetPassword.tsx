import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Button, Card, Field, Input, Loading } from '../components/ui';

/** Landing page for invite and password-reset emails. */
export default function SetPassword() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) return <Loading />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 10) return setError('Use at least 10 characters.');
    if (password !== confirm) return setError("The passwords don't match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message);
    else navigate('/', { replace: true });
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-xl font-semibold">Choose a password</h1>
        {!session ? (
          <p className="text-center text-sm text-ink-soft">
            This link has expired or was already used. <a className="underline" href={`${import.meta.env.BASE_URL}login`}>Request a new one</a>.
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <p className="text-sm text-ink-soft">Signed in as {session.user.email}.</p>
            <Field label="New password" htmlFor="pw">
              <Input id="pw" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Repeat password" htmlFor="pw2">
              <Input id="pw2" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button type="submit" busy={busy}>Save password</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
