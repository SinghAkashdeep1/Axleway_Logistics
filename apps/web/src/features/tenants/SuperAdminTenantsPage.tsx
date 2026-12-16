import { Link } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { PlusCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest } from '@/lib/apiClient';

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  status: string;
  subscription?: { planName: string; status: string } | null;
  _count: { users: number; branches: number; shipments: number };
}

export function SuperAdminTenantsPage() {
  const {
    items: tenants,
    total,
    page,
    limit,
    error,
    setPage,
    setLimit,
    reload: load,
  } = useBackendPagination<TenantRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: TenantRow[]; total: number }>(
      `/super-admin/tenants?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const toggleStatus = async (t: TenantRow) => {
    const nextStatus = t.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await apiRequest(`/super-admin/tenants/${t.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenant Management"
        subtitle="Manage organization workspaces, business models, subscriptions, and operational status."
        breadcrumbs={[{ label: 'Super Admin', to: '/super-admin' }, { label: 'Tenants' }]}
        backTo={{ label: 'Back to Platform Dashboard', to: '/super-admin' }}
        actions={
          <Link
            to="/super-admin/onboarding"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(232,80,28,0.22)] transition-all hover:-translate-y-0.5"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Onboard New Company
          </Link>
        }
      />

      <Card>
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
                <th className="py-2.5 pr-4">Tenant</th>
                <th className="py-2.5 pr-4">Model</th>
                <th className="py-2.5 pr-4">Subscription</th>
                <th className="py-2.5 pr-4">Usage</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {tenants.map((t) => (
                <tr key={t.id} className="hover:bg-[#FAF9F7]">
                  <td className="py-3 pr-4">
                    <Link
                      to={`/super-admin/tenants/${t.id}`}
                      className="font-semibold text-[#111827] hover:text-[#E8501C] hover:underline"
                    >
                      {t.name}
                    </Link>
                    <p className="font-mono text-xs text-[#8A8F98]">{t.slug}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs font-medium text-slate-700">{t.businessType}</td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {t.subscription
                      ? `${t.subscription.planName} (${t.subscription.status})`
                      : 'Unassigned'}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {t._count.users} users · {t._count.branches} branches · {t._count.shipments}{' '}
                    shipments
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge
                      label={t.status}
                      tone={
                        t.status === 'ACTIVE'
                          ? 'success'
                          : t.status === 'SUSPENDED'
                            ? 'danger'
                            : 'info'
                      }
                    />
                  </td>
                  <td className="py-3 flex gap-2">
                    <Link
                      to={`/super-admin/tenants/${t.id}`}
                      className="rounded-full border border-[#EAE7E1] bg-white px-3 py-1 text-[11.5px] font-medium text-[#111827] transition-colors hover:bg-[#FAF9F7]"
                    >
                      Manage
                    </Link>
                    <button
                      type="button"
                      onClick={() => void toggleStatus(t)}
                      className="rounded-full border border-[#EAE7E1] bg-white px-3 py-1 text-[11.5px] font-medium text-[#111827] transition-colors hover:border-[#FADAC6] hover:bg-[#FEF3EB] hover:text-[#D95B26]"
                    >
                      {t.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          limit={limit}
          total={total}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="tenants"
        />
      </Card>
    </div>
  );
}
