import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { AxlewayLogo } from '@/components/ui/AxlewayLogo';
import { SeoHead } from '@/components/seo/SeoHead';
import {
  FieldError,
  fieldInputClass,
  parseApiError,
  ValidationAlert,
} from '@/components/ui/FormFeedback';
import { useAuth } from './AuthContext';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get('expired') === '1';

  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tenantSlug, setTenantSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setErrorDetails([]);

    const errs: { email?: string; password?: string } = {};
    if (!email.trim() || !email.includes('@')) {
      errs.email = 'Please enter a valid work email address.';
    }
    if (!password) {
      errs.password = 'Password is required.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      const authedUser = await login(email.trim(), password, tenantSlug.trim() || undefined);
      const rawRedirect = searchParams.get('redirect');
      const isSafeInternalPath =
        Boolean(rawRedirect) &&
        rawRedirect!.startsWith('/') &&
        !rawRedirect!.startsWith('//') &&
        !rawRedirect!.startsWith('/login') &&
        !rawRedirect!.startsWith('/unauthorized');

      let target = authedUser.isPlatformAdmin ? '/super-admin' : '/dashboard';
      if (isSafeInternalPath && rawRedirect) {
        if (authedUser.isPlatformAdmin) {
          if (rawRedirect.startsWith('/super-admin')) {
            target = rawRedirect;
          }
        } else if (!rawRedirect.startsWith('/super-admin')) {
          target = rawRedirect;
        }
      }
      navigate(target, { replace: true });
    } catch (err) {
      const parsed = parseApiError(err, 'Unable to sign in');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Sign In"
        description="Sign in to your Axleway Logistics tenant workspace."
        canonicalPath="/login"
      />
      <div className="bg-canvas-dots flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-[#EAE7E1] bg-white p-8 shadow-sm">
          <div className="flex flex-col gap-1">
            <AxlewayLogo suffix="Portal" className="h-7" />
            <p className="text-xs text-slate-500">Enterprise Logistics Sign In</p>
          </div>

          {sessionExpired && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Your session has expired. Please sign in again.
            </div>
          )}

          <div className="mt-4">
            <ValidationAlert error={error} details={errorDetails} />
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-slate-700">
                Work Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                }}
                placeholder="admin@metroexpress.us"
                className={fieldInputClass(Boolean(fieldErrors.email), 'mt-1 py-2.5 text-sm')}
              />
              <FieldError message={fieldErrors.email} />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#E8501C] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.password), 'mt-1 py-2.5 text-sm')}
              />
              <FieldError message={fieldErrors.password} />
            </div>

            <div>
              <label htmlFor="tenantSlug" className="block text-xs font-semibold text-slate-700">
                Organization Slug <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="tenantSlug"
                type="text"
                value={tenantSlug}
                onChange={(e) => setTenantSlug(e.target.value)}
                placeholder="metroexpress-us"
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-5 rounded-lg border border-[#EAE7E1] bg-slate-50 p-3 text-[11px] text-slate-600">
              <p className="font-semibold text-slate-700">Dev Seed Accounts (Password123!):</p>
              <p className="mt-1">Super Admin: superadmin@axleway.us</p>
              <p>Company Admin: admin@metroexpress.us</p>
              <p>Dispatcher: ops@metroexpress.us</p>
              <p>Delivery Agent: agent1@metroexpress.us</p>
              <p>Broker Tenant: broker@pacificport.us</p>
            </div>
          )}

          <div className="mt-5 text-center text-xs text-slate-500">
            <Link to="/" className="font-medium text-brand-600 hover:underline">
              Back to public site
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
