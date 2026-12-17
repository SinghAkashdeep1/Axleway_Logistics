import React, { useState } from 'react';
import { Calculator, Plus, Tag } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination';
import { useBackendPagination } from '../../hooks/usePagination';
import { apiRequest } from '../../lib/apiClient';
import { useBannerToasts } from '../../components/feedback/ToastContext';

interface RateCard {
  id: string;
  code: string;
  name: string;
  version: number;
  serviceType: string;
  originZoneCode?: string | null;
  destinationZoneCode?: string | null;
  baseRateUsd: string | number;
  perLbRateUsd: string | number;
  minWeightLbs: string | number;
  taxRatePercent: string | number;
  effectiveFrom: string;
  isActive: boolean;
}

interface AdditionalCharge {
  id: string;
  code: string;
  name: string;
  chargeType: 'FIXED' | 'PERCENT_OF_FREIGHT';
  amountUsd: string | number;
  isActive: boolean;
}

interface CalculationResult {
  currency: string;
  rateCard: { code: string; name: string; version: number; serviceType: string };
  billableWeightLbs: number;
  baseRateUsd: number;
  weightChargeUsd: number;
  freightUsd: number;
  additionalCharges: Array<{ code: string; name: string; computedUsd: number }>;
  additionalTotalUsd: number;
  subtotalUsd: number;
  taxRatePercent: number;
  taxUsd: number;
  totalUsd: number;
}

export const PricingPage: React.FC = () => {
  const [calcResult, setCalcResult] = useState<CalculationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  useBannerToasts(error, setError);

  const {
    items: rateCards,
    total: totalRateCards,
    page: rateCardsPage,
    limit: rateCardsLimit,
    setPage: setRateCardsPage,
    setLimit: setRateCardsLimit,
    reload: reloadRateCards,
  } = useBackendPagination<RateCard>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: RateCard[]; total: number }>(
      `/pricing/rate-cards?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const {
    items: charges,
    total: totalCharges,
    page: chargesPage,
    limit: chargesLimit,
    setPage: setChargesPage,
    setLimit: setChargesLimit,
    reload: reloadCharges,
  } = useBackendPagination<AdditionalCharge>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: AdditionalCharge[]; total: number }>(
      `/pricing/charges?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const [rcForm, setRcForm] = useState({
    code: 'RC-STD-US',
    name: 'US Ground Standard Courier Rate Card',
    serviceType: 'STANDARD',
    baseRateUsd: 9.5,
    perLbRateUsd: 1.25,
    minWeightLbs: 1,
    taxRatePercent: 8.25,
  });

  const [calcForm, setCalcForm] = useState({
    serviceType: 'STANDARD',
    weightLbs: 7.5,
    additionalChargeCodes: [] as string[],
  });

  const [chgForm, setChgForm] = useState({
    code: '',
    name: '',
    chargeType: 'FIXED' as 'FIXED' | 'PERCENTAGE',
    amountUsd: 5,
  });

  const loadData = async () => {
    try {
      setError(null);
      await Promise.all([reloadRateCards(), reloadCharges()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pricing configuration');
    }
  };

  const handlePublishRateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await apiRequest('/pricing/rate-cards', {
        method: 'POST',
        body: JSON.stringify(rcForm),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish rate card');
    }
  };

  const handleCreateCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await apiRequest('/pricing/charges', {
        method: 'POST',
        body: JSON.stringify({
          code: chgForm.code.trim().toUpperCase(),
          name: chgForm.name.trim(),
          chargeType: chgForm.chargeType,
          amountUsd: Number(chgForm.amountUsd),
        }),
      });
      setChgForm({ code: '', name: '', chargeType: 'FIXED', amountUsd: 5 });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create additional charge');
    }
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      const res = await apiRequest<CalculationResult>('/pricing/calculate', {
        method: 'POST',
        body: JSON.stringify(calcForm),
      });
      setCalcResult(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to calculate rate');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pricing & Rate Cards (USD)</h1>
        <p className="text-sm text-slate-600">
          Configure versioned rate cards, additional surcharges, and test deterministic USD pricing.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
              <Tag className="h-4 w-4 text-[#E8501C]" /> Versioned Rate Cards
            </h2>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Code / Version</th>
                    <th className="px-3 py-2">Service</th>
                    <th className="px-3 py-2">Base (USD)</th>
                    <th className="px-3 py-2">Per Lb (USD)</th>
                    <th className="px-3 py-2">Tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {rateCards.map((rc) => (
                    <tr key={rc.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">
                          {rc.code} <span className="text-xs text-[#E8501C]">v{rc.version}</span>
                        </div>
                        <div className="text-xs text-slate-500">{rc.name}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{rc.serviceType}</td>
                      <td className="px-3 py-2.5 font-mono">
                        ${Number(rc.baseRateUsd).toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        ${Number(rc.perLbRateUsd).toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5">{Number(rc.taxRatePercent)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={rateCardsPage}
              limit={rateCardsLimit}
              total={totalRateCards}
              onPageChange={setRateCardsPage}
              onLimitChange={setRateCardsLimit}
              itemLabel="rate cards"
            />

            <form noValidate
              onSubmit={handlePublishRateCard}
              className="mt-5 grid grid-cols-2 gap-3 border-t pt-4 md:grid-cols-4"
            >
              <input
                required
                placeholder="Code"
                value={rcForm.code}
                onChange={(e) => setRcForm({ ...rcForm, code: e.target.value })}
                className="rounded border border-[#EAE7E1] px-2.5 py-1.5 text-sm"
              />
              <input
                required
                placeholder="Name"
                value={rcForm.name}
                onChange={(e) => setRcForm({ ...rcForm, name: e.target.value })}
                className="col-span-2 rounded border border-[#EAE7E1] px-2.5 py-1.5 text-sm"
              />
              <select
                value={rcForm.serviceType}
                onChange={(e) => setRcForm({ ...rcForm, serviceType: e.target.value })}
                className="rounded border border-[#EAE7E1] px-2.5 py-1.5 text-sm"
              >
                <option value="STANDARD">STANDARD</option>
                <option value="EXPRESS">EXPRESS</option>
                <option value="SAME_DAY">SAME_DAY</option>
                <option value="FREIGHT">FREIGHT</option>
              </select>
              <input
                type="number"
                step="0.01"
                placeholder="Base USD"
                value={rcForm.baseRateUsd}
                onChange={(e) => setRcForm({ ...rcForm, baseRateUsd: Number(e.target.value) })}
                className="rounded border border-[#EAE7E1] px-2.5 py-1.5 text-sm"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Per Lb USD"
                value={rcForm.perLbRateUsd}
                onChange={(e) => setRcForm({ ...rcForm, perLbRateUsd: Number(e.target.value) })}
                className="rounded border border-[#EAE7E1] px-2.5 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111827] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#1F2937]"
              >
                <Plus className="h-4 w-4" /> Publish New Version
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-slate-900">Additional Charges</h2>
            <form noValidate onSubmit={handleCreateCharge} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                required
                placeholder="Code (CHG-INS)"
                value={chgForm.code}
                onChange={(e) => setChgForm({ ...chgForm, code: e.target.value })}
                className="rounded border border-[#EAE7E1] px-2.5 py-1.5 text-xs"
              />
              <input
                required
                placeholder="Charge Name"
                value={chgForm.name}
                onChange={(e) => setChgForm({ ...chgForm, name: e.target.value })}
                className="rounded border border-[#EAE7E1] px-2.5 py-1.5 text-xs"
              />
              <select
                value={chgForm.chargeType}
                onChange={(e) =>
                  setChgForm({ ...chgForm, chargeType: e.target.value as 'FIXED' | 'PERCENTAGE' })
                }
                className="rounded border border-[#EAE7E1] bg-white px-2 py-1.5 text-xs"
              >
                <option value="FIXED">FIXED (USD)</option>
                <option value="PERCENTAGE">PERCENTAGE (%)</option>
              </select>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={chgForm.amountUsd}
                  onChange={(e) => setChgForm({ ...chgForm, amountUsd: Number(e.target.value) })}
                  className="w-20 rounded border border-[#EAE7E1] px-2 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="flex-1 rounded bg-[#111827] px-2.5 py-1.5 text-xs font-semibold text-white"
                >
                  Add
                </button>
              </div>
            </form>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {charges.map((ch) => (
                <div key={ch.id} className="rounded-lg border border-[#EAE7E1] bg-slate-50 p-3">
                  <div className="font-semibold text-slate-900">{ch.name}</div>
                  <div className="text-xs text-slate-500">
                    {ch.code} · {ch.chargeType} ·{' '}
                    {ch.chargeType === 'FIXED'
                      ? `$${Number(ch.amountUsd).toFixed(2)}`
                      : `${Number(ch.amountUsd)}%`}
                  </div>
                </div>
              ))}
            </div>
            <Pagination
              page={chargesPage}
              limit={chargesLimit}
              total={totalCharges}
              onPageChange={setChargesPage}
              onLimitChange={setChargesLimit}
              itemLabel="charges"
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#EAE7E1] bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
            <Calculator className="h-4 w-4 text-[#E8501C]" /> Charge Calculator
          </h2>
          <form noValidate onSubmit={handleCalculate} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Service Level</label>
              <select
                value={calcForm.serviceType}
                onChange={(e) => setCalcForm({ ...calcForm, serviceType: e.target.value })}
                className="w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              >
                <option value="STANDARD">STANDARD</option>
                <option value="EXPRESS">EXPRESS</option>
                <option value="SAME_DAY">SAME_DAY</option>
                <option value="FREIGHT">FREIGHT</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Weight (lbs)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={calcForm.weightLbs}
                onChange={(e) => setCalcForm({ ...calcForm, weightLbs: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            {charges.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Additional Charges
                </label>
                <div className="space-y-1.5 rounded-lg border border-[#EAE7E1] bg-slate-50 p-2.5">
                  {charges.map((ch) => {
                    const checked = calcForm.additionalChargeCodes.includes(ch.code);
                    return (
                      <label
                        key={ch.id}
                        className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-700"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setCalcForm((prev) => ({
                                ...prev,
                                additionalChargeCodes: e.target.checked
                                  ? [...prev.additionalChargeCodes, ch.code]
                                  : prev.additionalChargeCodes.filter((c) => c !== ch.code),
                              }));
                            }}
                          />
                          <span className="font-medium">{ch.name}</span>
                        </span>
                        <span className="text-slate-500">
                          {ch.chargeType === 'FIXED'
                            ? `$${Number(ch.amountUsd).toFixed(2)}`
                            : `${Number(ch.amountUsd)}%`}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <button
              type="submit"
              className="w-full rounded-lg bg-[#E8501C] py-2 text-sm font-semibold text-white hover:bg-[#D44414]"
            >
              Calculate Quote
            </button>
          </form>

          {calcResult && (
            <div className="mt-5 space-y-2 rounded-lg border border-[#EAE7E1] bg-slate-50 p-4 text-sm">
              <div className="text-xs font-semibold text-[#D95B26]">
                {calcResult.rateCard.code} (v{calcResult.rateCard.version})
              </div>
              <div className="flex justify-between">
                <span>Billable Weight</span>
                <span className="font-mono">{calcResult.billableWeightLbs} lbs</span>
              </div>
              <div className="flex justify-between">
                <span>Base + Weight Freight</span>
                <span className="font-mono">${calcResult.freightUsd.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Additional Charges</span>
                <span className="font-mono">${calcResult.additionalTotalUsd.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Sales Tax ({calcResult.taxRatePercent}%)</span>
                <span className="font-mono">${calcResult.taxUsd.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-bold text-slate-900">
                <span>Total (USD)</span>
                <span className="font-mono">${calcResult.totalUsd.toFixed(2)}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
