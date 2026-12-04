import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Button, Card, Field, Input } from '../components/ui';

export default function Login() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'forgot'>('signin');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);

  if (!loading && session) {
    const from = (location.state as { from?: string } | null)?.from ?? '/';
    return <Navigate to={from} replace />;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage({ tone: 'error', text: error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message });
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}set-password`,
      });
      setMessage(error ? { tone: 'error', text: error.message } : { tone: 'ok', text: 'If that email has an account, a reset link is on its way.' });
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Matšoba Floral & Gifting" className="mx-auto mb-4 h-16 w-auto" />
        <h1 className="mb-6 text-center text-xl font-semibold">{mode === 'signin' ? 'Sign in to the dashboard' : 'Reset your password'}</h1>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Email" htmlFor="email">
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {mode === 'signin' && (
            <Field label="Password" htmlFor="password">
              <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {message && (
            <p role="alert" className={message.tone === 'error' ? 'text-sm text-red-700' : 'text-sm text-sage-dark'}>{message.text}</p>
          )}
          <Button type="submit" busy={busy}>{mode === 'signin' ? 'Sign in' : 'Send reset link'}</Button>
          <button type="button" className="min-h-11 text-sm text-ink-soft underline" onClick={() => { setMode(mode === 'signin' ? 'forgot' : 'signin'); setMessage(null); }}>
            {mode === 'signin' ? 'Forgot your password?' : 'Back to sign in'}
          </button>
        </form>
      </Card>
    </div>
  );
}
