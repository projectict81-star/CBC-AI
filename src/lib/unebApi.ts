import { ApiError, type ImageUploadPayload } from './api';
import type { ExamItemMappingSnippet } from '../shared/examItemIndex';
import type {
  CompleteExamGradeResult,
  CompleteExamPaper,
} from '../shared/examSimulatorTypes';
import type { ResearchedResourcePromptSnippet } from '../shared/educationalResources';
import { auth } from './firebase';

async function postUnebJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiError(
      'Please sign in with Google to use UNEB AI features and save your progress.',
      401,
      false,
      'AUTH_REQUIRED'
    );
  }
  try {
    const idToken = await user.getIdToken();
    const res = await fetch(url, {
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
          (res.status === 429
            ? 'The AI service is busy right now. Please wait a few seconds and retry.'
            : `Request failed (${res.status}).`),
        res.status,
        Boolean(data.retryable ?? (res.status >= 500 || res.status === 429)),
        data.errorKind || (res.status === 429 ? 'RATE_LIMIT' : 'SERVER_ERROR')
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new ApiError('Request cancelled. Your inputs and files are preserved.', 499, false, 'ABORTED');
    }
    throw new ApiError('Network unavailable. Check your connection or use saved offline items.', 0, true, 'NETWORK_ERROR');
  }
}

export interface UnebMasterAnalysis {
  extractedQuestion: string;
  unreadableWarnings: string[];
  subject: string;
  topic: string;
  subtopic: string;
  commandWord: string;
  marksAllocated: string;
  requiredApproach: string;
  stepByStepExplanation: string;
  finalExamAnswer: string;
  additionalExplanation: string;
  commonMistakes: string[];
  similarPracticeQuestion: string;
  attemptFeedback: string;
  sourceBasis: string;
}

export function callUnebMasterApi(
  payload: {
    mode: 'LEARN MODE' | 'EXAMINATION MODE' | 'PRACTICE MODE';
    classLevel: string;
    subjectHint: string;
    topicHint?: string;
    marksHint?: number | null;
    questionText: string;
    studentAttempt?: string;
    images?: ImageUploadPayload[];
    documentBase64?: string;
    documentMimeType?: 'application/pdf';
    documentName?: string;
    examItemMappings?: ExamItemMappingSnippet[];
    availablePaperLabels?: string[];
  },
  signal?: AbortSignal
): Promise<{ analysis: UnebMasterAnalysis; modelUsed?: string; cached?: boolean }> {
  return postUnebJson('/api/uneb-master', payload, signal);
}

export type GeneratedExamPaper = CompleteExamPaper;
export type GradedExamResult = CompleteExamGradeResult;

export function callExamSimGenerateApi(
  payload: {
    classLevel: string;
    educationLevel: string;
    subject: string;
    topic: string;
    examType: 'Full Paper' | 'Topic Exam';
    difficulty: 'Foundational' | 'Standard CBC' | 'Challenging';
    durationMinutes: number;
    itemCount: number;
    weakTopics?: string[];
    previousScenarios?: string[];
    researchedResources?: ResearchedResourcePromptSnippet[];
  },
  signal?: AbortSignal
): Promise<{ paper: CompleteExamPaper; modelUsed?: string }> {
  return postUnebJson('/api/exam-sim/generate', payload, signal);
}

export function callExamSimGradeApi(
  payload: {
    title: string;
    classLevel: string;
    subject: string;
    topic: string;
    items: Array<{
      itemNumber: string;
      section: string;
      scenarioTitle: string;
      scenarioText: string;
      supportMaterial?: string;
      topic: string;
      totalMarks: number;
      subquestions: Array<{
        label: string;
        prompt: string;
        commandWord: string;
        marks: number;
        expectedGuide: string;
        studentAnswer: string;
      }>;
    }>;
  },
  signal?: AbortSignal
): Promise<{ result: CompleteExamGradeResult; modelUsed?: string }> {
  return postUnebJson('/api/exam-sim/grade', payload, signal);
}

export function callFlashcardsGenerateApi(
  payload: {
    classLevel: string;
    subject: string;
    topic: string;
    sourceText: string;
    count: number;
  },
  signal?: AbortSignal
): Promise<{ cards: Array<{ front: string; back: string; hint: string }>; modelUsed?: string }> {
  return postUnebJson('/api/flashcards/generate', payload, signal);
}

export interface GeneratedStudyPlan {
  title: string;
  strategyNote: string;
  sessions: Array<{
    day: string;
    subject: string;
    topic: string;
    durationMinutes: number;
    activity: string;
    priority: 'High' | 'Medium' | 'Low';
  }>;
}

export function callStudyPlanGenerateApi(
  payload: {
    classLevel: string;
    examDate: string;
    dailyHours: number;
    subjects: string[];
    weakSubjects: string[];
    recentWeakTopics: string[];
  },
  signal?: AbortSignal
): Promise<{ plan: GeneratedStudyPlan; modelUsed?: string }> {
  return postUnebJson('/api/study-plan/generate', payload, signal);
}

export interface TeachingBoardLesson {
  title: string;
  learningOutcome: string;
  steps: Array<{
    stepNumber: number;
    heading: string;
    boardText: string;
    formulaOrKeyRule: string;
    teacherExplanation: string;
  }>;
  diagram: {
    title: string;
    layout: 'horizontal' | 'cycle' | 'comparison';
    nodes: Array<{
      label: string;
      detail: string;
      connectorLabel: string;
    }>;
  };
  workedExample: {
    problem: string;
    workingSteps: string[];
    finalAnswer: string;
  };
  quickCheck: {
    question: string;
    answerHint: string;
  };
}

export function callTeachingBoardApi(
  payload: {
    classLevel: string;
    subject: string;
    topic: string;
    goal?: string;
  },
  signal?: AbortSignal
): Promise<{ lesson: TeachingBoardLesson; modelUsed?: string; cached?: boolean }> {
  return postUnebJson('/api/teaching-board', payload, signal);
}

export function callProjectAssistantApi(
  payload: {
    classLevel: string;
    subject: string;
    stage:
      | 'Project Instructions'
      | 'Problem & Objectives'
      | 'Action Plan'
      | 'Data Collection'
      | 'Analysis & Findings Guide'
      | 'Report Structure'
      | 'Rubric Review';
    projectTitle: string;
    communityContext: string;
    studentDraft: string;
  },
  signal?: AbortSignal
): Promise<{ text: string; modelUsed?: string }> {
  return postUnebJson('/api/project-assistant', payload, signal);
}

export function callAoiCoachApi(
  payload: {
    action: 'generate' | 'evaluate';
    classLevel: string;
    subjects: string[];
    theme: string;
    scenarioText?: string;
    studentResponse?: string;
  },
  signal?: AbortSignal
): Promise<{ text: string; modelUsed?: string }> {
  return postUnebJson('/api/aoi-coach', payload, signal);
}
