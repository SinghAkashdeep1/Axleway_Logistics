import { type FormEvent, useEffect, useState } from 'react';
import { CreditCard, Pencil, Plus, Receipt, RefreshCw, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/components/feedback/ToastContext';
import { Card } from '@/components/ui/Card';
import { parseApiError } from '@/components/ui/FormFeedback';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest } from '@/lib/apiClient';

interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  monthlyPriceUsd: string | number;
  annualPriceUsd: string | number;
  monthlyShipmentLimit: number;
  maxBranches: number;
  maxUsers: number;
  trialDays: number;
  features: string[];
  isActive: boolean;
}

interface SubscriptionInvoice {
  id: string;
  invoiceNumber: string;
  planName: string;
  amountUsd: string | number;
  status: string;
  issuedAt: string;
  dueDate: string;
  tenant?: { id: string; name: string };
}

interface SubscriptionHistoryEntry {
  id: string;
  planName: string;
  status: string;
  billingInterval: string;
  note?: string | null;
  createdAt: string;
  tenant?: { id: string; name: string };
}

interface RevenueSummary {
  currency: string;
  activeSubscriptions: number;
  trialSubscriptions: number;
  totalInvoicedUsd: number;
  invoices: SubscriptionInvoice[];
  history: SubscriptionHistoryEntry[];
}

export function SuperAdminPlansPage() {
  const [revenue, setRevenue] = useState<RevenueSummary | null>(null);
  const [loadingRevenue, setLoadingRevenue] = useState(true);
  const {
    items: plans,
    total: totalPlans,
    page: plansPage,
    limit: plansLimit,
    loading: loadingPlans,
    setPage: setPlansPage,
    setLimit: setPlansLimit,
    reload: reloadPlans,
  } = useBackendPagination<SubscriptionPlan>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: SubscriptionPlan[]; total: number }>(
      `/super-admin/plans?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });
  const {
    items: invoices,
    total: totalInvoices,
    page: invoicesPage,
    limit: invoicesLimit,
    setPage: setInvoicesPage,
    setLimit: setInvoicesLimit,
    reload: reloadInvoices,
  } = useBackendPagination<SubscriptionInvoice>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: SubscriptionInvoice[]; total: number }>(
      `/super-admin/subscription-invoices?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });
  const {
    items: history,
    total: totalHistory,
    page: historyPage,
    limit: historyLimit,
    setPage: setHistoryPage,
    setLimit: setHistoryLimit,
    reload: reloadHistory,
  } = useBackendPagination<SubscriptionHistoryEntry>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: SubscriptionHistoryEntry[]; total: number }>(
      `/super-admin/subscription-history?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });
  const toast = useToast();
  const loading = loadingPlans || loadingRevenue;
  const [saving, setSaving] = useState(false);

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [monthlyPriceUsd, setMonthlyPriceUsd] = useState('79');
  const [annualPriceUsd, setAnnualPriceUsd] = useState('790');
  const [monthlyShipmentLimit, setMonthlyShipmentLimit] = useState('10000');
  const [maxBranches, setMaxBranches] = useState('5');
  const [maxUsers, setMaxUsers] = useState('25');
  const [trialDays, setTrialDays] = useState('14');
  const [featuresText, setFeaturesText] = useState('COD Ledger, Bulk Import, Public Tracking');

  const resetForm = () => {
    setEditingPlanId(null);
    setCode('');
    setName('');
    setMonthlyPriceUsd('79');
    setAnnualPriceUsd('790');
    setMonthlyShipmentLimit('10000');
    setMaxBranches('5');
    setMaxUsers('25');
    setTrialDays('14');
    setFeaturesText('COD Ledger, Bulk Import, Public Tracking');
  };

  const loadData = async () => {
    setLoadingRevenue(true);
    try {
      const [revenueData] = await Promise.all([
        apiRequest<RevenueSummary>('/super-admin/subscription-revenue'),
        reloadPlans(),
        reloadInvoices(),
        reloadHistory(),
      ]);
      setRevenue(revenueData.data);
    } catch (err) {
      toast.error(parseApiError(err, 'Failed to load subscription plans and billing records.').summary);
    } finally {
      setLoadingRevenue(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();

    if (code.trim().length < 2) {
      toast.error('Plan code must be at least 2 characters.');
      return;
    }
    if (name.trim().length < 2) {
      toast.error('Display name must be at least 2 characters.');
      return;
    }
    if (Number(monthlyPriceUsd) < 0 || Number(annualPriceUsd) < 0) {
      toast.error('Monthly and annual prices must be 0 or greater.');
      return;
    }
    if (Number(monthlyShipmentLimit) < 100) {
      toast.error('Monthly shipments limit must be at least 100.');
      return;
    }
    if (Number(trialDays) < 0 || Number(trialDays) > 90) {
      toast.error('Trial days must be between 0 and 90.');
      return;
    }
    if (Number(maxBranches) < 1 || Number(maxUsers) < 1) {
      toast.error('Max branches and max users must be at least 1.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/super-admin/plans', {
        method: 'POST',
        body: JSON.stringify({
          ...(editingPlanId ? { id: editingPlanId } : {}),
          code: code.trim().toUpperCase(),
          name: name.trim(),
          monthlyPriceUsd: Number(monthlyPriceUsd),
          annualPriceUsd: Number(annualPriceUsd),
          monthlyShipmentLimit: Number(monthlyShipmentLimit),
          maxBranches: Number(maxBranches),
          maxUsers: Number(maxUsers),
          trialDays: Number(trialDays),
          features: featuresText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      toast.success(`Plan "${name.trim()}" ${editingPlanId ? 'updated' : 'saved'}.`);
      resetForm();
      await loadData();
    } catch (err) {
      toast.error(parseApiError(err, 'Failed to save subscription plan.').summary);
    } finally {
      setSaving(false);
    }
  };

  const prefillPlan = (plan: SubscriptionPlan) => {
    setEditingPlanId(plan.id);
    setCode(plan.code);
    setName(plan.name);
    setMonthlyPriceUsd(String(plan.monthlyPriceUsd));
    setAnnualPriceUsd(String(plan.annualPriceUsd));
    setMonthlyShipmentLimit(String(plan.monthlyShipmentLimit));
    setMaxBranches(String(plan.maxBranches));
    setMaxUsers(String(plan.maxUsers));
    setTrialDays(String(plan.trialDays));
    setFeaturesText((plan.features ?? []).join(', '));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans & Subscription Billing"
        subtitle="Manage SaaS subscription tiers, tenant invoices, and subscription change history."
        breadcrumbs={[{ label: 'Super Admin', to: '/super-admin' }, { label: 'Plans & Billing' }]}
        actions={
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {revenue && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">Active Subscriptions</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{revenue.activeSubscriptions}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">Trial Subscriptions</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{revenue.trialSubscriptions}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Invoiced (USD)</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              ${Number(revenue.totalInvoicedUsd).toLocaleString()}
            </p>
          </Card>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              {editingPlanId ? (
                <Pencil className="h-4 w-4 text-[#E8501C]" />
              ) : (
                <Plus className="h-4 w-4 text-[#E8501C]" />
              )}
              {editingPlanId ? 'Update Subscription Plan' : 'Create or Update Plan'}
            </h2>
            {(editingPlanId || code || name) && (
              <button
                type="button"
                onClick={resetForm}
                title="Clear form and cancel editing"
                aria-label="Clear form and cancel editing"
                className="group relative inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
                <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                  Clear form
                </span>
              </button>
            )}
          </div>
          <form noValidate onSubmit={handleSavePlan} className="mt-4 space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Plan Code</label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="GROWTH_US"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Display Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Growth USA"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Monthly (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={monthlyPriceUsd}
                  onChange={(e) => setMonthlyPriceUsd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Annual (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={annualPriceUsd}
                  onChange={(e) => setAnnualPriceUsd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Monthly Shipments
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={monthlyShipmentLimit}
                  onChange={(e) => setMonthlyShipmentLimit(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Trial Days</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  required
                  value={trialDays}
                  onChange={(e) => setTrialDays(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Max Branches</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={maxBranches}
                  onChange={(e) => setMaxBranches(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Max Users</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={maxUsers}
                  onChange={(e) => setMaxUsers(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Features (comma-separated)
              </label>
              <input
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#E8501C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#D14313] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Subscription Plan'}
            </button>
          </form>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CreditCard className="h-4 w-4 text-[#E8501C]" />
            Subscription Catalog ({totalPlans})
          </h2>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading plans...</p>
          ) : plans.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No subscription plans configured yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Plan</th>
                    <th className="py-2 pr-3 font-medium">Monthly</th>
                    <th className="py-2 pr-3 font-medium">Annual</th>
                    <th className="py-2 pr-3 font-medium">Limits</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {plans.map((p) => {
                    const isEditing = editingPlanId === p.id;
                    return (
                    <tr
                      key={p.id}
                      className={
                        isEditing
                          ? 'bg-slate-100/90 ring-1 ring-inset ring-slate-300 transition-colors'
                          : 'transition-colors hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pr-3 pl-2">
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-[11px] text-slate-500">{p.code}</p>
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-800">
                        ${Number(p.monthlyPriceUsd).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        ${Number(p.annualPriceUsd).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {p.monthlyShipmentLimit.toLocaleString()} ships · {p.maxBranches} br ·{' '}
                        {p.maxUsers} usr
                      </td>
                      <td className="py-2.5 pr-2 text-right">
                        <button
                          type="button"
                          onClick={() => prefillPlan(p)}
                          title="Edit plan"
                          aria-label={`Edit ${p.name}`}
                          className={`group relative inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                            isEditing
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                            Edit
                          </span>
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pagination
                page={plansPage}
                limit={plansLimit}
                total={totalPlans}
                onPageChange={setPlansPage}
                onLimitChange={setPlansLimit}
                itemLabel="plans"
              />
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Receipt className="h-4 w-4 text-[#E8501C]" />
            Subscription Invoices
          </h2>
          {totalInvoices === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No subscription invoices issued yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Invoice #</th>
                    <th className="py-2 pr-3 font-medium">Tenant</th>
                    <th className="py-2 pr-3 font-medium">Plan</th>
                    <th className="py-2 pr-3 font-medium">Amount</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-slate-800">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2 pr-3 text-slate-700">{inv.tenant?.name ?? '—'}</td>
                      <td className="py-2 pr-3 text-slate-600">{inv.planName}</td>
                      <td className="py-2 pr-3 font-medium text-slate-800">
                        ${Number(inv.amountUsd).toLocaleString()}
                      </td>
                      <td className="py-2">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination
                page={invoicesPage}
                limit={invoicesLimit}
                total={totalInvoices}
                onPageChange={setInvoicesPage}
                onLimitChange={setInvoicesLimit}
                itemLabel="invoices"
              />
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">Subscription Change History</h2>
          {totalHistory === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No subscription changes recorded yet.</p>
          ) : (
            <>
              <div className="mt-4 space-y-2.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {item.tenant?.name ?? 'Tenant'} — {item.planName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.status} · {item.billingInterval}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
              <Pagination
                page={historyPage}
                limit={historyLimit}
                total={totalHistory}
                onPageChange={setHistoryPage}
                onLimitChange={setHistoryLimit}
                itemLabel="records"
              />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
