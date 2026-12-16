import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { BusinessType } from '@logistics/shared-types';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import {
  FieldError,
  fieldInputClass,
  parseApiError,
  ValidationAlert,
} from '@/components/ui/FormFeedback';
import { apiRequest } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';

export function BookingFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();

  const [businessType, setBusinessType] = useState<BusinessType>(user?.businessType ?? 'COURIER');
  const [customerName, setCustomerName] = useState('');
  const [serviceType, setServiceType] = useState<'EXPRESS' | 'STANDARD' | 'SAME_DAY' | 'FREIGHT'>(
    'STANDARD',
  );
  const [pickupScheduleAt, setPickupScheduleAt] = useState('');
  const [notes, setNotes] = useState('');

  // Conditional workflow fields
  const [parcelCount, setParcelCount] = useState('1');
  const [codExpectedUsd, setCodExpectedUsd] = useState('0');
  const [customsEntryNumber, setCustomsEntryNumber] = useState('');
  const [portOfEntry, setPortOfEntry] = useState('Port of Los Angeles');
  const [hsCode, setHsCode] = useState('');
  const [incoterms, setIncoterms] = useState('FOB');
  const [vesselOrFlight, setVesselOrFlight] = useState('');
  const [totalCbm, setTotalCbm] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [customerError, setCustomerError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    void apiRequest<{
      businessType: BusinessType;
      customerName: string;
      serviceType: 'EXPRESS' | 'STANDARD' | 'SAME_DAY' | 'FREIGHT';
      pickupScheduleAt: string | null;
      notes: string | null;
      workflowData: Record<string, unknown> | null;
    }>(`/bookings/${id}`).then((res) => {
      const b = res.data;
      setBusinessType(b.businessType);
      setCustomerName(b.customerName);
      setServiceType(b.serviceType);
      setPickupScheduleAt(b.pickupScheduleAt ? b.pickupScheduleAt.slice(0, 16) : '');
      setNotes(b.notes ?? '');
      const wd = b.workflowData ?? {};
      if (wd.parcelCount) setParcelCount(String(wd.parcelCount));
      if (wd.codExpectedUsd) setCodExpectedUsd(String(wd.codExpectedUsd));
      if (wd.customsEntryNumber) setCustomsEntryNumber(String(wd.customsEntryNumber));
      if (wd.portOfEntry) setPortOfEntry(String(wd.portOfEntry));
      if (wd.hsCode) setHsCode(String(wd.hsCode));
      if (wd.incoterms) setIncoterms(String(wd.incoterms));
      if (wd.vesselOrFlight) setVesselOrFlight(String(wd.vesselOrFlight));
      if (wd.totalCbm) setTotalCbm(String(wd.totalCbm));
    });
  }, [id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDetails([]);
    if (customerName.trim().length < 2) {
      setCustomerError('Customer / Shipper name is required (min 2 characters).');
      return;
    }
    setCustomerError(undefined);
    setSubmitting(true);

    const workflowData =
      businessType === 'COURIER'
        ? { parcelCount: Number(parcelCount), codExpectedUsd: Number(codExpectedUsd) }
        : businessType === 'BROKER'
          ? { customsEntryNumber, portOfEntry, hsCode }
          : { incoterms, vesselOrFlight, totalCbm: Number(totalCbm || 0) };

    try {
      if (isEdit && id) {
        await apiRequest(`/bookings/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            customerName,
            serviceType,
            pickupScheduleAt: pickupScheduleAt
              ? new Date(pickupScheduleAt).toISOString()
              : undefined,
            notes,
            workflowData,
          }),
        });
        navigate(`/app/bookings/${id}`);
      } else {
        const res = await apiRequest<{ id: string }>('/bookings', {
          method: 'POST',
          body: JSON.stringify({
            businessType,
            customerName,
            serviceType,
            pickupScheduleAt: pickupScheduleAt
              ? new Date(pickupScheduleAt).toISOString()
              : undefined,
            notes,
            workflowData,
          }),
        });
        navigate(`/app/bookings/${res.data.id}`);
      }
    } catch (err) {
      const parsed = parseApiError(err, 'Save failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? 'Edit Booking' : 'Create Booking'}
        subtitle="Conditional booking pipeline adapting to Courier, Broker, and Forwarder workflows."
        breadcrumbs={[
          { label: 'Operations', to: '/dashboard' },
          { label: 'Bookings', to: '/app/bookings' },
          { label: isEdit ? 'Edit' : 'New' },
        ]}
        backTo={{ label: 'Back to Bookings', to: '/app/bookings' }}
      />

      <ValidationAlert error={error} details={errorDetails} />

      <Card>
        <form onSubmit={handleSubmit} noValidate className="max-w-2xl space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">Workflow Model</label>
              <select
                disabled={isEdit}
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="COURIER">Courier (Primary)</option>
                <option value="BROKER">Logistics Broker</option>
                <option value="FORWARDER">Freight Forwarder</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">Service Level</label>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value as typeof serviceType)}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
              >
                <option value="STANDARD">STANDARD</option>
                <option value="EXPRESS">EXPRESS</option>
                <option value="SAME_DAY">SAME_DAY</option>
                <option value="FREIGHT">FREIGHT</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">Customer / Shipper Name *</label>
              <input
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (customerError) setCustomerError(undefined);
                }}
                placeholder="e.g. Manhattan Merchandising Corp."
                className={fieldInputClass(Boolean(customerError), 'mt-1 text-sm')}
              />
              <FieldError message={customerError} />
            </div>
            <div>
              <label className="block text-xs font-semibold">Pickup Schedule</label>
              <input
                type="datetime-local"
                value={pickupScheduleAt}
                onChange={(e) => setPickupScheduleAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Conditional Workflow Fields */}
          <div className="rounded-xl border border-[#EAE7E1] bg-slate-50 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              {businessType} Workflow Fields
            </p>
            {businessType === 'COURIER' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold">Estimated Parcel Count</label>
                  <input
                    type="number"
                    min={1}
                    value={parcelCount}
                    onChange={(e) => setParcelCount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Expected COD Total (USD)</label>
                  <input
                    type="number"
                    min={0}
                    value={codExpectedUsd}
                    onChange={(e) => setCodExpectedUsd(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {businessType === 'BROKER' && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold">Customs Entry #</label>
                  <input
                    value={customsEntryNumber}
                    onChange={(e) => setCustomsEntryNumber(e.target.value)}
                    placeholder="BOC-2026-8812"
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Port of Entry</label>
                  <input
                    value={portOfEntry}
                    onChange={(e) => setPortOfEntry(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">HS Code</label>
                  <input
                    value={hsCode}
                    onChange={(e) => setHsCode(e.target.value)}
                    placeholder="8471.30"
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {businessType === 'FORWARDER' && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold">Incoterms</label>
                  <input
                    value={incoterms}
                    onChange={(e) => setIncoterms(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Vessel / Flight</label>
                  <input
                    value={vesselOrFlight}
                    onChange={(e) => setVesselOrFlight(e.target.value)}
                    placeholder="MV Pacific Horizon 12"
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Total CBM</label>
                  <input
                    type="number"
                    step="0.01"
                    value={totalCbm}
                    onChange={(e) => setTotalCbm(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold">Operational Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[#111827] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
          >
            {submitting ? 'Saving...' : isEdit ? 'Update Booking' : 'Create Booking'}
          </button>
        </form>
      </Card>
    </div>
  );
}
