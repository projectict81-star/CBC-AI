import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import {
  DEFAULT_PLATFORM_CUSTOMIZATION,
  type PlatformCustomizationConfig,
} from '../../shared/adminControlTypes';
import {
  fetchPublicPlatformConfig,
  syncCustomizationToServer,
} from '../../lib/adminControlApi';
import {
  getPlatformConfigDoc,
  savePlatformConfigDoc,
  type ActorInfo,
} from '../../lib/adminControlDb';

export function AdminCustomizationTab({
  actor,
  onConfigSaved,
}: {
  actor: ActorInfo;
  onConfigSaved: () => Promise<void>;
}) {
  const [config, setConfig] = useState<PlatformCustomizationConfig>(DEFAULT_PLATFORM_CUSTOMIZATION);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dbCfg, srvCfg] = await Promise.all([
        getPlatformConfigDoc<PlatformCustomizationConfig>('customization'),
        fetchPublicPlatformConfig(),
      ]);
      if (dbCfg) {
        setConfig({ ...DEFAULT_PLATFORM_CUSTOMIZATION, ...dbCfg });
      } else if (srvCfg?.customization) {
        setConfig({ ...DEFAULT_PLATFORM_CUSTOMIZATION, ...srvCfg.customization });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load customization settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await savePlatformConfigDoc(
        'customization',
        config,
        actor,
        `Updated branding ("${config.brandName}"), banner (${config.homepageBannerEnabled ? 'ON' : 'OFF'}), maintenance (${config.maintenanceEnabled ? 'ON' : 'OFF'}).`
      );
      let synced = false;
      try {
        await syncCustomizationToServer(config);
        synced = true;
      } catch {
        synced = false;
      }
      await onConfigSaved();
      setNotice(
        synced
          ? 'Platform customization saved and applied live across the site and server.'
          : 'Platform customization saved to Firestore.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customization settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Platform Customization
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure site branding, homepage announcement banners, feature announcements, and maintenance mode.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadConfig()}
            disabled={loading}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            aria-label="Reload customization"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving…' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Branding</h3>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Platform Brand Name
            </label>
            <input
              type="text"
              value={config.brandName}
              onChange={(e) => setConfig((prev) => ({ ...prev, brandName: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Tagline
            </label>
            <input
              type="text"
              value={config.tagline}
              onChange={(e) => setConfig((prev) => ({ ...prev, tagline: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
              Maintenance Notification
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <input
                type="checkbox"
                checked={config.maintenanceEnabled}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, maintenanceEnabled: e.target.checked }))
                }
              />
              Enable Maintenance Mode
            </label>
          </div>
          <textarea
            rows={3}
            placeholder="e.g., Scheduled maintenance tonight 11:00 PM–11:30 PM EAT. Admin access remains active."
            value={config.maintenanceMessage}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, maintenanceMessage: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <p className="text-[11px] text-slate-500">
            When enabled, backend AI endpoints pause cleanly while administrators retain access to the Super Admin Control Centre.
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 lg:col-span-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <label className="flex items-center justify-between text-sm font-bold text-[#0b1d36] dark:text-white">
                <span>Homepage Banner</span>
                <input
                  type="checkbox"
                  checked={config.homepageBannerEnabled}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, homepageBannerEnabled: e.target.checked }))
                  }
                />
              </label>
              <select
                value={config.homepageBannerTone}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    homepageBannerTone: e.target.value as 'info' | 'success' | 'warning',
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                <option value="info">Info (Navy/Blue)</option>
                <option value="success">Success (Emerald)</option>
                <option value="warning">Warning (Amber)</option>
              </select>
              <textarea
                rows={2}
                placeholder="Homepage announcement message…"
                value={config.homepageBannerText}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, homepageBannerText: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between text-sm font-bold text-[#0b1d36] dark:text-white">
                <span>Feature Announcement</span>
                <input
                  type="checkbox"
                  checked={config.featureAnnouncementEnabled}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, featureAnnouncementEnabled: e.target.checked }))
                  }
                />
              </label>
              <textarea
                rows={3}
                placeholder="e.g., New: Real-time Voice AI Tutor is now live!"
                value={config.featureAnnouncementText}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, featureAnnouncementText: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Live Preview */}
          {(config.homepageBannerEnabled && config.homepageBannerText) && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Live Banner Preview</p>
              <div
                className={`rounded-lg px-4 py-2 text-xs font-medium ${
                  config.homepageBannerTone === 'warning'
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                    : config.homepageBannerTone === 'success'
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                      : 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
                }`}
              >
                {config.homepageBannerText}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
