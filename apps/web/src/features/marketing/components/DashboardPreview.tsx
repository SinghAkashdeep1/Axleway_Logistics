import { StatusBadge } from '@logistics/ui';
import { ArrowUpRight, Box, CheckCircle2, Clock, Truck } from 'lucide-react';

const PREVIEW_ROWS = [
  {
    waybill: 'AXL-US-2026-88412',
    lane: 'Newark Hub → Chicago O\'Hare',
    mode: 'COURIER',
    cod: '$148.50',
    status: 'IN TRANSIT',
    tone: 'info' as const,
  },
  {
    waybill: 'AXL-US-2026-88413',
    lane: 'Port of Los Angeles → Ontario DC',
    mode: 'BROKER',
    cod: '$482.00',
    status: 'CLEARED',
    tone: 'success' as const,
  },
  {
    waybill: 'AXL-US-2026-88414',
    lane: 'Port of Savannah → Dallas Hub',
    mode: 'FORWARDER',
    cod: '$925.00',
    status: 'DISPATCHED',
    tone: 'warning' as const,
  },
];

export function DashboardPreview() {
  return (
    <div
      aria-label="Product dashboard preview"
      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-navy-950/10"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-navy-950 px-5 py-3 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="ml-2 font-mono text-slate-400">ops.lakasflow.ph/dispatch</span>
        </div>
        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-200">
          Interactive Platform Preview (Sample Data)
        </span>
      </div>

      <div className="grid gap-4 bg-slate-50/70 p-5 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active Waybills</span>
            <Box className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-950">48,920</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <ArrowUpRight className="h-3.5 w-3.5" />
            Sample NCR + Provincial volume
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>On-Time SLA Rate</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-950">97.4%</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            Hub-to-door target compliance
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>COD Pending Remittance</span>
            <Truck className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-950">$241,865</p>
          <p className="mt-1 text-xs text-slate-500">Reconciled per branch batch</p>
        </div>
      </div>

      <div className="border-t border-slate-200 bg-white px-5 py-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="py-2 pr-4 font-medium">Waybill</th>
                <th className="py-2 pr-4 font-medium">Lane</th>
                <th className="py-2 pr-4 font-medium">Workflow</th>
                <th className="py-2 pr-4 font-medium">Value / COD</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PREVIEW_ROWS.map((row) => (
                <tr key={row.waybill}>
                  <td className="py-2.5 pr-4 font-mono font-medium text-navy-950">{row.waybill}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{row.lane}</td>
                  <td className="py-2.5 pr-4 font-medium text-slate-700">{row.mode}</td>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{row.cod}</td>
                  <td className="py-2.5">
                    <StatusBadge label={row.status} tone={row.tone} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
