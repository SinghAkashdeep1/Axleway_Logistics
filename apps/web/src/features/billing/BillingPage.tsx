import React, { useEffect, useState } from 'react';
import { Banknote, CreditCard, FileText, Layers, Receipt } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination';
import { useBackendPagination } from '../../hooks/usePagination';
import { apiRequest, downloadApiFile } from '../../lib/apiClient';
import { useBannerToasts } from '../../components/feedback/ToastContext';
import { useAuth } from '../auth/AuthContext';
import { useLocation } from 'react-router-dom';

interface FinancialSummary {
  currency: string;
  shipmentRevenueUsd: number;
  outstandingInvoicesUsd: number;
  paidInvoiceCount: number;
  openInvoiceCount: number;
  codPendingUsd: number;
  codCollectedUnsettledUsd: number;
  codSettledUsd: number;
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  shipmentId: string;
  subtotalUsd: string | number;
  taxUsd: string | number;
  totalUsd: string | number;
  status: string;
  issuedAt: string;
  customer?: { name: string; customerCode: string } | null;
}

interface CodRecordRow {
  id: string;
  shipmentId: string;
  codAmountUsd: string | number;
  collectedAmountUsd: string | number;
  status: 'PENDING' | 'COLLECTED' | 'SETTLED';
  settlement?: { settlementRef: string } | null;
}

interface PaymentTxRow {
  id: string;
  provider: string;
  providerRef?: string | null;
  amountUsd: string | number;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  createdAt: string;
  invoice?: { invoiceNumber: string };
}

interface SubscriptionPlanRow {
  id: string;
  code: string;
  name: string;
  monthlyPriceUsd: string | number;
  annualPriceUsd: string | number;
  monthlyShipmentLimit: number;
  maxBranches: number;
  maxUsers: number;
  features: string[];
  trialDays: number;
}

interface TenantSubscriptionRow {
  id: string;
  planName: string;
  status: string;
  billingInterval: 'MONTHLY' | 'ANNUAL';
  monthlyShipmentLimit: number;
  maxBranches: number;
  maxUsers: number;
  startsAt: string;
  endsAt?: string | null;
  stripeCustomerId?: string | null;
}

interface SubscriptionInvoiceRow {
  id: string;
  invoiceNumber: string;
  planName: string;
  amountUsd: string | number;
  status: string;
  periodStart: string;
  periodEnd: string;
  paidAt?: string | null;
}

export const BillingPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const subscriptionLocked = Boolean(
    user &&
    !user.isPlatformAdmin &&
    user.subscriptionStatus &&
    user.subscriptionStatus !== 'ACTIVE' &&
    user.subscriptionStatus !== 'TRIAL',
  );
  const subscriptionTooltip = 'You need an active subscription to access this tab.';
  const [tab, setTab] = useState<'invoices' | 'cod' | 'payments' | 'subscription'>(
    subscriptionLocked ? 'subscription' : 'invoices',
  );
  const location = useLocation();
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlanRow[]>([]);
  const [subscription, setSubscription] = useState<TenantSubscriptionRow | null>(null);
  const [subInvoices, setSubInvoices] = useState<SubscriptionInvoiceRow[]>([]);
  const [billingInterval, setBillingInterval] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [checkoutBusyId, setCheckoutBusyId] = useState<string | null>(null);
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [selectedCodIds, setSelectedCodIds] = useState<string[]>([]);
  const [shipments, setShipments] = useState<
    Array<{ id: string; trackingNumber: string; paymentType: string; codAmountUsd: string }>
  >([]);
  const [newInvShipmentId, setNewInvShipmentId] = useState('');
  const [newInvSubtotal, setNewInvSubtotal] = useState('');
  const [codCollectShipmentId, setCodCollectShipmentId] = useState('');
  const [codCollectAmount, setCodCollectAmount] = useState('');
  const [codCollectNotes, setCodCollectNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useBannerToasts(error, setError, notice, setNotice);
  useEffect(() => {
    if (location.hash !== '#available-plans') return;

    const scrollToPlans = () => {
      document.getElementById('available-plans')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    };

    const timer = window.setTimeout(scrollToPlans, 500);

    return () => window.clearTimeout(timer);
  }, [location.hash, loading, tab]);
  const {
    items: invoices,
    total: totalInvoices,
    page: invoicesPage,
    limit: invoicesLimit,
    setPage: setInvoicesPage,
    setLimit: setInvoicesLimit,
    reload: reloadInvoices,
  } = useBackendPagination<InvoiceRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: InvoiceRow[]; total: number }>(
      `/billing/invoices?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const {
    items: codRecords,
    total: totalCod,
    page: codPage,
    limit: codLimit,
    setPage: setCodPage,
    setLimit: setCodLimit,
    reload: reloadCod,
  } = useBackendPagination<CodRecordRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: CodRecordRow[]; total: number }>(
      `/billing/cod?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const {
    items: payments,
    total: totalPayments,
    page: paymentsPage,
    limit: paymentsLimit,
    setPage: setPaymentsPage,
    setLimit: setPaymentsLimit,
    reload: reloadPayments,
  } = useBackendPagination<PaymentTxRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: PaymentTxRow[]; total: number }>(
      `/billing/payments?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const loadAll = async () => {
    try {
      setLoading(true);
      setError(null);
      const [sum, shRes, gwRes, plansRes, subRes] = await Promise.all([
        apiRequest<FinancialSummary>('/billing/summary'),
        apiRequest<{
          items: Array<{ id: string; trackingNumber: string; paymentType: string; codAmountUsd: string }>;
        }>('/shipments?limit=50').catch(() => ({ data: { items: [] } })),
        apiRequest<{ stripeConfigured: boolean }>('/billing/gateway-status').catch(() => ({
          data: { stripeConfigured: false },
        })),
        apiRequest<SubscriptionPlanRow[]>('/subscriptions/plans').catch(() => ({ data: [] })),
        apiRequest<{
          subscription: TenantSubscriptionRow | null;
          invoices: SubscriptionInvoiceRow[];
          stripeConfigured: boolean;
        }>('/subscriptions/current').catch(() => ({
          data: { subscription: null, invoices: [], stripeConfigured: false },
        })),
        reloadInvoices(),
        reloadCod(),
        reloadPayments(),
      ]);
      setSummary(sum.data);
      setShipments(shRes.data.items ?? []);
      setStripeConfigured(gwRes.data.stripeConfigured || subRes.data.stripeConfigured);
      setPlans(plansRes.data ?? []);
      setSubscription(subRes.data.subscription);
      setSubInvoices(subRes.data.invoices ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load billing data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    if (subscriptionLocked) {
      setTab('subscription');
    } else if (requestedTab === 'subscription' || requestedTab === 'cod' || requestedTab === 'payments') {
      setTab(requestedTab);
    }
    const paymentStatus = params.get('payment');
    const subStatus = params.get('subscription');
    const sessionId = params.get('session_id');

    const init = async () => {
      if (sessionId && (paymentStatus === 'success' || subStatus === 'success')) {
        try {
          const verified = await apiRequest<{ verified: boolean; kind?: string }>(
            '/billing/stripe/verify-session',
            {
              method: 'POST',
              body: JSON.stringify({ sessionId }),
            },
          );
          if (verified.data.verified) {
            await refreshUser();
            setNotice(
              subStatus === 'success'
                ? 'Payment confirmed! Your subscription plan is now active.'
                : 'Payment confirmed! Invoice marked as PAID.',
            );
          } else {
            setNotice('Checkout returned; payment is still pending confirmation.');
          }
          window.history.replaceState(
            {},
            '',
            requestedTab ? `/app/billing?tab=${encodeURIComponent(requestedTab)}` : '/app/billing',
          );
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to verify payment');
        }
      } else if (paymentStatus === 'cancelled') {
        setNotice('Invoice payment was cancelled.');
      } else if (subStatus === 'cancelled') {
        setNotice('Subscription checkout was cancelled.');
      }
      await loadAll();
    };

    void init();
  }, []);

  const handleInitiatePayment = async (invoiceId: string) => {
    try {
      setError(null);
      setCheckoutBusyId(invoiceId);
      const provider = stripeConfigured ? 'STRIPE' : 'STRIPE_DEMO';
      const res = await apiRequest<{ checkoutUrl?: string }>('/billing/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({ invoiceId, provider }),
      });
      if (stripeConfigured && res.data.checkoutUrl) {
        window.location.assign(res.data.checkoutUrl);
        return;
      }
      setNotice(
        `Payment initiated (PENDING webhook verification). Demo checkout: ${res.data.checkoutUrl ?? 'created'}`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initiate payment');
    } finally {
      setCheckoutBusyId(null);
    }
  };

  const handleSubscriptionCheckout = async (planCode: string) => {
    try {
      setError(null);
      setCheckoutBusyId(planCode);
      const res = await apiRequest<{ checkoutUrl: string }>('/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ planCode, billingInterval }),
      });
      if (res.data.checkoutUrl) {
        window.location.assign(res.data.checkoutUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start subscription checkout');
    } finally {
      setCheckoutBusyId(null);
    }
  };

  const handleSettleCod = async () => {
    if (selectedCodIds.length === 0) return;
    try {
      setError(null);
      await apiRequest('/billing/cod/settle', {
        method: 'POST',
        body: JSON.stringify({ codRecordIds: selectedCodIds, notes: 'Batch settlement' }),
      });
      setSelectedCodIds([]);
      setNotice('COD records settled successfully.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to settle COD records');
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvShipmentId) {
      setError('Please select a shipment to generate an invoice.');
      return;
    }
    if (newInvSubtotal && (Number.isNaN(Number(newInvSubtotal)) || Number(newInvSubtotal) < 0)) {
      setError('Override subtotal must be a valid non-negative amount.');
      return;
    }
    try {
      setError(null);
      await apiRequest('/billing/invoices', {
        method: 'POST',
        body: JSON.stringify({
          shipmentId: newInvShipmentId,
          ...(newInvSubtotal ? { subtotalUsd: Number(newInvSubtotal) } : {}),
        }),
      });
      setNewInvShipmentId('');
      setNewInvSubtotal('');
      setNotice('Shipment invoice generated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invoice');
    }
  };

  const handleCollectCod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codCollectShipmentId) {
      setError('Please select a COD shipment.');
      return;
    }
    if (!codCollectAmount || Number.isNaN(Number(codCollectAmount)) || Number(codCollectAmount) <= 0) {
      setError('Please enter a valid collected amount greater than 0.');
      return;
    }
    try {
      setError(null);
      await apiRequest('/billing/cod/collect', {
        method: 'POST',
        body: JSON.stringify({
          shipmentId: codCollectShipmentId,
          collectedAmountUsd: Number(codCollectAmount),
          notes: codCollectNotes.trim() || undefined,
        }),
      });
      setCodCollectShipmentId('');
      setCodCollectAmount('');
      setCodCollectNotes('');
      setNotice('COD collection recorded.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record COD collection');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Finance, COD & Billing (USD)</h1>
        <p className="text-sm text-slate-600">
          Shipment invoicing, Cash-on-Delivery reconciliation, and adapter-based payment tracking.
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="hero-kpi-card rounded-[18px] p-4 text-white shadow-[0_6px_18px_rgba(224,74,24,0.22)]">
            <div className="text-[12px] font-medium text-white/90">Paid Shipment Revenue</div>
            <div className="mt-2.5 text-[24px] font-bold leading-none tracking-[-0.025em] tabular-nums text-white">
              ${summary.shipmentRevenueUsd.toFixed(2)}
            </div>
            <div className="mt-2 text-[11px] text-white/80">{summary.paidInvoiceCount} paid invoices</div>
          </div>
          <div className="portal-kpi-card">
            <div className="text-[12px] font-medium text-[#4B5563]">Outstanding Invoices</div>
            <div className="mt-2.5 text-[24px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#D95B26]">
              ${summary.outstandingInvoicesUsd.toFixed(2)}
            </div>
            <div className="mt-2 text-[11px] text-[#8A8F98]">{summary.openInvoiceCount} open invoices</div>
          </div>
          <div className="portal-kpi-card">
            <div className="text-[12px] font-medium text-[#4B5563]">COD Collected (Unsettled)</div>
            <div className="mt-2.5 text-[24px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
              ${summary.codCollectedUnsettledUsd.toFixed(2)}
            </div>
            <div className="mt-2 text-[11px] text-[#8A8F98]">Pending remittance</div>
          </div>
          <div className="portal-kpi-card">
            <div className="text-[12px] font-medium text-[#4B5563]">COD Settled</div>
            <div className="mt-2.5 text-[24px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#15803D]">
              ${summary.codSettledUsd.toFixed(2)}
            </div>
            <div className="mt-2 text-[11px] text-[#8A8F98]">Reconciled balance</div>
          </div>
        </div>
      )}

      <div className="portal-tab-bar">
        {(
          [
            { id: 'invoices', label: `Invoices (${invoices.length})`, icon: FileText },
            { id: 'cod', label: `COD Ledger (${codRecords.length})`, icon: Banknote },
            { id: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
          ] as const
        ).map(({ id, label, icon: TabIcon }) => (
          <div key={id} className="group relative inline-flex">
            <button
              type="button"
              disabled={subscriptionLocked}
              title={subscriptionLocked ? subscriptionTooltip : undefined}
              onClick={() => {
                if (!subscriptionLocked) setTab(id);
              }}
              className={`portal-tab ${tab === id ? 'portal-tab-active' : ''} ${subscriptionLocked ? 'cursor-not-allowed opacity-50' : ''
                }`}
            >
              <TabIcon className="h-3.5 w-3.5" /> {label}
            </button>
            {subscriptionLocked && (
              <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-lg group-hover:block"
              >
                {subscriptionTooltip}
              </span>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => setTab('subscription')}
          className={`portal-tab ${tab === 'subscription' ? 'portal-tab-active' : ''}`}
        >
          <Layers className="h-3.5 w-3.5" /> Subscription Plan
        </button>
      </div>

      {loading && !summary && !error && (
        <div className="rounded-xl border border-[#EAE7E1] bg-white p-8 text-center text-sm text-slate-500">
          Loading billing and COD records...
        </div>
      )}

      {tab === 'invoices' && (
        <div className="space-y-4">
          <form
            noValidate
            onSubmit={handleCreateInvoice}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EAE7E1] bg-white p-4 text-xs shadow-sm"
          >
            <span className="font-semibold text-slate-700">Generate Invoice:</span>
            <select
              required
              value={newInvShipmentId}
              onChange={(e) => setNewInvShipmentId(e.target.value)}
              className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1.5"
            >
              <option value="">-- Select Shipment --</option>
              {shipments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.trackingNumber} ({s.paymentType})
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              min={0}
              placeholder="Override Subtotal USD (optional)"
              value={newInvSubtotal}
              onChange={(e) => setNewInvSubtotal(e.target.value)}
              className="w-48 rounded border border-[#EAE7E1] px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#111827] px-3 py-1.5 font-semibold text-white"
            >
              Create Invoice
            </button>
          </form>
          <div className="overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
            {invoices.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No invoices generated yet.</div>
            ) : (
              <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Total (USD)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3">{inv.customer?.name ?? 'Walk-in / Shipment'}</td>
                      <td className="px-4 py-3 font-mono">${Number(inv.totalUsd).toFixed(2)}</td>
                      <td className="px-4 py-3">{inv.status}</td>
                      <td className="px-4 py-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadApiFile(
                              `/billing/invoices/${inv.id}/pdf`,
                              `${inv.invoiceNumber || 'invoice'}.pdf`,
                            ).catch((err) => setError(err instanceof Error ? err.message : 'Failed to download invoice'))
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Receipt className="h-3.5 w-3.5" /> PDF
                        </button>
                        {inv.status !== 'PAID' && (
                          <button
                            type="button"
                            disabled={checkoutBusyId === inv.id}
                            onClick={() => void handleInitiatePayment(inv.id)}
                            className="rounded bg-[#E8501C] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#D44414] disabled:opacity-60"
                          >
                            {checkoutBusyId === inv.id
                              ? 'Redirecting...'
                              : stripeConfigured
                                ? 'Pay Now'
                                : 'Initiate Payment (Demo)'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {totalInvoices > 0 && (
              <div className="px-4 pb-3">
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
          </div>
        </div>
      )}

      {tab === 'cod' && (
        <div className="space-y-3">
          <form
            noValidate
            onSubmit={handleCollectCod}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EAE7E1] bg-white p-4 text-xs shadow-sm"
          >
            <span className="font-semibold text-slate-700">Record COD Collection:</span>
            <select
              required
              value={codCollectShipmentId}
              onChange={(e) => {
                const sid = e.target.value;
                setCodCollectShipmentId(sid);
                const found = shipments.find((s) => s.id === sid);
                if (found?.codAmountUsd) setCodCollectAmount(String(found.codAmountUsd));
              }}
              className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1.5"
            >
              <option value="">-- Select COD Shipment --</option>
              {shipments
                .filter((s) => s.paymentType === 'COD')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.trackingNumber} (${s.codAmountUsd})
                  </option>
                ))}
            </select>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Collected USD"
              value={codCollectAmount}
              onChange={(e) => setCodCollectAmount(e.target.value)}
              className="w-32 rounded border border-[#EAE7E1] px-2.5 py-1.5"
            />
            <input
              placeholder="Notes (optional)"
              value={codCollectNotes}
              onChange={(e) => setCodCollectNotes(e.target.value)}
              className="flex-1 rounded border border-[#EAE7E1] px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#E8501C] px-3 py-1.5 font-semibold text-white"
            >
              Record Collection
            </button>
          </form>
          {selectedCodIds.length > 0 && (
            <div className="flex items-center justify-between rounded-lg bg-[#FEF3EB] px-4 py-2.5 text-sm">
              <span>{selectedCodIds.length} collected COD record(s) selected</span>
              <button
                type="button"
                onClick={() => void handleSettleCod()}
                className="rounded-full bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Settle Selected Batch
              </button>
            </div>
          )}
          <div className="overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
            {codRecords.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No COD records yet.</div>
            ) : (
              <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Select</th>
                    <th className="px-4 py-3">Shipment ID</th>
                    <th className="px-4 py-3">COD Amount</th>
                    <th className="px-4 py-3">Collected</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {codRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          disabled={rec.status !== 'COLLECTED'}
                          checked={selectedCodIds.includes(rec.id)}
                          onChange={(e) =>
                            setSelectedCodIds((prev) =>
                              e.target.checked
                                ? [...prev, rec.id]
                                : prev.filter((id) => id !== rec.id),
                            )
                          }
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{rec.shipmentId}</td>
                      <td className="px-4 py-3 font-mono">
                        ${Number(rec.codAmountUsd).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        ${Number(rec.collectedAmountUsd).toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        {rec.status}
                        {rec.settlement ? ` (${rec.settlement.settlementRef})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {totalCod > 0 && (
              <div className="px-4 pb-3">
                <Pagination
                  page={codPage}
                  limit={codLimit}
                  total={totalCod}
                  onPageChange={setCodPage}
                  onLimitChange={setCodLimit}
                  itemLabel="COD records"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
          {payments.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No payment transactions yet.
            </div>
          ) : (
            <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Amount (USD)</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {payments.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-3 font-mono">{tx.invoice?.invoiceNumber ?? 'N/A'}</td>
                    <td className="px-4 py-3">{tx.provider}</td>
                    <td className="px-4 py-3 font-mono text-xs">{tx.providerRef ?? '-'}</td>
                    <td className="px-4 py-3 font-mono">${Number(tx.amountUsd).toFixed(2)}</td>
                    <td className="px-4 py-3">{tx.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {totalPayments > 0 && (
            <div className="px-4 pb-3">
              <Pagination
                page={paymentsPage}
                limit={paymentsLimit}
                total={totalPayments}
                onPageChange={setPaymentsPage}
                onLimitChange={setPaymentsLimit}
                itemLabel="payments"
              />
            </div>
          )}
        </div>
      )}

      {tab === 'subscription' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Current Workspace Subscription
                </div>
                <div className="mt-1 flex items-center gap-2.5">
                  <span className="text-lg font-bold text-[#111827]">
                    {subscription?.planName ?? 'No active plan'}
                  </span>
                  {subscription && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      {subscription.status} · {subscription.billingInterval}
                    </span>
                  )}
                </div>
                {subscription && (
                  <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                    <p>
                      Limits: {subscription.monthlyShipmentLimit.toLocaleString()} shipments/mo ·{' '}
                      {subscription.maxBranches} branches · {subscription.maxUsers} users
                    </p>
                    <p>
                      Started: {new Date(subscription.startsAt).toLocaleDateString()}
                      {subscription.endsAt
                        ? ` · Renews: ${new Date(subscription.endsAt).toLocaleDateString()}`
                        : ''}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {subInvoices[0] && (
                  <button
                    type="button"
                    onClick={() =>
                      void downloadApiFile(
                        `/subscriptions/invoices/${subInvoices[0].id}/pdf`,
                        `${subInvoices[0].invoiceNumber || 'subscription-invoice'}.pdf`,
                      ).catch((err) => setError(err instanceof Error ? err.message : 'Failed to download invoice'))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Receipt className="h-3.5 w-3.5 text-[#E8501C]" />
                    Download Latest Invoice
                  </button>
                )}
              </div>
            </div>
            {!stripeConfigured && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Online payment gateway is not configured yet. Please contact your platform
                administrator to enable live checkout.
              </div>
            )}
          </div>

          <div
            id="available-plans"
            className="space-y-3 scroll-mt-24"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#111827]">Available Plans</h3>
              <div className="inline-flex rounded-lg border border-[#EAE7E1] bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setBillingInterval('MONTHLY')}
                  className={`rounded-md px-3 py-1 font-medium ${billingInterval === 'MONTHLY'
                    ? 'bg-[#111827] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingInterval('ANNUAL')}
                  className={`rounded-md px-3 py-1 font-medium ${billingInterval === 'ANNUAL'
                    ? 'bg-[#111827] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Annual
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {plans.map((plan) => {
                const price =
                  billingInterval === 'ANNUAL'
                    ? Number(plan.annualPriceUsd)
                    : Number(plan.monthlyPriceUsd);
                const isCurrent =
                  subscription?.planName === plan.name && subscription?.status === 'ACTIVE';
                const isSameInterval = isCurrent && subscription?.billingInterval === billingInterval;
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-xl bg-white p-5 shadow-sm ${isSameInterval
                      ? 'border-2 border-[#E8501C] ring-2 ring-[#E8501C]/15'
                      : 'border border-[#EAE7E1]'
                      }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-base font-bold text-[#111827]">{plan.name}</h4>
                        {isSameInterval ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Active Plan
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                            {plan.code}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-2xl font-bold text-[#111827]">
                        {price > 0 ? `$${price.toFixed(2)}` : 'Custom'}
                        {price > 0 && (
                          <span className="text-xs font-normal text-slate-500">
                            /{billingInterval === 'ANNUAL' ? 'yr' : 'mo'}
                          </span>
                        )}
                      </div>
                      <ul className="mt-3 space-y-1 text-xs text-slate-600">
                        <li>Up to {plan.monthlyShipmentLimit.toLocaleString()} shipments/mo</li>
                        <li>Up to {plan.maxBranches} branches</li>
                        <li>Up to {plan.maxUsers} users</li>
                        {plan.features.slice(0, 4).map((f) => (
                          <li key={f}>• {f}</li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={price <= 0 || isSameInterval || checkoutBusyId === plan.code}
                      onClick={() => void handleSubscriptionCheckout(plan.code)}
                      className="mt-4 w-full rounded-lg bg-[#E8501C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#D44414] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600"
                    >
                      {price <= 0
                        ? 'Contact Enterprise Sales'
                        : isSameInterval
                          ? 'Current Active Plan'
                          : checkoutBusyId === plan.code
                            ? 'Redirecting to checkout...'
                            : isCurrent
                              ? `Switch to ${billingInterval === 'ANNUAL' ? 'Annual' : 'Monthly'}`
                              : subscription?.status === 'ACTIVE'
                                ? 'Switch to This Plan'
                                : 'Subscribe Now'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {subInvoices.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
              <div className="border-b border-[#EAE7E1] px-4 py-3 text-xs font-semibold uppercase text-slate-600">
                Subscription Invoices
              </div>
              <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Amount (USD)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {subInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3">{inv.planName}</td>
                      <td className="px-4 py-3 font-mono">${Number(inv.amountUsd).toFixed(2)}</td>
                      <td className="px-4 py-3">{inv.status}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {new Date(inv.periodStart).toLocaleDateString()} –{' '}
                        {new Date(inv.periodEnd).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadApiFile(
                              `/subscriptions/invoices/${inv.id}/pdf`,
                              `${inv.invoiceNumber || 'subscription-invoice'}.pdf`,
                            ).catch((err) => setError(err instanceof Error ? err.message : 'Failed to download invoice'))
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Receipt className="h-3.5 w-3.5 text-[#E8501C]" /> PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
