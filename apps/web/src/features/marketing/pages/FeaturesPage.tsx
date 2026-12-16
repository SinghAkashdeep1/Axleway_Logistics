import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';
import { PRODUCT_MODULES } from '@/features/marketing/data/marketingData';

const CATEGORIES = [
  'All',
  'Core Operations',
  'Visibility',
  'Last Mile',
  'Network',
  'Commercial',
  'Intelligence',
  'Governance',
];

export function FeaturesPage() {
  const [selectedCategory, setSelectedCategory] = useState('All');

  const filteredModules =
    selectedCategory === 'All'
      ? PRODUCT_MODULES
      : PRODUCT_MODULES.filter((mod) => mod.category === selectedCategory);

  return (
    <>
      <SeoHead
        title="Platform Features"
        description="Explore all 10 Axleway enterprise logistics modules: shipment management, booking, tracking, hub operations, fleet, billing, analytics, and RBAC."
        canonicalPath="/features"
      />

      <section className="marketing-hero border-b border-white/10 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F25C19]">
            Modular Platform
          </p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
            Every Operational Module Built on One Unified Core
          </h1>
          <p className="mt-4 max-w-2xl text-base text-slate-300">
            From merchant booking and hub sortation to USD COD remittance and audit-grade RBAC,
            every module shares a single tenant-isolated PostgreSQL foundation.
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filter modules by category"
          >
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selectedCategory === category
                    ? 'bg-[#141312] text-white'
                    : 'border border-[#EAE6E1] bg-white text-slate-700 hover:bg-[#FAF7F4]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {filteredModules.map((mod, idx) => (
              <article
                key={mod.id}
                id={mod.id}
                className="liquid-card flex flex-col justify-between p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#FFF2EB] px-2.5 py-1 text-xs font-semibold text-[#F25C19]">
                      {mod.category}
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <h2 className="mt-4 text-xl font-bold text-[#141312]">{mod.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{mod.summary}</p>

                  <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                    {mod.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>

          <div className="liquid-card mt-14 flex flex-wrap items-center justify-between gap-6 p-8">
            <div>
              <h2 className="text-xl font-bold text-[#141312]">
                Want to see these modules configured for your workflow?
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Book a live technical walkthrough with our solution architects.
              </p>
            </div>
            <Link
              to="/contact?intent=demo"
              className="inline-flex items-center gap-2 rounded-xl bg-[#F25C19] px-5 py-3 text-sm font-semibold text-white hover:bg-[#E04E0E]"
            >
              Request a Demo
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
