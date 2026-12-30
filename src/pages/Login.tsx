import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { getPasswordResetRedirectUrl, supabase } from '../utils/supabase';

interface LoginProps {
  initialMessage?: string;
  initialError?: string;
  initialMode?: 'login' | 'forgot-password';
  onClearBanner?: () => void;
}

export default function Login({
  initialMessage = '',
  initialError = '',
  initialMode = 'login',
  onClearBanner,
}: LoginProps) {
  const [mode, setMode] = useState<'login' | 'forgot-password'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [success, setSuccess] = useState(initialMessage);

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  useEffect(() => {
    setSuccess(initialMessage);
  }, [initialMessage]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const switchMode = (nextMode: 'login' | 'forgot-password') => {
    setMode(nextMode);
    setError('');
    setSuccess('');
    onClearBanner?.();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);
    setError('');
    setSuccess('');
    onClearBanner?.();

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError(signInError.message);
    }

    setLoading(false);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    onClearBanner?.();

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      trimmedEmail,
      {
        redirectTo: getPasswordResetRedirectUrl(),
      }
    );

    if (resetError) {
      setError(resetError.message);
    } else {
      setSuccess(
        `If an account exists for ${trimmedEmail}, a password reset link has been sent. Please check your inbox and spam folder.`
      );
    }

    setLoading(false);
  };

  if (mode === 'forgot-password') {
    return (
      <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[#f8fafc] dark:bg-[#08090d]">
        <form
          onSubmit={handleForgotPassword}
          className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] p-5 sm:p-8 shadow-sm"
        >
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">Reset Password</h1>
            <p className="mt-2 opacity-70 text-sm">
              Enter your FridayTrack email address and we&apos;ll send you a link to reset your password.
            </p>
          </div>

          <div>
            <label htmlFor="reset-email" className="block mb-2 text-sm font-medium">
              Email
            </label>
            <input
              id="reset-email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              placeholder="Enter your email"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/70 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-lg border border-emerald-500/70 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
            >
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] rounded-lg px-4 py-3 font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Sending reset link...' : 'Send Reset Link'}
          </button>

          <button
            type="button"
            onClick={() => switchMode('login')}
            disabled={loading}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[#f8fafc] dark:bg-[#08090d]">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] p-5 sm:p-8 shadow-sm"
      >
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">FridayTrack</h1>
          <p className="mt-2 opacity-70 text-sm sm:text-base">
            Sign in to access your investments
          </p>
        </div>

        {success && (
          <div
            role="status"
            className="rounded-lg border border-emerald-500/70 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
          >
            {success}
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="block mb-2 text-sm font-medium">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            placeholder="Enter your email"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="login-password" className="block text-sm font-medium">
              Password
            </label>
            <button
              type="button"
              onClick={() => switchMode('forgot-password')}
              className="text-sm font-medium text-blue-600 hover:text-blue-500 dark:text-blue-400 cursor-pointer min-h-[36px] inline-flex items-center"
            >
              Forgot Password?
            </button>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 pr-12 bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center justify-center min-w-[44px] px-3 opacity-60 hover:opacity-100 cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/70 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[44px] rounded-lg px-4 py-3 font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
