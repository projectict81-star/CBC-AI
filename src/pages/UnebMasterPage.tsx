import { useRef, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import {
  AlertTriangle,
  BookOpenCheck,
  FileText,
  ImagePlus,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { SpeakButton, VoiceInputButton } from '../components/VoiceControls';
import { useAuth } from '../lib/authContext';
import { ApiError, compressImageFile, type ImageUploadPayload } from '../lib/api';
import {
  callFlashcardsGenerateApi,
  callUnebMasterApi,
  type UnebMasterAnalysis,
} from '../lib/unebApi';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import { saveFlashcard, saveMistakeEntry } from '../lib/db';
import { matchExamItemMappings } from '../shared/examItemIndex';
import {
  deleteSavedExplanationOffline,
  enqueueSyncOp,
  listSavedExplanationsOffline,
  saveExplanationOffline,
  useOnlineStatus,
  type SavedExplanationItem,
} from '../lib/offlineStore';

const ALL_CLASSES = ['P5', 'P6', 'P7', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
const SUBJECT_OPTIONS = [
  'Auto-detect',
  'Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Geography',
  'History & Political Education',
  'Christian Religious Education',
  'Islamic Religious Education',
  'English Language',
  'Literature in English',
  'Entrepreneurship',
  'Agriculture',
  'Technology and Design',
  'Physical Education',
  'ICT',
  'Economics',
];

type InputTab = 'text' | 'image' | 'pdf';
type MasterMode = 'LEARN MODE' | 'EXAMINATION MODE' | 'PRACTICE MODE';

export interface UnebMasterSeed {
  classLevel?: string;
  subject?: string;
  topic?: string;
  marks?: number | null;
  questionText?: string;
}

export function UnebMasterPage({
  seed,
  onClearSeed,
  onOpenStudyHub,
}: {
  seed?: UnebMasterSeed | null;
  onClearSeed?: () => void;
  onOpenStudyHub?: (tab: 'mistakes' | 'flashcards') => void;
}) {
  const { user, profile, examItemMappings } = useAuth();
  const { online } = useOnlineStatus();

  const [inputTab, setInputTab] = useState<InputTab>('text');
  const [mode, setMode] = useState<MasterMode>('LEARN MODE');
  const [classLevel, setClassLevel] = useState<string>(seed?.classLevel || profile?.classLevel || 'S4');
  const [subjectHint, setSubjectHint] = useState<string>(seed?.subject || 'Auto-detect');
  const [topicHint, setTopicHint] = useState<string>(seed?.topic || '');
  const [marksHint, setMarksHint] = useState<string>(seed?.marks ? String(seed.marks) : '');
  const [questionText, setQuestionText] = useState<string>(seed?.questionText || '');
  const [studentAttempt, setStudentAttempt] = useState<string>('');

  const [images, setImages] = useState<Array<ImageUploadPayload & { previewUrl: string; name: string }>>([]);
  const [pdfFile, setPdfFile] = useState<{ base64: string; name: string; sizeKb: number } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [result, setResult] = useState<{ analysis: UnebMasterAnalysis; modelUsed?: string; cached?: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [makingCards, setMakingCards] = useState(false);

  const [savedOffline, setSavedOffline] = useState<SavedExplanationItem[]>(() =>
    listSavedExplanationsOffline()
  );
  const [showSavedPanel, setShowSavedPanel] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  if (seed && seed.questionText && questionText !== seed.questionText && !result && !loading) {
    setQuestionText(seed.questionText);
    if (seed.classLevel) setClassLevel(seed.classLevel);
    if (seed.subject) setSubjectHint(seed.subject);
    if (seed.topic) setTopicHint(seed.topic);
    if (seed.marks) setMarksHint(String(seed.marks));
    onClearSeed?.();
  }

  function showNotice(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  }

  async function handleImageSelect(files: FileList | null) {
    if (!files) return;
    setError(null);
    const remaining = 4 - images.length;
    if (remaining <= 0) {
      setError({ message: 'Maximum of 4 exam page photos per request.', retryable: false });
      return;
    }
    const next: Array<ImageUploadPayload & { previewUrl: string; name: string }> = [];
    for (const file of Array.from(files).slice(0, remaining)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const compressed = await compressImageFile(file);
        next.push({ ...compressed, name: file.name });
      } catch {
        setError({ message: `Could not read ${file.name}.`, retryable: false });
      }
    }
    setImages((prev) => [...prev, ...next]);
    if (imgInputRef.current) imgInputRef.current.value = '';
  }

  async function handlePdfSelect(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setError(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError({ message: 'Please choose a valid PDF document (.pdf).', retryable: false });
      return;
    }
    if (file.size > 7.5 * 1024 * 1024) {
      setError({
        message: 'This PDF exceeds 7.5 MB. Please upload a smaller paper or take photos of the specific pages.',
        retryable: false,
      });
      return;
    }
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read PDF'));
        reader.onload = () => {
          const str = String(reader.result || '');
          const idx = str.indexOf(',');
          resolve(idx >= 0 ? str.slice(idx + 1) : str);
        };
        reader.readAsDataURL(file);
      });
      setPdfFile({ base64, name: file.name, sizeKb: Math.round(file.size / 1024) });
    } catch {
      setError({ message: 'Could not read PDF file.', retryable: false });
    } finally {
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  }

  async function runAnalysis() {
    if (loading) return;
    const hasText = questionText.trim().length > 0;
    const hasImgs = images.length > 0;
    const hasPdf = Boolean(pdfFile);
    if (!hasText && !hasImgs && !hasPdf) {
      setError({
        message: 'Type a question, attach an exam photo, or upload a PDF document to analyse.',
        retryable: false,
      });
      return;
    }
    if (!online || isLikelyStaticHost()) {
      setError({
        message: !online
          ? 'You are offline. Live AI analysis needs internet, but you can open your saved explanations below.'
          : STATIC_HOST_405_MESSAGE,
        retryable: !isLikelyStaticHost(),
      });
      setShowSavedPanel(true);
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setLoading(true);
    setError(null);
    try {
      const parsedMarks = marksHint.trim() ? Number(marksHint) : null;
      const itemMatch = matchExamItemMappings(examItemMappings, {
        subject: subjectHint,
        classLevel,
        queryText: `${topicHint} ${questionText}`.trim(),
      });
      const res = await callUnebMasterApi(
        {
          mode,
          classLevel,
          subjectHint,
          topicHint: topicHint.trim(),
          marksHint: parsedMarks && Number.isFinite(parsedMarks) ? Math.round(parsedMarks) : null,
          questionText: questionText.trim(),
          studentAttempt: mode === 'PRACTICE MODE' ? studentAttempt.trim() : undefined,
          images: hasImgs ? images.map(({ base64, mimeType }) => ({ base64, mimeType })) : undefined,
          documentBase64: hasPdf ? pdfFile!.base64 : undefined,
          documentMimeType: hasPdf ? 'application/pdf' : undefined,
          documentName: hasPdf ? pdfFile!.name : undefined,
          examItemMappings: itemMatch.matches,
          availablePaperLabels: itemMatch.availablePapers,
        },
        ac.signal
      );
      setResult(res);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError({
        message: apiErr?.message || 'Unable to analyse this question. Please retry.',
        retryable: apiErr ? apiErr.retryable : true,
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSaveOffline() {
    if (!result) return;
    const a = result.analysis;
    const compiled = [
      `## Extracted Question\n${a.extractedQuestion}`,
      `## Required Answering Approach (${a.commandWord} · ${a.marksAllocated})\n${a.requiredApproach}`,
      `## Step-by-Step Explanation\n${a.stepByStepExplanation}`,
      a.finalExamAnswer ? `## Final Exam-Style Answer\n${a.finalExamAnswer}` : '',
      a.additionalExplanation ? `## Additional Explanation\n${a.additionalExplanation}` : '',
      a.commonMistakes.length ? `## Common Mistakes\n${a.commonMistakes.map((m) => `- ${m}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    saveExplanationOffline({
      title: `${a.subject}: ${a.topic}`,
      subject: a.subject,
      classLevel,
      topic: a.topic,
      commandWord: a.commandWord,
      marks: marksHint.trim() ? Number(marksHint) || null : null,
      mode,
      content: compiled,
    });
    setSavedOffline(listSavedExplanationsOffline());
    showNotice('Saved explanation to this device for offline revision.');
  }

  async function handleSaveMistake() {
    if (!result) return;
    const a = result.analysis;
    const payload = {
      classLevel,
      subject: a.subject || subjectHint || 'General CBC',
      topic: a.topic || 'General',
      originalQuestion: a.extractedQuestion || questionText || 'Uploaded question',
      studentAnswer: studentAttempt.trim() || undefined,
      improvedAnswer: a.finalExamAnswer || a.stepByStepExplanation,
      explanation: a.requiredApproach,
      recommendedRevision: a.commonMistakes[0] || 'Review command-word depth and key terminology.',
      mastered: false,
    };
    if (user && online) {
      try {
        await saveMistakeEntry(user.uid, payload);
        showNotice('Saved to your Mistake Notebook.');
        return;
      } catch {
        // Fallback to offline queue
      }
    }
    enqueueSyncOp({ ownerUid: user?.uid, kind: 'save_mistake', payload });
    showNotice('Saved offline to queue. Will sync when you sign in online.');
  }

  async function handleCreateFlashcards() {
    if (!result || makingCards) return;
    if (!online || isLikelyStaticHost()) {
      showNotice(
        !online
          ? 'Connect to the internet to generate AI flashcards.'
          : STATIC_HOST_405_MESSAGE
      );
      return;
    }
    setMakingCards(true);
    try {
      const a = result.analysis;
      const res = await callFlashcardsGenerateApi({
        classLevel,
        subject: a.subject || 'General CBC',
        topic: a.topic || 'Revision',
        sourceText: `${a.extractedQuestion}\n\n${a.finalExamAnswer}\n\n${a.stepByStepExplanation}`.slice(0, 4500),
        count: 4,
      });
      let savedCount = 0;
      for (const card of res.cards) {
        const fcPayload = {
          classLevel,
          subject: a.subject || 'General CBC',
          topic: a.topic || 'Revision',
          front: card.front,
          back: card.back,
          hint: card.hint,
          bookmarked: false,
          easeFactor: 2.5,
          intervalDays: 0,
          repetitions: 0,
          nextReviewAtMs: Date.now(),
        };
        if (user && online) {
          await saveFlashcard(user.uid, fcPayload);
        } else {
          enqueueSyncOp({ ownerUid: user?.uid, kind: 'save_flashcard', payload: fcPayload });
        }
        savedCount += 1;
      }
      showNotice(`Created ${savedCount} revision flashcards in Study Hub.`);
      onOpenStudyHub?.('flashcards');
    } catch {
      showNotice('Could not generate flashcards right now.');
    } finally {
      setMakingCards(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
            Type · Exam Photo · PDF Document
          </p>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-0.5">
            UNEB Examination Master
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Extract questions, decode command words &amp; marks, and switch between Learn, Examination, and Practice modes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSavedPanel((v) => !v)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Saved Offline ({savedOffline.length})</span>
        </button>
      </div>

      {!online && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Offline mode: live AI extraction needs internet, while saved explanations remain readable below.</span>
        </div>
      )}

      {toast && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          {toast}
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {([
          { id: 'LEARN MODE', title: 'Learn Mode', desc: 'Deep explanation & why each step works' },
          { id: 'EXAMINATION MODE', title: 'Examination Mode', desc: 'Crisp, marks-calibrated UNEB answer' },
          { id: 'PRACTICE MODE', title: 'Practice Mode', desc: 'Submit your attempt for honest guidance' },
        ] as const).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`text-left p-3.5 rounded-xl border transition-colors ${
              mode === m.id
                ? 'bg-[#0b1d36] dark:bg-[#0d6a45] text-white border-[#0b1d36] dark:border-[#0d6a45]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#0d6a45]'
            }`}
          >
            <p className="text-sm font-bold">{m.title}</p>
            <p className={`text-xs mt-0.5 ${mode === m.id ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
              {m.desc}
            </p>
          </button>
        ))}
      </div>

      {/* Input Composer */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Class</span>
            <AppSelect
              label="Select Class"
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              {ALL_CLASSES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AppSelect>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Subject</span>
            <AppSelect
              label="Select Subject"
              value={subjectHint}
              onChange={(e) => setSubjectHint(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              {SUBJECT_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </AppSelect>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Topic (optional)</span>
            <input
              type="text"
              value={topicHint}
              onChange={(e) => setTopicHint(e.target.value)}
              placeholder="Auto-detect"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Marks (optional)</span>
            <input
              type="number"
              min={1}
              max={100}
              value={marksHint}
              onChange={(e) => setMarksHint(e.target.value)}
              placeholder="e.g. 6"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
            />
          </label>
        </div>

        {/* Input Source Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {([
            { id: 'text', label: 'Type Question', icon: BookOpenCheck },
            { id: 'image', label: `Photo(s) (${images.length}/4)`, icon: ImagePlus },
            { id: 'pdf', label: pdfFile ? 'PDF Attached' : 'Upload PDF', icon: FileText },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInputTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  inputTab === t.id
                    ? 'bg-[#0d6a45] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {inputTab === 'text' && (
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <textarea
                rows={4}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Paste or type a UNEB/CBC exam question (e.g. 'Discuss four challenges facing urbanisation in Kampala and suggest practical solutions. (10 marks)')..."
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm resize-y"
              />
              <VoiceInputButton
                onTranscribed={(txt) => setQuestionText((prev) => (prev ? `${prev} ${txt}` : txt))}
                disabled={loading}
              />
            </div>
          </div>
        )}

        {inputTab === 'image' && (
          <div className="space-y-3">
            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => void handleImageSelect(e.target.files)}
            />
            <button
              type="button"
              onClick={() => imgInputRef.current?.click()}
              className="w-full py-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-center hover:border-[#0d6a45] transition-colors"
            >
              <ImagePlus className="h-6 w-6 mx-auto text-slate-400" />
              <p className="text-sm font-medium mt-2">Click to upload up to 4 exam page photos</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Blurry or unreadable sections will be flagged transparently—never guessed.
              </p>
            </button>
            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {images.map((img, i) => (
                  <div key={`${img.name}-${i}`} className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                    <img src={img.previewUrl} alt={`Page ${i + 1}`} className="h-24 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute top-1 right-1 p-1 rounded bg-slate-950/75 text-white"
                      aria-label="Remove photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {inputTab === 'pdf' && (
          <div className="space-y-3">
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => void handlePdfSelect(e.target.files)}
            />
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              className="w-full py-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-center hover:border-[#0d6a45] transition-colors"
            >
              <FileText className="h-6 w-6 mx-auto text-slate-400" />
              <p className="text-sm font-medium mt-2">Upload a PDF examination paper (max 7.5 MB)</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tip: specify which question number to focus on in the notes field if the PDF has multiple pages.
              </p>
            </button>
            {pdfFile && (
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
                <span className="font-medium truncate">
                  {pdfFile.name} · {pdfFile.sizeKb} KB
                </span>
                <button
                  type="button"
                  onClick={() => setPdfFile(null)}
                  className="text-red-600 hover:underline ml-3 shrink-0"
                >
                  Remove
                </button>
              </div>
            )}
            <input
              type="text"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Optional instruction (e.g. 'Focus on Question 2(b) only')"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
        )}

        {mode === 'PRACTICE MODE' && (
          <label className="block space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Your Draft Attempt (optional — reviewed constructively)
            </span>
            <textarea
              rows={3}
              value={studentAttempt}
              onChange={(e) => setStudentAttempt(e.target.value)}
              placeholder="Write your own answer here before revealing the full exam-style response..."
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </label>
        )}

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
            <span>{error.message}</span>
            {error.retryable && (
              <button
                type="button"
                onClick={() => void runAnalysis()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-700 text-white font-semibold shrink-0"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            AI responses provide study guidance and are not official UNEB marking schemes.
          </p>
          <div className="flex items-center gap-2">
            {loading && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Cancel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void runAnalysis()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-sm font-semibold disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{loading ? 'Analysing...' : 'Analyse Question'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Analysis Output */}
      {result && (
        <div className="space-y-5">
          {result.analysis.unreadableWarnings?.length > 0 && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-bold">Unreadable / Uncertain Parts Flagged</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {result.analysis.unreadableWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {result.analysis.subject} · {result.analysis.topic} · {result.analysis.subtopic}
                </p>
                <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white mt-0.5">
                  Command Word: {result.analysis.commandWord} · {result.analysis.marksAllocated}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {result.analysis.sourceBasis}
                  {result.cached ? ' · Cached' : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <SpeakButton
                  text={`${result.analysis.requiredApproach}. ${result.analysis.finalExamAnswer}`}
                  language="English"
                />
                <button
                  type="button"
                  onClick={handleSaveOffline}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Save Offline
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveMistake()}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Save to Mistakes
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateFlashcards()}
                  disabled={makingCards}
                  className="px-3 py-1.5 rounded-lg bg-[#0b1d36] dark:bg-[#0d6a45] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {makingCards ? 'Creating...' : 'Make Flashcards'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Extracted Question
                </h3>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-sm">
                  <MathMarkdown content={result.analysis.extractedQuestion} />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#0d6a45] dark:text-emerald-400">
                  Required Answering Approach
                </h3>
                <div className="rounded-lg bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 p-3.5 text-sm">
                  <MathMarkdown content={result.analysis.requiredApproach} />
                </div>
              </div>
            </div>

            {result.analysis.attemptFeedback && (
              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                  Feedback on Your Attempt
                </h3>
                <MathMarkdown content={result.analysis.attemptFeedback} />
              </div>
            )}

            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Step-by-Step Explanation
              </h3>
              <MathMarkdown content={result.analysis.stepByStepExplanation} />
            </div>

            {result.analysis.finalExamAnswer && (
              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#0b1d36] dark:text-white">
                  Final Exam-Style Answer
                </h3>
                <div className="rounded-lg border-l-4 border-[#0d6a45] bg-slate-50 dark:bg-slate-950 p-4">
                  <MathMarkdown content={result.analysis.finalExamAnswer} />
                </div>
              </div>
            )}

            {result.analysis.additionalExplanation && (
              <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Additional Explanation &amp; Real-Life Link
                </h3>
                <MathMarkdown content={result.analysis.additionalExplanation} />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              {result.analysis.commonMistakes?.length > 0 && (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Common Mistakes to Avoid
                  </h3>
                  <ul className="list-disc pl-4 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                    {result.analysis.commonMistakes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              {result.analysis.similarPracticeQuestion && (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-4 space-y-2 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#0d6a45] dark:text-emerald-400">
                      Similar Practice Question
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-200 mt-1.5">
                      {result.analysis.similarPracticeQuestion}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuestionText(result.analysis.similarPracticeQuestion);
                      setMode('PRACTICE MODE');
                      setInputTab('text');
                      setStudentAttempt('');
                      setResult(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="mt-3 self-start text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline"
                  >
                    Practise this question →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Saved Offline Explanations Drawer */}
      {showSavedPanel && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
              Saved Explanations (Available Offline)
            </h2>
            <button
              type="button"
              onClick={() => setShowSavedPanel(false)}
              className="text-xs text-slate-500 hover:underline"
            >
              Hide
            </button>
          </div>
          {savedOffline.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No explanations saved offline yet. Analyse a question and click “Save Offline”.
            </p>
          ) : (
            <div className="space-y-3">
              {savedOffline.map((item) => (
                <details
                  key={item.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50 dark:bg-slate-950"
                >
                  <summary className="cursor-pointer flex items-center justify-between gap-2 text-sm font-semibold">
                    <span>
                      {item.classLevel} · {item.title} · {item.commandWord}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        deleteSavedExplanationOffline(item.id);
                        setSavedOffline(listSavedExplanationsOffline());
                      }}
                      className="text-red-500 p-1"
                      aria-label="Delete saved explanation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </summary>
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-sm">
                    <MathMarkdown content={item.content} />
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
