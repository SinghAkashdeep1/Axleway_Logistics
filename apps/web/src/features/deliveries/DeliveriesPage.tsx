import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/components/feedback/ToastContext';
import { GoogleMapCanvas, type GoogleMapMarker } from '@/components/maps/LazyGoogleMapCanvas';
import { resolveLocationCoords } from '@/components/maps/googleMapsLoader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

interface DeliveryKpis {
  activeAssignments: number;
  completedToday: number;
  failedAttemptsToday: number;
  totalPods: number;
  rtoShipments: number;
}

interface AssignmentRow {
  id: string;
  batchCode: string | null;
  status: string;
  agent: { id: string; agentCode: string; fullName: string };
  shipment: {
    id: string;
    trackingNumber: string;
    status: string;
    receiverName: string;
    destinationCity: string;
  };
}

interface ShipmentOption {
  id: string;
  trackingNumber: string;
  status: string;
  destinationCity: string;
}

interface AgentOption {
  id: string;
  fullName: string;
  agentCode: string;
}

export function DeliveriesPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [kpis, setKpis] = useState<DeliveryKpis | null>(null);
  const [shipments, setShipments] = useState<ShipmentOption[]>([]);
  const [agents, setAgents] = useState<AgentOption[]>([]);

  const [selectedShipmentId, setSelectedShipmentId] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [batchCode, setBatchCode] = useState('');

  const {
    items: assignments,
    total,
    page,
    limit,
    setPage,
    setLimit,
    reload: reloadAssignments,
  } = useBackendPagination<AssignmentRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: AssignmentRow[]; total: number }>(
      `/deliveries?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const loadMeta = useCallback(async () => {
    const [kRes, sRes, agRes] = await Promise.all([
      apiRequest<DeliveryKpis>('/deliveries/kpis').catch(() => ({ data: null })),
      hasPermission('shipments:view')
        ? apiRequest<{ items: ShipmentOption[] }>('/shipments?limit=50').catch(() => ({
            data: { items: [] },
          }))
        : Promise.resolve({ data: { items: [] as ShipmentOption[] } }),
      hasPermission('agents:view')
        ? apiRequest<AgentOption[]>('/agents').catch(() => ({ data: [] }))
        : Promise.resolve({ data: [] as AgentOption[] }),
    ]);
    if (kRes.data) setKpis(kRes.data);
    setShipments(sRes.data.items);
    setAgents(agRes.data);
    if (sRes.data.items[0] && !selectedShipmentId) setSelectedShipmentId(sRes.data.items[0].id);
    if (agRes.data[0] && !selectedAgentId) setSelectedAgentId(agRes.data[0].id);
  }, [hasPermission, selectedShipmentId, selectedAgentId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const load = useCallback(async () => {
    await Promise.all([reloadAssignments(), loadMeta()]);
  }, [reloadAssignments, loadMeta]);

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentId) {
      toast.error('Please select a shipment to assign.');
      return;
    }
    if (!selectedAgentId) {
      toast.error('Please select a delivery agent.');
      return;
    }
    try {
      await apiRequest('/deliveries/assign', {
        method: 'POST',
        body: JSON.stringify({
          shipmentIds: [selectedShipmentId],
          agentId: selectedAgentId,
          batchCode: batchCode || undefined,
        }),
      });
      toast.success('Delivery assigned successfully.');
      setBatchCode('');
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Assignment failed');
    }
  };

  const handleReassign = async (shipmentId: string, newAgentId: string) => {
    if (!newAgentId) return;
    try {
      await apiRequest('/deliveries/reassign', {
        method: 'POST',
        body: JSON.stringify({ shipmentId, newAgentId }),
      });
      toast.success('Delivery reassigned.');
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Reassignment failed');
    }
  };

  const handleRedeliver = async (shipmentId: string) => {
    await apiRequest(`/deliveries/${shipmentId}/redeliver`, { method: 'POST' });
    toast.success('Redelivery scheduled.');
    await load();
  };

  const handleInitiateRto = async (shipmentId: string, destinationCity: string) => {
    await apiRequest(`/deliveries/${shipmentId}/rto`, {
      method: 'POST',
      body: JSON.stringify({
        targetStatus: 'RETURN_INITIATED',
        location: destinationCity,
        reason: 'Max delivery attempts reached',
      }),
    });
    toast.success('Return-to-Origin initiated.');
    await load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Dispatch & Performance"
        subtitle="Assign delivery batches, reassign riders, manage redeliveries, and monitor POD/RTO KPIs."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Deliveries' }]}
      />

      {kpis && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card title="Active Assignments">
            <p className="text-2xl font-bold text-[#111827]">{kpis.activeAssignments}</p>
          </Card>
          <Card title="Completed Today">
            <p className="text-2xl font-bold text-emerald-700">{kpis.completedToday}</p>
          </Card>
          <Card title="Failed Attempts Today">
            <p className="text-2xl font-bold text-rose-700">{kpis.failedAttemptsToday}</p>
          </Card>
          <Card title="Total PODs">
            <p className="text-2xl font-bold text-[#D95B26]">{kpis.totalPods}</p>
          </Card>
          <Card title="RTO Pipeline">
            <p className="text-2xl font-bold text-amber-700">{kpis.rtoShipments}</p>
          </Card>
        </div>
      )}

      <Card title="Assign Shipment to Delivery Agent">
        <form noValidate onSubmit={handleAssign} className="grid gap-3 sm:grid-cols-4">
          <select
            value={selectedShipmentId}
            onChange={(e) => setSelectedShipmentId(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs"
          >
            <option value="">
              {shipments.length === 0 ? '-- No shipments available --' : '-- Select Shipment --'}
            </option>
            {shipments.map((s) => (
              <option key={s.id} value={s.id}>
                {s.trackingNumber} ({s.status})
              </option>
            ))}
          </select>
          <select
            value={selectedAgentId}
            onChange={(e) => setSelectedAgentId(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-xs"
          >
            <option value="">
              {agents.length === 0 ? '-- No active agents available --' : '-- Select Delivery Agent --'}
            </option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.fullName} ({a.agentCode})
              </option>
            ))}
          </select>
          <input
            placeholder="Batch Code (optional)"
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white"
          >
            Assign Delivery
          </button>
        </form>
      </Card>

      <GoogleMapCanvas
        title="Last-Mile Delivery Map"
        subtitle="Active delivery destinations and assigned field riders"
        markers={useMemo<GoogleMapMarker[]>(
          () =>
            assignments.map((a, idx) => {
              const coords = resolveLocationCoords({ city: a.shipment.destinationCity }, idx);
              return {
                id: a.id,
                lat: coords.lat,
                lng: coords.lng,
                title: `${a.shipment.trackingNumber} · ${a.shipment.receiverName}`,
                subtitle: `${a.shipment.destinationCity} · Rider: ${a.agent.fullName}`,
                badge: a.shipment.status,
                color:
                  a.shipment.status === 'DELIVERED'
                    ? '#10B981'
                    : a.shipment.status.includes('FAILED')
                      ? '#EF4444'
                      : '#E8501C',
              };
            }),
          [assignments],
        )}
        heightClassName="h-60"
      />

      <Card title="Active Delivery Assignments">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE7E1] uppercase text-slate-500">
                <th className="py-2.5 pr-4">Waybill</th>
                <th className="py-2.5 pr-4">Batch</th>
                <th className="py-2.5 pr-4">Assigned Agent</th>
                <th className="py-2.5 pr-4">Shipment Status</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No active delivery assignments found.
                  </td>
                </tr>
              ) : (
                assignments.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 pr-4">
                    <Link
                      to={`/app/shipments/${a.shipment.id}`}
                      className="font-mono font-semibold text-brand-600 hover:underline"
                    >
                      {a.shipment.trackingNumber}
                    </Link>
                    <p className="text-slate-500">
                      {a.shipment.receiverName} · {a.shipment.destinationCity}
                    </p>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-600">{a.batchCode ?? '—'}</td>
                  <td className="py-3 pr-4">
                    {agents.length === 0 ? (
                      a.agent?.fullName ? (
                        <span className="font-medium text-[#111827]">{a.agent.fullName}</span>
                      ) : (
                        <span className="italic text-slate-400">No agent assigned</span>
                      )
                    ) : (
                      <select
                        value={a.agent?.id ?? ''}
                        onChange={(e) => void handleReassign(a.shipment.id, e.target.value)}
                        className="rounded border border-[#EAE7E1] bg-white px-2 py-1"
                      >
                        {!a.agent && <option value="">Unassigned</option>}
                        {a.agent && !agents.some((ag) => ag.id === a.agent.id) && (
                          <option value={a.agent.id}>{a.agent.fullName}</option>
                        )}
                        {agents.map((ag) => (
                          <option key={ag.id} value={ag.id}>
                            {ag.fullName}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge label={a.shipment.status} tone="info" />
                  </td>
                  <td className="py-3 flex flex-wrap gap-2">
                    <Link
                      to={`/app/shipments/${a.shipment.id}`}
                      className="rounded border border-[#EAE7E1] px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      View
                    </Link>
                    {(a.shipment.status === 'DELIVERY_FAILED' ||
                      a.shipment.status === 'FAILED_DELIVERY') && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleRedeliver(a.shipment.id)}
                          className="rounded border border-[#EAE7E1] px-2 py-1 hover:bg-slate-50"
                        >
                          Redeliver
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleInitiateRto(a.shipment.id, a.shipment.destinationCity)
                          }
                          className="rounded border border-rose-300 px-2 py-1 text-rose-700 hover:bg-rose-50"
                        >
                          Initiate RTO
                        </button>
                      </>
                    )}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          limit={limit}
          total={total}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="assignments"
        />
      </Card>
    </div>
  );
}
