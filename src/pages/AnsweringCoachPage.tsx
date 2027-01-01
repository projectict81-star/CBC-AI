import { useEffect, useMemo, useRef, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { safeExternalUrl } from '../lib/security';
import {
  Loader2,
  Flag,
  Trash2,
  Plus,
  ArrowRight,
  ExternalLink,
  Search,
  ImagePlus,
  X,
  RotateCcw,
  StopCircle,
  ChevronDown,
} from 'lucide-react';
import {
  ANSWERING_TEACHING_MODES,
  COMMAND_WORDS,
  SUBJECT_ANSWERING_MODULES,
  SUBJECT_MODULE_BY_NAME,
  detectCommandWordLocal,
  getSuggestedMarksGuide,
  type AnsweringTeachingMode,
} from '../shared/answeringData';
import { CLASSES_BY_LEVEL, type EducationLevel } from '../shared/curriculumData';
import { useAuth } from '../lib/authContext';
import {
  callAnsweringApi,
  compressImageFile,
  splitWhyGoodAnswer,
  type AnsweringReviewResult,
  type ImageUploadPayload,
  type SourceCitation,
} from '../lib/api';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import {
  deleteAnsweringTechnique,
  listAnsweringTechniques,
  matchCurriculumSnippets,
  matchVerifiedEducationUpdates,
  matchVerifiedTechniques,
  saveAnsweringTechnique,
  updateAnsweringTechniqueVerification,
  type AnsweringTechniqueRecord,
} from '../lib/db';
import {
  QUESTION_REPHRASING_GROUPS,
  analyzeExaminationItem,
  getItemEntriesForSubject,
  getMasterclassSubjects,
} from '../shared/itemIntelligence';
import { matchExamItemMappings } from '../shared/examItemIndex';
import { MathMarkdown } from '../components/MathMarkdown';
import { SpeakButton } from '../components/VoiceControls';
import { QualityReportModal } from '../components/QualityReportModal';

export function AnsweringCoachPage({
  seedContext,
  onClearSeed,
  onRedirectMathOrLang,
}: {
  seedContext?: { subject?: string; classLevel?: string; topic?: string; question?: string } | null;
  onClearSeed?: () => void;
  onRedirectMathOrLang?: (target: 'math-tutor' | 'student-ai') => void;
}) {
  const {
    user,
    profile,
    isAdmin,
    curriculumDocs,
    educationUpdates,
    examItemMappings,
    lastCurriculumSyncDate,
    signInWithGoogle,
  } = useAuth();
  const canAddTechnique = Boolean(isAdmin || profile?.role === 'teacher');

  const [tab, setTab] = useState<'studio' | 'masterclass' | 'subjects' | 'commands' | 'database'>('studio');

  // Masterclass selector state
  const masterclassSubjects = useMemo(() => getMasterclassSubjects(), []);
  const [mcSubject, setMcSubject] = useState<string>('Chemistry');
  const [mcClass, setMcClass] = useState<string>(profile?.classLevel || 'S3');
  const [mcItemId, setMcItemId] = useState<string>('');
  const [mcFormatNote, setMcFormatNote] = useState<string>('All formats');
  const [mcItemNumberInput, setMcItemNumberInput] = useState<string>('');

  const mcEntries = useMemo(() => getItemEntriesForSubject(mcSubject), [mcSubject]);
  const mcActiveEntry = useMemo(
    () => mcEntries.find((e) => e.id === mcItemId) || mcEntries[0] || null,
    [mcEntries, mcItemId]
  );

  // Studio controls
  const [subjectName, setSubjectName] = useState<string>(SUBJECT_ANSWERING_MODULES[0].name);
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    profile?.educationLevel || 'Lower Secondary'
  );
  const [classLevel, setClassLevel] = useState<string>(profile?.classLevel || 'S2');
  const [topic, setTopic] = useState<string>('');
  const [marksInput, setMarksInput] = useState<string>('4');
  const [commandWordOverride, setCommandWordOverride] = useState<string>('');
  const [mode, setMode] = useState<AnsweringTeachingMode>('LEARN THE METHOD');
  const [question, setQuestion] = useState<string>(
    'Explain two factors that led to the rise of centralised kingdoms in East Africa.'
  );
  const [studentAnswer, setStudentAnswer] = useState<string>('');
  const [markingGuide, setMarkingGuide] = useState<string>('');
  const [weakPoint, setWeakPoint] = useState<string>('');
  const [useWebGrounding, setUseWebGrounding] = useState<boolean>(false);

  // Studio output state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lessonOutput, setLessonOutput] = useState<string>('');
  const [lessonSources, setLessonSources] = useState<SourceCitation[]>([]);
  const [lessonMeta, setLessonMeta] = useState<{ cached?: boolean; searchSkipped?: boolean }>({});
  const [reviewOutput, setReviewOutput] = useState<AnsweringReviewResult | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [attachedPhotos, setAttachedPhotos] = useState<Array<ImageUploadPayload & { id: string; previewUrl: string }>>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  // Command words search
  const [cmdSearch, setCmdSearch] = useState('');

  // Technique database state
  const [techniques, setTechniques] = useState<AnsweringTechniqueRecord[]>([]);
  const [dbFilterSubject, setDbFilterSubject] = useState('All');
  const [dbSearch, setDbSearch] = useState('');
  const [dbNotice, setDbNotice] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // New Technique form
  const [tSubject, setTSubject] = useState(SUBJECT_ANSWERING_MODULES[0].name);
  const [tLevel, setTLevel] = useState<EducationLevel>('Lower Secondary');
  const [tClass, setTClass] = useState('S2');
  const [tTopic, setTTopic] = useState('');
  const [tOutcome, setTOutcome] = useState('');
  const [tCommandWord, setTCommandWord] = useState('EXPLAIN');
  const [tApproach, setTApproach] = useState('');
  const [tStarters, setTStarters] = useState('');
  const [tExample, setTExample] = useState('');
  const [tMistakes, setTMistakes] = useState('');
  const [tCriteria, setTCriteria] = useState('');
  const [tGuide, setTGuide] = useState('');
  const [tSourceDoc, setTSourceDoc] = useState('');
  const [tSourcePage, setTSourcePage] = useState('');
  const [tCurriculumVersion, setTCurriculumVersion] = useState('');
  const [tAssessmentFormat, setTAssessmentFormat] = useState('');
  const [tItemNumber, setTItemNumber] = useState('');
  const [tItemType, setTItemType] = useState('');
  const [tQuestionStructure, setTQuestionStructure] = useState('');
  const [tExampleQuestion, setTExampleQuestion] = useState('');

  useEffect(() => {
    if (!seedContext) return;
    if (seedContext.subject) {
      const normalized = seedContext.subject.toLowerCase().replace(/&/g, 'and').trim();
      const match =
        SUBJECT_ANSWERING_MODULES.find((m) => {
          const modName = m.name.toLowerCase().replace(/&/g, 'and');
          const modId = m.id.replace(/-/g, ' ');
          return modName.includes(normalized) || normalized.includes(modId);
        }) ||
        SUBJECT_ANSWERING_MODULES.find((m) =>
          (normalized.includes('social studies') || normalized.includes('general paper'))
            ? m.id === 'other-cbc'
            : normalized.includes('integrated science')
              ? m.id === 'biology'
              : normalized.includes('economics')
                ? m.id === 'entrepreneurship'
                : normalized.includes('art and design') || normalized.includes('ict')
                  ? m.id === 'other-cbc'
                  : false
        );
      if (match) setSubjectName(match.name);
    }
    if (seedContext.classLevel) {
      setClassLevel(seedContext.classLevel);
      if (seedContext.classLevel.startsWith('P')) setEducationLevel('Primary');
      else if (seedContext.classLevel === 'S5' || seedContext.classLevel === 'S6') {
        setEducationLevel('Upper Secondary');
      } else {
        setEducationLevel('Lower Secondary');
      }
    }
    if (seedContext.topic) setTopic(seedContext.topic);
    if (seedContext.question) setQuestion(seedContext.question);
    onClearSeed?.();
  }, [seedContext, onClearSeed]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) {
        setTechniques([]);
        return;
      }
      try {
        const rows = await listAnsweringTechniques();
        if (active) setTechniques(rows);
      } catch {
        // Non-fatal on initial view
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const activeModule = SUBJECT_MODULE_BY_NAME[subjectName] || SUBJECT_ANSWERING_MODULES[0];

  const detectedCmd = useMemo(() => {
    if (commandWordOverride) {
      return COMMAND_WORDS.find((c) => c.word === commandWordOverride) || null;
    }
    return detectCommandWordLocal(question);
  }, [question, commandWordOverride]);

  const parsedMarks = useMemo(() => {
    const num = Number(marksInput);
    return Number.isFinite(num) && num >= 1 && num <= 100 ? Math.round(num) : null;
  }, [marksInput]);

  const marksHint = getSuggestedMarksGuide(parsedMarks, detectedCmd);

  const matchingTechniques = useMemo(() => {
    return techniques.filter((t) => {
      const sameSubject = t.subject.toLowerCase() === subjectName.toLowerCase();
      const sameCmd = !detectedCmd || t.commandWord.toUpperCase() === detectedCmd.word;
      return sameSubject && sameCmd;
    });
  }, [techniques, subjectName, detectedCmd]);

  const itemAnalysis = useMemo(
    () =>
      analyzeExaminationItem({
        questionText: question,
        selectedSubject: subjectName,
        classLevel,
        marks: parsedMarks,
        hasImages: attachedPhotos.length > 0,
      }),
    [question, subjectName, classLevel, parsedMarks, attachedPhotos.length]
  );

  const filteredCommands = COMMAND_WORDS.filter(
    (c) =>
      !cmdSearch.trim() ||
      c.word.toLowerCase().includes(cmdSearch.toLowerCase()) ||
      c.requires.toLowerCase().includes(cmdSearch.toLowerCase())
  );

  const filteredTechniques = techniques.filter((t) => {
    const matchSub = dbFilterSubject === 'All' || t.subject === dbFilterSubject;
    const matchText =
      !dbSearch.trim() ||
      `${t.subject} ${t.topic} ${t.commandWord} ${t.answeringApproach} ${t.sourceDocument || ''}`
        .toLowerCase()
        .includes(dbSearch.toLowerCase());
    return matchSub && matchText;
  });

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = Math.max(0, 4 - attachedPhotos.length);
    if (remaining === 0) {
      setError('You can attach up to 4 exam paper photos per request.');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    const added: Array<ImageUploadPayload & { id: string; previewUrl: string }> = [];
    for (const file of files.slice(0, remaining)) {
      if (file.size > 10 * 1024 * 1024) {
        setError(`"${file.name}" is larger than 10 MB. Please choose a smaller photo.`);
        continue;
      }
      try {
        const compressed = await compressImageFile(file);
        added.push({
          id: `ac_ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          base64: compressed.base64,
          mimeType: compressed.mimeType,
          previewUrl: compressed.previewUrl,
        });
      } catch {
        setError(`Could not read "${file.name}".`);
      }
    }
    if (added.length > 0) setAttachedPhotos((prev) => [...prev, ...added].slice(0, 4));
    if (fileRef.current) fileRef.current.value = '';
  }

  async function runCoach() {
    if (inFlightRef.current) return;

    setError(null);
    setLessonOutput('');
    setReviewOutput(null);
    setLessonSources([]);
    setLessonMeta({});

    if (isLikelyStaticHost()) {
      const cmdLabel = detectedCmd?.word || commandWordOverride || 'Explain';
      setLessonOutput(
        `### Built-In Answering Coach Guide — ${cmdLabel}\n\n*(${STATIC_HOST_405_MESSAGE})*\n\n**Quick Strategy for ${subjectName} (${classLevel}):**\n1. **Read the command word (${cmdLabel}):** Match the depth and structure of your answer to the marks allocated (${parsedMarks ?? 'check paper'}).\n2. **Identify the scenario clue:** Quote or link directly to facts, units, or values given in the question.\n3. **State point + reasoning:** Write each distinct point clearly, explain *why/how* it applies, and give a real Ugandan example when appropriate.\n4. **Check completeness:** Ensure units, labels, dates, or conclusions match what the question asked.`
      );
      return;
    }

    inFlightRef.current = true;
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);

    try {
      const snippets = matchCurriculumSnippets(curriculumDocs, {
        classLevel,
        subject: subjectName,
        topic: topic || question,
        queryText: question,
      });

      const matchedVerifiedTechs = matchVerifiedTechniques(techniques, {
        subject: subjectName,
        classLevel,
        commandWord: detectedCmd?.word,
        queryText: `${topic} ${question}`,
      });
      const matchedEducationUpdates = matchVerifiedEducationUpdates(educationUpdates, {
        subject: subjectName,
        classLevel,
        queryText: `${topic} ${question}`,
      });
      const itemMatch = matchExamItemMappings(examItemMappings, {
        subject: subjectName,
        classLevel,
        queryText: `${topic} ${question}`,
      });

      const techniqueNotes = matchingTechniques
        .slice(0, 3)
        .map(
          (t) =>
            `[${t.verificationStatus}] ${t.commandWord} — ${t.answeringApproach}${t.commonMistakes ? ` | Avoid: ${t.commonMistakes}` : ''}`
        )
        .join('\n');

      const res = await callAnsweringApi(
        {
          subject: subjectName,
          educationLevel,
          classLevel,
          topic,
          question,
          marks: parsedMarks,
          commandWordOverride: commandWordOverride || undefined,
          mode,
          studentAnswer: studentAnswer.trim() || undefined,
          markingGuide: markingGuide.trim() || undefined,
          weakPoint: weakPoint.trim() || undefined,
          images:
            attachedPhotos.length > 0
              ? attachedPhotos.map((p) => ({ base64: p.base64, mimeType: p.mimeType }))
              : undefined,
          curriculumSnippets: snippets,
          verifiedTechniques: matchedVerifiedTechs,
          educationUpdates: matchedEducationUpdates,
          examItemMappings: itemMatch.matches,
          availablePaperLabels: itemMatch.availablePapers,
          examItemIntent: itemMatch.intent,
          lastCurriculumSyncDate: lastCurriculumSyncDate || undefined,
          techniqueNotes: techniqueNotes || undefined,
          useWebGrounding,
          includeWhyGoodAnswer: true,
        },
        ac.signal
      );

      if (res.kind === 'review') {
        setReviewOutput(res.review);
      } else {
        setLessonOutput(res.text);
        setLessonSources(res.sources);
        setLessonMeta({
          cached: res.cached,
          searchSkipped: res.webSearchSkippedDueToQuota,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run answering coach.');
    } finally {
      inFlightRef.current = false;
      abortRef.current = null;
      setLoading(false);
    }
  }

  function handleRun(e: React.FormEvent) {
    e.preventDefault();
    void runCoach();
  }

  async function handleSaveTechnique(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setDbError(null);
    setDbNotice(null);
    try {
      await saveAnsweringTechnique(user.uid, {
        subject: tSubject,
        educationLevel: tLevel,
        classLevel: tClass,
        topic: tTopic,
        learningOutcome: tOutcome,
        curriculumVersion: tCurriculumVersion,
        assessmentFormat: tAssessmentFormat,
        itemNumber: tItemNumber,
        itemType: tItemType,
        questionStructure: tQuestionStructure,
        exampleQuestion: tExampleQuestion,
        commandWord: tCommandWord,
        answeringApproach: tApproach,
        sentenceStarters: tStarters
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        developedExample: tExample,
        commonMistakes: tMistakes,
        assessmentCriteria: tCriteria,
        markingGuide: tGuide,
        sourceDocument: tSourceDoc,
        sourcePage: tSourcePage,
        verificationStatus: isAdmin ? 'Verified' : 'Teacher Suggested',
        visibility: 'public',
      });
      setTechniques(await listAnsweringTechniques());
      setShowAddForm(false);
      setTTopic('');
      setTOutcome('');
      setTCurriculumVersion('');
      setTAssessmentFormat('');
      setTItemNumber('');
      setTItemType('');
      setTQuestionStructure('');
      setTExampleQuestion('');
      setTApproach('');
      setTStarters('');
      setTExample('');
      setTMistakes('');
      setTCriteria('');
      setTGuide('');
      setTSourceDoc('');
      setTSourcePage('');
      setDbNotice('Answering technique saved to the shared database.');
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Could not save answering technique.');
    }
  }

  const isReviewMode = mode === 'IMPROVE MY ANSWER' || mode === 'EXAMINER MODE';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
            Subject Answering Coach
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Learn how, why, and when to write academic answers by subject, command word, and marks allocated — covering humanities, religious studies, sciences, entrepreneurship, PE, and agriculture.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'studio', label: 'Answering Studio' },
            { id: 'masterclass', label: 'How to Answer Every Item' },
            { id: 'subjects', label: 'Subject Modules' },
            { id: 'commands', label: 'Command Words' },
            { id: 'database', label: `Database (${techniques.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quiet scope notice for Math & Languages */}
      <p className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 pb-3">
        Mathematics and Languages use their own dedicated teaching systems. Need those?{' '}
        {onRedirectMathOrLang ? (
          <>
            <button
              type="button"
              onClick={() => onRedirectMathOrLang('math-tutor')}
              className="text-[#0d6a45] dark:text-emerald-400 underline"
            >
              Mathematics Tutor
            </button>
            {' · '}
            <button
              type="button"
              onClick={() => onRedirectMathOrLang('student-ai')}
              className="text-[#0d6a45] dark:text-emerald-400 underline"
            >
              Student AI Tutor (Languages)
            </button>
          </>
        ) : (
          <span>Switch to Mathematics Tutor or Student AI Tutor in the menu.</span>
        )}
      </p>

      {/* TAB 1: ANSWERING STUDIO */}
      {tab === 'studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleRun}
            className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Subject Module
              </label>
              <AppSelect
                label="Subject Module"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUBJECT_ANSWERING_MODULES.map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </AppSelect>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Recommended flow: {activeModule.coreStructure}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Level</label>
                <AppSelect
                  label="Select Level"
                  value={educationLevel}
                  onChange={(e) => {
                    const next = e.target.value as EducationLevel;
                    setEducationLevel(next);
                    setClassLevel(CLASSES_BY_LEVEL[next][0]);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="Primary">Primary</option>
                  <option value="Lower Secondary">Lower Sec</option>
                  <option value="Upper Secondary">Upper Sec</option>
                </AppSelect>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Class</label>
                <AppSelect
                  label="Select Class"
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {CLASSES_BY_LEVEL[educationLevel].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </AppSelect>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Marks</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={marksInput}
                  onChange={(e) => setMarksInput(e.target.value)}
                  placeholder="Opt."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Topic (optional)
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Centralised states"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Command Word
                </label>
                <AppSelect
                  label="Command Word"
                  value={commandWordOverride}
                  onChange={(e) => setCommandWordOverride(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Auto-detect from question</option>
                  {COMMAND_WORDS.map((cw) => (
                    <option key={cw.word} value={cw.word}>
                      {cw.word}
                    </option>
                  ))}
                </AppSelect>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Question / Prompt / Scenario
                </label>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Attach photo ({attachedPhotos.length}/4)</span>
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => void handlePhotoSelected(e)}
                className="hidden"
              />
              <textarea
                rows={3}
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Paste your question or scenario here, or attach exam paper photos..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              {attachedPhotos.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {attachedPhotos.map((p, idx) => (
                    <div
                      key={p.id}
                      className="inline-flex items-center gap-1.5 p-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <img src={p.previewUrl} alt={`Page ${idx + 1}`} className="h-9 w-9 object-cover rounded" />
                      <span className="text-[11px] text-slate-600 dark:text-slate-300">P{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => setAttachedPhotos((prev) => prev.filter((item) => item.id !== p.id))}
                        className="p-0.5 text-slate-400 hover:text-red-600"
                        aria-label={`Remove page ${idx + 1}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Instant Command Word, Item Type & Marks Analysis */}
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold text-[#0b1d36] dark:text-white">
                  {detectedCmd ? `Detected: ${detectedCmd.word}` : 'Command word not yet matched'}
                </span>
                {detectedCmd && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {detectedCmd.detailLevel} · Conclusion: {detectedCmd.needsConclusion ? 'Yes' : 'No'}
                  </span>
                )}
              </div>
              {detectedCmd && (
                <p className="text-slate-600 dark:text-slate-300">{detectedCmd.requires}</p>
              )}
              {itemAnalysis.unverifiedItemNumber && itemAnalysis.needsPaperClarificationNote ? (
                <p className="text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-md px-2.5 py-1.5 leading-relaxed">
                  <strong>Item-number check:</strong> {itemAnalysis.needsPaperClarificationNote}
                </p>
              ) : itemAnalysis.primaryItemEntry ? (
                <p className="text-[#0d6a45] dark:text-emerald-400 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                  <strong>Item Type:</strong> {itemAnalysis.primaryItemEntry.itemType}
                  {itemAnalysis.matchedRephrasingGroup
                    ? ` · Skill: ${itemAnalysis.matchedRephrasingGroup.skillTested}`
                    : ''}
                </p>
              ) : null}
              <p className="text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                {marksHint}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Teaching Mode
              </label>
              <AppSelect
                label="Teaching Mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as AnsweringTeachingMode)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {ANSWERING_TEACHING_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </AppSelect>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {ANSWERING_TEACHING_MODES.find((m) => m.id === mode)?.summary}
              </p>
            </div>

            {mode === 'POINT DEVELOPMENT' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Short / Weak Point to Develop
                </label>
                <input
                  type="text"
                  required
                  value={weakPoint}
                  onChange={(e) => setWeakPoint(e.target.value)}
                  placeholder='e.g., "Unemployment" or "Leaves are green"'
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {isReviewMode && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Student’s Answer Draft
                </label>
                <textarea
                  rows={5}
                  required
                  value={studentAnswer}
                  onChange={(e) => setStudentAnswer(e.target.value)}
                  placeholder="Paste the student's written answer here for 8-point checking..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {(mode === 'EXAMINER MODE' || mode === 'IMPROVE MY ANSWER' || mode === 'MODEL ANSWER') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Marking Guide (optional)
                </label>
                <textarea
                  rows={2}
                  value={markingGuide}
                  onChange={(e) => setMarkingGuide(e.target.value)}
                  placeholder="Paste an official or teacher marking guide if available..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={useWebGrounding}
                onChange={(e) => setUseWebGrounding(e.target.checked)}
                className="rounded border-slate-300 text-[#0d6a45]"
              />
              <span>Cross-check official NCDC references online</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {loading
                    ? 'Analysing...'
                    : isReviewMode
                    ? 'Review Answer'
                    : 'Run Answering Coach'}
                </span>
              </button>
              {loading && (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    inFlightRef.current = false;
                    setLoading(false);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600"
                >
                  <StopCircle className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          </form>

          {/* Right Output Stage */}
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 min-h-[500px]">
            {error && (
              <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void runCoach()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-200 hover:bg-red-100 shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {!lessonOutput && !reviewOutput ? (
              <div className="space-y-6 py-4">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
                    {activeModule.group} · Study Aid (Not a Mandatory Formula)
                  </p>
                  <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
                    {activeModule.name}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {activeModule.alternativeNote}
                  </p>
                </div>

                <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Example: Weak vs Improved Point
                  </p>
                  <p className="text-xs italic text-slate-500 dark:text-slate-400">
                    {activeModule.weakExample.prompt}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Weak Answer
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        “{activeModule.weakExample.weak}”
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-[#f2fbf6] dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                      <p className="text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 mb-1">
                        Improved Explanation
                      </p>
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {activeModule.weakExample.improved}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Helpful Sentence Starters (optional learning aids)
                  </p>
                  <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
                    {activeModule.sentenceStarters.map((st) => (
                      <li key={st}>“{st}”</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : reviewOutput ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Command Word: {reviewOutput.detectedCommandWord} · {subjectName}
                    </p>
                    <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white mt-0.5">
                      Academic Answer Review
                    </h2>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {reviewOutput.markBreakdownLabel}
                    </p>
                    <p className="text-xl font-bold tabular-nums text-[#0d6a45] dark:text-emerald-400">
                      {reviewOutput.estimatedMarks}
                    </p>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <p><span className="font-semibold">Requires:</span> {reviewOutput.commandWordRequirement}</p>
                  <p><span className="font-semibold">Approach used:</span> {reviewOutput.approachUsed}</p>
                  <p className="text-slate-500 dark:text-slate-400">{reviewOutput.alternativeApproachNote}</p>
                </div>

                {/* 8-Criteria Table */}
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2 font-medium">Criterion</th>
                        <th className="px-3 py-2 font-medium">Assessment</th>
                        <th className="px-3 py-2 font-medium">Comment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {reviewOutput.criteriaBreakdown.map((c, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-medium text-[#0b1d36] dark:text-slate-100 whitespace-nowrap">
                            {c.criterion}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap font-semibold">
                            {c.rating === 'Strong'
                              ? 'Strong'
                              : c.rating === 'Developing'
                              ? 'Developing'
                              : 'Needs Work'}
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{c.comment}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#0d6a45] dark:text-emerald-400">
                      What you did correctly
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {reviewOutput.didCorrectly.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Missing requirements
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {reviewOutput.missingElements.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                  {reviewOutput.incorrectElements.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                        Needs correction
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                        {reviewOutput.incorrectElements.map((item, i) => <li key={i}>{item}</li>)}
                      </ul>
                    </div>
                  )}
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#0b1d36] dark:text-white">
                      How to improve
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {reviewOutput.howToImprove.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <p className="text-xs font-semibold text-[#0b1d36] dark:text-white">
                    Improved Model Answer
                  </p>
                  <MathMarkdown content={reviewOutput.improvedModelAnswer} />
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <p className="font-semibold">{reviewOutput.markBreakdownLabel}</p>
                  <p>{reviewOutput.markBreakdown}</p>
                  <p className="text-slate-500 dark:text-slate-400 pt-1">{reviewOutput.curriculumNote}</p>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <SpeakButton text={reviewOutput.improvedModelAnswer} language="English" />
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Flag
                  </button>
                </div>
              </div>
            ) : (
              (() => {
                const split = splitWhyGoodAnswer(lessonOutput);
                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {subjectName} · {mode} · Study technique (verify statutory wording at ncdc.go.ug)
                        {lessonMeta.cached ? ' · Cached' : ''}
                      </p>
                      <div className="flex items-center gap-2">
                        <SpeakButton text={split.mainAnswer} language="English" />
                        <button
                          type="button"
                          onClick={() => setReportOpen(true)}
                          className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        >
                          <Flag className="h-3.5 w-3.5" />
                          Flag
                        </button>
                      </div>
                    </div>
                    <MathMarkdown content={split.mainAnswer} />
                    {split.whyGoodSection && (
                      <details className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 group">
                        <summary className="cursor-pointer select-none px-4 py-2.5 text-xs font-semibold text-[#0b1d36] dark:text-slate-200 flex items-center justify-between gap-2 list-none">
                          <span>Why this is a good answer</span>
                          <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="px-4 pb-3.5 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-sm">
                          <MathMarkdown content={split.whyGoodSection} />
                        </div>
                      </details>
                    )}
                    {lessonMeta.searchSkipped && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">
                        Live web search quota was reached, so this response uses curriculum knowledge instead.
                      </p>
                    )}
                    {lessonSources.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 text-xs">
                        {lessonSources.map((s, idx) => {
                          const safeUrl = safeExternalUrl(s.url);
                          if (!safeUrl) return null;
                          return (
                            <a
                              key={idx}
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#0d6a45] dark:text-emerald-400 hover:underline"
                            >
                              <span>{s.title}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUBJECT MODULES */}
      {tab === 'subjects' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {SUBJECT_ANSWERING_MODULES.map((m) => (
            <article
              key={m.id}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-3"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">{m.group}</p>
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">{m.name}</h2>
              <p className="text-xs font-mono text-[#0d6a45] dark:text-emerald-400 leading-relaxed">
                {m.coreStructure}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Question types: {m.questionTypes.join(' · ')}
              </p>
              <ul className="list-disc pl-4 space-y-1 text-sm text-slate-600 dark:text-slate-300 flex-1">
                {m.keyGuidance.map((g, i) => <li key={i}>{g}</li>)}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setSubjectName(m.name);
                  setQuestion(m.weakExample.prompt.replace(/\s*\(\d+\s*marks?\)/i, ''));
                  setTab('studio');
                }}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline self-start pt-1"
              >
                <span>Practise {m.name}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </article>
          ))}
        </div>
      )}

      {/* TAB 3: COMMAND WORDS */}
      {tab === 'commands' && (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cmdSearch}
              onChange={(e) => setCmdSearch(e.target.value)}
              placeholder="Search command word (e.g., evaluate, contrast)..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Command Word</th>
                  <th className="px-4 py-3 font-medium">What It Requires</th>
                  <th className="px-4 py-3 font-medium">Detail</th>
                  <th className="px-4 py-3 font-medium">Examples</th>
                  <th className="px-4 py-3 font-medium">Conclusion</th>
                  <th className="px-4 py-3 font-medium">Structure Hint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCommands.map((c) => (
                  <tr key={c.word}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0b1d36] dark:text-white whitespace-nowrap">
                      {c.word}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{c.requires}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{c.detailLevel}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{c.needsExamples}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{c.needsConclusion ? 'Yes' : 'No'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{c.structureHint}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SEARCHABLE TECHNIQUE DATABASE */}
      {tab === 'database' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={dbSearch}
                onChange={(e) => setDbSearch(e.target.value)}
                placeholder="Search topic, command word, source..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <AppSelect
                label="Filter by Subject"
                value={dbFilterSubject}
                onChange={(e) => setDbFilterSubject(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 min-w-[160px]"
              >
                <option value="All">All Subjects</option>
                {SUBJECT_ANSWERING_MODULES.map((m) => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
              </AppSelect>
            </div>
            {canAddTechnique && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] self-start"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{showAddForm ? 'Close form' : 'Add Technique'}</span>
              </button>
            )}
          </div>

          {dbError && <p className="text-xs text-red-600 dark:text-red-400">{dbError}</p>}
          {dbNotice && <p className="text-xs text-[#0d6a45] dark:text-emerald-400">{dbNotice}</p>}

          {showAddForm && canAddTechnique && (
            <form
              onSubmit={handleSaveTechnique}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            >
              <AppSelect
                label="Select Subject"
                value={tSubject}
                onChange={(e) => setTSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {SUBJECT_ANSWERING_MODULES.map((m) => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
              </AppSelect>
              <AppSelect
                label="Education Level"
                value={tLevel}
                onChange={(e) => {
                  const lvl = e.target.value as EducationLevel;
                  setTLevel(lvl);
                  setTClass(CLASSES_BY_LEVEL[lvl][0]);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Primary">Primary</option>
                <option value="Lower Secondary">Lower Secondary</option>
                <option value="Upper Secondary">Upper Secondary</option>
              </AppSelect>
              <AppSelect
                label="Select Class"
                value={tClass}
                onChange={(e) => setTClass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {CLASSES_BY_LEVEL[tLevel].map((c) => <option key={c} value={c}>{c}</option>)}
              </AppSelect>
              <input
                type="text"
                required
                placeholder="Topic"
                value={tTopic}
                onChange={(e) => setTTopic(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <AppSelect
                label="Command Word"
                value={tCommandWord}
                onChange={(e) => setTCommandWord(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {COMMAND_WORDS.map((cw) => <option key={cw.word} value={cw.word}>{cw.word}</option>)}
              </AppSelect>
              <input
                type="text"
                placeholder="Learning outcome (optional)"
                value={tOutcome}
                onChange={(e) => setTOutcome(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                required
                placeholder="Answering approach (explain why it works and note alternatives)"
                value={tApproach}
                onChange={(e) => setTApproach(e.target.value)}
                className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Sentence starters (one per line)"
                value={tStarters}
                onChange={(e) => setTStarters(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Developed example"
                value={tExample}
                onChange={(e) => setTExample(e.target.value)}
                className="sm:col-span-1 lg:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Common mistakes"
                value={tMistakes}
                onChange={(e) => setTMistakes(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Assessment criteria / rubric note"
                value={tCriteria}
                onChange={(e) => setTCriteria(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Marking guide snippet"
                value={tGuide}
                onChange={(e) => setTGuide(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Source document (e.g., NCDC Syllabus / Teacher Guide)"
                value={tSourceDoc}
                onChange={(e) => setTSourceDoc(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Source page (e.g., p. 24)"
                value={tSourcePage}
                onChange={(e) => setTSourcePage(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Curriculum version (e.g., Lower Secondary CBC)"
                value={tCurriculumVersion}
                onChange={(e) => setTCurriculumVersion(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Assessment format (e.g., Scenario-based, Practical)"
                value={tAssessmentFormat}
                onChange={(e) => setTAssessmentFormat(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Item number (optional, e.g., Paper 1 Item 2)"
                value={tItemNumber}
                onChange={(e) => setTItemNumber(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Item type (e.g., Observation vs Inference)"
                value={tItemType}
                onChange={(e) => setTItemType(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Question structure pattern (optional)"
                value={tQuestionStructure}
                onChange={(e) => setTQuestionStructure(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Example question (optional)"
                value={tExampleQuestion}
                onChange={(e) => setTExampleQuestion(e.target.value)}
                className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-2 lg:col-span-3 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236]"
              >
                Save Answering Technique
              </button>
            </form>
          )}

          {!user ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with Google to browse teacher-verified answering techniques or contribute new guides (for teachers and administrators).
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold"
              >
                Sign in with Google
              </button>
            </div>
          ) : filteredTechniques.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No custom answering techniques saved yet. Teachers and administrators can add subject- and command-word-specific guides above while keeping distinct approaches separate.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTechniques.map((t) => (
                <article
                  key={t.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.subject} · {t.classLevel} · {t.commandWord} · {t.verificationStatus}
                      </p>
                      <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white mt-0.5">
                        {t.topic}
                      </h3>
                    </div>
                    {(isAdmin || t.ownerId === user.uid) && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAnsweringTechnique(t.id);
                          setTechniques((prev) => prev.filter((x) => x.id !== t.id));
                        }}
                        aria-label="Delete technique"
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {(t.itemNumber || t.itemType || t.assessmentFormat) && (
                    <p className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
                      {[t.itemNumber, t.itemType, t.assessmentFormat].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <p className="text-sm text-slate-700 dark:text-slate-300">{t.answeringApproach}</p>
                  {t.exampleQuestion && (
                    <p className="text-xs italic text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                      Sample Q: {t.exampleQuestion}
                    </p>
                  )}
                  {t.developedExample && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                      Example: {t.developedExample}
                    </p>
                  )}
                  {(t.sourceDocument || t.sourcePage) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Source: {t.sourceDocument || 'Unspecified'}{t.sourcePage ? `, ${t.sourcePage}` : ''}
                    </p>
                  )}
                  {isAdmin && (
                    <div className="pt-2">
                      <AppSelect
                        label="Verification Status"
                        value={t.verificationStatus}
                        onChange={async (e) => {
                          const next = e.target.value as AnsweringTechniqueRecord['verificationStatus'];
                          await updateAnsweringTechniqueVerification(t.id, next);
                          setTechniques(await listAnsweringTechniques());
                        }}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 min-w-[150px]"
                      >
                        <option value="Verified">Verified</option>
                        <option value="Teacher Suggested">Teacher Suggested</option>
                        <option value="Pending Review">Pending Review</option>
                      </AppSelect>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: HOW TO ANSWER EVERY ITEM (Masterclass) */}
      {tab === 'masterclass' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                How to Answer Every Item
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Choose a subject, class, and item type to see what it tests, how to recognize it, the exact answering procedure, worked examples, and mistakes to avoid.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <AppSelect
                  label="Masterclass Subject"
                  value={mcSubject}
                  onChange={(e) => {
                    const next = e.target.value;
                    setMcSubject(next);
                    const nextEntries = getItemEntriesForSubject(next);
                    setMcItemId(nextEntries[0]?.id || '');
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {masterclassSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </AppSelect>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Class
                </label>
                <AppSelect
                  label="Masterclass Class"
                  value={mcClass}
                  onChange={(e) => setMcClass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </AppSelect>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Item Type
                </label>
                <AppSelect
                  label="Item Type"
                  value={mcActiveEntry?.id || ''}
                  onChange={(e) => setMcItemId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {mcEntries.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.itemType}
                    </option>
                  ))}
                </AppSelect>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Question Format / Item No. (Optional)
                </label>
                <AppSelect
                  label="Question Format"
                  value={mcFormatNote}
                  onChange={(e) => setMcFormatNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="All formats">All formats</option>
                  <option value="Scenario-based">Scenario-based CBC Item</option>
                  <option value="Structured / Short Answer">Structured / Short Answer</option>
                  <option value="Practical / Investigation">Practical / Investigation</option>
                  <option value="Essay / Discussion">Essay / Discussion</option>
                </AppSelect>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
              <input
                type="text"
                value={mcItemNumberInput}
                onChange={(e) => setMcItemNumberInput(e.target.value)}
                placeholder="Checking a specific item number? e.g. Item 1 or Item 6..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              {mcItemNumberInput.trim() && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-md px-3 py-1.5">
                  Item numbering ({mcItemNumberInput.trim()}) varies by paper, mock, and assessment format. Always match your actual question text to the item type rather than assuming one fixed number rule.
                </p>
              )}
            </div>
          </div>

          {mcActiveEntry && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400">
                    {mcActiveEntry.subject} · {mcClass} · {mcActiveEntry.assessmentFormat}
                  </p>
                  <h3 className="text-lg font-bold text-[#0b1d36] dark:text-white">
                    {mcActiveEntry.itemType}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {mcActiveEntry.curriculumVersion} · Item No.: {mcActiveEntry.itemNumber} · Status: {mcActiveEntry.verificationStatus}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const matchingMod = SUBJECT_ANSWERING_MODULES.find((m) =>
                        m.name.toLowerCase().includes(mcActiveEntry.subject.toLowerCase().slice(0, 5))
                      );
                      if (matchingMod) setSubjectName(matchingMod.name);
                      setClassLevel(mcClass);
                      setEducationLevel(mcClass === 'S5' || mcClass === 'S6' ? 'Upper Secondary' : 'Lower Secondary');
                      setQuestion(mcActiveEntry.exampleQuestion);
                      setMode('GUIDED ANSWERING');
                      setTab('studio');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
                  >
                    <span>Practice in Studio</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const matchingMod = SUBJECT_ANSWERING_MODULES.find((m) =>
                        m.name.toLowerCase().includes(mcActiveEntry.subject.toLowerCase().slice(0, 5))
                      );
                      if (matchingMod) setSubjectName(matchingMod.name);
                      setClassLevel(mcClass);
                      setEducationLevel(mcClass === 'S5' || mcClass === 'S6' ? 'Upper Secondary' : 'Lower Secondary');
                      setQuestion(mcActiveEntry.exampleQuestion);
                      setStudentAnswer('');
                      setMode('IMPROVE MY ANSWER');
                      setTab('studio');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <span>Write &amp; Get Feedback</span>
                  </button>
                </div>
              </div>

              {mcActiveEntry.avoidGenericFormulaNote && (
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                  {mcActiveEntry.avoidGenericFormulaNote}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#0b1d36] dark:text-white">
                    1. What This Item Tests
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {mcActiveEntry.purpose}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#0b1d36] dark:text-white">
                    2. How to Recognize It
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {mcActiveEntry.howToRecognize}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0b1d36] dark:text-white">
                    3. Step-by-Step Answering Procedure
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {mcActiveEntry.approach}
                  </p>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {mcActiveEntry.stepByStepProcedure.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-[#0b1d36] dark:text-white mb-1">
                      4. Expected Answer Structure
                    </p>
                    <div className="rounded-lg bg-[#f2fbf6] dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200">
                      <MathMarkdown content={mcActiveEntry.expectedAnswerStructure} />
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#0b1d36] dark:text-white mb-1">
                      5. Key Subject Terminology
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {mcActiveEntry.terminology.join(' · ')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1">
                      6. Common Mistakes to Avoid
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      {mcActiveEntry.commonMistakes.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
                <p className="text-xs font-semibold text-[#0b1d36] dark:text-white">
                  7. Worked Example (Question &amp; Model Answer)
                </p>
                <p className="text-xs italic text-slate-600 dark:text-slate-400">
                  {mcActiveEntry.exampleQuestion}
                </p>
                <div className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-xs">
                  <MathMarkdown content={mcActiveEntry.exampleAnswer} />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  <strong className="text-slate-700 dark:text-slate-300">Marking considerations:</strong>{' '}
                  {mcActiveEntry.markingConsiderations}
                </span>
                <span className="shrink-0">
                  Source: {mcActiveEntry.sourceReference}
                </span>
              </div>
            </div>
          )}

          {/* Equivalent Teacher-Style Rephrasing Guide */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
                Recognizing Equivalent Teacher Question Phrasing
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Different wordings often test the exact same skill and need the same answering method.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {QUESTION_REPHRASING_GROUPS.map((grp) => (
                <div
                  key={grp.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1"
                >
                  <p className="text-xs font-semibold text-[#0b1d36] dark:text-white">
                    {grp.canonicalCommand}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Phrasings: {grp.equivalentPhrasings.slice(0, 4).join(' · ')}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {grp.answeringMethod}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <QualityReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        subject={subjectName}
        classLevel={classLevel}
        topic={topic || question.slice(0, 60)}
        excerpt={reviewOutput ? reviewOutput.improvedModelAnswer : lessonOutput}
      />
    </div>
  );
}
