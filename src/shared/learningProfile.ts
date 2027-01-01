/**
 * Shared per-student Learning Profile model and adaptive teacher helpers.
 * Tracks studied topics, mastery status, mistakes, and practice counts so the
 * Interactive AI Teacher and UNEB Exam Simulator adapt to each learner.
 */

export type TopicMasteryStatus = 'studied' | 'understood' | 'needs_support';

export interface TopicMasteryRecord {
  subject: string;
  classLevel: string;
  topic: string;
  status: TopicMasteryStatus;
  correctCount: number;
  incorrectCount: number;
  lastMistakeNote?: string;
  lastPracticedAt: string;
}

export interface StudentLearningProfile {
  userId: string;
  classLevel: string;
  subjectsStudied: string[];
  topicsUnderstood: string[];
  topicsNeedingHelp: string[];
  recentMistakes: string[];
  topicStats: TopicMasteryRecord[];
  totalCorrect: number;
  totalIncorrect: number;
  sessionsCount: number;
  lastSubject?: string;
  lastTopic?: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface TeacherSignal {
  detectedOutcome: 'understood' | 'needs_support' | 'mistake' | 'neutral';
  topicTag?: string;
  mistakeSummary?: string;
  suggestedExamTopic?: string;
  checkQuestionAsked?: boolean;
}

export function createEmptyLearningProfile(
  userId: string,
  classLevel = 'S1'
): StudentLearningProfile {
  const now = new Date().toISOString();
  return {
    userId,
    classLevel,
    subjectsStudied: [],
    topicsUnderstood: [],
    topicsNeedingHelp: [],
    recentMistakes: [],
    topicStats: [],
    totalCorrect: 0,
    totalIncorrect: 0,
    sessionsCount: 0,
    updatedAt: now,
    createdAt: now,
  };
}

function normalizeTag(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function uniqueCapped(items: string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = normalizeTag(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean.slice(0, 140));
    if (out.length >= max) break;
  }
  return out;
}

export function makeTopicLabel(subject: string, topic: string): string {
  const s = normalizeTag(subject);
  const t = normalizeTag(topic);
  if (!t) return s;
  if (!s) return t;
  return `${s}: ${t}`;
}

export interface LearningInteractionUpdate {
  classLevel: string;
  subject: string;
  topic: string;
  outcome: 'understood' | 'needs_support' | 'mistake' | 'neutral';
  mistakeNote?: string;
  incrementSession?: boolean;
  correctDelta?: number;
  incorrectDelta?: number;
}

/**
 * Pure reducer that returns an updated, size-bounded StudentLearningProfile.
 */
export function applyLearningInteraction(
  current: StudentLearningProfile | null,
  userId: string,
  update: LearningInteractionUpdate
): StudentLearningProfile {
  const base = current ?? createEmptyLearningProfile(userId, update.classLevel);
  const now = new Date().toISOString();
  const subject = normalizeTag(update.subject || base.lastSubject || 'General').slice(0, 80);
  const topic = normalizeTag(update.topic || base.lastTopic || '').slice(0, 120);
  const classLevel = normalizeTag(update.classLevel || base.classLevel || 'S1').slice(0, 20);

  const label = topic ? makeTopicLabel(subject, topic) : '';
  const correctDelta =
    typeof update.correctDelta === 'number'
      ? Math.max(0, Math.min(20, Math.round(update.correctDelta)))
      : update.outcome === 'understood'
        ? 1
        : 0;
  const incorrectDelta =
    typeof update.incorrectDelta === 'number'
      ? Math.max(0, Math.min(20, Math.round(update.incorrectDelta)))
      : update.outcome === 'mistake' || update.outcome === 'needs_support'
        ? 1
        : 0;

  let nextStats = [...(base.topicStats || [])];
  if (topic) {
    const idx = nextStats.findIndex(
      (r) => r.subject.toLowerCase() === subject.toLowerCase() && r.topic.toLowerCase() === topic.toLowerCase()
    );
    const existing: TopicMasteryRecord =
      idx >= 0
        ? { ...nextStats[idx] }
        : {
            subject,
            classLevel,
            topic,
            status: 'studied',
            correctCount: 0,
            incorrectCount: 0,
            lastPracticedAt: now,
          };
    existing.classLevel = classLevel;
    existing.correctCount = Math.min(999, existing.correctCount + correctDelta);
    existing.incorrectCount = Math.min(999, existing.incorrectCount + incorrectDelta);
    existing.lastPracticedAt = now;
    if (update.mistakeNote && update.mistakeNote.trim()) {
      existing.lastMistakeNote = update.mistakeNote.trim().slice(0, 240);
    }

    if (update.outcome === 'understood') {
      existing.status = existing.incorrectCount > existing.correctCount ? 'needs_support' : 'understood';
    } else if (update.outcome === 'mistake' || update.outcome === 'needs_support') {
      existing.status = 'needs_support';
    } else if (existing.status === 'studied') {
      existing.status = 'studied';
    }

    if (idx >= 0) {
      nextStats.splice(idx, 1);
    }
    nextStats = [existing, ...nextStats].slice(0, 35);
  }

  let topicsUnderstood = [...(base.topicsUnderstood || [])];
  let topicsNeedingHelp = [...(base.topicsNeedingHelp || [])];
  if (label) {
    if (update.outcome === 'understood') {
      topicsUnderstood = uniqueCapped([label, ...topicsUnderstood], 30);
      topicsNeedingHelp = topicsNeedingHelp.filter((x) => x.toLowerCase() !== label.toLowerCase());
    } else if (update.outcome === 'mistake' || update.outcome === 'needs_support') {
      topicsNeedingHelp = uniqueCapped([label, ...topicsNeedingHelp], 30);
    }
  }

  let recentMistakes = [...(base.recentMistakes || [])];
  if (update.mistakeNote && update.mistakeNote.trim()) {
    const entry = topic
      ? `${subject} (${topic}): ${update.mistakeNote.trim()}`
      : `${subject}: ${update.mistakeNote.trim()}`;
    recentMistakes = uniqueCapped([entry.slice(0, 220), ...recentMistakes], 20);
  }

  return {
    userId,
    classLevel,
    subjectsStudied: uniqueCapped([subject, ...(base.subjectsStudied || [])], 20),
    topicsUnderstood,
    topicsNeedingHelp,
    recentMistakes,
    topicStats: nextStats,
    totalCorrect: Math.min(99999, (base.totalCorrect || 0) + correctDelta),
    totalIncorrect: Math.min(99999, (base.totalIncorrect || 0) + incorrectDelta),
    sessionsCount: Math.min(99999, (base.sessionsCount || 0) + (update.incrementSession ? 1 : 0)),
    lastSubject: subject,
    lastTopic: topic || base.lastTopic,
    createdAt: base.createdAt || now,
    updatedAt: now,
  };
}

/**
 * Formats a concise, privacy-safe summary of the student's learning profile
 * to ground the Interactive AI Teacher prompt.
 */
export function buildStudentProfilePromptBlock(
  profile: Partial<StudentLearningProfile> | null | undefined,
  currentSubject: string
): string {
  if (!profile) return '';
  const understood = (profile.topicsUnderstood || []).slice(0, 8);
  const needsHelp = (profile.topicsNeedingHelp || []).slice(0, 8);
  const mistakes = (profile.recentMistakes || []).slice(0, 6);
  const subjectStats = (profile.topicStats || [])
    .filter((s) => s.subject.toLowerCase() === currentSubject.toLowerCase())
    .slice(0, 6);

  if (!understood.length && !needsHelp.length && !mistakes.length && !subjectStats.length) {
    return '';
  }

  const lines: string[] = [
    `STUDENT LEARNING PROFILE (use quietly to adapt difficulty, pacing, and examples — do NOT sound robotic or recite database fields verbatim):`,
    `- Class level recorded: ${profile.classLevel || 'Not yet set'} | Practice record: ${profile.totalCorrect ?? 0} correct, ${profile.totalIncorrect ?? 0} needing correction`,
  ];
  if (understood.length > 0) {
    lines.push(`- Topics previously understood: ${understood.join('; ')}`);
  }
  if (needsHelp.length > 0) {
    lines.push(`- Topics needing extra explanation / reinforcement: ${needsHelp.join('; ')}`);
  }
  if (mistakes.length > 0) {
    lines.push(`- Recent mistakes to watch for and address gently: ${mistakes.join(' | ')}`);
  }
  if (subjectStats.length > 0) {
    lines.push(
      `- ${currentSubject} mastery snapshot: ${subjectStats
        .map((s) => `${s.topic} (${s.status}, ${s.correctCount} ok / ${s.incorrectCount} missed)`)
        .join('; ')}`
    );
  }
  return lines.join('\n');
}

/**
 * Extract weak topic labels scoped to a subject (for Exam Simulator quick focus).
 */
export function getWeakTopicsForSubject(
  profile: StudentLearningProfile | null | undefined,
  subject: string
): string[] {
  if (!profile) return [];
  const subjLower = subject.trim().toLowerCase();
  const fromStats = (profile.topicStats || [])
    .filter((s) => s.status === 'needs_support' && s.subject.toLowerCase() === subjLower)
    .map((s) => s.topic);
  const fromFlat = (profile.topicsNeedingHelp || [])
    .filter((entry) => entry.toLowerCase().startsWith(`${subjLower}:`))
    .map((entry) => entry.slice(entry.indexOf(':') + 1).trim());
  return uniqueCapped([...fromStats, ...fromFlat], 10);
}

/**
 * Lightweight client/server extraction of the hidden `<!--TEACHER_META:{...}-->`
 * marker emitted by `/api/tutor` so the UI stays clean and zero extra AI calls are needed.
 */
export function extractTeacherSignal(rawText: string): {
  cleanText: string;
  signal: TeacherSignal | null;
} {
  const regex = /<!--TEACHER_META:(\{[\s\S]*?\})-->/i;
  const match = rawText.match(regex);
  if (!match) {
    return { cleanText: rawText.trim(), signal: null };
  }
  const cleanText = rawText.replace(regex, '').trim();
  try {
    const parsed = JSON.parse(match[1]) as Record<string, unknown>;
    const allowed = ['understood', 'needs_support', 'mistake', 'neutral'];
    const rawOutcome = String(parsed.detectedOutcome || 'neutral');
    const detectedOutcome = (
      allowed.includes(rawOutcome) ? rawOutcome : 'neutral'
    ) as TeacherSignal['detectedOutcome'];
    return {
      cleanText,
      signal: {
        detectedOutcome,
        topicTag: typeof parsed.topicTag === 'string' ? parsed.topicTag.slice(0, 120) : undefined,
        mistakeSummary:
          typeof parsed.mistakeSummary === 'string' ? parsed.mistakeSummary.slice(0, 220) : undefined,
        suggestedExamTopic:
          typeof parsed.suggestedExamTopic === 'string'
            ? parsed.suggestedExamTopic.slice(0, 120)
            : undefined,
        checkQuestionAsked: Boolean(parsed.checkQuestionAsked),
      },
    };
  } catch {
    return { cleanText, signal: null };
  }
}
