import { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, KeyRound } from 'lucide-react';
import { supabase } from '../utils/supabase';

interface ResetPasswordProps {
  userEmail?: string;
  onResetComplete: () => Promise<void> | void;
  onCancel: () => Promise<void> | void;
}

interface PasswordRequirement {
  id: string;
  label: string;
  test: (value: string) => boolean;
}

const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
  {
    id: 'length',
    label: 'At least 8 characters',
    test: (value) => value.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'At least one uppercase letter (A-Z)',
    test: (value) => /[A-Z]/.test(value),
  },
  {
    id: 'lowercase',
    label: 'At least one lowercase letter (a-z)',
    test: (value) => /[a-z]/.test(value),
  },
  {
    id: 'number',
    label: 'At least one number (0-9)',
    test: (value) => /\d/.test(value),
  },
];

const validatePassword = (password: string, confirmPassword: string): string | null => {
  if (!password) {
    return 'Please enter a new password.';
  }

  const failedRequirement = PASSWORD_REQUIREMENTS.find((req) => !req.test(password));
  if (failedRequirement) {
    return `Password must include: ${failedRequirement.label.toLowerCase()}.`;
  }

  if (password !== confirmPassword) {
    return 'Passwords do not match. Please confirm your new password.';
  }

  return null;
};

export default function ResetPassword({
  userEmail,
  onResetComplete,
  onCancel,
}: ResetPasswordProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const redirectTimerRef = useRef<number | null>(null);
  const hasCompletedRef = useRef(false);

  const clearRedirectTimer = () => {
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
  };

  useEffect(() => {
    return clearRedirectTimer;
  }, []);

  const finishAndRedirectToLogin = async () => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    clearRedirectTimer();
    await onResetComplete();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const validationError = validatePassword(newPassword, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(updateError.message);
        setLoading(false);
        return;
      }

      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Your password has been updated successfully! Redirecting to sign in...');
      setLoading(false);

      redirectTimerRef.current = window.setTimeout(() => {
        void finishAndRedirectToLogin();
      }, 1500);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update password. Please try requesting a new reset link.'
      );
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    clearRedirectTimer();
    await onCancel();
  };

  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[#f8fafc] dark:bg-[#08090d]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] p-5 sm:p-8 shadow-sm"
      >
        <div className="space-y-2">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">Set New Password</h1>
          <p className="opacity-75 text-sm">
            {userEmail
              ? `Create a new password for ${userEmail}.`
              : 'Enter and confirm a strong new password for your FridayTrack account.'}
          </p>
        </div>

        <div>
          <label htmlFor="new-password" className="block mb-2 text-sm font-medium">
            New Password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showNewPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              disabled={loading || Boolean(success)}
              autoComplete="new-password"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 pr-12 bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              placeholder="Enter new password"
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((prev) => !prev)}
              aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
              className="absolute inset-y-0 right-0 flex items-center justify-center min-w-[44px] px-3 opacity-60 hover:opacity-100 cursor-pointer"
            >
              {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="confirm-password" className="block mb-2 text-sm font-medium">
            Confirm Password
          </label>
          <div className="relative">
            <input
              id="confirm-password"
              type={showConfirmPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              disabled={loading || Boolean(success)}
              autoComplete="new-password"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 pr-12 bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              placeholder="Confirm new password"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              className="absolute inset-y-0 right-0 flex items-center justify-center min-w-[44px] px-3 opacity-60 hover:opacity-100 cursor-pointer"
            >
              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5 text-xs">
          <p className="font-semibold opacity-80 mb-2">Password requirements</p>
          {PASSWORD_REQUIREMENTS.map((req) => {
            const met = req.test(newPassword);
            return (
              <div
                key={req.id}
                className={`flex items-center gap-2 ${
                  met ? 'text-emerald-600 dark:text-emerald-400' : 'opacity-65'
                }`}
              >
                <Check className={`h-3.5 w-3.5 shrink-0 ${met ? 'opacity-100' : 'opacity-30'}`} />
                <span>{req.label}</span>
              </div>
            );
          })}
          <div
            className={`flex items-center gap-2 ${
              passwordsMatch ? 'text-emerald-600 dark:text-emerald-400' : 'opacity-65'
            }`}
          >
            <Check
              className={`h-3.5 w-3.5 shrink-0 ${passwordsMatch ? 'opacity-100' : 'opacity-30'}`}
            />
            <span>Passwords match</span>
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

        {success && (
          <div
            role="status"
            className="rounded-lg border border-emerald-500/70 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300 space-y-2"
          >
            <p>{success}</p>
            <button
              type="button"
              onClick={() => void finishAndRedirectToLogin()}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Go to Sign In now
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || Boolean(success)}
          className="w-full min-h-[44px] rounded-lg px-4 py-3 font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Updating password...' : 'Update Password'}
        </button>

        {!success && (
          <button
            type="button"
            onClick={() => void handleCancel()}
            disabled={loading}
            className="w-full min-h-[44px] rounded-lg px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 transition-colors disabled:opacity-50 cursor-pointer"
          >
            Cancel and return to Sign In
          </button>
        )}
      </form>
    </div>
  );
}
