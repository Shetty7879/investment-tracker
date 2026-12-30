import React, { Suspense, lazy, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  clearPasswordRecoveryFlag,
  initialUrlAuthInfo,
  supabase,
  wasPasswordRecoveryDetected,
} from './utils/supabase';
import { AppProvider } from './contexts/AppProvider';
import { useApp } from './contexts/AppContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { Toast } from './components/Toast';
import { PageTransition } from './components/PageTransition';
import { AuthLoadingFallback, PageLoadingSkeleton } from './components/LoadingSkeleton';

const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const Investments = lazy(() =>
  import('./pages/Investments').then((m) => ({ default: m.Investments }))
);
const Portfolio = lazy(() =>
  import('./pages/Portfolio').then((m) => ({ default: m.Portfolio }))
);
const Monthly = lazy(() =>
  import('./pages/Monthly').then((m) => ({ default: m.Monthly }))
);
const Goals = lazy(() =>
  import('./pages/Goals').then((m) => ({ default: m.Goals }))
);
const Reports = lazy(() =>
  import('./pages/Reports').then((m) => ({ default: m.Reports }))
);
const Settings = lazy(() =>
  import('./pages/Settings').then((m) => ({ default: m.Settings }))
);
const MoneyTracker = lazy(() =>
  import('./pages/MoneyTracker').then((m) => ({ default: m.MoneyTracker }))
);
const Login = lazy(() => import('./pages/Login'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

const AppContent: React.FC = () => {
  const { activeTab } = useApp();

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard />;
      case 'investments':
        return <Investments />;
      case 'portfolio':
        return <Portfolio />;
      case 'monthly':
        return <Monthly />;
      case 'goals':
        return <Goals />;
      case 'reports':
        return <Reports />;
      case 'settings':
        return <Settings />;
      case 'money-tracker':
        return <MoneyTracker />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <DashboardLayout>
      <PageTransition key={activeTab}>
        <Suspense fallback={<PageLoadingSkeleton />}>{renderActiveView()}</Suspense>
      </PageTransition>
      <Toast />
    </DashboardLayout>
  );
};

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() =>
    wasPasswordRecoveryDetected()
  );
  const [loginMessage, setLoginMessage] = useState('');
  const [loginError, setLoginError] = useState(() =>
    initialUrlAuthInfo.urlError
      ? `${initialUrlAuthInfo.urlError}. Please request a new password reset link.`
      : ''
  );
  const [loginInitialMode, setLoginInitialMode] = useState<
    'login' | 'forgot-password'
  >(() =>
    initialUrlAuthInfo.urlError && initialUrlAuthInfo.isResetPath
      ? 'forgot-password'
      : 'login'
  );

  useEffect(() => {
    let isMounted = true;
    let loadingTimer: number | null = null;

    if (initialUrlAuthInfo.urlError) {
      window.history.replaceState({}, '', '/');
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setLoginMessage('');
        setLoginError('');
      } else if (event === 'SIGNED_OUT') {
        clearPasswordRecoveryFlag();
        setIsPasswordRecovery(false);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;

      setSession(data.session);

      if (wasPasswordRecoveryDetected()) {
        if (data.session) {
          setIsPasswordRecovery(true);
        } else {
          clearPasswordRecoveryFlag();
          setIsPasswordRecovery(false);
          setLoginError(
            'This password reset link is invalid or has expired. Please request a new one.'
          );
          setLoginInitialMode('forgot-password');
        }
      }

      // Defer clearing `loading` by one macrotask so any PASSWORD_RECOVERY event
      // queued by GoTrueClient._initialize() runs before the first non-loading render.
      loadingTimer = window.setTimeout(() => {
        if (isMounted) {
          setLoading(false);
        }
      }, 0);
    });

    return () => {
      isMounted = false;
      if (loadingTimer !== null) {
        window.clearTimeout(loadingTimer);
      }
      subscription.unsubscribe();
    };
  }, []);

  const returnToLogin = async (message = '') => {
    clearPasswordRecoveryFlag();
    setLoginError('');
    setLoginInitialMode('login');
    setLoginMessage(message);
    setIsPasswordRecovery(false);
    setSession(null);

    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }

    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Local recovery state is already cleared; proceed to login
    }
  };

  if (loading) {
    return <AuthLoadingFallback />;
  }

  if (isPasswordRecovery && session) {
    return (
      <Suspense fallback={<AuthLoadingFallback />}>
        <ResetPassword
          userEmail={session.user?.email}
          onResetComplete={() =>
            returnToLogin(
              'Your password has been updated. Please sign in with your new password.'
            )
          }
          onCancel={() => returnToLogin()}
        />
      </Suspense>
    );
  }

  if (!session) {
    return (
      <Suspense fallback={<AuthLoadingFallback />}>
        <Login
          initialMessage={loginMessage}
          initialError={loginError}
          initialMode={loginInitialMode}
          onClearBanner={() => {
            setLoginMessage('');
            setLoginError('');
          }}
        />
      </Suspense>
    );
  }

  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
