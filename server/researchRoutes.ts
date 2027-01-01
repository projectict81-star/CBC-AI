import type { Express, Request, Response, NextFunction } from 'express';
import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import net from 'node:net';
import { executeWithResilience } from './aiEngine.ts';
import {
  classifyEducationalUrl,
  isApprovedEducationalHost,
  parseYouTubeVideoId,
  type ResearchedSourceType,
  type ResearchedTranscriptSource,
} from '../src/shared/educationalResources.ts';

export interface ResearchRouteDeps {
  ai: GoogleGenAI;
  fastModel: string;
  standardFallbacks: string[];
  requireSameOrigin: (req: Request, res: Response, next: NextFunction) => void;
  requireAuth: (req: Request, res: Response, next: NextFunction) => void | Promise<unknown>;
  aiRateLimitMiddleware: (req: Request, res: Response, next: NextFunction) => void;
  bindClientAbort: (req: Request, res: Response) => AbortController;
  sendClassifiedError: (res: Response, err: unknown) => Response | undefined;
}

const AnalyzeResourceSchema = z.object({
  url: z.string().max(600).default(''),
  subject: z.string().min(2).max(80),
  educationLevel: z.enum(['Primary', 'Lower Secondary', 'Upper Secondary']).default('Lower Secondary'),
  classLevel: z.string().min(2).max(20).default('S3'),
  topic: z.string().max(160).default(''),
  manualNotes: z.string().max(24000).optional(),
  manualTitle: z.string().max(240).optional(),
});

const MAX_FETCH_BYTES = 1_600_000;
const FETCH_TIMEOUT_MS = 10_000;

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }
  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (ipVersion === 6) {
    if (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
      return true;
    }
    return false;
  }
  return false;
}

function isAllowedFetchUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrBlockedHostname(parsed.hostname)) return null;
    if (!isApprovedEducationalHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function readBoundedText(response: globalThis.Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        const remaining = maxBytes - (total - value.byteLength);
        if (remaining > 0) chunks.push(value.subarray(0, remaining));
        break;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(chunks.reduce((s, c) => s + c.byteLength, 0));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

async function safeFetchPublicText(
  targetUrl: string,
  allowedHostCheck: (hostname: string) => boolean,
  acceptHeader = 'text/html,application/json,text/plain;q=0.9,*/*;q=0.5'
): Promise<{ ok: boolean; status: number; contentType: string; text: string; finalUrl: string; error?: string }> {
  let current = targetUrl;
  for (let hop = 0; hop <= 2; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return { ok: false, status: 0, contentType: '', text: '', finalUrl: current, error: 'Invalid URL format.' };
    }
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      parsed.username ||
      parsed.password ||
      isPrivateOrBlockedHostname(parsed.hostname) ||
      !allowedHostCheck(parsed.hostname)
    ) {
      return {
        ok: false,
        status: 0,
        contentType: '',
        text: '',
        finalUrl: current,
        error: 'This website address is not in the permitted public educational sources list.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const resp = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'UgandaCBCAI-EducationResearch/1.0 (+https://ncdc.go.ug/)',
          Accept: acceptHeader,
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) {
          return { ok: false, status: resp.status, contentType: '', text: '', finalUrl: current, error: 'Empty redirect.' };
        }
        current = new URL(location, parsed).toString();
        continue;
      }
      const contentType = resp.headers.get('content-type') || '';
      const text = await readBoundedText(resp, MAX_FETCH_BYTES);
      return { ok: resp.ok, status: resp.status, contentType, text, finalUrl: parsed.toString() };
    } catch (err: any) {
      return {
        ok: false,
        status: 0,
        contentType: '',
        text: '',
        finalUrl: current,
        error: err?.name === 'AbortError' ? 'Timed out waiting for the source page.' : 'Could not reach that educational URL.',
      };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: 0, contentType: '', text: '', finalUrl: current, error: 'Too many redirects.' };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : ' ';
    })
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6|br|tr|section|article)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function extractHtmlTitle(html: string): string {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  if (og?.[1]) return decodeHtmlEntities(og[1]).trim().slice(0, 220);
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleTag?.[1]) return decodeHtmlEntities(titleTag[1]).replace(/\s+/g, ' ').trim().slice(0, 220);
  return '';
}

function isYouTubeHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'youtube.com' ||
    h === 'www.youtube.com' ||
    h === 'm.youtube.com' ||
    h === 'youtu.be' ||
    h === 'www.youtu.be'
  );
}

function parseCaptionXmlToText(xml: string): string {
  const lines: string[] = [];
  const matches = xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/gi);
  for (const m of matches) {
    const cleaned = decodeHtmlEntities(m[1]).replace(/\s+/g, ' ').trim();
    if (cleaned) lines.push(cleaned);
  }
  return lines.join(' ').trim();
}

function parseJson3Transcript(jsonText: string): string {
  try {
    const data = JSON.parse(jsonText) as {
      events?: Array<{ segs?: Array<{ utf8?: string }> }>;
    };
    if (!Array.isArray(data.events)) return '';
    const parts: string[] = [];
    for (const ev of data.events) {
      if (!Array.isArray(ev.segs)) continue;
      for (const seg of ev.segs) {
        if (typeof seg.utf8 === 'string' && seg.utf8.trim() && seg.utf8 !== '\n') {
          parts.push(seg.utf8.replace(/\s+/g, ' '));
        }
      }
    }
    return parts.join('').replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

interface ExtractedSourceContext {
  sourceType: ResearchedSourceType;
  videoId: string | null;
  title: string;
  channelOrAuthor: string;
  transcriptAvailable: boolean;
  transcriptSource: ResearchedTranscriptSource;
  limitationNote: string;
  extractedText: string;
}

/**
 * Fetches publicly available YouTube metadata (oEmbed) and checks if official
 * watch-page caption tracks are publicly accessible WITHOUT bypassing any
 * restrictions or downloading protected media.
 */
async function extractYouTubeContext(videoId: string, normalizedUrl: string): Promise<ExtractedSourceContext> {
  let title = '';
  let channelOrAuthor = '';
  let transcriptText = '';
  let limitationNote = '';

  // 1. Official YouTube oEmbed endpoint for verified title + author
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(normalizedUrl)}&format=json`;
  const oembedResp = await safeFetchPublicText(oembedUrl, isYouTubeHost, 'application/json');
  if (oembedResp.ok && oembedResp.text) {
    try {
      const meta = JSON.parse(oembedResp.text) as { title?: string; author_name?: string };
      title = String(meta.title || '').trim().slice(0, 220);
      channelOrAuthor = String(meta.author_name || '').trim().slice(0, 150);
    } catch {
      // Ignore malformed oEmbed JSON
    }
  }

  // 2. Check publicly accessible watch page for published captionTracks only
  const watchResp = await safeFetchPublicText(`https://www.youtube.com/watch?v=${videoId}&hl=en`, isYouTubeHost, 'text/html');
  if (watchResp.ok && watchResp.text) {
    if (!title) {
      title = extractHtmlTitle(watchResp.text).replace(/\s*-\s*YouTube$/i, '').trim();
    }
    // Look for "captionTracks":[...] inside ytInitialPlayerResponse
    const captionMatch = watchResp.text.match(/"captionTracks"\s*:\s*(\[[\s\S]*?\])\s*,\s*"/);
    if (captionMatch?.[1]) {
      try {
        const tracks = JSON.parse(captionMatch[1]) as Array<{
          baseUrl?: string;
          languageCode?: string;
          kind?: string;
        }>;
        const englishTrack =
          tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr' && t.baseUrl) ||
          tracks.find((t) => t.languageCode?.startsWith('en') && t.baseUrl) ||
          tracks.find((t) => t.baseUrl);
        if (englishTrack?.baseUrl) {
          const capUrl = englishTrack.baseUrl.replace(/\\u0026/g, '&');
          const parsedCap = isYouTubeHost(new URL(capUrl).hostname) ? capUrl : '';
          if (parsedCap) {
            const capResp = await safeFetchPublicText(parsedCap, isYouTubeHost, 'application/xml,text/xml,application/json,text/plain');
            if (capResp.ok && capResp.text.trim().length > 20) {
              transcriptText =
                capResp.text.trim().startsWith('{')
                  ? parseJson3Transcript(capResp.text)
                  : parseCaptionXmlToText(capResp.text);
            }
          }
        }
      } catch {
        // Leave transcript empty; report limitation honestly
      }
    }
  }

  if (transcriptText.length >= 60) {
    return {
      sourceType: 'youtube',
      videoId,
      title: title || `YouTube Lesson (${videoId})`,
      channelOrAuthor,
      transcriptAvailable: true,
      transcriptSource: 'auto_captions',
      limitationNote: '',
      extractedText: transcriptText.slice(0, 18000),
    };
  }

  limitationNote = title
    ? 'Public metadata (title and channel) was retrieved, but captions/transcript for this YouTube video could not be accessed automatically. Paste the video transcript or teacher lesson notes below so the AI can analyse the actual lesson content faithfully without guessing.'
    : 'YouTube restricted automatic reading of this video page and its captions. Paste the video title/transcript or your teacher notes below so the AI can build accurate notes without claiming to have watched the video.';

  return {
    sourceType: 'youtube',
    videoId,
    title: title || `YouTube Video (${videoId})`,
    channelOrAuthor,
    transcriptAvailable: false,
    transcriptSource: 'metadata_only',
    limitationNote,
    extractedText: '',
  };
}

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

export function registerResearchRoutes(app: Express, deps: ResearchRouteDeps): void {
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
   * POST /api/research/analyze
   * Safely inspects an approved public educational URL (or YouTube link via oEmbed + public captions)
   * and/or teacher-pasted transcript/notes, extracting structured Ugandan CBC teaching knowledge.
   * Never bypasses video restrictions and never claims to have watched an inaccessible video.
   */
  app.post('/api/research/analyze', ...guardChain, async (req: Request, res: Response) => {
    const ac = bindClientAbort(req, res);
    try {
      const parsed = AnalyzeResourceSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid research request. Provide a valid educational URL or paste lesson notes.',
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

      const { url, subject, educationLevel, classLevel, topic, manualNotes, manualTitle } = parsed.data;
      const trimmedUrl = url.trim();
      const trimmedManual = (manualNotes || '').trim();

      if (!trimmedUrl && trimmedManual.length < 30) {
        return res.status(400).json({
          error: 'Enter a valid educational URL (such as a YouTube lesson) or paste at least 30 characters of notes/transcript.',
          retryable: false,
        });
      }

      let ctx: ExtractedSourceContext = {
        sourceType: 'manual_notes',
        videoId: null,
        title: (manualTitle || '').trim() || `${subject} — ${topic || 'Teacher Lesson Notes'}`,
        channelOrAuthor: '',
        transcriptAvailable: trimmedManual.length >= 30,
        transcriptSource: 'manual_notes',
        limitationNote: '',
        extractedText: trimmedManual.slice(0, 18000),
      };
      let normalizedUrl = trimmedUrl || 'https://ncdc.go.ug/';

      if (trimmedUrl) {
        const classified = classifyEducationalUrl(trimmedUrl);
        if (!classified.valid) {
          return res.status(400).json({
            error: 'Please enter a valid http:// or https:// educational URL.',
            retryable: false,
          });
        }
        normalizedUrl = classified.normalizedUrl;

        const ytId = parseYouTubeVideoId(trimmedUrl);
        if (ytId) {
          const ytCtx = await extractYouTubeContext(ytId, classified.normalizedUrl);
          if (trimmedManual.length >= 30) {
            ctx = {
              ...ytCtx,
              title: (manualTitle || '').trim() || ytCtx.title,
              transcriptAvailable: true,
              transcriptSource: 'manual_transcript',
              limitationNote: '',
              extractedText: trimmedManual.slice(0, 18000),
            };
          } else {
            ctx = ytCtx;
          }
        } else {
          // Webpage fetch only if host is on the approved public educational allowlist
          const allowedUrl = isAllowedFetchUrl(classified.normalizedUrl);
          if (allowedUrl) {
            const pageResp = await safeFetchPublicText(allowedUrl.toString(), isApprovedEducationalHost);
            if (pageResp.ok && pageResp.text) {
              const title = extractHtmlTitle(pageResp.text) || (manualTitle || '').trim() || allowedUrl.hostname;
              const plain = stripHtmlToText(pageResp.text);
              if (trimmedManual.length >= 30) {
                ctx = {
                  sourceType: 'webpage',
                  videoId: null,
                  title,
                  channelOrAuthor: allowedUrl.hostname,
                  transcriptAvailable: true,
                  transcriptSource: 'manual_notes',
                  limitationNote: '',
                  extractedText: `${trimmedManual}\n\n${plain.slice(0, 6000)}`.slice(0, 18000),
                };
              } else if (plain.length >= 120) {
                ctx = {
                  sourceType: 'webpage',
                  videoId: null,
                  title,
                  channelOrAuthor: allowedUrl.hostname,
                  transcriptAvailable: true,
                  transcriptSource: 'webpage_text',
                  limitationNote: '',
                  extractedText: plain.slice(0, 18000),
                };
              } else {
                ctx = {
                  sourceType: 'webpage',
                  videoId: null,
                  title,
                  channelOrAuthor: allowedUrl.hostname,
                  transcriptAvailable: false,
                  transcriptSource: 'metadata_only',
                  limitationNote:
                    'This page returned very little readable text (it may load content with JavaScript or require login). Paste the key lesson notes below to analyse accurately.',
                  extractedText: '',
                };
              }
            } else {
              ctx = {
                sourceType: 'webpage',
                videoId: null,
                title: (manualTitle || '').trim() || allowedUrl.hostname,
                channelOrAuthor: allowedUrl.hostname,
                transcriptAvailable: trimmedManual.length >= 30,
                transcriptSource: trimmedManual.length >= 30 ? 'manual_notes' : 'metadata_only',
                limitationNote:
                  trimmedManual.length >= 30
                    ? ''
                    : `${pageResp.error || 'Could not retrieve the webpage automatically.'} Paste the relevant text or teacher notes below to analyse.`,
                extractedText: trimmedManual.slice(0, 18000),
              };
            }
          } else {
            // Host not in automatic fetch list — never probe arbitrary hosts from the server
            ctx = {
              sourceType: 'webpage',
              videoId: null,
              title: (manualTitle || '').trim() || classified.hostname,
              channelOrAuthor: classified.hostname,
              transcriptAvailable: trimmedManual.length >= 30,
              transcriptSource: trimmedManual.length >= 30 ? 'manual_notes' : 'metadata_only',
              limitationNote:
                trimmedManual.length >= 30
                  ? ''
                  : `Automatic fetching is limited to verified educational portals and YouTube captions (${classified.hostname} is not on that auto-fetch list). Paste the lesson transcript or teacher notes below so we can extract accurate structured notes.`,
              extractedText: trimmedManual.slice(0, 18000),
            };
          }
        }
      }

      // If no transcript/text/notes are available at all, return honestly WITHOUT fabricating video content
      if (!ctx.transcriptAvailable || ctx.extractedText.length < 30) {
        return res.json({
          sourceUrl: trimmedUrl || normalizedUrl,
          normalizedUrl,
          sourceType: ctx.sourceType,
          videoId: ctx.videoId || undefined,
          title: ctx.title,
          channelOrAuthor: ctx.channelOrAuthor,
          subject,
          educationLevel,
          classLevel,
          topic: topic || ctx.title,
          transcriptAvailable: false,
          transcriptSource: 'metadata_only',
          limitationNote: ctx.limitationNote,
          summary: `Only metadata was retrieved for "${ctx.title}". No transcript or lesson content was accessible, so no detailed claims were invented. Paste the transcript or teacher notes to generate complete curriculum-aligned study notes.`,
          definitions: [],
          keyExplanations: [],
          workedExamples: [],
          teachingApproach: 'Not yet extracted — add the lesson transcript or notes to analyse teaching methodology.',
          lessonSequence: [],
          curriculumComparison: `Pending full transcript or notes for ${classLevel} ${subject}.`,
          examTechniques: [],
          structuredNotes: '',
          researchDate: new Date().toISOString(),
          canAnalyzeWithManualNotes: true,
        });
      }

      const basisLabel =
        ctx.transcriptSource === 'auto_captions'
          ? 'Publicly accessible YouTube captions'
          : ctx.transcriptSource === 'manual_transcript'
            ? 'Teacher-supplied video transcript'
            : ctx.transcriptSource === 'webpage_text'
              ? 'Public educational webpage text'
              : 'Teacher-supplied lesson notes';

      const execResult = await executeWithResilience(ai, {
        routeLabel: 'research-analyze',
        primaryModel: fastModel,
        fallbackModels: standardFallbacks,
        timeoutMs: 42_000,
        abortSignal: ac.signal,
        buildRequest: (model) => ({
          model,
          input: `Analyse the following educational source carefully and produce structured Ugandan CBC supplementary teacher notes.

SOURCE METADATA:
- Title: ${ctx.title}
- Author/Channel: ${ctx.channelOrAuthor || 'Not stated'}
- Source Type: ${ctx.sourceType}
- Source Basis: ${basisLabel}
- URL: ${normalizedUrl}
- Target Subject: ${subject}
- Class / Level: ${classLevel} (${educationLevel})
- Optional Topic Hint: ${topic || 'Infer strictly from source content'}

SOURCE CONTENT (analyse faithfully — do NOT invent examples or quotes absent from this content):
${ctx.extractedText}`,
          system_instruction: `You are a senior Ugandan CBC curriculum specialist extracting reusable supplementary teaching notes from an accessible educational source (${basisLabel}).

STRICT HONESTY RULES:
1. Base EVERY definition, explanation, example, and teaching sequence ONLY on the provided source text.
2. NEVER pretend to have watched visuals/animations that are not described in the text.
3. Clearly note in curriculumComparison how this resource aligns with or differs from Uganda's NCDC ${classLevel} ${subject} Competence-Based Curriculum (e.g., flag any foreign curriculum notation, units, or outdated pre-CBC terms).
4. Highlight practical exam answering techniques or common misconceptions emphasized by the source.
5. Keep structuredNotes clean, concise, Markdown-formatted, and immediately useful for retrieval during AI Teacher lessons.
6. Return strictly valid JSON matching the schema.`,
          store: false,
          generation_config: { thinking_level: model === fastModel ? 'medium' : 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                topic: { type: 'string' },
                summary: { type: 'string' },
                definitions: { type: 'array', items: { type: 'string' } },
                keyExplanations: { type: 'array', items: { type: 'string' } },
                workedExamples: { type: 'array', items: { type: 'string' } },
                teachingApproach: { type: 'string' },
                lessonSequence: { type: 'array', items: { type: 'string' } },
                curriculumComparison: { type: 'string' },
                examTechniques: { type: 'array', items: { type: 'string' } },
                structuredNotes: { type: 'string' },
              },
              required: [
                'title',
                'topic',
                'summary',
                'definitions',
                'keyExplanations',
                'workedExamples',
                'teachingApproach',
                'lessonSequence',
                'curriculumComparison',
                'examTechniques',
                'structuredNotes',
              ],
            },
          },
        }),
      });

      const raw = parseJsonSafe<Record<string, unknown>>(execResult.interaction.output_text, {});
      const cleanList = (val: unknown, maxItems: number, maxLen: number): string[] =>
        Array.isArray(val)
          ? val.map((x) => String(x || '').trim().slice(0, maxLen)).filter(Boolean).slice(0, maxItems)
          : [];

      return res.json({
        sourceUrl: trimmedUrl || normalizedUrl,
        normalizedUrl,
        sourceType: ctx.sourceType,
        videoId: ctx.videoId || undefined,
        title: String(raw.title || ctx.title).trim().slice(0, 240),
        channelOrAuthor: ctx.channelOrAuthor,
        subject,
        educationLevel,
        classLevel,
        topic: String(raw.topic || topic || ctx.title).trim().slice(0, 160),
        transcriptAvailable: true,
        transcriptSource: ctx.transcriptSource,
        limitationNote: '',
        summary: String(raw.summary || 'Structured summary extracted from the provided source.').trim().slice(0, 2000),
        definitions: cleanList(raw.definitions, 20, 400),
        keyExplanations: cleanList(raw.keyExplanations, 20, 500),
        workedExamples: cleanList(raw.workedExamples, 15, 800),
        teachingApproach: String(raw.teachingApproach || '').trim().slice(0, 1200),
        lessonSequence: cleanList(raw.lessonSequence, 15, 300),
        curriculumComparison: String(raw.curriculumComparison || '').trim().slice(0, 1500),
        examTechniques: cleanList(raw.examTechniques, 15, 400),
        structuredNotes: String(raw.structuredNotes || '').trim().slice(0, 12000),
        researchDate: new Date().toISOString(),
        modelUsed: execResult.modelUsed,
        canAnalyzeWithManualNotes: false,
      });
    } catch (err) {
      return sendClassifiedError(res, err);
    }
  });
}
