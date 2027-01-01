/**
 * Shared types, URL utilities, duplicate checks, and RAG retrieval helpers
 * for teacher/admin researched educational resources (especially YouTube lessons).
 *
 * IMPORTANT: Approved researched resources are retrieved as supplementary
 * teacher guidance at response time (RAG). They do NOT retrain the AI model
 * and never replace official NCDC curriculum documents.
 */

export type ResearchedSourceType = 'youtube' | 'webpage' | 'manual_notes';
export type ResearchedTranscriptSource =
  | 'auto_captions'
  | 'manual_transcript'
  | 'webpage_text'
  | 'manual_notes'
  | 'metadata_only';
export type ResearchedStatus = 'pending' | 'approved' | 'rejected';

export interface ResearchedResourceRecord {
  id: string;
  sourceUrl: string;
  normalizedUrl: string;
  sourceType: ResearchedSourceType;
  videoId?: string;
  title: string;
  channelOrAuthor?: string;
  subject: string;
  educationLevel: 'Primary' | 'Lower Secondary' | 'Upper Secondary';
  classLevel: string;
  topic: string;
  transcriptAvailable: boolean;
  transcriptSource: ResearchedTranscriptSource;
  limitationNote?: string;
  summary: string;
  definitions: string[];
  keyExplanations: string[];
  workedExamples: string[];
  teachingApproach: string;
  lessonSequence: string[];
  curriculumComparison: string;
  examTechniques: string[];
  structuredNotes: string;
  researchDate: string;
  status: ResearchedStatus;
  visibility: 'public' | 'private';
  ownerId: string;
  reviewedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ResearchedResourcePromptSnippet {
  id: string;
  title: string;
  sourceUrl: string;
  sourceType: ResearchedSourceType;
  subject: string;
  classLevel: string;
  topic: string;
  channelOrAuthor?: string;
  transcriptAvailable: boolean;
  transcriptSource: ResearchedTranscriptSource;
  summary: string;
  definitions: string[];
  keyExplanations: string[];
  workedExamples: string[];
  teachingApproach: string;
  examTechniques: string[];
  structuredNotes: string;
}

export const APPROVED_EDUCATIONAL_WEB_HOSTS = [
  'ncdc.go.ug',
  'www.ncdc.go.ug',
  'ele.ncdc.go.ug',
  'dspace.ncdc.go.ug',
  'uneb.ac.ug',
  'www.uneb.ac.ug',
  'education.go.ug',
  'www.education.go.ug',
  'khanacademy.org',
  'www.khanacademy.org',
  'en.wikipedia.org',
  'www.bbc.co.uk',
  'bbc.co.uk',
  'openstax.org',
  'www.britannica.com',
  'britannica.com',
  'www.ck12.org',
  'ck12.org',
  'libretexts.org',
  'chem.libretexts.org',
  'bio.libretexts.org',
  'phys.libretexts.org',
  'math.libretexts.org',
  'ocw.mit.edu',
] as const;

/**
 * Extract an 11-character YouTube video ID from standard watch, short, embed, or shorts URLs.
 */
export function parseYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    let candidate: string | null = null;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v');
      } else if (
        parsed.pathname.startsWith('/shorts/') ||
        parsed.pathname.startsWith('/embed/') ||
        parsed.pathname.startsWith('/live/')
      ) {
        candidate = parsed.pathname.split('/')[2] || null;
      }
    }
    if (candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate)) {
      return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeResearchUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const ytId = parseYouTubeVideoId(trimmed);
  if (ytId) {
    return `https://www.youtube.com/watch?v=${ytId}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return trimmed;
    parsed.hash = '';
    const dropParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'si'];
    for (const p of dropParams) parsed.searchParams.delete(p);
    const cleaned = parsed.toString().replace(/\/+$/, '');
    return cleaned;
  } catch {
    return trimmed;
  }
}

export function classifyEducationalUrl(rawUrl: string): {
  valid: boolean;
  sourceType: ResearchedSourceType;
  videoId: string | null;
  normalizedUrl: string;
  hostname: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, sourceType: 'manual_notes', videoId: null, normalizedUrl: '', hostname: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, sourceType: 'webpage', videoId: null, normalizedUrl: '', hostname: '' };
    }
    const videoId = parseYouTubeVideoId(trimmed);
    if (videoId) {
      return {
        valid: true,
        sourceType: 'youtube',
        videoId,
        normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
        hostname: parsed.hostname.toLowerCase(),
      };
    }
    return {
      valid: true,
      sourceType: 'webpage',
      videoId: null,
      normalizedUrl: normalizeResearchUrl(trimmed),
      hostname: parsed.hostname.toLowerCase(),
    };
  } catch {
    return { valid: false, sourceType: 'webpage', videoId: null, normalizedUrl: '', hostname: '' };
  }
}

export function isApprovedEducationalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'www.youtu.be'
  ) {
    return true;
  }
  return APPROVED_EDUCATIONAL_WEB_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

export function findDuplicateResearchedResource(
  existing: ResearchedResourceRecord[],
  rawUrl: string
): ResearchedResourceRecord | null {
  const normalized = normalizeResearchUrl(rawUrl).toLowerCase();
  if (!normalized) return null;
  const ytId = parseYouTubeVideoId(rawUrl);
  return (
    existing.find((item) => {
      if (ytId && item.videoId && item.videoId === ytId) return true;
      return normalizeResearchUrl(item.normalizedUrl || item.sourceUrl).toLowerCase() === normalized;
    }) || null
  );
}

/**
 * Retrieves the top matching approved researched teacher resources for RAG injection
 * inside the Interactive AI Teacher and UNEB Exam Simulator.
 */
export function matchResearchedResources(
  resources: ResearchedResourceRecord[],
  params: { subject: string; classLevel?: string; topic?: string; query?: string },
  limit = 3
): ResearchedResourcePromptSnippet[] {
  const approved = resources.filter(
    (r) => r.status === 'approved' && r.visibility === 'public'
  );
  if (approved.length === 0) return [];

  const subjLower = (params.subject || '').trim().toLowerCase();
  const classLower = (params.classLevel || '').trim().toLowerCase();
  const tokenText = `${params.topic || ''} ${params.query || ''}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const tokens = tokenText
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !['the', 'and', 'for', 'how', 'what', 'with', 'that', 'this', 'from'].includes(t));

  const scored = approved
    .map((r) => {
      let score = 0;
      const rSubj = r.subject.toLowerCase();
      if (subjLower && (rSubj === subjLower || rSubj.includes(subjLower) || subjLower.includes(rSubj))) {
        score += 10;
      } else {
        // Never pollute unrelated subjects unless query strongly matches
        score -= 6;
      }
      if (classLower && r.classLevel.toLowerCase() === classLower) {
        score += 3;
      }
      const haystack = `${r.title} ${r.topic} ${r.summary} ${r.definitions.join(' ')} ${r.examTechniques.join(' ')}`.toLowerCase();
      for (const tok of tokens) {
        if (haystack.includes(tok)) {
          score += r.topic.toLowerCase().includes(tok) ? 5 : 2;
        }
      }
      if (r.transcriptAvailable) score += 1;
      return { r, score };
    })
    .filter((entry) => entry.score >= 8)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map(({ r }) => ({
    id: r.id,
    title: r.title,
    sourceUrl: r.sourceUrl,
    sourceType: r.sourceType,
    subject: r.subject,
    classLevel: r.classLevel,
    topic: r.topic,
    channelOrAuthor: r.channelOrAuthor,
    transcriptAvailable: r.transcriptAvailable,
    transcriptSource: r.transcriptSource,
    summary: r.summary.slice(0, 700),
    definitions: r.definitions.slice(0, 8),
    keyExplanations: r.keyExplanations.slice(0, 8),
    workedExamples: r.workedExamples.slice(0, 5),
    teachingApproach: r.teachingApproach.slice(0, 500),
    examTechniques: r.examTechniques.slice(0, 6),
    structuredNotes: r.structuredNotes.slice(0, 1500),
  }));
}

export function buildResearchedResourcesPromptBlock(
  snippets: ResearchedResourcePromptSnippet[]
): string {
  if (!snippets.length) return '';
  const blocks = snippets.map((s, idx) => {
    const label = s.sourceType === 'youtube' ? 'Teacher Video Lesson' : s.sourceType === 'webpage' ? 'Educational Webpage' : 'Teacher Notes';
    const note = s.transcriptAvailable
      ? `Source basis: ${s.transcriptSource}`
      : 'Source basis: title/metadata or teacher notes (do NOT claim you watched the video)';
    return `[Resource ${idx + 1}: ${label} — "${s.title}"${s.channelOrAuthor ? ` by ${s.channelOrAuthor}` : ''}]
- Topic: ${s.topic} (${s.classLevel} ${s.subject}) | URL: ${s.sourceUrl}
- ${note}
- Summary: ${s.summary}
- Teaching approach: ${s.teachingApproach}
${s.definitions.length ? `- Definitions: ${s.definitions.join(' | ')}` : ''}
${s.workedExamples.length ? `- Worked examples: ${s.workedExamples.join(' | ')}` : ''}
${s.examTechniques.length ? `- Exam techniques: ${s.examTechniques.join(' | ')}` : ''}
${s.structuredNotes ? `- Notes excerpt: ${s.structuredNotes.slice(0, 900)}` : ''}`.trim();
  });

  return `APPROVED SUPPLEMENTARY TEACHER RESOURCES (retrieved for this lesson — clearly distinguish from official NCDC curriculum when referencing them, and NEVER claim the AI model was permanently retrained):
${blocks.join('\n\n')}`;
}
