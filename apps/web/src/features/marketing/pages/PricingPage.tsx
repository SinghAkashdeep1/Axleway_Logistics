import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Info } from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';
import { fetchPublicPlans, type PublicSubscriptionPlan } from '@/services/publicApiService';

type BillingInterval = 'monthly' | 'annual';

export function PricingPage() {
  const [interval, setInterval] = useState<BillingInterval>('monthly');
  const [plans, setPlans] = useState<PublicSubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicPlans()
      .then((data) => {
        if (active) setPlans(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load pricing plans');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <SeoHead
        title="Pricing Plans"
        description="Live enterprise logistics SaaS pricing in USD for courier, broker, and freight forwarder organizations."
        canonicalPath="/pricing"
      />

      <section className="marketing-hero border-b border-white/10 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F25C19]">
            Configurable Plans
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
            Predictable Infrastructure Pricing in USD
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-300">
            Select a plan structure aligned with your shipment volume, hub count, and operational
            team size.
          </p>

          <div
            role="group"
            aria-label="Billing interval"
            className="mt-8 inline-flex rounded-xl border border-white/15 bg-[#1F1D1B] p-1"
          >
            <button
              type="button"
              onClick={() => setInterval('monthly')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                interval === 'monthly'
                  ? 'bg-[#F25C19] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setInterval('annual')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                interval === 'annual'
                  ? 'bg-[#F25C19] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Annual Billing
            </button>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex items-start gap-3 rounded-xl border border-orange-200 bg-[#FFF6F0] p-4 text-xs text-[#141312]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
            <p>
              <strong>Live Plan Catalog:</strong> Plans and USD rates below are synchronized
              directly with the platform administration catalog. Existing tenants can subscribe or
              upgrade anytime from <strong>Billing &amp; Finance → Subscription Plan</strong>.
            </p>
          </div>

          {loading ? (
            <div className="grid gap-6 lg:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white/70 p-7"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
              {error}
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              No active subscription plans are currently published.
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              {plans.map((plan, idx) => {
                const rawPrice =
                  interval === 'monthly'
                    ? Number(plan.monthlyPriceUsd)
                    : Number(plan.annualPriceUsd);
                const isCustom = !Number.isFinite(rawPrice) || rawPrice <= 0;
                const highlighted = plans.length >= 3 ? idx === 1 : idx === 0;

                return (
                  <article
                    key={plan.id}
                    className={`liquid-card flex flex-col justify-between p-7 ${
                      highlighted ? 'liquid-card-dark text-white' : 'text-slate-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xl font-bold">{plan.name}</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                            highlighted
                              ? 'bg-[#F25C19]/20 text-orange-200'
                              : 'bg-[#FAF7F4] text-slate-600'
                          }`}
                        >
                          {plan.code}
                        </span>
                      </div>

                      <p
                        className={`mt-2 text-sm ${
                          highlighted ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {plan.trialDays > 0
                          ? `Includes ${plan.trialDays}-day trial period.`
                          : 'Immediate workspace provisioning.'}
                      </p>

                      <div className="mt-6">
                        <span className="text-4xl font-bold">
                          {isCustom ? 'Custom' : `$${rawPrice.toLocaleString('en-US')}`}
                        </span>
                        {!isCustom && (
                          <span className="text-sm opacity-75">
                            {' '}
                            / {interval === 'annual' ? 'year' : 'month'}
                          </span>
                        )}
                      </div>

                      <div
                        className={`mt-6 border-t pt-5 ${
                          highlighted ? 'border-white/10' : 'border-slate-100'
                        }`}
                      >
                        <p className="text-xs font-semibold uppercase tracking-wider opacity-75">
                          Usage Limits
                        </p>
                        <ul className="mt-3 space-y-2 text-sm">
                          <li className="flex items-start gap-2">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                            <span>
                              Up to {plan.monthlyShipmentLimit.toLocaleString('en-US')} shipments /
                              month
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                            <span>Up to {plan.maxBranches.toLocaleString('en-US')} branches</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                            <span>Up to {plan.maxUsers.toLocaleString('en-US')} users</span>
                          </li>
                        </ul>
                      </div>

                      {plan.features.length > 0 && (
                        <div
                          className={`mt-6 border-t pt-5 ${
                            highlighted ? 'border-white/10' : 'border-slate-100'
                          }`}
                        >
                          <p className="text-xs font-semibold uppercase tracking-wider opacity-75">
                            Included Capabilities
                          </p>
                          <ul className="mt-3 space-y-2 text-sm">
                            {plan.features.map((feat) => (
                              <li key={feat} className="flex items-start gap-2">
                                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <Link
                      to={`/contact?intent=demo&plan=${encodeURIComponent(plan.name)}`}
                      className={`mt-8 block rounded-lg px-4 py-3 text-center text-sm font-semibold transition-colors ${
                        highlighted
                          ? 'bg-[#F25C19] text-white hover:bg-[#E04E0E]'
                          : 'bg-[#141312] text-white hover:bg-[#2A2826]'
                      }`}
                    >
                      {isCustom ? 'Contact Enterprise Sales' : `Request ${plan.name}`}
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
