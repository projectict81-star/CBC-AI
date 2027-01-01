import { useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderKanban,
  Loader2,
  MessageCircleQuestion,
  Presentation,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { SpeakButton } from '../components/VoiceControls';
import { BoardVisualDiagram } from '../components/BoardVisualDiagram';
import { StepIllustration, inferStepVisualHint } from '../components/StepIllustration';
import { ApiError, callTutorApi } from '../lib/api';
import {
  callAoiCoachApi,
  callProjectAssistantApi,
  callTeachingBoardApi,
  type TeachingBoardLesson,
  type TeachingBoardStyle,
} from '../lib/unebApi';
import {
  BOARD_LESSON_PRESETS,
  COMMON_CBC_SUBJECTS,
  TEACHING_BOARD_STYLES,
  answerBoardQuestionLocally,
  buildFallbackBoardLesson,
  suggestGoalForLesson,
} from '../shared/teachingBoardTypes';
import {
  STATIC_HOST_405_MESSAGE,
  isLikelyStaticHost,
  isStaticHost405,
} from '../shared/apiBase';
import { useOnlineStatus } from '../lib/offlineStore';

type BoardTab = 'board' | 'projects' | 'aoi';

interface SavedBoardEntry {
  id: string;
  classLevel: string;
  subject: string;
  topic: string;
  lessonStyle: string;
  source: 'ai' | 'built_in';
  savedAt: string;
  lesson: TeachingBoardLesson;
}

const SAVED_BOARDS_KEY = 'ug_cbc_saved_boards_v1';

function readSavedBoards(): SavedBoardEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_BOARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function writeSavedBoards(entries: SavedBoardEntry[]): void {
  try {
    localStorage.setItem(SAVED_BOARDS_KEY, JSON.stringify(entries.slice(0, 12)));
  } catch {
    // Ignore storage errors
  }
}

export function TeachingBoardPage({
  onOpenTutor,
}: {
  onOpenTutor?: (ctx: { classLevel: string; subject: string; topic: string; mode?: string }) => void;
}) {
  const { online } = useOnlineStatus();
  const [tab, setTab] = useState<BoardTab>('board');

  // Teaching Board state
  const [tbClass, setTbClass] = useState('S1');
  const [tbSubject, setTbSubject] = useState('Physics');
  const [tbTopic, setTbTopic] = useState('Density');
  const [tbStyle, setTbStyle] = useState<TeachingBoardStyle>('Auto (Best for Topic)');
  const [tbGoal, setTbGoal] = useState(
    suggestGoalForLesson('Physics', 'Auto (Best for Topic)', 'Density')
  );
  const [tbGoalEdited, setTbGoalEdited] = useState(false);
  const [tbLesson, setTbLesson] = useState<TeachingBoardLesson | null>(null);
  const [tbLessonSource, setTbLessonSource] = useState<'ai' | 'built_in' | null>(null);
  const [tbStep, setTbStep] = useState(0);
  const [tbBusy, setTbBusy] = useState(false);
  const [boardSurface, setBoardSurface] = useState<'chalkboard' | 'clean'>('chalkboard');
  const [studentCheckAnswer, setStudentCheckAnswer] = useState('');
  const [showCheckAnswer, setShowCheckAnswer] = useState(false);
  const [savedBoards, setSavedBoards] = useState<SavedBoardEntry[]>(readSavedBoards);
  const [boardNotice, setBoardNotice] = useState<string | null>(null);

  // Ask a Question about the current lesson state
  const [qaInput, setQaInput] = useState('');
  const [qaBusy, setQaBusy] = useState(false);
  const [qaMessages, setQaMessages] = useState<
    Array<{ role: 'student' | 'teacher'; text: string; source?: 'ai' | 'local' }>
  >([]);

  // Project Assistant state
  const [pjClass, setPjClass] = useState('S4');
  const [pjSubject, setPjSubject] = useState('Agriculture');
  const [pjStage, setPjStage] = useState<
    | 'Project Instructions'
    | 'Problem & Objectives'
    | 'Action Plan'
    | 'Data Collection'
    | 'Analysis & Findings Guide'
    | 'Report Structure'
    | 'Rubric Review'
  >('Problem & Objectives');
  const [pjTitle, setPjTitle] = useState('Improving rainwater harvesting for a school vegetable garden');
  const [pjContext, setPjContext] = useState('Semi-rural secondary school in Uganda experiencing dry-spell crop loss');
  const [pjDraft, setPjDraft] = useState('');
  const [pjOutput, setPjOutput] = useState('');
  const [pjBusy, setPjBusy] = useState(false);

  // AoI Coach state
  const [aoiClass, setAoiClass] = useState('S4');
  const [aoiSubjects, setAoiSubjects] = useState('Geography, Biology, Entrepreneurship');
  const [aoiTheme, setAoiTheme] = useState('Sustainable wetland management and community livelihoods');
  const [aoiScenario, setAoiScenario] = useState('');
  const [aoiResponse, setAoiResponse] = useState('');
  const [aoiFeedback, setAoiFeedback] = useState('');
  const [aoiBusy, setAoiBusy] = useState(false);

  const [error, setError] = useState<string | null>(null);

  function updateGoalIfAuto(nextSubject: string, nextStyle: TeachingBoardStyle, nextTopic: string) {
    if (!tbGoalEdited) {
      setTbGoal(suggestGoalForLesson(nextSubject, nextStyle, nextTopic));
    }
  }

  function applyPreset(preset: (typeof BOARD_LESSON_PRESETS)[number]) {
    setTbClass(preset.classLevel);
    setTbSubject(preset.subject);
    setTbTopic(preset.topic);
    setTbStyle(preset.style);
    setTbGoal(preset.goal);
    setTbGoalEdited(false);
    setError(null);
    setBoardNotice(null);
  }

  function persistBoard(lesson: TeachingBoardLesson, source: 'ai' | 'built_in') {
    const entry: SavedBoardEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      classLevel: tbClass,
      subject: tbSubject,
      topic: tbTopic,
      lessonStyle: lesson.lessonStyle || tbStyle,
      source,
      savedAt: new Date().toISOString(),
      lesson,
    };
    const next = [entry, ...savedBoards.filter((e) => e.lesson.title !== lesson.title)].slice(0, 10);
    setSavedBoards(next);
    writeSavedBoards(next);
  }

  function openFallbackLesson(noticeText: string) {
    const fallback = buildFallbackBoardLesson(tbClass, tbSubject, tbTopic, tbStyle, tbGoal);
    setTbLesson(fallback);
    setTbLessonSource('built_in');
    setTbStep(0);
    setStudentCheckAnswer('');
    setShowCheckAnswer(false);
    setBoardNotice(noticeText);
    setQaMessages([]);
    setError(null);
  }

  async function askLessonQuestion(customQuestion?: string) {
    const question = (customQuestion ?? qaInput).trim();
    if (!question || qaBusy || !tbLesson) return;
    setQaInput('');
    const currentStep = tbLesson.steps[tbStep];
    setQaMessages((prev) => [...prev, { role: 'student', text: question }]);

    if (!online || isLikelyStaticHost() || tbLessonSource === 'built_in') {
      const localReply = answerBoardQuestionLocally({
        question,
        lesson: tbLesson,
        activeStep: currentStep,
        subject: tbSubject,
        topic: tbTopic,
      });
      setQaMessages((prev) => [...prev, { role: 'teacher', text: localReply, source: 'local' }]);
      return;
    }

    setQaBusy(true);
    try {
      const eduLevel = tbClass.startsWith('P')
        ? 'Primary'
        : tbClass === 'S5' || tbClass === 'S6'
          ? 'Upper Secondary'
          : 'Lower Secondary';
      const contextPrompt = `The student is studying "${tbLesson.title}" on the Teaching Board (currently viewing Step ${tbStep + 1}: "${currentStep?.heading || ''}" — Key Rule: "${currentStep?.formulaOrKeyRule || ''}").
Explain VERY clearly, warmly, and simply so they genuinely understand (use a short Ugandan real-life example if helpful).

Student's question: ${question}`;
      const res = await callTutorApi({
        tutorKind: 'student',
        mode: 'Explain Simply',
        educationLevel: eduLevel,
        classLevel: tbClass,
        subject: tbSubject,
        topic: tbTopic,
        language: 'English',
        message: contextPrompt,
        history: qaMessages.slice(-6).map((m) => ({
          role: m.role === 'student' ? 'user' : 'assistant',
          content: m.text,
        })),
        curriculumSnippets: [],
      });
      setQaMessages((prev) => [...prev, { role: 'teacher', text: res.text, source: 'ai' }]);
    } catch {
      const localReply = answerBoardQuestionLocally({
        question,
        lesson: tbLesson,
        activeStep: currentStep,
        subject: tbSubject,
        topic: tbTopic,
      });
      setQaMessages((prev) => [...prev, { role: 'teacher', text: localReply, source: 'local' }]);
    } finally {
      setQaBusy(false);
    }
  }

  async function buildBoardLesson() {
    if (tbBusy) return;
    setError(null);
    setBoardNotice(null);

    if (!online || isLikelyStaticHost()) {
      openFallbackLesson(
        !online
          ? 'You are offline right now, so a built-in interactive lesson guide was opened on the board.'
          : 'Built-in interactive lesson mode is active on GitHub Pages (static hosting cannot run live AI servers). Explore the diagrams and ask questions below!'
      );
      return;
    }

    setTbBusy(true);
    try {
      const res = await callTeachingBoardApi({
        classLevel: tbClass,
        subject: tbSubject,
        topic: tbTopic,
        goal: tbGoal,
        lessonStyle: tbStyle,
      });
      setTbLesson(res.lesson);
      setTbLessonSource('ai');
      setTbStep(0);
      setStudentCheckAnswer('');
      setShowCheckAnswer(false);
      setQaMessages([]);
      persistBoard(res.lesson, 'ai');
    } catch (err) {
      if (err instanceof ApiError && isStaticHost405(err.status)) {
        openFallbackLesson(STATIC_HOST_405_MESSAGE);
      } else {
        setError(err instanceof Error ? err.message : 'Could not build teaching board lesson.');
      }
    } finally {
      setTbBusy(false);
    }
  }

  function buildOfflineProjectGuide(): string {
    return `### Built-In ${pjClass} ${pjSubject} Project Guide — ${pjStage}
*(Static/offline helper — never fabricates survey numbers or field findings.)*

**Project Title:** ${pjTitle}  
**Context:** ${pjContext || 'Ugandan school / community setting'}

1. **Problem Statement:** Describe clearly what real problem exists in your school/community, who is affected, and why solving it matters.
2. **Objectives (SMART):** Write 2–3 measurable objectives starting with *To identify…*, *To design/demonstrate…*, *To evaluate…*.
3. **Action Plan:** List step-by-step activities, responsible group members, low-cost local materials, and target dates.
4. **Honest Evidence Collection:** Record only real observations, photos, measurements, or interviews you personally gather (date, sample size, tool used).
5. **Presentation & Rubric Check:** Summarise findings accurately in tables/charts, state realistic challenges encountered, and recommend sustainable improvements.${
      pjDraft.trim()
        ? `\n\n**Quick Check on Your Draft:** You provided ${pjDraft.trim().split(/\s+/).length} words. Check that every claim links to real evidence and each objective is answered in your conclusion.`
        : ''
    }`;
  }

  function buildOfflineAoiOutput(action: 'generate' | 'evaluate'): string {
    const subList = aoiSubjects.trim() || 'Geography, Biology, Entrepreneurship';
    if (action === 'generate') {
      return `### Built-In ${aoiClass} Activity of Integration (AoI) Scenario
**Integrated Subjects:** ${subList}  
**Theme:** ${aoiTheme}

**Scenario:** A local town council in Uganda reports declining crop yields, flooding after heavy rains, and rising youth unemployment around a nearby wetland area. Residents want both safe incomes and healthy water supply.

**Your Role & Task:** As a student committee representative:
1. Identify the main scientific, geographical, and economic challenges shown above.
2. Propose an integrated, low-cost community plan showing ideas from **each** listed subject.
3. Justify why your plan protects both livelihoods and the environment.

*(Built-in practice scenario — connect to the live server for custom AI-generated AoI tasks.)*`;
    }
    const words = aoiResponse.trim().split(/\s+/).filter(Boolean).length;
    return `### Built-In AoI Self-Check (Estimated Guidance — NOT an official score)
- **Length & Effort:** ${words} words submitted.
- **Understanding:** Confirm you used accurate terms from *all* subjects (${subList}).
- **Creativity & Reasoning:** Check that you explained *why* each solution works instead of just listing points.
- **Problem-Solving & Feasibility:** Ensure costs, materials, and steps fit a real Ugandan community.
- **Values & Citizenship:** Mention fairness, sustainability, safety, and teamwork.`;
  }

  async function runProjectHelper() {
    if (pjBusy) return;
    setError(null);
    setBoardNotice(null);
    if (!online || isLikelyStaticHost()) {
      setPjOutput(buildOfflineProjectGuide());
      setBoardNotice(
        !online
          ? 'Offline mode: showing built-in project planning guide.'
          : 'Built-in project guide opened on GitHub Pages.'
      );
      return;
    }
    setPjBusy(true);
    try {
      const res = await callProjectAssistantApi({
        classLevel: pjClass,
        subject: pjSubject,
        stage: pjStage,
        projectTitle: pjTitle,
        communityContext: pjContext,
        studentDraft: pjDraft,
      });
      setPjOutput(res.text);
    } catch (err) {
      if (err instanceof ApiError && (isStaticHost405(err.status) || err.status === 0)) {
        setPjOutput(buildOfflineProjectGuide());
        setBoardNotice('Built-in project guide opened because the live AI server is unavailable.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not generate project guidance.');
      }
    } finally {
      setPjBusy(false);
    }
  }

  async function runAoi(action: 'generate' | 'evaluate') {
    if (aoiBusy) return;
    setError(null);
    setBoardNotice(null);
    if (!online || isLikelyStaticHost()) {
      const out = buildOfflineAoiOutput(action);
      if (action === 'generate') setAoiScenario(out);
      else setAoiFeedback(out);
      setBoardNotice(
        !online
          ? 'Offline mode: showing built-in AoI practice guide.'
          : 'Built-in AoI practice guide opened on GitHub Pages.'
      );
      return;
    }
    setAoiBusy(true);
    try {
      const subjects = aoiSubjects.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
      const res = await callAoiCoachApi({
        action,
        classLevel: aoiClass,
        subjects: subjects.length ? subjects : ['Geography', 'Biology'],
        theme: aoiTheme,
        scenarioText: aoiScenario,
        studentResponse: aoiResponse,
      });
      if (action === 'generate') setAoiScenario(res.text);
      else setAoiFeedback(res.text);
    } catch (err) {
      if (err instanceof ApiError && (isStaticHost405(err.status) || err.status === 0)) {
        const out = buildOfflineAoiOutput(action);
        if (action === 'generate') setAoiScenario(out);
        else setAoiFeedback(out);
        setBoardNotice('Built-in AoI guide opened because the live AI server is unavailable.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not run AoI Coach.');
      }
    } finally {
      setAoiBusy(false);
    }
  }

  function deleteSavedBoard(id: string) {
    const next = savedBoards.filter((e) => e.id !== id);
    setSavedBoards(next);
    writeSavedBoards(next);
  }

  const activeStep = tbLesson?.steps[tbStep];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
          Visual Lessons for Every Subject · S3–S4 CBC Projects · Activity of Integration
        </p>
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-0.5">
          Interactive Board, Projects &amp; AoI
        </h1>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {([
          { id: 'board', label: 'Teaching Board', icon: Presentation },
          { id: 'projects', label: 'S3–S4 Project Assistant', icon: FolderKanban },
          { id: 'aoi', label: 'AoI Coach', icon: Compass },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold ${
                tab === t.id
                  ? 'bg-[#0b1d36] dark:bg-[#0d6a45] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {boardNotice && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>{boardNotice}</span>
        </div>
      )}

      {/* TAB 1: Interactive AI Teaching Board */}
      {tab === 'board' && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <AppSelect
                label="Select Class"
                value={tbClass}
                onChange={(e) => setTbClass(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {['P5', 'P6', 'P7', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </AppSelect>

              <div>
                <input
                  type="text"
                  list="cbc-subject-suggestions"
                  value={tbSubject}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTbSubject(val);
                    updateGoalIfAuto(val, tbStyle, tbTopic);
                  }}
                  placeholder="Subject (e.g., Physics, History)"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <datalist id="cbc-subject-suggestions">
                  {COMMON_CBC_SUBJECTS.map((sub) => (
                    <option key={sub} value={sub} />
                  ))}
                </datalist>
              </div>

              <input
                type="text"
                value={tbTopic}
                onChange={(e) => {
                  const val = e.target.value;
                  setTbTopic(val);
                  updateGoalIfAuto(tbSubject, tbStyle, val);
                }}
                placeholder="Topic (e.g., Density, Colonial Rule)"
                className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />

              <AppSelect
                label="Lesson Style"
                value={tbStyle}
                onChange={(e) => {
                  const nextStyle = e.target.value as TeachingBoardStyle;
                  setTbStyle(nextStyle);
                  setTbGoalEdited(false);
                  setTbGoal(suggestGoalForLesson(tbSubject, nextStyle, tbTopic));
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {TEACHING_BOARD_STYLES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </AppSelect>
            </div>

            <input
              type="text"
              value={tbGoal}
              onChange={(e) => {
                setTbGoal(e.target.value);
                setTbGoalEdited(true);
              }}
              placeholder="What should the board illustrate or solve?"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />

            {/* Quick Cross-Subject Starters */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Quick lesson presets across subjects:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {BOARD_LESSON_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-[#0d6a45] text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void buildBoardLesson()}
                disabled={tbBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-sm font-semibold disabled:opacity-60"
              >
                {tbBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{tbBusy ? 'Preparing Board...' : 'Open Lesson on Board'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openFallbackLesson(
                    'Opened built-in offline study framework. Click "Open Lesson on Board" when connected to the live AI server for a fully customised lesson.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Instant Offline Guide</span>
              </button>
            </div>
          </div>

          {tbLesson && (
            <div className="space-y-5">
              {/* Interactive Board Card */}
              <div
                className={`rounded-2xl p-5 sm:p-6 space-y-4 border transition-colors ${
                  boardSurface === 'chalkboard'
                    ? 'bg-[#0b1d36] text-white border-[#0d6a45]/40'
                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700'
                }`}
              >
                <div
                  className={`flex flex-wrap items-start justify-between gap-3 border-b pb-3 ${
                    boardSurface === 'chalkboard' ? 'border-white/15' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <p
                      className={`text-xs font-medium ${
                        boardSurface === 'chalkboard' ? 'text-emerald-300' : 'text-[#0d6a45] dark:text-emerald-400'
                      }`}
                    >
                      {tbClass} · {tbSubject} · {tbLesson.lessonStyle || tbStyle} ·{' '}
                      {tbLessonSource === 'ai' ? 'Live AI Lesson' : 'Built-In Guide'}
                    </p>
                    <h2 className="text-xl font-bold">{tbLesson.title}</h2>
                    <p
                      className={`text-xs ${
                        boardSurface === 'chalkboard' ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Outcome: {tbLesson.learningOutcome}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBoardSurface((v) => (v === 'chalkboard' ? 'clean' : 'chalkboard'))}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border ${
                        boardSurface === 'chalkboard'
                          ? 'border-white/25 text-slate-200 hover:bg-white/10'
                          : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {boardSurface === 'chalkboard' ? 'Paper View' : 'Chalkboard'}
                    </button>
                    <SpeakButton
                      text={`${activeStep?.heading || ''}. ${activeStep?.teacherExplanation || ''}`}
                      language="English"
                    />
                  </div>
                </div>

                {/* Clickable Step Navigation Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {tbLesson.steps.map((s, idx) => (
                    <button
                      key={s.stepNumber || idx}
                      type="button"
                      onClick={() => setTbStep(idx)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        tbStep === idx
                          ? 'bg-[#0d6a45] text-white'
                          : boardSurface === 'chalkboard'
                            ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {idx + 1}. {s.heading}
                    </button>
                  ))}
                </div>

                {activeStep && (
                  <div className="space-y-3 py-2">
                    <h3
                      className={`text-base font-bold ${
                        boardSurface === 'chalkboard' ? 'text-emerald-300' : 'text-[#0b1d36] dark:text-emerald-400'
                      }`}
                    >
                      Step {tbStep + 1} of {tbLesson.steps.length}: {activeStep.heading}
                    </h3>
                    <div
                      className={`rounded-xl p-4 text-sm border ${
                        boardSurface === 'chalkboard'
                          ? 'bg-white/5 border-white/10'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <MathMarkdown
                        content={activeStep.boardText}
                        inverted={boardSurface === 'chalkboard'}
                      />
                    </div>
                    <StepIllustration
                      hint={inferStepVisualHint(
                        `${tbSubject} ${tbTopic} ${tbLesson.title}`,
                        activeStep.heading,
                        activeStep.visualHint
                      )}
                      inverted={boardSurface === 'chalkboard'}
                      stepHeading={activeStep.heading}
                      keyRule={activeStep.formulaOrKeyRule}
                    />
                    {activeStep.formulaOrKeyRule && (
                      <div
                        className={`rounded-lg px-4 py-2.5 text-xs font-mono border ${
                          boardSurface === 'chalkboard'
                            ? 'bg-[#0d6a45]/30 border-emerald-400/40 text-emerald-100'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200'
                        }`}
                      >
                        Key Rule: {activeStep.formulaOrKeyRule}
                      </div>
                    )}
                    <p
                      className={`text-sm leading-relaxed ${
                        boardSurface === 'chalkboard' ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {activeStep.teacherExplanation}
                    </p>
                  </div>
                )}

                <div
                  className={`flex items-center justify-between pt-3 border-t ${
                    boardSurface === 'chalkboard' ? 'border-white/15' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    disabled={tbStep <= 0}
                    onClick={() => setTbStep((s) => Math.max(0, s - 1))}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40 ${
                      boardSurface === 'chalkboard'
                        ? 'bg-white/10 hover:bg-white/20 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={tbStep >= tbLesson.steps.length - 1}
                    onClick={() => setTbStep((s) => Math.min(tbLesson.steps.length - 1, s + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-xs font-semibold disabled:opacity-40"
                  >
                    Next Step <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Adaptive Multi-Layout Visual Renderer */}
              <BoardVisualDiagram diagram={tbLesson.diagram} />

              {/* Key Terms, Real-Life Link & Common Mistakes */}
              {(tbLesson.keyTerms?.length || tbLesson.realLifeConnection || tbLesson.commonMistakes?.length) && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {tbLesson.keyTerms && tbLesson.keyTerms.length > 0 && (
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h3 className="text-xs font-bold text-[#0b1d36] dark:text-white">Key Vocabulary</h3>
                      <dl className="space-y-1.5 text-xs">
                        {tbLesson.keyTerms.map((item, i) => (
                          <div key={i}>
                            <dt className="font-semibold text-[#0d6a45] dark:text-emerald-400">{item.term}</dt>
                            <dd className="text-slate-600 dark:text-slate-300 leading-relaxed">{item.meaning}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  {tbLesson.realLifeConnection && (
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h3 className="text-xs font-bold text-[#0b1d36] dark:text-white">Ugandan Real-Life Connection</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {tbLesson.realLifeConnection}
                      </p>
                    </div>
                  )}

                  {tbLesson.commonMistakes && tbLesson.commonMistakes.length > 0 && (
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h3 className="text-xs font-bold text-[#0b1d36] dark:text-white">Common Mistakes to Avoid</h3>
                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                        {tbLesson.commonMistakes.map((m, i) => (
                          <li key={i} className="leading-relaxed">{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Worked Example & Interactive Quick Check */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
                      {tbLesson.workedExample.title || 'Worked Example'}
                    </h3>
                    {tbLesson.workedExample.formulaUsed && (
                      <span className="text-[11px] font-mono text-[#0d6a45] dark:text-emerald-400">
                        {tbLesson.workedExample.formulaUsed}
                      </span>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed">{tbLesson.workedExample.problem}</p>
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {tbLesson.workedExample.workingSteps.map((ws, idx) => (
                      <li key={idx} className="leading-relaxed">{ws}</li>
                    ))}
                  </ol>
                  <p className="text-xs font-bold text-[#0d6a45] dark:text-emerald-400 pt-1">
                    Answer: {tbLesson.workedExample.finalAnswer}
                  </p>
                </div>

                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Interactive Quick Check</h3>
                  <p className="text-sm leading-relaxed">{tbLesson.quickCheck.question}</p>
                  <textarea
                    rows={2}
                    value={studentCheckAnswer}
                    onChange={(e) => setStudentCheckAnswer(e.target.value)}
                    placeholder="Try writing your answer first..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowCheckAnswer((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{showCheckAnswer ? 'Hide Hint & Answer' : 'Check My Answer'}</span>
                    </button>
                  </div>
                  {showCheckAnswer && (
                    <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 space-y-1.5 text-xs">
                      <p className="text-slate-700 dark:text-slate-200">
                        <strong>Hint:</strong> {tbLesson.quickCheck.answerHint}
                      </p>
                      {tbLesson.quickCheck.expectedAnswer && (
                        <p className="text-emerald-900 dark:text-emerald-200">
                          <strong>Model Answer:</strong> {tbLesson.quickCheck.expectedAnswer}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Ask a Question About This Lesson */}
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#0d6a45]/40 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageCircleQuestion className="h-5 w-5 text-[#0d6a45] dark:text-emerald-400" />
                    <div>
                      <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
                        Ask a Question About This Lesson
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Confused about any step, word, diagram, or calculation? Ask freely below.
                      </p>
                    </div>
                  </div>
                  {onOpenTutor && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTutor({
                          classLevel: tbClass,
                          subject: tbSubject,
                          topic: tbTopic,
                          mode: 'Explain Simply',
                        })
                      }
                      className="text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline"
                    >
                      Open full AI Teacher →
                    </button>
                  )}
                </div>

                {/* Quick Confusion Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Explain this step simpler',
                    'Give another example',
                    'Why does this rule work?',
                    'What mistake should I avoid?',
                    ...(tbTopic.toLowerCase().includes('density')
                      ? ['Why multiply by 1,000?', 'Why does a steel ship float?', 'Explain V₁ and V₂']
                      : []),
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={qaBusy}
                      onClick={() => void askLessonQuestion(prompt)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-[#0d6a45] text-[11px] font-medium text-slate-700 dark:text-slate-300 disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* Q&A Thread */}
                {qaMessages.length > 0 && (
                  <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                    {qaMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl px-4 py-3 text-xs leading-relaxed ${
                          msg.role === 'student'
                            ? 'bg-[#0b1d36] text-white ml-6 sm:ml-14'
                            : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 mr-4 sm:mr-10'
                        }`}
                      >
                        <p
                          className={`text-[10px] font-bold mb-1 ${
                            msg.role === 'student' ? 'text-emerald-300' : 'text-[#0d6a45] dark:text-emerald-400'
                          }`}
                        >
                          {msg.role === 'student'
                            ? 'Your Question'
                            : msg.source === 'ai'
                              ? 'Teacher AI Answer'
                              : 'Built-In Lesson Helper'}
                        </p>
                        {msg.role === 'student' ? (
                          <p>{msg.text}</p>
                        ) : (
                          <MathMarkdown content={msg.text} className="text-xs" />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void askLessonQuestion();
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder="Type anything you don't understand in this lesson..."
                    className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={qaBusy || !qaInput.trim()}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                  >
                    {qaBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    <span>Ask Teacher</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Saved Offline Board Lessons */}
          {savedBoards.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0b1d36] dark:text-white">
                <Bookmark className="h-3.5 w-3.5 text-[#0d6a45]" />
                <span>Saved Lessons on This Device</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {savedBoards.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTbClass(entry.classLevel);
                        setTbSubject(entry.subject);
                        setTbTopic(entry.topic);
                        setTbLesson(entry.lesson);
                        setTbLessonSource(entry.source);
                        setTbStep(0);
                        setStudentCheckAnswer('');
                        setShowCheckAnswer(false);
                        setQaMessages([]);
                        setBoardNotice(null);
                      }}
                      className="text-left min-w-0 flex-1 hover:text-[#0d6a45] dark:hover:text-emerald-400"
                    >
                      <p className="font-semibold truncate">{entry.lesson.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {entry.classLevel} · {entry.subject}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedBoard(entry.id)}
                      aria-label={`Remove ${entry.lesson.title}`}
                      className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: S3–S4 CBC Project Assistant */}
      {tab === 'projects' && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Honest academic guidance: never fabricates survey numbers, interviews, or field findings.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <AppSelect label="Project Class" value={pjClass} onChange={(e) => setPjClass(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100">
                <option value="S3">S3</option>
                <option value="S4">S4</option>
              </AppSelect>
              <input type="text" value={pjSubject} onChange={(e) => setPjSubject(e.target.value)} placeholder="Subject" className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm" />
              <AppSelect label="Project Stage" value={pjStage} onChange={(e) => setPjStage(e.target.value as typeof pjStage)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100">
                <option value="Project Instructions">Project Instructions</option>
                <option value="Problem & Objectives">Problem &amp; Objectives</option>
                <option value="Action Plan">Action Plan</option>
                <option value="Data Collection">Data Collection</option>
                <option value="Analysis & Findings Guide">Analysis &amp; Findings Guide</option>
                <option value="Report Structure">Report Structure</option>
                <option value="Rubric Review">Rubric Review</option>
              </AppSelect>
            </div>
            <input type="text" value={pjTitle} onChange={(e) => setPjTitle(e.target.value)} placeholder="Project Title" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" value={pjContext} onChange={(e) => setPjContext(e.target.value)} placeholder="School / Community Context" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm" />
            <textarea rows={3} value={pjDraft} onChange={(e) => setPjDraft(e.target.value)} placeholder="Optional: paste your draft, objectives, or real collected data for guidance or rubric review..." className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button
              type="button"
              onClick={() => void runProjectHelper()}
              disabled={pjBusy || !online}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold disabled:opacity-60"
            >
              {pjBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderKanban className="h-4 w-4" />}
              <span>{pjBusy ? 'Generating Guidance...' : 'Get Project Guidance'}</span>
            </button>
          </div>
          {pjOutput && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <MathMarkdown content={pjOutput} />
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AoI Coach */}
      {tab === 'aoi' && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <AppSelect label="AoI Class" value={aoiClass} onChange={(e) => setAoiClass(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100">
                {['S1', 'S2', 'S3', 'S4'].map((c) => <option key={c} value={c}>{c}</option>)}
              </AppSelect>
              <input type="text" value={aoiSubjects} onChange={(e) => setAoiSubjects(e.target.value)} placeholder="Integrated subjects" className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm sm:col-span-2" />
            </div>
            <input type="text" value={aoiTheme} onChange={(e) => setAoiTheme(e.target.value)} placeholder="Real-life Ugandan theme" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button
              type="button"
              onClick={() => void runAoi('generate')}
              disabled={aoiBusy || !online}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold disabled:opacity-60"
            >
              {aoiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
              <span>Generate Cross-Subject AoI Scenario</span>
            </button>
          </div>

          {aoiScenario && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <MathMarkdown content={aoiScenario} />
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <textarea
                  rows={4}
                  value={aoiResponse}
                  onChange={(e) => setAoiResponse(e.target.value)}
                  placeholder="Write your integrated solution here for feedback on Understanding, Creativity, Problem-Solving, and Application..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void runAoi('evaluate')}
                  disabled={aoiBusy || !aoiResponse.trim() || !online}
                  className="px-4 py-2 rounded-lg bg-[#0b1d36] text-white text-xs font-semibold disabled:opacity-60"
                >
                  Evaluate My AoI Response
                </button>
              </div>
            </div>
          )}

          {aoiFeedback && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#0d6a45] p-5">
              <p className="text-xs font-bold text-[#0d6a45] dark:text-emerald-400 mb-2">
                AI Rubric Feedback (Estimated — not official school/UNEB score)
              </p>
              <MathMarkdown content={aoiFeedback} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
