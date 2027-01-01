import { useEffect, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { Loader2, Trash2, PenTool } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { callEvaluateApi, type EvaluationResponse } from '../lib/api';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import {
  deleteAssessmentSet,
  listAssessments,
  savePerformanceRecord,
  type AssessmentSetRecord,
} from '../lib/db';
import { MathMarkdown } from '../components/MathMarkdown';
import type { SupportedLanguage } from '../shared/curriculumData';
import { isMathOrLanguageSubject } from '../shared/answeringData';

export function AssessmentsPage({
  seedAttempt,
  onClearSeed,
  onOpenAnsweringCoach,
}: {
  seedAttempt?: {
    classLevel: string;
    subject: string;
    topic: string;
    questionText: string;
    expectedGuide: string;
    maxScore: number;
  } | null;
  onClearSeed?: () => void;
  onOpenAnsweringCoach?: (ctx: {
    subject: string;
    classLevel: string;
    topic: string;
    question: string;
  }) => void;
}) {
  const { user, profile, signInWithGoogle } = useAuth();
  const [classLevel, setClassLevel] = useState(profile?.classLevel || 'S1');
  const [subject, setSubject] = useState('Mathematics');
  const [topic, setTopic] = useState('Financial mathematics');
  const [questionText, setQuestionText] = useState(
    'A shopkeeper in Mbale buys 20 kg of beans at UGX 3,200 per kg and spends UGX 6,000 on transport. If she sells all the beans at UGX 3,900 per kg, calculate her net profit and percentage profit.'
  );
  const [expectedGuide, setExpectedGuide] = useState('');
  const [studentAnswer, setStudentAnswer] = useState('');
  const [maxScore, setMaxScore] = useState(10);
  const [language, setLanguage] = useState<SupportedLanguage>(profile?.preferredLanguage || 'English');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationResponse | null>(null);
  const [savedPerfMsg, setSavedPerfMsg] = useState<string | null>(null);
  const [savedSets, setSavedSets] = useState<AssessmentSetRecord[]>([]);

  useEffect(() => {
    if (seedAttempt) {
      setClassLevel(seedAttempt.classLevel);
      setSubject(seedAttempt.subject);
      setTopic(seedAttempt.topic);
      setQuestionText(seedAttempt.questionText);
      setExpectedGuide(seedAttempt.expectedGuide);
      setMaxScore(seedAttempt.maxScore);
      setEvaluation(null);
      setSavedPerfMsg(null);
      onClearSeed?.();
    }
  }, [seedAttempt, onClearSeed]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) {
        setSavedSets([]);
        return;
      }
      try {
        const list = await listAssessments(user.uid);
        if (active) setSavedSets(list);
      } catch {
        // Non-fatal
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    if (!studentAnswer.trim()) return;
    setError(null);
    setSavedPerfMsg(null);
    if (isLikelyStaticHost()) {
      setSavedPerfMsg(STATIC_HOST_405_MESSAGE);
      return;
    }
    setLoading(true);
    try {
      const res = await callEvaluateApi({
        classLevel,
        subject,
        topic,
        questionText,
        expectedGuide,
        studentAnswer,
        maxScore,
        language,
      });
      setEvaluation(res);

      if (user) {
        await savePerformanceRecord(user.uid, {
          classLevel,
          subject,
          topic,
          activityType: 'Assessment',
          score: res.score,
          maxScore: res.maxScore,
          competencyLevel: res.competencyLevel,
          competencies: res.competenciesDemonstrated,
          evidenceNote: res.strengths,
          recommendation: res.recommendation,
        });
        setSavedPerfMsg('Result recorded in My Progress.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
          AI Assessment &amp; Marking Assistant
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Submit a learner’s structured or mathematical answer for supportive CBC marking, misconception detection, and competency evidence tracking.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleEvaluate}
          className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Class</label>
              <input
                type="text"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Max Marks</label>
              <input
                type="number"
                min={1}
                max={100}
                value={maxScore}
                onChange={(e) => setMaxScore(Math.max(1, Math.min(100, Number(e.target.value) || 10)))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Topic</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Feedback Language</label>
              <AppSelect
                label="Feedback Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="English">English</option>
                <option value="Luganda">English + Luganda</option>
                <option value="Kiswahili">English + Kiswahili</option>
              </AppSelect>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Question / Scenario Task
              </label>
              {onOpenAnsweringCoach && !isMathOrLanguageSubject(subject) && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenAnsweringCoach({
                      subject,
                      classLevel,
                      topic,
                      question: questionText,
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline"
                >
                  <PenTool className="h-3 w-3" />
                  <span>Open in Answering Coach</span>
                </button>
              )}
            </div>
            <textarea
              rows={3}
              required
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Student’s Answer &amp; Working
            </label>
            <textarea
              rows={5}
              required
              value={studentAnswer}
              onChange={(e) => setStudentAnswer(e.target.value)}
              placeholder="Write or paste the learner's response including calculation steps..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{loading ? 'Marking response...' : 'Mark Answer & Track Competency'}</span>
          </button>

          {!user && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="text-[#0d6a45] dark:text-emerald-400 underline"
              >
                Sign in with Google
              </button>{' '}
              to automatically save marked results to My Progress.
            </p>
          )}
        </form>

        <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 min-h-[380px]">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {!evaluation ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-14 space-y-2">
              <p className="text-base font-semibold text-[#0b1d36] dark:text-white">
                Evaluation report appears here
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                Beyond numeric marks, the AI documents practical reasoning, misconceptions to address, and recommended next practice.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Competency Level</p>
                  <p className="text-xl font-bold text-[#0b1d36] dark:text-white">
                    {evaluation.competencyLevel}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Score</p>
                  <p className="text-2xl font-bold tabular-nums text-[#0d6a45] dark:text-emerald-400">
                    {evaluation.score} / {evaluation.maxScore}
                  </p>
                </div>
              </div>

              {savedPerfMsg && (
                <p className="text-xs text-[#0d6a45] dark:text-emerald-400 font-medium">
                  {savedPerfMsg}
                </p>
              )}

              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Strengths Demonstrated
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">{evaluation.strengths}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Misconceptions / Errors to Fix
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">{evaluation.misconceptions}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Detailed Teacher Feedback
                  </p>
                  <MathMarkdown content={evaluation.feedback} />
                </div>
                {evaluation.competenciesDemonstrated.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Competencies Observed
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {evaluation.competenciesDemonstrated.join(' · ')}
                    </p>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 mb-1">
                    Recommended Next Step
                  </p>
                  <p className="text-slate-700 dark:text-slate-200">{evaluation.recommendation}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Saved Question Sets */}
      {user && savedSets.length > 0 && (
        <section className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-6">
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Saved Question Sets
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedSets.map((set) => (
              <div
                key={set.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {set.classLevel} · {set.subject} · {set.difficulty} · {set.totalMarks} marks
                  </p>
                  <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">{set.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Suggested practice — not an official UNEB paper
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAssessmentSet(set.id);
                    setSavedSets((prev) => prev.filter((x) => x.id !== set.id));
                  }}
                  aria-label="Delete saved assessment"
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
