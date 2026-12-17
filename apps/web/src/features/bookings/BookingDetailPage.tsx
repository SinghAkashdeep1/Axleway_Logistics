import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { Edit, PackagePlus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { apiRequest } from '@/lib/apiClient';

interface BookingDetail {
  id: string;
  bookingRef: string;
  businessType: string;
  status: string;
  customerName: string;
  serviceType: string;
  pickupScheduleAt: string | null;
  notes: string | null;
  workflowData: Record<string, unknown> | null;
  shipments: Array<{
    id: string;
    shipmentRef: string | null;
    trackingNumber: string;
    status: string;
    originCity: string;
    destinationCity: string;
  }>;
  history: Array<{
    id: string;
    action: string;
    previousStatus: string | null;
    newStatus: string | null;
    notes: string | null;
    createdAt: string;
  }>;
}

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [booking, setBooking] = useState<BookingDetail | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const res = await apiRequest<BookingDetail>(`/bookings/${id}`);
    setBooking(res.data);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeStatus = async (status: string) => {
    if (!id) return;
    await apiRequest(`/bookings/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  if (!booking) return <p className="text-sm text-slate-500">Loading booking...</p>;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Booking ${booking.bookingRef}`}
        subtitle={`${booking.customerName} · ${booking.businessType} (${booking.serviceType})`}
        breadcrumbs={[
          { label: 'Operations', to: '/dashboard' },
          { label: 'Bookings', to: '/app/bookings' },
          { label: booking.bookingRef },
        ]}
        backTo={{ label: 'Back to Bookings', to: '/app/bookings' }}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/app/bookings/${booking.id}/edit`}
              title="Edit booking"
              aria-label="Edit booking"
              className="group relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#EAE7E1] bg-white text-slate-700 hover:bg-slate-50"
            >
              <Edit className="h-4 w-4" />
              <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                Edit
              </span>
            </Link>
            <Link
              to={`/app/shipments/new?bookingId=${booking.id}&customerName=${encodeURIComponent(booking.customerName)}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              Create Shipment
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Booking Summary">
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge label={booking.status} tone="info" />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Workflow</dt>
              <dd className="font-semibold">{booking.businessType}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Service</dt>
              <dd className="font-semibold">{booking.serviceType}</dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            {['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => void changeStatus(st)}
                className="rounded border border-[#EAE7E1] px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
              >
                {st}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Conditional Workflow Data" className="lg:col-span-2">
          <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-700">
            {JSON.stringify(booking.workflowData ?? {}, null, 2)}
          </pre>
          {booking.notes && <p className="mt-3 text-xs text-slate-600">{booking.notes}</p>}
        </Card>
      </div>

      <Card title="Linked Shipments">
        {booking.shipments.length === 0 ? (
          <p className="text-sm text-slate-500">No shipments created for this booking yet.</p>
        ) : (
          <ul className="divide-y divide-[#F0EDE6] text-xs">
            {booking.shipments.map((s) => (
              <li key={s.id} className="flex items-center justify-between py-2.5">
                <Link
                  to={`/app/shipments/${s.id}`}
                  className="font-mono font-semibold text-brand-600 hover:underline"
                >
                  {s.trackingNumber}
                </Link>
                <span className="text-slate-600">
                  {s.originCity} → {s.destinationCity}
                </span>
                <StatusBadge label={s.status} tone="info" />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Booking History">
        <ul className="divide-y divide-[#F0EDE6] text-xs">
          {booking.history.map((h) => (
            <li key={h.id} className="flex justify-between py-2">
              <span>
                <strong>{h.action}</strong> {h.notes ? `— ${h.notes}` : ''}
              </span>
              <span className="text-slate-400">{new Date(h.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
