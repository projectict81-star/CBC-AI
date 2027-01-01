import { useEffect, useMemo, useRef, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { MathMarkdown } from '../components/MathMarkdown';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { ApiError } from '../lib/api';
import {
  callExamSimGenerateApi,
  callExamSimGradeApi,
  type GeneratedExamPaper,
  type GradedExamResult,
} from '../lib/unebApi';
import {
  isLikelyStaticHost,
  isStaticHost405,
} from '../shared/apiBase';
import {
  buildOfflinePracticePaper,
  gradePaperLocally,
} from '../shared/offlineExamBank';
import {
  recordLearningInteraction,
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
import {
  countTotalSubquestions,
  getSubquestionKey,
  getSubjectItemBlueprint,
} from '../shared/examSimulatorTypes';
import { getWeakTopicsForSubject } from '../shared/learningProfile';
import { matchResearchedResources } from '../shared/educationalResources';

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

const RECENT_SCENARIOS_KEY = 'ug_cbc_recent_exam_scenarios_v1';

type SimPhase = 'setup' | 'instructions' | 'active' | 'results';

interface SavedDraft {
  version: 2;
  paper: GeneratedExamPaper;
  answers: Record<string, string>;
  remainingSec: number;
  durationMinutes: number;
  classLevel: string;
  subject: string;
  topic: string;
  activeItemIdx: number;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function readRecentScenarios(subject: string): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SCENARIOS_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, string[]>;
    return Array.isArray(map[subject]) ? map[subject].slice(0, 10) : [];
  } catch {
    return [];
  }
}

function saveRecentScenarios(subject: string, titles: string[]): void {
  try {
    const raw = localStorage.getItem(RECENT_SCENARIOS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    const prev = Array.isArray(map[subject]) ? map[subject] : [];
    const merged = Array.from(new Set([...titles, ...prev])).slice(0, 10);
    map[subject] = merged;
    localStorage.setItem(RECENT_SCENARIOS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage issues
  }
}

function isValidCompleteDraft(raw: unknown): raw is SavedDraft {
  if (!raw || typeof raw !== 'object') return false;
  const d = raw as Record<string, any>;
  return (
    d.version === 2 &&
    d.paper &&
    Array.isArray(d.paper.items) &&
    d.paper.items.length > 0 &&
    Array.isArray(d.paper.items[0].subquestions)
  );
}

export function ExamSimulatorPage({
  seedExam,
  onClearSeed,
  onOpenStudyHub,
  onOpenTutor,
}: {
  seedExam?: { classLevel: string; subject: string; topic: string } | null;
  onClearSeed?: () => void;
  onOpenStudyHub?: (tab: 'mistakes' | 'flashcards') => void;
  onOpenTutor?: (ctx: { classLevel: string; subject: string; topic: string; mode?: string }) => void;
}) {
  const { user, profile, learningProfile, setLearningProfileState, researchedResources } = useAuth();
  const { online } = useOnlineStatus();

  const [phase, setPhase] = useState<SimPhase>('setup');
  const [classLevel, setClassLevel] = useState<string>(profile?.classLevel || 'S4');
  const [subject, setSubject] = useState('Biology');
  const [topic, setTopic] = useState('Nutrition & Enzymes');
  const [examType, setExamType] = useState<'Full Paper' | 'Topic Exam'>('Topic Exam');
  const [difficulty, setDifficulty] = useState<'Foundational' | 'Standard CBC' | 'Challenging'>('Standard CBC');
  const [itemCount, setItemCount] = useState(2);
  const [durationMinutes, setDurationMinutes] = useState(40);

  const [paper, setPaper] = useState<GeneratedExamPaper | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [activeItemIdx, setActiveItemIdx] = useState(0);
  const [showAllItems, setShowAllItems] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [result, setResult] = useState<GradedExamResult | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLocalPaper, setIsLocalPaper] = useState(false);
  const [savedDraftExists, setSavedDraftExists] = useState<boolean>(() =>
    isValidCompleteDraft(readOffline<unknown>('exam_draft', null))
  );

  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    if (seedExam) {
      if (CLASSES.includes(seedExam.classLevel)) setClassLevel(seedExam.classLevel);
      if (seedExam.subject) {
        const matchSubj = SUBJECTS.find(
          (s) =>
            s.toLowerCase() === seedExam.subject.toLowerCase() ||
            s.toLowerCase().includes(seedExam.subject.toLowerCase()) ||
            seedExam.subject.toLowerCase().includes(s.toLowerCase())
        );
        if (matchSubj) setSubject(matchSubj);
      }
      if (seedExam.topic) {
        setTopic(seedExam.topic);
        setExamType('Topic Exam');
      }
      setPhase('setup');
      onClearSeed?.();
    }
  }, [seedExam, onClearSeed]);

  const blueprint = useMemo(() => getSubjectItemBlueprint(subject), [subject]);
  const weakTopics = useMemo(
    () => getWeakTopicsForSubject(learningProfile, subject),
    [learningProfile, subject]
  );
  const matchedResources = useMemo(
    () =>
      matchResearchedResources(researchedResources, {
        subject,
        classLevel,
        topic,
      }),
    [researchedResources, subject, classLevel, topic]
  );

  // Auto-save active complete-item draft locally
  useEffect(() => {
    if (phase === 'active' && paper) {
      writeOffline<SavedDraft>('exam_draft', {
        version: 2,
        paper,
        answers,
        remainingSec,
        durationMinutes,
        classLevel,
        subject,
        topic,
        activeItemIdx,
      });
    }
  }, [phase, paper, answers, remainingSec, durationMinutes, classLevel, subject, topic, activeItemIdx]);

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
    const raw = readOffline<unknown>('exam_draft', null);
    if (!isValidCompleteDraft(raw)) {
      removeOffline('exam_draft');
      setSavedDraftExists(false);
      return;
    }
    setPaper(raw.paper);
    setAnswers(raw.answers || {});
    setActiveItemIdx(Math.min(raw.activeItemIdx || 0, raw.paper.items.length - 1));
    setRemainingSec(Math.max(30, raw.remainingSec || 300));
    setDurationMinutes(raw.durationMinutes || 40);
    setClassLevel(raw.classLevel || 'S4');
    setSubject(raw.subject || 'Biology');
    setTopic(raw.topic || 'Mixed');
    autoSubmittedRef.current = false;
    setTimedOut(false);
    setPhase('active');
  }

  function openOfflinePaper(infoMessage: string) {
    const edLevel = ['S5', 'S6'].includes(classLevel) ? 'Upper Secondary' : 'Lower Secondary';
    const offlinePaper = buildOfflinePracticePaper({
      classLevel,
      educationLevel: edLevel,
      subject,
      topic: examType === 'Full Paper' ? 'Core Syllabus' : topic.trim() || 'Core Topics',
      durationMinutes,
      itemCount,
    });
    setPaper(offlinePaper);
    setIsLocalPaper(true);
    setAnswers({});
    setActiveItemIdx(0);
    setShowAllItems(false);
    setRemainingSec(durationMinutes * 60);
    autoSubmittedRef.current = false;
    setTimedOut(false);
    setError(null);
    setNotice(infoMessage);
    setPhase('instructions');
  }

  async function generatePaper() {
    if (generating) return;
    setError(null);
    setNotice(null);
    setResult(null);

    if (!online || isLikelyStaticHost()) {
      openOfflinePaper(
        !online
          ? 'You are offline, so a built-in CBC practice exam was opened right in your browser.'
          : 'Built-in CBC practice exam mode is active on GitHub Pages (static hosting cannot run live AI servers). Take the timed exam and check your answers below!'
      );
      return;
    }

    setGenerating(true);
    try {
      const edLevel = ['S5', 'S6'].includes(classLevel) ? 'Upper Secondary' : 'Lower Secondary';
      const previousScenarios = readRecentScenarios(subject);
      const res = await callExamSimGenerateApi({
        classLevel,
        educationLevel: edLevel,
        subject,
        topic: examType === 'Full Paper' ? 'Mixed Syllabus' : topic.trim() || 'Core Topics',
        examType,
        difficulty,
        durationMinutes,
        itemCount,
        weakTopics: examType === 'Full Paper' ? weakTopics : [],
        previousScenarios,
        researchedResources: matchedResources,
      });
      setPaper(res.paper);
      setIsLocalPaper(false);
      saveRecentScenarios(
        subject,
        res.paper.items.map((it) => it.scenarioTitle)
      );
      setAnswers({});
      setActiveItemIdx(0);
      setShowAllItems(false);
      setRemainingSec(durationMinutes * 60);
      autoSubmittedRef.current = false;
      setTimedOut(false);
      setPhase('instructions');
    } catch (err) {
      if (err instanceof ApiError && (isStaticHost405(err.status) || err.status === 0)) {
        openOfflinePaper(
          'Built-in CBC practice exam opened because the live AI server is unavailable here. Take the timed exam and get instant rubric feedback!'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Could not generate examination paper.');
      }
    } finally {
      setGenerating(false);
    }
  }

  const totalSubquestions = paper ? countTotalSubquestions(paper) : 0;
  const answeredSubquestions = useMemo(() => {
    if (!paper) return 0;
    let count = 0;
    for (const item of paper.items) {
      for (const sq of item.subquestions) {
        if ((answers[getSubquestionKey(item.itemNumber, sq.label)] || '').trim().length > 0) {
          count += 1;
        }
      }
    }
    return count;
  }, [paper, answers]);

  async function submitExam(isTimeout = false) {
    if (!paper || grading) return;
    setConfirmSubmitOpen(false);
    setGrading(true);
    setError(null);
    try {
      const payloadItems = paper.items.map((item) => ({
        itemNumber: item.itemNumber,
        section: item.section,
        scenarioTitle: item.scenarioTitle,
        scenarioText: item.scenarioText,
        supportMaterial: item.supportMaterial || '',
        topic: item.topic,
        totalMarks: item.totalMarks,
        subquestions: item.subquestions.map((sq) => ({
          label: sq.label,
          prompt: sq.prompt,
          commandWord: sq.commandWord,
          marks: sq.marks,
          expectedGuide: sq.expectedGuide,
          studentAnswer: answers[getSubquestionKey(item.itemNumber, sq.label)] || '',
        })),
      }));

      let gradedResult: GradedExamResult;
      if (isLocalPaper || !online || isLikelyStaticHost() || paper.paperId.startsWith('offline_paper_')) {
        gradedResult = gradePaperLocally(paper, answers);
      } else {
        try {
          const res = await callExamSimGradeApi({
            title: paper.title,
            classLevel,
            subject,
            topic: examType === 'Full Paper' ? 'Mixed Syllabus' : topic,
            items: payloadItems,
          });
          gradedResult = res.result;
        } catch (gradeErr) {
          if (gradeErr instanceof ApiError && (isStaticHost405(gradeErr.status) || gradeErr.status === 0)) {
            gradedResult = gradePaperLocally(paper, answers);
          } else {
            throw gradeErr;
          }
        }
      }
      const res = { result: gradedResult };
      setResult(res.result);
      setPhase('results');
      removeOffline('exam_draft');
      setSavedDraftExists(false);

      const pct = Math.round(res.result.percentage || 0);
      const compLevel: 'Beginning' | 'Developing' | 'Proficient' | 'Exemplary' =
        pct >= 80 ? 'Exemplary' : pct >= 65 ? 'Proficient' : pct >= 45 ? 'Developing' : 'Beginning';

      // Flatten subquestions cleanly into existing examAttempts schema
      const flattenedAnswers = res.result.itemResults.flatMap((ir, itemIdx) =>
        ir.subquestionResults.map((sqRes, sqIdx) => {
          const origItem = paper.items.find((x) => x.itemNumber === ir.itemNumber);
          const origSub = origItem?.subquestions.find((s) => s.label === sqRes.label);
          return {
            questionNumber: itemIdx * 10 + sqIdx + 1,
            questionText: `${ir.itemNumber} (${sqRes.label}): ${origSub?.prompt || ''}`.slice(0, 600),
            studentAnswer: answers[getSubquestionKey(ir.itemNumber, sqRes.label)] || '',
            marks: sqRes.marks,
            estimatedScore: sqRes.estimatedScore,
            feedback: sqRes.feedback,
            improvedAnswer: sqRes.workedModelAnswer,
          };
        })
      ).slice(0, 40);

      if (user && online) {
        await saveExamAttempt(user.uid, {
          title: paper.title,
          classLevel,
          subject,
          topic: examType === 'Full Paper' ? 'Mixed Syllabus' : topic,
          durationMinutes,
          totalMarks: res.result.totalMarks || paper.totalMarks,
          estimatedScore: res.result.totalEstimatedScore,
          percentage: pct,
          isEstimate: true,
          status: isTimeout ? 'timed_out' : 'completed',
          reviewSummary: res.result.overallSummary,
          weakAreas: res.result.weakTopics,
          answers: flattenedAnswers,
        }).catch(() => {});

        await savePerformanceRecord(user.uid, {
          classLevel,
          subject,
          topic: `${paper.title} (AI Est.)`,
          activityType: 'Assessment',
          score: res.result.totalEstimatedScore,
          maxScore: Math.max(1, res.result.totalMarks || paper.totalMarks),
          competencyLevel: compLevel,
          competencies: [],
          evidenceNote: 'Complete-item UNEB Exam Simulator submission (AI estimated marks).',
          recommendation: res.result.revisionRecommendations.join(' '),
        }).catch(() => {});
      }

      // Feed subquestions below 70% into Mistake Notebook AND update Student Learning Profile
      let mistakeCount = 0;
      let nextLearningProfile = learningProfile;
      for (const ir of res.result.itemResults) {
        let itemCorrectSubs = 0;
        let itemWeakSubs = 0;
        let firstMistake = '';

        for (const sqRes of ir.subquestionResults) {
          if (sqRes.estimatedScore >= sqRes.marks * 0.7) {
            itemCorrectSubs += 1;
          } else {
            itemWeakSubs += 1;
            if (!firstMistake && sqRes.mistakeExplanation) {
              firstMistake = `(${sqRes.label}) ${sqRes.mistakeExplanation}`;
            }
            const origItem = paper.items.find((x) => x.itemNumber === ir.itemNumber);
            const origSub = origItem?.subquestions.find((s) => s.label === sqRes.label);
            const mPayload = {
              classLevel,
              subject,
              topic: ir.topic || topic,
              originalQuestion: `${ir.itemNumber} — ${ir.scenarioTitle} (${sqRes.label}): ${origSub?.prompt || ''}`.slice(0, 1200),
              studentAnswer: answers[getSubquestionKey(ir.itemNumber, sqRes.label)] || '[Blank]',
              improvedAnswer: sqRes.workedModelAnswer,
              explanation: sqRes.mistakeExplanation || sqRes.feedback,
              recommendedRevision:
                sqRes.missingPoints.join('; ') || res.result.revisionRecommendations[0] || 'Review this subtopic.',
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

        if (user) {
          const itemOutcome: 'understood' | 'needs_support' | 'mistake' =
            ir.estimatedScore >= ir.totalMarks * 0.7 ? 'understood' : 'mistake';
          nextLearningProfile = await recordLearningInteraction(user.uid, nextLearningProfile, {
            classLevel,
            subject,
            topic: ir.topic || topic,
            outcome: itemOutcome,
            mistakeNote: firstMistake || undefined,
            correctDelta: itemCorrectSubs,
            incorrectDelta: itemWeakSubs,
          }).catch(() => nextLearningProfile);
        }
      }
      if (nextLearningProfile) {
        setLearningProfileState(nextLearningProfile);
      }

      if (mistakeCount > 0) {
        setNotice(
          `${mistakeCount} subquestion(s) needing improvement were saved to your Mistake Notebook and added to your Learning Profile.`
        );
      } else {
        setNotice('Great effort! Your Learning Profile has been updated with this completed exam.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} Your answers remain saved locally — click Submit Examination to retry marking.`
          : 'Could not mark submission right now. Your answers remain saved.'
      );
    } finally {
      setGrading(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
            Complete Scenario Items · Subquestion Marking · Auto-Save
          </p>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-0.5">
            UNEB Examination Simulator
          </h1>
        </div>
        {phase === 'active' && (
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums hidden sm:inline">
              {answeredSubquestions}/{totalSubquestions} answered
            </span>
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
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-3">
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
          {isLikelyStaticHost() && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-950 dark:text-amber-100">
              Built-in CBC practice exam mode is active on GitHub Pages. Click Generate Examination Paper below to launch a timed practice exam with instant local rubric feedback — no backend errors.
            </div>
          )}
          {savedDraftExists && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>You have an unfinished complete-item exam draft saved locally on this device.</span>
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
                <option value="Topic Exam">Focused Topic Paper</option>
                <option value="Full Paper">Mixed Full Paper (Weak-Topic Aware)</option>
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
                onChange={(e) => {
                  const nextSubj = e.target.value;
                  setSubject(nextSubj);
                  const bp = getSubjectItemBlueprint(nextSubj);
                  setDurationMinutes(Math.min(180, bp.defaultDurationPerItemMinutes * itemCount));
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </AppSelect>
            </label>
            {examType === 'Topic Exam' && (
              <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Focus Topic</span>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Quadratic equations, Acids & bases"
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
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Complete Items</span>
              <AppSelect
                label="Complete Items"
                value={itemCount}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setItemCount(n);
                  setDurationMinutes(Math.min(180, blueprint.defaultDurationPerItemMinutes * n));
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value={1}>1 complete item (quick practice)</option>
                <option value={2}>2 complete items (standard paper)</option>
                <option value={3}>3 complete items (extended)</option>
                <option value={4}>4 complete items (full mock)</option>
              </AppSelect>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Duration (minutes)</span>
              <input
                type="number"
                min={15}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Math.max(15, Math.min(180, Number(e.target.value) || 40)))}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
          </div>

          {/* Weak Topics from Learning Profile */}
          {weakTopics.length > 0 && (
            <div className="rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Suggested weak topics from your Learning Profile (tap to focus):
              </p>
              <div className="flex flex-wrap gap-2">
                {weakTopics.map((wt) => (
                  <button
                    key={wt}
                    type="button"
                    onClick={() => {
                      setTopic(wt);
                      setExamType('Topic Exam');
                    }}
                    className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                  >
                    {wt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Blueprint preview & matched teacher resources */}
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-[#0b1d36] dark:text-white flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#0d6a45] dark:text-emerald-400" />
              <span>Format: {blueprint.paperStyle}</span>
            </p>
            <p>
              Each complete item contains a rich Ugandan real-life scenario, source, or data table followed by <strong>3–4 logically connected subquestions (a), (b), (c), (d)</strong> — marked individually after submission.
            </p>
            {matchedResources.length > 0 && (
              <p className="text-[#0d6a45] dark:text-emerald-400 font-medium pt-0.5">
                {matchedResources.length} approved supplementary teacher lesson(s) will inform this practice paper.
              </p>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generated papers are original <strong>AI-generated practice examinations — NOT official UNEB past papers</strong>. AI scores are estimated marks for learning feedback.
          </p>

          <button
            type="button"
            onClick={() => void generatePaper()}
            disabled={generating}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-sm font-semibold disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{generating ? 'Composing Complete Exam Items...' : 'Prepare Exam Paper'}</span>
          </button>
        </div>
      )}

      {/* Phase 2: Authentic Examination Cover Sheet & Instructions */}
      {phase === 'instructions' && paper && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="border-b-2 border-[#0b1d36] dark:border-slate-600 pb-4 space-y-1.5">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">{paper.disclaimer}</p>
            <h2 className="text-xl font-bold text-[#0b1d36] dark:text-white">{paper.title}</h2>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 font-medium">
              <span>Class: {classLevel}</span>
              <span>Subject: {subject}</span>
              <span>Duration: {durationMinutes} minutes</span>
              <span>Items: {paper.items.length} ({countTotalSubquestions(paper)} subquestions)</span>
              <span>Total Marks: {paper.totalMarks}</span>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Instructions to Candidates
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
              {paper.instructions.map((ins, i) => (
                <li key={i}>{ins}</li>
              ))}
              <li>Your answers auto-save locally on this device as you work.</li>
              <li>When the timer reaches 00:00, your script submits automatically for per-subquestion marking.</li>
            </ul>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPhase('active')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236]"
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

      {/* Phase 3: Active Complete-Item Examination */}
      {phase === 'active' && paper && (
        <div className="space-y-5">
          {/* Item Navigation Bar */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {paper.items.map((item, idx) => {
                const doneCount = item.subquestions.filter(
                  (sq) => (answers[getSubquestionKey(item.itemNumber, sq.label)] || '').trim().length > 0
                ).length;
                const active = !showAllItems && activeItemIdx === idx;
                return (
                  <button
                    key={item.itemNumber}
                    type="button"
                    onClick={() => {
                      setShowAllItems(false);
                      setActiveItemIdx(idx);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#0b1d36] text-white'
                        : doneCount === item.subquestions.length
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {item.itemNumber} ({doneCount}/{item.subquestions.length})
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowAllItems((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                  showAllItems
                    ? 'border-[#0d6a45] text-[#0d6a45] dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {showAllItems ? 'Single Item View' : 'View All'}
              </button>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Save className="h-3.5 w-3.5 text-[#0d6a45]" /> Auto-saved locally
            </span>
          </div>

          {/* Complete Item Card(s) */}
          {(showAllItems ? paper.items : [paper.items[activeItemIdx]]).map((item) => (
            <article
              key={item.itemNumber}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
            >
              <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0d6a45] dark:text-emerald-400">
                    {item.section} · {item.itemNumber} · {item.topic}
                  </p>
                  <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white mt-0.5">
                    {item.scenarioTitle}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Competency: {item.competencyFocus}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-[#0b1d36] dark:text-white bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-md tabular-nums shrink-0">
                  {item.totalMarks} marks total
                </span>
              </div>

              {/* Substantial Scenario Context */}
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Scenario</p>
                <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                  <MathMarkdown content={item.scenarioText} />
                </div>
                {item.supportMaterial && item.supportMaterial.trim() && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                      Supporting Data / Source Material
                    </p>
                    <div className="text-xs text-slate-800 dark:text-slate-100">
                      <MathMarkdown content={item.supportMaterial} />
                    </div>
                  </div>
                )}
              </div>

              {/* Connected Subquestions */}
              <div className="space-y-5">
                {item.subquestions.map((sq) => {
                  const key = getSubquestionKey(item.itemNumber, sq.label);
                  return (
                    <div
                      key={key}
                      className="rounded-lg border border-slate-200 dark:border-slate-700/80 p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-start gap-2">
                          <span className="font-bold text-[#0b1d36] dark:text-emerald-400 shrink-0">
                            ({sq.label})
                          </span>
                          <div className="min-w-0">
                            <MathMarkdown content={sq.prompt} />
                          </div>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#0b1d36] dark:text-white whitespace-nowrap shrink-0 tabular-nums">
                          [{sq.marks} {sq.marks === 1 ? 'mark' : 'marks'}]
                        </span>
                      </div>
                      <textarea
                        rows={sq.marks >= 5 ? 5 : 3}
                        value={answers[key] || ''}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder={`Write your complete response for (${sq.label}) — show working and units where applicable...`}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0d6a45] focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </article>
          ))}

          {/* Navigation & Submit Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-6">
            <div className="flex items-center gap-2">
              {!showAllItems && activeItemIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveItemIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous Item
                </button>
              )}
              {!showAllItems && activeItemIdx < paper.items.length - 1 && (
                <button
                  type="button"
                  onClick={() => setActiveItemIdx((i) => Math.min(paper.items.length - 1, i + 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-[#0b1d36] text-white text-xs font-semibold"
                >
                  Next Item <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              disabled={grading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-sm font-semibold disabled:opacity-60"
            >
              {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{grading ? 'Marking Subquestions...' : 'Submit Examination'}</span>
            </button>
          </div>
        </div>
      )}

      {/* In-app Submit Confirmation Modal (no window.confirm) */}
      {confirmSubmitOpen && paper && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">
                Submit Examination Paper?
              </h3>
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              You have answered <strong>{answeredSubquestions}</strong> of <strong>{totalSubquestions}</strong> subquestions.
              {answeredSubquestions < totalSubquestions
                ? ' Unanswered subquestions will be awarded 0 marks. Are you sure you want to finish now?'
                : ' All subquestions have responses. Submit for per-subquestion marking and model feedback?'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Keep Writing
              </button>
              <button
                type="button"
                onClick={() => void submitExam(false)}
                className="px-4 py-2 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-xs font-semibold"
              >
                Yes, Submit &amp; Mark
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Phase 4: Results & Per-Subquestion Marking Breakdown */}
      {phase === 'results' && result && paper && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {result.disclaimer}
                {timedOut ? ' Paper was auto-submitted when time expired.' : ''}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs text-slate-500">Estimated Score</p>
                <p className="text-2xl font-bold text-[#0b1d36] dark:text-white font-mono tabular-nums mt-0.5">
                  {result.totalEstimatedScore} / {result.totalMarks || paper.totalMarks}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Percentage (Est.)</p>
                <p className="text-2xl font-bold text-[#0d6a45] dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                  {Math.round(result.percentage)}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Performance Band</p>
                <p className="text-sm font-bold text-[#0b1d36] dark:text-white mt-1.5">
                  {result.overallGradeBand}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Weak Topics</p>
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mt-1">
                  {result.weakTopics.length > 0 ? result.weakTopics.join(', ') : 'None flagged'}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200">{result.overallSummary}</p>

            {result.revisionRecommendations.length > 0 && (
              <div className="space-y-1 text-xs">
                <p className="font-bold text-[#0d6a45] dark:text-emerald-400">Revision Recommendations</p>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                  {result.revisionRecommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {onOpenTutor && result.weakTopics.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                {result.weakTopics.slice(0, 3).map((wt) => (
                  <button
                    key={wt}
                    type="button"
                    onClick={() => onOpenTutor({ classLevel, subject, topic: wt, mode: 'Teach Me' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Learn "{wt}" with AI Teacher</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {result.itemResults.map((ir) => {
            const origItem = paper.items.find((x) => x.itemNumber === ir.itemNumber);
            return (
              <section
                key={ir.itemNumber}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 uppercase">{ir.itemNumber} · {ir.topic}</p>
                    <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">{ir.scenarioTitle}</h3>
                  </div>
                  <span className="text-sm font-mono font-bold tabular-nums text-[#0d6a45] dark:text-emerald-400">
                    Est. {ir.estimatedScore} / {ir.totalMarks}
                  </span>
                </div>

                {ir.itemFeedback && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">{ir.itemFeedback}</p>
                )}

                <div className="space-y-4">
                  {ir.subquestionResults.map((sqRes) => {
                    const origSub = origItem?.subquestions.find((s) => s.label === sqRes.label);
                    const studentAns = answers[getSubquestionKey(ir.itemNumber, sqRes.label)] || '';
                    return (
                      <div
                        key={sqRes.label}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            <span className="text-[#0b1d36] dark:text-emerald-400 mr-1">({sqRes.label})</span>
                            {origSub?.prompt || ''}
                          </div>
                          <span className="text-xs font-mono font-bold tabular-nums shrink-0 text-[#0b1d36] dark:text-white">
                            Est. {sqRes.estimatedScore} / {sqRes.marks}
                          </span>
                        </div>

                        <div className="rounded bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
                          <strong>Your answer:</strong> {studentAns.trim() ? studentAns : <em>Blank — no answer provided</em>}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          {sqRes.correctPoints.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Correct Points
                              </p>
                              <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                                {sqRes.correctPoints.map((p, i) => <li key={i}>{p}</li>)}
                              </ul>
                            </div>
                          )}
                          {sqRes.missingPoints.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-bold text-amber-700 dark:text-amber-400">Missing Points</p>
                              <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                                {sqRes.missingPoints.map((p, i) => <li key={i}>{p}</li>)}
                              </ul>
                            </div>
                          )}
                        </div>

                        {sqRes.mistakeExplanation && (
                          <p className="text-xs text-red-700 dark:text-red-300">
                            <strong>What to fix:</strong> {sqRes.mistakeExplanation}
                          </p>
                        )}

                        {sqRes.workedModelAnswer && (
                          <div className="rounded-lg border-l-4 border-[#0d6a45] bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1">
                            <p className="font-bold text-[#0b1d36] dark:text-white">Model Answer &amp; Working</p>
                            <MathMarkdown content={sqRes.workedModelAnswer} />
                          </div>
                        )}

                        {sqRes.feedback && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">{sqRes.feedback}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <div className="flex flex-wrap gap-3 pb-6">
            <button
              type="button"
              onClick={() => {
                setPhase('setup');
                setPaper(null);
                setResult(null);
                setNotice(null);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0b1d36] text-white text-sm font-semibold hover:bg-[#132c52]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Take Another Exam</span>
            </button>
            {onOpenTutor && (
              <button
                type="button"
                onClick={() => onOpenTutor({ classLevel, subject, topic, mode: 'Teach Me' })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold"
              >
                <BookOpen className="h-4 w-4" />
                <span>Open AI Teacher</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
