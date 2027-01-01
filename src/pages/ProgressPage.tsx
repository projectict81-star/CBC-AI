import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../lib/authContext';
import {
  listExamAttempts,
  listMistakes,
  listPerformanceRecords,
  listStudyPlans,
  listTutorSessions,
  type ExamAttemptRecord,
  type MistakeEntryRecord,
  type PerformanceRecord,
  type StudyPlanRecord,
  type TutorSessionRecord,
} from '../lib/db';

import { Award, Share2, Trophy } from 'lucide-react';
import {
  createActivityPost,
  ensureCommunityProfile,
  listCommunityProfiles,
  listUserXpTransactions,
  timestampToMs,
  type CommunityProfileRecord,
  type XpTransactionRecord,
} from '../lib/communityDb';
import {
  computeLevelFromXP,
  DEFAULT_ACHIEVEMENTS,
  formatRelativeTime,
} from '../shared/communityTypes';

export function ProgressPage({
  onStartLearning,
  onOpenCommunity,
}: {
  onStartLearning: () => void;
  onOpenCommunity?: () => void;
}) {
  const { user, profile, isAdmin, signInWithGoogle } = useAuth();
  const [records, setRecords] = useState<PerformanceRecord[]>([]);
  const [sessions, setSessions] = useState<TutorSessionRecord[]>([]);
  const [attempts, setAttempts] = useState<ExamAttemptRecord[]>([]);
  const [mistakes, setMistakes] = useState<MistakeEntryRecord[]>([]);
  const [plans, setPlans] = useState<StudyPlanRecord[]>([]);
  const [communityProfile, setCommunityProfile] = useState<CommunityProfileRecord | null>(null);
  const [xpTxs, setXpTxs] = useState<XpTransactionRecord[]>([]);
  const [rank, setRank] = useState<number | null>(null);
  const [xpFilter, setXpFilter] = useState<'7d' | '30d' | 'all'>('30d');
  const [xpView, setXpView] = useState<'weekly' | 'monthly'>('weekly');
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) {
        setRecords([]);
        setSessions([]);
        setAttempts([]);
        setMistakes([]);
        setPlans([]);
        setCommunityProfile(null);
        setXpTxs([]);
        setRank(null);
        return;
      }
      setLoading(true);
      try {
        const [perf, sess, ex, mis, pl, cp, txs, allProfiles] = await Promise.all([
          listPerformanceRecords(user.uid).catch(() => []),
          listTutorSessions(user.uid).catch(() => []),
          listExamAttempts(user.uid).catch(() => []),
          listMistakes(user.uid).catch(() => []),
          listStudyPlans(user.uid).catch(() => []),
          user.emailVerified
            ? ensureCommunityProfile({
                uid: user.uid,
                displayName: profile?.displayName || user.displayName || 'CBC Learner',
                photoURL: user.photoURL || undefined,
                role: isAdmin ? 'admin' : profile?.role === 'teacher' ? 'teacher' : 'student',
                classLevel: profile?.classLevel || 'S1',
                isAdmin,
              }).catch(() => null)
            : Promise.resolve(null),
          listUserXpTransactions(user.uid, 100).catch(() => []),
          listCommunityProfiles(150).catch(() => []),
        ]);
        if (active) {
          setRecords(perf);
          setSessions(sess);
          setAttempts(ex);
          setMistakes(mis);
          setPlans(pl);
          setCommunityProfile(cp);
          setXpTxs(txs);
          if (cp && cp.showOnLeaderboard !== false) {
            const ordered = allProfiles
              .filter((p) => !p.isSuspended && p.showOnLeaderboard !== false)
              .sort((a, b) => (b.totalXP || 0) - (a.totalXP || 0));
            const idx = ordered.findIndex((p) => p.uid === user.uid);
            setRank(idx >= 0 ? idx + 1 : null);
          } else {
            setRank(null);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user, profile?.displayName, profile?.role, profile?.classLevel, isAdmin]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
          Academic Performance Analytics
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in with Google to view your real study sessions, exam simulator history, improvement trends, weak areas, and Mistake Notebook progress.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236]"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  const totalAttempted = records.length;
  const avgPct =
    records.length > 0
      ? Math.round(
          (records.reduce((acc, r) => acc + r.score / Math.max(1, r.maxScore), 0) /
            records.length) *
            100
        )
      : 0;

  const subjectMap = new Map<string, { sum: number; count: number }>();
  for (const r of records) {
    const entry = subjectMap.get(r.subject) || { sum: 0, count: 0 };
    entry.sum += (r.score / Math.max(1, r.maxScore)) * 100;
    entry.count += 1;
    subjectMap.set(r.subject, entry);
  }
  const chartData = Array.from(subjectMap.entries()).map(([subject, val]) => ({
    subject,
    average: Math.round(val.sum / val.count),
  }));

  const trendData = [...attempts]
    .reverse()
    .map((a, idx) => ({
      attempt: `#${idx + 1} ${a.subject.slice(0, 4)}`,
      score: Math.round(a.percentage),
    }));

  const uniqueCompetencies = Array.from(
    new Set(records.flatMap((r) => r.competencies || []))
  );
  const weakAreas = records.filter(
    (r) => r.competencyLevel === 'Beginning' || r.competencyLevel === 'Developing'
  );
  const activeMistakes = mistakes.filter((m) => !m.mastered);
  const activePlan = plans[0];
  const planDone = activePlan
    ? activePlan.sessions.filter((s) => s.completed).length
    : 0;

  const levelInfo = computeLevelFromXP(communityProfile?.totalXP || 0);
  const nowMs = Date.now();
  const filteredXpTxs = xpTxs.filter((tx) => {
    if (xpFilter === 'all') return true;
    const days = xpFilter === '7d' ? 7 : 30;
    return nowMs - timestampToMs(tx.createdAt) <= days * 86400000;
  });

  const xpSeriesMap = new Map<string, number>();
  for (const tx of xpTxs) {
    const key = xpView === 'weekly' ? tx.dayKey : tx.periodMonth;
    xpSeriesMap.set(key, (xpSeriesMap.get(key) || 0) + tx.points);
  }
  const xpChartData = Array.from(xpSeriesMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-10)
    .map(([label, xp]) => ({
      label: xpView === 'weekly' ? label.slice(5) : label,
      xp,
    }));

  async function handleShareMilestone() {
    if (!user || !communityProfile) return;
    try {
      await createActivityPost({
        author: {
          uid: user.uid,
          username: communityProfile.username,
          role: isAdmin ? 'admin' : communityProfile.role,
          photoURL: communityProfile.photoURL,
        },
        postType: 'level_up',
        title: `Reached ${levelInfo.level} with ${communityProfile.totalXP} XP`,
        body: `I have earned ${communityProfile.totalXP} XP and unlocked ${communityProfile.badges.length} badge${communityProfile.badges.length === 1 ? '' : 's'} while studying on Uganda CBC AI.`,
      });
      setShareNotice('Milestone shared to the Community Activity Feed!');
    } catch {
      setShareNotice('Could not share milestone right now.');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
            My Progress &amp; Learning Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Your private dashboard combining academic analytics with community XP, levels, and badges. Nothing is shared publicly unless you choose.
          </p>
        </div>
        {onOpenCommunity && (
          <button
            type="button"
            onClick={onOpenCommunity}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] self-start whitespace-nowrap shrink-0"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Open Community &amp; Leaderboard</span>
          </button>
        )}
      </div>

      {/* Gamification & XP Summary */}
      {communityProfile && (
        <section className="rounded-xl bg-[#0b1d36] text-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
                {levelInfo.level} · {levelInfo.tagline}
              </p>
              <h2 className="text-2xl font-bold tabular-nums">
                {communityProfile.totalXP} XP{' '}
                {rank && (
                  <span className="text-sm font-normal text-slate-300 ml-2">
                    Rank #{rank}
                  </span>
                )}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void handleShareMilestone()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share Milestone</span>
            </button>
          </div>
          <div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-emerald-400 rounded-full transition-all"
                style={{ width: `${levelInfo.progressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-300 mt-1.5">
              {levelInfo.nextLevelName
                ? `${levelInfo.xpToNext} XP to reach ${levelInfo.nextLevelName}`
                : 'Maximum level achieved — CBC Champion!'}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10 text-xs">
            <div>
              <p className="text-slate-300">Completed Activities</p>
              <p className="text-base font-bold tabular-nums">{communityProfile.activitiesCompleted}</p>
            </div>
            <div>
              <p className="text-slate-300">AI Tools Used</p>
              <p className="text-base font-bold tabular-nums">
                {sessions.length + attempts.length + communityProfile.lessonPlansCount}
              </p>
            </div>
            <div>
              <p className="text-slate-300">Badges Unlocked</p>
              <p className="text-base font-bold tabular-nums">
                {communityProfile.badges.length} / {DEFAULT_ACHIEVEMENTS.length}
              </p>
            </div>
            <div>
              <p className="text-slate-300">Contributions</p>
              <p className="text-base font-bold tabular-nums">{communityProfile.contributionCount}</p>
            </div>
          </div>
          {shareNotice && <p className="text-xs text-emerald-300">{shareNotice}</p>}
        </section>
      )}

      {/* Earned Achievements */}
      {communityProfile && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-bold text-[#0b1d36] dark:text-white flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-600" />
            <span>Achievements &amp; Badges</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {DEFAULT_ACHIEVEMENTS.map((badge) => {
              const unlocked = communityProfile.badges.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`rounded-lg border p-3 ${
                    unlocked
                      ? 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30'
                      : 'border-slate-200 dark:border-slate-800 opacity-65'
                  }`}
                >
                  <p className="text-xs font-bold text-[#0b1d36] dark:text-white flex items-center justify-between">
                    <span>{badge.title}</span>
                    <span className="text-[10px] font-medium text-slate-500">
                      {unlocked ? 'Unlocked' : badge.criteriaLabel}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                    {badge.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* XP Activity Chart & History with Date Filter */}
      {xpTxs.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                XP Activity Trend
              </h2>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setXpView('weekly')}
                  className={`px-2.5 py-1 ${xpView === 'weekly' ? 'bg-[#0b1d36] text-white' : ''}`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => setXpView('monthly')}
                  className={`px-2.5 py-1 ${xpView === 'monthly' ? 'bg-[#0b1d36] text-white' : ''}`}
                >
                  Monthly
                </button>
              </div>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={xpChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="xp" fill="#0d6a45" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                Recent XP History
              </h2>
              <div className="flex gap-1 text-[11px]">
                {(['7d', '30d', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setXpFilter(f)}
                    className={`px-2 py-1 rounded ${
                      xpFilter === f
                        ? 'bg-[#0d6a45] text-white font-semibold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f === 'all' ? 'All' : f.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto text-xs">
              {filteredXpTxs.length === 0 ? (
                <li className="py-4 text-slate-500">No XP activity in this date range.</li>
              ) : (
                filteredXpTxs.slice(0, 20).map((tx) => (
                  <li key={tx.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                        {tx.label}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatRelativeTime(timestampToMs(tx.createdAt))}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[#0d6a45] dark:text-emerald-400 shrink-0">
                      +{tx.points} XP
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      )}

      {/* Real Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-5 border-y border-slate-200 dark:border-slate-800 py-5">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Topics Studied</p>
          <p className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-1 tabular-nums">{sessions.length}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Exams Simulated</p>
          <p className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-1 tabular-nums">{attempts.length}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Avg. Mastery (Est.)</p>
          <p className="text-2xl font-bold text-[#0d6a45] dark:text-emerald-400 mt-1 tabular-nums">
            {records.length > 0 ? `${avgPct}%` : '—'}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Mistakes</p>
          <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">{activeMistakes.length}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Plan Completed</p>
          <p className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-1 tabular-nums">
            {activePlan ? `${planDone}/${activePlan.sessions.length}` : '—'}
          </p>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading your real analytics...</p>
      ) : totalAttempted === 0 && sessions.length === 0 && attempts.length === 0 && mistakes.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">No analytics recorded yet</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Complete a lesson, practise in Assessments, or finish a timed UNEB Exam Simulator paper to see real performance graphs.
          </p>
          <button
            type="button"
            onClick={onStartLearning}
            className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236]"
          >
            Start Learning
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {chartData.length > 0 && (
            <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                Average Score by Subject (%)
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="average" fill="#0d6a45" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {trendData.length > 0 && (
            <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                Exam Simulator Improvement Trend (AI Est. %)
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis dataKey="attempt" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="#0b1d36" strokeWidth={2.5} dot={{ r: 4, fill: '#0d6a45' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
              Weak Areas &amp; Recommendations
            </h2>
            {weakAreas.length > 0 ? (
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {weakAreas.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {item.classLevel} {item.subject} — {item.topic}:
                    </span>{' '}
                    {item.recommendation || 'Revisit worked examples and practise command-word depth.'}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">No weak areas flagged yet from marked records.</p>
            )}
            {uniqueCompetencies.length > 0 && (
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                <strong>Competencies demonstrated:</strong> {uniqueCompetencies.join(' · ')}
              </p>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
              Recent Mistakes to Revisit
            </h2>
            {activeMistakes.length > 0 ? (
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {activeMistakes.slice(0, 4).map((m) => (
                  <li key={m.id} className="border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {m.subject} ({m.topic}):
                    </span>{' '}
                    {m.originalQuestion.slice(0, 110)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">No unresolved mistakes logged.</p>
            )}
          </div>

          {attempts.length > 0 && (
            <div className="lg:col-span-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                  Simulated Examination History (AI Estimates)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Paper</th>
                      <th className="px-5 py-3 font-medium">Class</th>
                      <th className="px-5 py-3 font-medium">Subject</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Est. Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {attempts.map((a) => (
                      <tr key={a.id}>
                        <td className="px-5 py-3">{a.title}</td>
                        <td className="px-5 py-3 tabular-nums">{a.classLevel}</td>
                        <td className="px-5 py-3">{a.subject}</td>
                        <td className="px-5 py-3 capitalize">{a.status.replace('_', ' ')}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {a.estimatedScore} / {a.totalMarks} ({Math.round(a.percentage)}%)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {records.length > 0 && (
            <div className="lg:col-span-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                  Recorded Assessment History
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Class</th>
                      <th className="px-5 py-3 font-medium">Subject</th>
                      <th className="px-5 py-3 font-medium">Topic</th>
                      <th className="px-5 py-3 font-medium">Competency Level</th>
                      <th className="px-5 py-3 font-medium text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3 tabular-nums">{r.classLevel}</td>
                        <td className="px-5 py-3">{r.subject}</td>
                        <td className="px-5 py-3 text-slate-700 dark:text-slate-300">{r.topic}</td>
                        <td className="px-5 py-3">{r.competencyLevel}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {r.score} / {r.maxScore}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

