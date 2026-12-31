import type { Express, Request, Response, NextFunction } from 'express';
import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { buildPublicCacheKey, executeWithResilience } from './aiEngine.ts';
import {
  buildSubjectIntelligenceDirective,
  detectSubjectsFromText,
} from '../src/shared/subjectIntelligence.ts';
import {
  buildTopicItemIntelligenceBlock,
  detectTopicItemQueryIntent,
} from '../src/shared/examItemIndex.ts';

export interface UnebRouteDeps {
  ai: GoogleGenAI;
  fastModel: string;
  standardFallbacks: string[];
  requireSameOrigin: (req: Request, res: Response, next: NextFunction) => void;
  requireAuth: (req: Request, res: Response, next: NextFunction) => void | Promise<unknown>;
  aiRateLimitMiddleware: (req: Request, res: Response, next: NextFunction) => void;
  bindClientAbort: (req: Request, res: Response) => AbortController;
  sendClassifiedError: (res: Response, err: unknown) => Response | undefined;
}

const ImagePayloadSchema = z.object({
  base64: z.string().min(10).max(7_000_000),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
});

const UnebMasterRequestSchema = z.object({
  mode: z.enum(['LEARN MODE', 'EXAMINATION MODE', 'PRACTICE MODE']).default('LEARN MODE'),
  classLevel: z.string().max(20).default('S4'),
  subjectHint: z.string().max(80).default('Auto-detect'),
  topicHint: z.string().max(160).default(''),
  marksHint: z.number().int().min(1).max(100).nullable().optional(),
  questionText: z.string().max(10000).default(''),
  studentAttempt: z.string().max(8000).optional(),
  images: z.array(ImagePayloadSchema).max(4).optional(),
  documentBase64: z.string().max(10_500_000).optional(),
  documentMimeType: z.literal('application/pdf').optional(),
  documentName: z.string().max(160).optional(),
  examItemMappings: z
    .array(
      z.object({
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
      })
    )
    .max(10)
    .default([]),
  availablePaperLabels: z.array(z.string().max(220)).max(20).default([]),
});

const ExamGenerateSchema = z.object({
  classLevel: z.string().max(20).default('S4'),
  educationLevel: z.string().max(40).default('Lower Secondary'),
  subject: z.string().min(2).max(80),
  topic: z.string().max(160).default('Mixed Syllabus'),
  examType: z.enum(['Full Paper', 'Topic Exam']).default('Topic Exam'),
  difficulty: z.enum(['Foundational', 'Standard CBC', 'Challenging']).default('Standard CBC'),
  durationMinutes: z.number().int().min(10).max(180).default(45),
  questionCount: z.number().int().min(3).max(10).default(5),
});

const ExamGradeSchema = z.object({
  title: z.string().max(200),
  classLevel: z.string().max(20),
  subject: z.string().max(80),
  topic: z.string().max(160).default('Mixed'),
  items: z
    .array(
      z.object({
        number: z.number().int().min(1).max(40),
        questionText: z.string().max(3000),
        marks: z.number().int().min(1).max(40),
        expectedGuide: z.string().max(3000).optional(),
        studentAnswer: z.string().max(4000).default(''),
      })
    )
    .min(1)
    .max(20),
});

const FlashcardGenerateSchema = z.object({
  classLevel: z.string().max(20).default('S4'),
  subject: z.string().min(2).max(80),
  topic: z.string().max(160).default('Core Revision'),
  sourceText: z.string().max(6000).default(''),
  count: z.number().int().min(3).max(12).default(6),
});

const StudyPlanGenerateSchema = z.object({
  classLevel: z.string().max(20).default('S4'),
  examDate: z.string().min(4).max(40),
  dailyHours: z.number().min(0.5).max(12).default(2.5),
  subjects: z.array(z.string().max(80)).min(1).max(12),
  weakSubjects: z.array(z.string().max(80)).max(12).default([]),
  recentWeakTopics: z.array(z.string().max(160)).max(15).default([]),
});

const TeachingBoardSchema = z.object({
  classLevel: z.string().max(20).default('S3'),
  subject: z.string().min(2).max(80),
  topic: z.string().min(2).max(160),
  goal: z.string().max(600).default('Explain clearly with visual diagram and worked example'),
});

const ProjectAssistantSchema = z.object({
  classLevel: z.string().max(20).default('S4'),
  subject: z.string().min(2).max(80),
  stage: z.enum([
    'Project Instructions',
    'Problem & Objectives',
    'Action Plan',
    'Data Collection',
    'Analysis & Findings Guide',
    'Report Structure',
    'Rubric Review',
  ]),
  projectTitle: z.string().max(240),
  communityContext: z.string().max(1500).default(''),
  studentDraft: z.string().max(6000).default(''),
});

const AoiCoachSchema = z.object({
  action: z.enum(['generate', 'evaluate']).default('generate'),
  classLevel: z.string().max(20).default('S4'),
  subjects: z.array(z.string().max(80)).min(1).max(4),
  theme: z.string().max(200).default('Community sustainability & livelihoods'),
  scenarioText: z.string().max(4000).optional(),
  studentResponse: z.string().max(6000).optional(),
});

function parseJsonSafe<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export function registerUnebRoutes(app: Express, deps: UnebRouteDeps): void {
  const {
    ai,
    fastModel,
    standardFallbacks,
    requireSameOrigin,
    requireAuth,
    aiRateLimitMiddleware,
    bindClientAbort,
    sendClassifiedError,
  } = deps;

  const guardChain = [requireSameOrigin, requireAuth, aiRateLimitMiddleware];

  function ensureApiKey(res: Response): boolean {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'The AI service is not configured yet. Please check Settings > Secrets.',
        errorKind: 'CONFIG_ERROR',
        retryable: false,
      });
      return false;
    }
    return true;
  }

  // =========================================================================
  // PRIORITY 1: UNEB Examination Master (Type / Photo / PDF + 3 Modes)
  // =========================================================================
  app.post('/api/uneb-master', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = UnebMasterRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid UNEB Master request.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const hasImages = Boolean(data.images && data.images.length > 0);
      const hasPdf = Boolean(data.documentBase64 && data.documentMimeType === 'application/pdf');
      const hasText = data.questionText.trim().length > 0;

      if (!hasText && !hasImages && !hasPdf) {
        return res.status(400).json({
          error: 'Please type a question, upload an exam photo, or upload a PDF document first.',
        });
      }

      const detected = detectSubjectsFromText(
        `${data.topicHint} ${data.questionText}`,
        data.subjectHint === 'Auto-detect' ? '' : data.subjectHint
      );
      const effectiveSubject =
        data.subjectHint !== 'Auto-detect' ? data.subjectHint : detected.detectedSubject || 'General CBC';
      const subjectDirective = buildSubjectIntelligenceDirective({
        questionText: data.questionText || data.topicHint,
        selectedSubject: effectiveSubject,
        classLevel: data.classLevel,
        hasImages: hasImages || hasPdf,
        includeWhyGoodAnswer: data.mode === 'LEARN MODE',
        marks: data.marksHint ?? null,
      });
      const itemQueryIntent = detectTopicItemQueryIntent(data.questionText || data.topicHint).intent;
      const topicItemBlock = buildTopicItemIntelligenceBlock({
        queryText: data.questionText || data.topicHint,
        subjectHint: effectiveSubject,
        classLevel: data.classLevel,
        examItemMappings: data.examItemMappings,
        availablePaperLabels: data.availablePaperLabels,
        intentOverride: itemQueryIntent,
      });

      const contentParts: Array<Record<string, unknown>> = [];
      const modeInstruction =
        data.mode === 'LEARN MODE'
          ? 'LEARN MODE: Teach deeply with conceptual clarity, why each step works, key Ugandan CBC competency link, and a memorable exam tip.'
          : data.mode === 'EXAMINATION MODE'
            ? 'EXAMINATION MODE: Deliver a crisp, marks-calibrated, exam-ready response matching UNEB command-word standards and scoring depth with zero filler.'
            : 'PRACTICE MODE: If studentAttempt is provided, review it critically first without faking official marks. Give a clear guiding hint, improved answer, and a fresh similar Ugandan practice question.';

      contentParts.push({
        type: 'text',
        text: `Student class: ${data.classLevel}
Subject hint: ${data.subjectHint}
Topic hint: ${data.topicHint || 'Auto-detect'}
Marks allocated hint: ${data.marksHint ? `${data.marksHint} marks` : 'Detect from text/file or state not specified'}
Active mode: ${data.mode}
${hasText ? `\nTyped question / prompt:\n${data.questionText.trim()}` : ''}
${data.studentAttempt?.trim() ? `\nStudent attempt to evaluate:\n${data.studentAttempt.trim()}` : ''}
${hasPdf ? `\nAttached PDF document: ${data.documentName || 'exam_paper.pdf'}. Extract readable questions accurately without inventing unreadable text.` : ''}
${hasImages ? `\nAttached ${data.images!.length} exam page image(s). Transcribe accurately without guessing blurry or unreadable words.` : ''}`,
      });

      if (hasImages) {
        for (const img of data.images!) {
          contentParts.push({
            type: 'image',
            mime_type: img.mimeType,
            data: img.base64,
          });
        }
      }

      if (hasPdf) {
        contentParts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: data.documentBase64!,
        });
      }

      const isCacheable =
        !hasImages &&
        !hasPdf &&
        !data.studentAttempt?.trim() &&
        data.examItemMappings.length === 0 &&
        itemQueryIntent === 'general' &&
        data.mode !== 'PRACTICE MODE';

      const cacheKey = isCacheable
        ? buildPublicCacheKey({
            route: 'uneb_master_v1',
            mode: data.mode,
            cls: data.classLevel,
            subj: data.subjectHint,
            topic: data.topicHint.trim().toLowerCase(),
            marks: data.marksHint ?? null,
            q: data.questionText.trim().toLowerCase().replace(/\s+/g, ' '),
          })
        : undefined;

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'uneb-master',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        cacheKey,
        timeoutMs: hasPdf || hasImages ? 48_000 : 32_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: contentParts,
          system_instruction: `You are UNEB Examination Master, an expert Ugandan Competency-Based Curriculum (CBC / NLSC) educator covering P1–P7, S1–S4, and S5–S6.
${subjectDirective}
${topicItemBlock}

${modeInstruction}

CRITICAL ACCURACY & HONESTY RULES:
1. If an image or PDF contains blurry, cropped, or unreadable text, NEVER invent or guess missing words/numbers—explicitly record them in "unreadableWarnings".
2. Detect the exact command word (State, Identify, Name, List, Define, Outline, Describe, Explain, Discuss, Compare, Contrast, Distinguish, Analyse, Examine, Evaluate, Justify, Illustrate, Suggest, Account for, Give reasons, Assess, To what extent, Calculate).
3. Calibrate depth strictly to marks allocated (e.g. a 2-mark State differs sharply from a 10-mark Discuss).
4. Never fabricate biblical verses, Quranic citations, historical dates, or official UNEB past-paper claims. Clearly state in "sourceBasis" whether this analysis is based on user input, uploaded file, or NCDC-aligned guidance.
5. For Mathematics/Physics/Chemistry calculations, show formula, substitution, intermediate steps, and SI units clearly in Markdown/LaTeX.
6. Return valid JSON matching the schema.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
                type: 'object',
                properties: {
                  extractedQuestion: { type: 'string' },
                  unreadableWarnings: { type: 'array', items: { type: 'string' } },
                  subject: { type: 'string' },
                  topic: { type: 'string' },
                  subtopic: { type: 'string' },
                  commandWord: { type: 'string' },
                  marksAllocated: { type: 'string' },
                  requiredApproach: { type: 'string' },
                  stepByStepExplanation: { type: 'string' },
                  finalExamAnswer: { type: 'string' },
                  additionalExplanation: { type: 'string' },
                  commonMistakes: { type: 'array', items: { type: 'string' } },
                  similarPracticeQuestion: { type: 'string' },
                  attemptFeedback: { type: 'string' },
                  sourceBasis: { type: 'string' },
                },
                required: [
                  'extractedQuestion',
                  'unreadableWarnings',
                  'subject',
                  'topic',
                  'subtopic',
                  'commandWord',
                  'marksAllocated',
                  'requiredApproach',
                  'stepByStepExplanation',
                  'finalExamAnswer',
                  'additionalExplanation',
                  'commonMistakes',
                  'similarPracticeQuestion',
                  'attemptFeedback',
                  'sourceBasis',
                ],
              },
            },
          generation_config: {
            thinking_level: model === fastModel ? (hasPdf || hasImages ? 'medium' : 'low') : 'minimal',
          },
          store: false,
        }),
      });

      const fallback = {
        extractedQuestion: data.questionText || 'Unable to parse structured output.',
        unreadableWarnings: [] as string[],
        subject: effectiveSubject,
        topic: data.topicHint || 'General',
        subtopic: 'General',
        commandWord: 'EXPLAIN',
        marksAllocated: data.marksHint ? `${data.marksHint} marks` : 'Not specified',
        requiredApproach: 'Follow the subject answering structure.',
        stepByStepExplanation: execResult.interaction.output_text || 'Please retry.',
        finalExamAnswer: '',
        additionalExplanation: '',
        commonMistakes: [] as string[],
        similarPracticeQuestion: '',
        attemptFeedback: '',
        sourceBasis: 'AI-generated NCDC-aligned guidance (not an official UNEB marking scheme).',
      };

      const analysis = parseJsonSafe(execResult.interaction.output_text, fallback);
      return res.json({
        analysis,
        modelUsed: execResult.modelUsed,
        cached: execResult.cached,
      });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 2: UNEB Examination Simulator — Generate Paper
  // =========================================================================
  app.post('/api/exam-sim/generate', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = ExamGenerateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid exam simulator settings.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const subjectDirective = buildSubjectIntelligenceDirective({
        questionText: `${data.subject} ${data.topic} ${data.examType}`,
        selectedSubject: data.subject,
        classLevel: data.classLevel,
        hasImages: false,
        includeWhyGoodAnswer: false,
      });

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'exam-sim-generate',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 38_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Generate a realistic Ugandan CBC practice examination paper:
- Class: ${data.classLevel} (${data.educationLevel})
- Subject: ${data.subject}
- Scope: ${data.examType} (${data.topic})
- Difficulty: ${data.difficulty}
- Duration: ${data.durationMinutes} minutes
- Number of questions: ${data.questionCount}`,
          system_instruction: `You are a Ugandan examination paper setter creating an ORIGINAL AI-generated practice paper aligned with NCDC CBC / NLSC format.
${subjectDirective}

RULES:
- NEVER label the paper as an official UNEB past paper; set disclaimer clearly as "AI-generated practice examination — not an official UNEB paper."
- Group items into realistic sections (e.g. Section A: Short / Structured / MCQ; Section B: Scenario-Based / Extended).
- Include realistic Ugandan contexts (Kampala, Gulu, Mbarara, Mbale, Jinja, Soroti, Kabale, farming, markets, schools).
- For MCQ items, include 4 clear options (A–D). For non-MCQ items, leave options as [].
- Return strictly valid JSON matching the schema.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  disclaimer: { type: 'string' },
                  instructions: { type: 'array', items: { type: 'string' } },
                  totalMarks: { type: 'integer' },
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        number: { type: 'integer' },
                        section: { type: 'string' },
                        questionType: { type: 'string' },
                        commandWord: { type: 'string' },
                        marks: { type: 'integer' },
                        questionText: { type: 'string' },
                        options: { type: 'array', items: { type: 'string' } },
                        expectedGuide: { type: 'string' },
                      },
                      required: [
                        'number',
                        'section',
                        'questionType',
                        'commandWord',
                        'marks',
                        'questionText',
                        'options',
                        'expectedGuide',
                      ],
                    },
                  },
                },
                required: ['title', 'disclaimer', 'instructions', 'totalMarks', 'items'],
              },
            },
          generation_config: { thinking_level: model === fastModel ? 'low' : 'minimal' },
          store: false,
        }),
      });

      const paper = parseJsonSafe(execResult.interaction.output_text, null);
      if (!paper) {
        return res.status(502).json({ error: 'Could not generate a structured exam paper. Please retry.' });
      }
      return res.json({ paper, modelUsed: execResult.modelUsed });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 2: AI Examiner — Grade Exam Attempt
  // =========================================================================
  app.post('/api/exam-sim/grade', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = ExamGradeSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid exam submission.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const totalMarks = data.items.reduce((sum, i) => sum + i.marks, 0);

      const formatted = data.items
        .map(
          (i) =>
            `Q${i.number} (${i.marks} marks): ${i.questionText}\nExpected Guide: ${i.expectedGuide || 'Use standard CBC rubric'}\nStudent Answer: ${i.studentAnswer.trim() || '[NO ANSWER PROVIDED]'}`
        )
        .join('\n\n---\n\n');

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'exam-sim-grade',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 42_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Evaluate this ${data.classLevel} ${data.subject} practice exam (${data.title}, total ${totalMarks} marks):\n\n${formatted}`,
          system_instruction: `You are an honest, constructive AI Examiner trained on Uganda's Competence-Based Curriculum.
IMPORTANT: Clearly label marks as ESTIMATED AI-GENERATED marks (NOT official UNEB marks).
Score blank answers strictly as 0. Reward accurate reasoning, subject terminology, command-word alignment, and units.
For every question, explicitly identify correct points, missing points, irrelevant/repeated points, an improved exam-style answer, and concise revision advice.
Return valid JSON matching the schema.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
                type: 'object',
                properties: {
                  disclaimer: { type: 'string' },
                  estimatedScore: { type: 'number' },
                  totalMarks: { type: 'integer' },
                  percentage: { type: 'number' },
                  reviewSummary: { type: 'string' },
                  weakAreas: { type: 'array', items: { type: 'string' } },
                  revisionAdvice: { type: 'string' },
                  itemResults: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        number: { type: 'integer' },
                        marks: { type: 'integer' },
                        estimatedScore: { type: 'number' },
                        correctPoints: { type: 'array', items: { type: 'string' } },
                        missingPoints: { type: 'array', items: { type: 'string' } },
                        irrelevantOrRepeated: { type: 'array', items: { type: 'string' } },
                        improvedAnswer: { type: 'string' },
                        feedback: { type: 'string' },
                      },
                      required: [
                        'number',
                        'marks',
                        'estimatedScore',
                        'correctPoints',
                        'missingPoints',
                        'irrelevantOrRepeated',
                        'improvedAnswer',
                        'feedback',
                      ],
                    },
                  },
                },
                required: [
                  'disclaimer',
                  'estimatedScore',
                  'totalMarks',
                  'percentage',
                  'reviewSummary',
                  'weakAreas',
                  'revisionAdvice',
                  'itemResults',
                ],
              },
            },
          generation_config: { thinking_level: model === fastModel ? 'low' : 'minimal' },
          store: false,
        }),
      });

      const result = parseJsonSafe<Record<string, unknown>>(execResult.interaction.output_text, {});
      if (!result || !Array.isArray(result.itemResults)) {
        return res.status(502).json({ error: 'Could not evaluate exam submission. Please retry.' });
      }
      return res.json({ result, modelUsed: execResult.modelUsed });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 3: Smart Revision Flashcards Generator
  // =========================================================================
  app.post('/api/flashcards/generate', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = FlashcardGenerateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid flashcard request.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const execResult = await executeWithResilience(ai, {
        routeLabel: 'flashcards-generate',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 28_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Create ${data.count} crisp active-recall flashcards for ${data.classLevel} ${data.subject} — Topic: ${data.topic}.
${data.sourceText.trim() ? `\nSource notes / mistakes to base cards on:\n${data.sourceText.trim()}` : ''}`,
          system_instruction:
            'You create concise Ugandan CBC revision flashcards optimized for spaced repetition. Front = focused question/prompt (one concept). Back = accurate, memorable answer with units/example where useful. Hint = short memory cue. Return valid JSON.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
                type: 'object',
                properties: {
                  cards: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        front: { type: 'string' },
                        back: { type: 'string' },
                        hint: { type: 'string' },
                      },
                      required: ['front', 'back', 'hint'],
                    },
                  },
                },
                required: ['cards'],
              },
            },
          generation_config: { thinking_level: 'minimal' },
          store: false,
        }),
      });
      const out = parseJsonSafe<{ cards: Array<{ front: string; back: string; hint: string }> }>(
        execResult.interaction.output_text,
        { cards: [] }
      );
      return res.json({ cards: out.cards || [], modelUsed: execResult.modelUsed });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 3: Personal Examination Coach — Study Plan Generator
  // =========================================================================
  app.post('/api/study-plan/generate', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = StudyPlanGenerateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid study plan request.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const execResult = await executeWithResilience(ai, {
        routeLabel: 'study-plan-generate',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 30_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Build a realistic 7-day Ugandan student revision timetable:
- Class: ${data.classLevel}
- Target Exam Date: ${data.examDate}
- Available Study Hours / Day: ${data.dailyHours}
- Subjects: ${data.subjects.join(', ')}
- Priority Weak Subjects: ${data.weakSubjects.length ? data.weakSubjects.join(', ') : 'Balanced across all'}
- Specific Weak Topics from history: ${data.recentWeakTopics.length ? data.recentWeakTopics.join(', ') : 'None logged yet'}`,
          system_instruction:
            'You are a practical Ugandan Personal Examination Coach. Create 10 to 16 balanced, realistic revision sessions across Monday–Sunday prioritizing weak subjects/topics while respecting daily study hours and rest. Keep each activity concrete (e.g. "Solve 3 scenario questions on osmosis"). Return valid JSON.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  strategyNote: { type: 'string' },
                  sessions: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        day: { type: 'string' },
                        subject: { type: 'string' },
                        topic: { type: 'string' },
                        durationMinutes: { type: 'integer' },
                        activity: { type: 'string' },
                        priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                      },
                      required: ['day', 'subject', 'topic', 'durationMinutes', 'activity', 'priority'],
                    },
                  },
                },
                required: ['title', 'strategyNote', 'sessions'],
              },
            },
          generation_config: { thinking_level: 'minimal' },
          store: false,
        }),
      });
      const plan = parseJsonSafe(execResult.interaction.output_text, null);
      if (!plan) return res.status(502).json({ error: 'Could not build study plan. Please retry.' });
      return res.json({ plan, modelUsed: execResult.modelUsed });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 4: Interactive AI Teaching Board (structured safe SVG diagram spec)
  // =========================================================================
  app.post('/api/teaching-board', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = TeachingBoardSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid teaching board request.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const cacheKey = buildPublicCacheKey({
        route: 'teaching_board_v1',
        cls: data.classLevel,
        subj: data.subject,
        topic: data.topic.trim().toLowerCase(),
        goal: data.goal.trim().toLowerCase(),
      });

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'teaching-board',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        cacheKey,
        timeoutMs: 32_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Create an interactive chalkboard lesson for ${data.classLevel} ${data.subject} on "${data.topic}".
Goal: ${data.goal}`,
          system_instruction: `You are an Interactive AI Teaching Board teacher for Ugandan CBC students.
Return structured JSON containing:
- title, learningOutcome, steps (4–6 clear sequential teaching cards with boardText, formulaOrKeyRule, teacherExplanation)
- diagram: a clean structured educational flow/process diagram with title, layout ("horizontal" | "cycle" | "comparison"), and 3–6 labeled nodes (label, detail, role) plus optional connector labels — rendered safely with React SVG shapes (NO raw SVG/HTML code!).
- workedExample (problem, workingSteps, finalAnswer)
- quickCheck (question, answerHint)
Return valid JSON matching the schema.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  learningOutcome: { type: 'string' },
                  steps: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        stepNumber: { type: 'integer' },
                        heading: { type: 'string' },
                        boardText: { type: 'string' },
                        formulaOrKeyRule: { type: 'string' },
                        teacherExplanation: { type: 'string' },
                      },
                      required: ['stepNumber', 'heading', 'boardText', 'formulaOrKeyRule', 'teacherExplanation'],
                    },
                  },
                  diagram: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      layout: { type: 'string', enum: ['horizontal', 'cycle', 'comparison'] },
                      nodes: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            label: { type: 'string' },
                            detail: { type: 'string' },
                            connectorLabel: { type: 'string' },
                          },
                          required: ['label', 'detail', 'connectorLabel'],
                        },
                      },
                    },
                    required: ['title', 'layout', 'nodes'],
                  },
                  workedExample: {
                    type: 'object',
                    properties: {
                      problem: { type: 'string' },
                      workingSteps: { type: 'array', items: { type: 'string' } },
                      finalAnswer: { type: 'string' },
                    },
                    required: ['problem', 'workingSteps', 'finalAnswer'],
                  },
                  quickCheck: {
                    type: 'object',
                    properties: {
                      question: { type: 'string' },
                      answerHint: { type: 'string' },
                    },
                    required: ['question', 'answerHint'],
                  },
                },
                required: ['title', 'learningOutcome', 'steps', 'diagram', 'workedExample', 'quickCheck'],
              },
            },
          generation_config: { thinking_level: model === fastModel ? 'low' : 'minimal' },
          store: false,
        }),
      });

      const lesson = parseJsonSafe(execResult.interaction.output_text, null);
      if (!lesson) return res.status(502).json({ error: 'Could not generate interactive lesson. Please retry.' });
      return res.json({ lesson, modelUsed: execResult.modelUsed, cached: execResult.cached });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 4: S3–S4 CBC Project Assistant (never fabricates field findings)
  // =========================================================================
  app.post('/api/project-assistant', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = ProjectAssistantSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid project assistant request.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const execResult = await executeWithResilience(ai, {
        routeLabel: 'project-assistant',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 32_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Class: ${data.classLevel} | Subject: ${data.subject}
Stage: ${data.stage}
Project Title: ${data.projectTitle}
Community / School Context: ${data.communityContext || 'General Ugandan school setting'}
${data.studentDraft.trim() ? `\nStudent Draft / Data:\n${data.studentDraft.trim()}` : ''}`,
          system_instruction: `You are an expert Ugandan Lower Secondary (S3–S4) CBC Project Work Assistant aligned with NCDC project guidelines.
STRICT INTEGRITY RULE: NEVER fabricate field survey data, interview quotes, lab measurements, or fake research results. Guide the learner on HOW to collect real evidence, structure objectives, manage timelines, analyse their OWN collected data, and write an authentic report.
If the stage is "Rubric Review", evaluate the student's actual draft constructively across: Problem Statement, Objectives, Planning/Methodology, Community Relevance, Evidence/Data Integrity, and Presentation/Communication.
Format clearly in Markdown.`,
          generation_config: { thinking_level: model === fastModel ? 'low' : 'minimal' },
          store: false,
        }),
      });
      return res.json({
        text: execResult.interaction.output_text || 'Unable to generate project guidance.',
        modelUsed: execResult.modelUsed,
      });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 4: Activity of Integration (AoI) Coach
  // =========================================================================
  app.post('/api/aoi-coach', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = AoiCoachSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid AoI Coach request.', retryable: false });
      }
      if (!ensureApiKey(res)) return;
      const data = parsed.data;
      const prompt =
        data.action === 'generate'
          ? `Create an authentic Ugandan ${data.classLevel} Activity of Integration (AoI) scenario integrating: ${data.subjects.join(', ')}.
Theme: ${data.theme}.
Include: Realistic Ugandan scenario, Clear Learner Role & Support Material, Integrated Task(s), Target Generic Skills & Values, and a 4-part CBC Assessment Focus (Understanding, Creativity, Problem-Solving, Real-Life Application).`
          : `Evaluate this ${data.classLevel} student's Activity of Integration (AoI) response integrating ${data.subjects.join(', ')}.
Scenario:\n${data.scenarioText || ''}\n\nStudent Response:\n${data.studentResponse || ''}

Provide honest, constructive CBC feedback across: (1) Understanding & Subject Accuracy, (2) Creativity & Reasoning, (3) Problem-Solving & Practical Feasibility, (4) Real-Life Application & Values. Clearly label any suggested rubric rating as an AI estimate, NOT an official school/UNEB score. Give concrete steps to improve.`;

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'aoi-coach',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 32_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: prompt,
          system_instruction:
            'You are a specialist Ugandan CBC Activity of Integration (AoI) coach. Keep scenarios authentic to Uganda (markets, schools, health centres, agriculture, local government, technology). Format clearly in Markdown.',
          generation_config: { thinking_level: model === fastModel ? 'low' : 'minimal' },
          store: false,
        }),
      });
      return res.json({
        text: execResult.interaction.output_text || 'Unable to generate AoI guidance.',
        modelUsed: execResult.modelUsed,
      });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });
}
