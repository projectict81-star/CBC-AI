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
import { getSubjectItemBlueprint } from '../src/shared/examSimulatorTypes.ts';
import { buildResearchedResourcesPromptBlock } from '../src/shared/educationalResources.ts';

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
  durationMinutes: z.number().int().min(15).max(180).default(45),
  itemCount: z.number().int().min(1).max(6).optional(),
  questionCount: z.number().int().min(1).max(10).optional(),
  weakTopics: z.array(z.string().max(140)).max(8).default([]),
  previousScenarios: z.array(z.string().max(200)).max(12).default([]),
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
    .max(3)
    .default([]),
});

const ExamGradeSchema = z.object({
  title: z.string().max(220),
  classLevel: z.string().max(20),
  subject: z.string().max(80),
  topic: z.string().max(160).default('Mixed'),
  items: z
    .array(
      z.object({
        itemNumber: z.string().max(40),
        section: z.string().max(80).default('Section A'),
        scenarioTitle: z.string().max(220).default(''),
        scenarioText: z.string().max(4500),
        supportMaterial: z.string().max(3000).optional(),
        topic: z.string().max(160).default('General'),
        totalMarks: z.number().int().min(1).max(100),
        subquestions: z
          .array(
            z.object({
              label: z.string().max(20),
              prompt: z.string().max(2000),
              commandWord: z.string().max(40).default('EXPLAIN'),
              marks: z.number().int().min(1).max(40),
              expectedGuide: z.string().max(3000).default(''),
              studentAnswer: z.string().max(4500).default(''),
            })
          )
          .min(1)
          .max(8),
      })
    )
    .min(1)
    .max(8),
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
  goal: z.string().max(600).default('Explain clearly with the best visual structure and worked example'),
  lessonStyle: z.string().max(80).default('Auto (Best for Topic)'),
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
  // PRIORITY 2: UNEB Examination Simulator — Generate Complete Scenario Items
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
      const numItems = Math.max(1, Math.min(5, data.itemCount || data.questionCount || 2));
      const blueprint = getSubjectItemBlueprint(data.subject);
      const subjectDirective = buildSubjectIntelligenceDirective({
        questionText: `${data.subject} ${data.topic} ${data.examType}`,
        selectedSubject: data.subject,
        classLevel: data.classLevel,
        hasImages: false,
        includeWhyGoodAnswer: false,
      });
      const resourceContext = buildResearchedResourcesPromptBlock(data.researchedResources);
      const weakBlock =
        data.weakTopics.length > 0
          ? `PRIORITY WEAK TOPICS FROM STUDENT'S LEARNING PROFILE (incorporate naturally where relevant): ${data.weakTopics.join(', ')}`
          : '';
      const avoidBlock =
        data.previousScenarios.length > 0
          ? `AVOID REPEATING THESE PREVIOUS SCENARIO THEMES/TITLES: ${data.previousScenarios.join(' | ')}`
          : '';
      const uniqueSeed = `SessionSeed-${Date.now()}-${Math.floor(Math.random() * 9999)}`;

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'exam-sim-generate',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 48_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Generate an authentic, COMPLETE-ITEM Ugandan CBC practice examination paper (${uniqueSeed}):
- Class: ${data.classLevel} (${data.educationLevel})
- Subject: ${data.subject} (${blueprint.paperStyle})
- Paper Scope: ${data.examType} — Focus Topic(s): ${data.topic}
- Difficulty: ${data.difficulty}
- Duration: ${data.durationMinutes} minutes
- Number of COMPLETE Examination Items: ${numItems} (each item MUST contain 3 to 4 logically connected subquestions labeled "a", "b", "c", "d" — NOT disconnected one-liners!)
- Target marks per item: approximately ${blueprint.defaultMarksPerItem} marks (each subquestion marks must sum cleanly to item.totalMarks, and item totals must sum cleanly to paper.totalMarks).

${weakBlock}
${avoidBlock}
${resourceContext}`,
          system_instruction: `You are a veteran Ugandan UNEB/CBC examination paper setter crafting an ORIGINAL AI-generated complete-item practice paper for ${data.classLevel} ${data.subject}.
${subjectDirective}

SUBJECT-SPECIFIC COMPLETE-ITEM BLUEPRINT:
- Scenario Style: ${blueprint.scenarioGuidance}
- Subquestion Progression (connect ALL subquestions directly back to the item's scenario & data):
${blueprint.subquestionPattern.map((p) => `  * ${p}`).join('\n')}

CRITICAL QUALITY & HONESTY RULES:
1. NEVER label the paper as an official UNEB past paper. Set disclaimer strictly to: "AI-generated practice examination — NOT an official UNEB paper."
2. Every item MUST have:
   - itemNumber ("Item 1", "Item 2", ...)
   - section ("Section A" or "Section B")
   - scenarioTitle (distinctive, realistic Ugandan title)
   - scenarioText (rich 100–220 word real-life problem, experiment, source extract, reading passage, or moral dilemma with concrete Ugandan names/locations/numbers/evidence)
   - supportMaterial (optional compact Markdown table, data observations, formula values, or source quote when appropriate; "" if not needed)
   - competencyFocus (concise CBC competency being assessed)
   - topic (specific curriculum topic tested)
   - subquestions[] with 3–4 connected parts (label: "a", "b", "c", "d") where EVERY subquestion uses the scenario data and builds logically on the situation!
3. Double-check ALL numerical values, units, chemical equations, biological mechanisms, historical dates, geographical figures, and mathematical solutions inside expectedGuide so calculations are 100% consistent and accurate.
4. Keep instructions authentic to a Ugandan examination cover sheet (candidate instructions, show working clearly, answer all items, time discipline, units).
5. Return strictly valid JSON matching the schema.`,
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
                      itemNumber: { type: 'string' },
                      section: { type: 'string' },
                      scenarioTitle: { type: 'string' },
                      scenarioText: { type: 'string' },
                      supportMaterial: { type: 'string' },
                      competencyFocus: { type: 'string' },
                      topic: { type: 'string' },
                      totalMarks: { type: 'integer' },
                      subquestions: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            label: { type: 'string' },
                            prompt: { type: 'string' },
                            commandWord: { type: 'string' },
                            marks: { type: 'integer' },
                            expectedGuide: { type: 'string' },
                            answerHint: { type: 'string' },
                          },
                          required: ['label', 'prompt', 'commandWord', 'marks', 'expectedGuide'],
                        },
                      },
                    },
                    required: [
                      'itemNumber',
                      'section',
                      'scenarioTitle',
                      'scenarioText',
                      'competencyFocus',
                      'topic',
                      'totalMarks',
                      'subquestions',
                    ],
                  },
                },
              },
              required: ['title', 'disclaimer', 'instructions', 'totalMarks', 'items'],
            },
          },
          generation_config: { thinking_level: model === fastModel ? 'medium' : 'minimal' },
          store: false,
        }),
      });

      const rawPaper = parseJsonSafe<Record<string, any> | null>(execResult.interaction.output_text, null);
      if (!rawPaper || !Array.isArray(rawPaper.items) || rawPaper.items.length === 0) {
        return res.status(502).json({ error: 'Could not generate a complete-item exam paper. Please retry.' });
      }

      // Normalize marks arithmetically so item & paper totals are always 100% consistent
      const normalizedItems = rawPaper.items.map((it: any, idx: number) => {
        const subqs = Array.isArray(it.subquestions)
          ? it.subquestions.slice(0, 6).map((sq: any, sIdx: number) => ({
              label: String(sq.label || String.fromCharCode(97 + sIdx)).replace(/[()]/g, '').trim() || String.fromCharCode(97 + sIdx),
              prompt: String(sq.prompt || '').trim(),
              commandWord: String(sq.commandWord || 'EXPLAIN').toUpperCase().trim().slice(0, 30),
              marks: Math.max(1, Math.min(25, Math.round(Number(sq.marks) || 4))),
              expectedGuide: String(sq.expectedGuide || '').trim(),
              answerHint: sq.answerHint ? String(sq.answerHint).trim() : '',
            }))
          : [];
        const itemTotal = subqs.reduce((s: number, sq: any) => s + sq.marks, 0) || 10;
        return {
          itemNumber: String(it.itemNumber || `Item ${idx + 1}`).trim(),
          section: String(it.section || (idx === 0 ? 'Section A' : 'Section B')).trim(),
          scenarioTitle: String(it.scenarioTitle || `Scenario ${idx + 1}`).trim(),
          scenarioText: String(it.scenarioText || '').trim(),
          supportMaterial: it.supportMaterial ? String(it.supportMaterial).trim() : '',
          competencyFocus: String(it.competencyFocus || 'Application of curriculum concepts').trim(),
          topic: String(it.topic || data.topic || data.subject).trim(),
          totalMarks: itemTotal,
          subquestions: subqs,
        };
      });
      const grandTotal = normalizedItems.reduce((s: number, it: any) => s + it.totalMarks, 0);

      const paper = {
        paperId: `paper_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        title: String(rawPaper.title || `${data.classLevel} ${data.subject} Practice Examination`).trim(),
        subject: data.subject,
        educationLevel: data.educationLevel,
        classLevel: data.classLevel,
        durationMinutes: data.durationMinutes,
        totalMarks: grandTotal,
        instructions:
          Array.isArray(rawPaper.instructions) && rawPaper.instructions.length > 0
            ? rawPaper.instructions.map(String)
            : [
                'Attempt all items in the spaces provided.',
                'Read each scenario and supporting data carefully before answering its subquestions.',
                'For calculations, show every clear step and state correct SI units.',
                'This is an AI-generated practice paper designed to mirror Ugandan CBC/UNEB item structure.',
              ],
        disclaimer: 'AI-generated practice examination — NOT an official UNEB paper.',
        items: normalizedItems,
      };

      return res.json({ paper, modelUsed: execResult.modelUsed });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });

  // =========================================================================
  // PRIORITY 2: AI Examiner — Per-Subquestion Marking & Feedback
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
      const grandTotal = data.items.reduce(
        (sum, item) => sum + item.subquestions.reduce((s, sq) => s + sq.marks, 0),
        0
      );

      const formatted = data.items
        .map((item) => {
          const subs = item.subquestions
            .map(
              (sq) =>
                `  (${sq.label}) [${sq.commandWord} | ${sq.marks} marks]: ${sq.prompt}
      Expected Guide: ${sq.expectedGuide || 'Use sound Ugandan CBC rubric'}
      Student Answer: ${sq.studentAnswer.trim() || '[BLANK — NO ANSWER PROVIDED]'}`
            )
            .join('\n\n');
          return `=== ${item.itemNumber}: ${item.scenarioTitle} (Topic: ${item.topic}) ===
Scenario: ${item.scenarioText}
${item.supportMaterial ? `Support Data:\n${item.supportMaterial}\n` : ''}
Subquestions & Responses:
${subs}`;
        })
        .join('\n\n====================================\n\n');

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'exam-sim-grade',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 52_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Mark this COMPLETE-ITEM ${data.classLevel} ${data.subject} practice examination (${data.title}, total ${grandTotal} marks). Score EVERY subquestion individually.\n\n${formatted}`,
          system_instruction: `You are an honest, encouraging AI Examiner marking a Ugandan CBC practice examination.

CRITICAL MARKING RULES:
1. Clearly state that ALL scores are ESTIMATED AI-GENERATED marks — NOT official UNEB marks.
2. Score blank answers strictly as 0.
3. Award partial credit fairly for correct method, reasoning, intermediate calculation, accurate terminology, and correct units even when a final step has an error.
4. For EVERY subquestion of EVERY item, return:
   - itemNumber (exact match, e.g., "Item 1")
   - label (exact match, e.g., "a")
   - marks (exact integer)
   - estimatedScore (0 to marks, half-marks allowed if helpful)
   - correctPoints[] (what the learner got right)
   - missingPoints[] (key points, units, or reasoning missing)
   - mistakeExplanation (clear explanation of the exact error/misconception, or "" if fully correct)
   - workedModelAnswer (clear, step-by-step model response/working in Markdown/LaTeX)
   - feedback (warm, actionable teacher note)
   - topic (exact topic label)
5. Identify weakTopics (topics scoring below 65%), strongTopics (70%+), and concise revisionRecommendations.
6. Return strictly valid JSON matching the schema.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                disclaimer: { type: 'string' },
                overallSummary: { type: 'string' },
                weakTopics: { type: 'array', items: { type: 'string' } },
                strongTopics: { type: 'array', items: { type: 'string' } },
                revisionRecommendations: { type: 'array', items: { type: 'string' } },
                itemResults: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      itemNumber: { type: 'string' },
                      topic: { type: 'string' },
                      scenarioTitle: { type: 'string' },
                      itemFeedback: { type: 'string' },
                      subquestionResults: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            label: { type: 'string' },
                            marks: { type: 'integer' },
                            estimatedScore: { type: 'number' },
                            correctPoints: { type: 'array', items: { type: 'string' } },
                            missingPoints: { type: 'array', items: { type: 'string' } },
                            mistakeExplanation: { type: 'string' },
                            workedModelAnswer: { type: 'string' },
                            feedback: { type: 'string' },
                          },
                          required: [
                            'label',
                            'marks',
                            'estimatedScore',
                            'correctPoints',
                            'missingPoints',
                            'mistakeExplanation',
                            'workedModelAnswer',
                            'feedback',
                          ],
                        },
                      },
                    },
                    required: ['itemNumber', 'topic', 'scenarioTitle', 'itemFeedback', 'subquestionResults'],
                  },
                },
              },
              required: [
                'disclaimer',
                'overallSummary',
                'weakTopics',
                'strongTopics',
                'revisionRecommendations',
                'itemResults',
              ],
            },
          },
          generation_config: { thinking_level: model === fastModel ? 'medium' : 'minimal' },
          store: false,
        }),
      });

      const raw = parseJsonSafe<Record<string, any>>(execResult.interaction.output_text, {});
      if (!raw || !Array.isArray(raw.itemResults)) {
        return res.status(502).json({ error: 'Could not evaluate exam submission. Please retry.' });
      }

      // Compute exact server-verified rolled-up scores from submitted marks
      let totalEstimated = 0;
      const itemResults = data.items.map((submittedItem) => {
        const matchedItem =
          raw.itemResults.find((r: any) => String(r.itemNumber).trim().toLowerCase() === submittedItem.itemNumber.trim().toLowerCase()) ||
          raw.itemResults[data.items.indexOf(submittedItem)] ||
          {};
        const aiSubs = Array.isArray(matchedItem.subquestionResults) ? matchedItem.subquestionResults : [];
        let itemScore = 0;
        let itemMarks = 0;

        const subquestionResults = submittedItem.subquestions.map((sub) => {
          const matchedSub =
            aiSubs.find((s: any) => String(s.label).replace(/[()]/g, '').trim().toLowerCase() === sub.label.trim().toLowerCase()) ||
            {};
          const blank = !sub.studentAnswer.trim();
          const boundedScore = blank
            ? 0
            : Math.max(0, Math.min(sub.marks, Number(matchedSub.estimatedScore) || 0));
          const roundedScore = Math.round(boundedScore * 2) / 2;
          itemScore += roundedScore;
          itemMarks += sub.marks;
          return {
            itemNumber: submittedItem.itemNumber,
            label: sub.label,
            marks: sub.marks,
            estimatedScore: roundedScore,
            correctPoints: Array.isArray(matchedSub.correctPoints) ? matchedSub.correctPoints.map(String) : [],
            missingPoints: Array.isArray(matchedSub.missingPoints)
              ? matchedSub.missingPoints.map(String)
              : blank
                ? ['No answer submitted for this subquestion.']
                : [],
            mistakeExplanation: blank
              ? 'This subquestion was left blank.'
              : String(matchedSub.mistakeExplanation || '').trim(),
            workedModelAnswer: String(matchedSub.workedModelAnswer || sub.expectedGuide || '').trim(),
            feedback: blank
              ? 'Attempt every subquestion in future papers to earn partial credit.'
              : String(matchedSub.feedback || '').trim(),
            topic: submittedItem.topic,
          };
        });

        totalEstimated += itemScore;
        return {
          itemNumber: submittedItem.itemNumber,
          topic: submittedItem.topic,
          scenarioTitle: submittedItem.scenarioTitle,
          totalMarks: itemMarks,
          estimatedScore: Math.round(itemScore * 2) / 2,
          itemFeedback: String(matchedItem.itemFeedback || '').trim(),
          subquestionResults,
        };
      });

      const pct = grandTotal > 0 ? Math.round((totalEstimated / grandTotal) * 100) : 0;
      const gradeBand =
        pct >= 80
          ? 'Exceptional (A)'
          : pct >= 65
            ? 'Proficient (B)'
            : pct >= 50
              ? 'Developing (C)'
              : pct >= 35
                ? 'Basic (D)'
                : 'Needs Support (E)';

      return res.json({
        result: {
          disclaimer: 'Estimated AI-generated marks for practice guidance ONLY — NOT official UNEB marks.',
          totalEstimatedScore: Math.round(totalEstimated * 2) / 2,
          totalMarks: grandTotal,
          percentage: pct,
          overallGradeBand: gradeBand,
          overallSummary: String(raw.overallSummary || '').trim(),
          weakTopics: Array.isArray(raw.weakTopics) ? raw.weakTopics.map(String).slice(0, 8) : [],
          strongTopics: Array.isArray(raw.strongTopics) ? raw.strongTopics.map(String).slice(0, 8) : [],
          revisionRecommendations: Array.isArray(raw.revisionRecommendations)
            ? raw.revisionRecommendations.map(String).slice(0, 6)
            : [],
          itemResults,
        },
        modelUsed: execResult.modelUsed,
      });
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
        route: 'teaching_board_v2',
        cls: data.classLevel,
        subj: data.subject.trim().toLowerCase(),
        topic: data.topic.trim().toLowerCase(),
        style: data.lessonStyle.trim().toLowerCase(),
        goal: data.goal.trim().toLowerCase(),
      });

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'teaching-board',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        cacheKey,
        timeoutMs: 36_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Create an interactive chalkboard lesson for ${data.classLevel} ${data.subject} on "${data.topic}".
Requested Lesson Style: ${data.lessonStyle}
Learning Goal: ${data.goal}`,
          system_instruction: `You are an Interactive AI Teaching Board teacher for Ugandan CBC students (P1–P7, S1–S4, S5–S6).
Choose the BEST visual layout for this specific subject and topic (unless the learner requested a specific style):
- "formula": Mathematics, Physics, Chemistry calculations (include formulaText, plus 3–4 nodes showing each variable, SI unit, and rearrangement in badge!).
- "comparison": Contrasting two ideas/groups/reactions (include comparisonLeftTitle, comparisonRightTitle, and 3–5 comparisonRows!).
- "timeline": History, evolution of ideas, chronological events (include 3–6 nodes in order with year/phase in badge!).
- "hierarchy": Classification, biology kingdoms, government arms, essay outlines, literature themes (node 0 = root theme, remaining nodes = branches!).
- "cycle": Repeating biological, chemical, or geographical cycles (3–6 stages!).
- "table": Grammar rules, geography causes/impacts/solutions, data summaries, practical apparatus (include tableHeaders & 3–5 tableRows!).
- "horizontal": Sequential step-by-step processes, experiments, or algorithms (3–5 clear nodes!).

Return strictly valid JSON containing:
- title, learningOutcome, lessonStyle, realLifeConnection (authentic Ugandan context)
- keyTerms (3–5 concise term/meaning pairs)
- commonMistakes (2–4 exam/study mistakes students make on this topic)
- steps (4–6 crystal-clear sequential teaching cards written so a complete beginner truly understands WHY each idea works! Include stepNumber, heading, boardText in Markdown/LaTeX, formulaOrKeyRule, teacherExplanation with a plain-English Ugandan analogy, and optional visualHint from: "density-particles" | "density-units" | "density-triangle" | "displacement-cylinder" | "floating-sinking" | "quadratic-parabola" | "photosynthesis-leaf" | "ph-scale" ONLY when it genuinely matches that step!)
- diagram (NO raw HTML/SVG! Fill the structured fields matching the chosen layout; keep unused optional arrays empty or omitted)
- workedExample (title, formulaUsed, problem, workingSteps, finalAnswer) — for Humanities/Languages/CRE use a model analysis/essay paragraph example instead of math!
- quickCheck (question, answerHint, expectedAnswer)`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                learningOutcome: { type: 'string' },
                lessonStyle: { type: 'string' },
                realLifeConnection: { type: 'string' },
                keyTerms: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      term: { type: 'string' },
                      meaning: { type: 'string' },
                    },
                    required: ['term', 'meaning'],
                  },
                },
                commonMistakes: { type: 'array', items: { type: 'string' } },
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
                      visualHint: {
                        type: 'string',
                        enum: [
                          'density-particles',
                          'density-units',
                          'density-triangle',
                          'displacement-cylinder',
                          'floating-sinking',
                          'quadratic-parabola',
                          'photosynthesis-leaf',
                          'ph-scale',
                        ],
                      },
                    },
                    required: ['stepNumber', 'heading', 'boardText', 'formulaOrKeyRule', 'teacherExplanation'],
                  },
                },
                diagram: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    layout: {
                      type: 'string',
                      enum: ['horizontal', 'cycle', 'comparison', 'timeline', 'hierarchy', 'formula', 'table'],
                    },
                    formulaText: { type: 'string' },
                    comparisonLeftTitle: { type: 'string' },
                    comparisonRightTitle: { type: 'string' },
                    comparisonRows: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          aspect: { type: 'string' },
                          left: { type: 'string' },
                          right: { type: 'string' },
                        },
                        required: ['aspect', 'left', 'right'],
                      },
                    },
                    tableHeaders: { type: 'array', items: { type: 'string' } },
                    tableRows: {
                      type: 'array',
                      items: { type: 'array', items: { type: 'string' } },
                    },
                    nodes: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          label: { type: 'string' },
                          detail: { type: 'string' },
                          connectorLabel: { type: 'string' },
                          badge: { type: 'string' },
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
                    title: { type: 'string' },
                    formulaUsed: { type: 'string' },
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
                    expectedAnswer: { type: 'string' },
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

      const lesson = parseJsonSafe<Record<string, unknown> | null>(execResult.interaction.output_text, null);
      if (!lesson || !Array.isArray((lesson as { steps?: unknown }).steps)) {
        return res.status(502).json({ error: 'Could not generate interactive lesson. Please retry.' });
      }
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
