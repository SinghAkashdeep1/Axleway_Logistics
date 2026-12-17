import React, { useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination';
import { useBackendPagination } from '../../hooks/usePagination';
import { apiRequest } from '../../lib/apiClient';
import { useBannerToasts } from '../../components/feedback/ToastContext';

interface CompanyAnalytics {
  currency: string;
  totalShipments: number;
  statusDistribution: Array<{ status: string; count: number }>;
  deliveryPerformance: {
    deliveredCount: number;
    failedDeliveryCount: number;
    rtoCount: number;
    deliverySuccessRate: number;
    failedDeliveryRate: number;
  };
  revenueSummary: {
    paidRevenueUsd: number;
    outstandingUsd: number;
  };
  codOverview: {
    pendingUsd: number;
    collectedUsd: number;
    settledUsd: number;
  };
  shipmentTrends: Array<{ bucket: string; count: number }>;
  exceptionTrends: Array<{ exceptionType: string; count: number }>;
  hubPerformance?: Array<{ hubId: string | null; count: number }>;
  agentPerformance?: Array<{ agentId: string; outcome: string; count: number }>;
  activeZonesCount: number;
}

interface ExportJobRow {
  id: string;
  reportType: string;
  format: string;
  status: string;
  rowCount: number;
  fileName?: string | null;
  createdAt: string;
}

export const ReportsAnalyticsPage: React.FC = () => {
  const [analytics, setAnalytics] = useState<CompanyAnalytics | null>(null);
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [reportType, setReportType] = useState('SHIPMENTS');
  const [format, setFormat] = useState<'CSV' | 'XLSX'>('CSV');
  const [previewRows, setPreviewRows] = useState<Array<Record<string, unknown>>>([]);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewLimit, setPreviewLimit] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useBannerToasts(error, setError, notice, setNotice);

  const {
    items: exportsList,
    total: totalExports,
    page: exportsPage,
    limit: exportsLimit,
    setPage: setExportsPage,
    setLimit: setExportsLimit,
    reload: reloadExports,
  } = useBackendPagination<ExportJobRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: ExportJobRow[]; total: number }>(
      `/reports/exports?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ granularity });
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const [anRes] = await Promise.all([
        apiRequest<CompanyAnalytics>(`/reports/analytics?${params.toString()}`),
        reloadExports(),
      ]);
      setAnalytics(anRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [granularity]);

  const handleQueueExport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await apiRequest('/reports/exports', {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          format,
          ...(dateFrom ? { dateFrom } : {}),
          ...(dateTo ? { dateTo } : {}),
        }),
      });
      setNotice(`Queued ${reportType} (${format}) export job.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to queue export');
    }
  };

  const loadPreviewPage = async (nextPage: number, nextLimit: number) => {
    try {
      setError(null);
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const res = await apiRequest<{
        items: Array<Record<string, unknown>>;
        total: number;
      }>(`/reports/preview/${reportType}?${params.toString()}`);
      setPreviewRows(Array.isArray(res.data.items) ? res.data.items : []);
      setPreviewTotal(res.data.total ?? 0);
      setPreviewPage(nextPage);
      setPreviewLimit(nextLimit);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report preview');
    }
  };

  const handleLoadPreview = async () => {
    await loadPreviewPage(1, previewLimit);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analytics & Operational Reports</h1>
          <p className="text-sm text-slate-600">
            Database-aggregated shipment KPIs, delivery trends, and asynchronous CSV/Excel exports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-2 rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
        <select
          value={granularity}
          onChange={(e) => setGranularity(e.target.value as 'day' | 'week' | 'month')}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        >
          <option value="day">Daily Trends</option>
          <option value="week">Weekly Trends</option>
          <option value="month">Monthly Trends</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white"
        >
          Apply Filters
        </button>
      </div>

      {loading && !analytics && !error && (
        <div className="rounded-xl border border-[#EAE7E1] bg-white p-8 text-center text-sm text-slate-500">
          Loading analytics and reports...
        </div>
      )}

      {analytics && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Shipments</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {analytics.totalShipments}
              </div>
              <div className="text-xs text-slate-500">
                Active Zones: {analytics.activeZonesCount}
              </div>
            </div>
            <div className="rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Delivery Success Rate</div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">
                {analytics.deliveryPerformance.deliverySuccessRate}%
              </div>
              <div className="text-xs text-slate-500">
                Failed: {analytics.deliveryPerformance.failedDeliveryRate}% · RTO:{' '}
                {analytics.deliveryPerformance.rtoCount}
              </div>
            </div>
            <div className="rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Paid Revenue (USD)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                ${analytics.revenueSummary.paidRevenueUsd.toFixed(2)}
              </div>
              <div className="text-xs text-slate-500">
                Open: ${analytics.revenueSummary.outstandingUsd.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">COD Settled (USD)</div>
              <div className="mt-1 text-2xl font-bold text-[#D95B26]">
                ${analytics.codOverview.settledUsd.toFixed(2)}
              </div>
              <div className="text-xs text-slate-500">
                Collected: ${analytics.codOverview.collectedUsd.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
                <BarChart3 className="h-4 w-4 text-[#E8501C]" /> Status Distribution
              </h2>
              <div className="space-y-2 text-sm">
                {analytics.statusDistribution.map((s) => (
                  <div key={s.status} className="flex items-center justify-between">
                    <span className="text-slate-700">{s.status}</span>
                    <span className="font-mono font-semibold text-slate-900">{s.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                Shipment Volume Trends ({granularity})
              </h2>
              {analytics.shipmentTrends.length === 0 ? (
                <p className="text-sm text-slate-500">No trend buckets in selected range.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  {analytics.shipmentTrends.map((t) => (
                    <div key={t.bucket} className="flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-600">{t.bucket}</span>
                      <span className="font-mono font-semibold text-slate-900">{t.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-bold text-slate-900">Hub Performance</h2>
              {!analytics.hubPerformance?.length ? (
                <p className="text-sm text-slate-500">No hub shipment volume recorded.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {analytics.hubPerformance.map((h, i) => (
                    <div key={h.hubId ?? i} className="flex justify-between">
                      <span className="font-mono text-slate-600">{h.hubId ?? 'Unassigned'}</span>
                      <span className="font-semibold text-slate-900">{h.count} shipments</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-bold text-slate-900">Agent Delivery Outcomes</h2>
              {!analytics.agentPerformance?.length ? (
                <p className="text-sm text-slate-500">No agent attempt metrics recorded.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {analytics.agentPerformance.map((a, i) => (
                    <div key={`${a.agentId}-${a.outcome}-${i}`} className="flex justify-between">
                      <span className="font-mono text-slate-600">
                        {a.agentId.slice(0, 8)}… · {a.outcome}
                      </span>
                      <span className="font-semibold text-slate-900">{a.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <FileSpreadsheet className="h-4 w-4 text-[#E8501C]" /> Asynchronous Report Exports
          </h2>
          <form noValidate onSubmit={handleQueueExport} className="flex flex-wrap items-center gap-2">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] px-3 py-1.5 text-sm"
            >
              <option value="SHIPMENTS">Shipments Report</option>
              <option value="DELIVERIES">Deliveries Report</option>
              <option value="RETURNS">Returns (RTO) Report</option>
              <option value="COD">COD Reconciliation Report</option>
              <option value="SUBSCRIPTIONS">Subscription Report</option>
              <option value="OPERATIONAL">Operational Report</option>
            </select>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'CSV' | 'XLSX')}
              className="rounded-lg border border-[#EAE7E1] px-3 py-1.5 text-sm"
            >
              <option value="CSV">CSV</option>
              <option value="XLSX">Excel (XLSX)</option>
            </select>
            <button
              type="button"
              onClick={() => void handleLoadPreview()}
              className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Preview
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#E8501C] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#D44414]"
            >
              Queue Export
            </button>
          </form>
        </div>

        {previewRows.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-[#EAE7E1]">
            <table className="min-w-full divide-y divide-[#EAE7E1] text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-600">
                <tr>
                  {Object.keys(previewRows[0])
                    .slice(0, 6)
                    .map((key) => (
                      <th key={key} className="px-3 py-2">
                        {key}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {previewRows.map((row, idx) => (
                  <tr key={idx}>
                    {Object.keys(previewRows[0])
                      .slice(0, 6)
                      .map((key) => (
                        <td key={key} className="px-3 py-2 text-slate-700">
                          {typeof row[key] === 'object' && row[key] !== null
                            ? JSON.stringify(row[key])
                            : String(row[key] ?? '—')}
                        </td>
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-3 pb-2">
              <Pagination
                page={previewPage}
                limit={previewLimit}
                total={previewTotal}
                onPageChange={(nextPage) => void loadPreviewPage(nextPage, previewLimit)}
                onLimitChange={(nextLimit) => void loadPreviewPage(1, nextLimit)}
                itemLabel="preview rows"
              />
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2">Report</th>
                <th className="px-3 py-2">Format</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Rows</th>
                <th className="px-3 py-2">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {exportsList.map((job) => (
                <tr key={job.id}>
                  <td className="px-3 py-2 font-medium">{job.reportType}</td>
                  <td className="px-3 py-2 text-xs">{job.format}</td>
                  <td className="px-3 py-2 text-xs font-semibold">{job.status}</td>
                  <td className="px-3 py-2 font-mono text-xs">{job.rowCount}</td>
                  <td className="px-3 py-2">
                    {job.status === 'COMPLETED' ? (
                      <button
                        type="button"
                        onClick={() => {
                          const base = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
                          window.open(`${base}/reports/exports/${job.id}/download`, '_blank', 'noopener,noreferrer');
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Processing...</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination
            page={exportsPage}
            limit={exportsLimit}
            total={totalExports}
            onPageChange={setExportsPage}
            onLimitChange={setExportsLimit}
            itemLabel="export jobs"
          />
        </div>
      </div>
    </div>
  );
};
