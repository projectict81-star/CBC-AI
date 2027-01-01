import { useCallback, useEffect, useState } from 'react';
import { Check, Plus, RefreshCw, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ADMIN_ROLES, ALL_ADMIN_PERMISSIONS } from '../../shared/adminControlTypes';
import { fetchSecurityStatus, type SecurityStatusResponse } from '../../lib/adminControlApi';
import {
  createSecurityAlert,
  listAdminAuditLogs,
  listSecurityAlerts,
  updateSecurityAlertStatus,
  type ActorInfo,
  type AdminAuditLogRecord,
  type SecurityAlertRecord,
} from '../../lib/adminControlDb';

export function AdminSecurityTab({
  actor,
  canViewSecurity,
  canViewAudit,
}: {
  actor: ActorInfo;
  canViewSecurity: boolean;
  canViewAudit: boolean;
}) {
  const [subTab, setSubTab] = useState<'posture' | 'audit' | 'roles' | 'alerts'>('posture');
  const [status, setStatus] = useState<SecurityStatusResponse | null>(null);
  const [logs, setLogs] = useState<AdminAuditLogRecord[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlertRecord[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [logCategory, setLogCategory] = useState('all');
  const [newAlertTitle, setNewAlertTitle] = useState('');
  const [newAlertDetails, setNewAlertDetails] = useState('');
  const [newAlertSeverity, setNewAlertSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sec, aud, al] = await Promise.all([
        canViewSecurity ? fetchSecurityStatus().catch(() => null) : Promise.resolve(null),
        canViewAudit ? listAdminAuditLogs(120).catch(() => []) : Promise.resolve([]),
        canViewSecurity ? listSecurityAlerts().catch(() => []) : Promise.resolve([]),
      ]);
      setStatus(sec);
      setLogs(aud);
      setAlerts(al);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load security records.');
    } finally {
      setLoading(false);
    }
  }, [canViewSecurity, canViewAudit]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredLogs = logs.filter((l) => {
    if (logCategory !== 'all' && l.category !== logCategory) return false;
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.summary.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      (l.actorName || '').toLowerCase().includes(q)
    );
  });

  async function handleAddAlert(e: React.FormEvent) {
    e.preventDefault();
    if (!newAlertTitle.trim()) return;
    setError(null);
    try {
      await createSecurityAlert(
        {
          severity: newAlertSeverity,
          title: newAlertTitle.trim(),
          details: newAlertDetails.trim(),
          source: 'Admin Security Centre',
        },
        actor
      );
      setNewAlertTitle('');
      setNewAlertDetails('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create security alert.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">Security Centre</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Access controls, 8-role permission matrix, immutable audit logs, security alerts, and authentication posture.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            {([
              { id: 'posture', label: 'Posture' },
              { id: 'audit', label: `Audit Logs (${logs.length})` },
              { id: 'roles', label: 'Role Matrix' },
              { id: 'alerts', label: `Alerts (${alerts.filter((a) => a.status === 'open').length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                  subTab === t.id ? 'bg-[#0b1d36] text-white dark:bg-emerald-600' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            aria-label="Refresh security data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {subTab === 'posture' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                label: 'Gemini API Secret',
                value: status ? (status.geminiKeyConfigured ? 'Configured (server-side)' : 'Missing') : 'Live server required',
              },
              {
                label: 'Auth Verification',
                value: status?.authVerificationMode || 'Firebase ID Token (RS256)',
              },
              {
                label: 'Live Voice Auth',
                value: status?.voiceAuthMode || 'Single-use 60s WS ticket',
              },
              {
                label: 'CORS Allowlist',
                value: status ? `${status.corsAllowlistCount} origin(s)` : 'Configured in server.ts',
              },
              {
                label: 'Daily AI Cap / User',
                value: status ? `${status.dailyAiCapPerUser} requests/day` : '—',
              },
              {
                label: 'Current Admin Role',
                value: String(actor.role).replace(/_/g, ' '),
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {item.label}
                </p>
                <p className="text-sm font-bold text-[#0b1d36] dark:text-white mt-1 capitalize">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-amber-900 dark:text-amber-200">
              <p className="font-bold">Multi-Factor Authentication (MFA) Configuration Notice</p>
              <p>
                {status?.mfaNote ||
                  'Multi-factor authentication (MFA) must be enabled in Firebase Console > Authentication > Sign-in method > Multi-factor authentication (requires Identity Platform upgrade on Firebase).'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-[#0d6a45] dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-bold text-[#0b1d36] dark:text-white">Account Recovery &amp; Session Policy</p>
              <p>
                Google sign-in accounts use Google&apos;s own password recovery and device verification. Active Firebase sessions expire automatically and revoke immediately upon sign-out. Audit logs cannot be modified or deleted by any admin.
              </p>
            </div>
          </div>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search immutable audit logs…"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={logCategory}
              onChange={(e) => setLogCategory(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="all">All Categories</option>
              <option value="roles">Role Changes</option>
              <option value="users">Users</option>
              <option value="features">Features</option>
              <option value="ai">AI Settings</option>
              <option value="content">Content</option>
              <option value="security">Security</option>
              <option value="backup">Backups</option>
              <option value="customization">Customization</option>
            </select>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No audit log entries match the current filter.
              </p>
            ) : (
              filteredLogs.map((log) => (
                <div key={log.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#0b1d36] dark:text-white">
                      <span className="uppercase text-[10px] tracking-wide text-[#0d6a45] dark:text-emerald-400 mr-2">
                        {log.category}
                      </span>
                      {log.action}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{log.summary}</p>
                    <p className="text-[11px] text-slate-400">
                      By {log.actorName || log.actorUid} ({log.actorRole})
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString() : 'Just now'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'roles' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2.5 sticky left-0 bg-slate-50 dark:bg-slate-950">Permission</th>
                {ADMIN_ROLES.map((r) => (
                  <th key={r.id} className="px-2.5 py-2.5 whitespace-nowrap">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ALL_ADMIN_PERMISSIONS.map((perm) => (
                <tr key={perm}>
                  <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900">
                    {perm}
                  </td>
                  {ADMIN_ROLES.map((r) => (
                    <td key={r.id} className="px-2.5 py-2 text-center">
                      {r.permissions.includes(perm) ? (
                        <Check className="h-3.5 w-3.5 text-[#0d6a45] dark:text-emerald-400 inline" />
                      ) : (
                        <span className="text-slate-300 dark:text-slate-700">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAddAlert}
            className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Log Security Alert</h3>
            <input
              type="text"
              required
              placeholder="Alert title"
              value={newAlertTitle}
              onChange={(e) => setNewAlertTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <select
              value={newAlertSeverity}
              onChange={(e) =>
                setNewAlertSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <textarea
              rows={3}
              placeholder="Details or investigation notes"
              value={newAlertDetails}
              onChange={(e) => setNewAlertDetails(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Alert
            </button>
          </form>

          <div className="lg:col-span-8 space-y-2.5">
            {alerts.length === 0 ? (
              <p className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                No security alerts recorded.
              </p>
            ) : (
              alerts.map((al) => (
                <div
                  key={al.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-bold uppercase text-[10px] ${
                          al.severity === 'critical' || al.severity === 'high'
                            ? 'text-red-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {al.severity}
                      </span>
                      <span className="font-bold text-[#0b1d36] dark:text-white">{al.title}</span>
                    </div>
                    {al.details && <p className="text-xs text-slate-600 dark:text-slate-300">{al.details}</p>}
                  </div>
                  <select
                    value={al.status}
                    onChange={async (e) => {
                      await updateSecurityAlertStatus(
                        al.id,
                        al.title,
                        e.target.value as 'open' | 'acknowledged' | 'resolved',
                        actor
                      );
                      await loadAll();
                    }}
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
                  >
                    <option value="open">Open</option>
                    <option value="acknowledged">Acknowledged</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
