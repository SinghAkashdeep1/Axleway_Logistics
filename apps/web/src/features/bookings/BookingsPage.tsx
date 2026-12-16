import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { Plus, Search } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';

interface BookingRow {
  id: string;
  bookingRef: string;
  businessType: string;
  status: string;
  customerName: string;
  serviceType: string;
  createdAt: string;
  _count: { shipments: number };
}

export function BookingsPage() {
  const { hasPermission } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [businessType, setBusinessType] = useState('');

  const {
    items,
    total,
    page,
    limit,
    loading,
    setPage,
    setLimit,
  } = useBackendPagination<BookingRow>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({ page: String(nextPage), limit: String(nextLimit) });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      if (businessType) params.set('businessType', businessType);

      const res = await apiRequest<{ items: BookingRow[]; total: number }>(
        `/bookings?${params.toString()}`,
      );
      return { items: res.data.items, total: res.data.total };
    },
    [search, status, businessType],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        subtitle="Manage Courier, Broker, and Forwarder bookings."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Bookings' }]}
        actions={
          hasPermission('bookings:create') && (
            <Link
              to="/app/bookings/new"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              <Plus className="h-4 w-4" />
              New Booking
            </Link>
          )
        }
      />

      <Card>
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search booking ref or customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-[#EAE7E1] pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">DRAFT</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          <select
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
          >
            <option value="">All Models</option>
            <option value="COURIER">COURIER</option>
            <option value="BROKER">BROKER</option>
            <option value="FORWARDER">FORWARDER</option>
          </select>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading bookings...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings match your filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#EAE7E1] text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Booking Ref</th>
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Model / Service</th>
                  <th className="py-2.5 pr-4">Shipments</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {items.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 pr-4 font-mono font-semibold text-[#111827]">
                      <Link to={`/app/bookings/${b.id}`} className="hover:underline">
                        {b.bookingRef}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{b.customerName}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {b.businessType} · {b.serviceType}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">{b._count.shipments}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        label={b.status}
                        tone={
                          b.status === 'COMPLETED'
                            ? 'success'
                            : b.status === 'CANCELLED'
                              ? 'danger'
                              : 'info'
                        }
                      />
                    </td>
                    <td className="py-3">
                      <Link
                        to={`/app/bookings/${b.id}`}
                        className="rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          limit={limit}
          total={total}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="bookings"
        />
      </Card>
    </div>
  );
}
