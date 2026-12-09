import React, { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { initialAuthUrlState, supabase } from './utils/supabase';
import { RECOVERY_SESSION_STORAGE_KEY } from './utils/authRecovery';
import { AppProvider } from './contexts/AppProvider';
import { useApp } from './contexts/AppContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { Dashboard } from './pages/Dashboard';
import { Investments } from './pages/Investments';
import { Portfolio } from './pages/Portfolio';

import { Monthly } from './pages/Monthly';
import { Goals } from './pages/Goals';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';
import { MoneyTracker } from './pages/MoneyTracker';
import { Dividends } from './pages/Dividends';
import { Toast } from './components/Toast';
import { PageTransition } from './components/PageTransition';
import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';

type VerifyOtpResult = Awaited<ReturnType<typeof supabase.auth.verifyOtp>>;
let recoveryTokenVerificationPromise: Promise<VerifyOtpResult> | null = null;

function verifyRecoveryTokenOnce(tokenHash: string): Promise<VerifyOtpResult> {
  if (!recoveryTokenVerificationPromise) {
    recoveryTokenVerificationPromise = supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'recovery',
    });
  }
  return recoveryTokenVerificationPromise;
}

function readStoredRecoveryFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(RECOVERY_SESSION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredRecoveryFlag(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      sessionStorage.setItem(RECOVERY_SESSION_STORAGE_KEY, '1');
    } else {
      sessionStorage.removeItem(RECOVERY_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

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
      case 'dividends':
        return <Dividends />;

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
      <PageTransition>{renderActiveView()}</PageTransition>
      <Toast />
    </DashboardLayout>
  );
};

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(
    () => Boolean(initialAuthUrlState.hasRecoveryToken || readStoredRecoveryFlag())
  );
  const [isResetPasswordRoute, setIsResetPasswordRoute] = useState<boolean>(
    () => Boolean(initialAuthUrlState.isResetPath)
  );
  const [recoveryError, setRecoveryError] = useState<string>(() =>
    initialAuthUrlState.hasError ? initialAuthUrlState.errorMessage : ''
  );
  const [loginNotice, setLoginNotice] = useState('');
  const [loginError, setLoginError] = useState(() =>
    initialAuthUrlState.hasError && !initialAuthUrlState.isResetPath
      ? initialAuthUrlState.errorMessage
      : ''
  );
  const [loginMode, setLoginMode] = useState<'login' | 'forgot'>('login');

  useEffect(() => {
    let isMounted = true;

    if (
      typeof window !== 'undefined' &&
      (initialAuthUrlState.hasError || initialAuthUrlState.tokenHash)
    ) {
      const cleanPath = window.location.pathname || '/';
      window.history.replaceState({}, document.title, cleanPath);
    }

    if (initialAuthUrlState.hasRecoveryToken) {
      writeStoredRecoveryFlag(true);
    }

    const initialize = async () => {
      try {
        if (
          initialAuthUrlState.tokenHash &&
          initialAuthUrlState.type === 'recovery'
        ) {
          const { data: verifyData, error: verifyErr } =
            await verifyRecoveryTokenOnce(initialAuthUrlState.tokenHash);

          if (!isMounted) return;

          if (verifyErr) {
            writeStoredRecoveryFlag(false);
            setIsPasswordRecovery(false);
            setRecoveryError(
              'Your password reset link is invalid or has expired. Please request a new reset link.'
            );
            setLoading(false);
            return;
          }

          if (verifyData.session) {
            writeStoredRecoveryFlag(true);
            setIsPasswordRecovery(true);
            setRecoveryError('');
            setSession(verifyData.session);
            setLoading(false);
            return;
          }
        }

        const { data, error } = await supabase.auth.getSession();
        if (!isMounted) return;

        if (error && (initialAuthUrlState.hasRecoveryToken || initialAuthUrlState.isResetPath)) {
          setRecoveryError(
            error.message ||
              'Your password recovery link is invalid or has expired.'
          );
        }

        setSession(data.session);
        setLoading(false);
      } catch {
        if (!isMounted) return;
        setLoading(false);
      }
    };

    void initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        writeStoredRecoveryFlag(true);
        setIsPasswordRecovery(true);
        setRecoveryError('');
        setLoginError('');
        setLoginNotice('');
      } else if (event === 'SIGNED_OUT') {
        writeStoredRecoveryFlag(false);
        setIsPasswordRecovery(false);
      } else if (event === 'SIGNED_IN') {
        const stayInRecovery =
          initialAuthUrlState.hasRecoveryToken ||
          initialAuthUrlState.isResetPath ||
          readStoredRecoveryFlag();
        if (!stayInRecovery) {
          setIsPasswordRecovery(false);
        }
      }

      setSession(nextSession);
      setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const exitRecovery = useCallback(
    async ({
      mode = 'login',
      notice = '',
    }: {
      mode?: 'login' | 'forgot';
      notice?: string;
    }) => {
      writeStoredRecoveryFlag(false);
      setIsPasswordRecovery(false);
      setIsResetPasswordRoute(false);
      setRecoveryError('');
      setLoginError('');
      setLoginNotice(notice);
      setLoginMode(mode);

      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        window.history.replaceState({}, document.title, '/');
      }

      try {
        await supabase.auth.signOut();
      } catch {
        // Ensure local state is still cleared on signOut network failure
      }
      setSession(null);
    },
    []
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading...
      </div>
    );
  }

  if (isPasswordRecovery || isResetPasswordRoute) {
    return (
      <ResetPassword
        hasRecoverySession={Boolean(session)}
        recoveryError={recoveryError}
        userEmail={session?.user?.email || ''}
        onSuccessRedirect={(notice) =>
          exitRecovery({ mode: 'login', notice })
        }
        onBackToLogin={(mode = 'login') =>
          exitRecovery({ mode })
        }
      />
    );
  }

  if (!session) {
    return (
      <Login
        initialNotice={loginNotice}
        initialError={loginError}
        initialMode={loginMode}
        onClearExternalMessages={() => {
          setLoginNotice('');
          setLoginError('');
        }}
      />
    );
  }

  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
