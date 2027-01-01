import { useEffect, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { Loader2, Save, Trash2, Printer, Flag, Send } from 'lucide-react';
import {
  CLASSES_BY_LEVEL,
  SUBJECTS_BY_LEVEL,
  TEACHER_RESOURCE_TYPES,
  type EducationLevel,
  type SupportedLanguage,
  type TeacherResourceType,
} from '../shared/curriculumData';
import { useAuth } from '../lib/authContext';
import { callTeacherApi, callTutorApi, type SourceCitation } from '../lib/api';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import {
  deleteLessonPlan,
  listLessonPlans,
  matchCurriculumSnippets,
  saveLessonPlan,
  type LessonPlanRecord,
} from '../lib/db';
import { MathMarkdown } from '../components/MathMarkdown';
import { SpeakButton } from '../components/VoiceControls';
import { QualityReportModal } from '../components/QualityReportModal';
import { safeExternalUrl } from '../lib/security';

export function TeacherPage() {
  const { user, profile, curriculumDocs, signInWithGoogle } = useAuth();
  const [activeTab, setActiveTab] = useState<'planner' | 'ask' | 'saved'>('planner');

  const [resourceType, setResourceType] = useState<TeacherResourceType>('Lesson Plan');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    profile?.educationLevel || 'Lower Secondary'
  );
  const [classLevel, setClassLevel] = useState<string>(profile?.classLevel || 'S1');
  const [subject, setSubject] = useState<string>('Mathematics');
  const [topic, setTopic] = useState<string>('Fractions and decimals in daily trade');
  const [duration, setDuration] = useState<string>('80 minutes (double period)');
  const [classSize, setClassSize] = useState<string>('50 learners');
  const [learnerNeeds, setLearnerNeeds] = useState<string>('Mixed ability; include visual aids and extension tasks');
  const [language, setLanguage] = useState<SupportedLanguage>('English');
  const [instructions, setInstructions] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<string>('');
  const [sourceNote, setSourceNote] = useState<string>('');
  const [sources, setSources] = useState<SourceCitation[]>([]);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // Ask My Teacher AI
  const [askQuestion, setAskQuestion] = useState('');
  const [askReply, setAskReply] = useState('');
  const [askLoading, setAskLoading] = useState(false);

  // Saved library
  const [savedPlans, setSavedPlans] = useState<LessonPlanRecord[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) {
        setSavedPlans([]);
        return;
      }
      try {
        const rows = await listLessonPlans(user.uid);
        if (active) setSavedPlans(rows);
      } catch {
        // Non-fatal
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  function handleLevelChange(next: EducationLevel) {
    setEducationLevel(next);
    setClassLevel(CLASSES_BY_LEVEL[next][0]);
    setSubject(SUBJECTS_BY_LEVEL[next][0]);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMessage(null);
    if (isLikelyStaticHost()) {
      setSavedMessage(STATIC_HOST_405_MESSAGE);
      return;
    }
    setLoading(true);
    try {
      const snippets = matchCurriculumSnippets(curriculumDocs, {
        classLevel,
        subject,
        topic,
        queryText: `${resourceType} ${instructions}`,
      });
      const res = await callTeacherApi({
        resourceType,
        educationLevel,
        classLevel,
        subject,
        topic,
        duration,
        classSize,
        learnerNeeds,
        language,
        additionalInstructions: instructions,
        curriculumSnippets: snippets,
        useWebGrounding: false,
      });
      setOutput(res.content);
      setSourceNote(res.sourceNote);
      setSources(res.sources);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!output) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveLessonPlan(user.uid, {
        resourceType,
        educationLevel,
        classLevel,
        subject,
        topic,
        title: `${classLevel} ${subject} ${resourceType}: ${topic}`,
        content: output,
        sourceNote,
      });
      setSavedMessage('Saved to your teaching library.');
      const rows = await listLessonPlans(user.uid);
      setSavedPlans(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save resource.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAskTeacher(e: React.FormEvent) {
    e.preventDefault();
    if (!askQuestion.trim()) return;
    setError(null);
    if (isLikelyStaticHost()) {
      setAskReply(STATIC_HOST_405_MESSAGE);
      return;
    }
    setAskLoading(true);
    try {
      const snippets = matchCurriculumSnippets(curriculumDocs, {
        classLevel,
        subject,
        topic,
        queryText: askQuestion,
      });
      const res = await callTutorApi({
        tutorKind: 'teacher',
        mode: 'Ask My Teacher AI',
        educationLevel,
        classLevel,
        subject,
        topic,
        language,
        message: askQuestion,
        history: [],
        curriculumSnippets: snippets,
        useWebGrounding: false,
      });
      setAskReply(res.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch teacher advice.');
    } finally {
      setAskLoading(false);
    }
  }

  async function handleDeletePlan(id: string) {
    try {
      await deleteLessonPlan(id);
      setSavedPlans((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
            Teacher AI Assistant
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Prepare NCDC-aligned lesson plans, schemes of work, worksheets, rubrics, and differentiated guides.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'planner', label: 'Lesson Studio' },
            { id: 'ask', label: 'Ask Teacher AI' },
            { id: 'saved', label: `Saved (${savedPlans.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as 'planner' | 'ask' | 'saved')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'planner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGenerate}
            className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Resource Type
              </label>
              <AppSelect
                label="Resource Type"
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value as TeacherResourceType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {TEACHER_RESOURCE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Level
                </label>
                <AppSelect
                  label="Select Level"
                  value={educationLevel}
                  onChange={(e) => handleLevelChange(e.target.value as EducationLevel)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="Primary">Primary</option>
                  <option value="Lower Secondary">Lower Sec</option>
                  <option value="Upper Secondary">Upper Sec</option>
                </AppSelect>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Class
                </label>
                <AppSelect
                  label="Select Class"
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {CLASSES_BY_LEVEL[educationLevel].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </AppSelect>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Subject
              </label>
              <AppSelect
                label="Select Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS_BY_LEVEL[educationLevel].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Topic / Theme
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Duration
                </label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Class Size
                </label>
                <input
                  type="text"
                  value={classSize}
                  onChange={(e) => setClassSize(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Differentiation / Learner Needs
              </label>
              <input
                type="text"
                value={learnerNeeds}
                onChange={(e) => setLearnerNeeds(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Language
              </label>
              <AppSelect
                label="Select Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="English">English</option>
                <option value="Luganda">English + Luganda support</option>
                <option value="Kiswahili">English + Kiswahili support</option>
              </AppSelect>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Additional notes (optional)
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g., focus on local materials available in rural schools"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#0d6a45] text-white hover:bg-[#0a5236] disabled:opacity-60 transition-colors"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? 'Preparing document...' : `Generate ${resourceType}`}</span>
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 min-h-[460px] flex flex-col">
            {error && (
              <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            {savedMessage && (
              <div className="mb-4 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                {savedMessage}
              </div>
            )}
            {!output ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-2">
                <p className="text-base font-semibold text-[#0b1d36] dark:text-white">
                  Ready to draft your classroom resource
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">
                  Select a resource type, class, and topic on the left. Output includes structured CBC tables, activities, local materials, differentiation, and evaluation blocks.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{sourceNote}</p>
                  <div className="flex items-center gap-2">
                    <SpeakButton text={output} language={language} />
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Flag
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0b1d36] text-white hover:bg-[#12294a] disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
                <MathMarkdown content={output} />
                {sources.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                    <p className="font-medium">References consulted</p>
                    <ul className="space-y-0.5">
                      {sources.map((s, i) => {
                        const safeUrl = safeExternalUrl(s.url);
                        if (!safeUrl) return null;
                        return (
                          <li key={i}>
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0d6a45] dark:text-emerald-400 hover:underline"
                            >
                              {s.title}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'ask' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Ask My Teacher AI
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Consult on CBC facilitation methods, handling large classrooms, continuous assessment evidence, or curriculum alignment.
          </p>
          <form onSubmit={handleAskTeacher} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={askQuestion}
              onChange={(e) => setAskQuestion(e.target.value)}
              placeholder="e.g., How can I run a group practical on mensuration with 65 S1 learners and limited tape measures?"
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={askLoading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {askLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Ask
            </button>
          </form>
          {askReply && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <MathMarkdown content={askReply} />
            </div>
          )}
        </div>
      )}

      {activeTab === 'saved' && (
        <div className="space-y-4">
          {!user ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with Google to access your saved lesson plans and teaching resources.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold"
              >
                Sign in with Google
              </button>
            </div>
          ) : savedPlans.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No saved teaching resources yet. Generate one inside Lesson Studio and click Save.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {plan.resourceType} · {plan.classLevel} · {plan.subject}
                      </p>
                      <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white mt-0.5">
                        {plan.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeletePlan(plan.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      aria-label="Delete lesson plan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 flex-1">
                    {plan.content.replace(/[#*|]/g, '').slice(0, 220)}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOutput(plan.content);
                      setSourceNote(plan.sourceNote || 'Saved classroom resource');
                      setTopic(plan.topic);
                      setClassLevel(plan.classLevel);
                      setSubject(plan.subject);
                      setResourceType(plan.resourceType);
                      setActiveTab('planner');
                    }}
                    className="text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline self-start"
                  >
                    Open in Lesson Studio
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <QualityReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        subject={subject}
        classLevel={classLevel}
        topic={topic}
        excerpt={output}
      />
    </div>
  );
}
