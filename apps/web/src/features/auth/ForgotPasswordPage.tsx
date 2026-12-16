import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ accepted: true; devToken?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setResultMsg(
        'If an active account matches that email, a password reset link has been issued.',
      );
      if (res.data.devToken) {
        setDevToken(res.data.devToken);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Request failed');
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
          Enter your work email to request a password reset token.
        </p>

        {resultMsg && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <p>{resultMsg}</p>
            {devToken && (
              <p className="mt-2 font-mono break-all">
                Dev Reset Token: {devToken}{' '}
                <Link to={`/reset-password?token=${devToken}`} className="underline">
                  Proceed to reset
                </Link>
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700">
              Work Email
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
          >
            {loading ? 'Sending...' : 'Request Reset'}
          </button>
        </form>

        <div className="mt-4 text-center text-xs">
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
