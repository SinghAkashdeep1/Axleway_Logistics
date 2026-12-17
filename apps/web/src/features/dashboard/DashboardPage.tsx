import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { StatusBadge } from '@logistics/ui';
import {
  AlertTriangle,
  Banknote,
  Box,
  CheckCircle2,
  CreditCard,
  Download,
  LifeBuoy,
  Plus,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';

interface CompanyDashboardData {
  kpis: {
    totalShipments: number;
    pendingPickups: number;
    inTransit: number;
    outForDelivery: number;
    delivered: number;
    failedDeliveries: number;
    rto: number;
  } | null;
  recentActivity: Array<{
    id: string;
    action: string;
    resourceType: string;
    createdAt: string;
    actorUser?: { firstName: string; lastName: string; email: string } | null;
  }>;
  shipmentTrends: Array<{ date: string; count: number }>;
  operationalAlerts: Array<{ severity: 'warning' | 'danger' | 'info'; message: string }>;
  billingSummary?: {
    openInvoicesCount: number;
    outstandingUsd: number;
    codUnsettledUsd: number;
  } | null;
  supportSummary?: {
    openTicketsCount: number;
  } | null;
}

export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const [data, setData] = useState<CompanyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  useEffect(() => {
    setData(null);
    setLoading(true);
    setError(null);
    void apiRequest<CompanyDashboardData>('/company/dashboard')
      .then((res) => setData(res.data))
      .catch((err) =>
        setError(err instanceof ApiClientError ? err.message : 'Unable to load dashboard'),
      )
      .finally(() => setLoading(false));
  }, [user?.id, user?.tenantId]);

  const kpis = data?.kpis ?? null;
  const maxTrend = Math.max(...(data?.shipmentTrends.map((t) => t.count) ?? [1]), 1);
  const trendPoints = (data?.shipmentTrends ?? []).map((trend, index, trends) => {
    const x = trends.length < 2 ? 360 : 44 + (index * 632) / (trends.length - 1);
    const y = 196 - (trend.count / maxTrend) * 156;
    return { x, y, ...trend };
  });
  const trendLine = trendPoints.map(({ x, y }) => `${x},${y}`).join(' ');
  const trendArea = trendPoints.length
    ? `44,208 ${trendLine} ${trendPoints[trendPoints.length - 1].x},208`
    : '';

  const deliveryRate =
    kpis && kpis.totalShipments > 0
      ? ((kpis.delivered / kpis.totalShipments) * 100).toFixed(1)
      : '0.0';

  const shipmentStatus = kpis
    ? [
        { label: 'Delivered', count: kpis.delivered, color: '#E8501C', query: 'DELIVERED' },
        { label: 'In transit', count: kpis.inTransit, color: '#4F83F1', query: 'IN_TRANSIT' },
        { label: 'Out for delivery', count: kpis.outForDelivery, color: '#8B5CF6', query: 'OUT_FOR_DELIVERY' },
        { label: 'Pending pickup', count: kpis.pendingPickups, color: '#F2A541', query: 'PENDING_PICKUP' },
        { label: 'Failed & RTO', count: kpis.failedDeliveries + kpis.rto, color: '#D9534F', query: 'FAILED_DELIVERY' },
      ]
    : [];

  const statusCount = shipmentStatus.reduce((total, status) => total + status.count, 0);
  let statusOffset = 0;
  const statusGradient = statusCount
    ? `conic-gradient(${shipmentStatus
        .map((status) => {
          const start = statusOffset;
          statusOffset += (status.count / statusCount) * 100;
          return `${status.color} ${start}% ${statusOffset}%`;
        })
        .join(', ')})`
    : '#EAE7E1';

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening';

  const activePoint =
    hoveredIndex !== null && trendPoints[hoveredIndex]
      ? trendPoints[hoveredIndex]
      : trendPoints.length > 0
        ? trendPoints[Math.floor(trendPoints.length / 2)]
        : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <>
            {greeting},{' '}
            <span className="text-[#D95B26]">{user?.firstName || 'Welcome'}</span>
          </>
        }
        subtitle={`${user?.tenantName ?? 'Workspace'} — Track today's orders, deliveries, and shipments needing attention.`}
        breadcrumbs={[{ label: 'Operations' }, { label: 'Operational Dashboard' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission('reports:view') && (
              <Link
                to="/app/reports"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#111827] transition-colors hover:bg-[#FAF9F7]"
              >
                <Download className="h-3.5 w-3.5" />
                Export Report
              </Link>
            )}
            {hasPermission('shipments:create') && (
              <Link
                to="/app/shipments/new"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(232,80,28,0.22)] transition-all hover:-translate-y-0.5"
              >
                <Plus className="h-3.5 w-3.5" />
                New shipment
              </Link>
            )}
          </div>
        }
      />

      {error && (
        <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading && !data && !error && (
        <div className="rounded-[18px] border border-[#EAE7E1] bg-white p-10 text-center text-sm text-[#8A8F98]">
          Loading operational dashboard metrics...
        </div>
      )}

      {data && (
        <>
          {/* Primary 5-card KPI Row (matches screenshot layout) */}
          {kpis && (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
              {/* Card 1: Hero Orange Card */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="hero-kpi-card rounded-[18px] text-white shadow-[0_6px_18px_rgba(224,74,24,0.22)] transition-transform hover:-translate-y-0.5"
              >
                <Link
                  to={hasPermission('shipments:view') ? '/app/shipments' : '/dashboard'}
                  className="block p-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20 text-white">
                      <Box className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[12px] font-medium text-white/90">Total Shipments</span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-white">
                      {kpis.totalShipments.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-medium text-white/85">
                      {kpis.outForDelivery} out now
                    </span>
                  </div>
                  <p className="mt-2.5 text-[11px] text-white/75">
                    {kpis.pendingPickups.toLocaleString()} pending pickups
                  </p>
                </Link>
              </motion.div>

              {/* Card 2: Delivery Rate */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.03 }}
                className="rounded-[18px] border border-[#EAE7E1] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.03)] transition-all hover:border-[#E8501C]"
              >
                <Link
                  to={
                    hasPermission('deliveries:view')
                      ? '/app/deliveries'
                      : hasPermission('shipments:view')
                        ? '/app/shipments'
                        : '/dashboard'
                  }
                  className="block p-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FEF3EB] text-[#E8501C]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[12px] font-medium text-[#4B5563]">Delivery rate</span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                      {deliveryRate}%
                    </span>
                    <span className="text-[11px] font-semibold text-[#16A34A]">
                      {kpis.delivered.toLocaleString()} done
                    </span>
                  </div>
                  <p className="mt-2.5 text-[11px] text-[#8A8F98]">
                    {kpis.delivered.toLocaleString()} delivered
                  </p>
                </Link>
              </motion.div>

              {/* Card 3: In Transit */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.06 }}
                className="rounded-[18px] border border-[#EAE7E1] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.03)] transition-all hover:border-[#E8501C]"
              >
                <Link
                  to={
                    hasPermission('shipments:view')
                      ? '/app/shipments'
                      : hasPermission('pickups:view')
                        ? '/app/pickups'
                        : '/dashboard'
                  }
                  className="block p-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F4F3F0] text-[#4B5563]">
                      <Truck className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[12px] font-medium text-[#4B5563]">In transit</span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                      {kpis.inTransit.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-medium text-[#6B7280]">
                      {kpis.outForDelivery} last-mile
                    </span>
                  </div>
                  <p className="mt-2.5 text-[11px] text-[#8A8F98]">Pickups &amp; routes</p>
                </Link>
              </motion.div>

              {/* Card 4: Attention */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.09 }}
                className="rounded-[18px] border border-[#EAE7E1] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.03)] transition-all hover:border-[#E8501C]"
              >
                <Link
                  to={hasPermission('shipments:view') ? '/app/shipments' : '/dashboard'}
                  className="block p-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[12px] font-medium text-[#4B5563]">Attention</span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                      {(kpis.failedDeliveries + kpis.rto).toLocaleString()}
                    </span>
                    <span className="text-[11px] font-semibold text-[#DC2626]">
                      {data.operationalAlerts.length} active
                    </span>
                  </div>
                  <div className="mt-2.5">
                    {hasPermission('shipments:view') ? (
                      <span className="text-[11px] font-medium text-[#E8501C]">
                        Review issues &rsaquo;
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#8A8F98]">Failed &amp; RTO</span>
                    )}
                  </div>
                </Link>
              </motion.div>

              {/* Card 5: COD / Billing or RTO */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.12 }}
                className="rounded-[18px] border border-[#EAE7E1] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.03)] transition-all hover:border-[#E8501C]"
              >
                {data.billingSummary ? (
                  <Link to="/app/billing" className="block p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FEF3EB] text-[#D95B26]">
                        <Banknote className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[12px] font-medium text-[#4B5563]">COD total</span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="truncate text-[22px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                        $
                        {data.billingSummary.codUnsettledUsd.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <p className="mt-2.5 truncate text-[11px] text-[#8A8F98]">
                      $
                      {data.billingSummary.outstandingUsd.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                      })}{' '}
                      pending ({data.billingSummary.openInvoicesCount} inv)
                    </p>
                  </Link>
                ) : (
                  <Link
                    to={
                      hasPermission('deliveries:view')
                        ? '/app/deliveries'
                        : hasPermission('shipments:view')
                          ? '/app/shipments'
                          : '/dashboard'
                    }
                    className="block p-4"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F4F3F0] text-[#4B5563]">
                        <RotateCcw className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[12px] font-medium text-[#4B5563]">Return to origin</span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-[26px] font-bold leading-none tracking-[-0.025em] tabular-nums text-[#111827]">
                        {kpis.rto.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-[#8A8F98]">
                        {kpis.failedDeliveries} failed
                      </span>
                    </div>
                    <p className="mt-2.5 text-[11px] text-[#8A8F98]">RTO queue</p>
                  </Link>
                )}
              </motion.div>
            </div>
          )}

          {/* Role-Scoped Finance & Support Summary Cards (when user has billing/support without ops KPIs, or support tickets summary) */}
          {((!kpis && data.billingSummary) || data.supportSummary) && (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {!kpis && data.billingSummary && (
                <>
                  <Link
                    to="/app/billing"
                    className="rounded-[18px] border border-[#EAE7E1] bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)] transition-all hover:border-[#E8501C]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FFFBEB] text-[#D97706]">
                        <CreditCard className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[12px] font-medium text-[#4B5563]">
                        Outstanding Invoices ({data.billingSummary.openInvoicesCount})
                      </span>
                    </div>
                    <p className="mt-3 text-[24px] font-bold tracking-[-0.025em] tabular-nums text-[#111827]">
                      $
                      {data.billingSummary.outstandingUsd.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                  </Link>

                  <Link
                    to="/app/billing"
                    className="rounded-[18px] border border-[#EAE7E1] bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)] transition-all hover:border-[#E8501C]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#16A34A]">
                        <Banknote className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[12px] font-medium text-[#4B5563]">
                        COD Collected (Unsettled)
                      </span>
                    </div>
                    <p className="mt-3 text-[24px] font-bold tracking-[-0.025em] tabular-nums text-[#111827]">
                      $
                      {data.billingSummary.codUnsettledUsd.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                  </Link>
                </>
              )}

              {data.supportSummary && (
                <Link
                  to="/app/support"
                  className="rounded-[18px] border border-[#EAE7E1] bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)] transition-all hover:border-[#E8501C]"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFF5FD] text-[#2B6CB0]">
                      <LifeBuoy className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[12px] font-medium text-[#4B5563]">
                      Open Support Tickets
                    </span>
                  </div>
                  <p className="mt-3 text-[24px] font-bold tracking-[-0.025em] tabular-nums text-[#111827]">
                    {data.supportSummary.openTicketsCount.toLocaleString()}
                  </p>
                </Link>
              )}
            </div>
          )}

          {/* Middle Charts Grid: 8 cols Trend + 4 cols Donut */}
          {kpis && (
            <div className="grid gap-5 lg:grid-cols-12">
              <Card
                title="Daily shipments booked"
                subtitle="Hover any day to compare shipment volume"
                className="lg:col-span-8"
                actions={
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-1 text-[11px] font-medium text-[#374151]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#E8501C]" />
                    Shipments
                  </span>
                }
              >
                {data.shipmentTrends.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[#8A8F98]">
                    No shipment volume trends recorded yet.
                  </p>
                ) : (
                  <div className="relative pt-2">
                    {activePoint && (
                      <div className="mb-2 inline-flex items-center gap-3 rounded-xl border border-[#EAE7E1] bg-white px-3.5 py-2 text-xs shadow-[0_8px_20px_rgba(17,24,39,0.08)]">
                        <span className="font-semibold text-[#111827]">{activePoint.date}</span>
                        <span className="inline-flex items-center gap-1.5 text-[#4B5563]">
                          <span className="h-2 w-2 rounded-full bg-[#E8501C]" />
                          Booked:
                        </span>
                        <span className="font-bold tabular-nums text-[#111827]">
                          {activePoint.count.toLocaleString()}
                        </span>
                      </div>
                    )}
                    <svg
                      viewBox="0 0 720 236"
                      className="h-56 w-full overflow-visible"
                      role="img"
                      aria-label="Shipment volume trend"
                      onMouseLeave={() => setHoveredIndex(null)}
                    >
                      <defs>
                        <linearGradient id="shipmentTrendFill" x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0%" stopColor="#E8501C" stopOpacity="0.18" />
                          <stop offset="100%" stopColor="#E8501C" stopOpacity="0.01" />
                        </linearGradient>
                      </defs>
                      {[48, 101, 154, 208].map((y, index) => (
                        <g key={y}>
                          <line
                            x1="44"
                            y1={y}
                            x2="676"
                            y2={y}
                            stroke="#EBE8E2"
                            strokeDasharray="3 4"
                          />
                          <text x="2" y={y + 4} fontSize="10.5" fill="#9CA3AF">
                            {Math.round((maxTrend * (3 - index)) / 3).toLocaleString()}
                          </text>
                        </g>
                      ))}
                      <polygon points={trendArea} fill="url(#shipmentTrendFill)" />
                      <polyline
                        points={trendLine}
                        fill="none"
                        stroke="#E8501C"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {trendPoints.map((point, idx) => {
                        const isActive = activePoint?.date === point.date;
                        return (
                          <g
                            key={point.date}
                            onMouseEnter={() => setHoveredIndex(idx)}
                            className="cursor-pointer"
                          >
                            {isActive && (
                              <line
                                x1={point.x}
                                y1="32"
                                x2={point.x}
                                y2="208"
                                stroke="#EAE7E1"
                                strokeDasharray="3 3"
                              />
                            )}
                            <circle
                              cx={point.x}
                              cy={point.y}
                              r={isActive ? 5.5 : 4}
                              fill="white"
                              stroke="#E8501C"
                              strokeWidth="2.2"
                            />
                            <text x={point.x} y="228" textAnchor="middle" fontSize="10.5" fill="#9CA3AF">
                              {point.date.slice(5)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}
              </Card>

              <Card
                title="Shipment status mix"
                subtitle="Click any status to filter shipments"
                className="lg:col-span-4"
                actions={
                  hasPermission('reports:view') ? (
                    <Link
                      to="/app/reports"
                      className="inline-flex items-center rounded-full bg-[#111827] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#1F2937]"
                    >
                      Full reports
                    </Link>
                  ) : undefined
                }
              >
                <div className="flex flex-col items-center gap-5 py-3 sm:flex-row sm:justify-between">
                  <div
                    className="relative grid h-36 w-36 shrink-0 place-items-center rounded-full"
                    style={{ background: statusGradient }}
                  >
                    <div className="grid h-24 w-24 place-items-center rounded-full bg-white text-center shadow-inner">
                      <div>
                        <p className="text-[20px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#111827]">
                          {statusCount.toLocaleString()}
                        </p>
                        <p className="mt-1 text-[10.5px] text-[#8A8F98]">Total orders</p>
                      </div>
                    </div>
                  </div>
                  <div className="w-full space-y-2.5 sm:flex-1">
                    {shipmentStatus.map((status) => (
                      <Link
                        key={status.label}
                        to={
                          hasPermission('shipments:view')
                            ? `/app/shipments?status=${encodeURIComponent(status.query)}`
                            : '#'
                        }
                        className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-0.5 text-[12px] transition-colors hover:bg-[#FAF9F7]"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-[#4B5563]">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: status.color }}
                          />
                          <span className="truncate">{status.label}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-[#111827]">
                          {statusCount > 0
                            ? `${((status.count / statusCount) * 100).toFixed(1)}%`
                            : '0.0%'}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* Operational Alerts / Status Cards (3-column tinted cards matching Hub performance row) */}
          {kpis && (
            <Card
              title="Operational alerts & status"
              subtitle="Real-time exception & network notices"
              actions={
                hasPermission('hubs:view') ? (
                  <Link
                    to="/app/hubs"
                    className="inline-flex items-center rounded-full bg-[#111827] px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#1F2937]"
                  >
                    Manage hubs &amp; routes
                  </Link>
                ) : (
                  <StatusBadge
                    label={`${data.operationalAlerts.length} Active`}
                    tone={data.operationalAlerts.length > 0 ? 'danger' : 'success'}
                  />
                )
              }
            >
              {data.operationalAlerts.length === 0 ? (
                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="rounded-2xl border border-[#F5E6DD] bg-[#FDF8F5] p-4">
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#4B5563] shadow-2xs">
                        DELIVERED
                      </span>
                      <StatusBadge label="On Schedule" tone="warning" />
                    </div>
                    <p className="mt-2.5 text-[13px] font-semibold text-[#111827]">
                      Completion Rate
                    </p>
                    <p className="mt-2 text-[22px] font-bold tracking-[-0.02em] tabular-nums text-[#D95B26]">
                      {deliveryRate}%
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F5E6DD]">
                      <div
                        className="h-full rounded-full bg-[#E8501C]"
                        style={{ width: `${Math.min(Number(deliveryRate), 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E0E9F7] bg-[#F5F8FD] p-4">
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#4B5563] shadow-2xs">
                        TRANSIT
                      </span>
                      <StatusBadge label="On Track" tone="info" />
                    </div>
                    <p className="mt-2.5 text-[13px] font-semibold text-[#111827]">
                      Active Linehaul &amp; Last Mile
                    </p>
                    <p className="mt-2 text-[22px] font-bold tracking-[-0.02em] tabular-nums text-[#3B82F6]">
                      {(kpis.inTransit + kpis.outForDelivery).toLocaleString()}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E0E9F7]">
                      <div className="h-full w-3/4 rounded-full bg-[#3B82F6]" />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#EAE3F7] bg-[#F8F6FD] p-4">
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#4B5563] shadow-2xs">
                        ALERTS
                      </span>
                      <StatusBadge label="Healthy" tone="success" />
                    </div>
                    <p className="mt-2.5 text-[13px] font-semibold text-[#111827]">
                      No Active Operational Alerts
                    </p>
                    <p className="mt-2 text-[22px] font-bold tracking-[-0.02em] tabular-nums text-[#7C3AED]">
                      0
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE3F7]">
                      <div className="h-full w-full rounded-full bg-[#7C3AED]" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {data.operationalAlerts.map((alert, idx) => {
                    const palette =
                      idx % 3 === 0
                        ? 'border-[#F5E6DD] bg-[#FDF8F5]'
                        : idx % 3 === 1
                          ? 'border-[#E0E9F7] bg-[#F5F8FD]'
                          : 'border-[#EAE3F7] bg-[#F8F6FD]';
                    return (
                      <div key={idx} className={`rounded-2xl border p-4 ${palette}`}>
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge
                            label={alert.severity === 'danger' ? 'Needs Attention' : 'Notice'}
                            tone={alert.severity === 'danger' ? 'danger' : 'warning'}
                          />
                          {hasPermission('shipments:view') && (
                            <Link
                              to="/app/shipments"
                              className="text-[11px] font-semibold text-[#E8501C] hover:underline"
                            >
                              Inspect &rsaquo;
                            </Link>
                          )}
                        </div>
                        <p className="mt-2.5 text-[12.5px] font-medium leading-snug text-[#111827]">
                          {alert.message}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* Bottom Card: Recent Activity */}
          {hasPermission('audit:view') && (
            <Card
              title="Recent activity"
              subtitle="Latest audited tenant mutations"
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  {hasPermission('shipments:create') && (
                    <Link
                      to="/app/shipments/new"
                      className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-xs"
                    >
                      <Plus className="h-3 w-3" />
                      New shipment
                    </Link>
                  )}
                  <Link
                    to="/app/audit"
                    className="inline-flex items-center rounded-full bg-[#111827] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1F2937]"
                  >
                    See all activity
                  </Link>
                </div>
              }
            >
              {data.recentActivity.length === 0 ? (
                <p className="py-4 text-sm text-[#8A8F98]">No recent audit events recorded.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-[#F0EDE6] text-[12px]">
                    <thead className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#8A8F98]">
                      <tr>
                        <th className="py-2.5 pr-4">Action</th>
                        <th className="py-2.5 pr-4">Entity</th>
                        <th className="py-2.5 pr-4">Actor</th>
                        <th className="py-2.5">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EDE6]">
                      {data.recentActivity.map((act) => (
                        <tr key={act.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 pr-4 font-semibold text-[#111827]">{act.action}</td>
                          <td className="py-3 pr-4">
                            <StatusBadge label={act.resourceType} tone="info" showDot={false} />
                          </td>
                          <td className="py-3 pr-4 text-[#4B5563]">
                            {act.actorUser
                              ? `${act.actorUser.firstName} ${act.actorUser.lastName}`
                              : 'System'}
                          </td>
                          <td className="py-3 tabular-nums text-[#8A8F98]">
                            {new Date(act.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {!kpis &&
            !data.billingSummary &&
            !data.supportSummary &&
            !hasPermission('audit:view') && (
              <Card
                title="Role Workspace Ready"
                subtitle="Use the sidebar navigation to access modules assigned to your role."
              >
                <p className="text-sm text-[#4B5563]">
                  Signed in as <span className="font-semibold text-[#111827]">{user?.email}</span>.
                  Only modules and data authorized by your assigned role permissions are displayed.
                </p>
              </Card>
            )}
        </>
      )}
    </div>
  );
}
