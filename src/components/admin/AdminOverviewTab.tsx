import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, RefreshCw } from 'lucide-react';
import type { AdminTelemetrySnapshot } from '../../shared/adminControlTypes';
import { fetchAdminTelemetry } from '../../lib/adminControlApi';
import {
  convertRowsToCsv,
  downloadTextFile,
  fetchAggregatedAnalyticsCounts,
  type AdminOverviewCounts,
} from '../../lib/adminControlDb';

const PIE_COLORS = ['#0d6a45', '#0b1d36', '#d97706'];

export function AdminOverviewTab({ canViewAnalytics }: { canViewAnalytics: boolean }) {
  const [daysWindow, setDaysWindow] = useState<7 | 30 | 365>(30);
  const [counts, setCounts] = useState<AdminOverviewCounts | null>(null);
  const [telemetry, setTelemetry] = useState<AdminTelemetrySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agg, tel] = await Promise.all([
        fetchAggregatedAnalyticsCounts(daysWindow),
        canViewAnalytics ? fetchAdminTelemetry().catch(() => null) : Promise.resolve(null),
      ]);
      setCounts(agg);
      setTelemetry(tel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics data.');
    } finally {
      setLoading(false);
    }
  }, [daysWindow, canViewAnalytics]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleExportCsv() {
    if (!counts) return;
    const rows = [
      { metric: 'Total Registered Users', value: counts.totalUsers },
      { metric: 'Students', value: counts.totalStudents },
      { metric: 'Teachers', value: counts.totalTeachers },
      { metric: 'Administrators', value: counts.totalAdmins },
      { metric: 'New Users (Last 7 Days)', value: counts.newUsersLast7d },
      { metric: 'New Users (Last 30 Days)', value: counts.newUsersLast30d },
      { metric: 'Registered Schools', value: counts.totalSchools },
      { metric: 'NCDC Curriculum Docs', value: counts.totalCurriculumDocs },
      { metric: 'Exam Item Mappings', value: counts.totalExamItems },
      { metric: 'Generated Lesson Plans', value: counts.totalLessons },
      { metric: 'Exam Attempts Recorded', value: counts.totalAttempts },
      { metric: 'Open Quality Reports', value: counts.openQualityReports },
      { metric: 'Open Community Reports', value: counts.openCommunityReports },
      { metric: 'Pending Teacher Verifications', value: counts.pendingTeacherVerifications },
      { metric: 'Open Security Alerts', value: counts.openSecurityAlerts },
      ...(telemetry
        ? [
            { metric: 'Live AI Requests (Current Server Uptime)', value: telemetry.totals.requests },
            { metric: 'Live AI Failures', value: telemetry.totals.failures },
            { metric: 'Voice AI Sessions', value: telemetry.totals.voiceSessions },
            { metric: 'AI Cache Hits', value: telemetry.totals.cacheHits },
            { metric: 'Estimated AI Cost (USD)', value: telemetry.estimatedTotalCostUsd },
          ]
        : []),
    ];
    downloadTextFile(
      `cbc-ai-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
      convertRowsToCsv(rows),
      'text/csv;charset=utf-8'
    );
  }

  function handleExportJson() {
    if (!counts) return;
    const payload = {
      generatedAt: new Date().toISOString(),
      windowDays: daysWindow,
      counts,
      serverTelemetry: telemetry,
    };
    downloadTextFile(
      `cbc-ai-analytics-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  }

  const featureChartData = telemetry
    ? Object.entries(telemetry.usageByFeature).map(([feature, stats]) => ({
        feature: feature.replace(/_/g, ' '),
        requests: stats.requests,
        failures: stats.failures,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Analytics &amp; Platform Overview
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live aggregated counts from Firestore and real server AI telemetry (no placeholder numbers).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            {([
              { id: 7, label: '7d' },
              { id: 30, label: '30d' },
              { id: 365, label: 'All' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDaysWindow(opt.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                  daysWindow === opt.id
                    ? 'bg-[#0b1d36] text-white dark:bg-emerald-600'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!counts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={!counts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            label: 'Registered Users',
            value: counts?.totalUsers ?? '—',
            sub: counts ? `+${counts.newUsersLast7d} this week · +${counts.newUsersLast30d} (30d)` : 'Loading…',
          },
          {
            label: 'Teachers / Students',
            value: counts ? `${counts.totalTeachers} / ${counts.totalStudents}` : '—',
            sub: counts ? `${counts.totalSchools} registered schools` : 'Loading…',
          },
          {
            label: 'Live AI Requests',
            value: telemetry ? telemetry.totals.requests : 'N/A',
            sub: telemetry
              ? `${telemetry.totals.failures} failed · ${telemetry.totals.cacheHits} cached`
              : 'Live backend required',
          },
          {
            label: 'Est. AI Cost (USD)',
            value: telemetry ? `$${telemetry.estimatedTotalCostUsd.toFixed(3)}` : 'N/A',
            sub: telemetry ? `${telemetry.totals.voiceSessions} voice sessions` : 'Live backend required',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {kpi.label}
            </p>
            <p className="text-2xl font-bold text-[#0b1d36] dark:text-white tabular-nums">
              {kpi.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Attention Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Pending Teachers', value: counts?.pendingTeacherVerifications ?? 0 },
          { label: 'Open Quality Reports', value: counts?.openQualityReports ?? 0 },
          { label: 'Community Reports', value: counts?.openCommunityReports ?? 0 },
          { label: 'Security Alerts', value: counts?.openSecurityAlerts ?? 0 },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between"
          >
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {item.label}
            </span>
            <span
              className={`text-sm font-bold tabular-nums ${
                item.value > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
            Registrations ({daysWindow === 365 ? 'All Time' : `Last ${daysWindow} Days`})
          </h3>
          <div className="h-56">
            {counts && counts.signupsByDay.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={counts.signupsByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="users" fill="#0d6a45" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No new registrations recorded in this time window yet.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Account Distribution</h3>
          <div className="h-56">
            {counts && counts.totalUsers > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={counts.roleBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {counts.roleBreakdown.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No user profiles loaded yet.
              </div>
            )}
          </div>
          {counts && (
            <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              {counts.roleBreakdown.map((item, idx) => (
                <span key={item.name} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {item.name}: <strong>{item.value}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live AI Usage By Feature */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
          Live AI Usage by Feature (Current Server Process)
        </h3>
        {featureChartData.length > 0 ? (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featureChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                <XAxis dataKey="feature" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="requests" fill="#0b1d36" radius={[4, 4, 0, 0]} />
                <Bar dataKey="failures" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No live AI requests have been recorded since the server last restarted. Trigger any AI tutor or voice session to see real telemetry here.
          </p>
        )}
      </div>

      {/* Platform Library Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Curriculum Docs', value: counts?.totalCurriculumDocs ?? 0 },
          { label: 'Exam Item Mappings', value: counts?.totalExamItems ?? 0 },
          { label: 'Lesson Plans Saved', value: counts?.totalLessons ?? 0 },
          { label: 'Exam Attempts', value: counts?.totalAttempts ?? 0 },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="text-xl font-bold text-[#0b1d36] dark:text-white tabular-nums mt-0.5">
              {stat.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
