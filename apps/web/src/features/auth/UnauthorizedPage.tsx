import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md rounded-2xl border border-[#EAE7E1] bg-white p-8 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h1 className="mt-4 text-xl font-bold text-[#111827]">Access Denied</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account or active role does not have permission to access this workspace module.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/dashboard"
            className="rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1F2937]"
          >
            Back to Dashboard
          </Link>
          <Link
            to="/"
            className="rounded-lg border border-[#EAE7E1] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Public Site
          </Link>
        </div>
      </div>
    </div>
  );
}
