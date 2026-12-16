import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { BusinessType } from '@logistics/shared-types';
import { ArrowRight, Inbox, Mail, Phone, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

type InquiryStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CLOSED';
type InquiryType = 'DEMO_REQUEST' | 'ENTERPRISE_QUOTE' | 'GENERAL_CONTACT';

interface MarketingInquiryRow {
  id: string;
  referenceId?: string | null;
  inquiryType: InquiryType;
  status: InquiryStatus;
  fullName: string;
  email: string;
  companyName: string;
  phone: string | null;
  businessType: BusinessType | null;
  monthlyVolume: string | null;
  interestedPlan: string | null;
  message: string;
  createdAt: string;
}

const STATUS_BADGE: Record<InquiryStatus, string> = {
  NEW: 'bg-[#FEF3EB] text-[#D95B26] border-[#FADAC6]',
  CONTACTED: 'bg-amber-100 text-amber-800 border-amber-200',
  QUALIFIED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CLOSED: 'bg-slate-100 text-slate-600 border-[#EAE7E1]',
};

export function SuperAdminInquiriesPage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    items: inquiries,
    total,
    page,
    limit,
    loading,
    error: loadError,
    setPage,
    setLimit,
    reload: load,
  } = useBackendPagination<MarketingInquiryRow>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('inquiryType', typeFilter);
      const res = await apiRequest<{ items: MarketingInquiryRow[]; total: number }>(
        `/super-admin/inquiries?${params.toString()}`,
      );
      return { items: res.data.items, total: res.data.total };
    },
    [statusFilter, typeFilter],
  );

  useEffect(() => {
    if (loadError) setError(loadError);
  }, [loadError]);

  const handleStatusChange = async (id: string, status: InquiryStatus) => {
    setUpdatingId(id);
    setError(null);
    try {
      await apiRequest(`/super-admin/inquiries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update inquiry status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConvertToOnboarding = (row: MarketingInquiryRow) => {
    navigate('/super-admin/onboarding', {
      state: {
        prefill: {
          companyName: row.companyName,
          legalName: row.companyName,
          contactEmail: row.email,
          contactPhone: row.phone || '+1 (212) 555-0140',
          businessType: row.businessType || 'COURIER',
          planName: row.interestedPlan || 'Growth Enterprise',
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Public Inquiries & Leads"
        subtitle="Review contact requests and demo inquiries submitted from the public website, qualify leads, and convert them into tenant onboarding."
        breadcrumbs={[{ label: 'Super Admin', to: '/super-admin' }, { label: 'Inquiries & Leads' }]}
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#111827] hover:bg-[#FAF9F7]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EAE7E1] bg-white p-4">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="NEW">NEW</option>
          <option value="CONTACTED">CONTACTED</option>
          <option value="QUALIFIED">QUALIFIED</option>
          <option value="CLOSED">CLOSED</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">All Inquiry Types</option>
          <option value="GENERAL_CONTACT">General Contact</option>
          <option value="DEMO_REQUEST">Demo Request</option>
          <option value="ENTERPRISE_QUOTE">Enterprise Quote</option>
        </select>
        <span className="ml-auto text-xs text-slate-500">
          Showing <strong>{inquiries.length}</strong> inquiries
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#EAE7E1] bg-white p-8 text-center text-sm text-slate-500">
          Loading public inquiries...
        </div>
      ) : inquiries.length === 0 ? (
        <div className="rounded-xl border border-[#EAE7E1] bg-white p-10 text-center">
          <Inbox className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No inquiries found</p>
          <p className="mt-1 text-xs text-slate-500">
            Messages submitted via /contact will appear here for Super Admin review.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {inquiries.map((row) => (
            <div
              key={row.id}
              className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-xs transition-shadow hover:shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{row.fullName}</span>
                    {row.referenceId && (
                      <span className="rounded-md border border-[#EAE7E1] bg-[#FAF9F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {row.referenceId}
                      </span>
                    )}
                    <span className="text-xs text-slate-500">· {row.companyName}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[row.status]}`}
                    >
                      {row.status}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-700">
                      {row.inquiryType}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {row.email}
                    </span>
                    {row.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {row.phone}
                      </span>
                    )}
                    {row.businessType && <span>Model: {row.businessType}</span>}
                    {row.interestedPlan && <span>Plan: {row.interestedPlan}</span>}
                    <span className="text-slate-400">
                      {new Date(row.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Update status for ${row.fullName}`}
                    disabled={updatingId === row.id}
                    value={row.status}
                    onChange={(e) =>
                      void handleStatusChange(row.id, e.target.value as InquiryStatus)
                    }
                    className="rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <option value="NEW">NEW</option>
                    <option value="CONTACTED">CONTACTED</option>
                    <option value="QUALIFIED">QUALIFIED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleConvertToOnboarding(row)}
                    className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-3.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xs"
                  >
                    Onboard Company
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                {row.message}
              </p>
              <p className="mt-2 font-mono text-[10px] text-slate-400">Ref ID: {row.id}</p>
            </div>
          ))}
          <Pagination
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={setLimit}
            itemLabel="inquiries"
          />
        </div>
      )}
    </div>
  );
}
