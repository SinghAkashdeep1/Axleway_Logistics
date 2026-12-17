import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { BusinessType } from '@logistics/shared-types';
import { isValidInternationalPhone } from '@logistics/validation';
import { PasswordInput } from '@/components/ui/PasswordInput';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  Container,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { DEFAULT_BRAND_ACCENT, DEFAULT_BRAND_PRIMARY } from '@/lib/brandingTheme';
import {
  BRANDING_DISPLAY_NAME_MAX_LENGTH,
  validateBrandingDisplayName,
} from '@/lib/brandingValidation';

const ONBOARDING_STEPS = [
  { label: 'Company Info', code: 'BAY-01', hint: 'Legal identity & tenant slug' },
  { label: 'Business Model', code: 'BAY-02', hint: 'Courier, broker, or forwarder' },
  { label: 'Primary Contact', code: 'BAY-03', hint: 'Operations contact channel' },
  { label: 'Address', code: 'BAY-04', hint: 'Headquarters dispatch location' },
  { label: 'Branch Config', code: 'BAY-05', hint: 'Origin hub / head office' },
  { label: 'Initial Admin', code: 'BAY-06', hint: 'Root tenant administrator' },
  { label: 'Branding', code: 'BAY-07', hint: 'Portal display & theme colors' },
  { label: 'Operational Config', code: 'BAY-08', hint: 'Waybill prefix, COD & SLA' },
  { label: 'Subscription', code: 'BAY-09', hint: 'Plan & capacity quotas' },
  { label: 'Review & Dispatch', code: 'BAY-10', hint: 'Verify manifest & provision' },
] as const;

type OnboardingForm = {
  companyName: string;
  legalName: string;
  taxId: string;
  slug: string;
  businessType: BusinessType;
  contactEmail: string;
  contactPhone: string;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  branchCode: string;
  branchName: string;
  adminEmail: string;
  adminFirstName: string;
  adminLastName: string;
  adminPassword: string;
  brandingDisplayName: string;
  primaryColor: string;
  accentColor: string;
  waybillPrefix: string;
  enableCod: boolean;
  slaTargetHours: number;
  planName: string;
  subscriptionStatus: 'TRIAL' | 'ACTIVE';
  monthlyShipmentLimit: number;
  maxBranches: number;
  maxUsers: number;
  activateImmediately: boolean;
};

type FieldErrors = Partial<Record<keyof OnboardingForm, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

function validateStep(stepIdx: number, form: OnboardingForm): FieldErrors {
  const errors: FieldErrors = {};

  switch (stepIdx) {
    case 0: {
      if (form.companyName.trim().length < 2) {
        errors.companyName = 'Company name must be at least 2 characters.';
      }
      if (form.legalName.trim().length < 2) {
        errors.legalName = 'Legal name must be at least 2 characters.';
      }
      const slug = form.slug.trim();
      if (slug.length < 2) {
        errors.slug = 'Tenant slug must be at least 2 characters.';
      } else if (!SLUG_RE.test(slug)) {
        errors.slug = 'Use lowercase letters, numbers, and hyphens only (e.g. heartland-express).';
      }
      break;
    }
    case 1: {
      if (!['COURIER', 'BROKER', 'FORWARDER'].includes(form.businessType)) {
        errors.businessType = 'Select a valid business model.';
      }
      break;
    }
    case 2: {
      if (!EMAIL_RE.test(form.contactEmail.trim())) {
        errors.contactEmail = 'Enter a valid primary contact email.';
      }
      if (!isValidInternationalPhone(form.contactPhone)) {
        errors.contactPhone = 'Enter a valid contact phone number with country code.';
      }
      break;
    }
    case 3: {
      if (form.addressLine1.trim().length < 4) {
        errors.addressLine1 = 'Street address must be at least 4 characters.';
      }
      if (form.city.trim().length < 2) {
        errors.city = 'City must be at least 2 characters.';
      }
      if (form.state.trim().length < 2) {
        errors.state = 'State must be at least 2 characters.';
      }
      if (form.postalCode.trim().length < 4 || form.postalCode.trim().length > 10) {
        errors.postalCode = 'Postal code must be between 4 and 10 characters.';
      }
      break;
    }
    case 4: {
      if (form.branchCode.trim().length < 2) {
        errors.branchCode = 'Branch code must be at least 2 characters.';
      }
      if (form.branchName.trim().length < 2) {
        errors.branchName = 'Branch name must be at least 2 characters.';
      }
      break;
    }
    case 5: {
      if (form.adminFirstName.trim().length < 1) {
        errors.adminFirstName = 'Admin first name is required.';
      }
      if (form.adminLastName.trim().length > 80) {
        errors.adminLastName = 'Admin last name must be at most 80 characters.';
      }
      if (!EMAIL_RE.test(form.adminEmail.trim())) {
        errors.adminEmail = 'Enter a valid administrator email.';
      }
      if (form.adminPassword.length < 8) {
        errors.adminPassword = 'Initial password must be at least 8 characters.';
      }
      break;
    }
    case 6: {
      const display = (form.brandingDisplayName || form.companyName).trim();
      const displayErr = validateBrandingDisplayName(display);
      if (displayErr) {
        errors.brandingDisplayName = displayErr;
      }
      break;
    }
    case 7: {
      if (form.waybillPrefix.trim().length < 2) {
        errors.waybillPrefix = 'Waybill prefix must be at least 2 characters.';
      }
      if (
        !Number.isInteger(form.slaTargetHours) ||
        form.slaTargetHours < 1 ||
        form.slaTargetHours > 720
      ) {
        errors.slaTargetHours = 'SLA target must be between 1 and 720 hours.';
      }
      break;
    }
    case 8: {
      if (form.planName.trim().length < 2) {
        errors.planName = 'Subscription plan name must be at least 2 characters.';
      }
      if (!Number.isInteger(form.monthlyShipmentLimit) || form.monthlyShipmentLimit < 100) {
        errors.monthlyShipmentLimit = 'Monthly shipment limit must be at least 100.';
      }
      if (!Number.isInteger(form.maxBranches) || form.maxBranches < 1) {
        errors.maxBranches = 'Max branches must be at least 1.';
      }
      if (!Number.isInteger(form.maxUsers) || form.maxUsers < 1) {
        errors.maxUsers = 'Max users must be at least 1.';
      }
      break;
    }
    default:
      break;
  }

  return errors;
}

export function CompanyOnboardingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefill = (location.state as { prefill?: Partial<OnboardingForm> } | null)?.prefill;
  const [step, setStep] = useState(0);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState(0);
  const [slugTouched, setSlugTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [availablePlans, setAvailablePlans] = useState<
    Array<{
      id: string;
      code: string;
      name: string;
      monthlyShipmentLimit: number;
      maxBranches: number;
      maxUsers: number;
      isActive?: boolean;
    }>
  >([]);

  const [form, setForm] = useState<OnboardingForm>({
    companyName: prefill?.companyName ?? '',
    legalName: prefill?.legalName ?? '',
    taxId: '',
    slug: prefill?.companyName ? toSlug(prefill.companyName) : '',
    businessType: prefill?.businessType ?? 'COURIER',
    contactEmail: prefill?.contactEmail ?? '',
    contactPhone: prefill?.contactPhone ?? '+1 (212) 555-0140',
    addressLine1: '',
    city: 'New York',
    state: 'New York',
    postalCode: '10001',
    branchCode: 'NYC-HQ-01',
    branchName: 'New York Head Office Branch',
    adminEmail: '',
    adminFirstName: '',
    adminLastName: '',
    adminPassword: '',
    brandingDisplayName: '',
    primaryColor: '#0a1628',
    accentColor: '#2563eb',
    waybillPrefix: 'AXL-US',
    enableCod: true,
    slaTargetHours: 48,
    planName: prefill?.planName ?? 'Growth Enterprise',
    subscriptionStatus: 'ACTIVE',
    monthlyShipmentLimit: 100000,
    maxBranches: 15,
    maxUsers: 150,
    activateImmediately: true,
  });

  const update = (patch: Partial<OnboardingForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as Array<keyof OnboardingForm>) {
        delete next[key];
      }
      return next;
    });
    if (error) setError(null);
  };

  useEffect(() => {
    let active = true;
    apiRequest<
      Array<{
        id: string;
        code: string;
        name: string;
        monthlyShipmentLimit: number;
        maxBranches: number;
        maxUsers: number;
        isActive?: boolean;
      }>
    >('/super-admin/plans')
      .then((res) => {
        if (!active) return;
        const plans = (res.data ?? []).filter((p) => p.isActive !== false);
        setAvailablePlans(plans);
        if (plans.length > 0) {
          setForm((prev) => {
            const matched = plans.find(
              (p) =>
                p.name.toLowerCase() === prev.planName.trim().toLowerCase() ||
                p.code.toLowerCase() === prev.planName.trim().toLowerCase(),
            );
            const target = matched ?? (!prefill?.planName ? plans[0] : undefined);
            if (!target) return prev;
            return {
              ...prev,
              planName: target.name,
              monthlyShipmentLimit: target.monthlyShipmentLimit,
              maxBranches: target.maxBranches,
              maxUsers: target.maxUsers,
            };
          });
        }
      })
      .catch(() => {
        // Keep default fallback if plans cannot be loaded
      });
    return () => {
      active = false;
    };
  }, [prefill?.planName]);

  const verifySlugAvailable = async (): Promise<boolean> => {
    const slug = form.slug.trim();
    setCheckingSlug(true);
    try {
      const res = await apiRequest<{ slug: string; available: boolean }>(
        `/super-admin/tenants/check-slug?slug=${encodeURIComponent(slug)}`,
      );
      if (!res.data.available) {
        setFieldErrors((prev) => ({
          ...prev,
          slug: 'This slug is already in use. Please use a different slug.',
        }));
        setError('Please use a different slug.');
        return false;
      }
      return true;
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to verify tenant slug availability.',
      );
      return false;
    } finally {
      setCheckingSlug(false);
    }
  };

  const handleStepSelect = async (targetIdx: number) => {
    if (targetIdx > maxUnlockedStep) {
      return;
    }
    if (targetIdx > step) {
      const errors = validateStep(step, form);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        setError('Complete all required fields in the current bay before advancing.');
        return;
      }
      if (step === 0 && !(await verifySlugAvailable())) {
        return;
      }
    }
    setFieldErrors({});
    setError(null);
    setStep(targetIdx);
  };

  const handleNext = async () => {
    const errors = validateStep(step, form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('Please fix the highlighted fields in this bay before proceeding.');
      return;
    }

    if (step === 0 && !(await verifySlugAvailable())) {
      return;
    }

    const nextStep = Math.min(ONBOARDING_STEPS.length - 1, step + 1);
    setFieldErrors({});
    setError(null);
    setStep(nextStep);
    setMaxUnlockedStep((prev) => Math.max(prev, nextStep));
  };

  const handleActivate = async () => {
    setError(null);

    for (let idx = 0; idx < ONBOARDING_STEPS.length - 1; idx++) {
      const errors = validateStep(idx, form);
      if (Object.keys(errors).length > 0) {
        setStep(idx);
        setFieldErrors(errors);
        setError(
          `Bay ${idx + 1} (${ONBOARDING_STEPS[idx].label}) has missing or invalid fields. Please complete it before dispatching.`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ tenant: { id: string } }>('/super-admin/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          brandingDisplayName: form.brandingDisplayName.trim() || form.companyName.trim(),
        }),
      });
      navigate(`/super-admin/tenants/${res.data.tenant.id}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Onboarding failed');
    } finally {
      setSubmitting(false);
    }
  };

  const progressPct = Math.round(((step + 1) / ONBOARDING_STEPS.length) * 100);
  const inputClass = (field: keyof OnboardingForm) =>
    `mt-1 w-full rounded-xl border px-3 py-2 text-sm transition-colors focus:outline-none ${fieldErrors[field]
      ? 'border-[#DC2626] bg-[#FEF2F2]/40 text-[#111827] focus:border-[#DC2626]'
      : 'border-[#EAE7E1] bg-[#FAF9F7] text-[#111827] focus:border-[#E8501C] focus:bg-white'
    }`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Onboarding Wizard"
        subtitle="10-bay structured tenant dispatch & atomic database provisioning."
        breadcrumbs={[
          { label: 'Super Admin', to: '/super-admin' },
          { label: 'Tenants', to: '/super-admin/tenants' },
          { label: 'Onboarding' },
        ]}
        backTo={{ label: 'Back to Tenants', to: '/super-admin/tenants' }}
      />

      {/* Dispatch Container Shell */}
      <div className="overflow-hidden rounded-[20px] border border-[#EAE7E1] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.03)]">
        {/* Warm Brand Accent Rail */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#F05A24] via-[#E8501C] to-[#BD370E]" />

        {/* Container Manifest Header */}
        <div className="border-b border-[#EAE7E1] bg-[#FAF9F7] px-6 py-5 text-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#FADAC6] bg-[#FEF3EB] text-[#E8501C]">
                <Container className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold tracking-wider text-[#D95B26]">
                    MANIFEST // {ONBOARDING_STEPS[step].code}
                  </span>
                  <span className="rounded-full border border-[#D1FAE5] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#15803D]">
                    {step === ONBOARDING_STEPS.length - 1 ? 'Ready for Dispatch' : 'Loading Bay'}
                  </span>
                </div>
                <p className="mt-0.5 text-sm font-semibold text-[#111827]">
                  {ONBOARDING_STEPS[step].label}
                  <span className="ml-2 font-normal text-[#8A8F98]">
                    — {ONBOARDING_STEPS[step].hint}
                  </span>
                </p>
              </div>
            </div>

            <div className="min-w-[180px] text-right">
              <div className="flex items-center justify-end gap-2 text-xs text-[#4B5563]">
                <Box className="h-3.5 w-3.5 text-[#E8501C]" />
                <span>
                  Bay <strong className="text-[#111827]">{step + 1}</strong> of{' '}
                  {ONBOARDING_STEPS.length}
                </span>
                <span className="font-mono text-[#D95B26]">({progressPct}%)</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EAE7E1]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Locked Sequential Bay Stepper */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {ONBOARDING_STEPS.map((item, idx) => {
              const isActive = step === idx;
              const isCompleted = idx < maxUnlockedStep && !isActive;
              const isLocked = idx > maxUnlockedStep;

              return (
                <button
                  key={item.code}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleStepSelect(idx)}
                  title={isLocked ? 'Complete previous bays first' : `Go to ${item.label}`}
                  className={`group relative flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-all ${isActive
                    ? 'border-[#E8501C] bg-gradient-to-r from-[#F05A24] to-[#E24B18] text-white shadow-[0_4px_12px_rgba(232,80,28,0.22)]'
                    : isCompleted
                      ? 'border-[#D1FAE5] bg-[#ECFDF5] text-[#15803D] hover:bg-[#D1FAE5]/60'
                      : isLocked
                        ? 'cursor-not-allowed border-[#EAE7E1] bg-white/70 text-[#9CA3AF] opacity-75'
                        : 'border-[#EAE7E1] bg-white text-[#374151] hover:border-[#D95B26]/50'
                    }`}
                >
                  <div className="min-w-0 pr-1">
                    <div className="font-mono text-[10px] opacity-75">{item.code}</div>
                    <div className="truncate font-semibold">
                      {idx + 1}. {item.label}
                    </div>
                  </div>
                  <span className="shrink-0">
                    {isCompleted ? (
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                    ) : isLocked ? (
                      <Lock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    ) : (
                      <span className={`inline-block h-2 w-2 rounded-full ${isActive ? 'bg-white' : 'bg-[#E8501C]'}`} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cargo Bay Form Content */}
        <div className="p-6">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Company Name *</label>
                <input
                  value={form.companyName}
                  onChange={(e) => {
                    const companyName = e.target.value;
                    update(
                      slugTouched ? { companyName } : { companyName, slug: toSlug(companyName) },
                    );
                  }}
                  placeholder="Heartland Express Logistics"
                  className={inputClass('companyName')}
                />
                {fieldErrors.companyName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.companyName}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Legal Name *</label>
                <input
                  value={form.legalName}
                  onChange={(e) => update({ legalName: e.target.value })}
                  placeholder="Heartland Express Logistics Inc."
                  className={inputClass('legalName')}
                />
                {fieldErrors.legalName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.legalName}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tenant Slug *</label>
                <input
                  value={form.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    update({ slug: toSlug(e.target.value) });
                  }}
                  placeholder="heartland-express"
                  className={inputClass('slug')}
                />
                {fieldErrors.slug && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.slug}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">TIN / Tax ID</label>
                <input
                  value={form.taxId}
                  onChange={(e) => update({ taxId: e.target.value })}
                  placeholder="000-123-456-000"
                  className={inputClass('taxId')}
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="max-w-md">
              <label className="block text-xs font-semibold text-slate-700">
                Primary Business Model *
              </label>
              <select
                value={form.businessType}
                onChange={(e) => update({ businessType: e.target.value as BusinessType })}
                className={inputClass('businessType')}
              >
                <option value="COURIER">Courier Company</option>
                <option value="BROKER">Logistics Broker</option>
                <option value="FORWARDER">Freight Forwarder</option>
              </select>
              {fieldErrors.businessType && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.businessType}</p>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Primary Contact Email *
                </label>
                <input
                  type="email"
                  value={form.contactEmail}
                  onChange={(e) => update({ contactEmail: e.target.value })}
                  placeholder="ops@heartlandexpress.us"
                  className={inputClass('contactEmail')}
                />
                {fieldErrors.contactEmail && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.contactEmail}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Primary Contact Phone *
                </label>
                <PhoneInput
                  ariaLabel="Primary Contact Phone"
                  value={form.contactPhone}
                  onChange={(val) => update({ contactPhone: val })}
                  hasError={Boolean(fieldErrors.contactPhone)}
                  className="mt-1"
                />
                {fieldErrors.contactPhone && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.contactPhone}</p>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Street Address *
                </label>
                <input
                  value={form.addressLine1}
                  onChange={(e) => update({ addressLine1: e.target.value })}
                  placeholder="123 Ayala Avenue, Brgy. Bel-Air"
                  className={inputClass('addressLine1')}
                />
                {fieldErrors.addressLine1 && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.addressLine1}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">City *</label>
                <input
                  value={form.city}
                  onChange={(e) => update({ city: e.target.value })}
                  className={inputClass('city')}
                />
                {fieldErrors.city && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.city}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">State *</label>
                <input
                  value={form.state}
                  onChange={(e) => update({ state: e.target.value })}
                  className={inputClass('state')}
                />
                {fieldErrors.state && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.state}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Postal Code *</label>
                <input
                  value={form.postalCode}
                  onChange={(e) => update({ postalCode: e.target.value })}
                  className={inputClass('postalCode')}
                />
                {fieldErrors.postalCode && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.postalCode}</p>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Initial Branch Code *
                </label>
                <input
                  value={form.branchCode}
                  onChange={(e) => update({ branchCode: e.target.value })}
                  className={inputClass('branchCode')}
                />
                {fieldErrors.branchCode && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.branchCode}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Initial Branch Name *
                </label>
                <input
                  value={form.branchName}
                  onChange={(e) => update({ branchName: e.target.value })}
                  className={inputClass('branchName')}
                />
                {fieldErrors.branchName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.branchName}</p>
                )}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Admin First Name *
                </label>
                <input
                  value={form.adminFirstName}
                  onChange={(e) => update({ adminFirstName: e.target.value })}
                  className={inputClass('adminFirstName')}
                />
                {fieldErrors.adminFirstName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.adminFirstName}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Admin Last Name (optional)
                </label>
                <input
                  value={form.adminLastName}
                  onChange={(e) => update({ adminLastName: e.target.value })}
                  className={inputClass('adminLastName')}
                />
                {fieldErrors.adminLastName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.adminLastName}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Admin Email *</label>
                <input
                  type="email"
                  value={form.adminEmail}
                  onChange={(e) => update({ adminEmail: e.target.value })}
                  className={inputClass('adminEmail')}
                />
                {fieldErrors.adminEmail && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.adminEmail}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Initial Password (min 8 chars) *
                </label>
                <PasswordInput
                  value={form.adminPassword}
                  onChange={(e) => update({ adminPassword: e.target.value })}
                  className={inputClass('adminPassword')}
                />
                {fieldErrors.adminPassword && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.adminPassword}</p>
                )}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#111827]">
                    Display Name (2–{BRANDING_DISPLAY_NAME_MAX_LENGTH} chars)
                  </label>
                  <span className="text-[11px] text-[#8A8F98]">
                    {(form.brandingDisplayName || form.companyName).trim().length}/
                    {BRANDING_DISPLAY_NAME_MAX_LENGTH}
                  </span>
                </div>
                <input
                  maxLength={BRANDING_DISPLAY_NAME_MAX_LENGTH}
                  value={form.brandingDisplayName}
                  onChange={(e) => update({ brandingDisplayName: e.target.value })}
                  placeholder={form.companyName}
                  className={inputClass('brandingDisplayName')}
                />
                <p className="mt-1 text-[11px] text-[#8A8F98]">
                  Allowed: letters, numbers, spaces, and &amp; . - &apos; /
                </p>
                {fieldErrors.brandingDisplayName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.brandingDisplayName}</p>
                )}
                <div className="mt-3 rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] p-3">
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8A8F98]">
                    Sidebar Logo Preview
                  </p>
                  <div className="flex w-48 items-center gap-2.5 rounded-lg bg-white px-2.5 py-2 border border-[#EAE7E1]">
                    <span
                      style={{ color: form.accentColor || '#E8501C' }}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FEF3EB]"
                    >
                      <Container className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-bold tracking-[-0.025em] text-[#111827]">
                      {(form.brandingDisplayName || form.companyName).trim() || 'Your Brand'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Primary Color
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={form.primaryColor}
                        onChange={(e) => update({ primaryColor: e.target.value })}
                        className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-[#EAE7E1] p-1"
                      />
                      <input
                        type="text"
                        value={form.primaryColor}
                        onChange={(e) => update({ primaryColor: e.target.value })}
                        className="w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 font-mono text-xs uppercase"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Accent Color
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={form.accentColor}
                        onChange={(e) => update({ accentColor: e.target.value })}
                        className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-[#EAE7E1] p-1"
                      />
                      <input
                        type="text"
                        value={form.accentColor}
                        onChange={(e) => update({ accentColor: e.target.value })}
                        className="w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 font-mono text-xs uppercase"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1">
                      <span
                        className="h-4 w-4 rounded-full border border-black/10"
                        style={{ backgroundColor: DEFAULT_BRAND_PRIMARY }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-black/10"
                        style={{ backgroundColor: DEFAULT_BRAND_ACCENT }}
                      />
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      Platform Default Theme
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        primaryColor: DEFAULT_BRAND_PRIMARY,
                        accentColor: DEFAULT_BRAND_ACCENT,
                      })
                    }
                    disabled={
                      form.primaryColor.toLowerCase() === DEFAULT_BRAND_PRIMARY.toLowerCase() &&
                      form.accentColor.toLowerCase() === DEFAULT_BRAND_ACCENT.toLowerCase()
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-default disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700"
                  >
                    {form.primaryColor.toLowerCase() === DEFAULT_BRAND_PRIMARY.toLowerCase() &&
                    form.accentColor.toLowerCase() === DEFAULT_BRAND_ACCENT.toLowerCase() ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Default Selected
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Use Default
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Waybill Prefix *
                </label>
                <input
                  value={form.waybillPrefix}
                  onChange={(e) => update({ waybillPrefix: e.target.value })}
                  className={inputClass('waybillPrefix')}
                />
                {fieldErrors.waybillPrefix && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.waybillPrefix}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  SLA Target (Hours) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={form.slaTargetHours}
                  onChange={(e) => update({ slaTargetHours: Number(e.target.value) })}
                  className={inputClass('slaTargetHours')}
                />
                {fieldErrors.slaTargetHours && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.slaTargetHours}</p>
                )}
              </div>
              <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.enableCod}
                  onChange={(e) => update({ enableCod: e.target.checked })}
                />
                Enable USD COD
              </label>
            </div>
          )}

          {step === 8 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Subscription Plan *
                </label>
                {availablePlans.length > 0 ? (
                  <select
                    value={form.planName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = availablePlans.find((p) => p.name === val);
                      update({
                        planName: val,
                        ...(matched
                          ? {
                              monthlyShipmentLimit: matched.monthlyShipmentLimit,
                              maxBranches: matched.maxBranches,
                              maxUsers: matched.maxUsers,
                            }
                          : {}),
                      });
                    }}
                    className={inputClass('planName')}
                  >
                    {!availablePlans.some((p) => p.name === form.planName) && form.planName && (
                      <option value={form.planName}>{form.planName}</option>
                    )}
                    {availablePlans.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name} ({p.code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.planName}
                    onChange={(e) => update({ planName: e.target.value })}
                    className={inputClass('planName')}
                  />
                )}
                {fieldErrors.planName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.planName}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Subscription Status
                </label>
                <select
                  value={form.subscriptionStatus}
                  onChange={(e) =>
                    update({ subscriptionStatus: e.target.value as 'TRIAL' | 'ACTIVE' })
                  }
                  className={inputClass('subscriptionStatus')}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIAL">TRIAL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Monthly Shipment Limit *
                </label>
                <input
                  type="number"
                  min={100}
                  value={form.monthlyShipmentLimit}
                  onChange={(e) => update({ monthlyShipmentLimit: Number(e.target.value) })}
                  className={inputClass('monthlyShipmentLimit')}
                />
                {fieldErrors.monthlyShipmentLimit && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.monthlyShipmentLimit}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Max Branches *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxBranches}
                    onChange={(e) => update({ maxBranches: Number(e.target.value) })}
                    className={inputClass('maxBranches')}
                  />
                  {fieldErrors.maxBranches && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.maxBranches}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Max Users *</label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxUsers}
                    onChange={(e) => update({ maxUsers: Number(e.target.value) })}
                    className={inputClass('maxUsers')}
                  />
                  {fieldErrors.maxUsers && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.maxUsers}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 9 && (
            <div className="space-y-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Container Dispatch Manifest Summary</span>
              </div>
              <div className="grid gap-3 rounded-xl border border-[#EAE7E1] bg-slate-50 p-4 text-xs sm:grid-cols-2">
                <p>
                  <strong>Company:</strong> {form.companyName} ({form.slug})
                </p>
                <p>
                  <strong>Business Model:</strong> {form.businessType}
                </p>
                <p>
                  <strong>Primary Contact:</strong> {form.contactEmail} · {form.contactPhone}
                </p>
                <p>
                  <strong>Address:</strong> {form.addressLine1}, {form.city}, {form.state}{' '}
                  {form.postalCode}
                </p>
                <p>
                  <strong>Origin Branch:</strong> {form.branchCode} — {form.branchName}
                </p>
                <p>
                  <strong>Initial Admin:</strong>{' '}
                  {[form.adminFirstName.trim(), form.adminLastName.trim()].filter(Boolean).join(' ')}{' '}
                  ({form.adminEmail})
                </p>
                <p>
                  <strong>Waybill / SLA:</strong> {form.waybillPrefix} · {form.slaTargetHours}h (
                  {form.enableCod ? 'COD Enabled' : 'Prepaid Only'})
                </p>
                <p>
                  <strong>Plan & Quotas:</strong> {form.planName} ({form.subscriptionStatus}) ·{' '}
                  {form.monthlyShipmentLimit.toLocaleString()} shipments/mo
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.activateImmediately}
                  onChange={(e) => update({ activateImmediately: e.target.checked })}
                />
                Activate tenant workspace immediately upon dispatch
              </label>
            </div>
          )}

          {/* Container Footer Controls */}
          <div className="mt-6 flex items-center justify-between border-t border-[#EAE7E1] pt-4">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => {
                setFieldErrors({});
                setError(null);
                setStep((s) => Math.max(0, s - 1));
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-white px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#FAF9F7] disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Previous Bay
            </button>

            {step < ONBOARDING_STEPS.length - 1 ? (
              <button
                type="button"
                disabled={checkingSlug}
                onClick={() => void handleNext()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
              >
                {checkingSlug ? 'Checking slug...' : 'Next'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleActivate()}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-5 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(232,80,28,0.22)] hover:-translate-y-0.5 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Dispatching Container...' : 'Dispatch & Provision Tenant'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
