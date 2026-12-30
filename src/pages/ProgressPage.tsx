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

export function ProgressPage({
  onStartLearning,
}: {
  onStartLearning: () => void;
}) {
  const { user, signInWithGoogle } = useAuth();
  const [records, setRecords] = useState<PerformanceRecord[]>([]);
  const [sessions, setSessions] = useState<TutorSessionRecord[]>([]);
  const [attempts, setAttempts] = useState<ExamAttemptRecord[]>([]);
  const [mistakes, setMistakes] = useState<MistakeEntryRecord[]>([]);
  const [plans, setPlans] = useState<StudyPlanRecord[]>([]);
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
        return;
      }
      setLoading(true);
      try {
        const [perf, sess, ex, mis, pl] = await Promise.all([
          listPerformanceRecords(user.uid).catch(() => []),
          listTutorSessions(user.uid).catch(() => []),
          listExamAttempts(user.uid).catch(() => []),
          listMistakes(user.uid).catch(() => []),
          listStudyPlans(user.uid).catch(() => []),
        ]);
        if (active) {
          setRecords(perf);
          setSessions(sess);
          setAttempts(ex);
          setMistakes(mis);
          setPlans(pl);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
          Academic Performance Analytics
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Real learning data across your tutor sessions, UNEB Exam Simulator attempts, Mistake Notebook, and revision timetable.
        </p>
      </div>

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

