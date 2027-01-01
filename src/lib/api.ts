import type { CurriculumSnippet, SupportedLanguage, TeacherResourceType } from '../shared/curriculumData';
import type { VerifiedTechniqueSnippet } from '../shared/itemIntelligence';
import type {
  ExamItemMappingSnippet,
  ItemLookupIntent,
} from '../shared/examItemIndex';
import type {
  DiscoveredDocumentCandidate,
  DocumentPurpose,
  EducationUpdatePromptSnippet,
  EducationVerificationStatus,
  SourceCheckResult,
  UpdateChangeType,
} from '../shared/curriculumUpdates';
import type { StudentLearningProfile, TeacherSignal } from '../shared/learningProfile';
import type {
  ResearchedResourcePromptSnippet,
  ResearchedSourceType,
  ResearchedTranscriptSource,
} from '../shared/educationalResources';
import {
  STATIC_HOST_405_MESSAGE,
  isStaticHost405,
  resolveApiUrl,
} from '../shared/apiBase';
import { auth } from './firebase';

export interface SourceCitation {
  title: string;
  url: string;
  sectionRef?: string;
}

export interface ImageUploadPayload {
  base64: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
}

export interface TutorResponse {
  text: string;
  teacherSignal?: TeacherSignal | null;
  curriculumAligned: boolean;
  sources: SourceCitation[];
  detectedSubject?: string;
  secondarySubjects?: string[];
  modelUsed?: string;
  cached?: boolean;
  webSearchSkippedDueToQuota?: boolean;
}

export interface GeneratedQuestion {
  number: number;
  intendedCompetency: string;
  learningOutcome: string;
  instructions: string;
  questionText: string;
  options?: string[];
  marks: number;
  suggestedAnswer: string;
  explanation: string;
  markingGuide: string;
}

export interface GeneratedQuestionSet {
  title: string;
  disclaimer: string;
  totalMarks: number;
  isOfficialExam: boolean;
  curriculumAligned: boolean;
  questions: GeneratedQuestion[];
  modelUsed?: string;
}

export interface EvaluationResponse {
  score: number;
  maxScore: number;
  competencyLevel: 'Beginning' | 'Developing' | 'Proficient' | 'Exemplary';
  strengths: string;
  misconceptions: string;
  feedback: string;
  competenciesDemonstrated: string[];
  recommendation: string;
  modelUsed?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  readonly errorKind: string;

  constructor(message: string, status: number, retryable: boolean, errorKind = 'UNKNOWN') {
    super(message);
    this.status = status;
    this.retryable = retryable;
    this.errorKind = errorKind;
  }
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiError(
      'Please sign in with Google to use AI features and save your learning progress.',
      401,
      false,
      'AUTH_REQUIRED'
    );
  }
  try {
    const idToken = await user.getIdToken();
    const res = await fetch(resolveApiUrl(url), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
      signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(
        data.error ||
          (isStaticHost405(res.status)
            ? STATIC_HOST_405_MESSAGE
            : res.status === 429
              ? 'The AI service is busy right now. Please wait a few seconds and click Retry.'
              : `Request failed (${res.status}). Please try again.`),
        res.status,
        Boolean(data.retryable ?? (res.status >= 500 || res.status === 429)),
        data.errorKind ||
          (isStaticHost405(res.status)
            ? 'STATIC_HOST_NO_BACKEND'
            : res.status === 429
              ? 'RATE_LIMIT'
              : 'SERVER_ERROR')
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if ((err as any)?.name === 'AbortError') {
      throw new ApiError(
        'Request cancelled. Your question and attached photos are still here.',
        499,
        false,
        'ABORTED'
      );
    }
    throw new ApiError(
      'Network connection interrupted. Please check your internet and tap Retry.',
      0,
      true,
      'NETWORK_ERROR'
    );
  }
}

/**
 * Helper to compress oversized exam photos client-side while preserving crisp text readability.
 */
export function compressImageFile(file: File): Promise<{
  base64: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  previewUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const allowed: Array<'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'> = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
    ];
    const originalMime = allowed.includes(file.type as any) ? (file.type as any) : 'image/jpeg';

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      // Keep tiny images untouched; compress anything over 600 KB so multi-page uploads stay fast & safe
      if (file.size <= 600 * 1024) {
        const comma = dataUrl.indexOf(',');
        resolve({
          base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
          mimeType: originalMime,
          previewUrl: dataUrl,
        });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        const comma = dataUrl.indexOf(',');
        resolve({
          base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
          mimeType: originalMime,
          previewUrl: dataUrl,
        });
      };
      img.onload = () => {
        const maxDim = 1500;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const comma = dataUrl.indexOf(',');
          resolve({
            base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
            mimeType: originalMime,
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.8);
        const comma = compressedUrl.indexOf(',');
        resolve({
          base64: comma >= 0 ? compressedUrl.slice(comma + 1) : compressedUrl,
          mimeType: 'image/jpeg',
          previewUrl: compressedUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function splitWhyGoodAnswer(markdown: string): {
  mainAnswer: string;
  whyGoodSection: string | null;
} {
  const markerRegex = /\n#{2,4}\s*WHY THIS IS A GOOD ANSWER\b[^\n]*\n/i;
  const match = markerRegex.exec(markdown);
  if (!match || match.index === undefined) {
    return { mainAnswer: markdown, whyGoodSection: null };
  }
  const mainAnswer = markdown.slice(0, match.index).trim();
  const whyGoodSection = markdown.slice(match.index + match[0].length).trim();
  return {
    mainAnswer,
    whyGoodSection: whyGoodSection.length > 0 ? whyGoodSection : null,
  };
}

export function callTutorApi(
  payload: {
    tutorKind: 'student' | 'math' | 'teacher';
    mode: string;
    educationLevel: string;
    classLevel: string;
    subject: string;
    topic: string;
    language: SupportedLanguage;
    message: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    imageBase64?: string;
    imageMimeType?: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
    images?: ImageUploadPayload[];
    curriculumSnippets: CurriculumSnippet[];
    verifiedTechniques?: VerifiedTechniqueSnippet[];
    educationUpdates?: EducationUpdatePromptSnippet[];
    examItemMappings?: ExamItemMappingSnippet[];
    availablePaperLabels?: string[];
    examItemIntent?: ItemLookupIntent;
    lastCurriculumSyncDate?: string;
    useWebGrounding?: boolean;
    includeWhyGoodAnswer?: boolean;
    studentProfile?: Partial<StudentLearningProfile>;
    researchedResources?: ResearchedResourcePromptSnippet[];
  },
  signal?: AbortSignal
): Promise<TutorResponse> {
  return postJson<TutorResponse>('/api/tutor', payload, signal);
}

export function callTeacherApi(
  payload: {
    resourceType: TeacherResourceType;
    educationLevel: string;
    classLevel: string;
    subject: string;
    topic: string;
    duration: string;
    classSize: string;
    learnerNeeds: string;
    language: SupportedLanguage;
    additionalInstructions: string;
    curriculumSnippets: CurriculumSnippet[];
    useWebGrounding?: boolean;
  },
  signal?: AbortSignal
): Promise<{
  content: string;
  curriculumAligned: boolean;
  sources: SourceCitation[];
  sourceNote: string;
  modelUsed?: string;
  cached?: boolean;
  webSearchSkippedDueToQuota?: boolean;
}> {
  return postJson('/api/teacher', payload, signal);
}

export function callQuestionsApi(
  payload: {
    educationLevel: string;
    classLevel: string;
    subject: string;
    topic: string;
    learningOutcome: string;
    difficulty: 'Foundational' | 'Standard CBC' | 'Challenging';
    count: number;
    format: string;
    language: SupportedLanguage;
    curriculumSnippets: CurriculumSnippet[];
  },
  signal?: AbortSignal
): Promise<GeneratedQuestionSet> {
  return postJson<GeneratedQuestionSet>('/api/questions', payload, signal);
}

export function callEvaluateApi(
  payload: {
    classLevel: string;
    subject: string;
    topic: string;
    questionText: string;
    expectedGuide?: string;
    studentAnswer: string;
    maxScore: number;
    language: SupportedLanguage;
  },
  signal?: AbortSignal
): Promise<EvaluationResponse> {
  return postJson<EvaluationResponse>('/api/evaluate', payload, signal);
}

export function callTtsApi(
  text: string,
  language: SupportedLanguage,
  signal?: AbortSignal
): Promise<{ mimeType: string; data: string }> {
  return postJson('/api/tts', { text, language }, signal);
}

export function callTranscribeApi(
  audioBase64: string,
  mimeType: string,
  signal?: AbortSignal
): Promise<{ text: string }> {
  return postJson('/api/transcribe', { audioBase64, mimeType }, signal);
}

export function callNcdcSearchApi(
  payload: {
    query: string;
    classLevel?: string;
    subject?: string;
  },
  signal?: AbortSignal
): Promise<{
  summary: string;
  sources: SourceCitation[];
  webSearchSkippedDueToQuota?: boolean;
  cached?: boolean;
}> {
  return postJson('/api/ncdc-search', payload, signal);
}

export interface AnsweringCriteriaItem {
  criterion: string;
  rating: 'Strong' | 'Developing' | 'Needs Work';
  comment: string;
}

export interface AnsweringReviewResult {
  detectedCommandWord: string;
  commandWordRequirement: string;
  approachUsed: string;
  alternativeApproachNote: string;
  didCorrectly: string[];
  missingElements: string[];
  incorrectElements: string[];
  howToImprove: string[];
  criteriaBreakdown: AnsweringCriteriaItem[];
  improvedModelAnswer: string;
  markBreakdownLabel: string;
  markBreakdown: string;
  estimatedMarks: string;
  curriculumNote: string;
}

export type AnsweringApiResponse =
  | {
      kind: 'lesson';
      text: string;
      sources: SourceCitation[];
      modelUsed?: string;
      cached?: boolean;
      webSearchSkippedDueToQuota?: boolean;
    }
  | { kind: 'review'; review: AnsweringReviewResult; modelUsed?: string };

export function callAnsweringApi(
  payload: {
    subject: string;
    educationLevel: string;
    classLevel: string;
    topic: string;
    question: string;
    marks: number | null;
    commandWordOverride?: string;
    mode:
      | 'LEARN THE METHOD'
      | 'GUIDED ANSWERING'
      | 'MODEL ANSWER'
      | 'IMPROVE MY ANSWER'
      | 'EXAMINER MODE'
      | 'POINT DEVELOPMENT'
      | 'PRACTICE MODE';
    studentAnswer?: string;
    markingGuide?: string;
    weakPoint?: string;
    images?: ImageUploadPayload[];
    curriculumSnippets: CurriculumSnippet[];
    verifiedTechniques?: VerifiedTechniqueSnippet[];
    educationUpdates?: EducationUpdatePromptSnippet[];
    examItemMappings?: ExamItemMappingSnippet[];
    availablePaperLabels?: string[];
    examItemIntent?: ItemLookupIntent;
    lastCurriculumSyncDate?: string;
    techniqueNotes?: string;
    useWebGrounding?: boolean;
    includeWhyGoodAnswer?: boolean;
  },
  signal?: AbortSignal
): Promise<AnsweringApiResponse> {
  return postJson<AnsweringApiResponse>('/api/answering', payload, signal);
}

// =========================================================================
// Uganda Education Intelligence & Curriculum Update System API Helpers
// =========================================================================

export interface EducationUpdateStatusResponse {
  sourcesMonitored: number;
  sources: Array<{
    id: string;
    name: string;
    organisation: string;
    url: string;
    sectionType: string;
    priority: 'primary' | 'secondary';
    notes: string;
  }>;
  scheduler: {
    running: boolean;
    lastRunAt: string | null;
    lastSuccessfulRunAt: string | null;
    mode: string;
    intervalHours: number;
    limitationNote: string;
  };
  lastResults: SourceCheckResult[];
}

export interface EducationUpdateCheckResponse {
  checkedAt: string;
  results: SourceCheckResult[];
  totalDiscovered: number;
  totalPdfs: number;
  succeeded: number;
  failed: number;
  newCandidates: DiscoveredDocumentCandidate[];
  scheduler: {
    mode: string;
    intervalHours: number;
    limitationNote: string;
  };
}

export interface AnalyzedEducationDocumentResponse {
  isDuplicate: boolean;
  message?: string;
  contentHash: string;
  title?: string;
  sourceOrganisation?: string;
  publicationDate?: string;
  curriculumVersion?: string;
  educationLevel?: 'Lower Secondary' | 'Upper Secondary' | 'Both Secondary Levels' | 'Primary' | 'General';
  subjects?: string[];
  topics?: string[];
  applicableAssessmentPeriod?: string;
  documentPurpose?: DocumentPurpose;
  changeType?: UpdateChangeType;
  extractedSummary?: string;
  changeSummary?: string;
  answeringMethodNotes?: string;
  affectsStudents?: boolean;
  isOcrUsed?: boolean;
  rawExcerpt?: string;
  suggestedVerificationStatus?: EducationVerificationStatus;
  conflictFlag?: boolean;
  conflictNote?: string;
}

export async function getEducationUpdateStatusApi(
  signal?: AbortSignal
): Promise<EducationUpdateStatusResponse> {
  const res = await fetch(resolveApiUrl('/api/education-updates/status'), { signal });
  if (!res.ok) {
    throw new ApiError(
      isStaticHost405(res.status) ? STATIC_HOST_405_MESSAGE : 'Could not load update monitor status.',
      res.status,
      false,
      isStaticHost405(res.status) ? 'STATIC_HOST_NO_BACKEND' : 'SERVER_ERROR'
    );
  }
  return (await res.json()) as EducationUpdateStatusResponse;
}

export function checkEducationUpdatesApi(
  knownUrls: string[],
  signal?: AbortSignal
): Promise<EducationUpdateCheckResponse> {
  return postJson<EducationUpdateCheckResponse>('/api/education-updates/check', { knownUrls }, signal);
}

export function analyzeEducationDocumentApi(
  payload: {
    sourceId?: string;
    sourceOrganisation?: string;
    sourceUrl?: string;
    documentUrl?: string;
    titleHint?: string;
    uploadedBase64?: string;
    uploadedMimeType?: 'application/pdf' | 'text/plain';
    rawText?: string;
    knownHashes?: string[];
    previousSummary?: string;
    isTeacherSupplementary?: boolean;
  },
  signal?: AbortSignal
): Promise<AnalyzedEducationDocumentResponse> {
  return postJson<AnalyzedEducationDocumentResponse>('/api/education-updates/analyze', payload, signal);
}

// =========================================================================
// Topic-to-Item & Item-to-Topic Exam Paper Extraction API Helper
// =========================================================================

export interface ExtractedExamItemDraft {
  itemNumber: string;
  sourcePage: string;
  questionText: string;
  mainTopic: string;
  subtopics: string[];
  competencies: string[];
  commandWords: string[];
  questionFormat: string;
  marks: number | null;
  expectedApproach: string;
}

export interface ExtractExamItemsResponse {
  detectedPaperTitle: string;
  extractionNote: string;
  items: ExtractedExamItemDraft[];
  modelUsed?: string;
}

export function extractExamItemsApi(
  payload: {
    subject: string;
    classLevel: string;
    examType: string;
    paper: string;
    year: number;
    sourceDocument: string;
    rawText?: string;
    documentBase64?: string;
    documentMimeType?: 'application/pdf';
    images?: ImageUploadPayload[];
  },
  signal?: AbortSignal
): Promise<ExtractExamItemsResponse> {
  return postJson<ExtractExamItemsResponse>('/api/exam-items/extract', payload, signal);
}

export interface ResearchAnalyzeResponse {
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
  modelUsed?: string;
  canAnalyzeWithManualNotes?: boolean;
}

export function callResearchAnalyzeApi(
  payload: {
    url: string;
    subject: string;
    educationLevel: 'Primary' | 'Lower Secondary' | 'Upper Secondary';
    classLevel: string;
    topic?: string;
    manualNotes?: string;
    manualTitle?: string;
  },
  signal?: AbortSignal
): Promise<ResearchAnalyzeResponse> {
  return postJson<ResearchAnalyzeResponse>('/api/research/analyze', payload, signal);
}



