import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  ClassifiedAiError,
  buildPublicCacheKey,
  checkIpRateLimit,
  classifyAiError,
  executeWithResilience,
  extractCitationsFromInteraction,
  getAiDiagnostics,
  setAiTelemetrySink,
} from './server/aiEngine.ts';
import {
  buildSubjectIntelligenceDirective,
  detectSubjectsFromText,
} from './src/shared/subjectIntelligence.ts';
import { registerUnebRoutes } from './server/unebRoutes.ts';
import { registerCurriculumUpdateRoutes } from './server/curriculumMonitor.ts';
import { registerExamItemRoutes } from './server/examItemRoutes.ts';
import { registerResearchRoutes } from './server/researchRoutes.ts';
import { attachVoiceLiveWebSocket, registerVoiceLiveRoutes } from './server/voiceLiveRoutes.ts';
import {
  enforceDailyAiCapMiddleware,
  getRuntimeAiConfig,
  getRuntimeFeatureFlags,
  hydratePlatformConfigFromFirestore,
  isFeatureEnabledServer,
  recordAiUsageEvent,
  registerAdminControlRoutes,
  requireFeatureEnabled,
  setActiveVoiceSessionsCount,
} from './server/adminControlRoutes.ts';
import { buildEducationUpdatesPromptBlock } from './src/shared/curriculumUpdates.ts';
import { buildTopicItemIntelligenceBlock, detectTopicItemQueryIntent } from './src/shared/examItemIndex.ts';
import {
  buildStudentProfilePromptBlock,
  extractTeacherSignal,
} from './src/shared/learningProfile.ts';
import { buildResearchedResourcesPromptBlock } from './src/shared/educationalResources.ts';
import {
  getAllowedOrigins,
  isSafeHttpUrl,
  requireFirebaseAuth,
  requireSameOriginIfPresent,
} from './server/authVerify.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
// Trust only the immediate reverse proxy hop (Cloud Run) to prevent X-Forwarded-For spoofing
app.set('trust proxy', 1);

// Security headers (COOP set to allow-popups so Google signInWithPopup works; no X-Frame-Options for iframe preview)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self), geolocation=(), payment=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Explicit allowlist CORS support for separate static frontends (never wildcard *)
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin) {
    const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
    if (getAllowedOrigins().includes(normalized)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
      }
    }
  }
  next();
});

// Larger JSON body limit strictly scoped to file/audio upload routes; default 1 MB everywhere else
const uploadJsonParser = express.json({ limit: '30mb' });
app.use(['/api/tutor', '/api/answering', '/api/uneb-master', '/api/transcribe', '/api/exam-items/extract'], uploadJsonParser);
app.use(express.json({ limit: '1mb' }));

// Shared Gemini client (server-side only; API key is never exposed to clients)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta audio client for TTS and transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Allowed free-tier model chain (all verified in @google/genai skill)
const FAST_RELIABLE_MODEL = 'gemini-3.5-flash-lite';
const PRIMARY_REASONING_MODEL = 'gemini-helium';
const SECONDARY_FALLBACK_MODEL = 'gemini-4-hydrogen';

const STANDARD_FALLBACKS = [PRIMARY_REASONING_MODEL, SECONDARY_FALLBACK_MODEL];
const REASONING_FALLBACKS = [FAST_RELIABLE_MODEL, SECONDARY_FALLBACK_MODEL];

// Abuse protection keyed by verified user ID (or Express-resolved IP when absent)
function aiRateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
  const rateKey = req.authUser?.uid ? `uid:${req.authUser.uid}` : `ip:${req.ip || 'unknown'}`;
  const check = checkIpRateLimit(rateKey);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSec));
    return res.status(429).json({
      error: `Too many requests from your account in a short time. Please wait ${check.retryAfterSec} seconds and click Retry—your question is saved.`,
      errorKind: 'RATE_LIMIT',
      retryable: true,
      retryAfterSec: check.retryAfterSec,
    });
  }
  next();
}

setAiTelemetrySink((event) => {
  recordAiUsageEvent(event);
});

function getDynamicTextModels() {
  const cfg = getRuntimeAiConfig();
  const primary = cfg.primaryTextModel || FAST_RELIABLE_MODEL;
  const fallbacks = Array.from(
    new Set([cfg.fallbackTextModel || PRIMARY_REASONING_MODEL, FAST_RELIABLE_MODEL, SECONDARY_FALLBACK_MODEL])
  ).filter((m) => m !== primary);
  return { primary, fallbacks };
}

const aiGuard = [requireSameOriginIfPresent, requireFirebaseAuth, aiRateLimitMiddleware, enforceDailyAiCapMiddleware];

// Create an AbortController that cancels Gemini work ONLY if client disconnects mid-response
function bindClientAbort(req: Request, res: Response): AbortController {
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      ac.abort();
    }
  });
  return ac;
}

const ImageInputSchema = z.object({
  base64: z.string().min(10).max(12_000_000),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
});

const CurriculumSnippetSchema = z.object({
  title: z.string().max(200),
  sourceType: z.string().max(80),
  classLevel: z.string().max(30),
  subject: z.string().max(80),
  topic: z.string().max(160),
  learningOutcome: z.string().max(1000).optional(),
  competency: z.string().max(800).optional(),
  sectionRef: z.string().max(120).optional(),
  officialUrl: z.string().max(300).optional(),
  isRevisedCbc: z.boolean(),
  contentExcerpt: z.string().max(6000),
});

const VerifiedTechniqueSchema = z.object({
  subject: z.string().max(80),
  classLevel: z.string().max(20),
  topic: z.string().max(160),
  commandWord: z.string().max(40),
  answeringApproach: z.string().max(2000),
  commonMistakes: z.string().max(800).optional(),
  markingGuide: z.string().max(800).optional(),
  sourceDocument: z.string().max(240).optional(),
  sourcePage: z.string().max(60).optional(),
  verificationStatus: z.string().max(40),
  curriculumVersion: z.string().max(120).optional(),
  assessmentFormat: z.string().max(160).optional(),
  itemNumber: z.string().max(40).optional(),
  itemType: z.string().max(120).optional(),
  questionStructure: z.string().max(800).optional(),
  exampleQuestion: z.string().max(800).optional(),
});

const EducationUpdateSnippetSchema = z.object({
  id: z.string().max(128),
  title: z.string().max(200),
  sourceOrganisation: z.string().max(180),
  sourceUrl: z.string().max(600),
  publicationDate: z.string().max(60),
  curriculumVersion: z.string().max(120),
  educationLevel: z.string().max(60),
  subjects: z.array(z.string().max(80)).max(12),
  applicableAssessmentPeriod: z.string().max(80),
  documentPurpose: z.enum([
    'Syllabus',
    'Assessment Guideline',
    'Examination Notice',
    'Sample Assessment Item',
    'Curriculum Framework',
    'Ministry Circular',
    'Teaching Resource',
    'Administrative Announcement',
    'Other',
  ]),
  changeType: z.enum([
    'Syllabus Change',
    'Assessment Format Change',
    'Teaching Method Update',
    'Examination Notice',
    'Administrative Only',
    'Unknown / Needs Review',
  ]),
  verificationStatus: z.enum([
    'Officially verified',
    'Awaiting verification',
    'Supplementary teacher guidance',
    'Historical information',
    'Unverified information',
  ]),
  documentStatus: z.enum(['current', 'superseded', 'pending', 'rejected']),
  extractedSummary: z.string().max(1200),
  answeringMethodNotes: z.string().max(1000).optional(),
});

const ExamItemMappingSnippetSchema = z.object({
  id: z.string().max(128),
  subject: z.string().max(80),
  classLevel: z.string().max(20),
  examType: z.string().max(80),
  paper: z.string().max(60),
  year: z.number().int().min(1990).max(2040),
  itemNumber: z.string().max(40),
  questionText: z.string().max(4000),
  mainTopic: z.string().max(160),
  subtopics: z.array(z.string().max(120)).max(16).default([]),
  competencies: z.array(z.string().max(180)).max(12).default([]),
  commandWords: z.array(z.string().max(40)).max(10).default([]),
  questionFormat: z.string().max(80),
  marks: z.number().int().min(0).max(200).nullable().optional(),
  expectedApproach: z.string().max(2500),
  sourceDocument: z.string().max(240),
  sourcePage: z.string().max(40).optional(),
  sourceType: z.enum([
    'official_past_paper',
    'sample_assessment_paper',
    'verified_assessment_material',
    'teacher_mock',
  ]),
  verificationStatus: z.enum([
    'Verified',
    'Sample (Not Official UNEB)',
    'Pending Verification',
  ]),
});

const TutorRequestSchema = z.object({
  tutorKind: z.enum(['student', 'math', 'teacher']).default('student'),
  mode: z.string().max(60).default('Teach Me'),
  educationLevel: z.string().max(40).default('Lower Secondary'),
  classLevel: z.string().max(20).default('S1'),
  subject: z.string().max(80).default('Mathematics'),
  topic: z.string().max(160).default('Whole numbers'),
  language: z.enum(['English', 'Luganda', 'Kiswahili']).default('English'),
  message: z.string().min(1).max(16000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(16000),
      })
    )
    .max(24)
    .default([]),
  imageBase64: z.string().max(12_000_000).optional(),
  imageMimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']).optional(),
  images: z.array(ImageInputSchema).max(6).optional(),
  curriculumSnippets: z.array(CurriculumSnippetSchema).max(6).default([]),
  verifiedTechniques: z.array(VerifiedTechniqueSchema).max(5).default([]),
  educationUpdates: z.array(EducationUpdateSnippetSchema).max(5).default([]),
  examItemMappings: z.array(ExamItemMappingSnippetSchema).max(10).default([]),
  availablePaperLabels: z.array(z.string().max(220)).max(20).default([]),
  examItemIntent: z.enum(['topic_to_item', 'item_to_topic', 'general']).optional(),
  lastCurriculumSyncDate: z.string().max(60).optional(),
  useWebGrounding: z.boolean().default(false),
  includeWhyGoodAnswer: z.boolean().default(true),
  studentProfile: z
    .object({
      classLevel: z.string().max(20).optional(),
      totalCorrect: z.number().int().min(0).max(99999).optional(),
      totalIncorrect: z.number().int().min(0).max(99999).optional(),
      topicsUnderstood: z.array(z.string().max(140)).max(30).optional(),
      topicsNeedingHelp: z.array(z.string().max(140)).max(30).optional(),
      recentMistakes: z.array(z.string().max(220)).max(20).optional(),
      topicStats: z
        .array(
          z.object({
            subject: z.string().max(80),
            classLevel: z.string().max(20),
            topic: z.string().max(120),
            status: z.enum(['studied', 'understood', 'needs_support']),
            correctCount: z.number().int().min(0).max(999),
            incorrectCount: z.number().int().min(0).max(999),
            lastMistakeNote: z.string().max(240).optional(),
            lastPracticedAt: z.string().max(60),
          })
        )
        .max(35)
        .optional(),
    })
    .optional(),
  researchedResources: z
    .array(
      z.object({
        id: z.string().max(128),
        title: z.string().max(240),
        sourceUrl: z.string().max(600),
        sourceType: z.enum(['youtube', 'webpage', 'manual_notes']),
        subject: z.string().max(80),
        classLevel: z.string().max(20),
        topic: z.string().max(160),
        channelOrAuthor: z.string().max(160).optional(),
        transcriptAvailable: z.boolean(),
        transcriptSource: z.enum([
          'auto_captions',
          'manual_transcript',
          'webpage_text',
          'manual_notes',
          'metadata_only',
        ]),
        summary: z.string().max(700),
        definitions: z.array(z.string().max(400)).max(8).default([]),
        keyExplanations: z.array(z.string().max(500)).max(8).default([]),
        workedExamples: z.array(z.string().max(800)).max(5).default([]),
        teachingApproach: z.string().max(500).default(''),
        examTechniques: z.array(z.string().max(400)).max(6).default([]),
        structuredNotes: z.string().max(1500).default(''),
      })
    )
    .max(4)
    .default([]),
});

const TeacherRequestSchema = z.object({
  resourceType: z.enum([
    'Lesson Plan',
    'Scheme of Work',
    'Classroom Notes',
    'Worksheet',
    'Practical Activity',
    'Assessment Rubric',
    'Differentiated Guide',
    'Marking Guide',
  ]),
  educationLevel: z.string().max(40),
  classLevel: z.string().max(20),
  subject: z.string().max(80),
  topic: z.string().max(160),
  duration: z.string().max(60).default('40 minutes'),
  classSize: z.string().max(40).default('45 learners'),
  learnerNeeds: z.string().max(600).default('Mixed ability class'),
  language: z.enum(['English', 'Luganda', 'Kiswahili']).default('English'),
  additionalInstructions: z.string().max(1500).default(''),
  curriculumSnippets: z.array(CurriculumSnippetSchema).max(6).default([]),
  useWebGrounding: z.boolean().default(false),
});

const QuestionsRequestSchema = z.object({
  educationLevel: z.string().max(40),
  classLevel: z.string().max(20),
  subject: z.string().max(80),
  topic: z.string().max(160),
  learningOutcome: z.string().max(600).default(''),
  difficulty: z.enum(['Foundational', 'Standard CBC', 'Challenging']).default('Standard CBC'),
  count: z.number().int().min(1).max(10).default(4),
  format: z.string().max(60).default('Scenario-based'),
  language: z.enum(['English', 'Luganda', 'Kiswahili']).default('English'),
  curriculumSnippets: z.array(CurriculumSnippetSchema).max(6).default([]),
});

const EvaluateRequestSchema = z.object({
  classLevel: z.string().max(20),
  subject: z.string().max(80),
  topic: z.string().max(160),
  questionText: z.string().min(3).max(4000),
  expectedGuide: z.string().max(4000).default(''),
  studentAnswer: z.string().min(1).max(4000),
  maxScore: z.number().min(1).max(100).default(10),
  language: z.enum(['English', 'Luganda', 'Kiswahili']).default('English'),
});

const TtsRequestSchema = z.object({
  text: z.string().min(1).max(2500),
  language: z.enum(['English', 'Luganda', 'Kiswahili']).default('English'),
});

const TranscribeRequestSchema = z.object({
  audioBase64: z.string().min(10).max(15_000_000),
  mimeType: z.string().max(80).default('audio/webm'),
});

const NcdcSearchSchema = z.object({
  query: z.string().min(2).max(200),
  classLevel: z.string().max(20).optional(),
  subject: z.string().max(80).optional(),
});

const AnsweringRequestSchema = z.object({
  subject: z.string().min(2).max(100),
  educationLevel: z.string().max(40).default('Lower Secondary'),
  classLevel: z.string().max(20).default('S2'),
  topic: z.string().max(160).default(''),
  question: z.string().min(3).max(6000),
  marks: z.number().int().min(1).max(100).nullable().optional(),
  commandWordOverride: z.string().max(40).optional(),
  mode: z.enum([
    'LEARN THE METHOD',
    'GUIDED ANSWERING',
    'MODEL ANSWER',
    'IMPROVE MY ANSWER',
    'EXAMINER MODE',
    'POINT DEVELOPMENT',
    'PRACTICE MODE',
  ]),
  studentAnswer: z.string().max(6000).optional(),
  markingGuide: z.string().max(4000).optional(),
  weakPoint: z.string().max(1000).optional(),
  images: z.array(ImageInputSchema).max(4).optional(),
  curriculumSnippets: z.array(CurriculumSnippetSchema).max(6).default([]),
  verifiedTechniques: z.array(VerifiedTechniqueSchema).max(5).default([]),
  educationUpdates: z.array(EducationUpdateSnippetSchema).max(5).default([]),
  examItemMappings: z.array(ExamItemMappingSnippetSchema).max(10).default([]),
  availablePaperLabels: z.array(z.string().max(220)).max(20).default([]),
  examItemIntent: z.enum(['topic_to_item', 'item_to_topic', 'general']).optional(),
  lastCurriculumSyncDate: z.string().max(60).optional(),
  techniqueNotes: z.string().max(3000).optional(),
  useWebGrounding: z.boolean().default(false),
  includeWhyGoodAnswer: z.boolean().default(true),
});

function sendClassifiedError(res: Response, err: unknown) {
  const classified = err instanceof ClassifiedAiError ? err : classifyAiError(err, false);
  if (classified.kind === 'ABORTED') {
    if (!res.headersSent) {
      return res.status(499).json({
        error: classified.userMessage,
        errorKind: classified.kind,
        retryable: false,
      });
    }
    return;
  }
  if (classified.retryAfterMs > 0) {
    res.setHeader('Retry-After', String(Math.ceil(classified.retryAfterMs / 1000)));
  }
  return res.status(classified.httpStatus).json({
    error: classified.userMessage,
    errorKind: classified.kind,
    retryable: classified.retryable,
  });
}

function buildSnippetContext(snippets: z.infer<typeof CurriculumSnippetSchema>[]): string {
  if (!snippets.length) {
    return 'No uploaded NCDC document excerpts matched this exact query. Clearly note when information comes from general Ugandan curriculum knowledge rather than a verified uploaded document.';
  }
  return snippets
    .map(
      (s, i) =>
        `[Source ${i + 1}] ${s.title} (${s.sourceType} | ${s.classLevel} | ${s.subject} | Topic: ${s.topic} | ${s.isRevisedCbc ? 'Revised CBC' : 'Historical Pre-CBC'}${s.sectionRef ? ` | Section: ${s.sectionRef}` : ''}${s.officialUrl ? ` | URL: ${s.officialUrl}` : ''})\n` +
        (s.learningOutcome ? `Learning Outcome: ${s.learningOutcome}\n` : '') +
        (s.competency ? `Competency: ${s.competency}\n` : '') +
        `Excerpt: ${s.contentExcerpt.slice(0, 1200)}`
    )
    .join('\n\n');
}

function sanitizeSafeSources(
  list: Array<{ title: string; url: string; sectionRef?: string }>
): Array<{ title: string; url: string; sectionRef?: string }> {
  return list
    .map((s) => ({
      ...s,
      url: isSafeHttpUrl(s.url) ? s.url.trim() : 'https://ncdc.go.ug/',
    }))
    .slice(0, 8);
}

function extractSources(interaction: any): Array<{ url: string; title: string }> {
  const raw = Array.isArray(interaction?.__cachedSources)
    ? interaction.__cachedSources
    : extractCitationsFromInteraction(interaction);
  return raw.filter((s: any) => s && typeof s.url === 'string' && isSafeHttpUrl(s.url));
}

function stripMarkdownForTts(text: string): string {
  return text
    .replace(/\$\$[\s\S]*?\$\$/g, ' (mathematical expression) ')
    .replace(/\$[^$]+\$/g, ' formula ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_>`~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

function normalizeImages(
  images?: Array<{ base64: string; mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' }>,
  legacyBase64?: string,
  legacyMime?: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'
) {
  const list = [...(images || [])];
  if (legacyBase64 && legacyMime && list.length === 0) {
    list.push({ base64: legacyBase64, mimeType: legacyMime });
  }
  return list.slice(0, 6);
}

// Minimal public health endpoint (no internal secret/config exposure)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Authenticated runtime diagnostics for quota/queue/fallback inspection
app.get('/api/ai-status', requireSameOriginIfPresent, requireFirebaseAuth, (_req: Request, res: Response) => {
  res.json(
    getAiDiagnostics({
      primary: FAST_RELIABLE_MODEL,
      fallbacks: [PRIMARY_REASONING_MODEL, SECONDARY_FALLBACK_MODEL],
      tts: 'gemini-3.8-flash-lite-tts',
      transcribe: 'gemini-3.5-transcribe',
    })
  );
});

// 1. Student AI, Mathematics AI & Ask My Teacher AI
app.post('/api/tutor', ...aiGuard, requireFeatureEnabled('ai_tutor'), async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = TutorRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid tutor request payload.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet. Please check Settings > Secrets.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const data = parsed.data;
    const uploadedImages = normalizeImages(data.images, data.imageBase64, data.imageMimeType);
    const hasImages = uploadedImages.length > 0;
    const snippetContext = buildSnippetContext(data.curriculumSnippets);
    const educationUpdatesContext = buildEducationUpdatesPromptBlock(
      data.educationUpdates,
      data.lastCurriculumSyncDate || null
    );
    const tutorQueryIntent = data.examItemIntent || detectTopicItemQueryIntent(data.message).intent;
    const topicItemBlock = buildTopicItemIntelligenceBlock({
      queryText: data.message,
      subjectHint: data.subject,
      classLevel: data.classLevel,
      examItemMappings: data.examItemMappings,
      availablePaperLabels: data.availablePaperLabels,
      intentOverride: tutorQueryIntent,
    });
    const studentProfileBlock = buildStudentProfilePromptBlock(data.studentProfile, data.subject);
    const researchedResourcesBlock = buildResearchedResourcesPromptBlock(data.researchedResources);
    const detection = detectSubjectsFromText(data.message, data.subject);

    const languageDirective =
      data.language === 'English'
        ? 'Respond in clear, age-appropriate Ugandan classroom English.'
        : `Respond in clear English paired with helpful ${data.language} explanations and translations of difficult academic terms. Keep ALL mathematical symbols, equations, SI units, and scientific terminology strictly accurate during translation.`;

    const mathRules =
      data.tutorKind === 'math' || detection.isMath
        ? `
MATHEMATICS TEACHING ENGINE (strictly verify every arithmetic step before writing):
1. Identify the exact mathematical concept being tested.
2. Explain the method before computing.
3. Show every important calculation using clean LaTeX ($...$ inline and $$...$$ display blocks).
4. Explain WHY each step is necessary.
5. Double-check your arithmetic so you never invent a wrong solution.
6. If the student uploaded a photo of handwritten work or shared an attempt, detect incorrect working and pinpoint the exact line where the mistake occurred.
7. Suggest an alternative solution method when helpful.
8. Include a quick visual sketch using simple ASCII/table or clear geometric description when appropriate.
9. End with a similar practice question for the learner to try.`
        : '';

    const subjectIntelligence =
      data.tutorKind !== 'math'
        ? buildSubjectIntelligenceDirective({
            questionText: data.message,
            selectedSubject: data.subject,
            classLevel: data.classLevel,
            hasImages,
            includeWhyGoodAnswer: data.includeWhyGoodAnswer,
            verifiedTechniques: data.verifiedTechniques,
          })
        : hasImages
          ? `
EXAM PHOTOGRAPH RECOGNITION (MATHEMATICS):
- Inspect ALL uploaded page(s), preserving exact original numbering and subquestions (a), (b), (i), (ii).
- Extract diagrams, tables, units, and handwritten steps faithfully. If any digit/symbol is genuinely unreadable, ask the learner for a clearer photo rather than guessing.`
          : '';

    const systemInstruction = `You are a patient, experienced, encouraging Ugandan classroom teacher inside Uganda CBC AI.
Your academic authority is Uganda's National Curriculum Development Centre (NCDC) Competence-Based Curriculum (CBC) — https://ncdc.go.ug/.

CRITICAL QUALITY RULES:
- NEVER confuse the old O-Level curriculum with the revised Lower Secondary Competence-Based Curriculum (S1–S4). If historical pre-CBC material is mentioned, label it explicitly as "Historical (Pre-CBC)".
- NEVER fabricate official NCDC learning outcomes, syllabus page numbers, UNEB official exam questions, biblical quotes, Quranic verses, or scientific facts. If a snippet is not present in the retrieved curriculum context below, state briefly: "General curriculum explanation — verify exact statutory wording at ncdc.go.ug."
- NEVER humiliate, scold, or discourage a learner. Adapt gently when misconceptions appear.
- Connect learning to authentic Ugandan contexts (markets, farming, boda-boda transport, household budgets in UGX, community water, school gardens).
- Emphasize CBC generic skills (critical thinking, creativity, communication, collaboration, problem-solving, self-directed learning), values, and cross-cutting issues.

${languageDirective}

CURRENT CONTEXT:
- Tutor Type: ${data.tutorKind}
- Mode: ${data.mode}
- Education Level: ${data.educationLevel}
- Class: ${data.classLevel}
- Selected Subject: ${data.subject}
- Auto-Detected Subject: ${detection.detectedSubject}${detection.secondarySubjects.length ? ` (+ ${detection.secondarySubjects.join(', ')})` : ''}
- Topic: ${data.topic}

CONVERSATION MODE GUIDANCE:
- "Teach Me": Structured classroom teaching — simple intro, objectives, prior knowledge, step-by-step explanation, worked examples, real-life Ugandan application, comprehension check, short practice task.
- "Explain Simply": Plain language, gentle analogies, and short sentences suited to ${data.classLevel}.
- "Step-by-Step": Break down the problem cleanly, explaining why each move is valid.
- "Test Me": Ask 2–3 diagnostic questions one short batch at a time and WAIT for the learner's response.
- "Practice Mode": Give graded exercises (Foundational → Standard CBC → Extension).
- "Exam Preparation": CBC-aligned scenario revision, clearly distinguishing suggested practice from historical pre-CBC questions.
- "Real-Life Application": Show how this topic solves everyday community, farm, shop, or family challenges in Uganda.
- "Challenge Mode": Pose a rich multi-step reasoning or investigation challenge.
- "Correct My Work": Audit the learner's steps kindly, highlight what they did right, pinpoint exact errors, and guide corrections.
- "Ask My Teacher AI": Provide professional Ugandan pedagogy, CBC facilitation advice, differentiation strategies, and assessment guidance.
${mathRules}
${subjectIntelligence}

RETRIEVED NCDC CURRICULUM KNOWLEDGE BASE:
${snippetContext}

${educationUpdatesContext}
${topicItemBlock}

${studentProfileBlock}

${researchedResourcesBlock}

INTERACTIVE UGANDAN CLASSROOM TEACHER PEDAGOGY (apply when tutoring students; adapt naturally without sounding scripted):
- Act like a warm, observant, real Ugandan classroom teacher guiding ONE individual student step by step — NOT a passive answer dump.
- If the student asks a direct factual/exam/item-number question OR explicitly asks for the direct answer, give the clear, complete answer FIRST without forcing an unwanted quiz.
- Otherwise, during teaching turns: (1) identify the concept and class level clearly, (2) explain in simple language using relatable Ugandan everyday examples, (3) walk through worked steps cleanly, and (4) close naturally with 1–2 short, inviting **Check Your Understanding** question(s) so the student can actively reply and practice.
- When the student replies to a previous question:
  * **If correct:** praise specifically what they got right, reinforce the principle briefly, and gently step up to a slightly harder real-life application question.
  * **If incorrect:** respond patiently without scolding, pinpoint the exact misconception, re-explain using a simpler analogy or different method, give a hint or brief worked step, and offer a similar follow-up check question.
  * **If confused ("I don't understand", "please repeat", "too hard"):** slow down immediately, switch to a simpler everyday Ugandan analogy, break it into 2–3 tiny steps, and check only the very first step.
- When approved supplementary teacher resources are provided above, draw on their helpful examples, sequences, and exam tips naturally — and clearly distinguish them as supplementary teacher guidance rather than official NCDC curriculum. NEVER claim your model was permanently retrained.

Format cleanly with Markdown headings, bold point titles, numbered lists, and LaTeX math ($...$ / $$...$$). If the student asked strictly for the exact item number (not a section name), answer immediately with the verified item number(s) + year/paper (or honestly say it is not yet verified) and keep the answer concise. End with a brief line under "Source Basis:" naming which retrieved NCDC document(s) and/or supplementary teacher resource(s) were used (or noting honestly that it is a general curriculum explanation).

At the VERY END of your response (after "Source Basis:"), append this single-line silent tracking comment on its own line so the app updates the learner's profile (use neutral when just introducing a topic; use understood when the student just gave a correct answer; use mistake when they gave a wrong answer; use needs_support when they express confusion):
<!--TEACHER_META:{"detectedOutcome":"neutral","topicTag":"<short topic>","mistakeSummary":"<brief mistake if any, else empty>","suggestedExamTopic":"<short topic to practice>","checkQuestionAsked":true}-->`;

    // Trim history smartly to save TPM tokens while preserving context
    const recentHistory = data.history.slice(-6);
    const inputBlocks: any[] = [];
    for (const turn of recentHistory) {
      inputBlocks.push({
        type: turn.role === 'user' ? 'user_input' : 'model_output',
        content: [{ type: 'text', text: turn.content.slice(0, 2200) }],
      });
    }

    const currentContent: any[] = [];
    for (const img of uploadedImages) {
      currentContent.push({
        type: 'image',
        mime_type: img.mimeType,
        data: img.base64,
      });
    }
    currentContent.push({
      type: 'text',
      text: data.message,
    });

    const input =
      inputBlocks.length > 0
        ? [
            ...inputBlocks,
            {
              type: 'user_input',
              content: currentContent,
            },
          ]
        : currentContent;

    // Only cache strictly public, single-turn, non-image, non-private educational explanations
    const isCacheablePublic =
      recentHistory.length === 0 &&
      !hasImages &&
      !data.useWebGrounding &&
      data.mode !== 'Correct My Work' &&
      data.mode !== 'Test Me' &&
      data.examItemMappings.length === 0 &&
      data.researchedResources.length === 0 &&
      !studentProfileBlock &&
      tutorQueryIntent === 'general' &&
      data.message.length <= 420;

    const cacheKey = isCacheablePublic
      ? buildPublicCacheKey({
          route: 'tutor_v2',
          tutorKind: data.tutorKind,
          mode: data.mode,
          classLevel: data.classLevel,
          subject: data.subject,
          topic: data.topic.trim().toLowerCase(),
          language: data.language,
          includeWhyGoodAnswer: data.includeWhyGoodAnswer,
          msg: data.message.trim().toLowerCase().replace(/\s+/g, ' '),
          snippetsCount: data.curriculumSnippets.length,
        })
      : undefined;

    // Use dynamic primary/fallback models configured in AI Management Centre
    const { primary: tutorPrimaryModel, fallbacks: tutorFallbackModels } = getDynamicTextModels();
    const execResult = await executeWithResilience(ai, {
      routeLabel: 'tutor',
      primaryModel: tutorPrimaryModel,
      fallbackModels: tutorFallbackModels,
      wantsWebSearch: data.useWebGrounding,
      cacheKey,
      timeoutMs: hasImages ? 40_000 : 28_000,
      abortSignal: ac.signal,
      buildRequest: (model, allowWebSearch) => ({
        model,
        input,
        system_instruction: systemInstruction,
        ...(allowWebSearch ? { tools: [{ type: 'google_search' }] } : {}),
        generation_config: {
          thinking_level:
            model === FAST_RELIABLE_MODEL
              ? data.tutorKind === 'math' || hasImages
                ? 'medium'
                : 'low'
              : 'minimal',
        },
        store: false,
      }),
    });

    const webSources = extractSources(execResult.interaction);
    const kbSources = data.curriculumSnippets.map((s) => ({
      title: s.title,
      url: s.officialUrl || 'https://ncdc.go.ug/',
      sectionRef: s.sectionRef || s.sourceType,
    }));
    const teacherResourceSources = data.researchedResources.map((r) => ({
      title: `Supplementary Teacher Resource: ${r.title}`,
      url: r.sourceUrl,
      sectionRef: r.transcriptAvailable ? 'Researched Lesson' : 'Teacher Notes / Metadata',
    }));

    const { cleanText, signal: teacherSignal } = extractTeacherSignal(
      execResult.interaction.output_text ||
        'I could not generate a teaching response. Please try rephrasing your question.'
    );

    return res.json({
      text: cleanText,
      teacherSignal,
      curriculumAligned:
        data.curriculumSnippets.length > 0 ||
        webSources.some((s) => s.url.includes('ncdc.go.ug')),
      sources: sanitizeSafeSources([...kbSources, ...teacherResourceSources, ...webSources]),
      detectedSubject: detection.detectedSubject,
      secondarySubjects: detection.secondarySubjects,
      modelUsed: execResult.modelUsed,
      cached: execResult.cached,
      webSearchSkippedDueToQuota: execResult.webSearchSkippedDueToQuota,
    });
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

// 2. Teacher AI Assistant (Lesson plans, Schemes of Work, Rubrics, Notes, Differentiated Guides)
app.post('/api/teacher', ...aiGuard, requireFeatureEnabled('presentation_maker'), async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = TeacherRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid teacher resource request.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet. Please check Settings > Secrets.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const data = parsed.data;
    const snippetContext = buildSnippetContext(data.curriculumSnippets);

    const systemInstruction = `You are a senior Ugandan curriculum specialist and master educator assisting a classroom teacher.
Generate an authentic, ready-to-teach **${data.resourceType}** aligned to Uganda's NCDC Competence-Based Curriculum (CBC).
- Education Level: ${data.educationLevel}
- Class: ${data.classLevel}
- Subject: ${data.subject}
- Topic: ${data.topic}
- Duration: ${data.duration}
- Class Size: ${data.classSize}
- Learner Needs & Differentiation: ${data.learnerNeeds}
- Language: ${data.language}

REQUIRED SECTIONS (tailored to ${data.resourceType}):
- If Lesson Plan: Header table (School placeholder, Class, Subject, Topic, Time, Learners), Competency & Learning Outcome note (clearly marked if general vs verified from uploaded NCDC doc), Generic Skills, Values & Cross-Cutting Issues, Teaching & Learning Materials (locally available Ugandan resources), Prior Knowledge, Phased Lesson Development Table (Time | Teacher Activity | Learner Activity | Assessment/Evidence), Differentiated Support (struggling, average, fast learners), Homework / Real-life Extension, and Teacher Self-Evaluation & Reflection block.
- If Scheme of Work: Structured weekly Markdown table (Week | Period | Theme/Topic | Learning Outcome & Competency | Methodology/Activities | Materials | Assessment | Remarks).
- If Assessment Rubric: Clear 4-level CBC criteria matrix (Beginning / Developing / Proficient / Exemplary) with observable evidence descriptors.
- If Classroom Notes / Worksheet / Practical Activity / Differentiated Guide / Marking Guide: Clean structured Markdown ready for printing or chalkboard use, including Ugandan real-life scenarios and clear LaTeX math where relevant.

Never invent official UNEB examination questions or fake NCDC statutory page numbers. Distinguish clearly between "Suggested Classroom Resource" and official NCDC documents.

RETRIEVED NCDC DOCUMENTS:
${snippetContext}`;

    const prompt = data.additionalInstructions
      ? `Generate the ${data.resourceType} for ${data.classLevel} ${data.subject} — Topic: ${data.topic}.\nAdditional guidance from teacher: ${data.additionalInstructions}`
      : `Generate a complete, practical ${data.resourceType} for ${data.classLevel} ${data.subject} — Topic: ${data.topic}.`;

    const isCacheable = !data.additionalInstructions.trim() && !data.useWebGrounding;
    const cacheKey = isCacheable
      ? buildPublicCacheKey({
          route: 'teacher_v2',
          resourceType: data.resourceType,
          classLevel: data.classLevel,
          subject: data.subject,
          topic: data.topic.trim().toLowerCase(),
          duration: data.duration,
          language: data.language,
          snippetsCount: data.curriculumSnippets.length,
        })
      : undefined;

    const { primary: teacherPrimaryModel, fallbacks: teacherFallbackModels } = getDynamicTextModels();
    const execResult = await executeWithResilience(ai, {
      routeLabel: 'teacher',
      primaryModel: teacherPrimaryModel,
      fallbackModels: teacherFallbackModels,
      wantsWebSearch: data.useWebGrounding,
      cacheKey,
      timeoutMs: 38_000,
      abortSignal: ac.signal,
      buildRequest: (model, allowWebSearch) => ({
        model,
        input: prompt,
        system_instruction: systemInstruction,
        ...(allowWebSearch ? { tools: [{ type: 'google_search' }] } : {}),
        generation_config: {
          thinking_level: model === FAST_RELIABLE_MODEL ? 'medium' : 'minimal',
        },
        store: false,
      }),
    });

    const webSources = extractSources(execResult.interaction);
    const kbSources = data.curriculumSnippets.map((s) => ({
      title: s.title,
      url: s.officialUrl || 'https://ncdc.go.ug/',
    }));

    return res.json({
      content: execResult.interaction.output_text || 'No content generated.',
      curriculumAligned:
        data.curriculumSnippets.length > 0 ||
        webSources.some((s) => s.url.includes('ncdc.go.ug')),
      sources: sanitizeSafeSources([...kbSources, ...webSources]),
      sourceNote:
        data.curriculumSnippets.length > 0
          ? `Grounded in ${data.curriculumSnippets.length} knowledge base document(s). Verify final statutory wording at ncdc.go.ug.`
          : 'Suggested classroom resource aligned to NCDC CBC structure — verify exact learning outcomes at ncdc.go.ug.',
      modelUsed: execResult.modelUsed,
      cached: execResult.cached,
      webSearchSkippedDueToQuota: execResult.webSearchSkippedDueToQuota,
    });
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

// 3. Competence-Based Question Generator (Structured JSON)
app.post('/api/questions', ...aiGuard, requireFeatureEnabled('examination_centre'), async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = QuestionsRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid question generation payload.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet. Please check Settings > Secrets.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const data = parsed.data;
    const snippetContext = buildSnippetContext(data.curriculumSnippets);

    const prompt = `Create ${data.count} original, competence-based ${data.format} assessment questions for Uganda's Competence-Based Curriculum:
- Education Level: ${data.educationLevel}
- Class: ${data.classLevel}
- Subject: ${data.subject}
- Topic: ${data.topic}
- Target Learning Outcome: ${data.learningOutcome || 'Align with typical NCDC expectations for this class and topic (note if general).'}
- Difficulty: ${data.difficulty}
- Language: ${data.language}

Use authentic everyday Ugandan contexts (e.g., farmers calculating garden area, shopkeepers calculating profit/loss in UGX, household budgets, community water supply, local governance, classroom measurements, school environmental audits).
For **Scenario-based** items (especially S1–S4 / UCE CBC), follow the authentic Ugandan **Item → Scenario (context/trigger) → Role/Persona (optional where suitable) → Task** structure with clear sub-parts (a), (b), word limits (for English summary/writing tasks), or data tables where helpful.
Use appropriate subject-specific answering format in every suggestedAnswer and markingGuide (including holistic CBC criteria notes rather than rote point counting alone).
For Mathematics/Physics calculations, verify every single arithmetic step carefully so answers and marking guides are 100% accurate.
Clearly label every item as a suggested practice question — never pretend it is an official UNEB examination.

RETRIEVED NCDC CONTEXT:
${snippetContext}`;

    const { primary: qPrimaryModel, fallbacks: qFallbackModels } = getDynamicTextModels();
    const execResult = await executeWithResilience(ai, {
      routeLabel: 'questions',
      primaryModel: qPrimaryModel,
      fallbackModels: qFallbackModels,
      timeoutMs: 35_000,
      abortSignal: ac.signal,
      buildRequest: (model) => ({
        model,
        input: prompt,
        system_instruction:
          'You are an expert Ugandan CBC assessment author. Produce accurate, original, curriculum-aligned questions with verified math working and subject-appropriate marking guides. Return strictly valid JSON matching the schema.',
        store: false,
        generation_config: { thinking_level: model === FAST_RELIABLE_MODEL ? 'medium' : 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              disclaimer: { type: 'string' },
              totalMarks: { type: 'integer' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    number: { type: 'integer' },
                    intendedCompetency: { type: 'string' },
                    learningOutcome: { type: 'string' },
                    instructions: { type: 'string' },
                    questionText: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    marks: { type: 'integer' },
                    suggestedAnswer: { type: 'string' },
                    explanation: { type: 'string' },
                    markingGuide: { type: 'string' },
                  },
                  required: [
                    'number',
                    'intendedCompetency',
                    'learningOutcome',
                    'instructions',
                    'questionText',
                    'marks',
                    'suggestedAnswer',
                    'explanation',
                    'markingGuide',
                  ],
                },
              },
            },
            required: ['title', 'disclaimer', 'totalMarks', 'questions'],
          },
        },
      }),
    });

    const jsonText = execResult.interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({
        error: 'The AI returned an empty question set. Please retry.',
        retryable: true,
      });
    }
    const payload = JSON.parse(jsonText);
    return res.json({
      ...payload,
      isOfficialExam: false,
      curriculumAligned: data.curriculumSnippets.length > 0,
      modelUsed: execResult.modelUsed,
    });
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

// 4. Mark / Evaluate Student Answer with Competency Evidence (never cached — private learner work)
app.post('/api/evaluate', ...aiGuard, requireFeatureEnabled('examination_centre'), async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = EvaluateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid evaluation payload.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet. Please check Settings > Secrets.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const data = parsed.data;
    const detection = detectSubjectsFromText(data.questionText, data.subject);

    const execResult = await executeWithResilience(ai, {
      routeLabel: 'evaluate',
      primaryModel: FAST_RELIABLE_MODEL,
      fallbackModels: STANDARD_FALLBACKS,
      timeoutMs: 30_000,
      abortSignal: ac.signal,
      buildRequest: (model) => ({
        model,
        input: `Assess this Ugandan learner's response kindly and accurately using ${detection.detectedSubject} expectations (${detection.recommendedStructure}).
Class: ${data.classLevel} | Subject: ${data.subject} | Topic: ${data.topic}
Max Score: ${data.maxScore}
Language for feedback: ${data.language}

Question:
${data.questionText}

Reference Marking Guide (if provided):
${data.expectedGuide || 'Use sound curriculum-aligned grading — clearly label any breakdown as Suggested.'}

Student's Answer:
${data.studentAnswer}`,
        system_instruction:
          'You are a fair, supportive Ugandan CBC teacher marking a student response. Check calculations and subject reasoning rigorously. Never humiliate the learner. Never award marks based purely on length. Identify strengths, exact misconceptions (if any), practical reasoning demonstrated, and next steps.',
        store: false,
        generation_config: { thinking_level: model === FAST_RELIABLE_MODEL ? 'medium' : 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              score: { type: 'number' },
              maxScore: { type: 'number' },
              competencyLevel: {
                type: 'string',
                enum: ['Beginning', 'Developing', 'Proficient', 'Exemplary'],
              },
              strengths: { type: 'string' },
              misconceptions: { type: 'string' },
              feedback: { type: 'string' },
              competenciesDemonstrated: {
                type: 'array',
                items: { type: 'string' },
              },
              recommendation: { type: 'string' },
            },
            required: [
              'score',
              'maxScore',
              'competencyLevel',
              'strengths',
              'misconceptions',
              'feedback',
              'competenciesDemonstrated',
              'recommendation',
            ],
          },
        },
      }),
    });

    const jsonText = execResult.interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({
        error: 'Empty evaluation response. Please retry.',
        retryable: true,
      });
    }
    const result = JSON.parse(jsonText);
    result.score = Math.max(0, Math.min(data.maxScore, Number(result.score) || 0));
    result.maxScore = data.maxScore;
    result.modelUsed = execResult.modelUsed;
    return res.json(result);
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

// 5. Text-to-Speech (Spoken explanations via gemini-3.8-flash-lite-tts)
app.post('/api/tts', ...aiGuard, requireFeatureEnabled('ai_tutor'), async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = TtsRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid TTS request.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const cleanText = stripMarkdownForTts(parsed.data.text);
    const execResult = await executeWithResilience(audioAi, {
      routeLabel: 'tts',
      primaryModel: 'gemini-3.8-flash-lite-tts',
      fallbackModels: ['gemini-3.8-flash-tts'],
      timeoutMs: 28_000,
      maxRetriesPerModel: 1,
      abortSignal: ac.signal,
      buildRequest: (model) => ({
        model,
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, clear, patient teacher explaining a lesson aloud',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: 'Kore',
            },
          ],
        },
        store: false,
      }),
    });

    const audio = execResult.interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: 'No speech audio returned. Please try again.', retryable: true });
    }
    return res.json({
      mimeType: audio.mime_type || 'audio/wav',
      data: audio.data,
    });
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

// 6. Audio Transcription (Voice questions via gemini-3.5-transcribe)
app.post('/api/transcribe', ...aiGuard, requireFeatureEnabled('ai_tutor'), async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = TranscribeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid audio transcription payload.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const rawMime = (parsed.data.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    const allowedAudio = ['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/aac'];
    const normalizedMime = allowedAudio.includes(rawMime) ? rawMime : 'audio/webm';

    const execResult = await executeWithResilience(audioAi, {
      routeLabel: 'transcribe',
      primaryModel: 'gemini-3.5-transcribe',
      fallbackModels: [FAST_RELIABLE_MODEL],
      timeoutMs: 28_000,
      abortSignal: ac.signal,
      buildRequest: (model) => ({
        model,
        input: [
          {
            type: 'audio',
            data: parsed.data.audioBase64,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text: 'Transcribe this student or teacher question accurately, keeping mathematical numbers and terms intact. Return only the spoken words.',
          },
        ],
        store: false,
      }),
    });

    return res.json({
      text: (execResult.interaction.output_text || '').trim(),
      modelUsed: execResult.modelUsed,
    });
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

// 7. Live NCDC Official Web Grounding Search (gracefully falls back when search quota is reached)
app.post('/api/ncdc-search', ...aiGuard, async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = NcdcSearchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid search query.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const { query, classLevel, subject } = parsed.data;
    const cacheKey = buildPublicCacheKey({
      route: 'ncdc_search_v2',
      query: query.trim().toLowerCase(),
      classLevel: classLevel || '',
      subject: subject || '',
    });

    const execResult = await executeWithResilience(ai, {
      routeLabel: 'ncdc-search',
      primaryModel: FAST_RELIABLE_MODEL,
      fallbackModels: STANDARD_FALLBACKS,
      wantsWebSearch: true,
      cacheKey,
      timeoutMs: 28_000,
      abortSignal: ac.signal,
      buildRequest: (model, allowWebSearch) => ({
        model,
        input: allowWebSearch
          ? `Find authentic Uganda National Curriculum Development Centre (ncdc.go.ug) syllabus references, learning framework details, or teaching guides for: ${query}${classLevel ? ` (Class: ${classLevel})` : ''}${subject ? ` (Subject: ${subject})` : ''}. Summarize only verified information found on official sources, clearly state if exact details could not be confirmed, and never fabricate learning outcomes or page numbers.`
          : `Summarize established Uganda NCDC Competence-Based Curriculum guidance for: ${query}${classLevel ? ` (Class: ${classLevel})` : ''}${subject ? ` (Subject: ${subject})` : ''}. Note clearly at the top that live web search quota was temporarily reached, so this overview uses general Uganda CBC curriculum knowledge and official statutory wording must be verified directly at https://ncdc.go.ug/. Never invent syllabus page numbers or exact official learning outcome quotes.`,
        ...(allowWebSearch ? { tools: [{ type: 'google_search' }] } : {}),
        store: false,
      }),
    });

    const sources = extractSources(execResult.interaction);
    return res.json({
      summary: execResult.interaction.output_text || 'No verified results found.',
      sources:
        sources.length > 0
          ? sources
          : [{ title: 'Uganda NCDC Official Portal (verify statutory syllabus)', url: 'https://ncdc.go.ug/' }],
      webSearchSkippedDueToQuota: execResult.webSearchSkippedDueToQuota,
      cached: execResult.cached,
      modelUsed: execResult.modelUsed,
    });
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

// 8. Subject Answering Techniques & Academic Response Intelligence Engine
app.post('/api/answering', ...aiGuard, requireFeatureEnabled('ai_tutor'), async (req: Request, res: Response) => {
  const ac = bindClientAbort(req, res);
  try {
    const parsed = AnsweringRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid answering coach request.', retryable: false });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'The AI service is not configured yet. Please check Settings > Secrets.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
    }

    const data = parsed.data;
    const subLower = data.subject.toLowerCase();
    if (
      subLower.includes('math') ||
      subLower === 'english' ||
      subLower.includes('english language') ||
      subLower === 'luganda' ||
      subLower === 'kiswahili' ||
      subLower.includes('literacy')
    ) {
      return res.status(400).json({
        error:
          'Mathematics and Languages already have dedicated teaching systems. Please use the Mathematics Tutor or Student AI Tutor for those subjects.',
        retryable: false,
      });
    }

    const uploadedImages = normalizeImages(data.images);
    const hasImages = uploadedImages.length > 0;
    const snippetContext = buildSnippetContext(data.curriculumSnippets);
    const isReviewMode = data.mode === 'IMPROVE MY ANSWER' || data.mode === 'EXAMINER MODE';

    const marksDirective = data.marks
      ? `Marks allocated: ${data.marks}. Do NOT assume 1 point = 1 mark. Match depth, number of developed ideas, evidence, and calculations to the wording and mark allocation. ${data.markingGuide ? 'Use the supplied marking guide strictly.' : 'No official marking guide was supplied: label any mark breakdown explicitly as "Suggested Mark Breakdown".'}`
      : 'No marks specified. Explain expected depth based on the command word and class level. Label any suggested breakdown clearly as "Suggested".';

    const accuracyGuard = `CRITICAL ACCURACY RULES:
- Never claim a recommended answering structure is officially mandated or prescribed by NCDC or UNEB.
- Explicitly distinguish established curriculum requirements from helpful study techniques.
- Never invent biblical quotations, Quran/Hadith references, historical facts, or scientific explanations.
- Do not confuse legacy pre-CBC O-Level examination conventions with revised CBC competence-based assessment.
- Mention when more than one valid answering approach exists.
- Never award marks based solely on answer length.`;

    const educationUpdatesContext = buildEducationUpdatesPromptBlock(
      data.educationUpdates,
      data.lastCurriculumSyncDate || null
    );
    const answeringQueryIntent = data.examItemIntent || detectTopicItemQueryIntent(data.question).intent;
    const answeringTopicItemBlock = buildTopicItemIntelligenceBlock({
      queryText: data.question,
      subjectHint: data.subject,
      classLevel: data.classLevel,
      examItemMappings: data.examItemMappings,
      availablePaperLabels: data.availablePaperLabels,
      intentOverride: answeringQueryIntent,
    });
    const subjectDirective = buildSubjectIntelligenceDirective({
      questionText: data.question,
      selectedSubject: data.subject,
      classLevel: data.classLevel,
      hasImages,
      includeWhyGoodAnswer: !isReviewMode && data.includeWhyGoodAnswer,
      marks: data.marks ?? null,
      verifiedTechniques: data.verifiedTechniques,
    });

    if (isReviewMode) {
      if (!data.studentAnswer?.trim()) {
        return res.status(400).json({
          error: 'Please enter the student answer to review in this mode.',
          retryable: false,
        });
      }

      const contentParts: any[] = uploadedImages.map((img) => ({
        type: 'image',
        mime_type: img.mimeType,
        data: img.base64,
      }));
      contentParts.push({
        type: 'text',
        text: `Review this learner's academic response using the ${data.subject} answering intelligence engine in **${data.mode}** mode.
- Education Level: ${data.educationLevel} | Class: ${data.classLevel}
- Subject: ${data.subject} | Topic: ${data.topic || 'General topic'}
- Command word hint: ${data.commandWordOverride || 'Auto-detect from question'}
- ${marksDirective}

Question:
${data.question}

Supplied Marking Guide (if any):
${data.markingGuide || 'None supplied — provide a clearly labelled Suggested Mark Breakdown.'}

Student's Answer:
${data.studentAnswer}

Saved Technique Notes:
${data.techniqueNotes || 'None'}

Retrieved NCDC Context:
${snippetContext}

${educationUpdatesContext}
${answeringTopicItemBlock}`,
      });

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'answering-review',
        primaryModel: FAST_RELIABLE_MODEL,
        fallbackModels: STANDARD_FALLBACKS,
        timeoutMs: hasImages ? 40_000 : 32_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: contentParts,
          system_instruction: `You are a senior Ugandan CBC academic assessor and subject specialist in ${data.subject}.
${subjectDirective}
${accuracyGuard}
Evaluate rigorously across ALL 8 criteria:
1. Relevance to the question
2. Accuracy of information
3. Correct subject terminology
4. Quality of point development
5. Logical arrangement
6. Appropriate examples and evidence
7. Coverage of the question requirements
8. Grammar and clarity where relevant

Return strictly valid JSON matching the schema.`,
          store: false,
          generation_config: { thinking_level: model === FAST_RELIABLE_MODEL ? 'medium' : 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                detectedCommandWord: { type: 'string' },
                commandWordRequirement: { type: 'string' },
                approachUsed: { type: 'string' },
                alternativeApproachNote: { type: 'string' },
                didCorrectly: { type: 'array', items: { type: 'string' } },
                missingElements: { type: 'array', items: { type: 'string' } },
                incorrectElements: { type: 'array', items: { type: 'string' } },
                howToImprove: { type: 'array', items: { type: 'string' } },
                criteriaBreakdown: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      criterion: { type: 'string' },
                      rating: { type: 'string', enum: ['Strong', 'Developing', 'Needs Work'] },
                      comment: { type: 'string' },
                    },
                    required: ['criterion', 'rating', 'comment'],
                  },
                },
                improvedModelAnswer: { type: 'string' },
                markBreakdownLabel: { type: 'string' },
                markBreakdown: { type: 'string' },
                estimatedMarks: { type: 'string' },
                curriculumNote: { type: 'string' },
              },
              required: [
                'detectedCommandWord',
                'commandWordRequirement',
                'approachUsed',
                'alternativeApproachNote',
                'didCorrectly',
                'missingElements',
                'incorrectElements',
                'howToImprove',
                'criteriaBreakdown',
                'improvedModelAnswer',
                'markBreakdownLabel',
                'markBreakdown',
                'estimatedMarks',
                'curriculumNote',
              ],
            },
          },
        }),
      });

      const jsonText = execResult.interaction.output_text?.trim();
      if (!jsonText) {
        return res.status(502).json({
          error: 'Empty review response from AI. Please try again.',
          retryable: true,
        });
      }
      let parsedReview: unknown;
      try {
        parsedReview = JSON.parse(jsonText);
      } catch {
        return res.status(502).json({
          error: 'Could not read the structured review response. Please retry.',
          retryable: true,
        });
      }
      return res.json({
        kind: 'review',
        review: parsedReview,
        modelUsed: execResult.modelUsed,
      });
    }

    // Instructional Modes
    const modeDirectives: Record<string, string> = {
      'LEARN THE METHOD': `Teach HOW to answer this exact question: (1) Identify & explain the command word (what it requires, level of detail, whether examples/conclusion are needed), (2) Explain the marks-based depth expectation, (3) Present the recommended ${data.subject} structure (clarifying it is a study aid, not a rigid NCDC mandate, and noting any alternative valid approach), (4) Provide helpful subject sentence starters, (5) Warn about common student mistakes.`,
      'GUIDED ANSWERING': `Coach the learner interactively step by step. Do NOT dump the full final answer right away. Identify the command word and structure, break the answer into 3–4 clear steps, give gentle starter prompts, and ask the learner to draft their first developed point.`,
      'MODEL ANSWER': `First briefly state the detected subject, command word, marks expectation, and chosen answering structure. Then provide a crisp, age-appropriate, high-quality model answer calibrated to ${data.classLevel} and the marks allocated. Label any mark breakdown as "Suggested" unless a guide was supplied.`,
      'POINT DEVELOPMENT': `Take the learner's weak/undeveloped point ("${data.weakPoint || data.studentAnswer || data.question}") and show step-by-step how to transform it into a developed academic explanation using ${data.subject} vocabulary, cause-and-effect links, and an accurate example. Show side-by-side: Weak Point → Developed Paragraph → Why It Improved.`,
      'PRACTICE MODE': `Create 2 original, CBC-aligned ${data.classLevel} ${data.subject} practice questions on "${data.topic || data.question}" using authentic Ugandan contexts (at least one scenario-based item). Include the command word highlighted, marks allocation, intended competency/learning outcome note, and subtle hints WITHOUT immediately revealing full answers.`,
    };

    const contentParts: any[] = uploadedImages.map((img) => ({
      type: 'image',
      mime_type: img.mimeType,
      data: img.base64,
    }));
    contentParts.push({
      type: 'text',
      text: `Mode: ${data.mode}
Subject: ${data.subject}
Education Level: ${data.educationLevel} | Class: ${data.classLevel}
Topic: ${data.topic || 'Specified in question'}
Command Word Hint: ${data.commandWordOverride || 'Auto-detect from question'}
${marksDirective}

Question / Prompt:
${data.question}

${data.weakPoint ? `Weak Point to Develop:\n${data.weakPoint}\n` : ''}
${data.markingGuide ? `Supplied Marking Guide:\n${data.markingGuide}\n` : ''}
${data.techniqueNotes ? `Saved Technique Database Notes:\n${data.techniqueNotes}\n` : ''}

Retrieved NCDC Context:
${snippetContext}

${educationUpdatesContext}
${answeringTopicItemBlock}`,
    });

    // Safe public cache only when no images, no personal weakPoint/markingGuide, no web grounding, no dynamic item mappings
    const isCacheableLesson =
      !hasImages &&
      !data.weakPoint?.trim() &&
      !data.markingGuide?.trim() &&
      !data.useWebGrounding &&
      data.examItemMappings.length === 0 &&
      answeringQueryIntent === 'general' &&
      data.mode !== 'PRACTICE MODE';

    const cacheKey = isCacheableLesson
      ? buildPublicCacheKey({
          route: 'answering_v2',
          mode: data.mode,
          subject: data.subject,
          classLevel: data.classLevel,
          topic: data.topic.trim().toLowerCase(),
          marks: data.marks ?? null,
          cmd: data.commandWordOverride || '',
          includeWhyGoodAnswer: data.includeWhyGoodAnswer,
          q: data.question.trim().toLowerCase().replace(/\s+/g, ' '),
        })
      : undefined;

    const execResult = await executeWithResilience(ai, {
      routeLabel: 'answering-lesson',
      primaryModel: FAST_RELIABLE_MODEL,
      fallbackModels: STANDARD_FALLBACKS,
      wantsWebSearch: data.useWebGrounding,
      cacheKey,
      timeoutMs: hasImages ? 40_000 : 30_000,
      abortSignal: ac.signal,
      buildRequest: (model, allowWebSearch) => ({
        model,
        input: contentParts,
        system_instruction: `You are a master Ugandan CBC educator specializing in ${data.subject} academic answering techniques.
${subjectDirective}
${accuracyGuard}

MODE TASK (${data.mode}):
${modeDirectives[data.mode] || modeDirectives['LEARN THE METHOD']}

Format clearly with Markdown headings, bold point titles, structured steps, and LaTeX notation where scientific equations/calculations apply.`,
        ...(allowWebSearch ? { tools: [{ type: 'google_search' }] } : {}),
        generation_config: {
          thinking_level: model === FAST_RELIABLE_MODEL ? (hasImages ? 'medium' : 'low') : 'minimal',
        },
        store: false,
      }),
    });

    const webSources = extractSources(execResult.interaction);
    const kbSources = data.curriculumSnippets.map((s) => ({
      title: s.title,
      url: s.officialUrl || 'https://ncdc.go.ug/',
    }));

    return res.json({
      kind: 'lesson',
      text: execResult.interaction.output_text || 'Unable to generate answering guidance.',
      sources: sanitizeSafeSources([...kbSources, ...webSources]),
      modelUsed: execResult.modelUsed,
      cached: execResult.cached,
      webSearchSkippedDueToQuota: execResult.webSearchSkippedDueToQuota,
    });
  } catch (err) {
    return sendClassifiedError(res, err);
  }
});

registerUnebRoutes(app, {
  ai,
  fastModel: FAST_RELIABLE_MODEL,
  standardFallbacks: STANDARD_FALLBACKS,
  requireSameOrigin: requireSameOriginIfPresent,
  requireAuth: requireFirebaseAuth,
  aiRateLimitMiddleware,
  bindClientAbort,
  sendClassifiedError,
});

registerCurriculumUpdateRoutes(app, {
  ai,
  fastModel: FAST_RELIABLE_MODEL,
  standardFallbacks: STANDARD_FALLBACKS,
  requireSameOrigin: requireSameOriginIfPresent,
  requireAuth: requireFirebaseAuth,
  aiRateLimitMiddleware,
  bindClientAbort,
  sendClassifiedError,
});

registerExamItemRoutes(app, {
  ai,
  fastModel: FAST_RELIABLE_MODEL,
  standardFallbacks: STANDARD_FALLBACKS,
  requireSameOrigin: requireSameOriginIfPresent,
  requireAuth: requireFirebaseAuth,
  aiRateLimitMiddleware,
  bindClientAbort,
  sendClassifiedError,
});

registerResearchRoutes(app, {
  ai,
  fastModel: FAST_RELIABLE_MODEL,
  standardFallbacks: STANDARD_FALLBACKS,
  requireSameOrigin: requireSameOriginIfPresent,
  requireAuth: requireFirebaseAuth,
  aiRateLimitMiddleware,
  bindClientAbort,
  sendClassifiedError,
});

registerVoiceLiveRoutes(app, {
  requireSameOrigin: requireSameOriginIfPresent,
  requireAuth: requireFirebaseAuth,
  aiRateLimitMiddleware,
  isVoiceEnabled: () => isFeatureEnabledServer('voice_ai_tutor'),
  getDailyVoiceLimit: () => getRuntimeAiConfig().dailyVoiceSessionsPerUser || 40,
  getDisabledMessage: () => getRuntimeFeatureFlags().voice_ai_tutor?.disabledMessage || '',
  onActiveSessionsChange: (count) => setActiveVoiceSessionsCount(count),
  onVoiceSessionEvent: (event) =>
    recordAiUsageEvent({
      feature: 'voice_ai_tutor',
      ok: event.ok,
      errorKind: event.errorKind,
      errorMessage: event.errorMessage,
      isVoiceSession: event.isVoiceSession,
    }),
});

registerAdminControlRoutes(app, {
  ai,
  requireSameOrigin: requireSameOriginIfPresent,
  requireAuth: requireFirebaseAuth,
  aiRateLimitMiddleware,
  sendClassifiedError,
});

// Explicit JSON 404 for unknown API routes
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.', retryable: false });
});

// Graceful error handler for malformed JSON or oversized payloads (never leak stack traces)
app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'This request is too large. Please remove older photos or shorten the message and try again.',
      retryable: false,
    });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON request body.', retryable: false });
  }
  return next(err);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  void hydratePlatformConfigFromFirestore().catch(() => {});

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath, { dotfiles: 'ignore' }));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distPath, 'index.html');
      if (indexFile.startsWith(distPath + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  }

  const httpServer = http.createServer(app);
  const shutdownVoiceWs = attachVoiceLiveWebSocket(httpServer);

  const handleShutdown = () => {
    shutdownVoiceWs();
    httpServer.close(() => process.exit(0));
  };
  process.once('SIGTERM', handleShutdown);
  process.once('SIGINT', handleShutdown);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Uganda CBC AI server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
