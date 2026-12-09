import React, { useEffect, useState } from 'react';
import { supabase } from '../utils/supabase';
import { getPasswordResetRedirectUrl } from '../utils/authRecovery';

interface LoginProps {
  initialNotice?: string;
  initialError?: string;
  initialMode?: 'login' | 'forgot';
  onClearExternalMessages?: () => void;
}

export default function Login({
  initialNotice = '',
  initialError = '',
  initialMode = 'login',
  onClearExternalMessages,
}: LoginProps) {
  const [mode, setMode] = useState<'login' | 'forgot'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState(initialNotice);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  useEffect(() => {
    setNotice(initialNotice);
  }, [initialNotice]);

  const switchMode = (nextMode: 'login' | 'forgot') => {
    setMode(nextMode);
    setError('');
    setNotice('');
    onClearExternalMessages?.();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError('');
    setNotice('');
    onClearExternalMessages?.();

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      try {
        const redirectTo = getPasswordResetRedirectUrl(
          import.meta.env.VITE_SITE_URL,
          typeof window !== 'undefined' ? window.location.origin : ''
        );

        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          cleanEmail,
          redirectTo ? { redirectTo } : undefined
        );

        if (resetError) {
          setError(resetError.message);
        } else {
          setNotice(
            `Password recovery link sent to ${cleanEmail}. Please check your email inbox and spam folder.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to send reset link.';
        setError(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (signInError) {
        setError(signInError.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-md space-y-5 rounded-2xl border p-8"
      >
        <div>
          <h1 className="text-3xl font-bold">FridayTrack</h1>
          <p className="mt-2 opacity-70">
            {mode === 'forgot'
              ? 'Enter your email to receive a password recovery link'
              : 'Sign in to access your investments'}
          </p>
        </div>

        <div>
          <label htmlFor="login-email" className="block mb-2">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="w-full rounded-lg border px-4 py-3 bg-transparent"
            placeholder="Enter your email"
          />
        </div>

        {mode === 'login' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="login-password">Password</label>
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full rounded-lg border px-4 py-3 bg-transparent"
              placeholder="Enter your password"
            />
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-500 p-3 text-sm text-red-500">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-lg border border-emerald-500/60 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg px-4 py-3 font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {loading
            ? mode === 'forgot'
              ? 'Sending reset link...'
              : 'Signing in...'
            : mode === 'forgot'
            ? 'Send reset link'
            : 'Sign in'}
        </button>

        {mode === 'forgot' && (
          <button
            type="button"
            disabled={loading}
            onClick={() => switchMode('login')}
            className="w-full text-center text-sm opacity-75 hover:opacity-100 hover:underline cursor-pointer"
          >
            Back to Sign in
          </button>
        )}
      </form>
    </div>
  );
}
