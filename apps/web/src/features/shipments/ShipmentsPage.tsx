import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { Download, Plus, Search, Upload } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';

interface ShipmentRow {
  id: string;
  shipmentRef: string | null;
  trackingNumber: string;
  status: string;
  selectedService: string;
  paymentType: string;
  codAmountUsd: string;
  senderName: string;
  receiverName: string;
  originCity: string;
  destinationCity: string;
  createdAt: string;
}

const FILTER_STORAGE_KEY = 'lakasflow_shipment_filters_v1';

export function ShipmentsPage() {
  const { hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search');
  const saved = (() => {
    try {
      const raw = localStorage.getItem(FILTER_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  })();

  const [search, setSearch] = useState(urlSearch ?? saved.search ?? '');
  const [status, setStatus] = useState(saved.status ?? '');
  const [customerName, setCustomerName] = useState(saved.customerName ?? '');
  const [dateFrom, setDateFrom] = useState(saved.dateFrom ?? '');
  const [dateTo, setDateTo] = useState(saved.dateTo ?? '');
  const [sortBy, setSortBy] = useState<'createdAt' | 'status' | 'trackingNumber'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hubs, setHubs] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [bulkHubId, setBulkHubId] = useState('');

  useEffect(() => {
    if (!hasPermission('hubs:view')) return;
    apiRequest<Array<{ id: string; code: string; name: string }>>('/hubs')
      .then((res) => setHubs(res.data ?? []))
      .catch(() => {});
  }, [hasPermission]);

  const saveFilters = () => {
    localStorage.setItem(
      FILTER_STORAGE_KEY,
      JSON.stringify({ search, status, customerName, dateFrom, dateTo }),
    );
    setBulkNotice('Filter preferences saved.');
  };

  const {
    items,
    total,
    page,
    limit,
    error: loadError,
    setPage,
    setLimit,
    reload,
  } = useBackendPagination<ShipmentRow>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
        sortBy,
        sortOrder,
      });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      if (customerName.trim()) params.set('customerName', customerName.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await apiRequest<{ items: ShipmentRow[]; total: number }>(
        `/shipments?${params.toString()}`,
      );
      return { items: res.data.items, total: res.data.total };
    },
    [search, status, customerName, dateFrom, dateTo, sortBy, sortOrder],
  );

  useEffect(() => {
    if (urlSearch !== null) {
      setSearch(urlSearch);
      setPage(1);
    }
  }, [urlSearch, setPage]);

  useEffect(() => {
    if (loadError) setError(loadError);
  }, [loadError]);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else if (next.size < 50) next.add(id);
    setSelectedIds(next);
  };

  const runBulkAction = async (action: 'MARK_IN_TRANSIT' | 'CANCEL' | 'ASSIGN_HUB') => {
    if (selectedIds.size === 0) return;
    if (action === 'ASSIGN_HUB' && !bulkHubId) {
      setError('Select a destination hub before assigning.');
      return;
    }
    setError(null);
    setBulkNotice(null);
    try {
      const res = await apiRequest<{ affected: number }>('/shipments/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          shipmentIds: Array.from(selectedIds),
          action,
          ...(action === 'CANCEL' ? { reason: 'Bulk operational cancellation' } : {}),
          ...(action === 'ASSIGN_HUB' ? { hubId: bulkHubId } : {}),
        }),
      });
      setBulkNotice(`Bulk action "${action}" applied to ${res.data.affected} shipment(s).`);
      setSelectedIds(new Set());
      await reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Bulk action failed');
    }
  };

  const exportUrl = (() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status) params.set('status', status);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    const base = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
    return `${base}/shipments/export?${params.toString()}`;
  })();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shipments"
        subtitle="Search, filter, sort, bulk-manage, and export tenant shipments."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Shipments' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {hasPermission('shipments:export') &&
              (items.length === 0 ? (
                <button
                  type="button"
                  disabled
                  title="No shipments available to export"
                  className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-400 opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              ) : (
                <a
                  href={exportUrl}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </a>
              ))}
            {hasPermission('shipments:create') && (
              <>
                <Link
                  to="/app/shipments/import"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Bulk Import
                </Link>
                <Link
                  to="/app/shipments/new"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Shipment
                </Link>
              </>
            )}
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {error}
        </div>
      )}
      {bulkNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          {bulkNotice}
        </div>
      )}

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Waybill, ref, sender, receiver, city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-[#EAE7E1] pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="PENDING_PICKUP">PENDING_PICKUP</option>
            <option value="IN_TRANSIT">IN_TRANSIT</option>
            <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
            <option value="DELIVERED">DELIVERED</option>
            <option value="FAILED_DELIVERY">FAILED_DELIVERY</option>
            <option value="RTO">RTO</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          <input
            type="text"
            placeholder="Customer filter..."
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
          />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Date from"
            className="rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-xs"
          />
          <div className="flex gap-1.5">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Date to"
              className="flex-1 rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-xs"
            />
            <button
              type="button"
              onClick={saveFilters}
              className="rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-[11px] font-medium hover:bg-slate-50"
            >
              Save
            </button>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Sort:</span>
            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(':');
                setSortBy(f as typeof sortBy);
                setSortOrder(o as typeof sortOrder);
              }}
              className="rounded border border-[#EAE7E1] bg-white px-2 py-1"
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="createdAt:asc">Oldest first</option>
              <option value="trackingNumber:asc">Tracking # (A-Z)</option>
              <option value="status:asc">Status</option>
            </select>
          </div>

          {selectedIds.size > 0 && hasPermission('shipments:update') && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#111827]">{selectedIds.size} selected:</span>
              <button
                type="button"
                onClick={() => void runBulkAction('MARK_IN_TRANSIT')}
                className="rounded bg-[#E8501C] px-2.5 py-1 text-white hover:bg-[#D44414]"
              >
                Mark In Transit
              </button>
              {hubs.length > 0 && (
                <div className="flex items-center gap-1">
                  <select
                    value={bulkHubId}
                    onChange={(e) => setBulkHubId(e.target.value)}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    <option value="">Select hub...</option>
                    {hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.code} — {h.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void runBulkAction('ASSIGN_HUB')}
                    className="rounded bg-slate-800 px-2.5 py-1 text-white hover:bg-slate-700"
                  >
                    Assign Hub
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => void runBulkAction('CANCEL')}
                className="rounded bg-rose-600 px-2.5 py-1 text-white hover:bg-rose-500"
              >
                Cancel Selected
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE7E1] uppercase text-slate-500">
                <th className="py-2.5 pr-3">Sel</th>
                <th className="py-2.5 pr-4">Tracking / Ref</th>
                <th className="py-2.5 pr-4">Route</th>
                <th className="py-2.5 pr-4">Parties</th>
                <th className="py-2.5 pr-4">Payment</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {items.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 pr-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(s.id)}
                      onChange={() => toggleSelect(s.id)}
                      aria-label={`Select ${s.trackingNumber}`}
                    />
                  </td>
                  <td className="py-3 pr-4">
                    <Link
                      to={`/app/shipments/${s.id}`}
                      className="font-mono font-semibold text-brand-600 hover:underline"
                    >
                      {s.trackingNumber}
                    </Link>
                    {s.shipmentRef && (
                      <p className="font-mono text-[11px] text-slate-400">{s.shipmentRef}</p>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-slate-700">
                    {s.originCity} → {s.destinationCity}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">
                    {s.senderName} → {s.receiverName}
                  </td>
                  <td className="py-3 pr-4 text-slate-700">
                    {s.paymentType}
                    {s.paymentType === 'COD' ? ` ($${s.codAmountUsd})` : ''}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge
                      label={s.status}
                      tone={
                        s.status === 'DELIVERED'
                          ? 'success'
                          : s.status === 'CANCELLED'
                            ? 'danger'
                            : 'info'
                      }
                    />
                  </td>
                  <td className="py-3">
                    <Link
                      to={`/app/shipments/${s.id}`}
                      className="rounded border border-[#EAE7E1] px-2.5 py-1 font-medium hover:bg-slate-50"
                    >
                      Open
                    </Link>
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
          itemLabel="shipments"
        />
      </Card>
    </div>
  );
}
