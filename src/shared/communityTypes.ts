export type CommunityRole = 'student' | 'teacher' | 'admin';

export type CommunityTab = 'chat' | 'messages' | 'leaderboard' | 'feed' | 'profiles';

export type XpActivityType =
  | 'learning_activity'
  | 'lesson_plan'
  | 'scheme_of_work'
  | 'assessment_questions'
  | 'quiz_completed'
  | 'daily_goal'
  | 'helpful_contribution'
  | 'helpful_recognition';

export type CommunityLevelName =
  | 'Beginner'
  | 'Explorer'
  | 'Active Learner'
  | 'Contributor'
  | 'Scholar'
  | 'Expert'
  | 'CBC Champion';

export type ActivityPostType =
  | 'achievement'
  | 'level_up'
  | 'discussion'
  | 'resource'
  | 'announcement';

export type NotificationType =
  | 'reply'
  | 'reaction'
  | 'direct_message'
  | 'achievement'
  | 'level_up'
  | 'leaderboard'
  | 'announcement'
  | 'moderation';

export interface CommunityRoomDef {
  id: string;
  name: string;
  description: string;
  category: string;
  sortOrder: number;
  isLocked?: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  criteriaLabel: string;
  icon: 'footprints' | 'flame' | 'message' | 'award' | 'clipboard' | 'crown';
  color: string;
  minXP?: number;
  minActivities?: number;
  minContributions?: number;
  minQuizzes?: number;
  minLessonPlans?: number;
}

export interface XpRuleConfig {
  points: Record<XpActivityType, number>;
  dailyCaps: Record<XpActivityType, number>;
  totalDailyCap: number;
  weeklyResetLabel: string;
  leaderboardEnabled: boolean;
  allowPublicProfiles: boolean;
  guidelinesSummary: string;
}

export interface NotificationPrefs {
  replies: boolean;
  reactions: boolean;
  achievements: boolean;
  leaderboard: boolean;
  announcements: boolean;
  moderation: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  replies: true,
  reactions: true,
  achievements: true,
  leaderboard: true,
  announcements: true,
  moderation: true,
};

export const DEFAULT_COMMUNITY_ROOMS: CommunityRoomDef[] = [
  {
    id: 'general-discussion',
    name: 'General Discussion',
    description: 'Welcome space for updates, study tips, and respectful Uganda CBC conversations.',
    category: 'Community',
    sortOrder: 1,
  },
  {
    id: 'cbc-teachers',
    name: 'CBC Teachers Community',
    description: 'Collaborate on competence-based pedagogy, classroom delivery, and AoI facilitation.',
    category: 'Teachers',
    sortOrder: 2,
  },
  {
    id: 'students-learning',
    name: "Students' Learning Community",
    description: 'Peer encouragement, revision groups, and study habits for P1–S6 learners.',
    category: 'Students',
    sortOrder: 3,
  },
  {
    id: 'lesson-planning',
    name: 'Lesson Planning',
    description: 'Share schemes of work, lesson structures, and practical learner activities.',
    category: 'Teachers',
    sortOrder: 4,
  },
  {
    id: 'assessment-exam',
    name: 'Assessment and Examination',
    description: 'Discuss UNEB item formats, command words, scoring rubrics, and revision strategy.',
    category: 'Exams',
    sortOrder: 5,
  },
  {
    id: 'math-sciences',
    name: 'Mathematics and Sciences',
    description: 'Work through Mathematics, Physics, Chemistry, Biology, and practical concepts.',
    category: 'Subjects',
    sortOrder: 6,
  },
  {
    id: 'languages-humanities',
    name: 'Languages and Humanities',
    description: 'English, Luganda, Kiswahili, History, Geography, CRE/IRE, and Literature.',
    category: 'Subjects',
    sortOrder: 7,
  },
  {
    id: 'technology-ai',
    name: 'Technology and AI',
    description: 'ICT skills, digital literacy, and using educational AI responsibly.',
    category: 'Technology',
    sortOrder: 8,
  },
  {
    id: 'questions-answers',
    name: 'Questions and Answers',
    description: 'Ask a focused topic question and get step-by-step guidance from peers and teachers.',
    category: 'Help',
    sortOrder: 9,
  },
];

export const DEFAULT_ROOM_IDS = DEFAULT_COMMUNITY_ROOMS.map((r) => r.id);

export const COMMUNITY_LEVELS: Array<{
  name: CommunityLevelName;
  minXP: number;
  maxXP: number | null;
  tagline: string;
}> = [
  { name: 'Beginner', minXP: 0, maxXP: 99, tagline: 'Starting your CBC journey' },
  { name: 'Explorer', minXP: 100, maxXP: 249, tagline: 'Building steady revision habits' },
  { name: 'Active Learner', minXP: 250, maxXP: 499, tagline: 'Consistent practice every week' },
  { name: 'Contributor', minXP: 500, maxXP: 899, tagline: 'Helping classmates and peers grow' },
  { name: 'Scholar', minXP: 900, maxXP: 1499, tagline: 'Strong mastery across topics' },
  { name: 'Expert', minXP: 1500, maxXP: 2499, tagline: 'Leading thoughtful academic study' },
  { name: 'CBC Champion', minXP: 2500, maxXP: null, tagline: 'Top community mentor and learner' },
];

export const DEFAULT_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-steps',
    title: 'First Steps',
    description: 'Joined the CBC AI community and earned your first learning XP.',
    criteriaLabel: 'Reach 10 XP',
    icon: 'footprints',
    color: 'emerald',
    minXP: 10,
  },
  {
    id: 'consistent-learner',
    title: 'Consistent Learner',
    description: 'Completed multiple educational activities with steady dedication.',
    criteriaLabel: 'Complete 5 activities',
    icon: 'flame',
    color: 'amber',
    minActivities: 5,
  },
  {
    id: 'knowledge-sharer',
    title: 'Knowledge Sharer',
    description: 'Contributed helpful messages, explanations, or shared resources.',
    criteriaLabel: 'Share 5 community contributions',
    icon: 'message',
    color: 'sky',
    minContributions: 5,
  },
  {
    id: 'quiz-master',
    title: 'Quiz Master',
    description: 'Finished timed exams or marked quizzes to sharpen UNEB readiness.',
    criteriaLabel: 'Complete 3 quizzes/exams',
    icon: 'award',
    color: 'indigo',
    minQuizzes: 3,
  },
  {
    id: 'lesson-planner',
    title: 'Lesson Planner',
    description: 'Prepared structured CBC lesson plans, schemes, or assessments.',
    criteriaLabel: 'Create 3 teacher resources',
    icon: 'clipboard',
    color: 'teal',
    minLessonPlans: 3,
  },
  {
    id: 'community-champion',
    title: 'Community Champion',
    description: 'Reached Scholar standing through positive learning and collaboration.',
    criteriaLabel: 'Reach 900 XP',
    icon: 'crown',
    color: 'rose',
    minXP: 900,
  },
];

export const XP_ACTIVITY_LABELS: Record<XpActivityType, string> = {
  learning_activity: 'Complete a learning activity',
  lesson_plan: 'Generate a lesson plan',
  scheme_of_work: 'Generate a scheme of work',
  assessment_questions: 'Generate assessment questions',
  quiz_completed: 'Complete a quiz / exam paper',
  daily_goal: 'Reach a daily learning goal',
  helpful_contribution: 'Helpful community contribution',
  helpful_recognition: 'Helpful recognition from a peer',
};

export const DEFAULT_COMMUNITY_CONFIG: XpRuleConfig = {
  points: {
    learning_activity: 10,
    lesson_plan: 5,
    scheme_of_work: 5,
    assessment_questions: 5,
    quiz_completed: 15,
    daily_goal: 10,
    helpful_contribution: 5,
    helpful_recognition: 3,
  },
  dailyCaps: {
    learning_activity: 40,
    lesson_plan: 25,
    scheme_of_work: 20,
    assessment_questions: 25,
    quiz_completed: 45,
    daily_goal: 10,
    helpful_contribution: 25,
    helpful_recognition: 15,
  },
  totalDailyCap: 150,
  weeklyResetLabel: 'Mondays (EAT)',
  leaderboardEnabled: true,
  allowPublicProfiles: true,
  guidelinesSummary:
    'Be respectful, stay focused on learning, never share personal phone numbers/emails or exam leaks, and report harmful content so moderators can help.',
};

export const COMMUNITY_EMOJIS = [
  '👍', '👏', '🎉', '💡', '📚', '✏️', '✅', '🙏', '🔥', '⭐', '🤔', '💯', '🧠', '🎯', '🤝', '❤️',
];

export const COMMUNITY_GUIDELINES: string[] = [
  'Respect every learner, teacher, and school community member.',
  'Keep discussions constructive and focused on Uganda CBC & UNEB learning.',
  'Never share private personal information (emails, phone numbers, home addresses, or private grades).',
  'No spam, flooding, offensive language, harassment, or cheating/exam-leak sharing.',
  'Private direct messages are disabled by default to protect students.',
  'Use the Report button on any harmful message or post so moderators can review it promptly.',
];

export function computeLevelFromXP(xp: number): {
  level: CommunityLevelName;
  minXP: number;
  maxXP: number | null;
  progressPct: number;
  nextLevelName: CommunityLevelName | null;
  xpToNext: number;
  tagline: string;
} {
  const safeXP = Math.max(0, Math.floor(Number(xp) || 0));
  let idx = 0;
  for (let i = 0; i < COMMUNITY_LEVELS.length; i += 1) {
    if (safeXP >= COMMUNITY_LEVELS[i].minXP) idx = i;
  }
  const current = COMMUNITY_LEVELS[idx];
  const next = COMMUNITY_LEVELS[idx + 1] || null;
  if (!next) {
    return {
      level: current.name,
      minXP: current.minXP,
      maxXP: null,
      progressPct: 100,
      nextLevelName: null,
      xpToNext: 0,
      tagline: current.tagline,
    };
  }
  const span = Math.max(1, next.minXP - current.minXP);
  const progressPct = Math.min(100, Math.max(0, Math.round(((safeXP - current.minXP) / span) * 100)));
  return {
    level: current.name,
    minXP: current.minXP,
    maxXP: current.maxXP,
    progressPct,
    nextLevelName: next.name,
    xpToNext: Math.max(0, next.minXP - safeXP),
    tagline: current.tagline,
  };
}

export function getUtcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getUtcMonthKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export function getUtcWeekKey(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeUnlockedBadgeIds(stats: {
  totalXP: number;
  activitiesCompleted: number;
  contributionCount: number;
  quizzesCompleted: number;
  lessonPlansCount: number;
}): string[] {
  const earned: string[] = [];
  for (const badge of DEFAULT_ACHIEVEMENTS) {
    const okXP = badge.minXP === undefined || stats.totalXP >= badge.minXP;
    const okAct = badge.minActivities === undefined || stats.activitiesCompleted >= badge.minActivities;
    const okContrib =
      badge.minContributions === undefined || stats.contributionCount >= badge.minContributions;
    const okQuiz = badge.minQuizzes === undefined || stats.quizzesCompleted >= badge.minQuizzes;
    const okPlan = badge.minLessonPlans === undefined || stats.lessonPlansCount >= badge.minLessonPlans;
    if (okXP && okAct && okContrib && okQuiz && okPlan) {
      earned.push(badge.id);
    }
  }
  return earned;
}

const BLOCKED_TERMS = [
  'spamlink',
  'leaked exam',
  'buy exam paper',
  'free money scam',
  'kill yourself',
  'hate speech',
];

export function checkMessageSafety(text: string): { ok: boolean; reason?: string } {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: 'Please enter a message before sending.' };
  }
  if (trimmed.length > 1500) {
    return { ok: false, reason: 'Messages must be 1,500 characters or fewer.' };
  }
  // Discourage pasting emails or Ugandan phone numbers publicly in chat
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(trimmed)) {
    return {
      ok: false,
      reason: 'For your privacy, please do not post email addresses in public chat rooms.',
    };
  }
  const lower = trimmed.toLowerCase();
  for (const term of BLOCKED_TERMS) {
    if (lower.includes(term)) {
      return {
        ok: false,
        reason: 'This message appears to violate community guidelines. Please keep discussions respectful and safe.',
      };
    }
  }
  if (/(.)\1{14,}/.test(trimmed)) {
    return { ok: false, reason: 'Please avoid repeating the same character excessively.' };
  }
  return { ok: true };
}

export function sanitizeCommunityUsername(raw: string, fallback = 'CBC Learner'): string {
  const cleaned = raw
    .replace(/[<>]/g, '')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '')
    .trim()
    .slice(0, 48);
  return cleaned || fallback;
}

export function isValidHttpUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const AVATAR_HTTP_URL_MAX_LENGTH = 300;
export const AVATAR_MAX_LENGTH = 24000;
export const AVATAR_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidAvatarDataUrl(raw: string): boolean {
  const trimmed = raw.trim();
  return (
    trimmed.length > 0 &&
    trimmed.length <= AVATAR_MAX_LENGTH &&
    AVATAR_DATA_URL_REGEX.test(trimmed)
  );
}

export function isValidAvatarValue(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (isValidAvatarDataUrl(trimmed)) return true;
  if (trimmed.length <= AVATAR_HTTP_URL_MAX_LENGTH && !/\s/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }
  return false;
}

export function sanitizeAvatarUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (isValidAvatarDataUrl(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const normalized = parsed.toString();
      if (normalized.length <= AVATAR_HTTP_URL_MAX_LENGTH && !/\s/.test(normalized)) {
        return normalized;
      }
    }
  } catch {
    // Reject invalid URLs
  }
  return '';
}

export function makeDirectThreadId(uidA: string, uidB: string): string {
  const [first, second] = [uidA.trim(), uidB.trim()].sort();
  return `dm_${first}_${second}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export const ROOM_READ_TRACK_KEY = 'ug_cbc_room_last_seen_v1';
export const ROOM_SEEN_EVENT = 'cbc-room-seen';
export const COMMUNITY_OPEN_EVENT = 'cbc-community-open';

export function readRoomLastSeenMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(ROOM_READ_TRACK_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function saveRoomLastSeen(roomId: string, ms: number): void {
  try {
    const current = readRoomLastSeenMap();
    const prev = current[roomId] || 0;
    const next = Math.max(prev, ms);
    current[roomId] = next;
    localStorage.setItem(ROOM_READ_TRACK_KEY, JSON.stringify(current));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ROOM_SEEN_EVENT, { detail: { roomId, ms: next } }));
    }
  } catch {
    // Ignore storage issues
  }
}

export function saveAllRoomsLastSeen(updates: Record<string, number>): void {
  try {
    const current = readRoomLastSeenMap();
    let changed = false;
    for (const [roomId, ms] of Object.entries(updates)) {
      if (ms > (current[roomId] || 0)) {
        current[roomId] = ms;
        changed = true;
      }
    }
    if (!changed) return;
    localStorage.setItem(ROOM_READ_TRACK_KEY, JSON.stringify(current));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ROOM_SEEN_EVENT, { detail: { all: true } }));
    }
  } catch {
    // Ignore storage issues
  }
}

export function formatRelativeTime(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-UG', { month: 'short', day: 'numeric' });
}
