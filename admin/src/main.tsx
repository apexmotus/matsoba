import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './lib/auth';
import { ToastProvider } from './components/Toast';
import { ConfirmProvider } from './components/Confirm';
import { RequireAdmin } from './components/Layout';
import { Loading } from './components/ui';
import Login from './pages/Login';
import SetPassword from './pages/SetPassword';
import Dashboard from './pages/Dashboard';
import './index.css';

const page = (load: () => Promise<{ default: React.ComponentType }>) => {
  const C = lazy(load);
  return <Suspense fallback={<Loading />}><C /></Suspense>;
};

const router = createBrowserRouter(
  [
    { path: '/login', element: <Login /> },
    { path: '/set-password', element: <SetPassword /> },
    {
      element: <RequireAdmin />,
      children: [
        { index: true, element: <Dashboard /> },
        { path: 'media', element: page(() => import('./pages/Media')) },
        { path: 'gallery', element: page(() => import('./pages/Gallery')) },
        { path: 'home', element: page(() => import('./pages/PageText')) },
        { path: 'features', element: page(() => import('./pages/Features')) },
        { path: 'faq', element: page(() => import('./pages/Faq')) },
        { path: 'catalog', element: page(() => import('./pages/Catalog')) },
        { path: 'quote-options', element: page(() => import('./pages/QuoteOptions')) },
        { path: 'business', element: page(() => import('./pages/Business')) },
        { path: 'history', element: page(() => import('./pages/History')) },
        { path: '*', element: <p className="py-16 text-center text-ink-soft">Page not found.</p> },
      ],
    },
  ],
  { basename: '/admin' },
);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <ConfirmProvider>
            <RouterProvider router={router} />
          </ConfirmProvider>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
