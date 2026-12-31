import type { Express, Request, Response, NextFunction } from 'express';
import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { executeWithResilience } from './aiEngine.ts';
import { normalizeItemNumber } from '../src/shared/examItemIndex.ts';

export interface ExamItemRouteDeps {
  ai: GoogleGenAI;
  fastModel: string;
  standardFallbacks: string[];
  requireSameOrigin: (req: Request, res: Response, next: NextFunction) => void;
  requireAuth: (req: Request, res: Response, next: NextFunction) => void | Promise<unknown>;
  aiRateLimitMiddleware: (req: Request, res: Response, next: NextFunction) => void;
  bindClientAbort: (req: Request, res: Response) => AbortController;
  sendClassifiedError: (res: Response, err: unknown) => Response | undefined;
}

const ExtractExamItemsSchema = z.object({
  subject: z.string().min(2).max(80),
  classLevel: z.string().min(2).max(20).default('S4'),
  examType: z.string().min(2).max(80).default('UCE CBC'),
  paper: z.string().min(1).max(60).default('Paper 1'),
  year: z.number().int().min(1990).max(2040).default(2025),
  sourceDocument: z.string().min(2).max(240),
  rawText: z.string().max(40000).optional(),
  documentBase64: z.string().max(14_000_000).optional(),
  documentMimeType: z.literal('application/pdf').optional(),
  images: z
    .array(
      z.object({
        base64: z.string().min(10).max(7_000_000),
        mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
      })
    )
    .max(4)
    .optional(),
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

export function registerExamItemRoutes(app: Express, deps: ExamItemRouteDeps): void {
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

  /**
   * POST /api/exam-items/extract
   * Extracts numbered examination items faithfully from an uploaded PDF, exam photos,
   * or pasted paper text into structured Topic<->Item database entries.
   * Never fabricates missing item numbers, marks, or unreadable words.
   */
  app.post('/api/exam-items/extract', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = ExtractExamItemsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid exam paper extraction request. Provide paper details plus a PDF, image, or pasted text.',
          retryable: false,
        });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'The AI service is not configured yet. Please check Settings > Secrets.',
          errorKind: 'CONFIG_ERROR',
          retryable: false,
        });
      }

      const data = parsed.data;
      const hasPdf = Boolean(data.documentBase64 && data.documentMimeType === 'application/pdf');
      const hasImages = Boolean(data.images && data.images.length > 0);
      const hasText = Boolean(data.rawText && data.rawText.trim().length >= 15);

      if (!hasPdf && !hasImages && !hasText) {
        return res.status(400).json({
          error: 'Upload a PDF exam paper, attach photo(s), or paste at least 15 characters of the paper text.',
          retryable: false,
        });
      }

      const contentParts: Array<Record<string, unknown>> = [];
      if (hasPdf) {
        contentParts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: data.documentBase64,
        });
      }
      if (hasImages && data.images) {
        for (const img of data.images) {
          contentParts.push({
            type: 'image',
            mime_type: img.mimeType,
            data: img.base64,
          });
        }
      }

      contentParts.push({
        type: 'text',
        text: `Extract every clearly visible numbered examination item from this Ugandan exam document into structured JSON records for our bidirectional Topic-to-Item and Item-to-Topic database.

PAPER METADATA:
- Subject: ${data.subject}
- Class/Level: ${data.classLevel}
- Exam Type: ${data.examType}
- Paper: ${data.paper}
- Year: ${data.year}
- Source Document: ${data.sourceDocument}

STRICT EXTRACTION ACCURACY RULES:
1. Preserve the EXACT original item numbering printed in the paper (e.g., "Item 1", "Item 2", "Item 3", "Question 4"). NEVER invent, renumber, or guess missing items.
2. If any marks allocation is NOT printed in the source, set marks to null (do NOT invent marks).
3. If a page number is visible/determinable, record it in sourcePage as a short string (e.g., "2"); otherwise leave sourcePage empty "".
4. Do NOT confuse sections (e.g. Section A, Section B) with item numbers.
5. Extract questionText faithfully; if any part is genuinely blurry or unreadable, write "[unreadable]" instead of guessing.
6. Identify mainTopic, specific subtopics, competencies assessed, commandWords (uppercase e.g. EXPLAIN, CALCULATE, DISCUSS), questionFormat (e.g. Scenario-Based, Structured, Essay, Practical, Mathematics, MCQ), and a concise expectedApproach aligned to Uganda CBC/UNEB expectations for ${data.subject}.
7. Return strictly valid JSON matching the schema.

${hasText ? `PASTED PAPER TEXT:\n${data.rawText!.trim()}` : ''}`,
      });

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'exam-items-extract',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 45_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: contentParts as any,
          system_instruction:
            'You are a careful Ugandan UNEB and NCDC assessment indexer. Extract exact printed item numbers and topics without ever fabricating missing numbers, marks, or text. Return strictly valid JSON.',
          store: false,
          generation_config: { thinking_level: model === fastModel ? 'medium' : 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                detectedPaperTitle: { type: 'string' },
                extractionNote: { type: 'string' },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      itemNumber: { type: 'string' },
                      sourcePage: { type: 'string' },
                      questionText: { type: 'string' },
                      mainTopic: { type: 'string' },
                      subtopics: { type: 'array', items: { type: 'string' } },
                      competencies: { type: 'array', items: { type: 'string' } },
                      commandWords: { type: 'array', items: { type: 'string' } },
                      questionFormat: { type: 'string' },
                      marks: { type: 'integer', nullable: true },
                      expectedApproach: { type: 'string' },
                    },
                    required: [
                      'itemNumber',
                      'questionText',
                      'mainTopic',
                      'subtopics',
                      'competencies',
                      'commandWords',
                      'questionFormat',
                      'expectedApproach',
                    ],
                  },
                },
              },
              required: ['detectedPaperTitle', 'extractionNote', 'items'],
            },
          },
        }),
      });

      const raw = parseJsonSafe<{
        detectedPaperTitle?: string;
        extractionNote?: string;
        items?: Array<{
          itemNumber?: string;
          sourcePage?: string;
          questionText?: string;
          mainTopic?: string;
          subtopics?: string[];
          competencies?: string[];
          commandWords?: string[];
          questionFormat?: string;
          marks?: number | null;
          expectedApproach?: string;
        }>;
      }>(execResult.interaction.output_text, {
        detectedPaperTitle: data.sourceDocument,
        extractionNote: 'No structured items could be extracted.',
        items: [],
      });

      const sanitizedItems = (Array.isArray(raw.items) ? raw.items : [])
        .filter((it) => it && typeof it.itemNumber === 'string' && typeof it.questionText === 'string' && it.questionText.trim().length >= 5)
        .slice(0, 30)
        .map((it) => ({
          itemNumber: normalizeItemNumber(it.itemNumber || '') || String(it.itemNumber || '').trim().slice(0, 40),
          sourcePage: String(it.sourcePage || '').trim().slice(0, 40),
          questionText: String(it.questionText || '').trim().slice(0, 4000),
          mainTopic: String(it.mainTopic || 'General').trim().slice(0, 160),
          subtopics: Array.isArray(it.subtopics) ? it.subtopics.map((s) => String(s).trim().slice(0, 120)).filter(Boolean).slice(0, 16) : [],
          competencies: Array.isArray(it.competencies) ? it.competencies.map((s) => String(s).trim().slice(0, 180)).filter(Boolean).slice(0, 12) : [],
          commandWords: Array.isArray(it.commandWords) ? it.commandWords.map((s) => String(s).trim().toUpperCase().slice(0, 40)).filter(Boolean).slice(0, 10) : [],
          questionFormat: String(it.questionFormat || 'Structured').trim().slice(0, 80),
          marks:
            typeof it.marks === 'number' && Number.isFinite(it.marks) && it.marks >= 0 && it.marks <= 200
              ? Math.round(it.marks)
              : null,
          expectedApproach: String(it.expectedApproach || 'Follow command word and subject structure carefully.').trim().slice(0, 2500),
        }));

      return res.json({
        detectedPaperTitle: String(raw.detectedPaperTitle || data.sourceDocument).slice(0, 200),
        extractionNote: String(raw.extractionNote || '').slice(0, 500),
        items: sanitizedItems,
        modelUsed: execResult.modelUsed,
      });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });
}
