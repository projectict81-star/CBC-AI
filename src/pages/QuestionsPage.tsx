import { useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { Loader2, Save, Eye, EyeOff, ArrowRight, PenTool } from 'lucide-react';
import {
  CLASSES_BY_LEVEL,
  QUESTION_FORMATS,
  SUBJECTS_BY_LEVEL,
  type EducationLevel,
  type SupportedLanguage,
} from '../shared/curriculumData';
import { isMathOrLanguageSubject } from '../shared/answeringData';
import { useAuth } from '../lib/authContext';
import { callQuestionsApi, type GeneratedQuestion, type GeneratedQuestionSet } from '../lib/api';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import { matchCurriculumSnippets, saveAssessmentSet } from '../lib/db';
import { MathMarkdown } from '../components/MathMarkdown';

export function QuestionsPage({
  onPracticeQuestion,
  onOpenAnsweringCoach,
}: {
  onPracticeQuestion: (q: {
    classLevel: string;
    subject: string;
    topic: string;
    questionText: string;
    expectedGuide: string;
    maxScore: number;
  }) => void;
  onOpenAnsweringCoach?: (ctx: {
    subject: string;
    classLevel: string;
    topic: string;
    question: string;
  }) => void;
}) {
  const { user, profile, curriculumDocs, signInWithGoogle } = useAuth();
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    profile?.educationLevel || 'Lower Secondary'
  );
  const [classLevel, setClassLevel] = useState(profile?.classLevel || 'S1');
  const [subject, setSubject] = useState('Mathematics');
  const [topic, setTopic] = useState('Percentages and profit/loss');
  const [learningOutcome, setLearningOutcome] = useState('');
  const [difficulty, setDifficulty] = useState<'Foundational' | 'Standard CBC' | 'Challenging'>('Standard CBC');
  const [count, setCount] = useState(4);
  const [format, setFormat] = useState<string>('Scenario-based');
  const [language, setLanguage] = useState<SupportedLanguage>('English');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedQuestionSet | null>(null);
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  function handleLevelChange(next: EducationLevel) {
    setEducationLevel(next);
    setClassLevel(CLASSES_BY_LEVEL[next][0]);
    setSubject(SUBJECTS_BY_LEVEL[next][0]);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    setRevealed({});
    if (isLikelyStaticHost()) {
      setSavedNotice(STATIC_HOST_405_MESSAGE);
      return;
    }
    setLoading(true);
    try {
      const snippets = matchCurriculumSnippets(curriculumDocs, {
        classLevel,
        subject,
        topic,
        queryText: learningOutcome,
      });
      const res = await callQuestionsApi({
        educationLevel,
        classLevel,
        subject,
        topic,
        learningOutcome,
        difficulty,
        count,
        format,
        language,
        curriculumSnippets: snippets,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Question generation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSet() {
    if (!result) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const compiledMarkdown = result.questions
        .map(
          (q) =>
            `### Question ${q.number} (${q.marks} marks)\n${q.instructions}\n\n${q.questionText}\n\n**Intended Competency:** ${q.intendedCompetency}\n**Suggested Answer:** ${q.suggestedAnswer}\n**Marking Guide:** ${q.markingGuide}`
        )
        .join('\n\n---\n\n');
      await saveAssessmentSet(user.uid, {
        title: result.title || `${classLevel} ${subject}: ${topic}`,
        educationLevel,
        classLevel,
        subject,
        topic,
        difficulty,
        format,
        totalMarks: result.totalMarks || result.questions.reduce((a, b) => a + (b.marks || 0), 0),
        isOfficialExam: false,
        visibility: 'private',
        content: compiledMarkdown,
        questions: result.questions as unknown as Array<Record<string, unknown>>,
      });
      setSavedNotice('Question set saved to your Assessments library.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save question set.');
    } finally {
      setSaving(false);
    }
  }

  function renderQuestionCard(q: GeneratedQuestion) {
    const isShown = Boolean(revealed[q.number]);
    return (
      <div
        key={q.number}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Question {q.number} · <span className="tabular-nums font-medium">{q.marks} marks</span> · Suggested Practice
          </span>
          <span>{q.intendedCompetency}</span>
        </div>

        <p className="text-xs italic text-slate-500 dark:text-slate-400">{q.instructions}</p>

        <MathMarkdown content={q.questionText} />

        {q.options && q.options.length > 0 && (
          <ul className="space-y-1.5 pl-4 text-sm text-slate-700 dark:text-slate-300">
            {q.options.map((opt, idx) => (
              <li key={idx} className="list-disc">
                {opt}
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
          Target outcome: {q.learningOutcome}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setRevealed((prev) => ({ ...prev, [q.number]: !isShown }))}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0b1d36] dark:text-slate-200 hover:text-[#0d6a45] dark:hover:text-emerald-400"
          >
            {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{isShown ? 'Hide marking guide' : 'Show answer & marking guide'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onPracticeQuestion({
                classLevel,
                subject,
                topic,
                questionText: q.questionText,
                expectedGuide: `${q.suggestedAnswer}\n${q.markingGuide}`,
                maxScore: q.marks || 5,
              })
            }
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline"
          >
            <span>Attempt &amp; mark this question</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {onOpenAnsweringCoach && !isMathOrLanguageSubject(subject) && (
            <button
              type="button"
              onClick={() =>
                onOpenAnsweringCoach({
                  subject,
                  classLevel,
                  topic,
                  question: q.questionText,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0b1d36] dark:text-slate-200 hover:text-[#0d6a45] dark:hover:text-emerald-400"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Coach how to answer</span>
            </button>
          )}
        </div>

        {isShown && (
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-sm">
            <div>
              <p className="text-xs font-semibold text-[#0b1d36] dark:text-white mb-1">
                Suggested Answer
              </p>
              <MathMarkdown content={q.suggestedAnswer} />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#0b1d36] dark:text-white mb-1">
                Explanation
              </p>
              <MathMarkdown content={q.explanation} />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#0b1d36] dark:text-white mb-1">
                Marking Guide
              </p>
              <MathMarkdown content={q.markingGuide} />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
          Competence-Based Question Generator
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Generate original CBC practice items with intended competencies, instructions, verified math working, and marking guides.
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Level</label>
          <AppSelect
            label="Education Level"
            value={educationLevel}
            onChange={(e) => handleLevelChange(e.target.value as EducationLevel)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="Primary">Primary</option>
            <option value="Lower Secondary">Lower Secondary (CBC)</option>
            <option value="Upper Secondary">Upper Secondary</option>
          </AppSelect>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Class</label>
          <AppSelect
            label="Select Class"
            value={classLevel}
            onChange={(e) => setClassLevel(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            {CLASSES_BY_LEVEL[educationLevel].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </AppSelect>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Subject</label>
          <AppSelect
            label="Select Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            {SUBJECTS_BY_LEVEL[educationLevel].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </AppSelect>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Format</label>
          <AppSelect
            label="Question Format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            {QUESTION_FORMATS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </AppSelect>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Topic</label>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Difficulty</label>
          <AppSelect
            label="Difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as 'Foundational' | 'Standard CBC' | 'Challenging')}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="Foundational">Foundational</option>
            <option value="Standard CBC">Standard CBC</option>
            <option value="Challenging">Challenging</option>
          </AppSelect>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Questions</label>
            <input
              type="number"
              min={1}
              max={8}
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(8, Number(e.target.value) || 4)))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Language</label>
            <AppSelect
              label="Select Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="English">English</option>
              <option value="Luganda">Luganda</option>
              <option value="Kiswahili">Kiswahili</option>
            </AppSelect>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Specific learning outcome focus (optional)
          </label>
          <input
            type="text"
            value={learningOutcome}
            onChange={(e) => setLearningOutcome(e.target.value)}
            placeholder="Paste an official NCDC learning outcome or leave blank for general alignment"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{loading ? 'Generating...' : 'Generate Questions'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {savedNotice}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">{result.title}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Suggested practice questions (not an official UNEB examination) · Total marks:{' '}
                <span className="tabular-nums font-medium">{result.totalMarks}</span>
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSet()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b1d36] text-white text-xs font-semibold hover:bg-[#12294a] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Question Set'}
            </button>
          </div>
          <div className="space-y-4">{result.questions.map(renderQuestionCard)}</div>
        </div>
      )}
    </div>
  );
}
