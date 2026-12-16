import { useState } from 'react';
import { StatusBadge } from '@logistics/ui';
import { Upload } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest } from '@/lib/apiClient';

interface PreviewResponse {
  fileName: string;
  totalRows: number;
  headers: string[];
  suggestedMapping: Record<string, string>;
  previewRows: Array<Record<string, unknown>>;
}

interface ImportJob {
  id: string;
  fileName: string;
  status: string;
  totalRows: number;
  processedRows: number;
  successCount: number;
  errorCount: number;
  createdAt: string;
  errors?: Array<{ id: string; rowNumber: number; errorMessage: string }>;
}

const REQUIRED_FIELDS = ['senderName', 'receiverName', 'originCity', 'destinationCity', 'weightLbs'];

export function BulkImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [activeJob, setActiveJob] = useState<ImportJob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    items: jobs,
    total,
    page,
    limit,
    setPage,
    setLimit,
    reload: loadJobs,
  } = useBackendPagination<ImportJob>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: ImportJob[]; total: number }>(
      `/bulk-imports/jobs?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const readCsrf = () =>
    document.cookie
      .split('; ')
      .find((r) => r.startsWith('lf_csrf_token='))
      ?.split('=')[1];

  const handlePreview = async (selectedFile: File) => {
    setError(null);
    setFile(selectedFile);
    const fd = new FormData();
    fd.append('file', selectedFile);

    const base = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
    const res = await fetch(`${base}/bulk-imports/preview`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-csrf-token': readCsrf() ?? '' },
      body: fd,
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error?.message ?? 'File validation failed');
      return;
    }
    setPreview(json.data);
    setMapping(json.data.suggestedMapping);
  };

  const handleEnqueue = async () => {
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append('columnMapping', JSON.stringify(mapping));
    fd.append('file', file);

    const base = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
    const res = await fetch(`${base}/bulk-imports/jobs`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-csrf-token': readCsrf() ?? '' },
      body: fd,
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error?.message ?? 'Failed to enqueue import job');
      return;
    }
    setPreview(null);
    setFile(null);
    await loadJobs();
    await inspectJob(json.data.id);
  };

  const inspectJob = async (jobId: string) => {
    const res = await apiRequest<ImportJob>(`/bulk-imports/jobs/${jobId}`);
    setActiveJob(res.data);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulk Shipment Import"
        subtitle="Upload CSV or Excel files, map columns, preview rows, and process asynchronously via BullMQ."
        breadcrumbs={[
          { label: 'Operations', to: '/dashboard' },
          { label: 'Shipments', to: '/app/shipments' },
          { label: 'Bulk Import' },
        ]}
        backTo={{ label: 'Back to Shipments', to: '/app/shipments' }}
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      <Card title="1. Upload CSV / Excel File">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#EAE7E1] bg-slate-50 p-8 text-center hover:bg-slate-100">
          <Upload className="h-8 w-8 text-brand-600" />
          <span className="mt-2 text-sm font-semibold text-[#111827]">
            Select .csv or .xlsx shipment spreadsheet
          </span>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePreview(f);
            }}
          />
        </label>
      </Card>

      {preview && (
        <Card
          title={`2. Column Mapping & Preview (${preview.fileName} · ${preview.totalRows} rows)`}
        >
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {REQUIRED_FIELDS.map((field) => (
              <div key={field}>
                <label className="block text-xs font-semibold text-slate-700">{field}</label>
                <select
                  value={mapping[field] ?? ''}
                  onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">-- Select column --</option>
                  {preview.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE7E1] text-slate-500">
                  {preview.headers.map((h) => (
                    <th key={h} className="py-2 pr-4">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {preview.previewRows.map((row, idx) => (
                  <tr key={idx}>
                    {preview.headers.map((h) => (
                      <td key={h} className="py-2 pr-4 text-slate-700">
                        {String(row[h] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={() => void handleEnqueue()}
            className="mt-4 rounded-full bg-[#111827] px-5 py-2.5 text-xs font-semibold text-white"
          >
            Start Background Import Job
          </button>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recent Import Jobs">
          <div className="space-y-2 text-xs">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="flex items-center justify-between rounded-lg border border-[#EAE7E1] p-3"
              >
                <div>
                  <p className="font-semibold text-[#111827]">{j.fileName}</p>
                  <p className="text-slate-500">
                    {j.successCount} ok · {j.errorCount} errors · {j.totalRows} total
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={j.status}
                    tone={j.status === 'COMPLETED' ? 'success' : 'info'}
                  />
                  <button
                    type="button"
                    onClick={() => void inspectJob(j.id)}
                    className="rounded border border-[#EAE7E1] px-2 py-1"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={setLimit}
            itemLabel="import jobs"
          />
        </Card>

        {activeJob && (
          <Card title={`Job Summary — ${activeJob.fileName}`}>
            <p className="text-xs text-slate-600">
              Status: <strong>{activeJob.status}</strong> · Success: {activeJob.successCount} ·
              Errors: {activeJob.errorCount}
            </p>
            {activeJob.errors && activeJob.errors.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-xs text-rose-700">
                {activeJob.errors.map((e) => (
                  <li key={e.id}>
                    Row {e.rowNumber}: {e.errorMessage}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
