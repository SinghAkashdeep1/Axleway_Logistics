import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { AlertTriangle, FileText, Pencil, Printer, RefreshCw, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { GoogleMapCanvas, type GoogleMapMarker, type GoogleMapPolyline } from '@/components/maps/LazyGoogleMapCanvas';
import { resolveLocationCoords } from '@/components/maps/googleMapsLoader';
import { Card } from '@/components/ui/Card';
import { useTrackingSocket } from '@/hooks/useTrackingSocket';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

interface ShipmentExceptionRow {
  id: string;
  exceptionType: string;
  status: string;
  reason: string;
  resolution: string | null;
  createdAt: string;
}

interface ShipmentDetail {
  id: string;
  shipmentRef: string | null;
  trackingNumber: string;
  status: string;
  allowedNextStatuses: string[];
  businessType: string;
  shipmentType: string;
  selectedService: string;
  paymentType: string;
  codAmountUsd: string;
  freightFeeUsd: string;
  estimatedDeliveryAt: string | null;
  senderName: string;
  senderPhone: string;
  pickupAddress: string;
  originCity: string;
  originState: string;
  originPostalCode: string;
  receiverName: string;
  receiverPhone: string;
  destinationAddress: string;
  destinationCity: string;
  destinationState: string;
  destinationPostalCode: string;
  parcelDescription: string;
  weightLbs: string;
  lengthIn?: string | null;
  widthIn?: string | null;
  heightIn?: string | null;
  packageQuantity: number;
  deliveryInstructions: string | null;
  assignedAgentName: string | null;
  cancellationReason: string | null;
  booking?: { id: string; bookingRef: string } | null;
  events: Array<{
    id: string;
    eventType?: string;
    previousStatus?: string | null;
    newStatus?: string;
    status: string;
    location: string;
    description: string;
    occurredAt: string;
  }>;
  history: Array<{ id: string; action: string; notes: string | null; createdAt: string }>;
  exceptions: ShipmentExceptionRow[];
}

export function ShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [shipment, setShipment] = useState<ShipmentDetail | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Lifecycle transition state
  const [targetStatus, setTargetStatus] = useState('');
  const [transitionLocation, setTransitionLocation] = useState('');
  const [transitionReason, setTransitionReason] = useState('');
  const [transitionDescription, setTransitionDescription] = useState('');

  // Exception resolution & creation state
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionText, setResolutionText] = useState('');
  const [newExceptionType, setNewExceptionType] = useState<
    | 'FAILED_PICKUP'
    | 'FAILED_DELIVERY'
    | 'DELAYED_SHIPMENT'
    | 'DAMAGED_SHIPMENT'
    | 'LOST_SHIPMENT'
    | 'ON_HOLD'
    | 'RTO'
  >('DELAYED_SHIPMENT');
  const [newExceptionReason, setNewExceptionReason] = useState('');

  // Edit shipment modal state
  const [editOpen, setEditOpen] = useState(false);
  const [editReceiverName, setEditReceiverName] = useState('');
  const [editReceiverPhone, setEditReceiverPhone] = useState('');
  const [editDestinationAddress, setEditDestinationAddress] = useState('');
  const [editDestinationCity, setEditDestinationCity] = useState('');
  const [editParcelDescription, setEditParcelDescription] = useState('');
  const [editWeightLbs, setEditWeightLbs] = useState('');
  const [editInstructions, setEditInstructions] = useState('');

  const openEditModal = () => {
    if (!shipment) return;
    setEditReceiverName(shipment.receiverName);
    setEditReceiverPhone(shipment.receiverPhone);
    setEditDestinationAddress(shipment.destinationAddress);
    setEditDestinationCity(shipment.destinationCity);
    setEditParcelDescription(shipment.parcelDescription);
    setEditWeightLbs(String(shipment.weightLbs));
    setEditInstructions(shipment.deliveryInstructions ?? '');
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!shipment) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/shipments/${shipment.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          receiverName: editReceiverName,
          receiverPhone: editReceiverPhone,
          destinationAddress: editDestinationAddress,
          destinationCity: editDestinationCity,
          parcelDescription: editParcelDescription,
          weightLbs: Number(editWeightLbs),
          deliveryInstructions: editInstructions || undefined,
        }),
      });
      setEditOpen(false);
      setNotice('Shipment details updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update shipment');
    }
  };

  const handleCreateException = async (e: FormEvent) => {
    e.preventDefault();
    if (!shipment) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/shipments/${shipment.id}/exceptions`, {
        method: 'POST',
        body: JSON.stringify({
          exceptionType: newExceptionType,
          reason: newExceptionReason,
        }),
      });
      setNewExceptionReason('');
      setNotice(`Exception ${newExceptionType} logged.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to log exception');
    }
  };

  const load = useCallback(async () => {
    if (!id) return;
    const res = await apiRequest<ShipmentDetail>(`/shipments/${id}`);
    setShipment(res.data);
    setTargetStatus(res.data.allowedNextStatuses?.[0] ?? '');
    if (!transitionLocation) {
      setTransitionLocation(`${res.data.originCity}, ${res.data.originState}`);
    }
  }, [id, transitionLocation]);

  useEffect(() => {
    void load();
  }, [load]);

  useTrackingSocket((event) => {
    if (event.shipmentId === id) {
      setNotice(`Live update: ${event.previousStatus} → ${event.newStatus} at ${event.location}`);
      void load();
    }
  }, Boolean(id));

  const handleTransition = async (e: FormEvent) => {
    e.preventDefault();
    if (!id || !targetStatus) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/shipments/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          targetStatus,
          location: transitionLocation,
          reason: transitionReason || undefined,
          description: transitionDescription || undefined,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      setTransitionReason('');
      setTransitionDescription('');
      setNotice(`Transitioned shipment to ${targetStatus}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status transition failed');
    }
  };

  const handleCancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    try {
      await apiRequest(`/shipments/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      setCancelOpen(false);
      setCancelReason('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Cancellation failed');
    }
  };

  const handleResolveException = async (e: FormEvent) => {
    e.preventDefault();
    if (!id || !resolvingId) return;
    await apiRequest(`/shipments/${id}/exceptions/${resolvingId}`, {
      method: 'PATCH',
      body: JSON.stringify({ resolution: resolutionText }),
    });
    setResolvingId(null);
    setResolutionText('');
    await load();
  };

  if (!shipment) return <p className="text-sm text-slate-500">Loading shipment...</p>;

  const apiBase = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Waybill ${shipment.trackingNumber}`}
        subtitle={`Ref: ${shipment.shipmentRef ?? 'N/A'} · ${shipment.businessType} (${shipment.selectedService})`}
        breadcrumbs={[
          { label: 'Operations', to: '/dashboard' },
          { label: 'Shipments', to: '/app/shipments' },
          { label: shipment.trackingNumber },
        ]}
        backTo={{ label: 'Back to Shipments', to: '/app/shipments' }}
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href={`${apiBase}/shipments/${shipment.id}/label.pdf`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Label PDF
            </a>
            <a
              href={`${apiBase}/shipments/${shipment.id}/invoice.pdf`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5" />
              Invoice PDF
            </a>
            {shipment.status !== 'CANCELLED' && shipment.status !== 'DELIVERED' && (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Shipment
              </button>
            )}
            {(shipment.status === 'PENDING_PICKUP' || shipment.status === 'IN_TRANSIT') && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel Shipment
              </button>
            )}
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {cancelOpen && (
        <Card title="Cancel Shipment">
          <form onSubmit={handleCancel} className="flex flex-wrap gap-3">
            <input
              required
              minLength={5}
              placeholder="Cancellation reason (required)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="flex-1 rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Confirm Cancel
            </button>
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
            >
              Close
            </button>
          </form>
        </Card>
      )}

      {shipment.allowedNextStatuses.length > 0 && (
        <Card
          title="Controlled Lifecycle Transition"
          subtitle="Only valid next states permitted by state machine"
        >
          <form onSubmit={handleTransition} className="grid gap-3 sm:grid-cols-4">
            <select
              value={targetStatus}
              onChange={(e) => setTargetStatus(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs font-semibold"
            >
              {shipment.allowedNextStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Scan Location *"
              value={transitionLocation}
              onChange={(e) => setTransitionLocation(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
            />
            <input
              placeholder="Reason (required for failures/holds/exceptions)"
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Advance State
            </button>
          </form>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Overview & Payment">
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge
                  label={shipment.status}
                  tone={
                    shipment.status === 'DELIVERED'
                      ? 'success'
                      : shipment.status === 'CANCELLED'
                        ? 'danger'
                        : 'info'
                  }
                />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Estimated Delivery</dt>
              <dd>
                {shipment.estimatedDeliveryAt
                  ? new Date(shipment.estimatedDeliveryAt).toLocaleString()
                  : 'Pending dispatch'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Payment</dt>
              <dd className="font-semibold">{shipment.paymentType}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">COD Amount</dt>
              <dd className="font-semibold">${shipment.codAmountUsd}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Freight Fee</dt>
              <dd className="font-semibold">${shipment.freightFeeUsd}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Booking</dt>
              <dd className="font-mono">{shipment.booking?.bookingRef ?? 'Direct'}</dd>
            </div>
          </dl>
        </Card>

        <Card title="Sender & Receiver">
          <div className="space-y-4 text-xs">
            <div>
              <p className="font-semibold text-[#111827]">Sender: {shipment.senderName}</p>
              <p className="text-slate-500">{shipment.senderPhone}</p>
              <p className="text-slate-600">
                {shipment.pickupAddress}, {shipment.originCity}, {shipment.originState}{' '}
                {shipment.originPostalCode}
              </p>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <p className="font-semibold text-[#111827]">Receiver: {shipment.receiverName}</p>
              <p className="text-slate-500">{shipment.receiverPhone}</p>
              <p className="text-slate-600">
                {shipment.destinationAddress}, {shipment.destinationCity},{' '}
                {shipment.destinationState} {shipment.destinationPostalCode}
              </p>
            </div>
          </div>
        </Card>

        <Card title="Parcel Details">
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Type</dt>
              <dd>{shipment.shipmentType}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Description</dt>
              <dd>{shipment.parcelDescription}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Weight</dt>
              <dd>{shipment.weightLbs} lbs</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Quantity</dt>
              <dd>{shipment.packageQuantity}</dd>
            </div>
            {(shipment.lengthIn || shipment.widthIn || shipment.heightIn) && (
              <div className="flex justify-between">
                <dt className="text-slate-500">Dimensions (L×W×H)</dt>
                <dd>
                  {shipment.lengthIn ?? 0} × {shipment.widthIn ?? 0} × {shipment.heightIn ?? 0} in
                </dd>
              </div>
            )}
          </dl>
        </Card>
      </div>

      {editOpen && (
        <Card title="Edit Shipment Details">
          <form onSubmit={handleSaveEdit} className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-600">Receiver Name</label>
              <input
                required
                value={editReceiverName}
                onChange={(e) => setEditReceiverName(e.target.value)}
                className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">Receiver Phone</label>
              <input
                required
                value={editReceiverPhone}
                onChange={(e) => setEditReceiverPhone(e.target.value)}
                className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">Destination Address</label>
              <input
                required
                value={editDestinationAddress}
                onChange={(e) => setEditDestinationAddress(e.target.value)}
                className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">Destination City</label>
              <input
                required
                value={editDestinationCity}
                onChange={(e) => setEditDestinationCity(e.target.value)}
                className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">Parcel Description</label>
              <input
                required
                value={editParcelDescription}
                onChange={(e) => setEditParcelDescription(e.target.value)}
                className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">Weight (lbs)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={editWeightLbs}
                onChange={(e) => setEditWeightLbs(e.target.value)}
                className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium text-slate-600">
                Delivery Instructions
              </label>
              <input
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                className="w-full rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <button
                type="submit"
                className="rounded-lg bg-[#E8501C] px-4 py-1.5 font-semibold text-white"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg border border-[#EAE7E1] px-4 py-1.5 font-medium text-slate-700"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Exceptions & Holds">
        <div className="space-y-3 text-xs">
          <form onSubmit={handleCreateException} className="flex flex-wrap gap-2">
            <select
              value={newExceptionType}
              onChange={(e) =>
                setNewExceptionType(e.target.value as typeof newExceptionType)
              }
              className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1.5"
            >
              <option value="DELAYED_SHIPMENT">Delayed Shipment</option>
              <option value="DAMAGED_SHIPMENT">Damaged Shipment</option>
              <option value="LOST_SHIPMENT">Lost Shipment</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="FAILED_PICKUP">Failed Pickup</option>
              <option value="FAILED_DELIVERY">Failed Delivery</option>
              <option value="RTO">Return to Origin (RTO)</option>
            </select>
            <input
              required
              minLength={5}
              placeholder="Exception reason (min 5 chars)..."
              value={newExceptionReason}
              onChange={(e) => setNewExceptionReason(e.target.value)}
              className="min-w-[220px] flex-1 rounded border border-[#EAE7E1] px-3 py-1.5"
            />
            <button
              type="submit"
              className="rounded bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500"
            >
              Log Exception
            </button>
          </form>

          {shipment.exceptions.length === 0 ? (
            <p className="text-slate-500">No exceptions logged for this shipment.</p>
          ) : (
            shipment.exceptions.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-600" />
                  <div>
                    <p className="font-semibold text-[#111827]">
                      {ex.exceptionType} — {ex.status}
                    </p>
                    <p className="text-slate-700">{ex.reason}</p>
                    {ex.resolution && (
                      <p className="text-emerald-800">Resolution: {ex.resolution}</p>
                    )}
                  </div>
                </div>
                {ex.status !== 'RESOLVED' && (
                  <button
                    type="button"
                    onClick={() => setResolvingId(ex.id)}
                    className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1 font-medium"
                  >
                    Resolve
                  </button>
                )}
              </div>
            ))
          )}
          {resolvingId && (
            <form onSubmit={handleResolveException} className="flex gap-2">
              <input
                required
                minLength={5}
                placeholder="Resolution notes..."
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                className="flex-1 rounded border border-[#EAE7E1] px-3 py-1.5"
              />
              <button
                type="submit"
                className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white"
              >
                Mark Resolved
              </button>
            </form>
          )}
        </div>
      </Card>

      <GoogleMapCanvas
        title="Shipment Route & Corridor"
        subtitle={`${shipment.originCity}, ${shipment.originState} → ${shipment.destinationCity}, ${shipment.destinationState}`}
        markers={(() => {
          const orig = resolveLocationCoords(
            { city: shipment.originCity, state: shipment.originState },
            0,
          );
          const dest = resolveLocationCoords(
            { city: shipment.destinationCity, state: shipment.destinationState },
            1,
          );
          const list: GoogleMapMarker[] = [
            {
              id: 'orig',
              lat: orig.lat,
              lng: orig.lng,
              title: `Origin: ${shipment.originCity}`,
              subtitle: `${shipment.senderName} · ${shipment.pickupAddress}`,
              badge: 'PICKUP',
              color: '#E8501C',
            },
            {
              id: 'dest',
              lat: dest.lat,
              lng: dest.lng,
              title: `Destination: ${shipment.destinationCity}`,
              subtitle: `${shipment.receiverName} · ${shipment.destinationAddress}`,
              badge: shipment.status,
              color: shipment.status === 'DELIVERED' ? '#10B981' : '#1E3A8A',
            },
          ];
          return list;
        })()}
        polylines={(() => {
          const orig = resolveLocationCoords(
            { city: shipment.originCity, state: shipment.originState },
            0,
          );
          const dest = resolveLocationCoords(
            { city: shipment.destinationCity, state: shipment.destinationState },
            1,
          );
          const lines: GoogleMapPolyline[] = [
            {
              id: 'corridor',
              path: [orig, dest],
              color: '#E8501C',
              dashed: shipment.status === 'CANCELLED',
            },
          ];
          return lines;
        })()}
        heightClassName="h-60"
        showSearch={false}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Immutable Tracking Timeline">
          <ol className="space-y-3 border-l-2 border-[#EAE7E1] pl-4 text-xs">
            {shipment.events.map((ev) => (
              <li key={ev.id}>
                <p className="font-semibold text-[#111827]">
                  {ev.previousStatus ? `${ev.previousStatus} → ` : ''}
                  {ev.status} · {ev.location}
                </p>
                <p className="text-slate-600">{ev.description}</p>
                <p className="font-mono text-[11px] text-slate-400">
                  {new Date(ev.occurredAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Change History">
          <ul className="divide-y divide-[#F0EDE6] text-xs">
            {shipment.history.map((h) => (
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
    </div>
  );
}
