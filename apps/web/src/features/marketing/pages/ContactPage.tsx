import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { BusinessType, InquiryType } from '@logistics/shared-types';
import { createInquirySchema } from '@logistics/validation';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  Search,
  Send,
} from 'lucide-react';
import { SeoHead } from '@/components/seo/SeoHead';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { ApiClientError } from '@/lib/apiClient';
import {
  requestPublicInquiryOtp,
  submitPublicInquiry,
  verifyPublicInquiryOtp,
  type PublicInquiryStatusResult,
} from '@/services/publicApiService';

export function ContactPage() {
  const [searchParams] = useSearchParams();
  const initialIntent: InquiryType =
    searchParams.get('intent') === 'demo' ? 'DEMO_REQUEST' : 'GENERAL_CONTACT';
  const initialPlan = searchParams.get('plan') ?? '';
  const initialBusinessType =
    (searchParams.get('businessType') as BusinessType | null) ?? 'COURIER';

  const [activeTab, setActiveTab] = useState<'DEMO_REQUEST' | 'GENERAL_CONTACT' | 'STATUS'>(
    initialIntent,
  );
  const [inquiryType, setInquiryType] = useState<InquiryType>(initialIntent);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>(initialBusinessType);
  const [monthlyVolume, setMonthlyVolume] = useState('10,000 - 50,000 shipments / month');
  const [interestedPlan, setInterestedPlan] = useState(initialPlan);
  const [message, setMessage] = useState('');
  // Honeypot anti-spam field (hidden from real users)
  const [website, setWebsite] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const [lookupId, setLookupId] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupOtp, setLookupOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<PublicInquiryStatusResult | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const parsed = createInquirySchema.safeParse({
      inquiryType,
      fullName,
      email,
      companyName,
      phone,
      businessType: inquiryType === 'DEMO_REQUEST' ? businessType : undefined,
      monthlyVolume: inquiryType === 'DEMO_REQUEST' ? monthlyVolume : undefined,
      interestedPlan: interestedPlan || undefined,
      message,
      website,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitPublicInquiry(parsed.data);
      const refCode = result.referenceId ?? result.id;
      setSubmittedId(refCode);
      setLookupId(refCode);
      setLookupEmail(parsed.data.email);
      setFullName('');
      setEmail('');
      setCompanyName('');
      setPhone('');
      setMessage('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Unable to submit inquiry right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (event: FormEvent) => {
    event.preventDefault();
    setLookupError(null);
    setLookupResult(null);

    const trimmedId = lookupId.trim();
    const trimmedEmail = lookupEmail.trim();
    if (!trimmedId || !trimmedEmail) {
      setLookupError('Please enter both your Reference ID and submission email.');
      return;
    }

    setLookupLoading(true);
    try {
      const res = await requestPublicInquiryOtp(trimmedId, trimmedEmail);
      setOtpSent(true);
      setLookupOtp('');
      if (res.emailSent && res.devHint) {
        setOtpHint('A 4-digit OTP was sent to your email (dev static fallback: 1234).');
      } else if (res.emailSent) {
        setOtpHint('A 4-digit OTP was sent to your email. Please enter it below.');
      } else if (res.devHint) {
        setOtpHint('SMTP is not configured locally. Enter dev static OTP 1234 to continue.');
      } else {
        setOtpHint('Enter the 4-digit OTP sent to your email.');
      }
    } catch (err) {
      setLookupError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to send verification OTP right now. Please try again.',
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleVerifyOtp = async (event: FormEvent) => {
    event.preventDefault();
    setLookupError(null);
    setLookupResult(null);

    const trimmedId = lookupId.trim();
    const trimmedEmail = lookupEmail.trim();
    const trimmedOtp = lookupOtp.trim();
    if (!trimmedId || !trimmedEmail || !trimmedOtp) {
      setLookupError('Please enter your Reference ID, submission email, and 4-digit OTP.');
      return;
    }

    setLookupLoading(true);
    try {
      const result = await verifyPublicInquiryOtp(trimmedId, trimmedEmail, trimmedOtp);
      setLookupResult(result);
    } catch (err) {
      setLookupError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to verify OTP right now. Please try again.',
      );
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Contact & Request a Demo"
        description="Schedule an Axleway enterprise logistics platform demo or contact our New York-based engineering and sales team."
        canonicalPath="/contact"
      />

      <section className="marketing-hero border-b border-white/10 py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F25C19]">
            Get in Touch
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Request a Platform Demo or Contact Sales
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-slate-300 sm:text-base">
            Tell us about your shipment volume, hub footprint, and business model. Inquiries are
            persisted directly to our backend for solution engineering follow-up.
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <div className="liquid-card p-6 sm:p-8">
              <h2 className="text-lg font-bold text-[#141312]">US Headquarters</h2>
              <p className="mt-2 text-sm text-slate-600">
                Our architecture and onboarding specialists support courier, broker, and freight
                forwarder rollouts across the Northeast, Midwest, South, and West Coast.
              </p>

              <dl className="mt-6 space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                  <div>
                    <dt className="font-semibold text-[#141312]">
                      Axleway Logistics Technologies
                    </dt>
                    <dd className="text-slate-600">Enterprise SaaS Division</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                  <div>
                    <dt className="font-semibold text-[#141312]">Office Address</dt>
                    <dd className="text-slate-600">
                      450 West 33rd Street, Suite 400, New York, NY 10001, USA
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                  <div>
                    <dt className="font-semibold text-[#141312]">Sales & Onboarding</dt>
                    <dd className="text-slate-600">+1 (212) 555-0140</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                  <div>
                    <dt className="font-semibold text-[#141312]">Email</dt>
                    <dd className="text-slate-600">enterprise@lakasflow.ph</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#F25C19]" />
                  <div>
                    <dt className="font-semibold text-[#141312]">Operating Hours</dt>
                    <dd className="text-slate-600">Monday – Friday, 8:00 AM – 6:00 PM EST</dd>
                  </div>
                </div>
              </dl>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="liquid-card p-6 sm:p-8">
              <div
                role="tablist"
                aria-label="Inquiry type"
                className="mb-6 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'DEMO_REQUEST'}
                  onClick={() => {
                    setActiveTab('DEMO_REQUEST');
                    setInquiryType('DEMO_REQUEST');
                  }}
                  className={`rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                    activeTab === 'DEMO_REQUEST'
                      ? 'bg-[#141312] text-white shadow-xs'
                      : 'text-slate-700 hover:text-[#141312]'
                  }`}
                >
                  Request a Demo
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'GENERAL_CONTACT'}
                  onClick={() => {
                    setActiveTab('GENERAL_CONTACT');
                    setInquiryType('GENERAL_CONTACT');
                  }}
                  className={`rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                    activeTab === 'GENERAL_CONTACT'
                      ? 'bg-[#141312] text-white shadow-xs'
                      : 'text-slate-700 hover:text-[#141312]'
                  }`}
                >
                  General Contact
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'STATUS'}
                  onClick={() => setActiveTab('STATUS')}
                  className={`rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                    activeTab === 'STATUS'
                      ? 'bg-[#141312] text-white shadow-xs'
                      : 'text-slate-700 hover:text-[#141312]'
                  }`}
                >
                  Check Status
                </button>
              </div>

              {activeTab === 'STATUS' ? (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600">
                    Enter your Reference ID and submission email. We will send a 4-digit OTP to
                    verify your email before showing your inquiry status.
                  </p>
                  {!otpSent ? (
                    <form onSubmit={handleRequestOtp} noValidate className="space-y-4">
                      <div>
                        <label
                          htmlFor="lookupId"
                          className="block text-xs font-semibold text-navy-950"
                        >
                          Reference ID *
                        </label>
                        <input
                          id="lookupId"
                          type="text"
                          required
                          value={lookupId}
                          onChange={(e) => setLookupId(e.target.value)}
                          placeholder="INQ-2026-482913"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-navy-950 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="lookupEmail"
                          className="block text-xs font-semibold text-navy-950"
                        >
                          Submission Email *
                        </label>
                        <input
                          id="lookupEmail"
                          type="email"
                          required
                          value={lookupEmail}
                          onChange={(e) => setLookupEmail(e.target.value)}
                          placeholder="you@company.com"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-navy-950 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={lookupLoading}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-800 disabled:opacity-60"
                      >
                        <Mail className="h-4 w-4" />
                        {lookupLoading ? 'Sending OTP...' : 'Send Verification OTP'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
                      {otpHint && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                          {otpHint}
                        </div>
                      )}
                      <div>
                        <label
                          htmlFor="lookupOtp"
                          className="block text-xs font-semibold text-navy-950"
                        >
                          4-Digit Verification OTP *
                        </label>
                        <input
                          id="lookupOtp"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={lookupOtp}
                          onChange={(e) => setLookupOtp(e.target.value)}
                          placeholder="Enter 4-digit OTP"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm tracking-widest text-navy-950 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setLookupOtp('');
                            setLookupError(null);
                            setLookupResult(null);
                          }}
                          className="rounded-lg border border-slate-300 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Change Details
                        </button>
                        <button
                          type="submit"
                          disabled={lookupLoading}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-navy-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-800 disabled:opacity-60"
                        >
                          <Search className="h-4 w-4" />
                          {lookupLoading ? 'Verifying OTP...' : 'Verify OTP & View Status'}
                        </button>
                      </div>
                    </form>
                  )}

                  {lookupError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>{lookupError}</span>
                    </div>
                  )}

                  {lookupResult && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-navy-950">
                          {lookupResult.fullName} · {lookupResult.companyName}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            lookupResult.status === 'QUALIFIED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : lookupResult.status === 'CONTACTED'
                                ? 'bg-amber-100 text-amber-800'
                                : lookupResult.status === 'CLOSED'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {lookupResult.status}
                        </span>
                      </div>
                      <p className="mt-2 text-slate-600">
                        Type: <span className="font-mono">{lookupResult.inquiryType}</span> ·
                        Submitted: {new Date(lookupResult.createdAt).toLocaleString()}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        Ref ID: {lookupResult.referenceId ?? lookupResult.id}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {submittedId && (
                    <div
                      role="status"
                      className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
                    >
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      <div>
                        <p className="font-semibold">Inquiry received successfully</p>
                        <p className="mt-0.5 text-xs text-emerald-800">
                          Reference ID: <span className="font-mono">{submittedId}</span>. Our team
                          will respond within one business day.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('STATUS')}
                          className="mt-2 text-xs font-semibold text-emerald-900 underline hover:text-emerald-700"
                        >
                          Check Inquiry Status →
                        </button>
                      </div>
                    </div>
                  )}

                  {submitError && (
                    <div
                      role="alert"
                      className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
                    >
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                      <div>
                        <p className="font-semibold">Submission failed</p>
                        <p className="mt-0.5 text-xs text-rose-800">{submitError}</p>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    {/* Honeypot field for automated spam bots */}
                    <div className="hidden" aria-hidden="true">
                      <label htmlFor="website">Website</label>
                      <input
                        id="website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="fullName"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Full Name *
                        </label>
                        <input
                          id="fullName"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Mateo Reyes"
                          aria-invalid={Boolean(fieldErrors.fullName)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                        />
                        {fieldErrors.fullName && (
                          <p className="mt-1 text-xs text-rose-600">{fieldErrors.fullName}</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="email"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Work Email *
                        </label>
                        <input
                          id="email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="john@metroexpress.us"
                          aria-invalid={Boolean(fieldErrors.email)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                        />
                        {fieldErrors.email && (
                          <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="companyName"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Company Name *
                        </label>
                        <input
                          id="companyName"
                          type="text"
                          required
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="MetroExpress Courier Inc."
                          aria-invalid={Boolean(fieldErrors.companyName)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                        />
                        {fieldErrors.companyName && (
                          <p className="mt-1 text-xs text-rose-600">{fieldErrors.companyName}</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="phone"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Phone Number
                        </label>
                        <PhoneInput
                          id="phone"
                          value={phone}
                          onChange={(val) => {
                            setPhone(val);
                            if (fieldErrors.phone) {
                              setFieldErrors((p) => {
                                const next = { ...p };
                                delete next.phone;
                                return next;
                              });
                            }
                          }}
                          hasError={Boolean(fieldErrors.phone)}
                          className="mt-1 border-slate-300"
                        />
                        {fieldErrors.phone && (
                          <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p>
                        )}
                      </div>
                    </div>

                    {inquiryType === 'DEMO_REQUEST' && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="businessType"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Primary Business Model
                          </label>
                          <select
                            id="businessType"
                            value={businessType}
                            onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                          >
                            <option value="COURIER">Courier Company</option>
                            <option value="BROKER">Logistics Broker</option>
                            <option value="FORWARDER">Freight Forwarder</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="monthlyVolume"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Estimated Monthly Volume
                          </label>
                          <select
                            id="monthlyVolume"
                            value={monthlyVolume}
                            onChange={(e) => setMonthlyVolume(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                          >
                            <option value="Under 10,000 shipments / month">
                              Under 10,000 / month
                            </option>
                            <option value="10,000 - 50,000 shipments / month">
                              10,000 – 50,000 / month
                            </option>
                            <option value="50,000 - 250,000 shipments / month">
                              50,000 – 250,000 / month
                            </option>
                            <option value="250,000+ shipments / month">250,000+ / month</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {interestedPlan && (
                      <div>
                        <label
                          htmlFor="interestedPlan"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Selected Plan
                        </label>
                        <input
                          id="interestedPlan"
                          type="text"
                          value={interestedPlan}
                          onChange={(e) => setInterestedPlan(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="message"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Operational Requirements / Message *
                      </label>
                      <textarea
                        id="message"
                        rows={4}
                        required
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Share your hub locations, current dispatch workflow, and target launch timeline..."
                        aria-invalid={Boolean(fieldErrors.message)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
                      />
                      {fieldErrors.message && (
                        <p className="mt-1 text-xs text-rose-600">{fieldErrors.message}</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Send className="h-4 w-4" />
                      {submitting
                        ? 'Submitting...'
                        : inquiryType === 'DEMO_REQUEST'
                          ? 'Request Platform Demo'
                          : 'Send Message'}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
