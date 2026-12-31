import { useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppSelect } from './CustomSelect';
import { useAuth } from '../lib/authContext';
import {
  deleteExamItemMapping,
  saveExamItemMapping,
} from '../lib/db';
import {
  compressImageFile,
  extractExamItemsApi,
  type ExtractedExamItemDraft,
  type ImageUploadPayload,
} from '../lib/api';
import {
  searchExamItemIndex,
  type ExamItemMappingSnippet,
  type ExamItemSourceType,
  type ExamItemVerificationStatus,
} from '../shared/examItemIndex';
import { SUBJECTS_BY_LEVEL } from '../shared/curriculumData';

const ALL_SUBJECTS = Array.from(
  new Set([
    ...SUBJECTS_BY_LEVEL['Lower Secondary'],
    ...SUBJECTS_BY_LEVEL['Upper Secondary'],
  ])
).sort();

const CLASSES = ['All', 'P5', 'P6', 'P7', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
const EXAM_TYPES = ['All', 'UCE CBC', 'UACE', 'PLE', 'CBC Sample Set', 'UACE Sample Set', 'School Mock'];
const PAPERS = ['All', 'Paper 1', 'Paper 2', 'Paper 3', 'Paper 1 (Sample)', 'Paper 2 (Sample)'];
const FORMATS = ['Scenario-Based', 'Structured', 'Short Answer', 'Essay', 'Mathematics', 'Practical', 'MCQ'];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const str = String(reader.result || '');
      const comma = str.indexOf(',');
      resolve(comma >= 0 ? str.slice(comma + 1) : str);
    };
    reader.readAsDataURL(file);
  });
}

export function ExamItemIndexPanel({
  mode = 'browse',
  onOpenInMaster,
}: {
  mode?: 'browse' | 'admin';
  onOpenInMaster?: (seed: {
    classLevel: string;
    subject: string;
    topic: string;
    marks: number;
    questionText: string;
  }) => void;
}) {
  const {
    user,
    profile,
    isAdmin,
    examItemMappings,
    cloudExamItemRecords,
    refreshExamItemMappings,
  } = useAuth();

  const canManage = Boolean(user && (isAdmin || profile?.role === 'teacher'));
  const showManageControls = canManage;

  const [direction, setDirection] = useState<'topic_to_item' | 'item_to_topic'>('topic_to_item');
  const [queryText, setQueryText] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [classFilter, setClassFilter] = useState('All');
  const [examTypeFilter, setExamTypeFilter] = useState('All');
  const [paperFilter, setPaperFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [cmdFilter, setCmdFilter] = useState('ALL');

  const [activeTool, setActiveTool] = useState<'none' | 'manual' | 'extract'>(
    mode === 'admin' ? 'extract' : 'none'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Manual Entry Form
  const [manual, setManual] = useState({
    subject: 'Chemistry',
    classLevel: 'S4',
    examType: 'UCE CBC',
    paper: 'Paper 1',
    year: new Date().getFullYear(),
    itemNumber: 'Item 1',
    mainTopic: '',
    subtopicsText: '',
    competenciesText: '',
    commandWordsText: 'EXPLAIN',
    questionFormat: 'Scenario-Based',
    marks: '',
    questionText: '',
    expectedApproach: '',
    sourceDocument: '',
    sourcePage: '',
    sourceType: (isAdmin ? 'official_past_paper' : 'sample_assessment_paper') as ExamItemSourceType,
    verificationStatus: (isAdmin ? 'Verified' : 'Pending Verification') as ExamItemVerificationStatus,
  });

  // Extract from PDF / Image / Text
  const [extMeta, setExtMeta] = useState({
    subject: 'Biology',
    classLevel: 'S4',
    examType: 'UCE CBC',
    paper: 'Paper 1',
    year: new Date().getFullYear(),
    sourceDocument: '',
    sourceType: (isAdmin ? 'official_past_paper' : 'sample_assessment_paper') as ExamItemSourceType,
    verificationStatus: (isAdmin ? 'Verified' : 'Pending Verification') as ExamItemVerificationStatus,
    rawText: '',
  });
  const [extPdf, setExtPdf] = useState<{ name: string; base64: string } | null>(null);
  const [extImages, setExtImages] = useState<Array<ImageUploadPayload & { name: string }>>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractedDrafts, setExtractedDrafts] = useState<
    Array<ExtractedExamItemDraft & { selected: boolean }>
  >([]);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const cloudIdSet = useMemo(
    () => new Set(cloudExamItemRecords.map((r) => r.id)),
    [cloudExamItemRecords]
  );

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(examItemMappings.map((m) => String(m.year)))).sort(
      (a, b) => Number(b) - Number(a)
    );
    return ['All', ...years];
  }, [examItemMappings]);

  const availableCommands = useMemo(() => {
    const cmds = new Set<string>();
    for (const m of examItemMappings) {
      for (const c of m.commandWords || []) cmds.add(c.toUpperCase());
    }
    return ['ALL', ...Array.from(cmds).sort()];
  }, [examItemMappings]);

  const filteredResults = useMemo(
    () =>
      searchExamItemIndex(examItemMappings, {
        direction,
        queryText,
        subject: subjectFilter,
        classLevel: classFilter,
        paper: paperFilter,
        year: yearFilter,
        examType: examTypeFilter,
        commandWord: cmdFilter,
      }),
    [
      examItemMappings,
      direction,
      queryText,
      subjectFilter,
      classFilter,
      paperFilter,
      yearFilter,
      examTypeFilter,
      cmdFilter,
    ]
  );

  const groupedResults = useMemo(() => {
    const map = new Map<string, ExamItemMappingSnippet[]>();
    for (const item of filteredResults) {
      const key = `${item.year} · ${item.examType} · ${item.subject} · ${item.paper}`;
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [filteredResults]);

  const indexedPapersSummary = useMemo(() => {
    const subjectItems =
      subjectFilter === 'All'
        ? examItemMappings
        : examItemMappings.filter((m) => m.subject.toLowerCase() === subjectFilter.toLowerCase());
    return Array.from(
      new Set(
        subjectItems.map(
          (m) =>
            `${m.year} ${m.examType} ${m.subject} ${m.paper} (${m.verificationStatus})`
        )
      )
    ).sort();
  }, [examItemMappings, subjectFilter]);

  function showNotice(msg: string) {
    setError(null);
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 5000);
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !canManage || saving) return;
    if (
      !manual.itemNumber.trim() ||
      !manual.mainTopic.trim() ||
      manual.questionText.trim().length < 5 ||
      !manual.sourceDocument.trim()
    ) {
      setError('Fill in item number, main topic, question text, and source document name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const safeSourceType: ExamItemSourceType = isAdmin
        ? manual.sourceType
        : manual.sourceType === 'teacher_mock'
          ? 'teacher_mock'
          : 'sample_assessment_paper';
      const safeVerification: ExamItemVerificationStatus = isAdmin
        ? manual.verificationStatus
        : safeSourceType === 'sample_assessment_paper'
          ? 'Sample (Not Official UNEB)'
          : 'Pending Verification';
      const parsedMarks = manual.marks.trim() ? Number(manual.marks) : null;
      await saveExamItemMapping(user.uid, {
        subject: manual.subject,
        classLevel: manual.classLevel,
        examType: manual.examType,
        paper: manual.paper,
        year: Number(manual.year) || new Date().getFullYear(),
        itemNumber: manual.itemNumber.trim(),
        questionText: manual.questionText.trim(),
        mainTopic: manual.mainTopic.trim(),
        subtopics: manual.subtopicsText.split(',').map((s) => s.trim()).filter(Boolean),
        competencies: manual.competenciesText.split(';').map((s) => s.trim()).filter(Boolean),
        commandWords: manual.commandWordsText.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
        questionFormat: manual.questionFormat,
        marks: parsedMarks !== null && Number.isFinite(parsedMarks) ? parsedMarks : null,
        expectedApproach: manual.expectedApproach.trim() || 'Follow the command word and subject structure.',
        sourceDocument: manual.sourceDocument.trim(),
        sourcePage: manual.sourcePage.trim() || undefined,
        sourceType: safeSourceType,
        verificationStatus: safeVerification,
        visibility: 'public',
      });
      await refreshExamItemMappings();
      setManual((prev) => ({
        ...prev,
        itemNumber: '',
        mainTopic: '',
        subtopicsText: '',
        competenciesText: '',
        marks: '',
        questionText: '',
        expectedApproach: '',
        sourcePage: '',
      }));
      showNotice('Exam item mapping saved and indexed for bidirectional search.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save exam item mapping.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setError('Please select a PDF document.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('PDF file must be 10 MB or smaller.');
      return;
    }
    try {
      const base64 = await readFileAsBase64(file);
      setExtPdf({ name: file.name, base64 });
      if (!extMeta.sourceDocument.trim()) {
        setExtMeta((prev) => ({ ...prev, sourceDocument: file.name.replace(/\.pdf$/i, '') }));
      }
      setError(null);
    } catch {
      setError('Could not read PDF file.');
    }
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 4);
    if (!files.length) return;
    try {
      const processed: Array<ImageUploadPayload & { name: string }> = [];
      for (const f of files) {
        const res = await compressImageFile(f);
        processed.push({ base64: res.base64, mimeType: res.mimeType, name: f.name });
      }
      setExtImages(processed);
      setError(null);
    } catch {
      setError('Could not read image file(s).');
    }
  }

  async function handleExtractItems() {
    if (!extMeta.sourceDocument.trim()) {
      setError('Enter the exact source document title (e.g. "2024 UCE Chemistry Paper 1") first.');
      return;
    }
    if (!extPdf && extImages.length === 0 && extMeta.rawText.trim().length < 15) {
      setError('Upload a PDF exam paper, attach exam photo(s), or paste the paper text first.');
      return;
    }
    setExtracting(true);
    setError(null);
    setExtractedDrafts([]);
    try {
      const res = await extractExamItemsApi({
        subject: extMeta.subject,
        classLevel: extMeta.classLevel,
        examType: extMeta.examType,
        paper: extMeta.paper,
        year: Number(extMeta.year) || new Date().getFullYear(),
        sourceDocument: extMeta.sourceDocument.trim(),
        rawText: extMeta.rawText.trim() || undefined,
        documentBase64: extPdf?.base64,
        documentMimeType: extPdf ? 'application/pdf' : undefined,
        images: extImages.length > 0 ? extImages.map(({ base64, mimeType }) => ({ base64, mimeType })) : undefined,
      });
      setExtractedDrafts(res.items.map((it) => ({ ...it, selected: true })));
      if (res.items.length === 0) {
        setError(res.extractionNote || 'No clearly numbered items were found in the uploaded source.');
      } else {
        showNotice(`Extracted ${res.items.length} numbered item(s). Review carefully before saving to the index.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed. Please retry.');
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveSelectedExtracted() {
    if (!user || !canManage || saving) return;
    const selected = extractedDrafts.filter((d) => d.selected);
    if (!selected.length) {
      setError('Select at least one extracted item to save.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const safeSourceType: ExamItemSourceType = isAdmin
        ? extMeta.sourceType
        : extMeta.sourceType === 'teacher_mock'
          ? 'teacher_mock'
          : 'sample_assessment_paper';
      const safeVerification: ExamItemVerificationStatus = isAdmin
        ? extMeta.verificationStatus
        : safeSourceType === 'sample_assessment_paper'
          ? 'Sample (Not Official UNEB)'
          : 'Pending Verification';

      for (const draft of selected) {
        await saveExamItemMapping(user.uid, {
          subject: extMeta.subject,
          classLevel: extMeta.classLevel,
          examType: extMeta.examType,
          paper: extMeta.paper,
          year: Number(extMeta.year) || new Date().getFullYear(),
          itemNumber: draft.itemNumber,
          questionText: draft.questionText,
          mainTopic: draft.mainTopic,
          subtopics: draft.subtopics,
          competencies: draft.competencies,
          commandWords: draft.commandWords,
          questionFormat: draft.questionFormat,
          marks: draft.marks,
          expectedApproach: draft.expectedApproach,
          sourceDocument: extMeta.sourceDocument.trim(),
          sourcePage: draft.sourcePage || undefined,
          sourceType: safeSourceType,
          verificationStatus: safeVerification,
          visibility: 'public',
        });
      }
      await refreshExamItemMappings();
      setExtractedDrafts([]);
      setExtPdf(null);
      setExtImages([]);
      setExtMeta((prev) => ({ ...prev, rawText: '' }));
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      if (imgInputRef.current) imgInputRef.current.value = '';
      showNotice(`Saved ${selected.length} indexed item(s) to the Exam Item Database.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed while saving extracted items.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: ExamItemMappingSnippet) {
    if (!cloudIdSet.has(item.id)) return;
    setError(null);
    try {
      await deleteExamItemMapping(item.id);
      await refreshExamItemMappings();
      setConfirmDeleteId(null);
      showNotice(`Removed ${item.itemNumber} from the cloud index.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Direction Toggle */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-[#0d6a45] dark:text-emerald-400" />
              Topic ↔ Examination Item Index
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Search in both directions across indexed papers: find exact item numbers for any topic, or inspect what topics and competencies a numbered item tests. Official UNEB papers are never guessed—only verified uploaded documents appear as official.
            </p>
          </div>
          {showManageControls && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'extract' ? 'none' : 'extract'))}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  activeTool === 'extract'
                    ? 'bg-[#0b1d36] text-white'
                    : 'bg-[#0d6a45] text-white hover:bg-[#0a5236]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Index Exam Paper
              </button>
              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'manual' ? 'none' : 'manual'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Single Item
              </button>
            </div>
          )}
        </div>

        {/* Notices */}
        {notice && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2 text-xs text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {/* Direction Switch & Search Input */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start shrink-0">
            <button
              type="button"
              onClick={() => setDirection('topic_to_item')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                direction === 'topic_to_item'
                  ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Topic → Item Number
            </button>
            <button
              type="button"
              onClick={() => setDirection('item_to_topic')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                direction === 'item_to_topic'
                  ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Item Number → Topic
            </button>
          </div>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={
                direction === 'topic_to_item'
                  ? 'Search topic, subtopic, or competency (e.g. enzymes, soil acidity, indirect rule)...'
                  : 'Enter exact item number (e.g. Item 1, Item 2, 1)...'
              }
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <AppSelect
            label="Subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Subjects</option>
            {ALL_SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </AppSelect>
          <AppSelect
            label="Class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            {CLASSES.map((c) => (
              <option key={c} value={c}>{c === 'All' ? 'All Classes' : c}</option>
            ))}
          </AppSelect>
          <AppSelect
            label="Exam Type"
            value={examTypeFilter}
            onChange={(e) => setExamTypeFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            {EXAM_TYPES.map((t) => (
              <option key={t} value={t}>{t === 'All' ? 'All Exam Types' : t}</option>
            ))}
          </AppSelect>
          <AppSelect
            label="Paper"
            value={paperFilter}
            onChange={(e) => setPaperFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            {PAPERS.map((p) => (
              <option key={p} value={p}>{p === 'All' ? 'All Papers' : p}</option>
            ))}
          </AppSelect>
          <AppSelect
            label="Year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>
            ))}
          </AppSelect>
          <AppSelect
            label="Command Word"
            value={cmdFilter}
            onChange={(e) => setCmdFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            {availableCommands.map((c) => (
              <option key={c} value={c}>{c === 'ALL' ? 'All Commands' : c}</option>
            ))}
          </AppSelect>
        </div>
      </div>

      {/* Extract from Exam Paper PDF / Image / Text */}
      {showManageControls && activeTool === 'extract' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#0d6a45]/30 dark:border-emerald-800/60 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0d6a45]" />
              Extract & Index Numbered Items from Exam Paper
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Upload a PDF paper (up to 10 MB), exam page photos, or paste text. The indexer preserves exact printed item numbers and leaves unreadable parts or unprinted marks blank rather than guessing.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <AppSelect
              label="Subject"
              value={extMeta.subject}
              onChange={(e) => setExtMeta((p) => ({ ...p, subject: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {ALL_SUBJECTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </AppSelect>
            <AppSelect
              label="Class"
              value={extMeta.classLevel}
              onChange={(e) => setExtMeta((p) => ({ ...p, classLevel: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {CLASSES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AppSelect>
            <input
              type="text"
              placeholder="Exam type (e.g. UCE CBC)"
              value={extMeta.examType}
              onChange={(e) => setExtMeta((p) => ({ ...p, examType: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Paper (e.g. Paper 1)"
                value={extMeta.paper}
                onChange={(e) => setExtMeta((p) => ({ ...p, paper: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="number"
                placeholder="Year"
                value={extMeta.year}
                onChange={(e) => setExtMeta((p) => ({ ...p, year: Number(e.target.value) || 2025 }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Exact Source Document Name (e.g. 2024 UNEB UCE Chemistry Paper 1)"
              value={extMeta.sourceDocument}
              onChange={(e) => setExtMeta((p) => ({ ...p, sourceDocument: e.target.value }))}
              className="sm:col-span-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <AppSelect
              label="Source Type"
              value={extMeta.sourceType}
              onChange={(e) => setExtMeta((p) => ({ ...p, sourceType: e.target.value as ExamItemSourceType }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {isAdmin && <option value="official_past_paper">Official Past Paper</option>}
              {isAdmin && <option value="verified_assessment_material">Verified Assessment Material</option>}
              <option value="sample_assessment_paper">Sample Assessment Paper</option>
              <option value="teacher_mock">Teacher / School Mock</option>
            </AppSelect>
            <AppSelect
              label="Verification Status"
              value={extMeta.verificationStatus}
              onChange={(e) => setExtMeta((p) => ({ ...p, verificationStatus: e.target.value as ExamItemVerificationStatus }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {isAdmin && <option value="Verified">Verified</option>}
              <option value="Sample (Not Official UNEB)">Sample (Not Official UNEB)</option>
              <option value="Pending Verification">Pending Verification</option>
            </AppSelect>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf"
              onChange={handlePdfUpload}
              className="hidden"
            />
            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {extPdf ? `PDF: ${extPdf.name}` : 'Upload PDF Paper'}
            </button>
            <button
              type="button"
              onClick={() => imgInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {extImages.length > 0 ? `${extImages.length} Photo(s) Attached` : 'Attach Page Photo(s)'}
            </button>
            {(extPdf || extImages.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setExtPdf(null);
                  setExtImages([]);
                  if (pdfInputRef.current) pdfInputRef.current.value = '';
                  if (imgInputRef.current) imgInputRef.current.value = '';
                }}
                className="text-xs text-rose-600 hover:underline"
              >
                Clear files
              </button>
            )}
          </div>

          <textarea
            rows={4}
            placeholder="Or paste exam paper text here with original item numbers (e.g. Item 1 ... Item 2 ...)..."
            value={extMeta.rawText}
            onChange={(e) => setExtMeta((p) => ({ ...p, rawText: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />

          <button
            type="button"
            disabled={extracting}
            onClick={handleExtractItems}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] disabled:opacity-60 text-white text-xs font-semibold"
          >
            {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {extracting ? 'Extracting items...' : 'Extract Numbered Items'}
          </button>

          {extractedDrafts.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold text-[#0b1d36] dark:text-white">
                  Review Extracted Drafts ({extractedDrafts.filter((d) => d.selected).length} selected)
                </p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveSelectedExtracted}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b1d36] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Save Selected to Index
                </button>
              </div>
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {extractedDrafts.map((d, idx) => (
                  <label
                    key={`${d.itemNumber}_${idx}`}
                    className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={d.selected}
                      onChange={(e) =>
                        setExtractedDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, selected: e.target.checked } : row))
                        )
                      }
                      className="mt-1 accent-[#0d6a45]"
                    />
                    <div className="space-y-1 text-xs flex-1">
                      <p className="font-bold text-[#0b1d36] dark:text-white">
                        {d.itemNumber} · {d.mainTopic}{' '}
                        <span className="font-normal text-slate-500">
                          ({d.questionFormat}
                          {d.marks !== null ? ` · ${d.marks} marks` : ''}
                          {d.sourcePage ? ` · p. ${d.sourcePage}` : ''})
                        </span>
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">{d.questionText}</p>
                      {d.subtopics.length > 0 && (
                        <p className="text-slate-500">Subtopics: {d.subtopics.join(', ')}</p>
                      )}
                      {d.commandWords.length > 0 && (
                        <p className="text-slate-500">Commands: {d.commandWords.join(', ')}</p>
                      )}
                      <p className="text-emerald-800 dark:text-emerald-300">
                        Approach: {d.expectedApproach}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Manual Single Item Entry Form */}
      {showManageControls && activeTool === 'manual' && (
        <form
          onSubmit={handleSaveManual}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
            Add Single Examination Item Mapping
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <AppSelect
              label="Subject"
              value={manual.subject}
              onChange={(e) => setManual((p) => ({ ...p, subject: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {ALL_SUBJECTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </AppSelect>
            <AppSelect
              label="Class"
              value={manual.classLevel}
              onChange={(e) => setManual((p) => ({ ...p, classLevel: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {CLASSES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AppSelect>
            <input
              type="text"
              required
              placeholder="Item Number (e.g. Item 1)"
              value={manual.itemNumber}
              onChange={(e) => setManual((p) => ({ ...p, itemNumber: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <AppSelect
              label="Question Format"
              value={manual.questionFormat}
              onChange={(e) => setManual((p) => ({ ...p, questionFormat: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {FORMATS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </AppSelect>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Exam Type (UCE CBC)"
              value={manual.examType}
              onChange={(e) => setManual((p) => ({ ...p, examType: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Paper (Paper 1)"
              value={manual.paper}
              onChange={(e) => setManual((p) => ({ ...p, paper: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="number"
              required
              placeholder="Year"
              value={manual.year}
              onChange={(e) => setManual((p) => ({ ...p, year: Number(e.target.value) || 2025 }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums"
            />
            <input
              type="number"
              placeholder="Marks (optional)"
              value={manual.marks}
              onChange={(e) => setManual((p) => ({ ...p, marks: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Main Topic (e.g. Chemical Bonding)"
              value={manual.mainTopic}
              onChange={(e) => setManual((p) => ({ ...p, mainTopic: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Subtopics (comma separated)"
              value={manual.subtopicsText}
              onChange={(e) => setManual((p) => ({ ...p, subtopicsText: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Competencies assessed (semicolon separated)"
              value={manual.competenciesText}
              onChange={(e) => setManual((p) => ({ ...p, competenciesText: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Command words (comma separated, e.g. EXPLAIN, SUGGEST)"
              value={manual.commandWordsText}
              onChange={(e) => setManual((p) => ({ ...p, commandWordsText: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={3}
            required
            placeholder="Exact question text from the source paper..."
            value={manual.questionText}
            onChange={(e) => setManual((p) => ({ ...p, questionText: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            required
            placeholder="Expected answering approach / subject structure..."
            value={manual.expectedApproach}
            onChange={(e) => setManual((p) => ({ ...p, expectedApproach: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Source Document Name"
              value={manual.sourceDocument}
              onChange={(e) => setManual((p) => ({ ...p, sourceDocument: e.target.value }))}
              className="sm:col-span-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Page No. (e.g. 2)"
              value={manual.sourcePage}
              onChange={(e) => setManual((p) => ({ ...p, sourcePage: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <AppSelect
              label="Source Type"
              value={manual.sourceType}
              onChange={(e) => setManual((p) => ({ ...p, sourceType: e.target.value as ExamItemSourceType }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {isAdmin && <option value="official_past_paper">Official Past Paper</option>}
              {isAdmin && <option value="verified_assessment_material">Verified Material</option>}
              <option value="sample_assessment_paper">Sample Paper</option>
              <option value="teacher_mock">Teacher Mock</option>
            </AppSelect>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] disabled:opacity-60 text-white text-xs font-semibold"
          >
            {saving ? 'Saving...' : 'Save Item to Index'}
          </button>
        </form>
      )}

      {/* Results Grouped by Year & Paper */}
      {groupedResults.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <p className="text-sm font-bold text-[#0b1d36] dark:text-white">
            Not yet verified in the indexed examination papers
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            No indexed item matched your search. Uganda CBC AI never invents or guesses unverified UNEB item numbers.
            {showManageControls
              ? ' Use "Index Exam Paper" above to upload and index the actual PDF paper or paste its questions.'
              : ' Ask your teacher or administrator to upload and index the official PDF paper.'}
          </p>
          {indexedPapersSummary.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Currently indexed paper(s)/set(s){subjectFilter !== 'All' ? ` for ${subjectFilter}` : ''}:
              </p>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc list-inside">
                {indexedPapersSummary.slice(0, 10).map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedResults.map(([groupLabel, items]) => (
            <div
              key={groupLabel}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0b1d36] dark:text-white flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#0d6a45]" />
                  {groupLabel}
                </p>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {items.length} indexed item{items.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const isOfficial =
                    (item.sourceType === 'official_past_paper' ||
                      item.sourceType === 'verified_assessment_material') &&
                    item.verificationStatus === 'Verified';
                  const canDelete = isAdmin && cloudIdSet.has(item.id);
                  return (
                    <div key={item.id} className="p-4 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#0d6a45] dark:text-emerald-400">
                              {item.itemNumber}
                            </span>
                            <span className="text-sm font-semibold text-[#0b1d36] dark:text-white">
                              {item.mainTopic}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {item.classLevel} · {item.questionFormat}
                              {item.marks ? ` · ${item.marks} marks` : ''}
                              {item.sourcePage ? ` · p. ${item.sourcePage}` : ''}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Source: {item.sourceDocument} ·{' '}
                            <span
                              className={
                                isOfficial
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              {item.verificationStatus}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {onOpenInMaster && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenInMaster({
                                  classLevel: item.classLevel,
                                  subject: item.subject,
                                  topic: item.mainTopic,
                                  marks: item.marks || 6,
                                  questionText: item.questionText,
                                })
                              }
                              className="px-2.5 py-1 rounded-md bg-[#0b1d36] hover:bg-slate-800 text-white text-[11px] font-medium"
                            >
                              Open in UNEB Master
                            </button>
                          )}
                          {canDelete &&
                            (confirmDeleteId === item.id ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600"
                                title="Delete indexed item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {item.questionText}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div className="space-y-1 text-slate-600 dark:text-slate-400">
                          {item.subtopics.length > 0 && (
                            <p>
                              <strong className="text-slate-700 dark:text-slate-200">Subtopics:</strong>{' '}
                              {item.subtopics.join(', ')}
                            </p>
                          )}
                          {item.competencies.length > 0 && (
                            <p>
                              <strong className="text-slate-700 dark:text-slate-200">Competencies:</strong>{' '}
                              {item.competencies.join('; ')}
                            </p>
                          )}
                          {item.commandWords.length > 0 && (
                            <p>
                              <strong className="text-slate-700 dark:text-slate-200">Command Words:</strong>{' '}
                              {item.commandWords.join(', ')}
                            </p>
                          )}
                        </div>
                        <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 p-2.5 text-emerald-950 dark:text-emerald-200">
                          <strong className="block mb-0.5">Expected Answering Approach:</strong>
                          {item.expectedApproach}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
