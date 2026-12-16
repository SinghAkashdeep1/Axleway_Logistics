import { Link } from 'react-router-dom';
import { ArrowRight, Check, Layers, PackageCheck, Truck } from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';
import { BUSINESS_MODELS } from '@/features/marketing/data/marketingData';

const MODEL_ICONS = {
  COURIER: Truck,
  BROKER: Layers,
  FORWARDER: PackageCheck,
};

export function SolutionsPage() {
  return (
    <>
      <SeoHead
        title="Solutions for Couriers, Brokers & Forwarders"
        description="Dedicated logistics workflows for courier companies, customs brokers, and freight forwarders operating across the United States."
        canonicalPath="/solutions"
      />

      <section className="marketing-hero border-b border-white/10 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F25C19]">
            Industry Solutions
          </p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
            Conditional Workflows for Every Logistics Business Model
          </h1>
          <p className="mt-4 max-w-2xl text-base text-slate-300">
            Courier operations serve as our primary workflow, with native conditional booking,
            rating, and execution paths for logistics brokers and freight forwarders.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
          {BUSINESS_MODELS.map((model) => {
            const Icon = MODEL_ICONS[model.id];
            const anchorId = model.id.toLowerCase();
            return (
              <article
                key={model.id}
                id={anchorId}
                className="liquid-card scroll-mt-24 p-6 lg:p-10"
              >
                <div className="grid gap-8 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <div className="inline-flex items-center gap-2 rounded-lg bg-[#FFF2EB] px-3 py-1.5 text-xs font-semibold text-[#F25C19]">
                      <Icon className="h-4 w-4" />
                      <span>{model.label}</span>
                    </div>
                    <h2 className="mt-4 text-2xl font-bold text-[#141312]">{model.tagline}</h2>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{model.summary}</p>

                    <div className="mt-6 grid gap-3 sm:grid-cols-3">
                      {model.keyMetrics.map((metric) => (
                        <div
                          key={metric.label}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                        >
                          <p className="text-[11px] font-medium uppercase text-slate-500">
                            {metric.label}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#141312]">{metric.value}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6">
                      <Link
                        to={`/contact?intent=demo&businessType=${model.id}`}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#F25C19] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E04E0E]"
                      >
                        Request {model.label} Demo
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#F0E3DA] bg-[#FFF8F4] p-6 lg:col-span-5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      End-to-End Workflow Stages
                    </h3>
                    <ul className="mt-4 space-y-3">
                      {model.workflowSteps.map((step) => (
                        <li key={step} className="flex items-start gap-2.5 text-sm text-slate-700">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
