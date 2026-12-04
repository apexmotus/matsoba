import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type AuthState = {
  session: Session | null;
  isAdmin: boolean | null; // null while checking
  loading: boolean;
};

const AuthContext = createContext<AuthState>({ session: null, isAdmin: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, isAdmin: null, loading: true });

  useEffect(() => {
    let cancelled = false;

    async function apply(session: Session | null) {
      if (!session) {
        if (!cancelled) setState({ session: null, isAdmin: null, loading: false });
        return;
      }
      const { data } = await supabase.rpc('is_admin');
      if (!cancelled) setState({ session, isAdmin: Boolean(data), loading: false });
    }

    supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer: calling Supabase inside this callback can deadlock the auth lock.
      setTimeout(() => apply(session), 0);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
