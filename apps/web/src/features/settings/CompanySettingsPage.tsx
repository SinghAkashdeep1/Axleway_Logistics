import { useEffect, useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

export function CompanySettingsPage() {
  const { hasPermission } = useAuth();
  const canManageSettings = hasPermission('settings:manage_settings');
  const [settings, setSettings] = useState({
    waybillPrefix: 'AXL-US',
    enableCod: true,
    enableBrokerageWorkflow: false,
    enableForwardingWorkflow: false,
    autoAssignDispatch: false,
    slaTargetHours: 48,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<typeof settings>('/company/settings').then((res) => {
      const { waybillPrefix, enableCod, enableBrokerageWorkflow, enableForwardingWorkflow, autoAssignDispatch, slaTargetHours } = res.data;
      setSettings({ waybillPrefix, enableCod, enableBrokerageWorkflow, enableForwardingWorkflow, autoAssignDispatch, slaTargetHours });
    }).catch((err) => setError(err instanceof ApiClientError ? err.message : 'Unable to load operational settings'));
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/company/settings', { method: 'PUT', body: JSON.stringify({
        waybillPrefix: settings.waybillPrefix.trim(), enableCod: settings.enableCod,
        enableBrokerageWorkflow: settings.enableBrokerageWorkflow,
        enableForwardingWorkflow: settings.enableForwardingWorkflow,
        autoAssignDispatch: settings.autoAssignDispatch, slaTargetHours: settings.slaTargetHours,
      }) });
      setNotice('Operational settings saved.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Save failed');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operational Settings"
        subtitle="Configure waybill numbering, COD rules, conditional workflows, and SLA targets."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Operational Settings' }]}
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

      <Card>
        <form noValidate onSubmit={handleSave} className="max-w-xl space-y-4 text-sm">
          {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">Waybill Prefix</label>
              <input
                value={settings.waybillPrefix}
                onChange={(e) => setSettings({ ...settings, waybillPrefix: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">SLA Target (Hours)</label>
              <input
                type="number"
                value={settings.slaTargetHours}
                onChange={(e) =>
                  setSettings({ ...settings, slaTargetHours: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={settings.enableCod}
                onChange={(e) => setSettings({ ...settings, enableCod: e.target.checked })}
              />
              <span>Enable USD Cash-on-Delivery (COD) collection</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={settings.enableBrokerageWorkflow}
                onChange={(e) =>
                  setSettings({ ...settings, enableBrokerageWorkflow: e.target.checked })
                }
              />
              <span>Enable Logistics Brokerage conditional workflow</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={settings.enableForwardingWorkflow}
                onChange={(e) =>
                  setSettings({ ...settings, enableForwardingWorkflow: e.target.checked })
                }
              />
              <span>Enable Freight Forwarding conditional workflow</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={settings.autoAssignDispatch}
                onChange={(e) => setSettings({ ...settings, autoAssignDispatch: e.target.checked })}
              />
              <span>Enable auto-dispatch assignment by zone</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={!canManageSettings}
            className="rounded-full bg-[#111827] px-5 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {canManageSettings ? 'Save Settings' : 'Read-Only (requires settings:manage_settings)'}
          </button>
        </form>
      </Card>
    </div>
  );
}
