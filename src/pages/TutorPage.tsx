import { useEffect, useRef, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { safeExternalUrl } from '../lib/security';
import {
  Send,
  Plus,
  ImagePlus,
  X,
  Flag,
  Trash2,
  ExternalLink,
  Loader2,
  BookOpen,
  RotateCcw,
  StopCircle,
  ChevronDown,
} from 'lucide-react';
import {
  CLASSES_BY_LEVEL,
  CONVERSATION_MODES,
  MATH_TOPICS,
  SUBJECTS_BY_LEVEL,
  getEducationLevelForClass,
  type ConversationMode,
  type EducationLevel,
  type SupportedLanguage,
} from '../shared/curriculumData';
import { useAuth } from '../lib/authContext';
import {
  callTutorApi,
  compressImageFile,
  splitWhyGoodAnswer,
  type ImageUploadPayload,
  type SourceCitation,
} from '../lib/api';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import {
  addSessionMessage,
  createTutorSession,
  deleteTutorSession,
  listAnsweringTechniques,
  listSessionMessages,
  listTutorSessions,
  matchCurriculumSnippets,
  matchVerifiedEducationUpdates,
  matchVerifiedTechniques,
  recordLearningInteraction,
  saveLearningProfile,
  updateTutorSessionProgress,
  type AnsweringTechniqueRecord,
  type TutorSessionRecord,
} from '../lib/db';
import { matchExamItemMappings } from '../shared/examItemIndex';
import { matchResearchedResources } from '../shared/educationalResources';
import { createEmptyLearningProfile } from '../shared/learningProfile';
import { MathMarkdown } from '../components/MathMarkdown';
import { SpeakButton, VoiceInputButton } from '../components/VoiceControls';
import { QualityReportModal } from '../components/QualityReportModal';

interface AttachedPhoto extends ImageUploadPayload {
  id: string;
  previewUrl: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  hasImage?: boolean;
  curriculumAligned?: boolean;
  sources?: SourceCitation[];
  imagePreview?: string;
  imagePreviews?: string[];
  detectedSubject?: string;
  cached?: boolean;
  webSearchSkippedDueToQuota?: boolean;
}

export function TutorPage({
  tutorKind,
  seedContext,
  onClearSeed,
  onOpenExamSimulator,
}: {
  tutorKind: 'student' | 'math';
  seedContext?: { classLevel: string; subject: string; topic: string; mode?: string } | null;
  onClearSeed?: () => void;
  onOpenExamSimulator?: (ctx: { classLevel: string; subject: string; topic: string }) => void;
}) {
  const {
    user,
    profile,
    curriculumDocs,
    educationUpdates,
    examItemMappings,
    researchedResources,
    learningProfile,
    setLearningProfileState,
    lastCurriculumSyncDate,
    signInWithGoogle,
  } = useAuth();
  const [showProfileCard, setShowProfileCard] = useState(false);
  const initialLevel: EducationLevel = profile?.educationLevel || 'Lower Secondary';
  const initialClass = profile?.classLevel || (initialLevel === 'Primary' ? 'P6' : 'S1');

  const [educationLevel, setEducationLevel] = useState<EducationLevel>(initialLevel);
  const [classLevel, setClassLevel] = useState<string>(initialClass);
  const [subject, setSubject] = useState<string>(
    tutorKind === 'math' ? 'Mathematics' : SUBJECTS_BY_LEVEL[initialLevel][0]
  );
  const [topic, setTopic] = useState<string>(
    tutorKind === 'math' ? 'Fractions' : 'Whole numbers'
  );
  const [mode, setMode] = useState<ConversationMode>(
    tutorKind === 'math' ? 'Step-by-Step' : 'Teach Me'
  );
  const [language, setLanguage] = useState<SupportedLanguage>(
    profile?.preferredLanguage || 'English'
  );
  const [useWebGrounding, setUseWebGrounding] = useState(false);

  const [sessions, setSessions] = useState<TutorSessionRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(false);
  const [lastFailedSend, setLastFailedSend] = useState<{
    message: string;
    photos: AttachedPhoto[];
  } | null>(null);

  // Multi-page image upload (up to 4 exam paper pages / diagrams / handwritten work)
  const [attachedPhotos, setAttachedPhotos] = useState<AttachedPhoto[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const deletingIdsRef = useRef<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<string[]>([]);

  // Quality report modal
  const [reportExcerpt, setReportExcerpt] = useState<string | null>(null);
  const [verifiedTechs, setVerifiedTechs] = useState<AnsweringTechniqueRecord[]>([]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setVerifiedTechs([]);
      return () => {
        active = false;
      };
    }
    void listAnsweringTechniques()
      .then((rows) => {
        if (active) setVerifiedTechs(rows);
      })
      .catch(() => {
        // Non-fatal RAG fallback
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  useEffect(() => {
    if (seedContext) {
      const lvl = getEducationLevelForClass(seedContext.classLevel);
      setEducationLevel(lvl);
      setClassLevel(seedContext.classLevel);
      setSubject(tutorKind === 'math' ? 'Mathematics' : seedContext.subject);
      setTopic(seedContext.topic);
      if (seedContext.mode) {
        setMode(seedContext.mode as ConversationMode);
      }
      onClearSeed?.();
    }
  }, [seedContext, tutorKind, onClearSeed]);

  useEffect(() => {
    let active = true;
    // Clear previous account's sessions immediately so stale rows cannot be clicked or deleted
    setSessions([]);
    setActiveSessionId(null);
    deletingIdsRef.current.clear();
    setDeletingIds([]);

    async function loadSessions() {
      if (!user) return;
      try {
        const list = await listTutorSessions(user.uid, tutorKind);
        if (active) setSessions(list);
      } catch {
        // Non-fatal
      }
    }
    void loadSessions();
    return () => {
      active = false;
    };
  }, [user?.uid, tutorKind]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  function handleLevelChange(next: EducationLevel) {
    setEducationLevel(next);
    setClassLevel(CLASSES_BY_LEVEL[next][0]);
    if (tutorKind === 'student') {
      setSubject(SUBJECTS_BY_LEVEL[next][0]);
    } else {
      setSubject(next === 'Upper Secondary' ? 'Mathematics (Principal)' : 'Mathematics');
    }
  }

  function handleNewSession() {
    abortRef.current?.abort();
    setActiveSessionId(null);
    setMessages([]);
    setInput('');
    setError(null);
    setErrorRetryable(false);
    setLastFailedSend(null);
    setAttachedPhotos([]);
    if (fileRef.current) fileRef.current.value = '';
  }

  async function handleSelectSession(session: TutorSessionRecord) {
    if (!user) return;
    setActiveSessionId(session.id);
    setEducationLevel(session.educationLevel);
    setClassLevel(session.classLevel);
    setSubject(session.subject);
    setTopic(session.topic);
    setMode(session.mode);
    setLanguage(session.language);
    setError(null);
    try {
      const msgs = await listSessionMessages(user.uid, session.id);
      setMessages(
        msgs.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          hasImage: m.hasImage,
          curriculumAligned: m.curriculumAligned,
          sources: m.sources,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load conversation.');
    }
  }

  async function handleDeleteSession(id: string) {
    if (!user || deletingIdsRef.current.has(id)) return;
    const target = sessions.find((s) => s.id === id);
    if (!target) return;
    if (target.userId && target.userId !== user.uid) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      return;
    }

    deletingIdsRef.current.add(id);
    setDeletingIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setError(null);
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) handleNewSession();

    try {
      await deleteTutorSession(id);
    } catch (err) {
      // Resync with Firestore: if the session was already deleted elsewhere, keep it removed silently
      try {
        const fresh = await listTutorSessions(user.uid, tutorKind);
        setSessions(fresh);
        if (fresh.some((s) => s.id === id)) {
          setError(err instanceof Error ? err.message : 'Could not delete session.');
        }
      } catch {
        setError(err instanceof Error ? err.message : 'Could not delete session.');
      }
    } finally {
      deletingIdsRef.current.delete(id);
      setDeletingIds((prev) => prev.filter((item) => item !== id));
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setError(null);

    const remaining = Math.max(0, 6 - attachedPhotos.length);
    if (remaining === 0) {
      setError('You can attach up to 6 pages per question. Remove a page or click Clear Chat to attach more.');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }

    const toProcess = files.slice(0, remaining);
    const added: AttachedPhoto[] = [];
    for (const file of toProcess) {
      if (file.size > 20 * 1024 * 1024) {
        setError(`"${file.name}" is larger than 20 MB. Please choose a smaller photo.`);
        continue;
      }
      try {
        const compressed = await compressImageFile(file);
        added.push({
          id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          base64: compressed.base64,
          mimeType: compressed.mimeType,
          previewUrl: compressed.previewUrl,
        });
      } catch {
        setError(`Could not read "${file.name}". Please try another photo.`);
      }
    }
    if (added.length > 0) {
      setAttachedPhotos((prev) => [...prev, ...added].slice(0, 6));
    }
    if (fileRef.current) fileRef.current.value = '';
  }

  function handleCancelRequest() {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setLoading(false);
  }

  async function sendMessage(overrideText?: string, retryPhotos?: AttachedPhoto[]) {
    if (inFlightRef.current) return; // Prevent accidental duplicate sends

    const activePhotos = retryPhotos ?? attachedPhotos;
    const prompt = (overrideText ?? input).trim();
    if (!prompt && activePhotos.length === 0) return;

    const messageToSend =
      prompt ||
      (activePhotos.length > 1
        ? `Please examine all ${activePhotos.length} uploaded exam paper pages carefully, keep the original numbering and subquestions, interpret any scenario/tables/diagrams, and answer every question in the appropriate subject-specific academic format.`
        : 'Please examine this uploaded image carefully, read the question or work shown, keep the original numbering, and teach/answer it using the appropriate subject-specific format.');

    setError(null);
    setErrorRetryable(false);
    setLastFailedSend(null);

    if (isLikelyStaticHost()) {
      const userMsg: ChatMessage = {
        id: `tmp_u_${Date.now()}`,
        role: 'user',
        content: messageToSend,
        hasImage: activePhotos.length > 0,
        imagePreviews: activePhotos.length > 0 ? activePhotos.map((p) => p.previewUrl) : undefined,
      };
      const staticReply: ChatMessage = {
        id: `tmp_a_${Date.now() + 1}`,
        role: 'assistant',
        content: `**Static Preview Notice:** ${STATIC_HOST_405_MESSAGE}\n\nYou can still use the **Teaching Board** (with step-by-step diagrams & built-in Q&A) and the **Exam Simulator** (built-in timed CBC practice papers with local rubric feedback) right now without a backend server.`,
        curriculumAligned: true,
      };
      setMessages((prev) => [...prev, userMsg, staticReply]);
      setInput('');
      setAttachedPhotos([]);
      if (fileRef.current) fileRef.current.value = '';
      return;
    }

    setLoading(true);
    inFlightRef.current = true;

    const ac = new AbortController();
    abortRef.current = ac;

    const isRetry = Boolean(retryPhotos);
    const userMsg: ChatMessage = {
      id: `tmp_u_${Date.now()}`,
      role: 'user',
      content: messageToSend,
      hasImage: activePhotos.length > 0,
      imagePreviews: activePhotos.length > 0 ? activePhotos.map((p) => p.previewUrl) : undefined,
    };

    const nextMessages = isRetry ? messages : [...messages, userMsg];
    if (!isRetry) {
      setMessages(nextMessages);
      setInput('');
      setAttachedPhotos([]);
      if (fileRef.current) fileRef.current.value = '';
    }

    let sessionId = activeSessionId;

    try {
      const snippets = matchCurriculumSnippets(curriculumDocs, {
        classLevel,
        subject,
        topic,
        queryText: messageToSend,
      });
      const matchedTechniques = matchVerifiedTechniques(verifiedTechs, {
        subject,
        classLevel,
        queryText: `${topic} ${messageToSend}`,
      });
      const matchedEducationUpdates = matchVerifiedEducationUpdates(educationUpdates, {
        subject,
        classLevel,
        queryText: `${topic} ${messageToSend}`,
      });
      const itemMatch = matchExamItemMappings(examItemMappings, {
        subject,
        classLevel,
        queryText: messageToSend,
      });
      const matchedResearched = matchResearchedResources(researchedResources, {
        subject,
        classLevel,
        topic,
        query: messageToSend,
      });

      const historySource = isRetry ? messages.slice(0, -1) : messages;
      const response = await callTutorApi(
        {
          tutorKind,
          mode,
          educationLevel,
          classLevel,
          subject,
          topic,
          language,
          message: messageToSend,
          history: historySource.slice(-6).map((m) => ({
            role: m.role,
            content: m.content.length > 6000 ? `${m.content.slice(0, 6000)}...` : m.content,
          })),
          images:
            activePhotos.length > 0
              ? activePhotos.map((p) => ({ base64: p.base64, mimeType: p.mimeType }))
              : undefined,
          curriculumSnippets: snippets,
          verifiedTechniques: matchedTechniques,
          educationUpdates: matchedEducationUpdates,
          examItemMappings: itemMatch.matches,
          availablePaperLabels: itemMatch.availablePapers,
          examItemIntent: itemMatch.intent,
          lastCurriculumSyncDate: lastCurriculumSyncDate || undefined,
          useWebGrounding,
          includeWhyGoodAnswer: true,
          studentProfile: learningProfile || undefined,
          researchedResources: matchedResearched,
        },
        ac.signal
      );

      // Update per-student learning profile asynchronously from teacherSignal
      if (user && response.teacherSignal) {
        const sig = response.teacherSignal;
        void recordLearningInteraction(user.uid, learningProfile, {
          classLevel,
          subject,
          topic: sig.topicTag || topic,
          outcome: sig.detectedOutcome,
          mistakeNote: sig.mistakeSummary || undefined,
          incrementSession: historySource.length === 0,
        })
          .then((updatedProfile) => setLearningProfileState(updatedProfile))
          .catch(() => {});
      }

      const aiMsg: ChatMessage = {
        id: `tmp_a_${Date.now()}`,
        role: 'assistant',
        content: response.text,
        curriculumAligned: response.curriculumAligned,
        sources: response.sources,
        detectedSubject: response.detectedSubject,
        cached: response.cached,
        webSearchSkippedDueToQuota: response.webSearchSkippedDueToQuota,
      };
      setMessages((prev) => [...prev, aiMsg]);

      // Persist in Firestore if signed in
      if (user) {
        if (!sessionId) {
          sessionId = await createTutorSession(user.uid, {
            title: `${classLevel} ${subject}: ${topic}`,
            mode,
            tutorKind,
            educationLevel,
            classLevel,
            subject,
            topic,
            language,
          });
          setActiveSessionId(sessionId);
        }
        await addSessionMessage(user.uid, sessionId, {
          role: 'user',
          content: messageToSend,
          language,
          hasImage: activePhotos.length > 0,
          curriculumAligned: response.curriculumAligned,
        });
        await addSessionMessage(user.uid, sessionId, {
          role: 'assistant',
          content: response.text,
          language,
          hasImage: false,
          curriculumAligned: response.curriculumAligned,
          sources: response.sources,
        });
        await updateTutorSessionProgress(sessionId, {
          messageCount: nextMessages.length + 1,
          mode,
          language,
          masteryStatus: mode === 'Test Me' || mode === 'Practice Mode' ? 'Developing' : 'Exploring',
        });
        const refreshed = await listTutorSessions(user.uid, tutorKind);
        setSessions(refreshed);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI tutor.';
      setError(msg);
      const isAbort = (err as any)?.errorKind === 'ABORTED';
      setErrorRetryable(!isAbort);
      // Preserve exact question & attached photos so the learner can retry with 1 click!
      setLastFailedSend({ message: messageToSend, photos: activePhotos });
      if (!overrideText && !isRetry) {
        setInput(prompt);
        setAttachedPhotos(activePhotos);
        setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      }
    } finally {
      inFlightRef.current = false;
      abortRef.current = null;
      setLoading(false);
    }
  }

  const matchedDocsCount = matchCurriculumSnippets(curriculumDocs, {
    classLevel,
    subject,
    topic,
  }).length;
  const matchedResearchedCount = matchResearchedResources(researchedResources, {
    subject,
    classLevel,
    topic,
  }).length;

  const quickPrompts =
    tutorKind === 'math'
      ? [
          `Teach me ${topic} step by step with a Ugandan market or farm example.`,
          `Give me 3 ${classLevel} practice problems on ${topic} (Foundational to Challenging).`,
          `Check my working: I tried solving a problem on ${topic} and want to spot misconceptions.`,
        ]
      : [
          `Introduce ${topic} for ${classLevel} ${subject} with learning objectives and real-life examples.`,
          `Explain ${topic} simply in English with helpful ${language === 'English' ? 'Luganda' : language} translations of key terms.`,
          `Quiz me on ${topic} one question at a time and wait for my answer.`,
        ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col lg:flex-row gap-5 min-h-[calc(100vh-4rem)]">
      {/* Left Configuration & History Rail */}
      <aside className="lg:w-72 shrink-0 flex flex-col gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-bold text-[#0b1d36] dark:text-white">
              {tutorKind === 'math' ? 'Mathematics AI Tutor' : 'Student AI Tutor'}
            </h1>
            <button
              type="button"
              onClick={handleNewSession}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Level</label>
              <AppSelect
                label="Select Level"
                value={educationLevel}
                onChange={(e) => handleLevelChange(e.target.value as EducationLevel)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Primary">Primary</option>
                <option value="Lower Secondary">Lower Sec (CBC)</option>
                <option value="Upper Secondary">Upper Sec</option>
              </AppSelect>
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Class</label>
              <AppSelect
                label="Select Class"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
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
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Subject</label>
            {tutorKind === 'math' ? (
              <input
                type="text"
                readOnly
                value={educationLevel === 'Upper Secondary' ? 'Mathematics (Principal)' : 'Mathematics'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
              />
            ) : (
              <AppSelect
                label="Select Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS_BY_LEVEL[educationLevel].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </AppSelect>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Topic</label>
            {tutorKind === 'math' ? (
              <AppSelect
                label="Select Math Topic"
                value={MATH_TOPICS.includes(topic) ? topic : 'Problem-solving'}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                {MATH_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </AppSelect>
            ) : (
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Enter topic..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Teaching Mode</label>
            <AppSelect
              label="Select Teaching Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as ConversationMode)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              {CONVERSATION_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                </option>
              ))}
            </AppSelect>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {CONVERSATION_MODES.find((m) => m.id === mode)?.summary}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex-1">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Language</label>
              <AppSelect
                label="Select Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="English">English</option>
                <option value="Luganda">Luganda + English</option>
                <option value="Kiswahili">Kiswahili + English</option>
              </AppSelect>
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={useWebGrounding}
              onChange={(e) => setUseWebGrounding(e.target.checked)}
              className="rounded border-slate-300 text-[#0d6a45] focus:ring-[#0d6a45] mt-0.5"
            />
            <span>
              Live web search (NCDC)
              <span className="block text-[10.5px] text-slate-400">
                Optional · Uses separate search quota
              </span>
            </span>
          </label>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5">
            <p>
              Knowledge match: <span className="font-medium tabular-nums">{matchedDocsCount}</span> NCDC doc{matchedDocsCount === 1 ? '' : 's'}
              {matchedResearchedCount > 0 ? (
                <>
                  {' '}· <span className="font-medium tabular-nums text-[#0d6a45] dark:text-emerald-400">{matchedResearchedCount}</span> teacher lesson{matchedResearchedCount === 1 ? '' : 's'}
                </>
              ) : null}
            </p>
            {onOpenExamSimulator && (
              <button
                type="button"
                onClick={() => onOpenExamSimulator({ classLevel, subject, topic })}
                className="text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
              >
                <BookOpen className="h-3 w-3" />
                <span>Practice complete exam item</span>
              </button>
            )}
          </div>
        </div>

        {/* Adaptive Student Learning Profile */}
        {user && learningProfile && (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <button
              type="button"
              onClick={() => setShowProfileCard((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <span>My Learning Profile</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
                {learningProfile.totalCorrect} ok · {learningProfile.totalIncorrect} review
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showProfileCard ? 'rotate-180' : ''}`} />
              </span>
            </button>
            {showProfileCard && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                {learningProfile.topicsNeedingHelp.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-700 dark:text-amber-300">Needs practice</p>
                    <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
                      {learningProfile.topicsNeedingHelp.slice(0, 4).map((t, i) => (
                        <li key={i} className="truncate">• {t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {learningProfile.topicsUnderstood.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">Understood</p>
                    <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
                      {learningProfile.topicsUnderstood.slice(0, 4).map((t, i) => (
                        <li key={i} className="truncate">• {t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {learningProfile.recentMistakes.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">Recent mistakes noted</p>
                    <p className="text-slate-500 dark:text-slate-400 line-clamp-3">
                      {learningProfile.recentMistakes[0]}
                    </p>
                  </div>
                )}
                {!learningProfile.topicsNeedingHelp.length &&
                  !learningProfile.topicsUnderstood.length &&
                  !learningProfile.recentMistakes.length && (
                    <p className="text-slate-500 dark:text-slate-400">
                      Reply to check-for-understanding questions or submit an exam item to build your personal progress profile.
                    </p>
                  )}
                {(learningProfile.totalCorrect > 0 || learningProfile.totalIncorrect > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      const reset = createEmptyLearningProfile(user.uid, classLevel);
                      void saveLearningProfile(reset).then((p) => setLearningProfileState(p));
                    }}
                    className="text-[10.5px] text-slate-400 hover:text-red-600 underline"
                  >
                    Reset learning history
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Saved Sessions */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Recent Sessions
          </h2>
          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="text-xs text-[#0d6a45] dark:text-emerald-400 hover:underline text-left"
            >
              Sign in with Google to save learning progress across sessions.
            </button>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No saved sessions yet. Start a lesson to record progress.
            </p>
          ) : (
            <ul className="space-y-1 max-h-56 overflow-y-auto">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs ${
                    activeSessionId === s.id
                      ? 'bg-[#e3f5ec] dark:bg-emerald-950/60 text-[#073b27] dark:text-emerald-200'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void handleSelectSession(s)}
                    className="text-left truncate flex-1"
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    disabled={deletingIds.includes(s.id)}
                    onClick={() => void handleDeleteSession(s.id)}
                    aria-label="Delete session"
                    className="p-1 text-slate-400 hover:text-red-600 shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Main Conversation Stage */}
      <section className="flex-1 flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden min-h-[540px]">
        {/* Compact Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-[#0b1d36] dark:text-white">
              {classLevel} · {subject} · {topic}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode} · {language}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {tutorKind === 'math' && (
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
                Upload handwritten math working below
              </span>
            )}
            {(messages.length > 0 || attachedPhotos.length > 0) && (
              <button
                type="button"
                onClick={handleNewSession}
                title="Clear messages and uploaded photos to free space"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:border-red-200 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:border-red-800 dark:hover:text-red-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Chat</span>
              </button>
            )}
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 space-y-6">
              <div className="space-y-2">
                <BookOpen className="h-7 w-7 text-[#0d6a45] dark:text-emerald-400" />
                <h2 className="text-xl font-bold text-[#0b1d36] dark:text-white">
                  {tutorKind === 'math'
                    ? `Ready to solve & understand ${topic}`
                    : `Let’s learn ${topic} together`}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tutorKind === 'math'
                    ? 'Ask any math question, paste your own working for line-by-line checking, or upload a photo of a handwritten problem. Every calculation is verified step by step.'
                    : 'Your teacher will introduce the topic, explain learning outcomes, connect ideas to real life in Uganda, check your understanding, and guide you gently.'}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Suggested starting prompts
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => void sendMessage(qp)}
                      className="text-left p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0d6a45] dark:hover:border-emerald-500 text-sm text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const split = m.role === 'assistant' ? splitWhyGoodAnswer(m.content) : null;
              const previews = m.imagePreviews || (m.imagePreview ? [m.imagePreview] : []);
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-xl px-4 py-3 ${
                      m.role === 'user'
                        ? 'bg-[#0b1d36] text-white'
                        : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {previews.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {previews.map((url, idx) => (
                          <img
                            key={idx}
                            src={url}
                            alt={`Uploaded page ${idx + 1}`}
                            className="max-h-48 rounded-lg border border-white/20 object-contain"
                          />
                        ))}
                      </div>
                    )}
                    {m.role === 'user' ? (
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    ) : (
                      <>
                        {m.detectedSubject && m.detectedSubject !== subject && (
                          <p className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400 mb-2">
                            Auto-detected answering style: {m.detectedSubject}
                          </p>
                        )}
                        <MathMarkdown content={split ? split.mainAnswer : m.content} />
                        {split?.whyGoodSection && (
                          <details className="mt-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 group">
                            <summary className="cursor-pointer select-none px-3.5 py-2 text-xs font-semibold text-[#0b1d36] dark:text-slate-200 flex items-center justify-between gap-2 list-none">
                              <span>Why this is a good answer</span>
                              <ChevronDown className="h-3.5 w-3.5 text-slate-400 transition-transform group-open:rotate-180" />
                            </summary>
                            <div className="px-3.5 pb-3 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                              <MathMarkdown content={split.whyGoodSection} />
                            </div>
                          </details>
                        )}
                        {m.webSearchSkippedDueToQuota && (
                          <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-400">
                            Live web search quota was reached, so this response uses curriculum knowledge instead.
                          </p>
                        )}
                        <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            {m.curriculumAligned
                              ? 'Source-grounded response'
                              : 'General curriculum explanation — verify at ncdc.go.ug'}
                            {m.cached ? ' · Cached' : ''}
                          </span>
                          <div className="flex items-center gap-2">
                            <SpeakButton text={split ? split.mainAnswer : m.content} language={language} />
                            <button
                              type="button"
                              onClick={() => setReportExcerpt(m.content)}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-amber-700 dark:hover:text-amber-400 py-1 px-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Flag className="h-3.5 w-3.5" />
                              <span>Flag</span>
                            </button>
                          </div>
                        </div>
                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {m.sources.map((src, i) => {
                              const safeUrl = safeExternalUrl(src.url);
                              if (!safeUrl) return null;
                              return (
                                <a
                                  key={`${safeUrl}_${i}`}
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#0d6a45] dark:text-emerald-400 hover:underline"
                                >
                                  <span className="truncate max-w-[220px]">{src.title}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
          {loading && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-[#0d6a45]" />
                <span>Preparing subject-specific explanation...</span>
              </div>
              <button
                type="button"
                onClick={handleCancelRequest}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400"
              >
                <StopCircle className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300">
              <span>{error}</span>
              <div className="flex items-center gap-2 shrink-0">
                {(errorRetryable || lastFailedSend) && lastFailedSend && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedSend.message, lastFailedSend.photos)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-950"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNewSession}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-700 text-white text-xs font-semibold hover:bg-red-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Chat</span>
                </button>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input Composer */}
        <div className="border-t border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 bg-white dark:bg-slate-900">
          {attachedPhotos.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {attachedPhotos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="inline-flex items-center gap-2 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <img
                    src={photo.previewUrl}
                    alt={`Page ${idx + 1}`}
                    className="h-11 w-11 object-cover rounded"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    Page {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachedPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                    }
                    className="p-1 text-slate-500 hover:text-red-600"
                    aria-label={`Remove page ${idx + 1}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {attachedPhotos.length < 6 && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="text-xs text-[#0d6a45] dark:text-emerald-400 hover:underline px-2"
                >
                  + Add page ({attachedPhotos.length}/6)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAttachedPhotos([]);
                  if (fileRef.current) fileRef.current.value = '';
                }}
                className="text-xs text-red-600 dark:text-red-400 hover:underline px-2"
              >
                Clear photos
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Upload exam paper photos, scenarios, or handwritten working (up to 6 pages)"
              className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <VoiceInputButton
              disabled={loading}
              onTranscribed={(txt) => setInput((prev) => (prev ? `${prev} ${txt}` : txt))}
            />
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder={
                tutorKind === 'math'
                  ? 'Type a math problem, paste your working, or upload up to 6 pages...'
                  : 'Ask any subject question, paste a scenario, or upload exam photos (up to 6 pages)...'
              }
              className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d6a45]"
            />
            <button
              type="button"
              disabled={loading || (!input.trim() && attachedPhotos.length === 0)}
              onClick={() => void sendMessage()}
              className="h-10 px-4 rounded-lg bg-[#0d6a45] text-white hover:bg-[#0a5236] disabled:opacity-50 inline-flex items-center gap-1.5 text-sm font-medium shrink-0"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </div>
      </section>

      <QualityReportModal
        open={Boolean(reportExcerpt)}
        onClose={() => setReportExcerpt(null)}
        subject={subject}
        classLevel={classLevel}
        topic={topic}
        excerpt={reportExcerpt || ''}
      />
    </div>
  );
}
