import { FormEvent, useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { ValidationAlert, parseApiError } from '@/components/ui/FormFeedback';
import { apiRequest } from '@/lib/apiClient';

interface PlatformSettings {
  platformName: string;
  supportEmail: string;
  defaultTrialDays: number;
  allowSelfServiceSignup: boolean;
  maintenanceMode: boolean;
  publicTrackingRateLimitPerMin: number;
  enforceStrongPasswords: boolean;
  updatedAt: string;
}

export function SuperAdminSettingsPage() {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<PlatformSettings>('/super-admin/settings');
        if (active) setSettings(res.data);
      } catch (err) {
        if (active) setError(parseApiError(err, 'Failed to load platform settings.').summary);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiRequest<PlatformSettings>('/super-admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          platformName: settings.platformName,
          supportEmail: settings.supportEmail,
          defaultTrialDays: Number(settings.defaultTrialDays),
          allowSelfServiceSignup: settings.allowSelfServiceSignup,
          maintenanceMode: settings.maintenanceMode,
          publicTrackingRateLimitPerMin: Number(settings.publicTrackingRateLimitPerMin),
          enforceStrongPasswords: settings.enforceStrongPasswords,
        }),
      });
      setSettings(updated.data);
      setNotice('Global platform settings saved.');
    } catch (err) {
      setError(parseApiError(err, 'Failed to save platform settings.').summary);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings"
        subtitle="Configure shared SaaS platform defaults, security policies, and operational thresholds."
        breadcrumbs={[{ label: 'Super Admin', to: '/super-admin' }, { label: 'Platform Settings' }]}
      />

      <ValidationAlert error={error} />
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <Card className="max-w-2xl p-6">
        {loading || !settings ? (
          <p className="text-sm text-slate-500">Loading platform settings...</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Settings className="h-4 w-4 text-[#E8501C]" />
              <h2 className="font-semibold text-slate-900">Global Platform Configuration</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Platform Name
                </label>
                <input
                  required
                  value={settings.platformName}
                  onChange={(e) => setSettings({ ...settings, platformName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Platform Support Email
                </label>
                <input
                  type="email"
                  required
                  value={settings.supportEmail}
                  onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Default Trial Days
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={settings.defaultTrialDays}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultTrialDays: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Public Tracking Rate Limit (/min)
                </label>
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={settings.publicTrackingRateLimitPerMin}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      publicTrackingRateLimitPerMin: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.enforceStrongPasswords}
                  onChange={(e) =>
                    setSettings({ ...settings, enforceStrongPasswords: e.target.checked })
                  }
                />
                Enforce strong password complexity across all tenants
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.allowSelfServiceSignup}
                  onChange={(e) =>
                    setSettings({ ...settings, allowSelfServiceSignup: e.target.checked })
                  }
                />
                Allow self-service tenant onboarding requests
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.maintenanceMode}
                  onChange={(e) =>
                    setSettings({ ...settings, maintenanceMode: e.target.checked })
                  }
                />
                Maintenance mode banner for non-admin sessions
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#E8501C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#D14313] disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Platform Settings'}
              </button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
