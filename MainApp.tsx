import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { Loader2 } from 'lucide-react';
import { getLocalItem, setLocalItem, clearLocalStorage, clearSessionStorage } from './utils/storage';

// Lazy Load Pages for Performance
const LandingPage = React.lazy(() => import('./pages/LandingPage'));
const BlogIndex = React.lazy(() => import('./pages/BlogIndex'));
const BlogPost = React.lazy(() => import('./pages/BlogPost'));
const PrivacyPolicy = React.lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfUse = React.lazy(() => import('./pages/TermsOfUse'));
const DeleteAccount = React.lazy(() => import('./pages/DeleteAccount'));
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const AdminSeeder = React.lazy(() => import('./components/admin/DataSeeder').then(module => ({ default: module.DataSeeder })));

// Loading Screen
const Loading = () => (
  <div className="h-screen w-full flex items-center justify-center bg-[#F8F5F2] text-[#1A4D2E]">
    <Loader2 className="animate-spin" size={32} />
  </div>
);

const scheduleIdle = (fn: () => void) => {
  if (typeof window === 'undefined') return;
  if ('requestIdleCallback' in window) {
    (window as Window & { requestIdleCallback?: (cb: () => void) => void })
      .requestIdleCallback?.(fn);
  } else {
    setTimeout(fn, 1);
  }
};

const getAdminEmails = (): string[] => {
  const raw = import.meta.env.VITE_ADMIN_EMAILS || '';
  return raw.split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
};

const VersionCheck = () => {
  React.useEffect(() => {
    if (import.meta.env.DEV) return;
    const checkVersion = async () => {
      try {
        const res = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const serverVersion = data.version;
        const localVersion = getLocalItem('app_version');

        if (serverVersion && !localVersion) {
          setLocalItem('app_version', serverVersion);
          return;
        }

        if (serverVersion && serverVersion !== localVersion) {
          console.log(`[Updater] New version detected: ${serverVersion} (was ${localVersion}). Force updating...`);

          // Preserve critical user data to avoid wiping onboarding progress
          const preserveKeys = [
            'tadkaSync_profile',
            'tadkaSync_weeklyPlan',
            'tadkaSync_pantryStock',
            'tadkaSync_customGrocery',
            'tadka_brain_memory',
            'intro_seen',
            'tadkaSync_introSeen',
            'session_id'
          ];
          const preserved: Record<string, string> = {};
          preserveKeys.forEach((key) => {
            const value = getLocalItem(key);
            if (value !== null) preserved[key] = value;
          });

          // Nuke everything
          clearLocalStorage();
          clearSessionStorage();
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(key => caches.delete(key)));
          }

          // Restore preserved data
          Object.entries(preserved).forEach(([key, value]) => {
            setLocalItem(key, value);
          });

          // Save new version
          setLocalItem('app_version', serverVersion);

          // Hard Reload
          window.location.reload();
        }
      } catch (e) {
        console.warn('[Updater] Failed to check version', e);
      }
    };
    checkVersion();
  }, []);
  return null;
};

const RouteTracker = () => {
  const location = useLocation();

  useEffect(() => {
    const path = `${location.pathname}${location.search || ''}`;
    let cancelled = false;
    scheduleIdle(() => {
      if (cancelled) return;
      import('./services/analyticsService')
        .then(({ trackPageView }) => trackPageView(path))
        .catch((error) => {
          console.warn('[analytics] route tracking failed', error);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [location.pathname, location.search]);

  return null;
};

const AdminRoute: React.FC = () => {
  const [adminAllowed, setAdminAllowed] = useState(!import.meta.env.PROD);
  const [adminChecked, setAdminChecked] = useState(!import.meta.env.PROD);
  const adminEmails = useMemo(() => getAdminEmails(), []);

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    let unsub: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        const { onAuthStateChanged } = await import('./services/firebaseService');
        if (cancelled) return;
        unsub = onAuthStateChanged((user) => {
          const email = user?.email?.toLowerCase() || '';
          setAdminAllowed(Boolean(email && adminEmails.includes(email)));
          setAdminChecked(true);
        });
      } catch (error) {
        console.warn('[admin] auth init failed', error);
        setAdminChecked(true);
      }
    })();

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [adminEmails]);

  if (!adminChecked) return <Loading />;
  return adminAllowed ? <AdminSeeder /> : <Navigate to="/" replace />;
};

const App: React.FC = () => {
  useEffect(() => {
    scheduleIdle(() => {
      import('./services/analyticsService')
        .then(({ setAnalyticsUser }) =>
          setAnalyticsUser(null, {
            client_platform: 'web',
            client_app: 'tadkasync_web',
          })
        )
        .catch((error) => {
          console.warn('[analytics] init failed', error);
        });
    });
  }, []);

  return (
    <HelmetProvider>
      <Router>
        <RouteTracker />
        <VersionCheck />
        <Suspense fallback={<Loading />}>
          <Routes>
            {/* Marketing Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/blog" element={<BlogIndex />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfUse />} />
            <Route path="/delete-account" element={<DeleteAccount />} />

            {/* App Routes */}
            <Route path="/app/*" element={<Dashboard />} />

            {/* Hidden Admin Route */}
            <Route
              path="/admin"
              element={
                <AdminRoute />
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Router>
    </HelmetProvider>
  );
};

export default App;
