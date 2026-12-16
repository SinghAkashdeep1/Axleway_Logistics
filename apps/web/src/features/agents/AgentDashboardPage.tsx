import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { CheckCircle2, MapPin, Package, RefreshCw, Truck, UserCheck, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import {
  FieldError,
  fieldInputClass,
  parseApiError,
  ValidationAlert,
} from '@/components/ui/FormFeedback';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/apiClient';

interface AgentDashboardData {
  agent: { id: string; fullName: string; agentCode: string; zoneName: string | null } | null;
  summary: {
    pendingPickups: number;
    pendingDeliveries: number;
    completedDeliveries: number;
    failedDeliveries: number;
  };
  pickups: Array<{
    id: string;
    pickupRef: string;
    customerName: string;
    contactPhone: string;
    pickupAddress: string;
    city: string;
    status: string;
  }>;
  deliveries: Array<{
    id: string;
    batchCode: string | null;
    shipment: {
      id: string;
      trackingNumber: string;
      status: string;
      receiverName: string;
      receiverPhone: string;
      destinationAddress: string;
      destinationCity: string;
      paymentType: string;
      codAmountUsd: string;
    };
  }>;
}

export function AgentDashboardPage() {
  const { hasPermission } = useAuth();
  const [data, setData] = useState<AgentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [podError, setPodError] = useState<string | undefined>();
  const [failError, setFailError] = useState<string | undefined>();

  // POD Modal state
  const [podShipmentId, setPodShipmentId] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientContact, setRecipientContact] = useState('');
  const [podNotes, setPodNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);

  // Fail attempt modal state
  const [failShipmentId, setFailShipmentId] = useState<string | null>(null);
  const [failureReason, setFailureReason] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiRequest<AgentDashboardData>('/agents/me/dashboard');
      setData(res.data);
    } catch (err) {
      const parsed = parseApiError(err, 'Unable to load agent workspace');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const confirmPickup = async (pickupId: string) => {
    setError(null);
    try {
      await apiRequest(`/pickups/${pickupId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ idempotencyKey: `pu-confirm-${pickupId}` }),
      });
      setNotice('Pickup confirmed.');
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Pickup confirm failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const handlePodSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!podShipmentId) return;
    setError(null);
    setErrorDetails([]);
    if (recipientName.trim().length < 2) {
      setPodError('Recipient name is required (at least 2 characters).');
      return;
    }
    setPodError(undefined);
    const signatureDataUrl = canvasRef.current?.toDataURL('image/png');
    try {
      await apiRequest(`/deliveries/${podShipmentId}/pod`, {
        method: 'POST',
        body: JSON.stringify({
          recipientName: recipientName.trim(),
          recipientContact,
          signatureDataUrl,
          photoEvidenceUrl: photoDataUrl,
          notes: podNotes,
          idempotencyKey: `pod-${podShipmentId}-${recipientName}`,
        }),
      });
      setPodShipmentId(null);
      setRecipientName('');
      setRecipientContact('');
      setPodNotes('');
      setPhotoDataUrl(undefined);
      setNotice('Proof of Delivery captured & shipment marked DELIVERED.');
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'POD capture failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const handleFailAttempt = async (e: FormEvent) => {
    e.preventDefault();
    if (!failShipmentId) return;
    setError(null);
    setErrorDetails([]);
    if (failureReason.trim().length < 3) {
      setFailError('Please enter a failure reason (at least 3 characters).');
      return;
    }
    setFailError(undefined);
    try {
      await apiRequest(`/deliveries/${failShipmentId}/attempt`, {
        method: 'POST',
        body: JSON.stringify({
          outcome: 'FAILED',
          failureReason: failureReason.trim(),
          nextAction: 'REDELIVER',
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      setFailShipmentId(null);
      setFailureReason('');
      setNotice('Failed delivery attempt recorded.');
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to record attempt');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          data?.agent ? `${data.agent.fullName} (${data.agent.agentCode})` : 'Field Agent Workspace'
        }
        subtitle={
          data?.agent
            ? `Assigned Zone: ${data.agent.zoneName ?? 'All Tenant Zones'} · Live mobile pickup & POD dispatch`
            : 'Live field pickup, delivery, and Proof-of-Delivery (POD) workspace'
        }
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Field Dispatch' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {hasPermission('agents:view') && (
              <Link
                to="/app/agents"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F1EC]"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Manage Agents
              </Link>
            )}
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1F2937]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Queue
            </button>
          </div>
        }
      />

      <ValidationAlert error={error} details={errorDetails} />
      {notice && (
        <div className="rounded-xl border border-[#BCE3D5] bg-[#E9F5F0] p-4 text-sm text-[#218765]">
          {notice}
        </div>
      )}

      {!loading && data && !data.agent && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F2DCB1] bg-[#FBF4E6] p-4 text-sm text-[#111827]">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D99A36]" />
            <div>
              <p className="font-semibold">
                No Delivery Agent profile is linked to your user account.
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                This workspace displays assigned pickups and POD tasks for field riders. Link a user
                in Agents Management or sign in as a delivery agent to execute routes.
              </p>
            </div>
          </div>
          {hasPermission('agents:view') && (
            <Link
              to="/app/agents"
              className="rounded-full bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              Go to Agents →
            </Link>
          )}
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E6E3DC] bg-white p-4 shadow-[0_1px_2px_rgba(20,40,63,0.04)]">
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-500">Pending Pickups</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FBF4E6] text-[#D99A36]">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold text-[#111827]">
              {summary?.pendingPickups ?? 0}
            </span>
            <StatusBadge label="Pickup Queue" tone="warning" />
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E3DC] bg-white p-4 shadow-[0_1px_2px_rgba(20,40,63,0.04)]">
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-500">Assigned Deliveries</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EBF3FA] text-[#E8501C]">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold text-[#111827]">
              {summary?.pendingDeliveries ?? 0}
            </span>
            <StatusBadge label="In Route" tone="info" />
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E3DC] bg-white p-4 shadow-[0_1px_2px_rgba(20,40,63,0.04)]">
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-500">Completed Today</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E9F5F0] text-[#218765]">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold text-[#111827]">
              {summary?.completedDeliveries ?? 0}
            </span>
            <StatusBadge label="POD Captured" tone="success" />
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E3DC] bg-white p-4 shadow-[0_1px_2px_rgba(20,40,63,0.04)]">
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-500">Failed Attempts</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FCECEB] text-[#D9534F]">
              <XCircle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold text-[#111827]">
              {summary?.failedDeliveries ?? 0}
            </span>
            <StatusBadge
              label={summary?.failedDeliveries ? 'Attention' : 'Clear'}
              tone={summary?.failedDeliveries ? 'danger' : 'neutral'}
            />
          </div>
        </div>
      </div>

      {podShipmentId && (
        <Card
          title="Capture Proof of Delivery (POD)"
          subtitle="Record recipient signature and photo evidence to mark shipment DELIVERED."
        >
          <form onSubmit={handlePodSubmit} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <input
                  placeholder="Recipient Name *"
                  value={recipientName}
                  onChange={(e) => {
                    setRecipientName(e.target.value);
                    if (podError) setPodError(undefined);
                  }}
                  className={fieldInputClass(Boolean(podError), 'py-2.5 text-sm')}
                />
                <FieldError message={podError} />
              </div>
              <input
                placeholder="Recipient Contact"
                value={recipientContact}
                onChange={(e) => setRecipientContact(e.target.value)}
                className={fieldInputClass(false, 'py-2.5 text-sm')}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Signature</label>
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={110}
                  onPointerDown={(e) => {
                    drawing.current = true;
                    const ctx = canvasRef.current?.getContext('2d');
                    const rect = canvasRef.current?.getBoundingClientRect();
                    if (ctx && rect) {
                      ctx.beginPath();
                      ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                    }
                  }}
                  onPointerMove={(e) => {
                    if (!drawing.current) return;
                    const ctx = canvasRef.current?.getContext('2d');
                    const rect = canvasRef.current?.getBoundingClientRect();
                    if (ctx && rect) {
                      ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                      ctx.stroke();
                    }
                  }}
                  onPointerUp={() => {
                    drawing.current = false;
                  }}
                  className="mt-1 w-full touch-none rounded-lg border border-[#E6E3DC] bg-[#F3F1EC]"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Photo Evidence
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setPhotoDataUrl(String(reader.result));
                      reader.readAsDataURL(file);
                    }}
                    className="mt-1 w-full text-xs"
                  />
                </div>
                <input
                  placeholder="Delivery notes"
                  value={podNotes}
                  onChange={(e) => setPodNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E3DC] px-3 py-2 text-sm focus:border-[#E8501C] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="rounded-lg bg-[#218765] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#196b4f]"
              >
                Submit POD & Deliver
              </button>
              <button
                type="button"
                onClick={() => setPodShipmentId(null)}
                className="rounded-lg border border-[#E6E3DC] px-4 py-2.5 text-sm font-medium text-[#111827] hover:bg-[#F3F1EC]"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      {failShipmentId && (
        <Card
          title="Record Failed Delivery Attempt"
          subtitle="Provide a clear reason for dispatch rescheduling."
        >
          <form onSubmit={handleFailAttempt} noValidate className="space-y-3">
            <div>
              <input
                placeholder="Failure reason (e.g. Consignee not available)"
                value={failureReason}
                onChange={(e) => {
                  setFailureReason(e.target.value);
                  if (failError) setFailError(undefined);
                }}
                className={fieldInputClass(Boolean(failError), 'py-2.5 text-sm')}
              />
              <FieldError message={failError} />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-lg bg-[#D9534F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#b84340]"
              >
                Save Attempt
              </button>
              <button
                type="button"
                onClick={() => setFailShipmentId(null)}
                className="rounded-lg border border-[#E6E3DC] px-4 py-2.5 text-sm font-medium text-[#111827]"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Two-Column Dispatch Queues */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title={`Assigned Pickups (${data?.pickups.length ?? 0})`}
          subtitle="Merchant & shipper handover queue"
          actions={
            hasPermission('pickups:view') ? (
              <Link
                to="/app/pickups"
                className="text-xs font-semibold text-[#E8501C] hover:underline"
              >
                All Pickups
              </Link>
            ) : null
          }
        >
          {loading ? (
            <p className="py-6 text-center text-sm text-slate-500">Loading pickup queue...</p>
          ) : !data?.pickups.length ? (
            <div className="rounded-xl border border-dashed border-[#E6E3DC] bg-[#F3F1EC]/60 p-8 text-center">
              <Package className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">No Assigned Pickups</p>
              <p className="mt-1 text-xs text-slate-500">
                Pickups dispatched to this agent will appear here for one-tap confirmation.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.pickups.map((p) => (
                <div key={p.id} className="rounded-xl border border-[#E6E3DC] bg-[#F3F1EC]/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#111827]">
                      {p.pickupRef}
                    </span>
                    <StatusBadge label={p.status} tone="info" />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#111827]">{p.customerName}</p>
                  <p className="text-xs text-slate-600">
                    {p.pickupAddress}, {p.city} · {p.contactPhone}
                  </p>
                  <button
                    type="button"
                    onClick={() => void confirmPickup(p.id)}
                    className="mt-3 w-full rounded-full bg-[#111827] py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
                  >
                    Confirm Pickup
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title={`Assigned Deliveries (${data?.deliveries.length ?? 0})`}
          subtitle="Last-mile delivery & POD capture queue"
          actions={
            hasPermission('deliveries:view') ? (
              <Link
                to="/app/deliveries"
                className="text-xs font-semibold text-[#E8501C] hover:underline"
              >
                All Deliveries
              </Link>
            ) : null
          }
        >
          {loading ? (
            <p className="py-6 text-center text-sm text-slate-500">Loading delivery queue...</p>
          ) : !data?.deliveries.length ? (
            <div className="rounded-xl border border-dashed border-[#E6E3DC] bg-[#F3F1EC]/60 p-8 text-center">
              <Truck className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">No Assigned Deliveries</p>
              <p className="mt-1 text-xs text-slate-500">
                Active shipments assigned for last-mile delivery and POD capture will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.deliveries.map((d) => (
                <div key={d.id} className="rounded-xl border border-[#E6E3DC] bg-[#F3F1EC]/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#E8501C]">
                      {d.shipment.trackingNumber}
                    </span>
                    <StatusBadge label={d.shipment.status} tone="info" />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#111827]">
                    {d.shipment.receiverName}
                  </p>
                  <p className="text-xs text-slate-600">
                    {d.shipment.destinationAddress}, {d.shipment.destinationCity} ·{' '}
                    {d.shipment.receiverPhone}
                  </p>
                  {d.shipment.paymentType === 'COD' && (
                    <p className="mt-1.5 font-mono text-xs font-semibold text-[#B57B1E]">
                      Collect COD: ${d.shipment.codAmountUsd}
                    </p>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPodShipmentId(d.shipment.id);
                        setRecipientName(d.shipment.receiverName);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#218765] py-2 text-xs font-semibold text-white hover:bg-[#196b4f]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Capture POD
                    </button>
                    <button
                      type="button"
                      onClick={() => setFailShipmentId(d.shipment.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#F6C8C6] bg-[#FCECEB] py-2 text-xs font-semibold text-[#D9534F] hover:bg-[#f9dedd]"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Failed Attempt
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
