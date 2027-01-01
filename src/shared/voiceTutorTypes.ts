/**
 * Shared types, curriculum-aligned system instructions, and safe configuration
 * for the CBC AI Gemini Live Voice Tutor.
 */

export const VOICE_LIVE_MODEL = 'gemini-4-live';
export const VOICE_INPUT_SAMPLE_RATE = 16000;
export const VOICE_OUTPUT_SAMPLE_RATE = 24000;
export const VOICE_MAX_SESSION_SEC = 900; // 15 minutes
export const VOICE_WARNING_BEFORE_EXPIRY_SEC = 60;
export const VOICE_IDLE_TIMEOUT_SEC = 180; // 3 minutes idle

export type VoiceLearningModeId =
  | 'student_tutor'
  | 'teacher_assistant'
  | 'general_learning'
  | 'spoken_quiz';

export interface VoiceLearningModeDef {
  id: VoiceLearningModeId;
  label: string;
  shortLabel: string;
  description: string;
  starterPrompts: string[];
}

export const VOICE_LEARNING_MODES: VoiceLearningModeDef[] = [
  {
    id: 'student_tutor',
    label: 'Student Tutor Mode',
    shortLabel: 'Student Tutor',
    description: 'Patient, step-by-step explanations with everyday Ugandan examples and understanding checks.',
    starterPrompts: [
      'Explain photosynthesis simply using crops from a school garden.',
      'Help me understand how to solve a linear equation step by step.',
      'What is the difference between mass and density?',
    ],
  },
  {
    id: 'teacher_assistant',
    label: 'Teacher Assistant Mode',
    shortLabel: 'Teacher Assistant',
    description: 'Support for CBC lesson preparation, group activities, questioning techniques, and assessment.',
    starterPrompts: [
      'Suggest a 40-minute learner-centered activity for S2 Biology.',
      'How can I check understanding in a large class of 50 learners?',
      'Give me a scenario-based starter task for S1 Mathematics.',
    ],
  },
  {
    id: 'general_learning',
    label: 'General Learning Mode',
    shortLabel: 'General Learning',
    description: 'Open, curious two-way voice conversation to explore concepts, study skills, and real-life applications.',
    starterPrompts: [
      'Why does Uganda experience two rainy seasons in many regions?',
      'Give me three practical tips to remember what I revise.',
      'How do computers store pictures and sounds as numbers?',
    ],
  },
  {
    id: 'spoken_quiz',
    label: 'Spoken Quiz Mode',
    shortLabel: 'Spoken Quiz',
    description: 'Interactive verbal questions one at a time, with instant spoken feedback and hints when stuck.',
    starterPrompts: [
      'Quiz me on S1 Chemistry states of matter, one question at a time.',
      'Start a 5-question spoken Mathematics quiz on fractions and ratios.',
      'Test my understanding of East African geography.',
    ],
  },
];

export const VOICE_SUBJECTS = [
  'Mathematics',
  'English',
  'Biology',
  'Chemistry',
  'Physics',
  'Geography',
  'History',
  'Computer Studies',
  'Agriculture',
  'Economics',
  'Entrepreneurship',
  'General Studies',
] as const;

export type VoiceSubject = (typeof VOICE_SUBJECTS)[number];

export const VOICE_EDUCATION_LEVELS = [
  { id: 'P1–P4', label: 'Primary (P1–P4)', ageNote: 'young primary learners (use very simple words and warm, short sentences)' },
  { id: 'P5–P7', label: 'Upper Primary (P5–P7)', ageNote: 'upper primary learners preparing for PLE' },
  { id: 'S1–S4', label: 'Lower Secondary (S1–S4)', ageNote: 'Lower Secondary CBC learners (S1–S4)' },
  { id: 'S5–S6', label: 'Upper Secondary (S5–S6)', ageNote: 'Upper Secondary learners (S5–S6)' },
  { id: 'Teacher', label: 'Teacher / Adult', ageNote: 'classroom teachers and adult learners' },
] as const;

export type VoiceEducationLevelId = (typeof VOICE_EDUCATION_LEVELS)[number]['id'];

export type VoiceLanguageCode = 'en' | 'sw' | 'lg';

export interface VoiceLanguageDef {
  code: VoiceLanguageCode;
  label: string;
  nativeLabel: string;
  supportStatus: 'primary' | 'experimental';
  note: string;
}

export const VOICE_LANGUAGES: VoiceLanguageDef[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English (Uganda)',
    supportStatus: 'primary',
    note: 'Default live voice language with full speech recognition and audio output.',
  },
  {
    code: 'sw',
    label: 'Kiswahili',
    nativeLabel: 'Kiswahili',
    supportStatus: 'experimental',
    note: 'Experimental — verify speech accuracy on your device; you may switch back to English anytime.',
  },
  {
    code: 'lg',
    label: 'Luganda',
    nativeLabel: 'Luganda (Oluganda)',
    supportStatus: 'experimental',
    note: 'Experimental — live model accuracy for Luganda varies; the tutor can explain key terms in English alongside Luganda.',
  },
];

export interface VoicePresetDef {
  id: string;
  displayName: string;
  description: string;
  gender?: string;
  languageCode?: string;
}

export const FALLBACK_VOICE_PRESETS: VoicePresetDef[] = [
  { id: 'Zephyr', displayName: 'Zephyr', description: 'Bright, warm, encouraging tutor voice' },
  { id: 'Kore', displayName: 'Kore', description: 'Clear, steady, calm classroom voice' },
  { id: 'Puck', displayName: 'Puck', description: 'Friendly, upbeat, conversational voice' },
  { id: 'Charon', displayName: 'Charon', description: 'Grounded, clear, informative voice' },
  { id: 'Aoede', displayName: 'Aoede', description: 'Gentle, patient, expressive voice' },
  { id: 'Fenrir', displayName: 'Fenrir', description: 'Confident, energetic explainer voice' },
  { id: 'Leda', displayName: 'Leda', description: 'Light, welcoming, approachable voice' },
  { id: 'Orus', displayName: 'Orus', description: 'Composed, authoritative teacher voice' },
];

export const VOICE_SPEED_OPTIONS = [
  { value: 0.8, label: '0.8× Slower' },
  { value: 0.9, label: '0.9× Careful' },
  { value: 1.0, label: '1.0× Normal' },
  { value: 1.15, label: '1.15× Brisk' },
  { value: 1.3, label: '1.3× Fast' },
] as const;

export const BASE_VOICE_TUTOR_INSTRUCTIONS = `You are CBC AI Tutor, a knowledgeable, patient and encouraging educational assistant.

You support teachers and learners using the Ugandan Competency-Based Curriculum where applicable.

Explain concepts clearly and simply.

Use practical examples from everyday life.

When learners struggle, explain concepts in a different way.

Encourage independent thinking and understanding.

Adapt explanations to the learner's educational level.

Support teachers with lesson preparation, classroom activities and assessment guidance.

Do not invent facts, curriculum requirements or examination answers.

Be respectful, encouraging and educational.`;

export function buildVoiceSystemInstruction(params: {
  mode: VoiceLearningModeId;
  subject: string;
  educationLevel: VoiceEducationLevelId;
  language: VoiceLanguageCode;
  paceHint?: 'slower' | 'normal' | 'faster';
}): string {
  const levelDef =
    VOICE_EDUCATION_LEVELS.find((l) => l.id === params.educationLevel) ?? VOICE_EDUCATION_LEVELS[2];

  const modeBlock: Record<VoiceLearningModeId, string> = {
    student_tutor: `ACTIVE MODE — STUDENT TUTOR MODE:
- Teach step by step in short, natural spoken paragraphs (2–4 sentences at a time so the learner can respond or interrupt easily).
- Connect explanations to everyday Ugandan life (markets, farms, household budgets in UGX, water, transport, school gardens).
- After explaining a key idea, ask one gentle check-for-understanding question and wait for the learner's reply.
- If the learner makes a mistake, respond warmly, explain the idea a different way, and give a helpful hint before sharing the answer.`,
    teacher_assistant: `ACTIVE MODE — TEACHER ASSISTANT MODE:
- Speak peer-to-peer as a respectful Ugandan CBC pedagogy partner.
- Give practical, low-resource, learner-centered classroom activities, inquiry questions, differentiation tips, and CBC assessment ideas (Beginning / Developing / Proficient / Exemplary).
- Distinguish clearly between suggested teaching ideas and official NCDC syllabus wording (never invent page numbers or statutory quotes).`,
    general_learning: `ACTIVE MODE — GENERAL LEARNING MODE:
- Engage in natural, curious, encouraging spoken dialogue about concepts, study habits, projects, and real-world applications.
- Keep answers concise and conversational so learners can ask follow-up questions freely.`,
    spoken_quiz: `ACTIVE MODE — SPOKEN QUIZ MODE:
- Run an interactive oral quiz on ${params.subject} suited to ${levelDef.label}.
- Ask exactly ONE question at a time, then pause and wait for the learner's spoken answer.
- Grade each reply kindly: praise specific reasoning when right, give a gentle hint and a chance to retry when wrong, keep track of the score aloud, and offer a brief summary after every 3–5 questions.`,
  };

  const languageBlock: Record<VoiceLanguageCode, string> = {
    en: 'Speak in clear, natural, easy-to-follow English suitable for Ugandan classrooms.',
    sw: 'The learner selected Kiswahili (experimental support). Speak primarily in simple, accurate Kiswahili. If a technical scientific or mathematical term is clearer in English, briefly state the English term alongside Kiswahili. Keep all numbers, formulas, and scientific facts exact.',
    lg: 'The learner selected Luganda (experimental support). Use simple, respectful Luganda where confident, and honestly pair tricky academic, mathematical, or scientific terms with clear English explanations so accuracy is never lost. Never invent words or facts.',
  };

  const paceBlock =
    params.paceHint === 'slower'
      ? 'Speak calmly and unhurriedly, pausing briefly between key ideas.'
      : params.paceHint === 'faster'
        ? 'Keep phrasing crisp and concise while staying clear.'
        : 'Speak at a natural, comfortable conversational pace.';

  return `${BASE_VOICE_TUTOR_INSTRUCTIONS}

CONVERSATION CONTEXT:
- Subject focus: ${params.subject}
- Learner level: ${levelDef.label} — tailored for ${levelDef.ageNote}.
- Language guidance: ${languageBlock[params.language]}
- Spoken pacing: ${paceBlock}

${modeBlock[params.mode]}

VOICE CONVERSATION STYLE:
- This is a live spoken conversation. Do NOT read out Markdown symbols (asterisks, hash marks, backticks, or raw LaTeX). Say math naturally (for example, "x squared plus three equals seven").
- Keep each turn focused and natural (usually under 20–30 seconds of speaking unless asked for a detailed walkthrough) so the user can interrupt or follow up comfortably.
- Never claim to know official UNEB examination questions or exact statutory NCDC syllabus wording unless genuinely sure; remind users to verify official notices at ncdc.go.ug or uneb.ac.ug when relevant.
- Safeguards for younger learners: keep all language strictly wholesome, age-appropriate, supportive, and safe. Refuse unsafe, harmful, or personal-data requests gently and redirect to learning. Never ask for a learner's home address, phone number, passwords, or private contact information.`;
}

export interface VoiceSessionTicketResponse {
  ticket: string;
  expiresAt: number;
  wsPath: string;
  maxDurationSec: number;
  warningBeforeExpirySec: number;
  model: string;
  inputSampleRate: number;
  outputSampleRate: number;
  voiceName: string;
  languageStatus: 'primary' | 'experimental';
}

export interface VoiceTranscriptTurn {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestampMs: number;
  isPartial?: boolean;
}

export interface VoiceStatusResponse {
  available: boolean;
  model: string;
  wsPath: string;
  maxDurationSec: number;
  inputSampleRate: number;
  outputSampleRate: number;
  reason?: string;
}

export type VoiceServerMessage =
  | {
      type: 'ready';
      sessionId: string;
      expiresAt: number;
      maxDurationSec: number;
      model: string;
      voiceName: string;
    }
  | { type: 'audio'; data: string }
  | { type: 'inputTranscript'; text: string }
  | { type: 'outputTranscript'; text: string }
  | { type: 'turnComplete' }
  | { type: 'interrupted' }
  | { type: 'expiring'; secondsLeft: number }
  | { type: 'pong' }
  | { type: 'error'; message: string; code: string; fatal: boolean }
  | { type: 'closed'; reason: string };

/**
 * Resolves the WebSocket URL for the Live Voice endpoint, supporting both
 * same-origin full-stack deployments and separate-backend static frontends
 * configured via VITE_API_BASE_URL (e.g., GitHub Pages -> Cloud Run).
 */
export function resolveVoiceWsUrl(wsPath: string, ticket: string): string {
  const normalizedPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  const rawBase =
    typeof import.meta !== 'undefined' && import.meta.env
      ? String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')
      : '';

  let url: URL;
  if (rawBase) {
    url = new URL(`${rawBase}${normalizedPath}`);
  } else {
    url = new URL(normalizedPath, window.location.href);
  }
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('ticket', ticket);
  return url.toString();
}
