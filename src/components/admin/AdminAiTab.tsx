import { useCallback, useEffect, useState } from 'react';
import { History, Play, RefreshCw, RotateCcw, Save } from 'lucide-react';
import {
  APPROVED_TEXT_MODELS,
  APPROVED_VOICE_MODELS,
  DEFAULT_AI_PLATFORM_CONFIG,
  type AdminTelemetrySnapshot,
  type AiPlatformConfig,
  type ApprovedTextModel,
  type ApprovedVoiceModel,
  type PromptSlotId,
} from '../../shared/adminControlTypes';
import {
  fetchAdminTelemetry,
  syncAiConfigToServer,
  testAdminPrompt,
} from '../../lib/adminControlApi';
import {
  createPromptVersion,
  getPlatformConfigDoc,
  listPromptVersions,
  savePlatformConfigDoc,
  type ActorInfo,
  type PromptVersionRecord,
} from '../../lib/adminControlDb';

const PROMPT_SLOTS: Array<{ id: PromptSlotId; label: string }> = [
  { id: 'tutor', label: 'Student AI Tutor' },
  { id: 'voice_tutor', label: 'Voice AI Tutor' },
  { id: 'teacher', label: 'Teacher Assistant' },
  { id: 'exam', label: 'Exam Generator' },
];

export function AdminAiTab({
  actor,
  canManageAi,
}: {
  actor: ActorInfo;
  canManageAi: boolean;
}) {
  const [config, setConfig] = useState<AiPlatformConfig>(DEFAULT_AI_PLATFORM_CONFIG);
  const [telemetry, setTelemetry] = useState<AdminTelemetrySnapshot | null>(null);
  const [versions, setVersions] = useState<PromptVersionRecord[]>([]);
  const [activeSlot, setActiveSlot] = useState<PromptSlotId>('tutor');
  const [versionNote, setVersionNote] = useState('');
  const [samplePrompt, setSamplePrompt] = useState(
    'Briefly explain density using an everyday Ugandan example for an S1 learner.'
  );
  const [testOutput, setTestOutput] = useState<{ text: string; model: string; latencyMs: number } | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dbCfg, tel, hist] = await Promise.all([
        getPlatformConfigDoc<AiPlatformConfig>('ai'),
        fetchAdminTelemetry().catch(() => null),
        canManageAi ? listPromptVersions(60).catch(() => []) : Promise.resolve([]),
      ]);
      if (dbCfg) {
        setConfig({
          ...DEFAULT_AI_PLATFORM_CONFIG,
          ...dbCfg,
          instructions: { ...DEFAULT_AI_PLATFORM_CONFIG.instructions, ...(dbCfg.instructions || {}) },
        });
      }
      setTelemetry(tel);
      setVersions(hist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load AI management data.');
    } finally {
      setLoading(false);
    }
  }, [canManageAi]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveConfig() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await savePlatformConfigDoc(
        'ai',
        config,
        actor,
        `Updated AI models (${config.primaryTextModel} → ${config.fallbackTextModel}), daily caps (${config.dailyAiRequestsPerUser}), and instructions.`
      );

      let synced = false;
      try {
        await syncAiConfigToServer(config);
        synced = true;
      } catch {
        synced = false;
      }

      const slotVersions = versions.filter((v) => v.assistantKey === activeSlot);
      const nextVersion = slotVersions.reduce((m, v) => Math.max(m, v.versionNumber), 0) + 1;
      await createPromptVersion(
        activeSlot,
        nextVersion,
        config.instructions[activeSlot],
        versionNote.trim() || `Saved via AI Management Centre`,
        actor
      );
      setVersionNote('');
      setVersions(await listPromptVersions(60).catch(() => versions));
      setNotice(
        synced
          ? `AI settings saved, version v${nextVersion} archived, and synced live to backend.`
          : `AI settings saved and version v${nextVersion} archived in Firestore.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save AI settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRunPromptTest() {
    setTesting(true);
    setError(null);
    setTestOutput(null);
    try {
      const res = await testAdminPrompt({
        model: config.primaryTextModel,
        systemInstruction: config.instructions[activeSlot],
        samplePrompt: samplePrompt.trim(),
      });
      setTestOutput({ text: res.output, model: res.modelUsed, latencyMs: res.latencyMs });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt test failed.');
    } finally {
      setTesting(false);
    }
  }

  function handleRollback(ver: PromptVersionRecord) {
    setActiveSlot(ver.assistantKey);
    setConfig((prev) => ({
      ...prev,
      instructions: {
        ...prev.instructions,
        [ver.assistantKey]: ver.promptText,
      },
    }));
    setNotice(
      `Loaded ${ver.assistantKey} v${ver.versionNumber} into editor. Click "Save & Sync" to publish this rollback.`
    );
  }

  const slotHistory = versions.filter((v) => v.assistantKey === activeSlot);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            AI Management Centre
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Monitor live Gemini usage, configure approved models and limits, test prompt edits safely, and rollback instruction versions. Permanent API keys are never shown here.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
            aria-label="Refresh AI telemetry"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canManageAi && (
            <button
              type="button"
              onClick={() => void handleSaveConfig()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving…' : 'Save & Sync'}</span>
            </button>
          )}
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

      {/* Telemetry Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Total Requests', value: telemetry?.totals.requests ?? '—' },
          { label: 'Failures', value: telemetry?.totals.failures ?? '—' },
          { label: 'Active Voice Calls', value: telemetry?.totals.activeVoiceSessions ?? '—' },
          {
            label: 'Est. Cost (USD)',
            value: telemetry ? `$${telemetry.estimatedTotalCostUsd.toFixed(4)}` : '—',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {card.label}
            </p>
            <p className="text-2xl font-bold text-[#0b1d36] dark:text-white tabular-nums mt-1">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Models & Quotas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Approved Models</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Primary Text Model
              </label>
              <select
                disabled={!canManageAi}
                value={config.primaryTextModel}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    primaryTextModel: e.target.value as ApprovedTextModel,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {APPROVED_TEXT_MODELS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Fallback Text Model
              </label>
              <select
                disabled={!canManageAi}
                value={config.fallbackTextModel}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    fallbackTextModel: e.target.value as ApprovedTextModel,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {APPROVED_TEXT_MODELS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Gemini Live Voice Model
              </label>
              <select
                disabled={!canManageAi}
                value={config.voiceLiveModel}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    voiceLiveModel: e.target.value as ApprovedVoiceModel,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {APPROVED_VOICE_MODELS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
            Usage Limits &amp; Cost Estimates
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Daily AI requests / user
              </label>
              <input
                type="number"
                disabled={!canManageAi}
                min={5}
                max={5000}
                value={config.dailyAiRequestsPerUser}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    dailyAiRequestsPerUser: Math.max(5, Number(e.target.value) || 5),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Daily voice sessions / user
              </label>
              <input
                type="number"
                disabled={!canManageAi}
                min={1}
                max={500}
                value={config.dailyVoiceSessionsPerUser}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    dailyVoiceSessionsPerUser: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Est. USD / 1k text calls
              </label>
              <input
                type="number"
                step="0.01"
                disabled={!canManageAi}
                min={0}
                max={100}
                value={config.estimatedCostPer1kTextUsd}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    estimatedCostPer1kTextUsd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Est. USD / voice session
              </label>
              <input
                type="number"
                step="0.01"
                disabled={!canManageAi}
                min={0}
                max={50}
                value={config.estimatedCostPerVoiceSessionUsd}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    estimatedCostPerVoiceSessionUsd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            API key status is protected strictly server-side via environment secrets and is never transmitted to the browser.
          </p>
        </div>
      </div>

      {/* Prompt Editor + Live Test Sandbox + Version History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {PROMPT_SLOTS.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => setActiveSlot(slot.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeSlot === slot.id
                    ? 'bg-[#0b1d36] text-white dark:bg-emerald-600'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {slot.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              System Instruction Draft
            </label>
            <textarea
              rows={5}
              disabled={!canManageAi}
              value={config.instructions[activeSlot]}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  instructions: { ...prev.instructions, [activeSlot]: e.target.value },
                }))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-slate-100"
            />
            {canManageAi && (
              <input
                type="text"
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                placeholder="Version note (e.g., Added clearer Luganda hint instruction)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            )}
          </div>

          {canManageAi && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <label className="block text-xs font-semibold text-[#0b1d36] dark:text-white">
                Test Prompt Sandbox (Live Gemini Call)
              </label>
              <textarea
                rows={2}
                value={samplePrompt}
                onChange={(e) => setSamplePrompt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={testing || !samplePrompt.trim()}
                onClick={() => void handleRunPromptTest()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1d36] dark:bg-slate-700 text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{testing ? 'Testing with Gemini…' : 'Test Draft Prompt'}</span>
              </button>

              {testOutput && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                    <span>Model: {testOutput.model}</span>
                    <span className="tabular-nums">{testOutput.latencyMs} ms</span>
                  </div>
                  <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                    {testOutput.text}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
              Prompt Version History
            </h3>
          </div>
          {slotHistory.length === 0 ? (
            <p className="text-xs text-slate-500">
              No archived versions saved for this assistant yet. Save a change to start tracking version history.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {slotHistory.map((ver) => (
                <div
                  key={ver.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0b1d36] dark:text-white">
                      v{ver.versionNumber} · {ver.createdByName || 'Admin'}
                    </span>
                    {canManageAi && (
                      <button
                        type="button"
                        onClick={() => handleRollback(ver)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Rollback
                      </button>
                    )}
                  </div>
                  {ver.note && <p className="text-[11px] text-slate-500">{ver.note}</p>}
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-3">
                    {ver.promptText}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Server Failures */}
      {telemetry && telemetry.recentErrors.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Recent AI Failures</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {telemetry.recentErrors.slice(0, 10).map((err, i) => (
              <div key={`${err.timestamp}-${i}`} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <span className="font-semibold text-red-600 dark:text-red-400">{err.feature}</span>{' '}
                  <span className="text-slate-500">({err.kind})</span> — {err.message}
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {new Date(err.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
