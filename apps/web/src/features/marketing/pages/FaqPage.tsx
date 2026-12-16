import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, HelpCircle } from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';
import { FAQ_ITEMS } from '../data/marketingData';

const EXTENDED_FAQS = [
  ...FAQ_ITEMS,
  {
    question: 'How does Cash-on-Delivery (COD) tracking and settlement work?',
    answer:
      'Shipments marked as COD automatically track expected collection amounts. Delivery agents record collections on delivery, and finance teams reconcile and settle batches in the Billing & COD Ledger.',
  },
  {
    question: 'Can we import shipments in bulk from spreadsheets?',
    answer:
      'Yes. You can upload CSV or Excel (.xlsx / .xls) files, preview and map columns, and process bulk imports asynchronously with row-level error reporting.',
  },
  {
    question: 'How do role-based and location-based permissions work?',
    answer:
      'Administrators can create custom roles with granular module permissions and restrict users to specific branches, hubs, warehouses, or delivery zones.',
  },
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="bg-white">
      <SeoHead
        title="Frequently Asked Questions"
        description="Answers to common questions about Axleway's multi-tenant logistics platform, shipment tracking, COD billing, and security."
        canonicalPath="/faq"
      />

      <section className="border-b border-[#EFECE8] bg-[#FAF7F4] py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#EAE6E1] bg-white px-3.5 py-1 text-xs font-semibold text-[#F25C19]">
            <HelpCircle className="h-3.5 w-3.5" />
            Help & FAQ
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#141312] sm:text-4xl">
            Frequently Asked Questions
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Everything you need to know about onboarding, multi-tenant isolation, shipment
            operations, and billing.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-4xl space-y-3 px-4 sm:px-6 lg:px-8">
          {EXTENDED_FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.question}
                className="rounded-2xl border border-[#EFECE8] bg-white transition-shadow hover:shadow-sm"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
                >
                  <span className="text-base font-semibold text-[#141312]">{item.question}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${
                      isOpen ? 'rotate-180 text-[#F25C19]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#EFECE8] px-6 py-4 text-sm leading-relaxed text-slate-600">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}

          <div className="mt-10 rounded-2xl border border-[#EFECE8] bg-[#FAF7F4] p-6 sm:flex sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#141312]">Still have questions?</h2>
              <p className="mt-1 text-sm text-slate-600">
                Reach out to our team for technical architecture or commercial inquiries.
              </p>
            </div>
            <Link
              to="/contact"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#F25C19] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E04E0E] sm:mt-0"
            >
              Contact Us
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
