import { useEffect, useState, type FormEvent } from 'react';
import { isValidInternationalPhone } from '@logistics/validation';
import { RotateCcw, Truck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { apiRequest, ApiClientError } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';
import {
  applyBrandTheme,
  DEFAULT_BRAND_ACCENT,
  DEFAULT_BRAND_PRIMARY,
} from '@/lib/brandingTheme';
import {
  BRANDING_DISPLAY_NAME_MAX_LENGTH,
  validateBrandingDisplayName,
  validateLogoUrl,
} from '@/lib/brandingValidation';

export function CompanyProfileBrandingPage() {
  const { user, refreshUser } = useAuth();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [brandingErrors, setBrandingErrors] = useState<{
    displayName?: string;
    logoUrl?: string;
  }>({});

  const [profile, setProfile] = useState({
    name: '',
    legalName: '',
    taxId: '',
    email: '',
    phone: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
  });

  const [branding, setBranding] = useState({
    displayName: '',
    logoUrl: '',
    primaryColor: DEFAULT_BRAND_PRIMARY,
    accentColor: DEFAULT_BRAND_ACCENT,
    supportEmail: '',
    supportPhone: '',
    trackingFooterText: '',
  });

  // Apply real-time preview to the portal shell while editing
  useEffect(() => {
    applyBrandTheme(branding.primaryColor, branding.accentColor);
  }, [branding.primaryColor, branding.accentColor]);

  // Restore saved tenant branding if user leaves without saving
  useEffect(() => {
    return () => {
      applyBrandTheme(user?.branding?.primaryColor, user?.branding?.accentColor);
    };
  }, [user?.branding?.primaryColor, user?.branding?.accentColor]);

  useEffect(() => {
    void Promise.all([
      apiRequest<typeof profile>('/company/profile'),
      apiRequest<typeof branding>('/company/branding'),
    ])
      .then(([pRes, bRes]) => {
        setProfile({
          name: pRes.data.name ?? '',
          legalName: pRes.data.legalName ?? '',
          taxId: pRes.data.taxId ?? '',
          email: pRes.data.email ?? '',
          phone: pRes.data.phone ?? '',
          addressLine1: pRes.data.addressLine1 ?? '',
          city: pRes.data.city ?? '',
          state: pRes.data.state ?? '',
          postalCode: pRes.data.postalCode ?? '',
        });
        setBranding({
          displayName: bRes.data.displayName ?? '',
          logoUrl: bRes.data.logoUrl ?? '',
          primaryColor: bRes.data.primaryColor ?? '#0a1628',
          accentColor: bRes.data.accentColor ?? '#2563eb',
          supportEmail: bRes.data.supportEmail ?? '',
          supportPhone: bRes.data.supportPhone ?? '',
          trackingFooterText: bRes.data.trackingFooterText ?? '',
        });
      })
      .catch((err) =>
        setError(err instanceof ApiClientError ? err.message : 'Unable to load company details'),
      );
  }, []);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (profile.phone.trim() && !isValidInternationalPhone(profile.phone)) {
      setError('Enter a valid phone number for the selected country.');
      return;
    }
    try {
      await apiRequest('/company/profile', { method: 'PATCH', body: JSON.stringify(profile) });
      setNotice('Company profile updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Profile update failed');
    }
  };

  const saveBranding = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const displayErr = validateBrandingDisplayName(branding.displayName);
    const logoErr = validateLogoUrl(branding.logoUrl);
    if (displayErr || logoErr) {
      setBrandingErrors({
        displayName: displayErr ?? undefined,
        logoUrl: logoErr ?? undefined,
      });
      setError(displayErr ?? logoErr ?? 'Please fix the branding validation errors.');
      return;
    }
    setBrandingErrors({});

    try {
      await apiRequest('/company/branding', { method: 'PUT', body: JSON.stringify(branding) });
      await refreshUser();
      setNotice('Company branding updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Branding update failed');
    }
  };

  const handleResetDefaultColors = () => {
    setError(null);
    setBranding((prev) => ({
      ...prev,
      primaryColor: DEFAULT_BRAND_PRIMARY,
      accentColor: DEFAULT_BRAND_ACCENT,
    }));
    setNotice('Default theme colors restored in live preview. Click Save Branding to apply to all company roles.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Profile & Branding"
        subtitle="Manage legal entity details and customer-facing identity."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Company & Branding' }]}
        backTo={{ label: 'Back to Dashboard', to: '/dashboard' }}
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

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Company Profile">
          <form onSubmit={saveProfile} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Company Name</label>
                <input
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Legal Name</label>
                <input
                  value={profile.legalName}
                  onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">TIN / Tax ID</label>
                <input
                  value={profile.taxId}
                  onChange={(e) => setProfile({ ...profile, taxId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Phone</label>
                <PhoneInput
                  ariaLabel="Company Phone"
                  value={profile.phone}
                  onChange={(val) => setProfile({ ...profile, phone: val })}
                  className="mt-1"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold">Address</label>
              <input
                value={profile.addressLine1}
                onChange={(e) => setProfile({ ...profile, addressLine1: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                value={profile.city}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                placeholder="City"
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <input
                value={profile.state}
                onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                placeholder="State"
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
              <input
                value={profile.postalCode}
                onChange={(e) => setProfile({ ...profile, postalCode: e.target.value })}
                placeholder="Postal Code"
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Company Profile
            </button>
          </form>
        </Card>

        <Card title="Customer-Facing Branding">
          <form onSubmit={saveBranding} className="space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold">
                  Display Name (2–{BRANDING_DISPLAY_NAME_MAX_LENGTH} chars)
                </label>
                <span className="text-[11px] text-[#8A8F98]">
                  {branding.displayName.trim().length}/{BRANDING_DISPLAY_NAME_MAX_LENGTH}
                </span>
              </div>
              <input
                maxLength={BRANDING_DISPLAY_NAME_MAX_LENGTH}
                value={branding.displayName}
                onChange={(e) => {
                  setBranding({ ...branding, displayName: e.target.value });
                  setBrandingErrors((prev) => ({ ...prev, displayName: undefined }));
                }}
                className="mt-1 w-full rounded-xl border border-[#EAE7E1] px-3 py-2 text-sm focus:border-[#E8501C] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#8A8F98]">
                Allowed: letters, numbers, spaces, and &amp; . - &apos; /
              </p>
              {brandingErrors.displayName && (
                <p className="mt-1 text-xs text-rose-600">{brandingErrors.displayName}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold">Logo URL</label>
              <input
                value={branding.logoUrl}
                onChange={(e) => {
                  setPreviewFailed(false);
                  setBranding({ ...branding, logoUrl: e.target.value });
                  setBrandingErrors((prev) => ({ ...prev, logoUrl: undefined }));
                }}
                placeholder="https://..."
                className="mt-1 w-full rounded-xl border border-[#EAE7E1] px-3 py-2 text-sm focus:border-[#E8501C] focus:outline-none"
              />
              {brandingErrors.logoUrl && (
                <p className="mt-1 text-xs text-rose-600">{brandingErrors.logoUrl}</p>
              )}
              <div className="mt-2.5 rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] p-3">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8A8F98]">
                  Sidebar Logo Preview
                </p>
                <div className="flex w-52 items-center gap-2.5 rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-2">
                  {branding.logoUrl.trim() && !previewFailed ? (
                    <img
                      src={branding.logoUrl.trim()}
                      alt={branding.displayName || 'Logo preview'}
                      onError={() => setPreviewFailed(true)}
                      className="h-7 w-7 shrink-0 rounded-lg border border-[#EAE7E1] bg-white object-contain p-0.5"
                    />
                  ) : (
                    <span
                      style={{ color: branding.accentColor || '#E8501C' }}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FEF3EB]"
                    >
                      <Truck className="h-4 w-4" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold tracking-[-0.025em] text-[#111827]">
                    {branding.displayName.trim() || 'Your Brand'}
                  </span>
                </div>
                {previewFailed && branding.logoUrl.trim() && (
                  <p className="mt-1.5 text-[11px] text-amber-700">
                    Image could not be loaded from this URL — fallback icon will be shown.
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold">Primary Color</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={branding.primaryColor}
                    onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                    className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-[#EAE7E1] p-1"
                  />
                  <input
                    type="text"
                    value={branding.primaryColor}
                    onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                    className="w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 font-mono text-xs uppercase"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold">Accent Color</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={branding.accentColor}
                    onChange={(e) => setBranding({ ...branding, accentColor: e.target.value })}
                    className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-[#EAE7E1] p-1"
                  />
                  <input
                    type="text"
                    value={branding.accentColor}
                    onChange={(e) => setBranding({ ...branding, accentColor: e.target.value })}
                    className="w-full rounded-lg border border-[#EAE7E1] px-2.5 py-2 font-mono text-xs uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A8F98]">
                  Real-Time Portal Preview (All Company Roles)
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {branding.primaryColor} · {branding.accentColor}
                </span>
              </div>
              <div className="overflow-hidden rounded-lg border border-[#EAE7E1] bg-white">
                <div
                  style={{ backgroundColor: branding.primaryColor }}
                  className="flex items-center justify-between px-3 py-2 text-xs text-white"
                >
                  <span className="font-semibold">
                    {branding.displayName.trim() || profile.name || 'Your Brand'}
                  </span>
                  <span
                    style={{ backgroundColor: branding.accentColor }}
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                  >
                    Active Role
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 p-3">
                  <div className="space-y-1.5 border-r border-[#F0EDE6] pr-2">
                    <div
                      style={{ backgroundColor: branding.accentColor }}
                      className="rounded-full px-2.5 py-1 text-[10px] font-semibold text-white"
                    >
                      Dashboard
                    </div>
                    <div className="px-2.5 py-0.5 text-[10px] text-slate-500">Shipments</div>
                    <div className="px-2.5 py-0.5 text-[10px] text-slate-500">Billing</div>
                  </div>
                  <div className="col-span-2 space-y-2">
                    <div
                      style={{
                        background: `linear-gradient(135deg, ${branding.accentColor}, ${branding.primaryColor})`,
                      }}
                      className="rounded-lg p-2.5 text-white"
                    >
                      <div className="text-[10px] opacity-85">Live KPI Surface</div>
                      <div className="text-sm font-bold">$12,480.00</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: branding.primaryColor }}
                        className="rounded-full px-2.5 py-1 text-[10px] font-semibold text-white"
                      >
                        Primary Action
                      </span>
                      <span
                        style={{ backgroundColor: branding.accentColor }}
                        className="rounded-full px-2.5 py-1 text-[10px] font-semibold text-white"
                      >
                        Accent Action
                      </span>
                    </div>
                  </div>
                </div>
                {branding.trackingFooterText.trim() && (
                  <div className="border-t border-[#F0EDE6] bg-[#FAF9F7] px-3 py-1.5 text-[10px] text-slate-500">
                    {branding.trackingFooterText}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold">Tracking Page Footer Text</label>
              <input
                value={branding.trackingFooterText}
                onChange={(e) => setBranding({ ...branding, trackingFooterText: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                style={{ backgroundColor: branding.primaryColor }}
                className="rounded-full px-4 py-2 text-xs font-semibold text-white"
              >
                Save Branding
              </button>
              <button
                type="button"
                onClick={handleResetDefaultColors}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Default
              </button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
