import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save, ToggleLeft, ToggleRight } from 'lucide-react';
import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_KEYS,
  type FeatureFlagsMap,
  type FeatureKey,
} from '../../shared/adminControlTypes';
import { fetchPublicPlatformConfig, syncFeatureFlagsToServer } from '../../lib/adminControlApi';
import { getPlatformConfigDoc, savePlatformConfigDoc, type ActorInfo } from '../../lib/adminControlDb';

export function AdminFeaturesTab({
  actor,
  onConfigSaved,
}: {
  actor: ActorInfo;
  onConfigSaved: () => Promise<void>;
}) {
  const [flags, setFlags] = useState<FeatureFlagsMap>(DEFAULT_FEATURE_FLAGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [serverSynced, setServerSynced] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFlags = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dbFlags, srv] = await Promise.all([
        getPlatformConfigDoc<FeatureFlagsMap>('features'),
        fetchPublicPlatformConfig(),
      ]);
      if (dbFlags) {
        setFlags({ ...DEFAULT_FEATURE_FLAGS, ...dbFlags });
      } else if (srv?.features) {
        setFlags({ ...DEFAULT_FEATURE_FLAGS, ...srv.features });
      }
      setServerSynced(Boolean(srv));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load feature flags.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  function updateFlag(key: FeatureKey, patch: Partial<FeatureFlagsMap[FeatureKey]>) {
    setFlags((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const disabledLabels = FEATURE_KEYS.filter((k) => !flags[k].enabled).map((k) => flags[k].label);
      const summary = disabledLabels.length
        ? `Saved feature flags. Disabled: ${disabledLabels.join(', ')}.`
        : 'Saved feature flags. All 9 modules enabled.';

      await savePlatformConfigDoc('features', flags, actor, summary);

      let syncedLive = false;
      try {
        await syncFeatureFlagsToServer(flags);
        syncedLive = true;
      } catch {
        syncedLive = false;
      }

      setServerSynced(syncedLive);
      await onConfigSaved();
      setNotice(
        syncedLive
          ? 'Feature flags saved to Firestore and enforced live on the backend server.'
          : 'Feature flags saved to Firestore. Connect the full backend server to enforce API-level switches.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save feature flags.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Feature Control Centre
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enable, disable, or limit platform modules without changing source code. Enforced on both client navigation and backend AI routes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadFlags()}
            disabled={loading || saving}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
            aria-label="Reload flags"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={loading || saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving…' : 'Save & Enforce'}</span>
          </button>
        </div>
      </div>

      {serverSynced === false && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          Changes persist in Firestore immediately. Note: backend API middleware enforcement requires running the Express server (`server.ts`).
        </div>
      )}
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

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {FEATURE_KEYS.map((key) => {
          const item = flags[key];
          return (
            <div
              key={key}
              className={`rounded-xl border p-4 space-y-3 transition-colors ${
                item.enabled
                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  : 'bg-slate-50 dark:bg-slate-950/60 border-amber-300 dark:border-amber-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">{item.label}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => updateFlag(key, { enabled: !item.enabled })}
                  aria-label={`Toggle ${item.label}`}
                  className="shrink-0"
                >
                  {item.enabled ? (
                    <ToggleRight className="h-7 w-7 text-[#0d6a45] dark:text-emerald-400" />
                  ) : (
                    <ToggleLeft className="h-7 w-7 text-slate-400" />
                  )}
                </button>
              </div>

              <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Notice when disabled
                  </label>
                  <input
                    type="text"
                    value={item.disabledMessage}
                    onChange={(e) => updateFlag(key, { disabledMessage: e.target.value })}
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Daily cap / user (0 = global)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={item.maxDailyPerUser}
                    onChange={(e) =>
                      updateFlag(key, { maxDailyPerUser: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-20 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs tabular-nums text-right text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
