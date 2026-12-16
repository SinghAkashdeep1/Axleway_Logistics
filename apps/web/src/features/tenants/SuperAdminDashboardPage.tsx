import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { ArrowRight, Building2, CheckCircle2, Clock, PauseCircle, PlusCircle, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { apiRequest } from '@/lib/apiClient';

interface SuperAdminDashboardData {
  metrics: {
    totalCompanies: number;
    activeCompanies: number;
    suspendedCompanies: number;
    trialCompanies: number;
  };
  subscriptionBreakdown: Array<{ status: string; count: number }>;
  platformUsage: {
    totalUsers: number;
    totalBranches: number;
    totalShipments: number;
  };
  recentTenants: Array<{
    id: string;
    name: string;
    slug: string;
    businessType: string;
    status: string;
    createdAt: string;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    summary: string;
    createdAt: string;
    targetTenant?: { name: string } | null;
  }>;
}

export function SuperAdminDashboardPage() {
  const [data, setData] = useState<SuperAdminDashboardData | null>(null);

  useEffect(() => {
    void apiRequest<SuperAdminDashboardData>('/super-admin/dashboard').then((res) =>
      setData(res.data),
    );
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <>
            Platform <span className="text-[#D95B26]">Super Admin</span>
          </>
        }
        subtitle="SaaS-wide tenant health, subscription status, usage metrics, and governance activity."
        breadcrumbs={[{ label: 'Super Admin' }, { label: 'Platform Dashboard' }]}
        actions={
          <Link
            to="/super-admin/onboarding"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(232,80,28,0.22)] transition-all hover:-translate-y-0.5"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Onboard Company
          </Link>
        }
      />

      {data && (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="hero-kpi-card rounded-[18px] p-4 text-white shadow-[0_6px_18px_rgba(224,74,24,0.22)]">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20 text-white">
                  <Building2 className="h-3.5 w-3.5" />
                </span>
                <span className="text-[12px] font-medium text-white/90">Total Companies</span>
              </div>
              <p className="mt-3 text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-white">
                {data.metrics.totalCompanies.toLocaleString()}
              </p>
              <p className="mt-2.5 text-[11px] text-white/75">Registered tenant workspaces</p>
            </div>

            <div className="rounded-[18px] border border-[#EAE7E1] bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)]">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#16A34A]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </span>
                <span className="text-[12px] font-medium text-[#4B5563]">Active Companies</span>
              </div>
              <p className="mt-3 text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                {data.metrics.activeCompanies.toLocaleString()}
              </p>
              <p className="mt-2.5 text-[11px] text-[#8A8F98]">Live production tenants</p>
            </div>

            <div className="rounded-[18px] border border-[#EAE7E1] bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)]">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFF5FD] text-[#2B6CB0]">
                  <Clock className="h-3.5 w-3.5" />
                </span>
                <span className="text-[12px] font-medium text-[#4B5563]">Trial Companies</span>
              </div>
              <p className="mt-3 text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                {data.metrics.trialCompanies.toLocaleString()}
              </p>
              <p className="mt-2.5 text-[11px] text-[#8A8F98]">Evaluation period</p>
            </div>

            <div className="rounded-[18px] border border-[#EAE7E1] bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)]">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                  <PauseCircle className="h-3.5 w-3.5" />
                </span>
                <span className="text-[12px] font-medium text-[#4B5563]">Suspended</span>
              </div>
              <p className="mt-3 text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                {data.metrics.suspendedCompanies.toLocaleString()}
              </p>
              <p className="mt-2.5 text-[11px] text-[#8A8F98]">Access restricted</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Platform Usage" subtitle="Aggregated across all tenants">
              <dl className="space-y-3 text-[13px]">
                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-2 text-[#4B5563]">
                    <Users className="h-4 w-4 text-[#E8501C]" /> Total Users
                  </dt>
                  <dd className="font-bold tabular-nums text-[#111827]">
                    {data.platformUsage.totalUsers.toLocaleString()}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-2 text-[#4B5563]">
                    <Building2 className="h-4 w-4 text-[#E8501C]" /> Total Branches
                  </dt>
                  <dd className="font-bold tabular-nums text-[#111827]">
                    {data.platformUsage.totalBranches.toLocaleString()}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#4B5563]">Total Shipments</dt>
                  <dd className="font-bold tabular-nums text-[#111827]">
                    {data.platformUsage.totalShipments.toLocaleString()}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card title="Subscription Status" subtitle="Active tenant plans">
              <div className="space-y-2.5 text-[13px]">
                {data.subscriptionBreakdown.map((item) => (
                  <div key={item.status} className="flex items-center justify-between">
                    <StatusBadge label={item.status} tone="info" />
                    <span className="font-semibold tabular-nums text-[#111827]">
                      {item.count.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card
              title="Recent Tenant Registrations"
              actions={
                <Link
                  to="/super-admin/tenants"
                  className="inline-flex items-center gap-1 rounded-full bg-[#111827] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1F2937]"
                >
                  View all <ArrowRight className="h-3 w-3" />
                </Link>
              }
            >
              <ul className="space-y-2.5 text-[12px]">
                {data.recentTenants.map((t) => (
                  <li key={t.id} className="flex items-center justify-between">
                    <Link
                      to={`/super-admin/tenants/${t.id}`}
                      className="font-semibold text-[#111827] hover:text-[#E8501C] hover:underline"
                    >
                      {t.name}
                    </Link>
                    <StatusBadge
                      label={t.status}
                      tone={t.status === 'ACTIVE' ? 'success' : 'info'}
                    />
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <Card title="Platform Activity" subtitle="Recent governance & tenant events">
            <ul className="divide-y divide-[#F0EDE6] text-[12px]">
              {data.recentActivity.map((act) => (
                <li
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-[#E8501C]">{act.action}</span>
                    <span className="ml-2 text-[#4B5563]">{act.summary}</span>
                  </div>
                  <span className="tabular-nums text-[#8A8F98]">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
