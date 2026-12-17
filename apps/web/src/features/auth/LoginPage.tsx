import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { AxlewayLogo } from '@/components/ui/AxlewayLogo';
import { PasswordInput } from '@/components/ui/PasswordInput';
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
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{ employeeId?: string; password?: string }>({});

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setErrorDetails([]);

    const errs: { employeeId?: string; password?: string } = {};
    if (!employeeId.trim() || employeeId.trim().length < 3) {
      errs.employeeId = 'Please enter a valid Employee ID (at least 3 characters).';
    }
    if (!password) {
      errs.password = 'Password is required.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      const authedUser = await login(employeeId.trim().toUpperCase(), password);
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
              <label htmlFor="employeeId" className="block text-xs font-semibold text-slate-700">
                Employee ID
              </label>
              <input
                id="employeeId"
                type="text"
                autoComplete="username"
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value);
                  if (fieldErrors.employeeId) setFieldErrors((p) => ({ ...p, employeeId: undefined }));
                }}
                placeholder="MET-0001"
                className={fieldInputClass(Boolean(fieldErrors.employeeId), 'mt-1 py-2.5 text-sm uppercase')}
              />
              <FieldError message={fieldErrors.employeeId} />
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
              <PasswordInput
                id="password"
                autoComplete="current-password"
                wrapperClassName="mt-1"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.password), 'py-2.5 text-sm')}
              />
              <FieldError message={fieldErrors.password} />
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
              <p className="mt-1">Super Admin: <span className="font-mono font-semibold">AXL-0001</span> (superadmin@axleway.us)</p>
              <p>Company Admin: <span className="font-mono font-semibold">MET-0001</span> (admin@metroexpress.us)</p>
              <p>Dispatcher: <span className="font-mono font-semibold">MET-0002</span> (ops@metroexpress.us)</p>
              <p>Delivery Agent: <span className="font-mono font-semibold">MET-0003</span> (agent1@metroexpress.us)</p>
              <p>Broker Tenant: <span className="font-mono font-semibold">PAC-0001</span> (broker@pacificport.us)</p>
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
