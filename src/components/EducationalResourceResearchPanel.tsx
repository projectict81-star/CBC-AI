import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';
import { AppSelect } from './CustomSelect';
import { MathMarkdown } from './MathMarkdown';
import { useAuth } from '../lib/authContext';
import { callResearchAnalyzeApi, type ResearchAnalyzeResponse } from '../lib/api';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import {
  deleteResearchedResource,
  listResearchedResourcesForReview,
  saveResearchedResource,
  updateResearchedResource,
} from '../lib/db';
import { safeExternalUrl } from '../lib/security';
import {
  CLASSES_BY_LEVEL,
  SUBJECTS_BY_LEVEL,
  type EducationLevel,
} from '../shared/curriculumData';
import {
  findDuplicateResearchedResource,
  type ResearchedResourceRecord,
  type ResearchedStatus,
} from '../shared/educationalResources';

interface Props {
  compact?: boolean;
  onTeachTopic?: (ctx: { classLevel: string; subject: string; topic: string; mode?: string }) => void;
  onPracticeExam?: (ctx: { classLevel: string; subject: string; topic: string }) => void;
}

export function EducationalResourceResearchPanel({
  compact = false,
  onTeachTopic,
  onPracticeExam,
}: Props) {
  const { user, profile, isAdmin, researchedResources, refreshResearchedResources } = useAuth();
  const canResearch = Boolean(user && (isAdmin || profile?.role === 'teacher'));

  // Research submission form state
  const [url, setUrl] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>('Lower Secondary');
  const [classLevel, setClassLevel] = useState('S3');
  const [subject, setSubject] = useState('Mathematics');
  const [topic, setTopic] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<ResearchAnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Library state
  const [libraryItems, setLibraryItems] = useState<ResearchedResourceRecord[]>(researchedResources);
  const [loadingLib, setLoadingLib] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ResearchedStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const classOptions = CLASSES_BY_LEVEL[educationLevel];
  const subjectOptions = SUBJECTS_BY_LEVEL[educationLevel];

  const loadLibrary = useCallback(async () => {
    if (!user) {
      setLibraryItems(researchedResources);
      return;
    }
    setLoadingLib(true);
    try {
      const items = await listResearchedResourcesForReview(user.uid, isAdmin);
      setLibraryItems(items);
    } catch {
      setLibraryItems(researchedResources);
    } finally {
      setLoadingLib(false);
    }
  }, [user, isAdmin, researchedResources]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const duplicateMatch = useMemo(
    () => (url.trim() ? findDuplicateResearchedResource(libraryItems, url) : null),
    [libraryItems, url]
  );

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return libraryItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return `${item.title} ${item.subject} ${item.topic} ${item.classLevel} ${item.sourceUrl} ${item.summary}`
        .toLowerCase()
        .includes(q);
    });
  }, [libraryItems, searchQuery, statusFilter]);

  function handleLevelChange(nextLevel: EducationLevel) {
    setEducationLevel(nextLevel);
    setClassLevel(CLASSES_BY_LEVEL[nextLevel][0]);
    setSubject(SUBJECTS_BY_LEVEL[nextLevel][0]);
  }

  async function handleResearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!url.trim() && manualNotes.trim().length < 30) {
      setError('Paste a valid educational URL (e.g., a YouTube lesson link) or enter at least 30 characters of lesson notes.');
      return;
    }
    if (isLikelyStaticHost()) {
      setNotice(STATIC_HOST_405_MESSAGE);
      return;
    }
    setAnalyzing(true);
    try {
      const result = await callResearchAnalyzeApi({
        url: url.trim(),
        subject,
        educationLevel,
        classLevel,
        topic: topic.trim() || undefined,
        manualNotes: manualNotes.trim() || undefined,
        manualTitle: manualTitle.trim() || undefined,
      });
      setDraft(result);
      if (!result.transcriptAvailable) {
        setShowManualInput(true);
      } else {
        setNotice(
          `Structured lesson notes extracted from ${
            result.transcriptSource === 'auto_captions'
              ? 'public YouTube captions'
              : result.transcriptSource === 'manual_transcript'
                ? 'your supplied transcript'
                : result.transcriptSource === 'webpage_text'
                  ? 'public educational webpage text'
                  : 'your lesson notes'
          }. Review below before saving.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not research that URL right now.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSaveDraft(targetStatus: ResearchedStatus) {
    if (!user || !draft) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await saveResearchedResource(
        user.uid,
        {
          sourceUrl: draft.sourceUrl,
          sourceType: draft.sourceType,
          videoId: draft.videoId,
          title: draft.title,
          channelOrAuthor: draft.channelOrAuthor,
          subject: draft.subject,
          educationLevel: draft.educationLevel,
          classLevel: draft.classLevel,
          topic: draft.topic,
          transcriptAvailable: draft.transcriptAvailable,
          transcriptSource: draft.transcriptSource,
          limitationNote: draft.limitationNote,
          summary: draft.summary,
          definitions: draft.definitions,
          keyExplanations: draft.keyExplanations,
          workedExamples: draft.workedExamples,
          teachingApproach: draft.teachingApproach,
          lessonSequence: draft.lessonSequence,
          curriculumComparison: draft.curriculumComparison,
          examTechniques: draft.examTechniques,
          structuredNotes: draft.structuredNotes,
          researchDate: draft.researchDate || new Date().toISOString(),
          status: isAdmin ? targetStatus : 'pending',
          visibility: isAdmin && targetStatus === 'approved' ? 'public' : 'private',
        },
        isAdmin
      );
      setNotice(
        isAdmin && targetStatus === 'approved'
          ? 'Saved and approved! The Interactive AI Teacher can now retrieve these notes during relevant lessons.'
          : 'Saved for review. Once approved by an administrator, the AI Teacher will retrieve it as supplementary teacher guidance.'
      );
      setDraft(null);
      setUrl('');
      setManualNotes('');
      setManualTitle('');
      setTopic('');
      setShowManualInput(false);
      await Promise.all([loadLibrary(), refreshResearchedResources()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save researched resource.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(item: ResearchedResourceRecord, status: ResearchedStatus) {
    if (!user || !isAdmin) return;
    setError(null);
    try {
      await updateResearchedResource(item.id, {
        status,
        visibility: status === 'approved' ? 'public' : 'private',
        reviewedBy: user.uid,
      });
      setNotice(
        status === 'approved'
          ? `Approved "${item.title}" for supplementary AI Teacher retrieval.`
          : `Updated "${item.title}" status to ${status}.`
      );
      await Promise.all([loadLibrary(), refreshResearchedResources()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update resource status.');
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await deleteResearchedResource(id);
      setConfirmDeleteId(null);
      setNotice('Researched resource removed.');
      await Promise.all([loadLibrary(), refreshResearchedResources()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete resource.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Honest RAG Note */}
      {!compact && (
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Educational Resource Research &amp; Teacher Lesson Library
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            Submit YouTube teacher lessons or approved educational web pages so the AI can extract structured definitions, worked examples, teaching sequences, and exam techniques. Approved entries are retrieved dynamically as <strong>supplementary teacher guidance</strong> alongside official NCDC curriculum documents.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Submission Form (Teachers & Admins) */}
      {canResearch ? (
        <form
          onSubmit={handleResearch}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
                Research a New Educational URL or Video Lesson
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Reads publicly available YouTube captions and permitted educational websites. When captions are unavailable, paste the transcript or lesson notes manually.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualInput((v) => !v)}
              className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              {showManualInput ? 'Hide manual notes box' : 'Paste transcript / notes'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Educational URL (YouTube video, NCDC/UNEB page, Khan Academy, OpenStax, BBC Bitesize, etc.)
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... or https://ncdc.go.ug/..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            {duplicateMatch && (
              <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  This URL is already in the library as <strong>{duplicateMatch.title}</strong> ({duplicateMatch.status}). Review it below before saving a duplicate.
                </span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <AppSelect
              label="Education Level"
              value={educationLevel}
              onChange={(e) => handleLevelChange(e.target.value as EducationLevel)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="Primary">Primary</option>
              <option value="Lower Secondary">Lower Secondary</option>
              <option value="Upper Secondary">Upper Secondary</option>
            </AppSelect>

            <AppSelect
              label="Class"
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              {classOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AppSelect>

            <AppSelect
              label="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              {subjectOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </AppSelect>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Topic (optional)
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Quadratic equations"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {showManualInput && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Lesson Title (optional override)
                </label>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="e.g., Solving Quadratic Equations by Factorisation"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Transcript or Teacher Lesson Notes
                </label>
                <textarea
                  rows={5}
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Paste the video transcript, key explanations, worked examples, or classroom notes here so the AI analyses authentic content..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAdmin
                ? 'As an administrator, you can approve directly to the live AI Teacher knowledge base.'
                : 'Teacher submissions are saved as Pending Review until approved by an administrator.'}
            </span>
            <button
              type="submit"
              disabled={analyzing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{analyzing ? 'Researching source...' : 'Research Resource'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
          Browse approved supplementary teacher lessons below. Only verified teachers and administrators can submit new educational URLs for review.
        </div>
      )}

      {/* Structured Draft Preview & Review */}
      {draft && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border-2 border-[#0d6a45]/40 dark:border-emerald-700/50 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 text-[#0d6a45] dark:text-emerald-400">
                  {draft.sourceType === 'youtube' ? <Video className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                  {draft.sourceType === 'youtube' ? 'YouTube Video Lesson' : draft.sourceType === 'webpage' ? 'Educational Webpage' : 'Teacher Notes'}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 dark:text-slate-300">
                  {draft.classLevel} {draft.subject}
                </span>
                <span className="text-slate-400">·</span>
                <span className={draft.transcriptAvailable ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'}>
                  {draft.transcriptAvailable ? `Basis: ${draft.transcriptSource.replace('_', ' ')}` : 'Metadata only'}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">{draft.title}</h3>
              {draft.channelOrAuthor && (
                <p className="text-xs text-slate-500 dark:text-slate-400">By {draft.channelOrAuthor}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 self-start"
            >
              Discard preview
            </button>
          </div>

          {!draft.transcriptAvailable && draft.limitationNote && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <p className="font-semibold">Honest Source Limitation</p>
              <p>{draft.limitationNote}</p>
              <p className="text-[11px]">
                Paste the transcript or lesson notes in the box above and click <strong>Research Resource</strong> again to extract full definitions, worked examples, and exam techniques.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">Editable Title</label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">Editable Topic</label>
                <input
                  type="text"
                  value={draft.topic}
                  onChange={(e) => setDraft({ ...draft, topic: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">Summary</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">{draft.summary}</p>
              </div>
              {draft.teachingApproach && (
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Teaching Approach</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">{draft.teachingApproach}</p>
                </div>
              )}
              {draft.curriculumComparison && (
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Uganda CBC Alignment Notes</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">{draft.curriculumComparison}</p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {draft.definitions.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Key Definitions</p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                    {draft.definitions.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                </div>
              )}
              {draft.lessonSequence.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Lesson Sequence</p>
                  <ol className="mt-1 list-decimal pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                    {draft.lessonSequence.map((d, i) => <li key={i}>{d}</li>)}
                  </ol>
                </div>
              )}
              {draft.workedExamples.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Worked Examples</p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                    {draft.workedExamples.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                </div>
              )}
              {draft.examTechniques.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Exam Techniques</p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                    {draft.examTechniques.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {draft.structuredNotes && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">Structured Study Notes</p>
              <div className="max-h-60 overflow-y-auto rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs">
                <MathMarkdown content={draft.structuredNotes} />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveDraft('pending')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save as Pending Review'}
            </button>
            {isAdmin && (
              <button
                type="button"
                disabled={saving || !draft.transcriptAvailable}
                onClick={() => void handleSaveDraft('approved')}
                title={!draft.transcriptAvailable ? 'Add transcript or notes before approving for live AI retrieval' : undefined}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approve &amp; Add to AI Knowledge</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Research Library */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">
            Researched Lesson Library ({filteredLibrary.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search subject, topic, or title..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            {(isAdmin || profile?.role === 'teacher') && (
              <AppSelect
                label="Filter by Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | ResearchedStatus)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending Review</option>
                <option value="rejected">Rejected</option>
              </AppSelect>
            )}
          </div>
        </div>

        {loadingLib ? (
          <div className="flex items-center justify-center py-8 text-xs text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading researched lessons...</span>
          </div>
        ) : filteredLibrary.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">
              No researched lessons match your filter
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {canResearch
                ? 'Submit a YouTube teacher lesson or educational URL above to build supplementary knowledge for the AI Teacher.'
                : 'Approved teacher lessons will appear here once reviewed by an administrator.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredLibrary.map((item) => {
              const safeUrl = safeExternalUrl(item.sourceUrl);
              const isExpanded = expandedId === item.id;
              const canDelete = Boolean(user && (isAdmin || item.ownerId === user.uid));
              return (
                <article
                  key={item.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {item.classLevel} · {item.subject}
                        </span>
                        <span>·</span>
                        <span>Topic: {item.topic}</span>
                        <span>·</span>
                        <span
                          className={
                            item.status === 'approved'
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : item.status === 'rejected'
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-amber-700 dark:text-amber-300 font-semibold'
                          }
                        >
                          {item.status === 'approved' ? 'Approved (Live in AI)' : item.status === 'rejected' ? 'Rejected' : 'Pending Review'}
                        </span>
                        {item.researchDate && (
                          <>
                            <span>·</span>
                            <span>
                              {new Date(item.researchDate).toLocaleDateString('en-UG', {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-[#0b1d36] dark:text-white truncate">
                        {item.title}
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline"
                        >
                          <span>Source</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                      >
                        {isExpanded ? 'Hide notes' : 'View notes'}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.summary}
                  </p>

                  {isExpanded && (
                    <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                      {item.limitationNote && (
                        <p className="text-amber-700 dark:text-amber-300">Note: {item.limitationNote}</p>
                      )}
                      {item.teachingApproach && (
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong>Teaching approach:</strong> {item.teachingApproach}
                        </p>
                      )}
                      {item.curriculumComparison && (
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong>CBC alignment:</strong> {item.curriculumComparison}
                        </p>
                      )}
                      {item.definitions.length > 0 && (
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-200">Definitions</p>
                          <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
                            {item.definitions.map((d, i) => <li key={i}>{d}</li>)}
                          </ul>
                        </div>
                      )}
                      {item.examTechniques.length > 0 && (
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-200">Exam Techniques</p>
                          <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
                            {item.examTechniques.map((t, i) => <li key={i}>{t}</li>)}
                          </ul>
                        </div>
                      )}
                      {item.structuredNotes && (
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                          <MathMarkdown content={item.structuredNotes} />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {onTeachTopic && item.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            onTeachTopic({
                              classLevel: item.classLevel,
                              subject: item.subject,
                              topic: item.topic,
                              mode: 'Teach Me',
                            })
                          }
                          className="inline-flex items-center gap-1 font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Learn with AI Teacher</span>
                        </button>
                      )}
                      {onPracticeExam && item.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            onPracticeExam({
                              classLevel: item.classLevel,
                              subject: item.subject,
                              topic: item.topic,
                            })
                          }
                          className="inline-flex items-center gap-1 font-medium text-[#0b1d36] dark:text-slate-200 hover:underline"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Practice Exam Item</span>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isAdmin && item.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(item, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Approve</span>
                        </button>
                      )}
                      {isAdmin && item.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(item, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <XCircle className="h-3 w-3" />
                          <span>Reject</span>
                        </button>
                      )}
                      {canDelete && (
                        confirmDeleteId === item.id ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => void handleDelete(item.id)}
                              className="px-2 py-1 rounded bg-red-600 text-white font-semibold hover:bg-red-700"
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-slate-500 hover:underline"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Delete researched resource"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
