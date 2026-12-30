import { useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderKanban,
  Loader2,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { SpeakButton } from '../components/VoiceControls';
import {
  callAoiCoachApi,
  callProjectAssistantApi,
  callTeachingBoardApi,
  type TeachingBoardLesson,
} from '../lib/unebApi';
import { useOnlineStatus } from '../lib/offlineStore';

type BoardTab = 'board' | 'projects' | 'aoi';

function SafeStructuredDiagram({ diagram }: { diagram: TeachingBoardLesson['diagram'] }) {
  const nodes = (diagram.nodes || []).slice(0, 6);
  if (nodes.length === 0) return null;

  const boxW = 170;
  const boxH = 74;
  const gap = 36;
  const totalW = nodes.length * boxW + Math.max(0, nodes.length - 1) * gap + 24;
  const totalH = diagram.layout === 'comparison' ? 140 : 128;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2 overflow-x-auto">
      <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        className="w-full min-w-[520px] h-auto"
        role="img"
        aria-label={diagram.title}
      >
        <defs>
          <marker id="cbcArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#0d6a45" />
          </marker>
        </defs>
        {nodes.map((node, i) => {
          const x = 12 + i * (boxW + gap);
          const y = 26;
          return (
            <g key={`${node.label}-${i}`}>
              <rect
                x={x}
                y={y}
                width={boxW}
                height={boxH}
                rx={10}
                fill="#0b1d36"
                stroke="#0d6a45"
                strokeWidth={2}
              />
              <text
                x={x + boxW / 2}
                y={y + 28}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={12}
                fontWeight="700"
              >
                {node.label.slice(0, 22)}
              </text>
              <text
                x={x + boxW / 2}
                y={y + 49}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize={9.5}
              >
                {node.detail.slice(0, 28)}
              </text>
              {node.detail.length > 28 && (
                <text
                  x={x + boxW / 2}
                  y={y + 62}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize={9}
                >
                  {node.detail.slice(28, 54)}
                </text>
              )}
              {i < nodes.length - 1 && (
                <>
                  <line
                    x1={x + boxW + 2}
                    y1={y + boxH / 2}
                    x2={x + boxW + gap - 4}
                    y2={y + boxH / 2}
                    stroke="#0d6a45"
                    strokeWidth={2}
                    markerEnd="url(#cbcArrow)"
                  />
                  {node.connectorLabel && (
                    <text
                      x={x + boxW + gap / 2}
                      y={y + boxH / 2 - 8}
                      textAnchor="middle"
                      fill="#0d6a45"
                      fontSize={8.5}
                      fontWeight="600"
                    >
                      {node.connectorLabel.slice(0, 12)}
                    </text>
                  )}
                </>
              )}
            </g>
          );
        })}
        {diagram.layout === 'cycle' && nodes.length > 2 && (
          <path
            d={`M ${12 + (nodes.length - 1) * (boxW + gap) + boxW / 2} ${26 + boxH} Q ${totalW / 2} ${totalH + 8} ${12 + boxW / 2} ${26 + boxH + 4}`}
            fill="none"
            stroke="#0d6a45"
            strokeWidth={1.6}
            strokeDasharray="4 3"
            markerEnd="url(#cbcArrow)"
          />
        )}
      </svg>
    </div>
  );
}

export function TeachingBoardPage() {
  const { online } = useOnlineStatus();
  const [tab, setTab] = useState<BoardTab>('board');

  // Teaching Board state
  const [tbClass, setTbClass] = useState('S3');
  const [tbSubject, setTbSubject] = useState('Biology');
  const [tbTopic, setTbTopic] = useState('Photosynthesis');
  const [tbGoal, setTbGoal] = useState('Explain stages clearly with a process diagram and worked example');
  const [tbLesson, setTbLesson] = useState<TeachingBoardLesson | null>(null);
  const [tbStep, setTbStep] = useState(0);
  const [tbBusy, setTbBusy] = useState(false);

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

  async function buildBoardLesson() {
    if (!online || tbBusy) return;
    setTbBusy(true);
    setError(null);
    try {
      const res = await callTeachingBoardApi({
        classLevel: tbClass,
        subject: tbSubject,
        topic: tbTopic,
        goal: tbGoal,
      });
      setTbLesson(res.lesson);
      setTbStep(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build teaching board lesson.');
    } finally {
      setTbBusy(false);
    }
  }

  async function runProjectHelper() {
    if (!online || pjBusy) return;
    setPjBusy(true);
    setError(null);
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
      setError(err instanceof Error ? err.message : 'Could not generate project guidance.');
    } finally {
      setPjBusy(false);
    }
  }

  async function runAoi(action: 'generate' | 'evaluate') {
    if (!online || aoiBusy) return;
    setAoiBusy(true);
    setError(null);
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
      setError(err instanceof Error ? err.message : 'Could not run AoI Coach.');
    } finally {
      setAoiBusy(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
          Visual Lessons · S3–S4 CBC Projects · Activity of Integration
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
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* TAB 1: Interactive AI Teaching Board */}
      {tab === 'board' && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <AppSelect
                label="Select Class"
                value={tbClass}
                onChange={(e) => setTbClass(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {['P6', 'P7', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((c) => <option key={c} value={c}>{c}</option>)}
              </AppSelect>
              <input
                type="text"
                value={tbSubject}
                onChange={(e) => setTbSubject(e.target.value)}
                placeholder="Subject"
                className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <input
                type="text"
                value={tbTopic}
                onChange={(e) => setTbTopic(e.target.value)}
                placeholder="Topic"
                className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm lg:col-span-2"
              />
            </div>
            <input
              type="text"
              value={tbGoal}
              onChange={(e) => setTbGoal(e.target.value)}
              placeholder="What should the board illustrate or solve?"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <button
              type="button"
              onClick={() => void buildBoardLesson()}
              disabled={tbBusy || !online}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold disabled:opacity-60"
            >
              {tbBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{tbBusy ? 'Preparing Board...' : 'Open Lesson on Board'}</span>
            </button>
          </div>

          {tbLesson && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#0b1d36] text-white p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/15 pb-3">
                  <div>
                    <p className="text-xs text-emerald-300">
                      {tbClass} · {tbSubject} · Step {tbStep + 1} of {tbLesson.steps.length}
                    </p>
                    <h2 className="text-xl font-bold mt-0.5">{tbLesson.title}</h2>
                    <p className="text-xs text-slate-300 mt-1">Outcome: {tbLesson.learningOutcome}</p>
                  </div>
                  <SpeakButton
                    text={`${tbLesson.steps[tbStep]?.heading || ''}. ${tbLesson.steps[tbStep]?.teacherExplanation || ''}`}
                    language="English"
                  />
                </div>

                {tbLesson.steps[tbStep] && (
                  <div className="space-y-3 py-2">
                    <h3 className="text-base font-bold text-emerald-300">
                      {tbLesson.steps[tbStep].stepNumber}. {tbLesson.steps[tbStep].heading}
                    </h3>
                    <div className="rounded-xl bg-white/5 border border-white/10 p-4 text-sm">
                      <MathMarkdown content={tbLesson.steps[tbStep].boardText} />
                    </div>
                    {tbLesson.steps[tbStep].formulaOrKeyRule && (
                      <div className="rounded-lg bg-[#0d6a45]/30 border border-emerald-400/40 px-4 py-2.5 text-xs font-mono">
                        Key Rule: {tbLesson.steps[tbStep].formulaOrKeyRule}
                      </div>
                    )}
                    <p className="text-sm text-slate-200 leading-relaxed">
                      {tbLesson.steps[tbStep].teacherExplanation}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-white/15">
                  <button
                    type="button"
                    disabled={tbStep <= 0}
                    onClick={() => setTbStep((s) => Math.max(0, s - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={tbStep >= tbLesson.steps.length - 1}
                    onClick={() => setTbStep((s) => Math.min(tbLesson.steps.length - 1, s + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-xs font-semibold disabled:opacity-40"
                  >
                    Next Step <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <SafeStructuredDiagram diagram={tbLesson.diagram} />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Worked Example</h3>
                  <p className="text-sm">{tbLesson.workedExample.problem}</p>
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {tbLesson.workedExample.workingSteps.map((ws, idx) => (
                      <li key={idx}>{ws}</li>
                    ))}
                  </ol>
                  <p className="text-xs font-bold text-[#0d6a45] dark:text-emerald-400 pt-1">
                    Answer: {tbLesson.workedExample.finalAnswer}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Quick Check</h3>
                  <p className="text-sm">{tbLesson.quickCheck.question}</p>
                  <details className="text-xs pt-2">
                    <summary className="cursor-pointer font-semibold text-[#0d6a45] dark:text-emerald-400">
                      Show hint
                    </summary>
                    <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                      {tbLesson.quickCheck.answerHint}
                    </p>
                  </details>
                </div>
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
