import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import type { BusinessType } from '@logistics/shared-types';
import { StatusBadge } from '@logistics/ui';
import { isValidInternationalPhone } from '@logistics/validation';
import { Building2, Palette, Settings2, ShieldAlert, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { useBackendPagination } from '@/hooks/usePagination';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

interface TenantDetail {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  status: 'ACTIVE' | 'SUSPENDED' | 'TRIAL' | 'CANCELLED';
  companies?: Array<{
    id: string;
    name: string;
    legalName: string;
    taxId?: string | null;
    contactEmail: string;
    contactPhone: string;
    addressLine1: string;
    city: string;
    state: string;
    postalCode: string;
  }>;
  branches?: Array<{
    id: string;
    code: string;
    name: string;
    city?: string | null;
    state?: string | null;
    isHeadOffice?: boolean;
  }>;
  users?: Array<{
    id: string;
    employeeId: string;
    email: string;
    firstName: string;
    lastName: string;
    status: string;
    createdAt: string;
  }>;
  operationalSetting?: {
    waybillPrefix: string;
    enableCod: boolean;
    slaTargetHours: number;
  } | null;
  subscription?: {
    planName: string;
    status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
    billingInterval: 'MONTHLY' | 'ANNUAL';
    monthlyShipmentLimit: number;
    maxBranches: number;
    maxUsers: number;
  } | null;
  branding?: {
    displayName: string;
    primaryColor: string;
    accentColor: string;
    supportEmail?: string | null;
  } | null;
  _count?: {
    users: number;
    branches: number;
    hubs: number;
    shipments: number;
  };
}

export function SuperAdminTenantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tenant, setTenant] = useState<TenantDetail | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingSection, setSavingSection] = useState<string | null>(null);

  // Company & Tenant Profile state
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('COURIER');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');

  // Operational Settings state
  const [waybillPrefix, setWaybillPrefix] = useState('LKF-PH');
  const [slaTargetHours, setSlaTargetHours] = useState(48);
  const [enableCod, setEnableCod] = useState(true);

  // Branding state
  const [displayName, setDisplayName] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#0a1628');
  const [accentColor, setAccentColor] = useState('#2563eb');
  const [supportEmail, setSupportEmail] = useState('');

  // Subscription state
  const [availablePlans, setAvailablePlans] = useState<
    Array<{
      id: string;
      code: string;
      name: string;
      monthlyShipmentLimit: number;
      maxBranches: number;
      maxUsers: number;
    }>
  >([]);
  const [planName, setPlanName] = useState('Growth Enterprise');
  const [subscriptionStatus, setSubscriptionStatus] = useState<
    'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED'
  >('ACTIVE');
  const [monthlyShipmentLimit, setMonthlyShipmentLimit] = useState(100000);
  const [maxBranches, setMaxBranches] = useState(15);
  const [maxUsers, setMaxUsers] = useState(150);

  const {
    items: activity,
    total: totalActivity,
    page: activityPage,
    limit: activityLimit,
    setPage: setActivityPage,
    setLimit: setActivityLimit,
    reload: reloadActivity,
  } = useBackendPagination<{ id: string; action: string; summary: string; createdAt: string }>(
    async (nextPage, nextLimit) => {
      if (!id) return { items: [], total: 0 };
      const res = await apiRequest<{
        items: Array<{ id: string; action: string; summary: string; createdAt: string }>;
        total: number;
      }>(`/super-admin/tenants/${id}/activity?page=${nextPage}&limit=${nextLimit}`);
      return { items: res.data.items, total: res.data.total };
    },
    [id],
  );

  const load = useCallback(async () => {
    if (!id) return;
    const [detailRes, plansRes] = await Promise.all([
      apiRequest<TenantDetail>(`/super-admin/tenants/${id}`),
      apiRequest<
        Array<{
          id: string;
          code: string;
          name: string;
          monthlyShipmentLimit: number;
          maxBranches: number;
          maxUsers: number;
        }>
      >('/super-admin/plans').catch(() => ({ data: [] })),
      reloadActivity(),
    ]);
    setAvailablePlans(plansRes.data ?? []);
    const t = detailRes.data;
    setTenant(t);
    setName(t.name);
    setBusinessType(t.businessType);

    const primaryCompany = t.companies?.[0];
    if (primaryCompany) {
      setLegalName(primaryCompany.legalName ?? '');
      setTaxId(primaryCompany.taxId ?? '');
      setContactEmail(primaryCompany.contactEmail ?? '');
      setContactPhone(primaryCompany.contactPhone ?? '');
      setAddressLine1(primaryCompany.addressLine1 ?? '');
      setCity(primaryCompany.city ?? '');
      setState(primaryCompany.state ?? '');
      setPostalCode(primaryCompany.postalCode ?? '');
    }

    if (t.operationalSetting) {
      setWaybillPrefix(t.operationalSetting.waybillPrefix);
      setSlaTargetHours(t.operationalSetting.slaTargetHours);
      setEnableCod(t.operationalSetting.enableCod);
    }

    if (t.branding) {
      setDisplayName(t.branding.displayName);
      setPrimaryColor(t.branding.primaryColor);
      setAccentColor(t.branding.accentColor);
      setSupportEmail(t.branding.supportEmail ?? '');
    } else {
      setDisplayName(t.name);
    }

    if (t.subscription) {
      setPlanName(t.subscription.planName);
      setSubscriptionStatus(t.subscription.status);
      setMonthlyShipmentLimit(t.subscription.monthlyShipmentLimit);
      setMaxBranches(t.subscription.maxBranches);
      setMaxUsers(t.subscription.maxUsers);
    }
  }, [id, reloadActivity]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveCompany = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setNotice(null);
    if ((contactPhone ?? '').trim() && !isValidInternationalPhone(contactPhone)) {
      setError('Enter a valid contact phone number for the selected country.');
      return;
    }
    setSavingSection('company');
    try {
      await apiRequest(`/super-admin/tenants/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          businessType,
          ...(legalName ? { legalName } : {}),
          ...(taxId !== undefined ? { taxId } : {}),
          ...(contactEmail ? { contactEmail } : {}),
          ...(contactPhone ? { contactPhone } : {}),
          ...(addressLine1 ? { addressLine1 } : {}),
          ...(city ? { city } : {}),
          ...(state ? { state } : {}),
          ...(postalCode ? { postalCode } : {}),
        }),
      });
      setNotice('Company & tenant profile updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveOperations = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setNotice(null);
    setSavingSection('ops');
    try {
      await apiRequest(`/super-admin/tenants/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          waybillPrefix,
          slaTargetHours: Number(slaTargetHours),
          enableCod,
        }),
      });
      setNotice('Operational configuration updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Operational update failed');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveBranding = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setNotice(null);
    setSavingSection('branding');
    try {
      await apiRequest(`/super-admin/tenants/${id}/branding`, {
        method: 'PUT',
        body: JSON.stringify({
          displayName: displayName || name,
          primaryColor,
          accentColor,
          ...(supportEmail ? { supportEmail } : {}),
        }),
      });
      setNotice('Tenant branding updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Branding update failed');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveSubscription = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setNotice(null);
    setSavingSection('subscription');
    try {
      await apiRequest(`/super-admin/tenants/${id}/subscription`, {
        method: 'PUT',
        body: JSON.stringify({
          planName,
          status: subscriptionStatus,
          billingInterval: 'MONTHLY',
          monthlyShipmentLimit: Number(monthlyShipmentLimit),
          maxBranches: Number(maxBranches),
          maxUsers: Number(maxUsers),
        }),
      });
      setNotice('Subscription and usage limits updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Subscription update failed');
    } finally {
      setSavingSection(null);
    }
  };

  const handleToggleStatus = async () => {
    if (!id || !tenant) return;
    const nextStatus = tenant.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setError(null);
    setNotice(null);
    setSavingSection('status');
    try {
      await apiRequest(`/super-admin/tenants/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`Tenant status updated to ${nextStatus}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status update failed');
    } finally {
      setSavingSection(null);
    }
  };

  if (!tenant) {
    return <p className="text-sm text-slate-500">Loading tenant details...</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={tenant.name}
        subtitle={`Slug: ${tenant.slug} · Business Type: ${tenant.businessType}`}
        breadcrumbs={[
          { label: 'Super Admin', to: '/super-admin' },
          { label: 'Tenants', to: '/super-admin/tenants' },
          { label: tenant.name },
        ]}
        backTo={{ label: 'Back to Tenants', to: '/super-admin/tenants' }}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge
              label={tenant.status}
              tone={tenant.status === 'ACTIVE' ? 'success' : 'danger'}
            />
            <button
              type="button"
              disabled={savingSection === 'status'}
              onClick={() => void handleToggleStatus()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#111827] hover:bg-[#FAF9F7]"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {tenant.status === 'ACTIVE' ? 'Suspend Tenant' : 'Activate Tenant'}
            </button>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {notice}
        </div>
      )}

      {/* Onboarding Counts Overview */}
      {tenant._count && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-[#EAE7E1] bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Users</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{tenant._count.users}</p>
          </div>
          <div className="rounded-xl border border-[#EAE7E1] bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Branches</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{tenant._count.branches}</p>
          </div>
          <div className="rounded-xl border border-[#EAE7E1] bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Hubs</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{tenant._count.hubs}</p>
          </div>
          <div className="rounded-xl border border-[#EAE7E1] bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Shipments</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{tenant._count.shipments}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Company & Contact Info */}
        <Card title="Company & Contact Information">
          <form onSubmit={handleSaveCompany} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Company / Tenant Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Business Model</label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                >
                  <option value="COURIER">COURIER</option>
                  <option value="BROKER">BROKER</option>
                  <option value="FORWARDER">FORWARDER</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Legal Name</label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">TIN / Tax ID</label>
                <input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Contact Email</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Contact Phone</label>
                <PhoneInput
                  ariaLabel="Contact Phone"
                  value={contactPhone}
                  onChange={setContactPhone}
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Street Address</label>
                <input
                  type="text"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">State</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Postal Code</label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSection === 'company'}
              className="rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              {savingSection === 'company' ? 'Saving...' : 'Save Company Info'}
            </button>
          </form>
        </Card>

        {/* Subscription & Usage Limits */}
        <Card title="Subscription & Usage Limits">
          <form onSubmit={handleSaveSubscription} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Plan Name</label>
                <input
                  type="text"
                  list="sa-plan-options"
                  value={planName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPlanName(val);
                    const matched = availablePlans.find((p) => p.name === val || p.code === val);
                    if (matched) {
                      setMonthlyShipmentLimit(matched.monthlyShipmentLimit);
                      setMaxBranches(matched.maxBranches);
                      setMaxUsers(matched.maxUsers);
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
                <datalist id="sa-plan-options">
                  {availablePlans.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.code}
                    </option>
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Status</label>
                <select
                  value={subscriptionStatus}
                  onChange={(e) =>
                    setSubscriptionStatus(
                      e.target.value as 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED',
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] bg-white px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIAL">TRIAL</option>
                  <option value="PAST_DUE">PAST_DUE</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Shipments/mo
                </label>
                <input
                  type="number"
                  value={monthlyShipmentLimit}
                  onChange={(e) => setMonthlyShipmentLimit(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Max Branches
                </label>
                <input
                  type="number"
                  value={maxBranches}
                  onChange={(e) => setMaxBranches(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">Max Users</label>
                <input
                  type="number"
                  value={maxUsers}
                  onChange={(e) => setMaxUsers(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSection === 'subscription'}
              className="rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              {savingSection === 'subscription' ? 'Saving...' : 'Update Subscription'}
            </button>
          </form>
        </Card>

        {/* Operational Config */}
        <Card title="Operational Configuration">
          <form onSubmit={handleSaveOperations} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Waybill Prefix</label>
                <input
                  type="text"
                  value={waybillPrefix}
                  onChange={(e) => setWaybillPrefix(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  SLA Target (Hours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={slaTargetHours}
                  onChange={(e) => setSlaTargetHours(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={enableCod}
                onChange={(e) => setEnableCod(e.target.checked)}
              />
              Enable USD COD
            </label>
            <button
              type="submit"
              disabled={savingSection === 'ops'}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {savingSection === 'ops' ? 'Saving...' : 'Save Operational Config'}
            </button>
          </form>
        </Card>

        {/* Branding */}
        <Card title="Portal Branding">
          <form onSubmit={handleSaveBranding} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Support Email</label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="support@company.ph"
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Primary Color</label>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#EAE7E1] p-1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Accent Color</label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#EAE7E1] p-1"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSection === 'branding'}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              <Palette className="h-3.5 w-3.5" />
              {savingSection === 'branding' ? 'Saving...' : 'Save Branding'}
            </button>
          </form>
        </Card>
      </div>

      {/* Provisioned Branches & Initial Admin Users */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Provisioned Branches">
          {tenant.branches && tenant.branches.length > 0 ? (
            <ul className="divide-y divide-[#F0EDE6] text-xs">
              {tenant.branches.map((b) => (
                <li key={b.id} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    <span className="font-mono font-semibold text-slate-800">{b.code}</span>
                    <span className="text-slate-700">{b.name}</span>
                  </div>
                  <span className="text-slate-500">
                    {[b.city, b.state].filter(Boolean).join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No branches provisioned yet.</p>
          )}
        </Card>

        <Card title="Tenant Users (Initial Admin & Staff)">
          {tenant.users && tenant.users.length > 0 ? (
            <ul className="divide-y divide-[#F0EDE6] text-xs">
              {tenant.users.map((u) => (
                <li key={u.id} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Users className="h-4 w-4 text-slate-400" />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-slate-800">
                          {u.firstName} {u.lastName}
                        </p>
                        {u.employeeId && (
                          <span className="rounded-md border border-[#FADAC6] bg-[#FEF3EB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#D95B26]">
                            {u.employeeId}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500">{u.email}</p>
                    </div>
                  </div>
                  <StatusBadge
                    label={u.status}
                    tone={u.status === 'ACTIVE' ? 'success' : 'danger'}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No users found for this tenant.</p>
          )}
        </Card>
      </div>

      <Card title="Tenant Platform Activity">
        <ul className="divide-y divide-[#F0EDE6] text-xs">
          {activity.map((a) => (
            <li key={a.id} className="flex justify-between py-2">
              <span>
                <strong className="font-mono text-[#D95B26]">{a.action}</strong> — {a.summary}
              </span>
              <span className="text-slate-400">{new Date(a.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
        <Pagination
          page={activityPage}
          limit={activityLimit}
          total={totalActivity}
          onPageChange={setActivityPage}
          onLimitChange={setActivityLimit}
          itemLabel="events"
        />
      </Card>
    </div>
  );
}
