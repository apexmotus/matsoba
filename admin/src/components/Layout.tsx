import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { DirtyGuardProvider } from './DirtyGuard';
import { PublishBar } from './PublishBar';
import { Button, Loading, cx } from './ui';

const LOGO = `${import.meta.env.BASE_URL}logo.png`;

export const NAV = [
  { to: '/', label: 'Overview', icon: 'fa-solid fa-house', end: true },
  { to: '/media', label: 'Photo library', icon: 'fa-regular fa-images' },
  { to: '/gallery', label: 'Gallery', icon: 'fa-solid fa-table-cells' },
  { to: '/home', label: 'Page text', icon: 'fa-solid fa-font' },
  { to: '/features', label: 'Why choose us', icon: 'fa-solid fa-leaf' },
  { to: '/faq', label: 'FAQ', icon: 'fa-regular fa-circle-question' },
  { to: '/catalog', label: 'Catalog & prices', icon: 'fa-solid fa-tags' },
  { to: '/quote-options', label: 'Quote form', icon: 'fa-regular fa-rectangle-list' },
  { to: '/business', label: 'Business & branches', icon: 'fa-solid fa-store' },
  { to: '/history', label: 'History', icon: 'fa-solid fa-clock-rotate-left' },
];

export function RequireAdmin() {
  const { session, isAdmin, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="mb-2 text-2xl font-semibold">No access</h1>
        <p className="mb-6 text-sm text-ink-soft">This account ({session.user.email}) isn't the dashboard owner.</p>
        <Button variant="secondary" onClick={() => supabase.auth.signOut()}>Sign out</Button>
      </div>
    );
  }
  return (
    <DirtyGuardProvider>
      <Shell />
    </DirtyGuardProvider>
  );
}

function Shell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const nav = (
    <nav aria-label="Dashboard" className="flex flex-col gap-1">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm',
            isActive ? 'bg-sage text-white' : 'text-ink hover:bg-ink/5')}
        >
          <i className={cx(n.icon, 'w-5 text-center')} aria-hidden="true" />
          {n.label}
        </NavLink>
      ))}
    </nav>
  );

  const footer = (
    <div className="mt-6 flex flex-col gap-1 border-t border-ink/10 pt-4 text-sm">
      <a href="/" target="_blank" rel="noopener" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-ink-soft hover:bg-ink/5">
        <i className="fa-solid fa-arrow-up-right-from-square w-5 text-center" aria-hidden="true" /> View live site
      </a>
      <button type="button" onClick={() => supabase.auth.signOut()} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-ink-soft hover:bg-ink/5">
        <i className="fa-solid fa-right-from-bracket w-5 text-center" aria-hidden="true" /> Sign out
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-ink/10 bg-white/60 p-4 lg:block">
        <div className="sticky top-4">
          <img src={LOGO} alt="Matšoba Floral & Gifting" className="mb-6 h-14 w-auto" />
          {nav}
          {footer}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="flex items-center justify-between border-b border-ink/10 bg-white px-4 py-2 lg:hidden">
        <img src={LOGO} alt="Matšoba Floral & Gifting" className="h-10 w-auto" />
        <Button variant="ghost" onClick={() => setMenuOpen(true)} aria-expanded={menuOpen} aria-label="Open menu">
          <i className="fa-solid fa-bars text-lg" aria-hidden="true" /> Menu
        </Button>
      </header>
      {menuOpen && (
        <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setMenuOpen(false)}>
          <div className="ml-auto h-full w-72 max-w-[85vw] overflow-y-auto bg-cream p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex justify-end">
              <Button variant="ghost" onClick={() => setMenuOpen(false)} aria-label="Close menu"><i className="fa-solid fa-xmark text-lg" /></Button>
            </div>
            {nav}
            {footer}
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <PublishBar />
        <main className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
