import { useEffect, useMemo, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { ExamItemIndexPanel } from '../components/ExamItemIndexPanel';
import {
  Bookmark,
  Download,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import {
  addBookmark,
  deleteQuestionBankItem,
  listBookmarks,
  listQuestionBankItems,
  removeBookmark,
  saveQuestionBankItem,
  type QuestionBankItemRecord,
  type QuestionBankType,
  type QuestionSourceStatus,
} from '../lib/db';
import { readOffline, writeOffline } from '../lib/offlineStore';
import { BUNDLED_SAMPLE_QUESTION_BANK } from '../shared/unebSampleBank';
import type { EducationLevel } from '../shared/curriculumData';

const SOURCE_LABEL: Record<QuestionSourceStatus, string> = {
  official_past_paper: 'Official Past Paper',
  sample_item: 'CBC/UACE Sample Item',
  ai_practice: 'AI-Generated Practice',
};

const CLASSES = ['All', 'P5', 'P6', 'P7', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
const TYPES: Array<'All' | QuestionBankType> = [
  'All',
  'MCQ',
  'Structured',
  'Short Answer',
  'Essay',
  'Scenario-Based',
  'Mathematics',
  'Practical',
];

export function QuestionBankPage({
  onOpenInMaster,
}: {
  onOpenInMaster: (seed: {
    classLevel: string;
    subject: string;
    topic: string;
    marks: number;
    questionText: string;
  }) => void;
}) {
  const { user, profile, isAdmin } = useAuth();
  const canManage = isAdmin || profile?.role === 'teacher';
  const [viewTab, setViewTab] = useState<'bank' | 'lookup'>('bank');

  const [cloudItems, setCloudItems] = useState<QuestionBankItemRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<Array<{ id: string; itemId: string }>>([]);
  const [offlineIds, setOfflineIds] = useState<string[]>(() =>
    readOffline<QuestionBankItemRecord[]>('downloaded_questions', []).map((q) => q.id)
  );
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState('All');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'All' | QuestionBankType>('All');
  const [sourceFilter, setSourceFilter] = useState<'All' | QuestionSourceStatus>('All');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Admin / Teacher upload form
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState({
    classLevel: 'S4',
    educationLevel: 'Lower Secondary' as EducationLevel,
    subject: 'Biology',
    topic: '',
    subtopic: '',
    year: 2025,
    difficulty: 'Standard CBC' as 'Foundational' | 'Standard CBC' | 'Challenging',
    marks: 6,
    questionType: 'Scenario-Based' as QuestionBankType,
    sourceStatus: 'sample_item' as QuestionSourceStatus,
    sourceLabel: '',
    commandWord: 'EXPLAIN',
    questionText: '',
    suggestedAnswer: '',
    markingGuide: '',
    explanation: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) {
        setCloudItems([]);
        setBookmarks([]);
        return;
      }
      setLoading(true);
      try {
        const [items, bms] = await Promise.all([
          listQuestionBankItems().catch(() => []),
          listBookmarks(user.uid).catch(() => []),
        ]);
        if (active) {
          setCloudItems(items);
          setBookmarks(bms.map((b) => ({ id: b.id, itemId: b.itemId })));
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

  const allItems = useMemo(() => {
    const offlineSaved = readOffline<QuestionBankItemRecord[]>('downloaded_questions', []);
    const map = new Map<string, QuestionBankItemRecord>();
    for (const q of BUNDLED_SAMPLE_QUESTION_BANK) map.set(q.id, q);
    for (const q of offlineSaved) map.set(q.id, q);
    for (const q of cloudItems) map.set(q.id, q);
    return Array.from(map.values());
  }, [cloudItems, offlineIds]);

  const subjectOptions = useMemo(
    () => ['All', ...Array.from(new Set(allItems.map((i) => i.subject))).sort()],
    [allItems]
  );

  const bookmarkedSet = useMemo(() => new Set(bookmarks.map((b) => b.itemId)), [bookmarks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (classFilter !== 'All' && item.classLevel !== classFilter) return false;
      if (subjectFilter !== 'All' && item.subject !== subjectFilter) return false;
      if (difficultyFilter !== 'All' && item.difficulty !== difficultyFilter) return false;
      if (typeFilter !== 'All' && item.questionType !== typeFilter) return false;
      if (sourceFilter !== 'All' && item.sourceStatus !== sourceFilter) return false;
      if (onlyBookmarked && !bookmarkedSet.has(item.id) && !offlineIds.includes(item.id)) return false;
      if (q) {
        const hay = `${item.subject} ${item.topic} ${item.subtopic || ''} ${item.commandWord || ''} ${item.questionText} ${item.year}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, query, classFilter, subjectFilter, difficultyFilter, typeFilter, sourceFilter, onlyBookmarked, bookmarkedSet, offlineIds]);

  function flashNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  }

  async function toggleBookmark(item: QuestionBankItemRecord) {
    if (!user) {
      handleSaveOffline(item);
      return;
    }
    const existing = bookmarks.find((b) => b.itemId === item.id);
    if (existing) {
      await removeBookmark(existing.id).catch(() => {});
      setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
    } else {
      const id = await addBookmark(user.uid, {
        itemId: item.id,
        subject: item.subject,
        topic: item.topic,
      }).catch(() => '');
      if (id) setBookmarks((prev) => [...prev, { id, itemId: item.id }]);
    }
  }

  function handleSaveOffline(item: QuestionBankItemRecord) {
    const existing = readOffline<QuestionBankItemRecord[]>('downloaded_questions', []);
    if (existing.some((q) => q.id === item.id)) {
      const updated = existing.filter((q) => q.id !== item.id);
      writeOffline('downloaded_questions', updated);
      setOfflineIds(updated.map((q) => q.id));
      flashNotice('Removed from offline pack.');
    } else {
      const updated = [item, ...existing].slice(0, 100);
      writeOffline('downloaded_questions', updated);
      setOfflineIds(updated.map((q) => q.id));
      flashNotice('Saved to this device for offline study.');
    }
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !canManage || saving) return;
    if (form.topic.trim().length < 2 || form.questionText.trim().length < 10) {
      flashNotice('Enter a valid topic and question text.');
      return;
    }
    setSaving(true);
    try {
      const id = await saveQuestionBankItem(user.uid, {
        ...form,
        visibility: 'public',
      });
      setCloudItems((prev) => [
        { ...form, id, ownerId: user.uid, visibility: 'public' },
        ...prev,
      ]);
      setForm((prev) => ({
        ...prev,
        topic: '',
        subtopic: '',
        questionText: '',
        suggestedAnswer: '',
        markingGuide: '',
        explanation: '',
      }));
      setShowAddForm(false);
      flashNotice('Question added to the shared question bank.');
    } catch {
      flashNotice('Could not save question. Ensure you are signed in with a verified account.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: QuestionBankItemRecord) {
    if (!user || item.ownerId === 'system') return;
    if (!isAdmin && item.ownerId !== user.uid) return;
    await deleteQuestionBankItem(item.id).catch(() => {});
    setCloudItems((prev) => prev.filter((q) => q.id !== item.id));
    flashNotice('Question removed.');
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
            S1–S4 Lower Secondary · S5–S6 Upper Secondary · Offline Ready
          </p>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-0.5">
            UNEB Question Bank
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Search, filter, bookmark, and save questions offline. Every item clearly distinguishes official past papers, sample items, and AI-generated practice.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setViewTab('bank')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewTab === 'bank'
                  ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Question Bank
            </button>
            <button
              type="button"
              onClick={() => setViewTab('lookup')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewTab === 'lookup'
                  ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Topic ↔ Item Lookup
            </button>
          </div>
          {canManage && viewTab === 'bank' && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{showAddForm ? 'Close Form' : 'Upload Question'}</span>
            </button>
          )}
        </div>
      </div>

      {viewTab === 'lookup' ? (
        <ExamItemIndexPanel mode="browse" onOpenInMaster={onOpenInMaster} />
      ) : (
        <>

      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {showAddForm && canManage && (
        <form
          onSubmit={(e) => void handleAddQuestion(e)}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
            Add Question Bank Item
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <AppSelect
              label="Select Class"
              value={form.classLevel}
              onChange={(e) => setForm({ ...form, classLevel: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              {CLASSES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AppSelect>
            <input
              type="text"
              placeholder="Subject"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <input
              type="text"
              placeholder="Topic"
              required
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <input
              type="number"
              min={1}
              max={100}
              value={form.marks}
              onChange={(e) => setForm({ ...form, marks: Number(e.target.value) || 4 })}
              className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              placeholder="Marks"
            />
            <AppSelect
              label="Question Type"
              value={form.questionType}
              onChange={(e) => setForm({ ...form, questionType: e.target.value as QuestionBankType })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              {TYPES.filter((t) => t !== 'All').map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </AppSelect>
            <AppSelect
              label="Source Status"
              value={form.sourceStatus}
              onChange={(e) => setForm({ ...form, sourceStatus: e.target.value as QuestionSourceStatus })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="official_past_paper">Official Past Paper</option>
              <option value="sample_item">Sample Item</option>
              <option value="ai_practice">AI-Generated Practice</option>
            </AppSelect>
            <input
              type="number"
              min={1995}
              max={2035}
              value={form.year}
              onChange={(e) => setForm({ ...form, year: Number(e.target.value) || 2025 })}
              className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <input
              type="text"
              placeholder="Command Word"
              value={form.commandWord}
              onChange={(e) => setForm({ ...form, commandWord: e.target.value })}
              className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <textarea
            rows={3}
            required
            placeholder="Question text..."
            value={form.questionText}
            onChange={(e) => setForm({ ...form, questionText: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Suggested answer / model response..."
            value={form.suggestedAnswer}
            onChange={(e) => setForm({ ...form, suggestedAnswer: e.target.value })}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save to Question Bank'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by topic, subtopic, command word, keyword, or year..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
          <AppSelect label="Filter by Class" value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100">
            {CLASSES.map((c) => <option key={c} value={c}>{c === 'All' ? 'All Classes' : c}</option>)}
          </AppSelect>
          <AppSelect label="Filter by Subject" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100">
            {subjectOptions.map((s) => <option key={s} value={s}>{s === 'All' ? 'All Subjects' : s}</option>)}
          </AppSelect>
          <AppSelect label="Filter by Type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'All' | QuestionBankType)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100">
            {TYPES.map((t) => <option key={t} value={t}>{t === 'All' ? 'All Types' : t}</option>)}
          </AppSelect>
          <AppSelect label="Filter by Difficulty" value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100">
            <option value="All">All Levels</option>
            <option value="Foundational">Foundational</option>
            <option value="Standard CBC">Standard CBC</option>
            <option value="Challenging">Challenging</option>
          </AppSelect>
          <AppSelect label="Filter by Source" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value as 'All' | QuestionSourceStatus)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100">
            <option value="All">All Sources</option>
            <option value="official_past_paper">Official Past Papers</option>
            <option value="sample_item">Sample Items</option>
            <option value="ai_practice">AI Practice</option>
          </AppSelect>
          <button
            type="button"
            onClick={() => setOnlyBookmarked((v) => !v)}
            className={`h-9 px-2.5 rounded-lg border text-xs font-semibold ${
              onlyBookmarked
                ? 'bg-[#0b1d36] text-white border-[#0b1d36]'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Saved / Bookmarked
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Showing {filtered.length} question{filtered.length === 1 ? '' : 's'}
          {loading ? ' · syncing shared bank...' : ''}
        </p>
      </div>

      {/* Results */}
      <div className="space-y-4">
        {filtered.map((item) => {
          const isBookmarked = bookmarkedSet.has(item.id);
          const isOffline = offlineIds.includes(item.id);
          const revealed = Boolean(revealedIds[item.id]);
          const canDelete = item.ownerId !== 'system' && user && (isAdmin || item.ownerId === user.uid);

          return (
            <div
              key={item.id}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.classLevel} · {item.subject} · {item.topic} · {item.year} · {item.marks} marks
                  </p>
                  <p className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
                    {SOURCE_LABEL[item.sourceStatus]}
                    {item.sourceLabel ? ` (${item.sourceLabel})` : ''} · {item.questionType} · {item.difficulty}
                    {item.commandWord ? ` · ${item.commandWord}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void toggleBookmark(item)}
                    className={`p-1.5 rounded-lg border text-xs ${
                      isBookmarked
                        ? 'border-[#0d6a45] text-[#0d6a45] bg-emerald-50 dark:bg-emerald-950/40'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                    title="Bookmark question"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveOffline(item)}
                    className={`p-1.5 rounded-lg border text-xs ${
                      isOffline
                        ? 'border-[#0b1d36] text-[#0b1d36] dark:border-slate-300 dark:text-white bg-slate-100 dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                    title="Save offline"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500"
                      title="Delete question"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                {item.questionText}
              </p>

              {item.options && item.options.length > 0 && (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300 pl-1">
                  {item.options.map((opt, idx) => (
                    <li key={idx}>{opt}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRevealedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300 hover:underline"
                >
                  {revealed ? 'Hide answer & guide' : 'Show answer & guide'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenInMaster({
                      classLevel: item.classLevel,
                      subject: item.subject,
                      topic: item.topic,
                      marks: item.marks,
                      questionText: item.questionText,
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Analyse in UNEB Master</span>
                </button>
              </div>

              {revealed && (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-sm">
                  {item.suggestedAnswer && (
                    <div>
                      <p className="text-xs font-bold text-[#0b1d36] dark:text-white">Suggested Answer</p>
                      <p className="text-slate-700 dark:text-slate-200 mt-0.5">{item.suggestedAnswer}</p>
                    </div>
                  )}
                  {item.markingGuide && (
                    <div>
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Marking Guide</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{item.markingGuide}</p>
                    </div>
                  )}
                  {item.explanation && (
                    <div>
                      <p className="text-xs font-bold text-[#0d6a45] dark:text-emerald-400">Examiner Tip</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{item.explanation}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
            No matching questions found. Try clearing one of the filters.
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
