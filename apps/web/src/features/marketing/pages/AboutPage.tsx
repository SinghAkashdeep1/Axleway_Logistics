import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Globe2, Layers, ShieldCheck, Truck, Users } from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';

const PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Strict Tenant Isolation',
    description:
      'Every company operates in a logically isolated workspace with tenant-scoped PostgreSQL queries, RBAC permissions, and location-level access controls.',
  },
  {
    icon: Truck,
    title: 'End-to-End Logistics',
    description:
      'From booking, pickup scheduling, and hub sorting to last-mile proof of delivery, COD settlement, and return-to-origin workflows.',
  },
  {
    icon: Layers,
    title: 'Unified Multi-Workflow OS',
    description:
      'Built for courier networks, customs brokers, and freight forwarders without forcing teams into disconnected spreadsheets or legacy tools.',
  },
  {
    icon: Globe2,
    title: 'Real-Time Visibility',
    description:
      'Chronological scan timelines, WebSocket status updates, and PII-free public tracking keep senders, recipients, and dispatchers aligned.',
  },
];

export function AboutPage() {
  return (
    <div className="bg-white">
      <SeoHead
        title="About Axleway"
        description="Learn about Axleway Logistics Technologies—our mission, architecture, and commitment to powering courier networks, brokers, and freight forwarders."
        canonicalPath="/about"
      />

      <section className="border-b border-[#EFECE8] bg-[#FAF7F4] py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#EAE6E1] bg-white px-3.5 py-1 text-xs font-semibold text-[#F25C19]">
            <Building2 className="h-3.5 w-3.5" />
            About Axleway
          </div>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-[#141312] sm:text-5xl">
            Built to modernize logistics operations from first mile to settlement.
          </h1>
          <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-600">
            Axleway Logistics Technologies provides a centralized, multi-tenant operating system
            for delivery businesses, courier networks, logistics brokers, and freight forwarders.
            Each company gets its own branded operational workspace while benefiting from enterprise
            reliability, auditability, and security.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/contact?intent=demo"
              className="inline-flex items-center gap-2 rounded-xl bg-[#F25C19] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#E04E0E]"
            >
              Request a Demo
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/features"
              className="inline-flex items-center gap-2 rounded-xl border border-[#EAE6E1] bg-white px-5 py-3 text-sm font-semibold text-[#141312] hover:bg-slate-50"
            >
              Explore Capabilities
            </Link>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-[#141312]">Why Logistics Teams Choose Axleway</h2>
          <p className="mt-2 text-sm text-slate-600">
            Designed around real operational constraints—hub transfers, COD reconciliation, exception
            handling, and multi-branch accountability.
          </p>

          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-[#EFECE8] bg-white p-6 shadow-sm"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF2EB] text-[#F25C19]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#141312]">{pillar.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-t border-[#EFECE8] bg-[#FAF7F4] py-16">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F25C19]">
              <Users className="h-4 w-4" />
              Partner With Us
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#141312]">
              Ready to unify your dispatch, hubs, and billing?
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Talk to our team for a guided walkthrough tailored to your network size.
            </p>
          </div>
          <Link
            to="/contact"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#141312] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Contact Sales
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
