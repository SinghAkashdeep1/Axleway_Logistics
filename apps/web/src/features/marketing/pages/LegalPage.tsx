import { Link } from 'react-router-dom';
import { FileText, ShieldCheck } from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';

export function PrivacyPolicyPage() {
  return (
    <div className="bg-white py-16">
      <SeoHead
        title="Privacy Policy"
        description="Privacy Policy detailing how Axleway Logistics Technologies collects, isolates, and protects operational and account data."
        canonicalPath="/privacy"
      />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#EAE6E1] bg-[#FAF7F4] px-3.5 py-1 text-xs font-semibold text-[#F25C19]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Legal
        </div>
        <h1 className="mt-4 text-3xl font-extrabold text-[#141312]">Privacy Policy</h1>
        <p className="mt-2 text-xs text-slate-500">Last updated: December 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-600">
          <section>
            <h2 className="text-base font-semibold text-[#141312]">1. Information We Collect</h2>
            <p className="mt-2">
              We collect account information (name, email, role, and company affiliation), operational
              shipment records entered by authorized tenant users, and security logs (IP address,
              session metadata, and login activity) necessary to operate the platform securely.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#141312]">
              2. Multi-Tenant Data Isolation
            </h2>
            <p className="mt-2">
              Each logistics company&apos;s operational records—including customers, shipments,
              invoices, and staff—are strictly scoped by tenant identifier. One tenant cannot access
              another tenant&apos;s records. Public shipment tracking exposes only non-PII status
              and timeline events.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#141312]">
              3. Security &amp; Retention
            </h2>
            <p className="mt-2">
              Authentication relies on HTTP-only cookies, CSRF protection, and role-based access
              controls. Audit logs and shipment histories are retained to support operational
              compliance and dispute resolution.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#141312]">4. Contact</h2>
            <p className="mt-2">
              For privacy inquiries, please reach out via our{' '}
              <Link to="/contact" className="font-medium text-[#F25C19] underline">
                Contact page
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

export function TermsOfServicePage() {
  return (
    <div className="bg-white py-16">
      <SeoHead
        title="Terms of Service"
        description="Terms of Service governing access to and use of the Axleway Logistics SaaS platform."
        canonicalPath="/terms"
      />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#EAE6E1] bg-[#FAF7F4] px-3.5 py-1 text-xs font-semibold text-[#F25C19]">
          <FileText className="h-3.5 w-3.5" />
          Legal
        </div>
        <h1 className="mt-4 text-3xl font-extrabold text-[#141312]">Terms of Service</h1>
        <p className="mt-2 text-xs text-slate-500">Last updated: December 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-600">
          <section>
            <h2 className="text-base font-semibold text-[#141312]">1. Platform Access</h2>
            <p className="mt-2">
              Access to the Axleway Logistics SaaS platform is granted to authorized companies
              (tenants) and their designated users in accordance with their active subscription
              plan and operational limits.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#141312]">
              2. Tenant Responsibilities
            </h2>
            <p className="mt-2">
              Tenants are responsible for managing user roles, maintaining accurate shipment and
              customer records, and safeguarding account credentials. Platform administrators reserve
              the right to suspend accounts in cases of abuse or non-payment.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#141312]">
              3. Subscriptions &amp; Billing
            </h2>
            <p className="mt-2">
              Subscription plans, usage quotas, and billing intervals are governed by the
              organization&apos;s assigned plan. Public pricing displays demonstration figures in
              USD unless otherwise agreed in a commercial order.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#141312]">4. Support &amp; Inquiries</h2>
            <p className="mt-2">
              Questions regarding these terms may be submitted through our{' '}
              <Link to="/contact" className="font-medium text-[#F25C19] underline">
                Contact page
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
