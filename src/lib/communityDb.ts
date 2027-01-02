import {
  collection,
  deleteDoc,
  doc,
  endBefore,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateSafeId, safeExternalUrl } from './security';
import {
  computeLevelFromXP,
  computeUnlockedBadgeIds,
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_COMMUNITY_CONFIG,
  DEFAULT_COMMUNITY_ROOMS,
  DEFAULT_NOTIFICATION_PREFS,
  getUtcDayKey,
  getUtcMonthKey,
  getUtcWeekKey,
  makeDirectThreadId,
  sanitizeAvatarUrl,
  sanitizeCommunityUsername,
  type AchievementDef,
  type ActivityPostType,
  type CommunityLevelName,
  type CommunityRole,
  type CommunityRoomDef,
  type NotificationPrefs,
  type NotificationType,
  type XpActivityType,
  type XpRuleConfig,
} from '../shared/communityTypes';

// =========================================================================
// Record Interfaces
// =========================================================================

export interface CommunityProfileRecord {
  uid: string;
  username: string;
  photoURL?: string;
  bio?: string;
  role: CommunityRole;
  classLevel?: string;
  interests?: string[];
  joinDate: string;
  totalXP: number;
  weeklyXP: number;
  weeklyPeriodKey: string;
  monthlyXP: number;
  monthlyPeriodKey: string;
  level: CommunityLevelName;
  badges: string[];
  contributionCount: number;
  activitiesCompleted: number;
  lessonPlansCount: number;
  quizzesCompleted: number;
  onlineStatusEnabled: boolean;
  lastActiveAtMs: number;
  showOnLeaderboard: boolean;
  showActivityPublicly: boolean;
  isSuspended: boolean;
  suspensionReason?: string;
  notificationPrefs: NotificationPrefs;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CommunityRoomRecord extends CommunityRoomDef {
  isLocked: boolean;
  updatedAt?: Timestamp | null;
}

export interface CommunityMessageRecord {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: CommunityRole;
  senderPhotoURL?: string;
  text: string;
  replyToId?: string;
  replyToName?: string;
  replyToExcerpt?: string;
  edited: boolean;
  deleted: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TypingUserRecord {
  userId: string;
  username: string;
  updatedAtMs: number;
}

export interface CommunityBlockRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedName?: string;
  createdAt?: Timestamp | null;
}

export interface CommunityReportRecord {
  id: string;
  reporterId: string;
  targetType: 'message' | 'post' | 'comment' | 'profile';
  targetId: string;
  roomId?: string;
  targetUserId?: string;
  excerpt?: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface XpTransactionRecord {
  id: string;
  userId: string;
  txKey: string;
  dayKey: string;
  periodWeek: string;
  periodMonth: string;
  activityType: XpActivityType;
  points: number;
  label: string;
  flagged: boolean;
  createdAt?: Timestamp | null;
}

export interface UserAchievementRecord {
  id: string;
  userId: string;
  badgeId: string;
  title: string;
  description: string;
  unlockedAt?: Timestamp | null;
}

export interface ActivityFeedPostRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: CommunityRole;
  authorPhotoURL?: string;
  postType: ActivityPostType;
  title: string;
  body: string;
  resourceUrl?: string;
  reactionsCount: number;
  commentsCount: number;
  pinned: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ActivityCommentRecord {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: CommunityRole;
  text: string;
  deleted: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  actorId?: string;
  actorName?: string;
  type: NotificationType;
  title: string;
  body: string;
  targetPage?: string;
  targetRef?: string;
  read: boolean;
  createdAt?: Timestamp | null;
}

export interface CommunityRoomStatusRecord {
  id: string;
  roomId: string;
  roomName: string;
  lastMessageId: string;
  lastMessageSenderId: string;
  lastMessageSenderName: string;
  lastMessageExcerpt: string;
  lastMessageAtMs: number;
  updatedAt?: Timestamp | null;
}

export interface DirectParticipantInfo {
  username: string;
  role: CommunityRole;
}

export interface DirectThreadRecord {
  id: string;
  participants: [string, string];
  participantInfo: Record<string, DirectParticipantInfo>;
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageAtMs: number;
  lastReadAtMs: Record<string, number>;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DirectMessageRecord {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderRole: CommunityRole;
  text: string;
  edited: boolean;
  deleted: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

// =========================================================================
// Helpers
// =========================================================================

function clip(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

function safeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length >= 2 ? cleaned : generateSafeId(fallbackPrefix);
}

export function timestampToMs(ts?: Timestamp | null): number {
  if (!ts) return Date.now();
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return Date.now();
}

export function mergeNotificationPrefs(raw?: Partial<NotificationPrefs>): NotificationPrefs {
  return {
    replies: raw?.replies ?? DEFAULT_NOTIFICATION_PREFS.replies,
    reactions: raw?.reactions ?? DEFAULT_NOTIFICATION_PREFS.reactions,
    achievements: raw?.achievements ?? DEFAULT_NOTIFICATION_PREFS.achievements,
    leaderboard: raw?.leaderboard ?? DEFAULT_NOTIFICATION_PREFS.leaderboard,
    announcements: raw?.announcements ?? DEFAULT_NOTIFICATION_PREFS.announcements,
    moderation: raw?.moderation ?? DEFAULT_NOTIFICATION_PREFS.moderation,
  };
}

// =========================================================================
// Community Profiles
// =========================================================================

export async function getCommunityProfile(uid: string): Promise<CommunityProfileRecord | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'communityProfiles', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as CommunityProfileRecord;
    return {
      ...data,
      notificationPrefs: mergeNotificationPrefs(data.notificationPrefs),
      badges: Array.isArray(data.badges) ? data.badges : [],
      interests: Array.isArray(data.interests) ? data.interests : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `communityProfiles/${uid}`);
  }
}

const inFlightProfileEnsures = new Map<string, Promise<CommunityProfileRecord>>();

export async function ensureCommunityProfile(input: {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: CommunityRole;
  classLevel?: string;
  isAdmin?: boolean;
}): Promise<CommunityProfileRecord> {
  if (!input.uid) {
    throw new Error('User ID is required to initialize a community profile.');
  }

  const inflight = inFlightProfileEnsures.get(input.uid);
  if (inflight) return inflight;

  const task = (async (): Promise<CommunityProfileRecord> => {
    const existing = await getCommunityProfile(input.uid);
    if (existing) return existing;

    const weekKey = getUtcWeekKey();
    const monthKey = getUtcMonthKey();
    const joinDate = getUtcDayKey();
    const safeRole: CommunityRole =
      input.role === 'admin' && input.isAdmin
        ? 'admin'
        : input.role === 'teacher'
        ? 'teacher'
        : 'student';
    const rawUsername = sanitizeCommunityUsername(input.displayName, 'CBC Learner');
    const username = rawUsername.length >= 2 ? rawUsername.slice(0, 48) : 'CBC Learner';
    const avatar = sanitizeAvatarUrl(input.photoURL);
    const safeClass = clip(input.classLevel, 20);
    const nowMs = Math.floor(Date.now());

    const payload: Record<string, unknown> = {
      uid: input.uid,
      username,
      role: safeRole,
      joinDate,
      totalXP: 0,
      weeklyXP: 0,
      weeklyPeriodKey: weekKey,
      monthlyXP: 0,
      monthlyPeriodKey: monthKey,
      level: 'Beginner',
      badges: [],
      contributionCount: 0,
      activitiesCompleted: 0,
      lessonPlansCount: 0,
      quizzesCompleted: 0,
      onlineStatusEnabled: false,
      lastActiveAtMs: nowMs,
      showOnLeaderboard: true,
      showActivityPublicly: true,
      isSuspended: false,
      notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (avatar) payload.photoURL = avatar;
    if (safeClass) payload.classLevel = safeClass;

    try {
      await setDoc(doc(db, 'communityProfiles', input.uid), payload);
      return {
        ...(payload as unknown as CommunityProfileRecord),
        photoURL: avatar || undefined,
        classLevel: safeClass || undefined,
      };
    } catch (error) {
      // If a concurrent tab/render created the profile moments earlier, return it instead of failing
      try {
        const afterRace = await getCommunityProfile(input.uid);
        if (afterRace) return afterRace;
      } catch {
        // Fall through to structured error handler
      }
      handleFirestoreError(error, OperationType.CREATE, `communityProfiles/${input.uid}`);
    }
  })();

  inFlightProfileEnsures.set(input.uid, task);
  try {
    return await task;
  } finally {
    inFlightProfileEnsures.delete(input.uid);
  }
}

export async function updateCommunityProfileDetails(
  uid: string,
  patch: {
    username?: string;
    photoURL?: string;
    bio?: string;
    classLevel?: string;
    interests?: string[];
    onlineStatusEnabled?: boolean;
    showOnLeaderboard?: boolean;
    showActivityPublicly?: boolean;
    notificationPrefs?: NotificationPrefs;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    lastActiveAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (patch.username !== undefined) {
    payload.username = sanitizeCommunityUsername(patch.username, 'CBC Learner');
  }
  if (patch.photoURL !== undefined) {
    payload.photoURL = sanitizeAvatarUrl(patch.photoURL);
  }
  if (patch.bio !== undefined) {
    payload.bio = clip(patch.bio, 280);
  }
  if (patch.classLevel !== undefined) {
    payload.classLevel = clip(patch.classLevel, 20);
  }
  if (patch.interests !== undefined) {
    payload.interests = patch.interests
      .map((i) => clip(i, 40))
      .filter(Boolean)
      .slice(0, 10);
  }
  if (patch.onlineStatusEnabled !== undefined) {
    payload.onlineStatusEnabled = Boolean(patch.onlineStatusEnabled);
  }
  if (patch.showOnLeaderboard !== undefined) {
    payload.showOnLeaderboard = Boolean(patch.showOnLeaderboard);
  }
  if (patch.showActivityPublicly !== undefined) {
    payload.showActivityPublicly = Boolean(patch.showActivityPublicly);
  }
  if (patch.notificationPrefs !== undefined) {
    payload.notificationPrefs = mergeNotificationPrefs(patch.notificationPrefs);
  }

  try {
    await updateDoc(doc(db, 'communityProfiles', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `communityProfiles/${uid}`);
  }
}

export async function listCommunityProfiles(maxCount = 100): Promise<CommunityProfileRecord[]> {
  try {
    const q = query(collection(db, 'communityProfiles'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as CommunityProfileRecord;
      return {
        ...data,
        badges: Array.isArray(data.badges) ? data.badges : [],
        interests: Array.isArray(data.interests) ? data.interests : [],
        notificationPrefs: mergeNotificationPrefs(data.notificationPrefs),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'communityProfiles');
  }
}

export async function adminSetUserSuspension(
  uid: string,
  isSuspended: boolean,
  reason?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'communityProfiles', uid), {
      isSuspended,
      suspensionReason: isSuspended ? clip(reason || 'Suspended by administrator.', 300) : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `communityProfiles/${uid}`);
  }
}

// =========================================================================
// Community Config (Admin-managed XP Rules & Limits)
// =========================================================================

export async function getCommunityConfig(): Promise<XpRuleConfig> {
  try {
    const snap = await getDoc(doc(db, 'communityConfig', 'settings'));
    if (!snap.exists()) return DEFAULT_COMMUNITY_CONFIG;
    const data = snap.data() as Partial<XpRuleConfig>;
    return {
      points: { ...DEFAULT_COMMUNITY_CONFIG.points, ...(data.points || {}) },
      dailyCaps: { ...DEFAULT_COMMUNITY_CONFIG.dailyCaps, ...(data.dailyCaps || {}) },
      totalDailyCap: Number(data.totalDailyCap) || DEFAULT_COMMUNITY_CONFIG.totalDailyCap,
      weeklyResetLabel: data.weeklyResetLabel || DEFAULT_COMMUNITY_CONFIG.weeklyResetLabel,
      leaderboardEnabled: data.leaderboardEnabled ?? DEFAULT_COMMUNITY_CONFIG.leaderboardEnabled,
      allowPublicProfiles: data.allowPublicProfiles ?? DEFAULT_COMMUNITY_CONFIG.allowPublicProfiles,
      guidelinesSummary: data.guidelinesSummary || DEFAULT_COMMUNITY_CONFIG.guidelinesSummary,
    };
  } catch {
    return DEFAULT_COMMUNITY_CONFIG;
  }
}

export async function saveCommunityConfig(config: XpRuleConfig): Promise<void> {
  try {
    await setDoc(doc(db, 'communityConfig', 'settings'), {
      points: config.points,
      dailyCaps: config.dailyCaps,
      totalDailyCap: Math.max(10, Math.min(1000, Math.round(config.totalDailyCap))),
      weeklyResetLabel: clip(config.weeklyResetLabel, 60) || 'Mondays (EAT)',
      leaderboardEnabled: Boolean(config.leaderboardEnabled),
      allowPublicProfiles: Boolean(config.allowPublicProfiles),
      guidelinesSummary: clip(config.guidelinesSummary, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'communityConfig/settings');
  }
}

// =========================================================================
// Discussion Rooms
// =========================================================================

export async function listCommunityRooms(): Promise<CommunityRoomRecord[]> {
  try {
    const q = query(collection(db, 'communityRooms'), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) {
      return DEFAULT_COMMUNITY_ROOMS.map((r) => ({ ...r, isLocked: false }));
    }
    const existingMap = new Map<string, CommunityRoomRecord>();
    for (const d of snap.docs) {
      const data = d.data() as Omit<CommunityRoomRecord, 'id'>;
      existingMap.set(d.id, { id: d.id, ...data, isLocked: Boolean(data.isLocked) });
    }
    // Always include default rooms so none disappear before admin sync
    for (const def of DEFAULT_COMMUNITY_ROOMS) {
      if (!existingMap.has(def.id)) {
        existingMap.set(def.id, { ...def, isLocked: false });
      }
    }
    return Array.from(existingMap.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  } catch {
    return DEFAULT_COMMUNITY_ROOMS.map((r) => ({ ...r, isLocked: false }));
  }
}

export async function saveCommunityRoomAdmin(room: CommunityRoomRecord): Promise<void> {
  const safeId = safeDocId(room.id, 'room');
  try {
    await setDoc(doc(db, 'communityRooms', safeId), {
      name: clip(room.name, 80),
      description: clip(room.description, 300),
      category: clip(room.category, 40) || 'Community',
      sortOrder: Math.max(0, Math.min(1000, Math.round(room.sortOrder))),
      isLocked: Boolean(room.isLocked),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `communityRooms/${safeId}`);
  }
}

// =========================================================================
// Real-Time Community Chat Messages & Typing
// =========================================================================

export function subscribeRoomMessages(
  roomId: string,
  onData: (messages: CommunityMessageRecord[], oldestDoc: QueryDocumentSnapshot | null) => void,
  onError?: (err: Error) => void,
  pageSize = 40
): Unsubscribe {
  const q = query(
    collection(db, 'communityRooms', roomId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(pageSize)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityMessageRecord, 'id'>) }))
        .reverse();
      const oldest = snap.docs.length >= pageSize ? snap.docs[snap.docs.length - 1] : null;
      onData(msgs, oldest);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function loadOlderRoomMessages(
  roomId: string,
  oldestDoc: QueryDocumentSnapshot,
  pageSize = 30
): Promise<{ messages: CommunityMessageRecord[]; nextOldest: QueryDocumentSnapshot | null }> {
  try {
    const q = query(
      collection(db, 'communityRooms', roomId, 'messages'),
      orderBy('createdAt', 'desc'),
      startAfter(oldestDoc),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    const messages = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityMessageRecord, 'id'>) }))
      .reverse();
    const nextOldest = snap.docs.length >= pageSize ? snap.docs[snap.docs.length - 1] : null;
    return { messages, nextOldest };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `communityRooms/${roomId}/messages`);
  }
}

export async function sendCommunityMessage(input: {
  roomId: string;
  roomName?: string;
  sender: { uid: string; username: string; role: CommunityRole; photoURL?: string };
  text: string;
  replyTo?: { id: string; senderId: string; senderName: string; text: string };
}): Promise<string> {
  const id = generateSafeId('cmsg');
  const safeRoom = safeDocId(input.roomId, 'general');
  const roomDef = DEFAULT_COMMUNITY_ROOMS.find((r) => r.id === safeRoom);
  const safeRoomName = clip(input.roomName || roomDef?.name || safeRoom, 80);
  const safeSenderName = sanitizeCommunityUsername(input.sender.username, 'CBC Learner');
  const avatar = sanitizeAvatarUrl(input.sender.photoURL);
  const safeText = clip(input.text, 1500);
  const nowMs = Math.floor(Date.now());
  const payload: Record<string, unknown> = {
    roomId: safeRoom,
    senderId: input.sender.uid,
    senderName: safeSenderName,
    senderRole: input.sender.role,
    text: safeText,
    edited: false,
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (avatar) payload.senderPhotoURL = avatar;
  if (input.replyTo) {
    payload.replyToId = clip(input.replyTo.id, 128);
    payload.replyToName = sanitizeCommunityUsername(input.replyTo.senderName, 'Member');
    payload.replyToExcerpt = clip(input.replyTo.text, 160);
  }
  try {
    await setDoc(doc(db, 'communityRooms', safeRoom, 'messages', id), payload);
    // Update single compact room status doc so all users who haven't seen this room are alerted
    void setDoc(doc(db, 'communityRoomStatus', safeRoom), {
      roomId: safeRoom,
      roomName: safeRoomName,
      lastMessageId: id,
      lastMessageSenderId: input.sender.uid,
      lastMessageSenderName: safeSenderName,
      lastMessageExcerpt: clip(safeText, 140),
      lastMessageAtMs: nowMs,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    // Create reply notification if replying to someone else
    if (input.replyTo && input.replyTo.senderId !== input.sender.uid) {
      void createNotification({
        recipientId: input.replyTo.senderId,
        actorId: input.sender.uid,
        actorName: safeSenderName,
        type: 'reply',
        title: 'New reply in community chat',
        body: `${safeSenderName} replied: "${clip(safeText, 120)}"`,
        targetPage: 'community',
        targetRef: safeRoom,
      }).catch(() => {});
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `communityRooms/${safeRoom}/messages/${id}`);
  }
}

export function subscribeAllRoomStatuses(
  onData: (statuses: CommunityRoomStatusRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'communityRoomStatus'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityRoomStatusRecord, 'id'>) }))
        .sort((a, b) => (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0));
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

// =========================================================================
// Direct Messages (1-to-1 Study Conversations)
// =========================================================================

export async function ensureDirectThread(
  me: { uid: string; username: string; role: CommunityRole },
  other: { uid: string; username: string; role: CommunityRole }
): Promise<DirectThreadRecord> {
  if (!me.uid || !other.uid || me.uid === other.uid) {
    throw new Error('Cannot start a direct message with yourself.');
  }
  const threadId = makeDirectThreadId(me.uid, other.uid);
  const [p0, p1] = [me.uid, other.uid].sort() as [string, string];
  const meName = sanitizeCommunityUsername(me.username, 'CBC Learner');
  const otherName = sanitizeCommunityUsername(other.username, 'Member');

  // Prefer listing user's threads first to avoid get() error on non-existent docs
  try {
    const existingList = await getDocs(
      query(
        collection(db, 'directThreads'),
        where('participants', 'array-contains', me.uid),
        limit(50)
      )
    );
    const found = existingList.docs.find((d) => d.id === threadId);
    if (found) {
      return { id: found.id, ...(found.data() as Omit<DirectThreadRecord, 'id'>) };
    }
  } catch {
    // Fall through to create attempt
  }

  const nowMs = Math.floor(Date.now());
  const payload = {
    participants: [p0, p1] as [string, string],
    participantInfo: {
      [me.uid]: { username: meName, role: me.role },
      [other.uid]: { username: otherName, role: other.role },
    },
    lastMessageText: '',
    lastMessageSenderId: '',
    lastMessageAtMs: 0,
    lastReadAtMs: {
      [me.uid]: nowMs,
      [other.uid]: 0,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'directThreads', threadId), payload);
    return {
      id: threadId,
      participants: payload.participants,
      participantInfo: payload.participantInfo,
      lastMessageText: '',
      lastMessageSenderId: '',
      lastMessageAtMs: 0,
      lastReadAtMs: payload.lastReadAtMs,
    };
  } catch (error) {
    // Handle concurrent creation by reading the newly created doc
    try {
      const snap = await getDoc(doc(db, 'directThreads', threadId));
      if (snap.exists()) {
        return { id: snap.id, ...(snap.data() as Omit<DirectThreadRecord, 'id'>) };
      }
    } catch {
      // Fall through to structured error
    }
    handleFirestoreError(error, OperationType.CREATE, `directThreads/${threadId}`);
  }
}

export function subscribeMyDirectThreads(
  uid: string,
  onData: (threads: DirectThreadRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'directThreads'),
    where('participants', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<DirectThreadRecord, 'id'>) }))
        .sort((a, b) => (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0));
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

export function subscribeDirectMessages(
  threadId: string,
  onData: (messages: DirectMessageRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'directThreads', threadId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessageRecord, 'id'>) }))
        .reverse();
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function sendDirectMessage(input: {
  thread: DirectThreadRecord;
  sender: { uid: string; username: string; role: CommunityRole };
  recipientId: string;
  text: string;
}): Promise<string> {
  const id = generateSafeId('dmsg');
  const safeSenderName = sanitizeCommunityUsername(input.sender.username, 'CBC Learner');
  const safeText = clip(input.text, 1500);
  const excerpt = clip(safeText, 160);
  const nowMs = Math.floor(Date.now());
  try {
    await setDoc(doc(db, 'directThreads', input.thread.id, 'messages', id), {
      threadId: input.thread.id,
      senderId: input.sender.uid,
      senderName: safeSenderName,
      senderRole: input.sender.role,
      text: safeText,
      edited: false,
      deleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nextRead = { ...(input.thread.lastReadAtMs || {}), [input.sender.uid]: nowMs };
    const nextInfo = {
      ...(input.thread.participantInfo || {}),
      [input.sender.uid]: { username: safeSenderName, role: input.sender.role },
    };
    await updateDoc(doc(db, 'directThreads', input.thread.id), {
      participantInfo: nextInfo,
      lastMessageText: excerpt,
      lastMessageSenderId: input.sender.uid,
      lastMessageAtMs: nowMs,
      lastReadAtMs: nextRead,
      updatedAt: serverTimestamp(),
    });
    if (input.recipientId && input.recipientId !== input.sender.uid) {
      void createNotification({
        recipientId: input.recipientId,
        actorId: input.sender.uid,
        actorName: safeSenderName,
        type: 'direct_message',
        title: `Message from ${safeSenderName}`,
        body: clip(safeText, 140),
        targetPage: 'community',
        targetRef: `dm:${input.thread.id}`,
      }).catch(() => {});
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `directThreads/${input.thread.id}/messages/${id}`);
  }
}

export async function markDirectThreadRead(thread: DirectThreadRecord, uid: string): Promise<void> {
  const prevRead = thread.lastReadAtMs?.[uid] || 0;
  const targetMs = Math.max(thread.lastMessageAtMs || 0, Math.floor(Date.now()));
  if (thread.lastMessageAtMs <= prevRead && prevRead > 0) return;
  try {
    await updateDoc(doc(db, 'directThreads', thread.id), {
      lastReadAtMs: { ...(thread.lastReadAtMs || {}), [uid]: targetMs },
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

export async function editDirectMessage(
  threadId: string,
  messageId: string,
  newText: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'directThreads', threadId, 'messages', messageId), {
      text: clip(newText, 1500),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `directThreads/${threadId}/messages/${messageId}`);
  }
}

export async function softDeleteDirectMessage(
  threadId: string,
  messageId: string
): Promise<void> {
  return deleteDirectMessage(threadId, messageId);
}

export async function editCommunityMessage(
  roomId: string,
  messageId: string,
  newText: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'communityRooms', roomId, 'messages', messageId), {
      text: clip(newText, 1500),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `communityRooms/${roomId}/messages/${messageId}`);
  }
}

export async function deleteCommunityMessage(
  roomId: string,
  messageId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityRooms', roomId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communityRooms/${roomId}/messages/${messageId}`);
  }
}

export async function deleteDirectMessage(
  threadId: string,
  messageId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'directThreads', threadId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `directThreads/${threadId}/messages/${messageId}`);
  }
}

export async function clearRoomMessagesAdmin(roomId: string): Promise<number> {
  const safeRoom = safeDocId(roomId, 'general');
  let totalDeleted = 0;
  try {
    for (let round = 0; round < 10; round++) {
      const snap = await getDocs(
        query(collection(db, 'communityRooms', safeRoom, 'messages'), limit(200))
      );
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
      await batch.commit();
      totalDeleted += snap.size;
      if (snap.size < 200) break;
    }
    // Clear compact room status so unread alerts reset everywhere
    await deleteDoc(doc(db, 'communityRoomStatus', safeRoom)).catch(() => {});
    return totalDeleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communityRooms/${safeRoom}/messages`);
  }
}

export async function clearAllRoomsMessagesAdmin(roomIds: string[]): Promise<number> {
  const uniqueIds = Array.from(
    new Set([...DEFAULT_COMMUNITY_ROOMS.map((r) => r.id), ...roomIds.filter(Boolean)])
  );
  let total = 0;
  for (const roomId of uniqueIds) {
    total += await clearRoomMessagesAdmin(roomId);
  }
  return total;
}

export async function clearDirectThreadMessagesAdmin(threadId: string): Promise<number> {
  let totalDeleted = 0;
  try {
    for (let round = 0; round < 10; round++) {
      const snap = await getDocs(
        query(collection(db, 'directThreads', threadId, 'messages'), limit(200))
      );
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
      await batch.commit();
      totalDeleted += snap.size;
      if (snap.size < 200) break;
    }
    await deleteDoc(doc(db, 'directThreads', threadId)).catch(() => {});
    return totalDeleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `directThreads/${threadId}/messages`);
  }
}

export async function clearAllDirectMessagesAdmin(): Promise<number> {
  let totalDeleted = 0;
  try {
    const threadsSnap = await getDocs(query(collection(db, 'directThreads'), limit(100)));
    for (const threadDoc of threadsSnap.docs) {
      totalDeleted += await clearDirectThreadMessagesAdmin(threadDoc.id);
    }
    return totalDeleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'directThreads');
  }
}

export async function softDeleteCommunityMessage(
  roomId: string,
  messageId: string
): Promise<void> {
  return deleteCommunityMessage(roomId, messageId);
}

export async function setTypingStatus(
  roomId: string,
  userId: string,
  username: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'communityRooms', roomId, 'typing', userId), {
      userId,
      username: sanitizeCommunityUsername(username, 'Member'),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal ephemeral indicator
  }
}

export async function clearTypingStatus(roomId: string, userId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityRooms', roomId, 'typing', userId));
  } catch {
    // Non-fatal
  }
}

export function subscribeRoomTyping(
  roomId: string,
  currentUid: string,
  onData: (users: TypingUserRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'communityRooms', roomId, 'typing'), limit(15));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const active = snap.docs
        .map((d) => d.data() as TypingUserRecord)
        .filter((u) => u.userId !== currentUid && now - (u.updatedAtMs || 0) < 9000);
      onData(active);
    },
    () => {
      onData([]);
    }
  );
}

// =========================================================================
// Blocks & Reports
// =========================================================================

export async function listMyBlocks(blockerId: string): Promise<CommunityBlockRecord[]> {
  try {
    const q = query(
      collection(db, 'communityBlocks'),
      where('blockerId', '==', blockerId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityBlockRecord, 'id'>) }));
  } catch {
    return [];
  }
}

export async function blockCommunityUser(
  blockerId: string,
  blockedId: string,
  blockedName: string
): Promise<void> {
  if (!blockerId || !blockedId || blockerId === blockedId) return;
  const id = safeDocId(`${blockerId}_${blockedId}`, 'blk');
  try {
    await setDoc(doc(db, 'communityBlocks', id), {
      blockerId,
      blockedId,
      blockedName: sanitizeCommunityUsername(blockedName, 'Member'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `communityBlocks/${id}`);
  }
}

export async function unblockCommunityUser(blockerId: string, blockedId: string): Promise<void> {
  const id = safeDocId(`${blockerId}_${blockedId}`, 'blk');
  try {
    await deleteDoc(doc(db, 'communityBlocks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communityBlocks/${id}`);
  }
}

export async function submitCommunityReport(input: {
  reporterId: string;
  targetType: 'message' | 'post' | 'comment' | 'profile';
  targetId: string;
  roomId?: string;
  targetUserId?: string;
  excerpt?: string;
  reason: string;
}): Promise<string> {
  const id = generateSafeId('crep');
  const payload: Record<string, unknown> = {
    reporterId: input.reporterId,
    targetType: input.targetType,
    targetId: clip(input.targetId, 128),
    reason: clip(input.reason, 500),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.roomId?.trim()) payload.roomId = clip(input.roomId, 64);
  if (input.targetUserId?.trim()) payload.targetUserId = clip(input.targetUserId, 128);
  if (input.excerpt?.trim()) payload.excerpt = clip(input.excerpt, 400);
  try {
    await setDoc(doc(db, 'communityReports', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `communityReports/${id}`);
  }
}

export async function listCommunityReportsAdmin(): Promise<CommunityReportRecord[]> {
  try {
    const q = query(collection(db, 'communityReports'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityReportRecord, 'id'>) }))
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'communityReports');
  }
}

export async function updateCommunityReportAdmin(
  reportId: string,
  status: CommunityReportRecord['status'],
  resolutionNote?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'communityReports', reportId), {
      status,
      resolutionNote: clip(resolutionNote, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `communityReports/${reportId}`);
  }
}

// =========================================================================
// XP Engine, Deduplication, Daily Limits & Achievements
// =========================================================================

export interface AwardXpResult {
  awarded: boolean;
  points: number;
  reason?: string;
  newTotalXP?: number;
  leveledUpTo?: CommunityLevelName | null;
  unlockedBadges: AchievementDef[];
}

export async function awardCommunityXp(input: {
  userId: string;
  activityType: XpActivityType;
  txKey: string;
  label: string;
}): Promise<AwardXpResult> {
  const empty: AwardXpResult = { awarded: false, points: 0, unlockedBadges: [] };
  if (!input.userId || !input.txKey) return empty;

  try {
    const [config, profile] = await Promise.all([
      getCommunityConfig(),
      getCommunityProfile(input.userId),
    ]);
    if (!profile) {
      return { ...empty, reason: 'No community profile found yet.' };
    }
    if (profile.isSuspended) {
      return { ...empty, reason: 'Account is currently restricted.' };
    }

    const basePoints = Math.max(
      1,
      Math.min(25, Math.round(config.points[input.activityType] ?? DEFAULT_COMMUNITY_CONFIG.points[input.activityType]))
    );
    const txId = safeDocId(`xp_${input.userId}_${input.txKey}`, 'xp');

    // Duplicate prevention via deterministic doc ID
    const existingTx = await getDoc(doc(db, 'xpTransactions', txId));
    if (existingTx.exists()) {
      return { ...empty, reason: 'Already awarded for this activity.' };
    }

    const dayKey = getUtcDayKey();
    const weekKey = getUtcWeekKey();
    const monthKey = getUtcMonthKey();

    // Check daily limits from today's transactions
    const todayQ = query(
      collection(db, 'xpTransactions'),
      where('userId', '==', input.userId),
      where('dayKey', '==', dayKey),
      limit(100)
    );
    const todaySnap = await getDocs(todayQ);
    let totalToday = 0;
    let typeToday = 0;
    for (const d of todaySnap.docs) {
      const t = d.data() as XpTransactionRecord;
      totalToday += Number(t.points) || 0;
      if (t.activityType === input.activityType) typeToday += Number(t.points) || 0;
    }

    const typeCap = config.dailyCaps[input.activityType] ?? DEFAULT_COMMUNITY_CONFIG.dailyCaps[input.activityType];
    if (typeToday + basePoints > typeCap || totalToday + basePoints > config.totalDailyCap) {
      return { ...empty, reason: 'Daily XP limit reached for today.' };
    }

    // Write immutable XP ledger entry
    await setDoc(doc(db, 'xpTransactions', txId), {
      userId: input.userId,
      txKey: clip(input.txKey, 128),
      dayKey,
      periodWeek: weekKey,
      periodMonth: monthKey,
      activityType: input.activityType,
      points: basePoints,
      label: clip(input.label, 120),
      flagged: false,
      createdAt: serverTimestamp(),
    });

    // Compute updated profile counters & XP
    const newTotalXP = (profile.totalXP || 0) + basePoints;
    const newWeeklyXP = profile.weeklyPeriodKey === weekKey ? (profile.weeklyXP || 0) + basePoints : basePoints;
    const newMonthlyXP =
      profile.monthlyPeriodKey === monthKey ? (profile.monthlyXP || 0) + basePoints : basePoints;
    const newActivities =
      (profile.activitiesCompleted || 0) +
      (input.activityType === 'learning_activity' || input.activityType === 'daily_goal' ? 1 : 0);
    const newContributions =
      (profile.contributionCount || 0) +
      (input.activityType === 'helpful_contribution' || input.activityType === 'helpful_recognition' ? 1 : 0);
    const newLessonPlans =
      (profile.lessonPlansCount || 0) +
      (input.activityType === 'lesson_plan' ||
      input.activityType === 'scheme_of_work' ||
      input.activityType === 'assessment_questions'
        ? 1
        : 0);
    const newQuizzes =
      (profile.quizzesCompleted || 0) + (input.activityType === 'quiz_completed' ? 1 : 0);

    const levelInfo = computeLevelFromXP(newTotalXP);
    const leveledUpTo = levelInfo.level !== profile.level ? levelInfo.level : null;

    const currentBadges = new Set(profile.badges || []);
    const computedIds = computeUnlockedBadgeIds({
      totalXP: newTotalXP,
      activitiesCompleted: newActivities,
      contributionCount: newContributions,
      quizzesCompleted: newQuizzes,
      lessonPlansCount: newLessonPlans,
    });
    const newlyUnlockedDefs: AchievementDef[] = [];
    for (const badgeId of computedIds) {
      if (!currentBadges.has(badgeId)) {
        const def = DEFAULT_ACHIEVEMENTS.find((b) => b.id === badgeId);
        if (def) {
          currentBadges.add(badgeId);
          newlyUnlockedDefs.push(def);
        }
      }
    }

    await updateDoc(doc(db, 'communityProfiles', input.userId), {
      totalXP: newTotalXP,
      weeklyXP: newWeeklyXP,
      weeklyPeriodKey: weekKey,
      monthlyXP: newMonthlyXP,
      monthlyPeriodKey: monthKey,
      level: levelInfo.level,
      badges: Array.from(currentBadges).slice(0, 20),
      activitiesCompleted: newActivities,
      contributionCount: newContributions,
      lessonPlansCount: newLessonPlans,
      quizzesCompleted: newQuizzes,
      lastActiveAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });

    // Save achievement docs & self notifications
    for (const def of newlyUnlockedDefs) {
      const achId = safeDocId(`${input.userId}_${def.id}`, 'ach');
      await setDoc(doc(db, 'userAchievements', achId), {
        userId: input.userId,
        badgeId: def.id,
        title: def.title,
        description: def.description,
        unlockedAt: serverTimestamp(),
      }).catch(() => {});

      if (profile.notificationPrefs?.achievements !== false) {
        await createNotification({
          recipientId: input.userId,
          type: 'achievement',
          title: `Badge Unlocked: ${def.title}`,
          body: def.description,
          targetPage: 'my-progress',
        }).catch(() => {});
      }
    }

    if (leveledUpTo && profile.notificationPrefs?.leaderboard !== false) {
      await createNotification({
        recipientId: input.userId,
        type: 'level_up',
        title: `Level Up: ${leveledUpTo}!`,
        body: `Congratulations! You reached ${newTotalXP} XP and advanced to ${leveledUpTo}.`,
        targetPage: 'my-progress',
      }).catch(() => {});
    }

    return {
      awarded: true,
      points: basePoints,
      newTotalXP,
      leveledUpTo,
      unlockedBadges: newlyUnlockedDefs,
    };
  } catch {
    return empty;
  }
}

export async function listUserXpTransactions(
  uid: string,
  maxCount = 100
): Promise<XpTransactionRecord[]> {
  try {
    const q = query(
      collection(db, 'xpTransactions'),
      where('userId', '==', uid),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<XpTransactionRecord, 'id'>) }))
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch {
    return [];
  }
}

export async function listAllXpTransactionsAdmin(
  maxCount = 120
): Promise<XpTransactionRecord[]> {
  try {
    const q = query(collection(db, 'xpTransactions'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<XpTransactionRecord, 'id'>) }))
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'xpTransactions');
  }
}

export async function flagXpTransactionAdmin(txId: string, flagged: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'xpTransactions', txId), { flagged });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `xpTransactions/${txId}`);
  }
}

// =========================================================================
// Activity Feed (Explicit Sharing Only), Reactions & Comments
// =========================================================================

export async function listActivityFeedPosts(
  pageSize = 20,
  afterDoc?: QueryDocumentSnapshot | null
): Promise<{ posts: ActivityFeedPostRecord[]; lastDoc: QueryDocumentSnapshot | null }> {
  try {
    const constraints = [orderBy('createdAt', 'desc'), limit(pageSize)];
    const q = afterDoc
      ? query(collection(db, 'activityFeed'), orderBy('createdAt', 'desc'), startAfter(afterDoc), limit(pageSize))
      : query(collection(db, 'activityFeed'), ...constraints);
    const snap = await getDocs(q);
    const posts = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ActivityFeedPostRecord, 'id'>),
    }));
    const sorted = [...posts].sort((a, b) => Number(b.pinned) - Number(a.pinned));
    const lastDoc = snap.docs.length >= pageSize ? snap.docs[snap.docs.length - 1] : null;
    return { posts: sorted, lastDoc };
  } catch {
    try {
      const q2 = query(collection(db, 'activityFeed'), limit(pageSize));
      const snap2 = await getDocs(q2);
      const posts = snap2.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityFeedPostRecord, 'id'>) }))
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            timestampToMs(b.createdAt) - timestampToMs(a.createdAt)
        );
      return { posts, lastDoc: null };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'activityFeed');
    }
  }
}

export async function createActivityPost(input: {
  author: { uid: string; username: string; role: CommunityRole; photoURL?: string };
  postType: ActivityPostType;
  title: string;
  body: string;
  resourceUrl?: string;
  pinned?: boolean;
}): Promise<string> {
  const id = generateSafeId('post');
  const avatar = sanitizeAvatarUrl(input.author.photoURL);
  const safeResUrl = input.resourceUrl?.trim() ? safeExternalUrl(input.resourceUrl) : null;
  const payload: Record<string, unknown> = {
    authorId: input.author.uid,
    authorName: sanitizeCommunityUsername(input.author.username, 'Member'),
    authorRole: input.author.role,
    postType: input.postType,
    title: clip(input.title, 120),
    body: clip(input.body, 1200),
    reactionsCount: 0,
    commentsCount: 0,
    pinned: Boolean(input.pinned && input.author.role === 'admin'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (avatar) payload.authorPhotoURL = avatar;
  if (safeResUrl) payload.resourceUrl = clip(safeResUrl, 300);

  try {
    await setDoc(doc(db, 'activityFeed', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityFeed/${id}`);
  }
}

export async function deleteActivityPost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'activityFeed', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `activityFeed/${postId}`);
  }
}

export async function togglePostReaction(input: {
  postId: string;
  postAuthorId: string;
  userId: string;
  actorName: string;
  emoji: string;
}): Promise<'added' | 'removed'> {
  const ref = doc(db, 'activityFeed', input.postId, 'reactions', input.userId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await deleteDoc(ref);
    await updateDoc(doc(db, 'activityFeed', input.postId), {
      reactionsCount: increment(-1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return 'removed';
  }
  await setDoc(ref, {
    userId: input.userId,
    emoji: clip(input.emoji || '👏', 16),
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'activityFeed', input.postId), {
    reactionsCount: increment(1),
    updatedAt: serverTimestamp(),
  }).catch(() => {});
  if (input.postAuthorId !== input.userId) {
    void createNotification({
      recipientId: input.postAuthorId,
      actorId: input.userId,
      actorName: sanitizeCommunityUsername(input.actorName, 'Member'),
      type: 'reaction',
      title: 'Someone liked your community post',
      body: `${sanitizeCommunityUsername(input.actorName, 'A learner')} reacted ${input.emoji} to your update.`,
      targetPage: 'community',
      targetRef: input.postId,
    }).catch(() => {});
  }
  return 'added';
}

export async function listMyReactionOnPost(postId: string, userId: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'activityFeed', postId, 'reactions', userId));
    return snap.exists() ? ((snap.data() as { emoji?: string }).emoji || '👏') : null;
  } catch {
    return null;
  }
}

export async function listPostComments(postId: string): Promise<ActivityCommentRecord[]> {
  try {
    const q = query(collection(db, 'activityFeed', postId, 'comments'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityCommentRecord, 'id'>) }))
      .sort((a, b) => timestampToMs(a.createdAt) - timestampToMs(b.createdAt));
  } catch {
    return [];
  }
}

export async function addPostComment(input: {
  postId: string;
  postAuthorId: string;
  author: { uid: string; username: string; role: CommunityRole };
  text: string;
}): Promise<string> {
  const id = generateSafeId('cmt');
  try {
    await setDoc(doc(db, 'activityFeed', input.postId, 'comments', id), {
      postId: input.postId,
      authorId: input.author.uid,
      authorName: sanitizeCommunityUsername(input.author.username, 'Member'),
      authorRole: input.author.role,
      text: clip(input.text, 600),
      deleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'activityFeed', input.postId), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    if (input.postAuthorId !== input.author.uid) {
      void createNotification({
        recipientId: input.postAuthorId,
        actorId: input.author.uid,
        actorName: sanitizeCommunityUsername(input.author.username, 'Member'),
        type: 'reply',
        title: 'New comment on your post',
        body: `${sanitizeCommunityUsername(input.author.username, 'Someone')} commented: "${clip(input.text, 120)}"`,
        targetPage: 'community',
        targetRef: input.postId,
      }).catch(() => {});
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityFeed/${input.postId}/comments/${id}`);
  }
}

export async function softDeletePostComment(postId: string, commentId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'activityFeed', postId, 'comments', commentId), {
      text: '[Comment removed]',
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `activityFeed/${postId}/comments/${commentId}`);
  }
}

// =========================================================================
// Notifications
// =========================================================================

export async function createNotification(input: {
  recipientId: string;
  actorId?: string;
  actorName?: string;
  type: NotificationType;
  title: string;
  body: string;
  targetPage?: string;
  targetRef?: string;
}): Promise<string> {
  const id = generateSafeId('ntf');
  const payload: Record<string, unknown> = {
    recipientId: input.recipientId,
    type: input.type,
    title: clip(input.title, 100),
    body: clip(input.body, 300),
    read: false,
    createdAt: serverTimestamp(),
  };
  if (input.actorId?.trim()) payload.actorId = clip(input.actorId, 128);
  if (input.actorName?.trim()) payload.actorName = clip(input.actorName, 48);
  if (input.targetPage?.trim()) payload.targetPage = clip(input.targetPage, 40);
  if (input.targetRef?.trim()) payload.targetRef = clip(input.targetRef, 128);

  try {
    await setDoc(doc(db, 'notifications', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export function subscribeMyNotifications(
  uid: string,
  onData: (items: NotificationRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('recipientId', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) }))
        .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch {
    // Non-fatal
  }
}

export async function markAllNotificationsRead(items: NotificationRecord[]): Promise<void> {
  const unread = items.filter((i) => !i.read);
  await Promise.all(unread.map((i) => markNotificationRead(i.id)));
}

export { endBefore };
