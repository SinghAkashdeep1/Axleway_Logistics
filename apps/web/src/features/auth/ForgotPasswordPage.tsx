import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { PasswordInput } from '@/components/ui/PasswordInput';

type Step = 'request' | 'verify' | 'reset' | 'done';

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('request');
  const [employeeId, setEmployeeId] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (step !== 'verify' || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, secondsLeft]);

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    const normalizedId = employeeId.trim().toUpperCase();
    if (normalizedId.length < 3) {
      setError('Please enter a valid Employee ID.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        accepted: true;
        expiresInSeconds?: number;
        maskedEmail?: string;
        devOtp?: string;
      }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ employeeId: normalizedId }),
      });
      setEmployeeId(normalizedId);
      setOtp('');
      setMaskedEmail(res.data.maskedEmail ?? null);
      setDevOtp(res.data.devOtp ?? null);
      setSecondsLeft(res.data.expiresInSeconds ?? 120);
      setInfoMsg(
        res.data.maskedEmail
          ? `A 6-digit OTP has been sent to ${res.data.maskedEmail}.`
          : 'If an active account matches that Employee ID, a 6-digit OTP has been sent to its registered email.',
      );
      setStep('verify');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (secondsLeft <= 0) {
      setError('OTP has expired. Please click Resend OTP to get a new code.');
      return;
    }
    const cleanOtp = otp.trim();
    if (!/^(\d{6}|1234)$/.test(cleanOtp)) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }

    setLoading(true);
    try {
      await apiRequest<{ valid: true }>('/auth/verify-reset-otp', {
        method: 'POST',
        body: JSON.stringify({ employeeId, otp: cleanOtp }),
      });
      setOtp(cleanOtp);
      setStep('reset');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid or expired OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await apiRequest<{ reset: true }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ employeeId, otp, newPassword }),
      });
      setStep('done');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#EAE7E1] bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-brand-600" />
          <h1 className="text-lg font-bold text-[#111827]">Reset Password</h1>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {step === 'request' &&
            'Enter your Employee ID to receive a 6-digit OTP on your registered email.'}
          {step === 'verify' &&
            `Enter the 6-digit OTP sent to ${maskedEmail ?? 'your registered email'}.`}
          {step === 'reset' && 'OTP verified. Set a new password for your account.'}
          {step === 'done' && 'Your password has been updated.'}
        </p>

        {infoMsg && step === 'verify' && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <p>{infoMsg}</p>
            {devOtp && (
              <p className="mt-2 font-mono font-semibold">
                Dev OTP: {devOtp}
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            {error}
          </div>
        )}

        {step === 'request' && (
          <form noValidate onSubmit={handleRequestOtp} className="mt-5 space-y-4">
            <div>
              <label htmlFor="reset-employee-id" className="block text-xs font-semibold text-slate-700">
                Employee ID
              </label>
              <input
                id="reset-employee-id"
                type="text"
                required
                placeholder="MET-0001"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3.5 py-2.5 text-sm uppercase focus:border-brand-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              {loading ? 'Sending OTP...' : 'Send OTP'}
            </button>
          </form>
        )}

        {step === 'verify' && (
          <form noValidate onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="reset-otp" className="block text-xs font-semibold text-slate-700">
                  6-Digit OTP
                </label>
                <span
                  className={`font-mono text-xs font-semibold ${
                    secondsLeft > 0 ? 'text-slate-600' : 'text-rose-600'
                  }`}
                >
                  {secondsLeft > 0 ? `Expires in ${formatCountdown(secondsLeft)}` : 'OTP expired'}
                </span>
              </div>
              <input
                id="reset-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3.5 py-2.5 text-center font-mono text-lg tracking-widest focus:border-brand-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading || secondsLeft <= 0}
              className="w-full rounded-full bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              {loading ? 'Verifying...' : 'Verify OTP'}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setOtp('');
                  setSecondsLeft(0);
                  setError(null);
                  setStep('request');
                }}
                className="font-medium text-slate-500 hover:text-slate-800"
              >
                Change Employee ID
              </button>
              <button
                type="button"
                disabled={loading || secondsLeft > 0}
                onClick={(e) => void handleRequestOtp(e as unknown as FormEvent)}
                className="font-medium text-brand-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
              >
                {secondsLeft > 0 ? `Resend OTP (${formatCountdown(secondsLeft)})` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        {step === 'reset' && (
          <form noValidate onSubmit={handleResetPassword} className="mt-5 space-y-4">
            <div>
              <label htmlFor="new-password" className="block text-xs font-semibold text-slate-700">
                New Password (min 8 chars)
              </label>
              <PasswordInput
                id="new-password"
                required
                minLength={8}
                wrapperClassName="mt-1"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-[#EAE7E1] px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-xs font-semibold text-slate-700">
                Confirm New Password
              </label>
              <PasswordInput
                id="confirm-password"
                required
                minLength={8}
                wrapperClassName="mt-1"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-[#EAE7E1] px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Password updated successfully.{' '}
            <Link to="/login" className="font-semibold underline">
              Sign in now
            </Link>
          </div>
        )}

        <div className="mt-4 text-center text-xs">
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
