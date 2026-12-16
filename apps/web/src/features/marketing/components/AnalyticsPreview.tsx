const REGIONAL_BARS = [
  { region: 'Northeast Corridor (NY / NJ / PA)', volume: 92, label: '92% SLA' },
  { region: 'Midwest Hub (IL / OH / MI)', volume: 86, label: '86% SLA' },
  { region: 'Southeast Network (GA / FL / NC)', volume: 89, label: '89% SLA' },
  { region: 'South Central (TX / OK / LA)', volume: 84, label: '84% SLA' },
  { region: 'West Coast Gateway (CA / WA / AZ)', volume: 81, label: '81% SLA' },
];

export function AnalyticsPreview() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-sm font-semibold text-navy-950">
            Regional SLA & Linehaul Performance
          </h3>
          <p className="text-xs text-slate-500">Sample operational analytics visualization</p>
        </div>
        <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-brand-600">
          USD Settlement Ready
        </span>
      </div>

      <div className="mt-5 space-y-4">
        {REGIONAL_BARS.map((item) => (
          <div key={item.region}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">{item.region}</span>
              <span className="font-semibold text-navy-950">{item.label}</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-navy-900 to-brand-600"
                style={{ width: `${item.volume}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-center">
        <div>
          <p className="text-xs text-slate-500">Avg Hub Dwell</p>
          <p className="mt-0.5 text-base font-bold text-navy-950">3.2 hrs</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">First-Attempt POD</p>
          <p className="mt-0.5 text-base font-bold text-navy-950">91.8%</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">COD Turnaround</p>
          <p className="mt-0.5 text-base font-bold text-navy-950">T+1 Day</p>
        </div>
      </div>
    </div>
  );
}
