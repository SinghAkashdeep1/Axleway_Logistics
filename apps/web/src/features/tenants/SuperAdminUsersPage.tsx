import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { Building2, PlusCircle, RefreshCw, Search, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest } from '@/lib/apiClient';

interface SuperAdminUserRow {
  id: string;
  employeeId: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  status: string;
  lastLoginAt?: string | null;
  createdAt: string;
  tenant: {
    id: string;
    name: string;
    slug: string;
    businessType: string;
    status: string;
  };
  roles: Array<{
    code: string;
    name: string;
  }>;
}

interface TenantOption {
  id: string;
  name: string;
  slug: string;
}

export function SuperAdminUsersPage() {
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tenants, setTenants] = useState<TenantOption[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    void apiRequest<TenantOption[]>('/super-admin/tenants')
      .then((res) => setTenants(Array.isArray(res.data) ? res.data : []))
      .catch(() => setTenants([]));
  }, []);

  const {
    items: users,
    total,
    page,
    limit,
    loading,
    error,
    setPage,
    setLimit,
    reload: load,
  } = useBackendPagination<SuperAdminUserRow>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (searchQuery) params.set('search', searchQuery);
      if (tenantFilter) params.set('tenantId', tenantFilter);
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiRequest<{ items: SuperAdminUserRow[]; total: number }>(
        `/super-admin/users?${params.toString()}`,
      );
      return { items: res.data.items, total: res.data.total };
    },
    [searchQuery, tenantFilter, statusFilter],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Companies"
        subtitle="View all onboarded company users, their login User IDs (Employee IDs), roles, and respective companies."
        breadcrumbs={[{ label: 'Super Admin', to: '/super-admin' }, { label: 'Users & Companies' }]}
        backTo={{ label: 'Back to Platform Dashboard', to: '/super-admin' }}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#111827] hover:bg-[#FAF9F7]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/super-admin/onboarding"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(232,80,28,0.22)] transition-all hover:-translate-y-0.5"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Onboard New Company
            </Link>
          </div>
        }
      />

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A8F98]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search User ID, name, email, or company..."
              className="w-full rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] py-2 pr-3 pl-9 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={tenantFilter}
            onChange={(e) => setTenantFilter(e.target.value)}
            aria-label="Filter by company"
            className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
          >
            <option value="">All Companies</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.slug})
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INVITED">INVITED</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="DEACTIVATED">DEACTIVATED</option>
          </select>
        </div>

        {error && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="rounded border border-rose-300 bg-white px-2 py-0.5 font-medium text-rose-700 hover:bg-rose-100"
            >
              Retry
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE7E1] text-[11px] font-semibold uppercase tracking-wider text-[#8A8F98]">
                <th className="py-2.5 pr-4">User ID</th>
                <th className="py-2.5 pr-4">User</th>
                <th className="py-2.5 pr-4">Company</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Created</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {users.length === 0 && !loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[#8A8F98]">
                    <div className="flex flex-col items-center gap-1.5">
                      <Users className="h-5 w-5 text-slate-400" />
                      <span>No users match the current filters.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF9F7]">
                    <td className="py-3 pr-4">
                      <span className="inline-block rounded-md border border-[#FADAC6] bg-[#FEF3EB] px-2 py-0.5 font-mono text-xs font-semibold text-[#D95B26]">
                        {u.employeeId}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#111827]">
                        {u.firstName} {u.lastName}
                      </p>
                      <p className="text-xs text-[#6B7280]">{u.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <Link
                        to={`/super-admin/tenants/${u.tenant.id}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#111827] hover:text-[#E8501C] hover:underline"
                      >
                        <Building2 className="h-3.5 w-3.5 text-[#8A8F98]" />
                        {u.tenant.name}
                      </Link>
                      <p className="font-mono text-[11px] text-[#8A8F98]">
                        {u.tenant.slug} · {u.tenant.businessType}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700">
                      {u.roles.length > 0 ? u.roles.map((r) => r.name).join(', ') : 'User'}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        label={u.status}
                        tone={
                          u.status === 'ACTIVE'
                            ? 'success'
                            : u.status === 'INVITED'
                              ? 'info'
                              : 'danger'
                        }
                      />
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#6B7280]">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <Link
                        to={`/super-admin/tenants/${u.tenant.id}`}
                        className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#EAE7E1] bg-white px-3 py-1 text-[11.5px] font-medium text-[#111827] transition-colors hover:bg-[#FAF9F7]"
                      >
                        View Company
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          limit={limit}
          total={total}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="users"
        />
      </Card>
    </div>
  );
}

