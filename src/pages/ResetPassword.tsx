import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../utils/supabase';
import {
  formatPasswordUpdateError,
  validateNewPassword,
} from '../utils/authRecovery';

interface ResetPasswordProps {
  hasRecoverySession: boolean;
  recoveryError?: string;
  userEmail?: string;
  onSuccessRedirect: (notice: string) => Promise<void> | void;
  onBackToLogin: (mode?: 'login' | 'forgot') => Promise<void> | void;
}

export default function ResetPassword({
  hasRecoverySession,
  recoveryError = '',
  userEmail = '',
  onSuccessRedirect,
  onBackToLogin,
}: ResetPasswordProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const validation = validateNewPassword(newPassword, confirmPassword);
  const canReset = hasRecoverySession && !recoveryError;

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || successMessage) return;

    setError('');

    if (!canReset) {
      setError(
        recoveryError ||
          'Your password recovery session is invalid or has expired. Please request a new reset link.'
      );
      return;
    }

    const check = validateNewPassword(newPassword, confirmPassword);
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(formatPasswordUpdateError(updateError));
        return;
      }

      const notice =
        'Your password has been updated successfully. Please sign in with your new password.';
      setSuccessMessage(
        'Password updated successfully! Redirecting you to Sign in...'
      );

      redirectTimerRef.current = setTimeout(() => {
        void onSuccessRedirect(notice);
      }, 1500);
    } catch (err) {
      setError(formatPasswordUpdateError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-5 rounded-2xl border p-8">
        <div>
          <h1 className="text-3xl font-bold">FridayTrack</h1>
          <p className="mt-2 opacity-70">
            {userEmail
              ? `Set a new password for ${userEmail}`
              : 'Set a new password for your investments account'}
          </p>
        </div>

        {!canReset && !successMessage ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-red-500 p-3 text-sm text-red-500 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {recoveryError ||
                  'This password recovery link is invalid or has expired. Please request a new reset link.'}
              </span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void onBackToLogin('forgot')}
                className="w-full rounded-lg px-4 py-3 font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Request new reset link
              </button>

              <button
                type="button"
                onClick={() => void onBackToLogin('login')}
                className="w-full rounded-lg border px-4 py-2.5 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer"
              >
                Back to Sign in
              </button>
            </div>
          </div>
        ) : successMessage ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-emerald-500/60 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMessage}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                if (redirectTimerRef.current) {
                  clearTimeout(redirectTimerRef.current);
                }
                void onSuccessRedirect(
                  'Your password has been updated successfully. Please sign in with your new password.'
                );
              }}
              className="w-full rounded-lg px-4 py-3 font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Go to Sign in now
            </button>
          </div>
        ) : (
          <form onSubmit={handleUpdatePassword} noValidate className="space-y-5">
            <div>
              <label htmlFor="reset-new-password" className="block mb-2">
                New Password
              </label>
              <div className="relative">
                <input
                  id="reset-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  disabled={loading}
                  autoComplete="new-password"
                  className="w-full rounded-lg border px-4 py-3 pr-11 bg-transparent"
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center opacity-60 hover:opacity-100 cursor-pointer"
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="block mb-2">
                Confirm Password
              </label>
              <div className="relative">
                <input
                  id="reset-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  disabled={loading}
                  autoComplete="new-password"
                  className="w-full rounded-lg border px-4 py-3 pr-11 bg-transparent"
                  placeholder="Re-enter your new password"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center opacity-60 hover:opacity-100 cursor-pointer"
                  aria-label={
                    showConfirmPassword
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg border p-3 text-xs">
              {[
                { ok: validation.checks.minLength, label: '8+ characters' },
                { ok: validation.checks.hasLetter, label: 'At least 1 letter' },
                { ok: validation.checks.hasNumber, label: 'At least 1 number' },
                { ok: validation.checks.matches, label: 'Passwords match' },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center gap-1.5 ${
                    item.ok
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'opacity-65'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>

            {error && (
              <div className="rounded-lg border border-red-500 p-3 text-sm text-red-500 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg px-4 py-3 font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? 'Updating password...' : 'Update password'}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void onBackToLogin('login')}
              className="w-full text-center text-sm opacity-75 hover:opacity-100 hover:underline cursor-pointer"
            >
              Cancel and return to Sign in
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
