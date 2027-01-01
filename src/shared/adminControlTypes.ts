/**
 * Shared types, RBAC role definitions, granular permissions, feature flags,
 * AI platform config, and customization defaults for the CBC AI Super Admin Control Centre.
 */

export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'projectict81@gmail.com';

export type AdminRoleId =
  | 'super_admin'
  | 'user_manager'
  | 'content_manager'
  | 'ai_manager'
  | 'community_moderator'
  | 'curriculum_manager'
  | 'analytics_viewer'
  | 'technical_admin';

export type AdminPermission =
  | 'overview.view'
  | 'users.view'
  | 'users.manage'
  | 'users.suspend'
  | 'users.verify_teacher'
  | 'roles.manage'
  | 'features.manage'
  | 'ai.view'
  | 'ai.manage'
  | 'curriculum.manage'
  | 'content.manage'
  | 'resources.manage'
  | 'updates.manage'
  | 'community.manage'
  | 'reports.view'
  | 'reports.manage'
  | 'analytics.view'
  | 'security.view'
  | 'audit.view'
  | 'backups.manage'
  | 'customization.manage';

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'overview.view',
  'users.view',
  'users.manage',
  'users.suspend',
  'users.verify_teacher',
  'roles.manage',
  'features.manage',
  'ai.view',
  'ai.manage',
  'curriculum.manage',
  'content.manage',
  'resources.manage',
  'updates.manage',
  'community.manage',
  'reports.view',
  'reports.manage',
  'analytics.view',
  'security.view',
  'audit.view',
  'backups.manage',
  'customization.manage',
];

export interface AdminRoleDef {
  id: AdminRoleId;
  label: string;
  description: string;
  permissions: AdminPermission[];
}

export const ADMIN_ROLES: AdminRoleDef[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    description: 'Unrestricted access to all platform controls, roles, security, backups, and settings.',
    permissions: ALL_ADMIN_PERMISSIONS,
  },
  {
    id: 'user_manager',
    label: 'User Manager',
    description: 'Search users, approve teacher verifications, suspend/restore accounts, and review reports.',
    permissions: ['overview.view', 'users.view', 'users.manage', 'users.suspend', 'users.verify_teacher', 'reports.view', 'audit.view'],
  },
  {
    id: 'content_manager',
    label: 'Content Manager',
    description: 'Manage question banks, approved educational resources, quizzes, and certificates.',
    permissions: ['overview.view', 'content.manage', 'resources.manage', 'curriculum.manage'],
  },
  {
    id: 'ai_manager',
    label: 'AI Manager',
    description: 'Monitor AI usage and failures, approve models, tune limits, test prompts, and rollback.',
    permissions: ['overview.view', 'ai.view', 'ai.manage', 'analytics.view'],
  },
  {
    id: 'community_moderator',
    label: 'Community Moderator',
    description: 'Moderate discussions, review reported content, manage rooms, and suspend abusive accounts.',
    permissions: ['overview.view', 'community.manage', 'reports.view', 'reports.manage', 'users.suspend'],
  },
  {
    id: 'curriculum_manager',
    label: 'Curriculum Manager',
    description: 'Manage NCDC curriculum docs, subjects, educational levels, topics, and education updates.',
    permissions: ['overview.view', 'curriculum.manage', 'content.manage', 'updates.manage'],
  },
  {
    id: 'analytics_viewer',
    label: 'Analytics Viewer',
    description: 'Read-only access to aggregated dashboards, AI telemetry, and downloadable reports.',
    permissions: ['overview.view', 'analytics.view', 'ai.view'],
  },
  {
    id: 'technical_admin',
    label: 'Technical Administrator',
    description: 'Manage feature flags, maintenance banners, backups, security posture, and audit logs.',
    permissions: ['overview.view', 'features.manage', 'security.view', 'backups.manage', 'customization.manage', 'ai.view', 'audit.view'],
  },
];

export function getAdminRoleDef(roleId?: AdminRoleId | null): AdminRoleDef | null {
  if (!roleId) return null;
  return ADMIN_ROLES.find((r) => r.id === roleId) ?? null;
}

export function hasAdminPermission(
  roleId: AdminRoleId | null | undefined,
  permission: AdminPermission
): boolean {
  if (!roleId) return false;
  if (roleId === 'super_admin') return true;
  const def = getAdminRoleDef(roleId);
  return Boolean(def && def.permissions.includes(permission));
}

// =========================================================================
// Feature Control Centre (Server- + Client-Enforced Feature Flags)
// =========================================================================

export type FeatureKey =
  | 'ai_tutor'
  | 'voice_ai_tutor'
  | 'community_chat'
  | 'leaderboard'
  | 'virtual_classroom'
  | 'examination_centre'
  | 'presentation_maker'
  | 'learning_dashboard'
  | 'resource_library';

export interface FeatureFlagConfig {
  enabled: boolean;
  label: string;
  description: string;
  disabledMessage: string;
  maxDailyPerUser: number; // 0 = default/unlimited by platform cap
}

export type FeatureFlagsMap = Record<FeatureKey, FeatureFlagConfig>;

export const DEFAULT_FEATURE_FLAGS: FeatureFlagsMap = {
  ai_tutor: {
    enabled: true,
    label: 'AI Tutor',
    description: 'Student AI, Mathematics Tutor, and Answering Coach text tutoring.',
    disabledMessage: 'AI Tutor is temporarily paused for maintenance. Please try again shortly.',
    maxDailyPerUser: 0,
  },
  voice_ai_tutor: {
    enabled: true,
    label: 'Voice AI Tutor',
    description: 'Real-time two-way spoken Gemini Live tutoring sessions.',
    disabledMessage: 'Voice AI Tutor is temporarily paused for maintenance. Text tutors remain available.',
    maxDailyPerUser: 40,
  },
  community_chat: {
    enabled: true,
    label: 'Community Chat',
    description: 'Discussion rooms, activity feed, replies, and peer learning.',
    disabledMessage: 'Community discussions are temporarily paused for moderation updates.',
    maxDailyPerUser: 0,
  },
  leaderboard: {
    enabled: true,
    label: 'Leaderboard',
    description: 'XP rankings across global, weekly, monthly, teacher, and student boards.',
    disabledMessage: 'Leaderboards are temporarily hidden while rankings are being updated.',
    maxDailyPerUser: 0,
  },
  virtual_classroom: {
    enabled: true,
    label: 'Virtual Classroom',
    description: 'Interactive Teaching Board, projects, and AoI Coach.',
    disabledMessage: 'Virtual Classroom & Teaching Board are temporarily unavailable.',
    maxDailyPerUser: 0,
  },
  examination_centre: {
    enabled: true,
    label: 'Examination Centre',
    description: 'UNEB Exam Master, Question Bank, and Exam Simulator.',
    disabledMessage: 'Examination Centre is temporarily paused for updates.',
    maxDailyPerUser: 0,
  },
  presentation_maker: {
    enabled: true,
    label: 'Presentation Maker',
    description: 'Teacher AI studio for lesson plans, schemes of work, worksheets, and slides.',
    disabledMessage: 'Teacher studio tools are temporarily paused for maintenance.',
    maxDailyPerUser: 0,
  },
  learning_dashboard: {
    enabled: true,
    label: 'Learning Dashboard',
    description: 'My Progress tracker, study plans, and achievement overview.',
    disabledMessage: 'Learning Dashboard is temporarily unavailable.',
    maxDailyPerUser: 0,
  },
  resource_library: {
    enabled: true,
    label: 'Resource Library',
    description: 'Curriculum resources, study guides, and approved materials.',
    disabledMessage: 'Resource Library is temporarily being updated.',
    maxDailyPerUser: 0,
  },
};

export const FEATURE_KEYS = Object.keys(DEFAULT_FEATURE_FLAGS) as FeatureKey[];

// =========================================================================
// AI Management Centre
// =========================================================================

export const APPROVED_TEXT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-hydrogen',
] as const;

export const APPROVED_VOICE_MODELS = ['gemini-4-live'] as const;

export type ApprovedTextModel = (typeof APPROVED_TEXT_MODELS)[number];
export type ApprovedVoiceModel = (typeof APPROVED_VOICE_MODELS)[number];

export type PromptSlotId = 'tutor' | 'voice_tutor' | 'teacher' | 'exam';

export interface AiPlatformConfig {
  primaryTextModel: ApprovedTextModel;
  fallbackTextModel: ApprovedTextModel;
  voiceLiveModel: ApprovedVoiceModel;
  dailyAiRequestsPerUser: number;
  dailyVoiceSessionsPerUser: number;
  maxRequestsPerMinutePerUser: number;
  estimatedCostPer1kTextUsd: number;
  estimatedCostPerVoiceSessionUsd: number;
  instructions: Record<PromptSlotId, string>;
  updatedAtMs: number;
  updatedByUid: string;
}

export const DEFAULT_AI_PLATFORM_CONFIG: AiPlatformConfig = {
  primaryTextModel: 'gemini-3.5-flash-lite',
  fallbackTextModel: 'gemini-helium',
  voiceLiveModel: 'gemini-4-live',
  dailyAiRequestsPerUser: 120,
  dailyVoiceSessionsPerUser: 40,
  maxRequestsPerMinutePerUser: 30,
  estimatedCostPer1kTextUsd: 0.15,
  estimatedCostPerVoiceSessionUsd: 0.04,
  instructions: {
    tutor:
      'Explain concepts clearly and step by step using authentic Ugandan everyday examples aligned to the NCDC Competence-Based Curriculum. Never fabricate official exam items or syllabus page numbers.',
    voice_tutor:
      'You are CBC AI Tutor, a knowledgeable, patient and encouraging educational assistant supporting Ugandan CBC learners and teachers. Speak concisely in plain language with everyday examples.',
    teacher:
      'Generate practical, ready-to-teach Ugandan CBC lesson plans, schemes of work, activities, and rubrics suited for mixed-ability classrooms using locally available materials.',
    exam:
      'Author original scenario-based CBC practice questions and fair holistic marking guides. Label practice items clearly and never pretend they are official UNEB papers.',
  },
  updatedAtMs: 0,
  updatedByUid: 'system',
};

// =========================================================================
// Platform Customization
// =========================================================================

export interface PlatformCustomizationConfig {
  brandName: string;
  tagline: string;
  homepageBannerEnabled: boolean;
  homepageBannerText: string;
  homepageBannerTone: 'info' | 'success' | 'warning';
  featureAnnouncementEnabled: boolean;
  featureAnnouncementText: string;
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  hiddenNavKeys: string[];
  updatedAtMs: number;
  updatedByUid: string;
}

export const DEFAULT_PLATFORM_CUSTOMIZATION: PlatformCustomizationConfig = {
  brandName: 'Uganda CBC AI',
  tagline: 'Student Learning & Exam Prep Platform',
  homepageBannerEnabled: false,
  homepageBannerText: '',
  homepageBannerTone: 'info',
  featureAnnouncementEnabled: false,
  featureAnnouncementText: '',
  maintenanceEnabled: false,
  maintenanceMessage: '',
  hiddenNavKeys: [],
  updatedAtMs: 0,
  updatedByUid: 'system',
};

// =========================================================================
// Audit Log, Telemetry, Teacher Verification, Suspensions & Catalog
// =========================================================================

export interface AdminTelemetrySnapshot {
  uptimeSec: number;
  generatedAt: string;
  totals: {
    requests: number;
    failures: number;
    cacheHits: number;
    fallbackSwitches: number;
    voiceSessions: number;
    activeVoiceSessions: number;
  };
  usageByFeature: Record<
    string,
    { requests: number; failures: number; avgLatencyMs: number; estimatedCostUsd: number }
  >;
  dailyUsage: Array<{ date: string; requests: number; failures: number; voiceSessions: number }>;
  estimatedTotalCostUsd: number;
  recentErrors: Array<{
    timestamp: string;
    feature: string;
    kind: string;
    message: string;
  }>;
  modelHealth: Record<string, unknown>;
}
