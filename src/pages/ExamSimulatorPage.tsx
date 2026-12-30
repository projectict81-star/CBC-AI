import { useEffect, useRef, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import {
  callExamSimGenerateApi,
  callExamSimGradeApi,
  type GeneratedExamPaper,
  type GradedExamResult,
} from '../lib/unebApi';
import {
  saveExamAttempt,
  saveMistakeEntry,
  savePerformanceRecord,
} from '../lib/db';
import {
  enqueueSyncOp,
  readOffline,
  removeOffline,
  useOnlineStatus,
  writeOffline,
} from '../lib/offlineStore';

const CLASSES = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
const SUBJECTS = [
  'Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Geography',
  'History & Political Education',
  'English Language',
  'Literature in English',
  'Christian Religious Education',
  'Islamic Religious Education',
  'Entrepreneurship',
  'Agriculture',
  'Technology and Design',
  'ICT',
  'Economics',
];

type SimPhase = 'setup' | 'instructions' | 'active' | 'results';

interface SavedDraft {
  paper: GeneratedExamPaper;
  answers: Record<number, string>;
  remainingSec: number;
  durationMinutes: number;
  classLevel: string;
  subject: string;
  topic: string;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function ExamSimulatorPage({
  onOpenStudyHub,
}: {
  onOpenStudyHub?: (tab: 'mistakes' | 'flashcards') => void;
}) {
  const { user, profile } = useAuth();
  const { online } = useOnlineStatus();

  const [phase, setPhase] = useState<SimPhase>('setup');
  const [classLevel, setClassLevel] = useState<string>(profile?.classLevel || 'S4');
  const [subject, setSubject] = useState('Biology');
  const [topic, setTopic] = useState('Nutrition & Enzymes');
  const [examType, setExamType] = useState<'Full Paper' | 'Topic Exam'>('Topic Exam');
  const [difficulty, setDifficulty] = useState<'Foundational' | 'Standard CBC' | 'Challenging'>('Standard CBC');
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [questionCount, setQuestionCount] = useState(4);

  const [paper, setPaper] = useState<GeneratedExamPaper | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [result, setResult] = useState<GradedExamResult | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedDraftExists, setSavedDraftExists] = useState<boolean>(() =>
    Boolean(readOffline<SavedDraft | null>('exam_draft', null))
  );

  const autoSubmittedRef = useRef(false);

  // Auto-save active draft locally
  useEffect(() => {
    if (phase === 'active' && paper) {
      writeOffline<SavedDraft>('exam_draft', {
        paper,
        answers,
        remainingSec,
        durationMinutes,
        classLevel,
        subject,
        topic,
      });
    }
  }, [phase, paper, answers, remainingSec, durationMinutes, classLevel, subject, topic]);

  // Countdown timer with automatic submit on expiry
  useEffect(() => {
    if (phase !== 'active') return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            setTimedOut(true);
            void submitExam(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  function resumeSavedDraft() {
    const draft = readOffline<SavedDraft | null>('exam_draft', null);
    if (!draft) return;
    setPaper(draft.paper);
    setAnswers(draft.answers || {});
    setRemainingSec(Math.max(30, draft.remainingSec || 300));
    setDurationMinutes(draft.durationMinutes || 20);
    setClassLevel(draft.classLevel || 'S4');
    setSubject(draft.subject || 'Biology');
    setTopic(draft.topic || 'Mixed');
    autoSubmittedRef.current = false;
    setTimedOut(false);
    setPhase('active');
  }

  async function generatePaper() {
    if (generating) return;
    if (!online) {
      setError('You are offline. Resume a saved exam draft or connect to generate a new paper.');
      return;
    }
    setGenerating(true);
    setError(null);
    setResult(null);
    try {
      const edLevel = ['S5', 'S6'].includes(classLevel) ? 'Upper Secondary' : 'Lower Secondary';
      const res = await callExamSimGenerateApi({
        classLevel,
        educationLevel: edLevel,
        subject,
        topic: examType === 'Full Paper' ? 'Mixed Syllabus' : topic.trim() || 'Core Topics',
        examType,
        difficulty,
        durationMinutes,
        questionCount,
      });
      setPaper(res.paper);
      setAnswers({});
      setRemainingSec(durationMinutes * 60);
      autoSubmittedRef.current = false;
      setTimedOut(false);
      setPhase('instructions');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate examination paper.');
    } finally {
      setGenerating(false);
    }
  }

  async function submitExam(isTimeout = false) {
    if (!paper || grading) return;
    setGrading(true);
    setError(null);
    try {
      const payloadItems = paper.items.map((item) => ({
        number: item.number,
        questionText: item.questionText,
        marks: item.marks,
        expectedGuide: item.expectedGuide,
        studentAnswer: answers[item.number] || '',
      }));
      const res = await callExamSimGradeApi({
        title: paper.title,
        classLevel,
        subject,
        topic: examType === 'Full Paper' ? 'Mixed Syllabus' : topic,
        items: payloadItems,
      });
      setResult(res.result);
      setPhase('results');
      removeOffline('exam_draft');
      setSavedDraftExists(false);

      // Persist real attempt + auto-save weak/wrong items to Mistake Notebook
      const pct = Math.round(res.result.percentage || 0);
      const compLevel: 'Beginning' | 'Developing' | 'Proficient' | 'Exemplary' =
        pct >= 80 ? 'Exemplary' : pct >= 65 ? 'Proficient' : pct >= 45 ? 'Developing' : 'Beginning';

      if (user && online) {
        await saveExamAttempt(user.uid, {
          title: paper.title,
          classLevel,
          subject,
          topic: examType === 'Full Paper' ? 'Mixed Syllabus' : topic,
          durationMinutes,
          totalMarks: res.result.totalMarks || paper.totalMarks,
          estimatedScore: res.result.estimatedScore,
          percentage: pct,
          isEstimate: true,
          status: isTimeout ? 'timed_out' : 'completed',
          reviewSummary: res.result.reviewSummary,
          weakAreas: res.result.weakAreas,
          answers: res.result.itemResults.map((ir) => {
            const orig = paper.items.find((x) => x.number === ir.number);
            return {
              questionNumber: ir.number,
              questionText: orig?.questionText || '',
              studentAnswer: answers[ir.number] || '',
              marks: ir.marks,
              estimatedScore: ir.estimatedScore,
              feedback: ir.feedback,
              improvedAnswer: ir.improvedAnswer,
            };
          }),
        }).catch(() => {});

        await savePerformanceRecord(user.uid, {
          classLevel,
          subject,
          topic: `${paper.title} (AI Est.)`,
          activityType: 'Assessment',
          score: res.result.estimatedScore,
          maxScore: Math.max(1, res.result.totalMarks || paper.totalMarks),
          competencyLevel: compLevel,
          competencies: [],
          evidenceNote: 'Timed UNEB Exam Simulator submission (AI estimated score).',
          recommendation: res.result.revisionAdvice,
        }).catch(() => {});
      }

      // Auto-save items scoring below 70% into Mistake Notebook
      let mistakeCount = 0;
      for (const ir of res.result.itemResults) {
        if (ir.estimatedScore < ir.marks * 0.7) {
          const orig = paper.items.find((x) => x.number === ir.number);
          const mPayload = {
            classLevel,
            subject,
            topic: examType === 'Full Paper' ? orig?.section || 'Mixed' : topic,
            originalQuestion: orig?.questionText || `Question ${ir.number}`,
            studentAnswer: answers[ir.number] || '[No answer]',
            improvedAnswer: ir.improvedAnswer,
            explanation: ir.feedback,
            recommendedRevision: ir.missingPoints.join('; ') || res.result.revisionAdvice,
            mastered: false,
          };
          if (user && online) {
            await saveMistakeEntry(user.uid, mPayload).catch(() => {});
          } else {
            enqueueSyncOp({ ownerUid: user?.uid, kind: 'save_mistake', payload: mPayload });
          }
          mistakeCount += 1;
        }
      }
      if (mistakeCount > 0) {
        setNotice(`${mistakeCount} question(s) needing improvement were automatically added to your Mistake Notebook.`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} Your answers are saved locally—click Submit to retry marking.`
          : 'Could not mark submission right now. Your answers remain saved.'
      );
    } finally {
      setGrading(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
            Timed Practice · Auto-Save · AI Examiner Feedback
          </p>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-0.5">
            UNEB Examination Simulator
          </h1>
        </div>
        {phase === 'active' && (
          <div
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-mono text-sm font-bold tabular-nums border ${
              remainingSec <= 120
                ? 'bg-red-50 dark:bg-red-950/60 border-red-400 text-red-700 dark:text-red-300'
                : 'bg-[#0b1d36] text-white border-[#0b1d36]'
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>{formatTimer(remainingSec)}</span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span>{notice}</span>
          {onOpenStudyHub && (
            <button
              type="button"
              onClick={() => onOpenStudyHub('mistakes')}
              className="font-bold underline shrink-0"
            >
              Open Mistake Notebook
            </button>
          )}
        </div>
      )}

      {/* Phase 1: Setup */}
      {phase === 'setup' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          {savedDraftExists && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex items-center justify-between gap-3 text-xs">
              <span>You have an unfinished exam draft saved locally on this device.</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={resumeSavedDraft}
                  className="px-3 py-1 rounded bg-[#0b1d36] text-white font-semibold"
                >
                  Resume Exam
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeOffline('exam_draft');
                    setSavedDraftExists(false);
                  }}
                  className="text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Exam Mode</span>
              <AppSelect
                label="Exam Mode"
                value={examType}
                onChange={(e) => setExamType(e.target.value as 'Full Paper' | 'Topic Exam')}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="Topic Exam">Topic Exam</option>
                <option value="Full Paper">Mixed Full Paper</option>
              </AppSelect>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Class Level</span>
              <AppSelect
                label="Class Level"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </AppSelect>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Subject</span>
              <AppSelect
                label="Select Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </AppSelect>
            </label>
            {examType === 'Topic Exam' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Topic</span>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </label>
            )}
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Difficulty</span>
              <AppSelect
                label="Difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Foundational' | 'Standard CBC' | 'Challenging')}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="Foundational">Foundational</option>
                <option value="Standard CBC">Standard CBC</option>
                <option value="Challenging">Challenging</option>
              </AppSelect>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Duration (minutes)</span>
              <input
                type="number"
                min={10}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Math.max(10, Math.min(180, Number(e.target.value) || 20)))}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Number of Items</span>
              <AppSelect
                label="Number of Items"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value={3}>3 items (quick drill)</option>
                <option value={4}>4 items (standard)</option>
                <option value={5}>5 items</option>
                <option value={6}>6 items (extended)</option>
              </AppSelect>
            </label>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generated papers are original AI-generated practice exams aligned with CBC format. AI scores are clearly labelled as unverified estimates, never official UNEB marks.
          </p>

          <button
            type="button"
            onClick={() => void generatePaper()}
            disabled={generating}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-sm font-semibold disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{generating ? 'Building Exam Paper...' : 'Prepare Exam Paper'}</span>
          </button>
        </div>
      )}

      {/* Phase 2: Instructions */}
      {phase === 'instructions' && paper && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4 space-y-1">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{paper.disclaimer}</p>
            <h2 className="text-xl font-bold text-[#0b1d36] dark:text-white">{paper.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {classLevel} · {subject} · Time Allowed: {durationMinutes} minutes · Total Marks: {paper.totalMarks}
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Candidate Instructions</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
              {paper.instructions.map((ins, i) => (
                <li key={i}>{ins}</li>
              ))}
              <li>Your answers auto-save locally on this device as you type.</li>
              <li>When the countdown reaches 00:00, your paper submits automatically for AI Examiner feedback.</li>
            </ul>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setPhase('active')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold"
            >
              <Play className="h-4 w-4" />
              <span>Start Timer &amp; Begin</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              Change Settings
            </button>
          </div>
        </div>
      )}

      {/* Phase 3: Active Exam */}
      {phase === 'active' && paper && (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{paper.title} · {paper.items.length} items</span>
            <span className="inline-flex items-center gap-1">
              <Save className="h-3.5 w-3.5 text-[#0d6a45]" /> Auto-saving locally
            </span>
          </div>

          {paper.items.map((item) => (
            <div
              key={item.number}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{item.section} · Question {item.number} · {item.questionType} · {item.commandWord}</span>
                <span className="font-mono font-bold text-[#0b1d36] dark:text-white tabular-nums">
                  {item.marks} marks
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                {item.questionText}
              </p>

              {item.options && item.options.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {item.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [item.number]: opt }))}
                      className={`text-left p-3 rounded-lg border text-xs transition-colors ${
                        answers[item.number] === opt
                          ? 'bg-[#0d6a45] text-white border-[#0d6a45]'
                          : 'border-slate-200 dark:border-slate-700 hover:border-[#0d6a45]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={item.marks >= 6 ? 6 : 3}
                  value={answers[item.number] || ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [item.number]: e.target.value }))}
                  placeholder="Write your full structured answer here..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              )}
            </div>
          ))}

          <div className="flex justify-end gap-3 pb-6">
            <button
              type="button"
              onClick={() => void submitExam(false)}
              disabled={grading}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-sm font-semibold disabled:opacity-60"
            >
              {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{grading ? 'AI Examiner Marking...' : 'Submit Examination'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Phase 4: Results & AI Examiner Breakdown */}
      {phase === 'results' && result && paper && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Estimated Score (AI-generated practice evaluation — NOT official UNEB marks).
                {timedOut ? ' Paper was auto-submitted when time expired.' : ''}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs text-slate-500">Estimated Score</p>
                <p className="text-2xl font-bold text-[#0b1d36] dark:text-white font-mono tabular-nums mt-0.5">
                  {result.estimatedScore} / {result.totalMarks || paper.totalMarks}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Percentage (Est.)</p>
                <p className="text-2xl font-bold text-[#0d6a45] dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                  {Math.round(result.percentage)}%
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-xs text-slate-500">Weak Areas Detected</p>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200 mt-1">
                  {result.weakAreas.length > 0 ? result.weakAreas.join(' · ') : 'None flagged'}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200">{result.reviewSummary}</p>
            <p className="text-xs text-[#0d6a45] dark:text-emerald-400 font-medium">
              Revision Advice: {result.revisionAdvice}
            </p>
          </div>

          {result.itemResults.map((ir) => {
            const orig = paper.items.find((x) => x.number === ir.number);
            return (
              <div
                key={ir.number}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-[#0b1d36] dark:text-white">
                    Question {ir.number}
                  </p>
                  <span className="text-xs font-mono font-bold tabular-nums text-[#0d6a45] dark:text-emerald-400">
                    Est. {ir.estimatedScore} / {ir.marks}
                  </span>
                </div>
                {orig && <p className="text-xs text-slate-500 dark:text-slate-400">{orig.questionText}</p>}
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 text-xs">
                  <span className="font-semibold">Your Answer: </span>
                  {answers[ir.number] || <em>No answer provided</em>}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {ir.correctPoints.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct Points
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5">{ir.correctPoints.map((p, i) => <li key={i}>{p}</li>)}</ul>
                    </div>
                  )}
                  {ir.missingPoints.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-bold text-amber-700 dark:text-amber-400">Missing Points</p>
                      <ul className="list-disc pl-4 space-y-0.5">{ir.missingPoints.map((p, i) => <li key={i}>{p}</li>)}</ul>
                    </div>
                  )}
                </div>
                {ir.irrelevantOrRepeated.length > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <strong>Irrelevant / Repeated:</strong> {ir.irrelevantOrRepeated.join('; ')}
                  </p>
                )}
                <div className="rounded-lg border-l-4 border-[#0d6a45] bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1">
                  <p className="font-bold">Improved Exam-Style Answer</p>
                  <p className="text-slate-700 dark:text-slate-200">{ir.improvedAnswer}</p>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{ir.feedback}</p>
              </div>
            );
          })}

          <div className="flex flex-wrap gap-3 pb-6">
            <button
              type="button"
              onClick={() => {
                setPhase('setup');
                setPaper(null);
                setResult(null);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0b1d36] text-white text-sm font-semibold"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Take Another Exam</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
