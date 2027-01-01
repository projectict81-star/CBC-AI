import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  AdminRoleId,
  AiPlatformConfig,
  FeatureFlagsMap,
  PlatformCustomizationConfig,
  PromptSlotId,
} from '../shared/adminControlTypes';

export type AuditCategory =
  | 'users'
  | 'roles'
  | 'features'
  | 'ai'
  | 'content'
  | 'community'
  | 'security'
  | 'backup'
  | 'customization';

export interface AdminRoleRecord {
  userId: string;
  displayName?: string;
  role: AdminRoleId;
  active: boolean;
  note?: string;
  assignedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminAuditLogRecord {
  id: string;
  actorUid: string;
  actorName?: string;
  actorRole: string;
  category: AuditCategory;
  action: string;
  targetType?: string;
  targetId?: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface PromptVersionRecord {
  id: string;
  assistantKey: PromptSlotId;
  versionNumber: number;
  promptText: string;
  note?: string;
  createdByUid: string;
  createdByName?: string;
  createdAt?: Timestamp;
}

export interface TeacherVerificationRecord {
  id: string;
  userId: string;
  displayName?: string;
  schoolName: string;
  district?: string;
  subjects?: string;
  registrationRef?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  reviewedByUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AccountStatusRecord {
  userId: string;
  status: 'active' | 'suspended' | 'warned';
  reason?: string;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface SecurityAlertRecord {
  id: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  details?: string;
  status: 'open' | 'acknowledged' | 'resolved';
  source?: string;
  createdByUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BackupRecord {
  id: string;
  label: string;
  scope?: string;
  recordCount: number;
  sizeBytes: number;
  sha256: string;
  status: 'completed' | 'restored';
  createdByUid: string;
  createdByName?: string;
  createdAt?: Timestamp;
}

export type CatalogItemType =
  | 'subject'
  | 'level'
  | 'topic'
  | 'quiz'
  | 'official_material'
  | 'certificate_template';

export interface CurriculumCatalogRecord {
  id: string;
  itemType: CatalogItemType;
  title: string;
  level?: string;
  subject?: string;
  description?: string;
  resourceUrl?: string;
  status: 'draft' | 'published' | 'archived';
  updatedByUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminUserSummary {
  uid: string;
  displayName: string;
  role: string;
  educationLevel: string;
  classLevel: string;
  schoolName?: string;
  primarySubject?: string;
  preferredLanguage?: string;
  xp: number;
  level: number;
  lessonsCompleted: number;
  createdAtMs: number;
  adminRole?: AdminRoleId | null;
  accountStatus: 'active' | 'suspended' | 'warned';
  statusReason?: string;
}

export interface AdminOverviewCounts {
  totalUsers: number;
  totalStudents: number;
  totalTeachers: number;
  totalAdmins: number;
  totalSchools: number;
  totalCurriculumDocs: number;
  totalExamItems: number;
  totalLessons: number;
  totalAttempts: number;
  openQualityReports: number;
  openCommunityReports: number;
  pendingTeacherVerifications: number;
  openSecurityAlerts: number;
  newUsersLast7d: number;
  newUsersLast30d: number;
  signupsByDay: Array<{ date: string; users: number }>;
  roleBreakdown: Array<{ name: string; value: number }>;
}

export interface ActorInfo {
  uid: string;
  name: string;
  role: AdminRoleId | string;
}

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (typeof ts === 'number') return ts;
  return 0;
}

export async function logAdminAction(
  actor: ActorInfo,
  payload: {
    category: AuditCategory;
    action: string;
    targetType?: string;
    targetId?: string;
    summary: string;
  }
): Promise<void> {
  try {
    await addDoc(collection(db, 'adminAuditLogs'), {
      actorUid: actor.uid,
      actorName: actor.name.slice(0, 120),
      actorRole: String(actor.role).slice(0, 40),
      category: payload.category,
      action: payload.action.slice(0, 120),
      ...(payload.targetType ? { targetType: payload.targetType.slice(0, 60) } : {}),
      ...(payload.targetId ? { targetId: payload.targetId.slice(0, 128) } : {}),
      summary: payload.summary.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not crash primary flow if audit write fails offline
  }
}

export async function getPlatformConfigDoc<T>(
  configKey: 'features' | 'ai' | 'customization' | 'maintenance' | 'certificates'
): Promise<T | null> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', configKey));
    if (!snap.exists()) return null;
    const raw = snap.data().payloadJson;
    if (typeof raw !== 'string') return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function savePlatformConfigDoc(
  configKey: 'features' | 'ai' | 'customization' | 'maintenance' | 'certificates',
  payload: FeatureFlagsMap | AiPlatformConfig | PlatformCustomizationConfig | Record<string, unknown>,
  actor: ActorInfo,
  auditSummary: string
): Promise<void> {
  const payloadJson = JSON.stringify(payload);
  await setDoc(doc(db, 'platformConfig', configKey), {
    configKey,
    payloadJson,
    updatedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  });
  const categoryMap: Record<string, AuditCategory> = {
    features: 'features',
    ai: 'ai',
    customization: 'customization',
    maintenance: 'customization',
    certificates: 'content',
  };
  await logAdminAction(actor, {
    category: categoryMap[configKey] || 'customization',
    action: `Updated ${configKey} configuration`,
    targetType: 'platformConfig',
    targetId: configKey,
    summary: auditSummary,
  });
}

// =========================================================================
// Roles & Access Control
// =========================================================================

export async function getMyAdminRoleDoc(uid: string): Promise<AdminRoleRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'adminRoles', uid));
    if (!snap.exists()) return null;
    return snap.data() as AdminRoleRecord;
  } catch {
    return null;
  }
}

export async function listAdminRoles(): Promise<AdminRoleRecord[]> {
  const snap = await getDocs(collection(db, 'adminRoles'));
  return snap.docs.map((d) => d.data() as AdminRoleRecord);
}

export async function assignAdminRole(
  targetUid: string,
  targetName: string,
  role: AdminRoleId,
  note: string,
  actor: ActorInfo
): Promise<void> {
  const ref = doc(db, 'adminRoles', targetUid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      displayName: targetName.slice(0, 120),
      role,
      active: true,
      note: note.slice(0, 240),
      assignedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      userId: targetUid,
      displayName: targetName.slice(0, 120),
      role,
      active: true,
      note: note.slice(0, 240),
      assignedByUid: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await logAdminAction(actor, {
    category: 'roles',
    action: existing.exists() ? 'Updated admin role' : 'Assigned admin role',
    targetType: 'adminRoles',
    targetId: targetUid,
    summary: `Set ${targetName || targetUid} to role "${role}".${note ? ` Note: ${note}` : ''}`,
  });
}

export async function revokeAdminRole(
  targetUid: string,
  targetName: string,
  actor: ActorInfo
): Promise<void> {
  await deleteDoc(doc(db, 'adminRoles', targetUid));
  await logAdminAction(actor, {
    category: 'roles',
    action: 'Revoked admin role',
    targetType: 'adminRoles',
    targetId: targetUid,
    summary: `Revoked administrative role from ${targetName || targetUid}.`,
  });
}

// =========================================================================
// Immutable Audit Logs
// =========================================================================

export async function listAdminAuditLogs(maxCount = 120): Promise<AdminAuditLogRecord[]> {
  const q = query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(maxCount));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditLogRecord, 'id'>) }));
}

// =========================================================================
// Prompt Versions & Rollback
// =========================================================================

export async function listPromptVersions(maxCount = 60): Promise<PromptVersionRecord[]> {
  const q = query(collection(db, 'promptVersions'), orderBy('createdAt', 'desc'), limit(maxCount));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromptVersionRecord, 'id'>) }));
}

export async function createPromptVersion(
  assistantKey: PromptSlotId,
  versionNumber: number,
  promptText: string,
  note: string,
  actor: ActorInfo
): Promise<string> {
  const ref = await addDoc(collection(db, 'promptVersions'), {
    assistantKey,
    versionNumber,
    promptText: promptText.slice(0, 4000),
    note: note.slice(0, 240),
    createdByUid: actor.uid,
    createdByName: actor.name.slice(0, 120),
    createdAt: serverTimestamp(),
  });
  await logAdminAction(actor, {
    category: 'ai',
    action: 'Saved prompt version',
    targetType: 'promptVersions',
    targetId: ref.id,
    summary: `Saved ${assistantKey} prompt v${versionNumber}.${note ? ` ${note}` : ''}`,
  });
  return ref.id;
}

// =========================================================================
// Teacher Verifications
// =========================================================================

export async function listTeacherVerifications(): Promise<TeacherVerificationRecord[]> {
  const q = query(collection(db, 'teacherVerifications'), orderBy('createdAt', 'desc'), limit(100));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<TeacherVerificationRecord, 'id'>),
  }));
}

export async function submitTeacherVerification(payload: {
  userId: string;
  displayName: string;
  schoolName: string;
  district?: string;
  subjects?: string;
  registrationRef?: string;
}): Promise<string> {
  const ref = await addDoc(collection(db, 'teacherVerifications'), {
    userId: payload.userId,
    displayName: payload.displayName.slice(0, 120),
    schoolName: payload.schoolName.slice(0, 160),
    district: (payload.district || '').slice(0, 100),
    subjects: (payload.subjects || '').slice(0, 240),
    registrationRef: (payload.registrationRef || '').slice(0, 100),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function reviewTeacherVerification(
  requestId: string,
  decision: 'approved' | 'rejected',
  reviewNote: string,
  targetName: string,
  actor: ActorInfo
): Promise<void> {
  await updateDoc(doc(db, 'teacherVerifications', requestId), {
    status: decision,
    reviewNote: reviewNote.slice(0, 400),
    reviewedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(actor, {
    category: 'users',
    action: decision === 'approved' ? 'Approved teacher verification' : 'Rejected teacher verification',
    targetType: 'teacherVerifications',
    targetId: requestId,
    summary: `${decision.toUpperCase()} teacher request for ${targetName}.${reviewNote ? ` Note: ${reviewNote}` : ''}`,
  });
}

// =========================================================================
// Account Statuses (Active / Warned / Suspended)
// =========================================================================

export async function getAccountStatus(uid: string): Promise<AccountStatusRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'accountStatuses', uid));
    if (!snap.exists()) return null;
    return snap.data() as AccountStatusRecord;
  } catch {
    return null;
  }
}

export async function listAccountStatuses(): Promise<AccountStatusRecord[]> {
  const snap = await getDocs(collection(db, 'accountStatuses'));
  return snap.docs.map((d) => d.data() as AccountStatusRecord);
}

export async function setAccountStatus(
  targetUid: string,
  targetName: string,
  status: 'active' | 'suspended' | 'warned',
  reason: string,
  actor: ActorInfo
): Promise<void> {
  await setDoc(doc(db, 'accountStatuses', targetUid), {
    userId: targetUid,
    status,
    reason: reason.slice(0, 400),
    updatedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(actor, {
    category: 'users',
    action:
      status === 'suspended'
        ? 'Suspended user account'
        : status === 'warned'
          ? 'Issued account warning'
          : 'Restored user account',
    targetType: 'accountStatuses',
    targetId: targetUid,
    summary: `Set ${targetName || targetUid} account status to "${status}".${reason ? ` Reason: ${reason}` : ''}`,
  });
}

// =========================================================================
// Security Alerts
// =========================================================================

export async function listSecurityAlerts(): Promise<SecurityAlertRecord[]> {
  const q = query(collection(db, 'securityAlerts'), orderBy('createdAt', 'desc'), limit(80));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityAlertRecord, 'id'>) }));
}

export async function createSecurityAlert(
  payload: {
    severity: 'low' | 'medium' | 'high' | 'critical';
    title: string;
    details: string;
    source: string;
  },
  actor: ActorInfo
): Promise<void> {
  const ref = await addDoc(collection(db, 'securityAlerts'), {
    severity: payload.severity,
    title: payload.title.slice(0, 140),
    details: payload.details.slice(0, 600),
    status: 'open',
    source: payload.source.slice(0, 80),
    createdByUid: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(actor, {
    category: 'security',
    action: 'Logged security alert',
    targetType: 'securityAlerts',
    targetId: ref.id,
    summary: `[${payload.severity.toUpperCase()}] ${payload.title}`,
  });
}

export async function updateSecurityAlertStatus(
  alertId: string,
  title: string,
  status: 'open' | 'acknowledged' | 'resolved',
  actor: ActorInfo
): Promise<void> {
  await updateDoc(doc(db, 'securityAlerts', alertId), {
    status,
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(actor, {
    category: 'security',
    action: `Security alert ${status}`,
    targetType: 'securityAlerts',
    targetId: alertId,
    summary: `Marked security alert "${title}" as ${status}.`,
  });
}

// =========================================================================
// Curriculum & Content Catalog (Subjects, Levels, Topics, Quizzes, Materials, Certificates)
// =========================================================================

export async function listCurriculumCatalog(): Promise<CurriculumCatalogRecord[]> {
  const q = query(collection(db, 'curriculumCatalog'), orderBy('updatedAt', 'desc'), limit(200));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<CurriculumCatalogRecord, 'id'>),
  }));
}

export async function createCurriculumCatalogItem(
  payload: {
    itemType: CatalogItemType;
    title: string;
    level?: string;
    subject?: string;
    description?: string;
    resourceUrl?: string;
    status: 'draft' | 'published' | 'archived';
  },
  actor: ActorInfo
): Promise<string> {
  const ref = await addDoc(collection(db, 'curriculumCatalog'), {
    itemType: payload.itemType,
    title: payload.title.slice(0, 160),
    level: (payload.level || '').slice(0, 40),
    subject: (payload.subject || '').slice(0, 80),
    description: (payload.description || '').slice(0, 1000),
    ...(payload.resourceUrl?.trim() ? { resourceUrl: payload.resourceUrl.trim().slice(0, 400) } : {}),
    status: payload.status,
    updatedByUid: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(actor, {
    category: 'content',
    action: `Created ${payload.itemType}`,
    targetType: 'curriculumCatalog',
    targetId: ref.id,
    summary: `Added ${payload.itemType}: "${payload.title}" (${payload.status}).`,
  });
  return ref.id;
}

export async function updateCurriculumCatalogStatus(
  itemId: string,
  title: string,
  status: 'draft' | 'published' | 'archived',
  actor: ActorInfo
): Promise<void> {
  await updateDoc(doc(db, 'curriculumCatalog', itemId), {
    status,
    updatedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(actor, {
    category: 'content',
    action: 'Updated catalog item status',
    targetType: 'curriculumCatalog',
    targetId: itemId,
    summary: `Set "${title}" to ${status}.`,
  });
}

export async function deleteCurriculumCatalogItem(
  itemId: string,
  title: string,
  actor: ActorInfo
): Promise<void> {
  await deleteDoc(doc(db, 'curriculumCatalog', itemId));
  await logAdminAction(actor, {
    category: 'content',
    action: 'Deleted catalog item',
    targetType: 'curriculumCatalog',
    targetId: itemId,
    summary: `Deleted catalog item "${title}".`,
  });
}

// =========================================================================
// Backups & Guarded Restore (Real JSON + SHA-256 checksum)
// =========================================================================

export async function computeSha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function listBackupRecords(): Promise<BackupRecord[]> {
  const q = query(collection(db, 'backupRecords'), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BackupRecord, 'id'>) }));
}

export async function createAndDownloadBackup(
  label: string,
  collectionsToInclude: string[],
  actor: ActorInfo
): Promise<BackupRecord> {
  const safeCollections = collectionsToInclude.filter((c) =>
    [
      'platformConfig',
      'curriculumDocs',
      'curriculumCatalog',
      'schools',
      'examItemMappings',
      'educationUpdates',
      'communityConfig',
      'communityRooms',
      'promptVersions',
      'adminRoles',
    ].includes(c)
  );

  const data: Record<string, Array<{ id: string; data: Record<string, unknown> }>> = {};
  let totalRecords = 0;

  for (const colName of safeCollections) {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(500)));
      data[colName] = snap.docs.map((d) => ({
        id: d.id,
        data: d.data() as Record<string, unknown>,
      }));
      totalRecords += snap.size;
    } catch {
      data[colName] = [];
    }
  }

  const envelope = {
    app: 'Uganda CBC AI',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    exportedBy: actor.name,
    label,
    collections: safeCollections,
    recordCount: totalRecords,
    data,
  };

  const json = JSON.stringify(envelope, null, 2);
  const sha256 = await computeSha256Hex(json);
  const sizeBytes = new TextEncoder().encode(json).byteLength;

  const ref = await addDoc(collection(db, 'backupRecords'), {
    label: label.slice(0, 120),
    scope: safeCollections.join(', ').slice(0, 240),
    recordCount: totalRecords,
    sizeBytes,
    sha256,
    status: 'completed',
    createdByUid: actor.uid,
    createdByName: actor.name.slice(0, 120),
    createdAt: serverTimestamp(),
  });

  await logAdminAction(actor, {
    category: 'backup',
    action: 'Created backup snapshot',
    targetType: 'backupRecords',
    targetId: ref.id,
    summary: `Exported "${label}" (${totalRecords} records, ${(sizeBytes / 1024).toFixed(1)} KB, SHA-256 ${sha256.slice(0, 12)}...).`,
  });

  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'backup';
  downloadTextFile(`cbc-ai-${slug}-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');

  return {
    id: ref.id,
    label,
    scope: safeCollections.join(', '),
    recordCount: totalRecords,
    sizeBytes,
    sha256,
    status: 'completed',
    createdByUid: actor.uid,
    createdByName: actor.name,
  };
}

export interface ParsedBackupPreview {
  label: string;
  exportedAt: string;
  sha256: string;
  sizeBytes: number;
  totalRecords: number;
  collections: Array<{ name: string; count: number }>;
  rawData: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
}

export async function parseBackupFile(file: File): Promise<ParsedBackupPreview> {
  const text = await file.text();
  const parsed = JSON.parse(text) as {
    app?: string;
    label?: string;
    exportedAt?: string;
    data?: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
  };
  if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('This file is not a valid Uganda CBC AI backup JSON snapshot.');
  }
  const collections = Object.entries(parsed.data).map(([name, rows]) => ({
    name,
    count: Array.isArray(rows) ? rows.length : 0,
  }));
  const totalRecords = collections.reduce((s, c) => s + c.count, 0);
  const sha256 = await computeSha256Hex(text);
  return {
    label: parsed.label || file.name,
    exportedAt: parsed.exportedAt || 'Unknown',
    sha256,
    sizeBytes: new TextEncoder().encode(text).byteLength,
    totalRecords,
    collections,
    rawData: parsed.data,
  };
}

export async function restorePlatformConfigsFromBackup(
  preview: ParsedBackupPreview,
  actor: ActorInfo
): Promise<{ restoredCount: number }> {
  let restoredCount = 0;
  const configRows = preview.rawData.platformConfig || [];
  for (const row of configRows) {
    if (
      ['features', 'ai', 'customization', 'maintenance', 'certificates'].includes(row.id) &&
      typeof row.data?.payloadJson === 'string'
    ) {
      await setDoc(doc(db, 'platformConfig', row.id), {
        configKey: row.id,
        payloadJson: row.data.payloadJson,
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      });
      restoredCount += 1;
    }
  }

  await addDoc(collection(db, 'backupRecords'), {
    label: `Restore: ${preview.label}`.slice(0, 120),
    scope: `Restored ${restoredCount} platformConfig doc(s)`,
    recordCount: restoredCount,
    sizeBytes: preview.sizeBytes,
    sha256: preview.sha256,
    status: 'restored',
    createdByUid: actor.uid,
    createdByName: actor.name.slice(0, 120),
    createdAt: serverTimestamp(),
  });

  await logAdminAction(actor, {
    category: 'backup',
    action: 'Restored configuration backup',
    targetType: 'platformConfig',
    summary: `Restored ${restoredCount} platformConfig document(s) from "${preview.label}" (SHA-256 ${preview.sha256.slice(0, 12)}...).`,
  });

  return { restoredCount };
}

// =========================================================================
// User Directory & Aggregated Real Analytics (Zero PII Email Exposure)
// =========================================================================

export async function listAllUsersForAdmin(): Promise<AdminUserSummary[]> {
  const [usersSnap, commSnap, rolesSnap, statusesSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(500))),
    getDocs(query(collection(db, 'communityProfiles'), limit(500))).catch(() => null),
    getDocs(collection(db, 'adminRoles')).catch(() => null),
    getDocs(collection(db, 'accountStatuses')).catch(() => null),
  ]);

  const commMap = new Map<string, { xp: number; level: number; lessonsCompleted: number }>();
  commSnap?.docs.forEach((d) => {
    const data = d.data() as { totalXp?: number; level?: number; lessonsCompleted?: number };
    commMap.set(d.id, {
      xp: Number(data.totalXp || 0),
      level: Number(data.level || 1),
      lessonsCompleted: Number(data.lessonsCompleted || 0),
    });
  });

  const roleMap = new Map<string, AdminRoleId>();
  rolesSnap?.docs.forEach((d) => {
    const data = d.data() as AdminRoleRecord;
    if (data.active !== false) roleMap.set(d.id, data.role);
  });

  const statusMap = new Map<string, AccountStatusRecord>();
  statusesSnap?.docs.forEach((d) => {
    statusMap.set(d.id, d.data() as AccountStatusRecord);
  });

  return usersSnap.docs
    .map((d) => {
      const u = d.data() as Record<string, any>;
      const comm = commMap.get(d.id);
      const st = statusMap.get(d.id);
      return {
        uid: d.id,
        displayName: String(u.displayName || 'Unnamed User'),
        role: String(u.role || 'student'),
        educationLevel: String(u.educationLevel || 'Lower Secondary'),
        classLevel: String(u.classLevel || 'S1'),
        schoolName: u.schoolName ? String(u.schoolName) : undefined,
        primarySubject: u.primarySubject ? String(u.primarySubject) : undefined,
        preferredLanguage: u.preferredLanguage ? String(u.preferredLanguage) : undefined,
        xp: comm?.xp ?? 0,
        level: comm?.level ?? 1,
        lessonsCompleted: comm?.lessonsCompleted ?? 0,
        createdAtMs: toMillis(u.createdAt),
        adminRole: roleMap.get(d.id) ?? (u.role === 'admin' ? 'super_admin' : null),
        accountStatus: st?.status || 'active',
        statusReason: st?.reason,
      } satisfies AdminUserSummary;
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function fetchAggregatedAnalyticsCounts(daysWindow: 7 | 30 | 365 = 30): Promise<AdminOverviewCounts> {
  const safeCount = async (colName: string) => {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(500)));
      return snap;
    } catch {
      return null;
    }
  };

  const [
    usersSnap,
    schoolsSnap,
    currSnap,
    examSnap,
    lessonsSnap,
    attemptsSnap,
    qReportsSnap,
    cReportsSnap,
    verifSnap,
    alertsSnap,
    adminRolesSnap,
  ] = await Promise.all([
    safeCount('users'),
    safeCount('schools'),
    safeCount('curriculumDocs'),
    safeCount('examItemMappings'),
    safeCount('lessonPlans'),
    safeCount('examAttempts'),
    safeCount('qualityReports'),
    safeCount('communityReports'),
    safeCount('teacherVerifications'),
    safeCount('securityAlerts'),
    safeCount('adminRoles'),
  ]);

  const now = Date.now();
  const d7 = now - 7 * 86400000;
  const d30 = now - 30 * 86400000;
  let totalStudents = 0;
  let totalTeachers = 0;
  let totalAdmins = 0;
  let newUsersLast7d = 0;
  let newUsersLast30d = 0;
  const signupBuckets = new Map<string, number>();

  const windowStart = now - daysWindow * 86400000;
  usersSnap?.docs.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, any>;
    const role = String(d.role || 'student');
    if (role === 'teacher') totalTeachers += 1;
    else if (role === 'admin') totalAdmins += 1;
    else totalStudents += 1;

    const ms = toMillis(d.createdAt);
    if (ms >= d7) newUsersLast7d += 1;
    if (ms >= d30) newUsersLast30d += 1;
    if (ms >= windowStart && ms > 0) {
      const key = new Date(ms).toISOString().slice(0, 10);
      signupBuckets.set(key, (signupBuckets.get(key) || 0) + 1);
    }
  });

  const adminRoleActiveCount =
    adminRolesSnap?.docs.filter((d) => (d.data() as AdminRoleRecord).active !== false).length || 0;

  const openQualityReports =
    qReportsSnap?.docs.filter((d) => {
      const st = String(d.data().status || 'open').toLowerCase();
      return st === 'open' || st === 'pending';
    }).length || 0;

  const openCommunityReports =
    cReportsSnap?.docs.filter((d) => String(d.data().status || 'open') === 'open').length || 0;

  const pendingTeacherVerifications =
    verifSnap?.docs.filter((d) => String(d.data().status || 'pending') === 'pending').length || 0;

  const openSecurityAlerts =
    alertsSnap?.docs.filter((d) => String(d.data().status || 'open') === 'open').length || 0;

  const signupsByDay = [...signupBuckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, users]) => ({ date, users }));

  return {
    totalUsers: usersSnap?.size || 0,
    totalStudents,
    totalTeachers,
    totalAdmins: Math.max(totalAdmins, adminRoleActiveCount),
    totalSchools: schoolsSnap?.size || 0,
    totalCurriculumDocs: currSnap?.size || 0,
    totalExamItems: examSnap?.size || 0,
    totalLessons: lessonsSnap?.size || 0,
    totalAttempts: attemptsSnap?.size || 0,
    openQualityReports,
    openCommunityReports,
    pendingTeacherVerifications,
    openSecurityAlerts,
    newUsersLast7d,
    newUsersLast30d,
    signupsByDay,
    roleBreakdown: [
      { name: 'Students', value: totalStudents },
      { name: 'Teachers', value: totalTeachers },
      { name: 'Admins', value: Math.max(totalAdmins, adminRoleActiveCount) },
    ],
  };
}

// =========================================================================
// Safe Download Helpers (CSV / JSON)
// =========================================================================

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function convertRowsToCsv(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = (val: unknown) => {
    const s = String(val ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.map(esc).join(','),
    ...rows.map((r) => headers.map((h) => esc(r[h])).join(',')),
  ].join('\n');
}
