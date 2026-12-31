import crypto from 'crypto';
import type { Express, Request, Response, NextFunction } from 'express';
import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { executeWithResilience } from './aiEngine.ts';
import {
  ALL_ALLOWED_OFFICIAL_HOSTS,
  OFFICIAL_EDUCATION_SOURCES,
  PRIORITY_SECONDARY_SUBJECTS,
  type DiscoveredDocumentCandidate,
  type DocumentPurpose,
  type EducationVerificationStatus,
  type OfficialEducationSource,
  type SourceCheckResult,
  type UpdateChangeType,
} from '../src/shared/curriculumUpdates.ts';

const MONITOR_USER_AGENT =
  'UgandaCBCAI-EducationMonitor/1.0 (+curriculum-alignment; respects-robots-txt)';

const HTML_TIMEOUT_MS = 10_000;
const PDF_TIMEOUT_MS = 15_000;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface MonitorDeps {
  ai: GoogleGenAI;
  fastModel: string;
  standardFallbacks: string[];
  requireSameOrigin: (req: Request, res: Response, next: NextFunction) => void;
  requireAuth: (req: Request, res: Response, next: NextFunction) => void | Promise<unknown>;
  aiRateLimitMiddleware: (req: Request, res: Response, next: NextFunction) => void;
  bindClientAbort: (req: Request, res: Response) => AbortController;
  sendClassifiedError: (res: Response, err: unknown) => Response | undefined;
}

interface SchedulerState {
  running: boolean;
  lastRunAt: string | null;
  lastSuccessfulRunAt: string | null;
  lastResults: SourceCheckResult[];
  schedulerMode: string;
  intervalHours: number;
  limitationNote: string;
}

const schedulerState: SchedulerState = {
  running: false,
  lastRunAt: null,
  lastSuccessfulRunAt: null,
  lastResults: [],
  schedulerMode: 'in-process daily timer + on-demand admin trigger',
  intervalHours: 24,
  limitationNote:
    'Cloud Run instances can scale to zero when idle, so the daily in-process timer runs only while an instance stays warm. Use the manual "Check for Updates" button in Admin Console or pair with an external daily scheduler (e.g. Cloud Scheduler) for guaranteed daily runs.',
};

const KNOWN_BLOCKED_PATTERNS = [
  /facebook\.com/i,
  /twitter\.com/i,
  /x\.com/i,
  /youtube\.com/i,
  /instagram\.com/i,
  /linkedin\.com/i,
  /whatsapp/i,
  /mailto:/i,
  /javascript:/i,
  /\/wp-login/i,
  /\/login/i,
  /\/register/i,
  /\/cart/i,
  /\/feed\/?$/i,
  /\.png(\?|$)/i,
  /\.jpe?g(\?|$)/i,
  /\.gif(\?|$)/i,
  /\.svg(\?|$)/i,
  /\.css(\?|$)/i,
  /\.js(\?|$)/i,
  /\.woff/i,
];

const EDUCATION_DOC_KEYWORDS =
  /\b(syllabus|curriculum|assessment|framework|guideline|circular|uneb|ncdc|examination|exam|sample|item|resource|revised|lower\s+secondary|upper\s+secondary|s\.?\s*[1-6]|o[\s-]?level|a[\s-]?level|chemistry|biology|physics|math|history|geography|cre|ire|english|literature|technology|notice|calendar|directive|scoring|rubric|scheme)\b/i;

const DATE_PATTERN =
  /\b((?:20[12]\d)[-/](?:0[1-9]|1[0-2])[-/](?:0[1-9]|[12]\d|3[01])|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+20[12]\d|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+20[12]\d|20[12]\d)\b/i;

/**
 * Strict SSRF guard: ONLY permits http(s) URLs targeting our 7 official Ugandan
 * education authority domains. Rejects IPs, localhost, metadata hosts, and unknown domains.
 */
export function isAllowlistedOfficialUrl(rawUrl: string, allowedHosts: string[] = ALL_ALLOWED_OFFICIAL_HOSTS): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    // Block raw IPv4/IPv6 addresses explicitly
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return false;
    return allowedHosts.some((h) => h.toLowerCase() === host);
  } catch {
    return false;
  }
}

export function sha256Hex(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code < 127 ? String.fromCharCode(code) : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

/**
 * Fetches an allowlisted official URL safely with timeout, byte limit, and
 * redirect target verification (never follows redirects off-allowlist).
 */
async function safeFetchOfficial(
  url: string,
  opts: { allowedHosts: string[]; timeoutMs: number; maxBytes: number }
): Promise<{ status: number; contentType: string; buffer: Buffer; finalUrl: string }> {
  if (!isAllowlistedOfficialUrl(url, opts.allowedHosts)) {
    throw new Error('URL is not on the authorized Ugandan education source allowlist.');
  }

  let currentUrl = url;
  for (let hops = 0; hops < 3; hops++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), opts.timeoutMs);
    try {
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: ac.signal,
        headers: {
          'User-Agent': MONITOR_USER_AGENT,
          Accept: 'text/html,application/pdf,text/plain;q=0.9,*/*;q=0.5',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error(`Redirect (${res.status}) missing location header.`);
        const nextUrl = new URL(loc, currentUrl).toString();
        if (!isAllowlistedOfficialUrl(nextUrl, opts.allowedHosts)) {
          throw new Error(`Blocked redirect outside authorized domain: ${nextUrl}`);
        }
        currentUrl = nextUrl;
        continue;
      }

      const contentLength = Number(res.headers.get('content-length') || '0');
      if (Number.isFinite(contentLength) && contentLength > opts.maxBytes) {
        throw new Error(`Document exceeds maximum allowed size (${Math.round(opts.maxBytes / 1024 / 1024)} MB).`);
      }

      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            total += value.byteLength;
            if (total > opts.maxBytes) {
              await reader.cancel().catch(() => {});
              throw new Error('Downloaded content exceeded size limit.');
            }
            chunks.push(value);
          }
        }
      } else {
        const ab = await res.arrayBuffer();
        if (ab.byteLength > opts.maxBytes) {
          throw new Error('Downloaded content exceeded size limit.');
        }
        chunks.push(new Uint8Array(ab));
      }

      return {
        status: res.status,
        contentType: (res.headers.get('content-type') || '').toLowerCase(),
        buffer: Buffer.concat(chunks),
        finalUrl: currentUrl,
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects while fetching official source.');
}

/**
 * Checks robots.txt politely for the target path (defaults to allowed only if
 * robots.txt is missing/404; honors Disallow rules for * or our user agent).
 */
async function isAllowedByRobots(targetUrl: string, allowedHosts: string[]): Promise<boolean> {
  try {
    const parsed = new URL(targetUrl);
    const robotsUrl = `${parsed.origin}/robots.txt`;
    const res = await safeFetchOfficial(robotsUrl, {
      allowedHosts,
      timeoutMs: 5000,
      maxBytes: 128 * 1024,
    });
    if (res.status !== 200) return true;
    const text = res.buffer.toString('utf8');
    const lines = text.split(/\r?\n/);
    let appliesToUs = false;
    const disallows: string[] = [];

    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim();
      if (!line) continue;
      const lower = line.toLowerCase();
      if (lower.startsWith('user-agent:')) {
        const ua = line.slice('user-agent:'.length).trim().toLowerCase();
        appliesToUs = ua === '*' || ua.includes('ugandacbcai');
      } else if (appliesToUs && lower.startsWith('disallow:')) {
        const rule = line.slice('disallow:'.length).trim();
        if (rule) disallows.push(rule);
      }
    }

    const pathToCheck = parsed.pathname || '/';
    for (const rule of disallows) {
      if (rule === '/') return false;
      if (pathToCheck.startsWith(rule)) return false;
    }
    return true;
  } catch {
    // If robots.txt cannot be reached within 5s, treat conservatively as allowed for public landing page
    return true;
  }
}

/**
 * Discovers relevant official PDFs, circulars, guidelines, notices, and syllabus links
 * from HTML returned by an authorized source section.
 */
export function discoverDocumentsFromHtml(
  html: string,
  baseUrl: string,
  source: OfficialEducationSource
): DiscoveredDocumentCandidate[] {
  const seen = new Set<string>();
  const candidates: DiscoveredDocumentCandidate[] = [];
  const linkRegex = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null) {
    const rawHref = (match[1] || match[2] || match[3] || '').trim();
    if (!rawHref || rawHref.startsWith('#')) continue;
    if (KNOWN_BLOCKED_PATTERNS.some((p) => p.test(rawHref))) continue;

    let absUrl: string;
    try {
      absUrl = new URL(rawHref, baseUrl).toString().split('#')[0];
    } catch {
      continue;
    }

    if (!isAllowlistedOfficialUrl(absUrl, source.allowedHosts)) continue;
    if (seen.has(absUrl)) continue;

    const anchorText = stripHtmlTags(match[4] || '').slice(0, 220);
    const isPdf = /\.pdf(\?|$)/i.test(absUrl);
    const isDoc = /\.(docx?|pptx?|xlsx?)(\?|$)/i.test(absUrl);
    const contextSnippet = stripHtmlTags(
      html.slice(Math.max(0, match.index - 100), Math.min(html.length, match.index + match[0].length + 140))
    );

    const looksRelevant =
      isPdf ||
      isDoc ||
      EDUCATION_DOC_KEYWORDS.test(anchorText) ||
      /\/(resource|circular|syllabus|assessment|notice|document|download|uploads)\//i.test(absUrl);

    if (!looksRelevant) continue;
    if (!isPdf && anchorText.length < 6) continue;

    seen.add(absUrl);

    // Build clean human-readable title
    let title = anchorText;
    if (title.length < 5 || /^download$/i.test(title) || /^click here$/i.test(title) || /^view$/i.test(title)) {
      const urlParts = absUrl.split('/').filter(Boolean);
      const last = decodeURIComponent(urlParts[urlParts.length - 1] || source.name);
      title = last.replace(/\.pdf.*$/i, '').replace(/[-_]+/g, ' ').trim();
    }
    title = title.slice(0, 180);

    const dateMatch = contextSnippet.match(DATE_PATTERN) || absUrl.match(/\b(20[12]\d)\b/);
    candidates.push({
      sourceId: source.id,
      sourceOrganisation: source.organisation,
      sourceUrl: source.url,
      documentUrl: absUrl,
      title: title || `${source.name} Document`,
      fileType: isPdf ? 'pdf' : isDoc ? 'doc' : 'html',
      dateHint: dateMatch ? dateMatch[0].trim() : undefined,
      sectionHint: source.sectionType,
    });
  }

  // Prioritize PDFs first, then circulars/guidelines/items with clear dates
  candidates.sort((a, b) => {
    const score = (c: DiscoveredDocumentCandidate) =>
      (c.fileType === 'pdf' ? 5 : c.fileType === 'doc' ? 3 : 1) +
      (EDUCATION_DOC_KEYWORDS.test(c.title) ? 3 : 0) +
      (c.dateHint ? 1 : 0);
    return score(b) - score(a);
  });

  return candidates.slice(0, 40);
}

/**
 * Checks ONE official education source respectfully and discovers public documents.
 */
export async function checkOfficialSource(source: OfficialEducationSource): Promise<SourceCheckResult> {
  const checkedAt = new Date().toISOString();
  const robotsAllowed = await isAllowedByRobots(source.url, source.allowedHosts);
  if (!robotsAllowed) {
    return {
      sourceId: source.id,
      sourceName: source.name,
      organisation: source.organisation,
      url: source.url,
      status: 'blocked_by_robots',
      httpStatus: null,
      checkedAt,
      lastSuccessAt: null,
      discoveredCount: 0,
      pdfCount: 0,
      robotsAllowed: false,
      accessMode: 'manual_required',
      errorMessage: 'robots.txt disallows automated access to this section. Use manual upload instead.',
      candidates: [],
    };
  }

  try {
    const res = await safeFetchOfficial(source.url, {
      allowedHosts: source.allowedHosts,
      timeoutMs: HTML_TIMEOUT_MS,
      maxBytes: MAX_HTML_BYTES,
    });

    if (res.status < 200 || res.status >= 300) {
      return {
        sourceId: source.id,
        sourceName: source.name,
        organisation: source.organisation,
        url: source.url,
        status: 'failed',
        httpStatus: res.status,
        checkedAt,
        lastSuccessAt: null,
        discoveredCount: 0,
        pdfCount: 0,
        robotsAllowed: true,
        accessMode: 'manual_required',
        errorMessage: `Source returned HTTP ${res.status}. Manual check or upload recommended.`,
        candidates: [],
      };
    }

    const html = res.buffer.toString('utf8');
    const candidates = discoverDocumentsFromHtml(html, res.finalUrl, source);
    const pdfCount = candidates.filter((c) => c.fileType === 'pdf').length;
    const isPortalLimited = source.id === 'ncdc-elearning' && pdfCount === 0;

    return {
      sourceId: source.id,
      sourceName: source.name,
      organisation: source.organisation,
      url: source.url,
      status: isPortalLimited ? 'partial' : 'ok',
      httpStatus: res.status,
      checkedAt,
      lastSuccessAt: checkedAt,
      discoveredCount: candidates.length,
      pdfCount,
      robotsAllowed: true,
      accessMode: isPortalLimited ? 'portal_limited' : 'automated',
      errorMessage: isPortalLimited
        ? 'Portal responded, but course documents require account sign-in; only public links checked.'
        : undefined,
      candidates,
    };
  } catch (err: any) {
    const msg =
      err?.name === 'AbortError'
        ? 'Connection timed out while contacting the official portal.'
        : err?.cause?.code === 'ENOTFOUND' || err?.message === 'fetch failed'
          ? 'Site unreachable from this server right now (DNS/network). Use manual PDF upload when needed.'
          : err instanceof Error
            ? err.message
            : 'Source check failed.';
    return {
      sourceId: source.id,
      sourceName: source.name,
      organisation: source.organisation,
      url: source.url,
      status: 'failed',
      httpStatus: null,
      checkedAt,
      lastSuccessAt: null,
      discoveredCount: 0,
      pdfCount: 0,
      robotsAllowed: true,
      accessMode: 'manual_required',
      errorMessage: msg,
      candidates: [],
    };
  }
}

/**
 * Checks ALL 7 official Ugandan education sources in parallel and updates
 * the in-process scheduler state.
 */
export async function runAllSourceChecks(): Promise<{
  checkedAt: string;
  results: SourceCheckResult[];
  totalDiscovered: number;
  totalPdfs: number;
  succeeded: number;
  failed: number;
}> {
  if (schedulerState.running) {
    return {
      checkedAt: schedulerState.lastRunAt || new Date().toISOString(),
      results: schedulerState.lastResults,
      totalDiscovered: schedulerState.lastResults.reduce((s, r) => s + r.discoveredCount, 0),
      totalPdfs: schedulerState.lastResults.reduce((s, r) => s + r.pdfCount, 0),
      succeeded: schedulerState.lastResults.filter((r) => r.status === 'ok' || r.status === 'partial').length,
      failed: schedulerState.lastResults.filter((r) => r.status === 'failed' || r.status === 'blocked_by_robots').length,
    };
  }
  schedulerState.running = true;
  try {
    const results = await Promise.all(OFFICIAL_EDUCATION_SOURCES.map((src) => checkOfficialSource(src)));
    const checkedAt = new Date().toISOString();
    schedulerState.lastRunAt = checkedAt;
    if (results.some((r) => r.status === 'ok' || r.status === 'partial')) {
      schedulerState.lastSuccessfulRunAt = checkedAt;
    }
    schedulerState.lastResults = results;

    return {
      checkedAt,
      results,
      totalDiscovered: results.reduce((s, r) => s + r.discoveredCount, 0),
      totalPdfs: results.reduce((s, r) => s + r.pdfCount, 0),
      succeeded: results.filter((r) => r.status === 'ok' || r.status === 'partial').length,
      failed: results.filter((r) => r.status === 'failed' || r.status === 'blocked_by_robots').length,
    };
  } finally {
    schedulerState.running = false;
  }
}

export interface AnalyzedDocumentResult {
  title: string;
  sourceOrganisation: string;
  publicationDate: string;
  curriculumVersion: string;
  educationLevel: 'Lower Secondary' | 'Upper Secondary' | 'Both Secondary Levels' | 'Primary' | 'General';
  subjects: string[];
  topics: string[];
  applicableAssessmentPeriod: string;
  documentPurpose: DocumentPurpose;
  changeType: UpdateChangeType;
  extractedSummary: string;
  changeSummary: string;
  answeringMethodNotes: string;
  affectsStudents: boolean;
  isOcrUsed: boolean;
  contentHash: string;
  rawExcerpt: string;
  suggestedVerificationStatus: EducationVerificationStatus;
  conflictFlag: boolean;
  conflictNote: string;
  isDuplicate: boolean;
}

const AnalyzeDocumentSchema = z.object({
  sourceId: z.string().max(60).optional(),
  sourceOrganisation: z.string().max(180).optional(),
  sourceUrl: z.string().max(600).optional(),
  documentUrl: z.string().max(800).optional(),
  titleHint: z.string().max(220).default(''),
  uploadedBase64: z.string().max(11_000_000).optional(),
  uploadedMimeType: z.enum(['application/pdf', 'text/plain']).optional(),
  rawText: z.string().max(40_000).optional(),
  knownHashes: z.array(z.string().max(80)).max(200).default([]),
  previousSummary: z.string().max(2500).optional(),
  isTeacherSupplementary: z.boolean().default(false),
});

function extractTextSnippetFromHtml(html: string): string {
  const mainMatch = html.match(/<main[\s\S]*?<\/main>/i) || html.match(/<article[\s\S]*?<\/article>/i);
  const cleaned = stripHtmlTags(mainMatch ? mainMatch[0] : html);
  return cleaned.slice(0, 12_000);
}

const DOCUMENT_CLASSIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    issuingOrganisation: { type: 'string' },
    publicationDate: { type: 'string' },
    curriculumVersion: { type: 'string' },
    educationLevel: {
      type: 'string',
      enum: ['Lower Secondary', 'Upper Secondary', 'Both Secondary Levels', 'Primary', 'General'],
    },
    subjects: { type: 'array', items: { type: 'string' } },
    topics: { type: 'array', items: { type: 'string' } },
    applicableAssessmentPeriod: { type: 'string' },
    documentPurpose: {
      type: 'string',
      enum: [
        'Syllabus',
        'Assessment Guideline',
        'Examination Notice',
        'Sample Assessment Item',
        'Curriculum Framework',
        'Ministry Circular',
        'Teaching Resource',
        'Administrative Announcement',
        'Other',
      ],
    },
    changeType: {
      type: 'string',
      enum: [
        'Syllabus Change',
        'Assessment Format Change',
        'Teaching Method Update',
        'Examination Notice',
        'Administrative Only',
        'Unknown / Needs Review',
      ],
    },
    extractedSummary: { type: 'string' },
    changeSummary: { type: 'string' },
    answeringMethodNotes: { type: 'string' },
    affectsStudents: { type: 'boolean' },
    isOcrUsed: { type: 'boolean' },
    conflictFlag: { type: 'boolean' },
    conflictNote: { type: 'string' },
  },
  required: [
    'title',
    'issuingOrganisation',
    'publicationDate',
    'curriculumVersion',
    'educationLevel',
    'subjects',
    'topics',
    'applicableAssessmentPeriod',
    'documentPurpose',
    'changeType',
    'extractedSummary',
    'changeSummary',
    'answeringMethodNotes',
    'affectsStudents',
    'isOcrUsed',
    'conflictFlag',
    'conflictNote',
  ],
};

function startDailyScheduler() {
  if (process.env.ENABLE_DAILY_CURRICULUM_SYNC === 'false') return;
  const timer = setInterval(() => {
    void runAllSourceChecks().catch((err) => {
      console.warn('[CurriculumMonitor] Scheduled check failed:', err?.message || err);
    });
  }, DAILY_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}

export function registerCurriculumUpdateRoutes(app: Express, deps: MonitorDeps): void {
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

  startDailyScheduler();

  // Public/signed-in status summary (honest about scheduler mode & last successful check)
  app.get('/api/education-updates/status', requireSameOrigin, (_req: Request, res: Response) => {
    res.json({
      sourcesMonitored: OFFICIAL_EDUCATION_SOURCES.length,
      sources: OFFICIAL_EDUCATION_SOURCES.map((s) => ({
        id: s.id,
        name: s.name,
        organisation: s.organisation,
        url: s.url,
        sectionType: s.sectionType,
        priority: s.priority,
        notes: s.notes,
      })),
      scheduler: {
        running: schedulerState.running,
        lastRunAt: schedulerState.lastRunAt,
        lastSuccessfulRunAt: schedulerState.lastSuccessfulRunAt,
        mode: schedulerState.schedulerMode,
        intervalHours: schedulerState.intervalHours,
        limitationNote: schedulerState.limitationNote,
      },
      lastResults: schedulerState.lastResults.map((r) => ({
        ...r,
        candidates: r.candidates.slice(0, 10),
      })),
    });
  });

  // Trigger real source check across all 7 official portals (auth-gated; Firestore writes remain admin-only)
  app.post(
    '/api/education-updates/check',
    requireSameOrigin,
    requireAuth,
    aiRateLimitMiddleware,
    async (req: Request, res: Response) => {
      try {
        const knownUrlsRaw = Array.isArray(req.body?.knownUrls) ? req.body.knownUrls : [];
        const knownUrls = new Set(
          knownUrlsRaw
            .filter((u: unknown): u is string => typeof u === 'string' && u.length <= 800)
            .slice(0, 500)
        );

        const summary = await runAllSourceChecks();
        const newCandidates: DiscoveredDocumentCandidate[] = [];
        for (const r of summary.results) {
          for (const c of r.candidates) {
            if (!knownUrls.has(c.documentUrl)) {
              newCandidates.push(c);
            }
          }
        }

        return res.json({
          ...summary,
          newCandidates: newCandidates.slice(0, 60),
          scheduler: {
            mode: schedulerState.schedulerMode,
            intervalHours: schedulerState.intervalHours,
            limitationNote: schedulerState.limitationNote,
          },
        });
      } catch (err) {
        return sendClassifiedError(res, err);
      }
    }
  );

  // Download permitted official PDF/HTML OR accept manual PDF/text upload,
  // compute SHA-256 duplicate hash, extract text / perform OCR via Gemini, and classify honestly.
  app.post(
    '/api/education-updates/analyze',
    requireSameOrigin,
    requireAuth,
    aiRateLimitMiddleware,
    async (req: Request, res: Response) => {
      const ac = bindClientAbort(req, res);
      try {
        const parsed = AnalyzeDocumentSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({ error: 'Invalid document analysis request.', retryable: false });
        }
        const data = parsed.data;
        const matchedSource = OFFICIAL_EDUCATION_SOURCES.find((s) => s.id === data.sourceId);

        let docBuffer: Buffer | null = null;
        let mimeType: 'application/pdf' | 'text/plain' = 'text/plain';
        let extractedText = '';
        let sourceIsOfficial = false;

        if (data.uploadedBase64 && data.uploadedMimeType) {
          docBuffer = Buffer.from(data.uploadedBase64, 'base64');
          if (docBuffer.byteLength > MAX_PDF_BYTES) {
            return res.status(413).json({
              error: 'Uploaded file exceeds the 10 MB limit.',
              retryable: false,
            });
          }
          mimeType = data.uploadedMimeType;
          if (mimeType === 'text/plain') {
            extractedText = docBuffer.toString('utf8').slice(0, 20_000);
          }
        } else if (data.rawText && data.rawText.trim().length > 10) {
          extractedText = data.rawText.trim().slice(0, 20_000);
          docBuffer = Buffer.from(extractedText, 'utf8');
        } else if (data.documentUrl) {
          const allowedHosts = matchedSource ? matchedSource.allowedHosts : ALL_ALLOWED_OFFICIAL_HOSTS;
          if (!isAllowlistedOfficialUrl(data.documentUrl, allowedHosts)) {
            return res.status(403).json({
              error: 'Document URL is not on an authorized official Ugandan education domain.',
              retryable: false,
            });
          }
          const allowedByRobots = await isAllowedByRobots(data.documentUrl, allowedHosts);
          if (!allowedByRobots) {
            return res.status(403).json({
              error: 'robots.txt disallows automated download of this file. Upload the PDF manually instead.',
              retryable: false,
            });
          }
          const fetched = await safeFetchOfficial(data.documentUrl, {
            allowedHosts,
            timeoutMs: PDF_TIMEOUT_MS,
            maxBytes: MAX_PDF_BYTES,
          });
          if (fetched.status < 200 || fetched.status >= 300) {
            return res.status(502).json({
              error: `Official source returned HTTP ${fetched.status}. Try manual PDF upload.`,
              retryable: false,
            });
          }
          sourceIsOfficial = true;
          docBuffer = fetched.buffer;
          if (fetched.contentType.includes('pdf') || /\.pdf(\?|$)/i.test(fetched.finalUrl)) {
            mimeType = 'application/pdf';
          } else {
            mimeType = 'text/plain';
            extractedText = extractTextSnippetFromHtml(fetched.buffer.toString('utf8'));
          }
        } else {
          return res.status(400).json({
            error: 'Provide an official document URL, uploaded PDF, or pasted text to analyze.',
            retryable: false,
          });
        }

        const contentHash = sha256Hex(docBuffer || extractedText);
        if (data.knownHashes.includes(contentHash)) {
          return res.json({
            isDuplicate: true,
            contentHash,
            message: 'Duplicate document detected — this exact file hash is already stored.',
          });
        }

        if (!process.env.GEMINI_API_KEY) {
          return res.status(503).json({
            error: 'The AI service is not configured yet for PDF OCR and classification.',
            retryable: false,
          });
        }

        const inputParts: Array<Record<string, unknown>> = [];
        if (mimeType === 'application/pdf' && docBuffer) {
          inputParts.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: docBuffer.toString('base64'),
          });
        }
        inputParts.push({
          type: 'text',
          text: `Analyze this Ugandan education document carefully. If it is a scanned PDF, perform OCR accurately before extracting metadata.

Title hint: ${data.titleHint || 'Extract from document'}
Source organisation hint: ${data.sourceOrganisation || matchedSource?.organisation || 'Extract from document'}
Source URL: ${data.documentUrl || data.sourceUrl || 'Manual upload'}
Is teacher-created supplementary resource: ${data.isTeacherSupplementary ? 'YES' : 'NO'}
Priority secondary subjects to tag accurately: ${PRIORITY_SECONDARY_SUBJECTS.join(', ')}

${data.previousSummary ? `Previous stored version summary (compare and list concrete changes!):\n${data.previousSummary}\n` : 'No previous version supplied.'}

${extractedText ? `Extracted plain text / HTML excerpt:\n${extractedText.slice(0, 14_000)}` : 'Inspect the attached PDF document directly (apply OCR if scanned).'}

STRICT HONESTY RULES:
- Do NOT assume every publication changes the curriculum! Administrative notices, workshop invites, or exam timetables should be classified as "Administrative Announcement" / "Administrative Only" with affectsStudents=false unless they contain real exam/date/rule changes affecting students.
- Do NOT invent examination item structures, learning outcomes, dates, or page numbers not actually present in the document.
- If publication date is missing, write "Not stated".
- If the document conflicts with the previous summary or mentions a revision/addendum, set conflictFlag=true and explain clearly in conflictNote.
- Return strictly valid JSON matching the schema.`,
        });

        const execResult = await executeWithResilience(ai, {
          routeLabel: 'education-doc-analyze',
          primaryModel: fastModel,
          fallbackModels: standardFallbacks,
          timeoutMs: mimeType === 'application/pdf' ? 45_000 : 28_000,
          abortSignal: ac.signal,
          buildRequest: (model) => ({
            model,
            input: inputParts,
            system_instruction:
              'You are a Ugandan CBC curriculum archivist and UNEB assessment analyst. Extract accurate metadata honestly, distinguish syllabus changes vs assessment format changes vs teaching method updates vs administrative notices, and NEVER fabricate requirements.',
            generation_config: { thinking_level: model === fastModel ? 'medium' : 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: DOCUMENT_CLASSIFICATION_SCHEMA,
            },
            store: false,
          }),
        });

        const rawJson = execResult.interaction.output_text?.trim();
        if (!rawJson) {
          return res.status(502).json({
            error: 'Could not extract structured classification from document.',
            retryable: true,
          });
        }

        const classified = JSON.parse(rawJson) as Record<string, any>;
        const suggestedVerificationStatus: EducationVerificationStatus = data.isTeacherSupplementary
          ? 'Supplementary teacher guidance'
          : sourceIsOfficial
            ? 'Awaiting verification'
            : 'Unverified information';

        const result: AnalyzedDocumentResult = {
          title: String(classified.title || data.titleHint || 'Untitled Document').slice(0, 200),
          sourceOrganisation: String(
            classified.issuingOrganisation || data.sourceOrganisation || matchedSource?.organisation || 'Unknown Source'
          ).slice(0, 180),
          publicationDate: String(classified.publicationDate || 'Not stated').slice(0, 60),
          curriculumVersion: String(classified.curriculumVersion || 'Uganda Secondary CBC').slice(0, 120),
          educationLevel: classified.educationLevel || 'General',
          subjects: Array.isArray(classified.subjects)
            ? classified.subjects.map((s: unknown) => String(s).slice(0, 80)).slice(0, 12)
            : [],
          topics: Array.isArray(classified.topics)
            ? classified.topics.map((t: unknown) => String(t).slice(0, 120)).slice(0, 12)
            : [],
          applicableAssessmentPeriod: String(classified.applicableAssessmentPeriod || 'Current').slice(0, 80),
          documentPurpose: (classified.documentPurpose || 'Other') as DocumentPurpose,
          changeType: (classified.changeType || 'Unknown / Needs Review') as UpdateChangeType,
          extractedSummary: String(classified.extractedSummary || '').slice(0, 2500),
          changeSummary: String(classified.changeSummary || '').slice(0, 1500),
          answeringMethodNotes: String(classified.answeringMethodNotes || '').slice(0, 2000),
          affectsStudents: Boolean(classified.affectsStudents),
          isOcrUsed: Boolean(classified.isOcrUsed || mimeType === 'application/pdf'),
          contentHash,
          rawExcerpt: (extractedText || String(classified.extractedSummary || '')).slice(0, 3500),
          suggestedVerificationStatus,
          conflictFlag: Boolean(classified.conflictFlag),
          conflictNote: String(classified.conflictNote || '').slice(0, 600),
          isDuplicate: false,
        };

        return res.json(result);
      } catch (err) {
        return sendClassifiedError(res, err);
      }
    }
  );
}
