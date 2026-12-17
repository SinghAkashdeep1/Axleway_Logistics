import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { PasswordInput } from '@/components/ui/PasswordInput';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const isInvite = searchParams.get('invite') === '1';
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Reset failed');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#EAE7E1] bg-white p-8 shadow-sm">
        <h1 className="text-lg font-bold text-[#111827]">{isInvite ? 'Set Up Your Account' : 'Set New Password'}</h1>

        {done ? (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Password updated successfully.{' '}
            <Link to="/login" className="font-semibold underline">
              Sign in now
            </Link>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="token" className="block text-xs font-semibold text-slate-700">
                {isInvite ? 'Invitation Token' : 'Reset Token'}
              </label>
              <input
                id="token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="newPassword" className="block text-xs font-semibold text-slate-700">
                New Password (min 8 chars)
              </label>
              <PasswordInput
                id="newPassword"
                required
                minLength={8}
                wrapperClassName="mt-1"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937]"
            >
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
