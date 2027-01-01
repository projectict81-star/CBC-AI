import {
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
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { awardCommunityXp } from './communityDb';
import { generateSafeId, safeExternalUrl } from './security';
import type {
  ConversationMode,
  CurriculumSnippet,
  EducationLevel,
  SupportedLanguage,
  TeacherResourceType,
  UserRole,
} from '../shared/curriculumData';
import type {
  DocumentLifecycleStatus,
  DocumentPurpose,
  EducationUpdatePromptSnippet,
  EducationVerificationStatus,
  SourceAccessMode,
  UpdateChangeType,
} from '../shared/curriculumUpdates';
import type {
  ExamItemMappingSnippet,
  ExamItemSourceType,
  ExamItemVerificationStatus,
} from '../shared/examItemIndex';
import { BUNDLED_SAMPLE_EXAM_ITEMS } from '../shared/examItemIndex';
import { readOffline, writeOffline } from './offlineStore';
import {
  applyLearningInteraction,
  createEmptyLearningProfile,
  type LearningInteractionUpdate,
  type StudentLearningProfile,
} from '../shared/learningProfile';
import {
  normalizeResearchUrl,
  type ResearchedResourceRecord,
  type ResearchedSourceType,
  type ResearchedStatus,
  type ResearchedTranscriptSource,
} from '../shared/educationalResources';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  role: UserRole;
  educationLevel: EducationLevel;
  classLevel: string;
  preferredLanguage: SupportedLanguage;
  schoolName?: string;
  primarySubject?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CurriculumDocRecord {
  id: string;
  title: string;
  sourceType:
    | 'NCDC Syllabus'
    | 'Teaching Guide'
    | 'Learning Framework'
    | 'Assessment Guideline'
    | 'Historical UNEB (Pre-CBC)';
  educationLevel: EducationLevel;
  classLevel: string;
  subject: string;
  topic: string;
  learningOutcome?: string;
  competency?: string;
  learningActivity?: string;
  assessmentStandard?: string;
  contentExcerpt: string;
  officialUrl?: string;
  sectionRef?: string;
  isRevisedCbc: boolean;
  visibility: 'public' | 'private';
  uploadedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TutorSessionRecord {
  id: string;
  userId: string;
  title: string;
  mode: ConversationMode;
  tutorKind: 'student' | 'math' | 'teacher';
  educationLevel: EducationLevel;
  classLevel: string;
  subject: string;
  topic: string;
  language: SupportedLanguage;
  masteryStatus: 'Exploring' | 'Needs Support' | 'Developing' | 'Mastered';
  messageCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TutorMessageRecord {
  id: string;
  sessionId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  language: SupportedLanguage;
  hasImage: boolean;
  curriculumAligned: boolean;
  sources?: Array<{ title: string; url: string; sectionRef?: string }>;
  createdAt?: Timestamp | null;
}

export interface LessonPlanRecord {
  id: string;
  ownerId: string;
  resourceType: TeacherResourceType;
  educationLevel: EducationLevel;
  classLevel: string;
  subject: string;
  topic: string;
  title: string;
  content: string;
  sourceNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AssessmentSetRecord {
  id: string;
  ownerId: string;
  title: string;
  educationLevel: EducationLevel;
  classLevel: string;
  subject: string;
  topic: string;
  difficulty: 'Foundational' | 'Standard CBC' | 'Challenging';
  format: string;
  totalMarks: number;
  isOfficialExam: boolean;
  visibility: 'private' | 'public';
  content: string;
  questions?: Array<Record<string, unknown>>;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PerformanceRecord {
  id: string;
  userId: string;
  classLevel: string;
  subject: string;
  topic: string;
  activityType: 'Tutor Check' | 'Math Practice' | 'CBC Scenario' | 'Assessment';
  score: number;
  maxScore: number;
  competencyLevel: 'Beginning' | 'Developing' | 'Proficient' | 'Exemplary';
  competencies?: string[];
  evidenceNote?: string;
  recommendation?: string;
  createdAt?: Timestamp | null;
}

export interface QualityReportRecord {
  id: string;
  reporterId: string;
  subject: string;
  classLevel: string;
  topic: string;
  issueType:
    | 'Curriculum Mismatch'
    | 'Math Calculation Error'
    | 'Old vs CBC Confusion'
    | 'Translation Issue'
    | 'Other';
  excerpt: string;
  details: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SchoolRecord {
  id: string;
  name: string;
  district: string;
  level: 'Primary' | 'Secondary' | 'Mixed';
  visibility: 'public' | 'private';
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

function makeId(prefix: string): string {
  return generateSafeId(prefix);
}

function clip(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

// Users
export async function getUserProfile(uid: string): Promise<UserProfileRecord | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfileRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createOrUpdateUserProfile(
  uid: string,
  email: string,
  input: {
    displayName: string;
    role: 'student' | 'teacher' | 'admin';
    educationLevel: EducationLevel;
    classLevel: string;
    preferredLanguage: SupportedLanguage;
    schoolName?: string;
    primarySubject?: string;
  },
  isExisting: boolean,
  allowAdminRole = false
): Promise<UserProfileRecord> {
  const path = `users/${uid}`;
  const safeRole: UserRole =
    input.role === 'admin' && allowAdminRole
      ? 'admin'
      : input.role === 'teacher'
      ? 'teacher'
      : 'student';

  try {
    if (!isExisting) {
      const payload: Record<string, unknown> = {
        uid,
        displayName: clip(input.displayName, 120) || 'Learner',
        role: safeRole,
        educationLevel: input.educationLevel,
        classLevel: clip(input.classLevel, 20) || 'S1',
        preferredLanguage: input.preferredLanguage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.schoolName?.trim()) payload.schoolName = clip(input.schoolName, 160);
      if (input.primarySubject?.trim()) payload.primarySubject = clip(input.primarySubject, 80);
      await setDoc(doc(db, 'users', uid), payload);
    } else {
      const payload: Record<string, unknown> = {
        displayName: clip(input.displayName, 120) || 'Learner',
        educationLevel: input.educationLevel,
        classLevel: clip(input.classLevel, 20) || 'S1',
        preferredLanguage: input.preferredLanguage,
        updatedAt: serverTimestamp(),
      };
      if (allowAdminRole || safeRole === 'student' || safeRole === 'teacher') {
        payload.role = safeRole;
      }
      if (input.schoolName !== undefined) payload.schoolName = clip(input.schoolName, 160);
      if (input.primarySubject !== undefined) payload.primarySubject = clip(input.primarySubject, 80);
      await updateDoc(doc(db, 'users', uid), payload);
    }

    // Isolated PII document
    if (email) {
      const infoRef = doc(db, 'users', uid, 'private', 'info');
      const infoSnap = await getDoc(infoRef);
      if (!infoSnap.exists()) {
        await setDoc(infoRef, {
          uid,
          email: clip(email, 200),
          updatedAt: serverTimestamp(),
        });
      }
    }

    return {
      uid,
      displayName: clip(input.displayName, 120) || 'Learner',
      role: safeRole,
      educationLevel: input.educationLevel,
      classLevel: clip(input.classLevel, 20) || 'S1',
      preferredLanguage: input.preferredLanguage,
      schoolName: clip(input.schoolName, 160),
      primarySubject: clip(input.primarySubject, 80),
    };
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function listAllUsersAdmin(): Promise<UserProfileRecord[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfileRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

// Curriculum Knowledge Base
export async function listCurriculumDocs(): Promise<CurriculumDocRecord[]> {
  try {
    const q = query(
      collection(db, 'curriculumDocs'),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CurriculumDocRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'curriculumDocs');
  }
}

export async function saveCurriculumDoc(
  uid: string,
  input: Omit<CurriculumDocRecord, 'id' | 'uploadedBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('ncdc');
  const path = `curriculumDocs/${id}`;
  try {
    const payload: Record<string, unknown> = {
      title: clip(input.title, 200),
      sourceType: input.sourceType,
      educationLevel: input.educationLevel,
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      topic: clip(input.topic, 160),
      contentExcerpt: clip(input.contentExcerpt, 6000),
      isRevisedCbc: Boolean(input.isRevisedCbc),
      visibility: input.visibility || 'public',
      uploadedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.learningOutcome?.trim()) payload.learningOutcome = clip(input.learningOutcome, 1000);
    if (input.competency?.trim()) payload.competency = clip(input.competency, 800);
    if (input.learningActivity?.trim()) payload.learningActivity = clip(input.learningActivity, 1200);
    if (input.assessmentStandard?.trim()) payload.assessmentStandard = clip(input.assessmentStandard, 1000);
    if (input.officialUrl?.trim()) {
      const safeUrl = safeExternalUrl(input.officialUrl);
      if (safeUrl) payload.officialUrl = clip(safeUrl, 300);
    }
    if (input.sectionRef?.trim()) payload.sectionRef = clip(input.sectionRef, 120);
    await setDoc(doc(db, 'curriculumDocs', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCurriculumDoc(docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'curriculumDocs', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `curriculumDocs/${docId}`);
  }
}

// Retrieve matching curriculum snippets client-side for server RAG grounding
export function matchCurriculumSnippets(
  docs: CurriculumDocRecord[],
  criteria: { classLevel: string; subject: string; topic: string; queryText?: string }
): CurriculumSnippet[] {
  const qWords = `${criteria.subject} ${criteria.topic} ${criteria.queryText || ''}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

  return docs
    .map((d) => {
      let score = 0;
      if (d.classLevel.toLowerCase() === criteria.classLevel.toLowerCase()) score += 5;
      if (d.subject.toLowerCase().includes(criteria.subject.toLowerCase()) || criteria.subject.toLowerCase().includes(d.subject.toLowerCase())) score += 6;
      const hay = `${d.title} ${d.topic} ${d.learningOutcome || ''} ${d.competency || ''} ${d.contentExcerpt}`.toLowerCase();
      for (const word of qWords) {
        if (hay.includes(word)) score += 1;
      }
      return { doc: d, score };
    })
    .filter((x) => x.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ doc: d }) => ({
      title: d.title,
      sourceType: d.sourceType,
      classLevel: d.classLevel,
      subject: d.subject,
      topic: d.topic,
      learningOutcome: d.learningOutcome,
      competency: d.competency,
      sectionRef: d.sectionRef,
      officialUrl: d.officialUrl,
      isRevisedCbc: d.isRevisedCbc,
      contentExcerpt: d.contentExcerpt,
    }));
}

// Tutor Sessions & Messages
export async function listTutorSessions(
  uid: string,
  tutorKind?: 'student' | 'math' | 'teacher'
): Promise<TutorSessionRecord[]> {
  try {
    const q = query(
      collection(db, 'tutorSessions'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TutorSessionRecord, 'id'>),
    }));
    return tutorKind ? all.filter((s) => s.tutorKind === tutorKind) : all;
  } catch (error) {
    // Fallback without orderBy if composite index not yet built
    try {
      const q2 = query(collection(db, 'tutorSessions'), where('userId', '==', uid), limit(30));
      const snap2 = await getDocs(q2);
      const all2 = snap2.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TutorSessionRecord, 'id'>),
      }));
      return tutorKind ? all2.filter((s) => s.tutorKind === tutorKind) : all2;
    } catch (e2) {
      handleFirestoreError(e2, OperationType.LIST, 'tutorSessions');
    }
  }
}

export async function createTutorSession(
  uid: string,
  input: {
    title: string;
    mode: ConversationMode;
    tutorKind: 'student' | 'math' | 'teacher';
    educationLevel: EducationLevel;
    classLevel: string;
    subject: string;
    topic: string;
    language: SupportedLanguage;
  }
): Promise<string> {
  const id = makeId('sess');
  const path = `tutorSessions/${id}`;
  try {
    await setDoc(doc(db, 'tutorSessions', id), {
      userId: uid,
      title: clip(input.title, 180) || 'Learning Session',
      mode: input.mode,
      tutorKind: input.tutorKind,
      educationLevel: input.educationLevel,
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      topic: clip(input.topic, 160),
      language: input.language,
      masteryStatus: 'Exploring',
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTutorSessionProgress(
  sessionId: string,
  patch: {
    masteryStatus?: TutorSessionRecord['masteryStatus'];
    messageCount?: number;
    mode?: ConversationMode;
    language?: SupportedLanguage;
  }
): Promise<void> {
  const path = `tutorSessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'tutorSessions', sessionId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listSessionMessages(uid: string, sessionId: string): Promise<TutorMessageRecord[]> {
  const path = `tutorSessions/${sessionId}/messages`;
  try {
    const q = query(
      collection(db, 'tutorSessions', sessionId, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TutorMessageRecord, 'id'>),
    }));
  } catch (error) {
    try {
      const q2 = query(
        collection(db, 'tutorSessions', sessionId, 'messages'),
        where('userId', '==', uid),
        limit(100)
      );
      const snap2 = await getDocs(q2);
      return snap2.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TutorMessageRecord, 'id'>),
      }));
    } catch (e2) {
      handleFirestoreError(e2, OperationType.LIST, path);
    }
  }
}

export async function addSessionMessage(
  uid: string,
  sessionId: string,
  input: {
    role: 'user' | 'assistant';
    content: string;
    language: SupportedLanguage;
    hasImage: boolean;
    curriculumAligned: boolean;
    sources?: Array<{ title: string; url: string; sectionRef?: string }>;
  }
): Promise<string> {
  const id = makeId('msg');
  const path = `tutorSessions/${sessionId}/messages/${id}`;
  try {
    const payload: Record<string, unknown> = {
      sessionId,
      userId: uid,
      role: input.role,
      content: clip(input.content, 20000),
      language: input.language,
      hasImage: Boolean(input.hasImage),
      curriculumAligned: Boolean(input.curriculumAligned),
      createdAt: serverTimestamp(),
    };
    if (input.sources && input.sources.length > 0) {
      payload.sources = input.sources.slice(0, 10).map((s) => ({
        title: clip(s.title, 180),
        url: clip(safeExternalUrl(s.url) || 'https://ncdc.go.ug/', 300),
      }));
    }
    await setDoc(doc(db, 'tutorSessions', sessionId, 'messages', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const inFlightSessionDeletes = new Set<string>();

export async function deleteTutorSession(sessionId: string): Promise<void> {
  if (!sessionId || inFlightSessionDeletes.has(sessionId)) return;
  inFlightSessionDeletes.add(sessionId);
  try {
    await deleteDoc(doc(db, 'tutorSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tutorSessions/${sessionId}`);
  } finally {
    inFlightSessionDeletes.delete(sessionId);
  }
}

// Teacher Lesson Plans & Resources
export async function listLessonPlans(uid: string): Promise<LessonPlanRecord[]> {
  try {
    const q = query(collection(db, 'lessonPlans'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LessonPlanRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lessonPlans');
  }
}

export async function saveLessonPlan(
  uid: string,
  input: Omit<LessonPlanRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('plan');
  const path = `lessonPlans/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      resourceType: input.resourceType,
      educationLevel: input.educationLevel,
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      topic: clip(input.topic, 160),
      title: clip(input.title, 200),
      content: clip(input.content, 30000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.sourceNote?.trim()) payload.sourceNote = clip(input.sourceNote, 500);
    await setDoc(doc(db, 'lessonPlans', id), payload);
    const isScheme = String(input.resourceType || '').toLowerCase().includes('scheme');
    void awardCommunityXp({
      userId: uid,
      activityType: isScheme ? 'scheme_of_work' : 'lesson_plan',
      txKey: `plan_${id}`,
      label: `Created ${input.resourceType}: ${clip(input.topic, 60)}`,
    }).catch(() => {});
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteLessonPlan(planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lessonPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lessonPlans/${planId}`);
  }
}

// Assessments & CBC Question Sets
export async function listAssessments(uid: string): Promise<AssessmentSetRecord[]> {
  try {
    const q = query(collection(db, 'assessments'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssessmentSetRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'assessments');
  }
}

export async function saveAssessmentSet(
  uid: string,
  input: Omit<AssessmentSetRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('asmt');
  const path = `assessments/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      title: clip(input.title, 200),
      educationLevel: input.educationLevel,
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      topic: clip(input.topic, 160),
      difficulty: input.difficulty,
      format: clip(input.format, 60),
      totalMarks: Math.max(1, Math.min(500, Math.round(input.totalMarks || 10))),
      isOfficialExam: false,
      visibility: input.visibility || 'private',
      content: clip(input.content, 30000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.questions && input.questions.length > 0) {
      payload.questions = input.questions.slice(0, 20);
    }
    await setDoc(doc(db, 'assessments', id), payload);
    void awardCommunityXp({
      userId: uid,
      activityType: 'assessment_questions',
      txKey: `asmt_${id}`,
      label: `Created assessment: ${clip(input.topic, 60)}`,
    }).catch(() => {});
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAssessmentSet(assessmentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'assessments', assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assessments/${assessmentId}`);
  }
}

// Performance Records
export async function listPerformanceRecords(uid: string): Promise<PerformanceRecord[]> {
  try {
    const q = query(collection(db, 'performanceRecords'), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'performanceRecords');
  }
}

export async function savePerformanceRecord(
  uid: string,
  input: Omit<PerformanceRecord, 'id' | 'userId' | 'createdAt'>
): Promise<string> {
  const id = makeId('perf');
  const path = `performanceRecords/${id}`;
  const maxScore = Math.max(1, Number(input.maxScore) || 10);
  const score = Math.max(0, Math.min(maxScore, Number(input.score) || 0));
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      topic: clip(input.topic, 160),
      activityType: input.activityType,
      score,
      maxScore,
      competencyLevel: input.competencyLevel,
      createdAt: serverTimestamp(),
    };
    if (input.competencies && input.competencies.length > 0) {
      payload.competencies = input.competencies.slice(0, 10).map((c) => clip(c, 80));
    }
    if (input.evidenceNote?.trim()) payload.evidenceNote = clip(input.evidenceNote, 1000);
    if (input.recommendation?.trim()) payload.recommendation = clip(input.recommendation, 1000);
    await setDoc(doc(db, 'performanceRecords', id), payload);
    void awardCommunityXp({
      userId: uid,
      activityType: 'learning_activity',
      txKey: `perf_${id}`,
      label: `Completed ${input.activityType}: ${clip(input.topic, 60)}`,
    }).catch(() => {});
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Quality Feedback Reports
export async function submitQualityReport(
  uid: string,
  input: Omit<QualityReportRecord, 'id' | 'reporterId' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('qrep');
  const path = `qualityReports/${id}`;
  try {
    await setDoc(doc(db, 'qualityReports', id), {
      reporterId: uid,
      subject: clip(input.subject, 80) || 'General',
      classLevel: clip(input.classLevel, 20) || 'S1',
      topic: clip(input.topic, 160) || 'General',
      issueType: input.issueType,
      excerpt: clip(input.excerpt, 2000),
      details: clip(input.details, 2000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listQualityReportsAdmin(): Promise<QualityReportRecord[]> {
  try {
    const q = query(collection(db, 'qualityReports'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QualityReportRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'qualityReports');
  }
}

export async function updateQualityReportStatus(
  reportId: string,
  status: 'open' | 'reviewed' | 'resolved'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'qualityReports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `qualityReports/${reportId}`);
  }
}

// Schools (Admin)
export async function listSchools(): Promise<SchoolRecord[]> {
  try {
    const q = query(collection(db, 'schools'), where('visibility', '==', 'public'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schools');
  }
}

export async function saveSchool(
  uid: string,
  input: { name: string; district: string; level: 'Primary' | 'Secondary' | 'Mixed' }
): Promise<string> {
  const id = makeId('sch');
  try {
    await setDoc(doc(db, 'schools', id), {
      name: clip(input.name, 160),
      district: clip(input.district, 100),
      level: input.level,
      visibility: 'public',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `schools/${id}`);
  }
}

// Subject Answering Techniques Database
export interface AnsweringTechniqueRecord {
  id: string;
  subject: string;
  educationLevel: EducationLevel;
  classLevel: string;
  topic: string;
  learningOutcome?: string;
  curriculumVersion?: string;
  assessmentFormat?: string;
  itemNumber?: string;
  itemType?: string;
  questionStructure?: string;
  exampleQuestion?: string;
  commandWord: string;
  answeringApproach: string;
  sentenceStarters?: string[];
  developedExample?: string;
  commonMistakes?: string;
  assessmentCriteria?: string;
  markingGuide?: string;
  sourceDocument?: string;
  sourcePage?: string;
  verificationStatus: 'Verified' | 'Teacher Suggested' | 'Pending Review';
  visibility: 'public' | 'private';
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function listAnsweringTechniques(): Promise<AnsweringTechniqueRecord[]> {
  try {
    const q = query(
      collection(db, 'answeringTechniques'),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AnsweringTechniqueRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'answeringTechniques');
  }
}

export function matchVerifiedTechniques(
  techniques: AnsweringTechniqueRecord[],
  opts: { subject: string; classLevel?: string; queryText: string; commandWord?: string }
): Array<{
  subject: string;
  classLevel: string;
  topic: string;
  commandWord: string;
  answeringApproach: string;
  commonMistakes?: string;
  markingGuide?: string;
  sourceDocument?: string;
  sourcePage?: string;
  verificationStatus: string;
  curriculumVersion?: string;
  assessmentFormat?: string;
  itemNumber?: string;
  itemType?: string;
  questionStructure?: string;
  exampleQuestion?: string;
}> {
  if (!techniques.length) return [];
  const subNorm = opts.subject.toLowerCase().trim();
  const qNorm = opts.queryText.toLowerCase();
  const cmdNorm = (opts.commandWord || '').toUpperCase().trim();
  const qWords = qNorm
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  const scored = techniques
    .map((t) => {
      const tSub = t.subject.toLowerCase();
      let score = 0;
      if (tSub === subNorm || tSub.includes(subNorm) || subNorm.includes(tSub)) score += 6;
      if (score === 0) return { t, score: 0 };

      if (t.verificationStatus === 'Verified') score += 3;
      if (opts.classLevel && t.classLevel.toLowerCase() === opts.classLevel.toLowerCase()) score += 2;
      if (cmdNorm && t.commandWord.toUpperCase() === cmdNorm) score += 3;
      if (t.itemNumber && qNorm.includes(t.itemNumber.toLowerCase())) score += 6;
      if (t.itemType && qNorm.includes(t.itemType.toLowerCase().slice(0, 12))) score += 4;
      const blob = `${t.topic} ${t.itemType || ''} ${t.assessmentFormat || ''} ${t.answeringApproach}`.toLowerCase();
      for (const w of qWords.slice(0, 12)) {
        if (blob.includes(w)) score += 1;
      }
      return { t, score };
    })
    .filter((x) => x.score >= 6)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return scored.map(({ t }) => ({
    subject: clip(t.subject, 80),
    classLevel: clip(t.classLevel, 20),
    topic: clip(t.topic, 160),
    commandWord: clip(t.commandWord, 40),
    answeringApproach: clip(t.answeringApproach, 1600),
    ...(t.commonMistakes ? { commonMistakes: clip(t.commonMistakes, 600) } : {}),
    ...(t.markingGuide ? { markingGuide: clip(t.markingGuide, 600) } : {}),
    ...(t.sourceDocument ? { sourceDocument: clip(t.sourceDocument, 200) } : {}),
    ...(t.sourcePage ? { sourcePage: clip(t.sourcePage, 60) } : {}),
    verificationStatus: t.verificationStatus,
    ...(t.curriculumVersion ? { curriculumVersion: clip(t.curriculumVersion, 120) } : {}),
    ...(t.assessmentFormat ? { assessmentFormat: clip(t.assessmentFormat, 160) } : {}),
    ...(t.itemNumber ? { itemNumber: clip(t.itemNumber, 40) } : {}),
    ...(t.itemType ? { itemType: clip(t.itemType, 120) } : {}),
    ...(t.questionStructure ? { questionStructure: clip(t.questionStructure, 600) } : {}),
    ...(t.exampleQuestion ? { exampleQuestion: clip(t.exampleQuestion, 600) } : {}),
  }));
}

export async function saveAnsweringTechnique(
  uid: string,
  input: Omit<AnsweringTechniqueRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('tech');
  const path = `answeringTechniques/${id}`;
  try {
    const payload: Record<string, unknown> = {
      subject: clip(input.subject, 80),
      educationLevel: input.educationLevel,
      classLevel: clip(input.classLevel, 20),
      topic: clip(input.topic, 160),
      commandWord: clip(input.commandWord, 40).toUpperCase(),
      answeringApproach: clip(input.answeringApproach, 2000),
      verificationStatus: input.verificationStatus,
      visibility: input.visibility || 'public',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.learningOutcome?.trim()) payload.learningOutcome = clip(input.learningOutcome, 800);
    if (input.curriculumVersion?.trim()) payload.curriculumVersion = clip(input.curriculumVersion, 120);
    if (input.assessmentFormat?.trim()) payload.assessmentFormat = clip(input.assessmentFormat, 160);
    if (input.itemNumber?.trim()) payload.itemNumber = clip(input.itemNumber, 40);
    if (input.itemType?.trim()) payload.itemType = clip(input.itemType, 120);
    if (input.questionStructure?.trim()) payload.questionStructure = clip(input.questionStructure, 1200);
    if (input.exampleQuestion?.trim()) payload.exampleQuestion = clip(input.exampleQuestion, 1500);
    if (input.sentenceStarters && input.sentenceStarters.length > 0) {
      payload.sentenceStarters = input.sentenceStarters
        .map((s) => clip(s, 200))
        .filter(Boolean)
        .slice(0, 10);
    }
    if (input.developedExample?.trim()) payload.developedExample = clip(input.developedExample, 3000);
    if (input.commonMistakes?.trim()) payload.commonMistakes = clip(input.commonMistakes, 1200);
    if (input.assessmentCriteria?.trim()) payload.assessmentCriteria = clip(input.assessmentCriteria, 1200);
    if (input.markingGuide?.trim()) payload.markingGuide = clip(input.markingGuide, 1500);
    if (input.sourceDocument?.trim()) payload.sourceDocument = clip(input.sourceDocument, 240);
    if (input.sourcePage?.trim()) payload.sourcePage = clip(input.sourcePage, 60);

    await setDoc(doc(db, 'answeringTechniques', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnsweringTechniqueVerification(
  id: string,
  verificationStatus: AnsweringTechniqueRecord['verificationStatus']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'answeringTechniques', id), {
      verificationStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `answeringTechniques/${id}`);
  }
}

export async function deleteAnsweringTechnique(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'answeringTechniques', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `answeringTechniques/${id}`);
  }
}

// =========================================================================
// UNEB Examination Master Upgrade Collections
// =========================================================================

export type QuestionSourceStatus = 'official_past_paper' | 'sample_item' | 'ai_practice';
export type QuestionBankType =
  | 'MCQ'
  | 'Structured'
  | 'Short Answer'
  | 'Essay'
  | 'Scenario-Based'
  | 'Mathematics'
  | 'Practical';

export interface QuestionBankItemRecord {
  id: string;
  classLevel: string;
  educationLevel: EducationLevel;
  subject: string;
  topic: string;
  subtopic?: string;
  year: number;
  difficulty: 'Foundational' | 'Standard CBC' | 'Challenging';
  marks: number;
  questionType: QuestionBankType;
  sourceStatus: QuestionSourceStatus;
  sourceLabel?: string;
  commandWord?: string;
  questionText: string;
  options?: string[];
  suggestedAnswer?: string;
  markingGuide?: string;
  explanation?: string;
  visibility: 'public' | 'private';
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function listQuestionBankItems(): Promise<QuestionBankItemRecord[]> {
  try {
    const q = query(
      collection(db, 'questionBankItems'),
      where('visibility', '==', 'public'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<QuestionBankItemRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'questionBankItems');
  }
}

export async function saveQuestionBankItem(
  uid: string,
  input: Omit<QuestionBankItemRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('qb');
  const path = `questionBankItems/${id}`;
  try {
    const payload: Record<string, unknown> = {
      classLevel: clip(input.classLevel, 20),
      educationLevel: input.educationLevel,
      subject: clip(input.subject, 80),
      topic: clip(input.topic, 160),
      year: Math.max(1990, Math.min(2040, Math.round(input.year))),
      difficulty: input.difficulty,
      marks: Math.max(1, Math.min(100, Math.round(input.marks))),
      questionType: input.questionType,
      sourceStatus: input.sourceStatus,
      questionText: clip(input.questionText, 4000),
      visibility: input.visibility || 'public',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.subtopic?.trim()) payload.subtopic = clip(input.subtopic, 160);
    if (input.sourceLabel?.trim()) payload.sourceLabel = clip(input.sourceLabel, 200);
    if (input.commandWord?.trim()) payload.commandWord = clip(input.commandWord, 40).toUpperCase();
    if (input.options && input.options.length > 0) {
      payload.options = input.options.map((o) => clip(o, 400)).slice(0, 6);
    }
    if (input.suggestedAnswer?.trim()) payload.suggestedAnswer = clip(input.suggestedAnswer, 6000);
    if (input.markingGuide?.trim()) payload.markingGuide = clip(input.markingGuide, 4000);
    if (input.explanation?.trim()) payload.explanation = clip(input.explanation, 4000);
    await setDoc(doc(db, 'questionBankItems', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQuestionBankItem(
  id: string,
  input: Partial<Omit<QuestionBankItemRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `questionBankItems/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.classLevel !== undefined) payload.classLevel = clip(input.classLevel, 20);
    if (input.educationLevel !== undefined) payload.educationLevel = input.educationLevel;
    if (input.subject !== undefined) payload.subject = clip(input.subject, 80);
    if (input.topic !== undefined) payload.topic = clip(input.topic, 160);
    if (input.subtopic !== undefined) payload.subtopic = clip(input.subtopic, 160);
    if (input.year !== undefined) payload.year = Math.max(1990, Math.min(2040, Math.round(input.year)));
    if (input.difficulty !== undefined) payload.difficulty = input.difficulty;
    if (input.marks !== undefined) payload.marks = Math.max(1, Math.min(100, Math.round(input.marks)));
    if (input.questionType !== undefined) payload.questionType = input.questionType;
    if (input.sourceStatus !== undefined) payload.sourceStatus = input.sourceStatus;
    if (input.sourceLabel !== undefined) payload.sourceLabel = clip(input.sourceLabel, 200);
    if (input.commandWord !== undefined) payload.commandWord = clip(input.commandWord, 40).toUpperCase();
    if (input.questionText !== undefined) payload.questionText = clip(input.questionText, 4000);
    if (input.options !== undefined) payload.options = input.options.map((o) => clip(o, 400)).slice(0, 6);
    if (input.suggestedAnswer !== undefined) payload.suggestedAnswer = clip(input.suggestedAnswer, 6000);
    if (input.markingGuide !== undefined) payload.markingGuide = clip(input.markingGuide, 4000);
    if (input.explanation !== undefined) payload.explanation = clip(input.explanation, 4000);
    if (input.visibility !== undefined) payload.visibility = input.visibility;
    await updateDoc(doc(db, 'questionBankItems', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuestionBankItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'questionBankItems', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `questionBankItems/${id}`);
  }
}

export interface ExamAnswerRecord {
  questionNumber: number;
  questionText: string;
  studentAnswer: string;
  marks: number;
  estimatedScore: number;
  feedback: string;
  improvedAnswer: string;
}

export interface ExamAttemptRecord {
  id: string;
  userId: string;
  title: string;
  classLevel: string;
  subject: string;
  topic?: string;
  durationMinutes: number;
  totalMarks: number;
  estimatedScore: number;
  percentage: number;
  isEstimate: boolean;
  status: 'completed' | 'timed_out';
  reviewSummary?: string;
  weakAreas?: string[];
  answers?: ExamAnswerRecord[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function listExamAttempts(uid: string): Promise<ExamAttemptRecord[]> {
  try {
    const q = query(
      collection(db, 'examAttempts'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ExamAttemptRecord, 'id'>),
    }));
  } catch {
    try {
      const q = query(
        collection(db, 'examAttempts'),
        where('userId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ExamAttemptRecord, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'examAttempts');
    }
  }
}

export async function saveExamAttempt(
  uid: string,
  input: Omit<ExamAttemptRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('exam');
  const path = `examAttempts/${id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      title: clip(input.title, 200),
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      durationMinutes: Math.max(1, Math.min(300, Math.round(input.durationMinutes))),
      totalMarks: Math.max(1, Math.min(300, Math.round(input.totalMarks))),
      estimatedScore: Math.max(0, Math.min(300, Number(input.estimatedScore) || 0)),
      percentage: Math.max(0, Math.min(100, Number(input.percentage) || 0)),
      isEstimate: true,
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.topic?.trim()) payload.topic = clip(input.topic, 160);
    if (input.reviewSummary?.trim()) payload.reviewSummary = clip(input.reviewSummary, 4000);
    if (input.weakAreas && input.weakAreas.length > 0) {
      payload.weakAreas = input.weakAreas.map((w) => clip(w, 160)).slice(0, 20);
    }
    if (input.answers && input.answers.length > 0) {
      payload.answers = input.answers.slice(0, 40).map((a) => ({
        questionNumber: a.questionNumber,
        questionText: clip(a.questionText, 1000),
        studentAnswer: clip(a.studentAnswer, 1500),
        marks: a.marks,
        estimatedScore: a.estimatedScore,
        feedback: clip(a.feedback, 800),
        improvedAnswer: clip(a.improvedAnswer, 1200),
      }));
    }
    await setDoc(doc(db, 'examAttempts', id), payload);
    void awardCommunityXp({
      userId: uid,
      activityType: 'quiz_completed',
      txKey: `exam_${id}`,
      label: `Completed exam: ${clip(input.subject, 60)}`,
    }).catch(() => {});
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface MistakeEntryRecord {
  id: string;
  userId: string;
  classLevel: string;
  subject: string;
  topic: string;
  originalQuestion: string;
  studentAnswer?: string;
  improvedAnswer?: string;
  explanation?: string;
  recommendedRevision?: string;
  mastered: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function listMistakes(uid: string): Promise<MistakeEntryRecord[]> {
  try {
    const q = query(
      collection(db, 'mistakeNotebook'),
      where('userId', '==', uid),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MistakeEntryRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'mistakeNotebook');
  }
}

export async function saveMistakeEntry(
  uid: string,
  input: Omit<MistakeEntryRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('mist');
  const path = `mistakeNotebook/${id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      topic: clip(input.topic || 'General', 160),
      originalQuestion: clip(input.originalQuestion, 4000),
      mastered: Boolean(input.mastered),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.studentAnswer?.trim()) payload.studentAnswer = clip(input.studentAnswer, 4000);
    if (input.improvedAnswer?.trim()) payload.improvedAnswer = clip(input.improvedAnswer, 6000);
    if (input.explanation?.trim()) payload.explanation = clip(input.explanation, 4000);
    if (input.recommendedRevision?.trim()) payload.recommendedRevision = clip(input.recommendedRevision, 1000);
    await setDoc(doc(db, 'mistakeNotebook', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleMistakeMastered(id: string, mastered: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'mistakeNotebook', id), {
      mastered,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mistakeNotebook/${id}`);
  }
}

export async function deleteMistakeEntry(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'mistakeNotebook', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `mistakeNotebook/${id}`);
  }
}

export interface FlashcardRecord {
  id: string;
  userId: string;
  classLevel: string;
  subject: string;
  topic: string;
  front: string;
  back: string;
  hint?: string;
  bookmarked: boolean;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAtMs: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function listFlashcards(uid: string): Promise<FlashcardRecord[]> {
  try {
    const q = query(
      collection(db, 'flashcards'),
      where('userId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FlashcardRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'flashcards');
  }
}

export async function saveFlashcard(
  uid: string,
  input: Omit<FlashcardRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('fc');
  const path = `flashcards/${id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      classLevel: clip(input.classLevel, 20),
      subject: clip(input.subject, 80),
      topic: clip(input.topic || 'General', 160),
      front: clip(input.front, 1000),
      back: clip(input.back, 2500),
      bookmarked: Boolean(input.bookmarked),
      easeFactor: Math.max(1.1, Math.min(4.0, Number(input.easeFactor) || 2.5)),
      intervalDays: Math.max(0, Math.min(3650, Math.round(input.intervalDays || 0))),
      repetitions: Math.max(0, Math.min(1000, Math.round(input.repetitions || 0))),
      nextReviewAtMs: Math.max(0, Number(input.nextReviewAtMs) || Date.now()),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.hint?.trim()) payload.hint = clip(input.hint, 500);
    await setDoc(doc(db, 'flashcards', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFlashcardReview(
  id: string,
  updates: Partial<Pick<FlashcardRecord, 'bookmarked' | 'easeFactor' | 'intervalDays' | 'repetitions' | 'nextReviewAtMs'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'flashcards', id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `flashcards/${id}`);
  }
}

export async function deleteFlashcard(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'flashcards', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `flashcards/${id}`);
  }
}

export interface StudySessionItem {
  id: string;
  day: string;
  subject: string;
  topic: string;
  durationMinutes: number;
  activity: string;
  priority: 'High' | 'Medium' | 'Low';
  completed: boolean;
}

export interface StudyPlanRecord {
  id: string;
  userId: string;
  title: string;
  examDate: string;
  dailyHours: number;
  weakSubjects?: string[];
  sessions: StudySessionItem[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function listStudyPlans(uid: string): Promise<StudyPlanRecord[]> {
  try {
    const q = query(
      collection(db, 'studyPlans'),
      where('userId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StudyPlanRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'studyPlans');
  }
}

export async function saveStudyPlan(
  uid: string,
  input: Omit<StudyPlanRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('plan');
  const path = `studyPlans/${id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      title: clip(input.title, 160),
      examDate: clip(input.examDate, 40),
      dailyHours: Math.max(0.5, Math.min(16, Number(input.dailyHours) || 2)),
      weakSubjects: (input.weakSubjects || []).map((w) => clip(w, 80)).slice(0, 15),
      sessions: (input.sessions || []).slice(0, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'studyPlans', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudyPlan(
  id: string,
  updates: Partial<Pick<StudyPlanRecord, 'title' | 'examDate' | 'dailyHours' | 'weakSubjects' | 'sessions'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'studyPlans', id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studyPlans/${id}`);
  }
}

export async function deleteStudyPlan(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'studyPlans', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `studyPlans/${id}`);
  }
}

export interface BookmarkRecord {
  id: string;
  userId: string;
  itemId: string;
  subject: string;
  topic: string;
  createdAt?: Timestamp | null;
}

export async function listBookmarks(uid: string): Promise<BookmarkRecord[]> {
  try {
    const q = query(collection(db, 'bookmarks'), where('userId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BookmarkRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bookmarks');
  }
}

export async function addBookmark(
  uid: string,
  item: { itemId: string; subject: string; topic: string }
): Promise<string> {
  const id = `bm_${uid.slice(0, 8)}_${item.itemId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)}`;
  try {
    await setDoc(doc(db, 'bookmarks', id), {
      userId: uid,
      itemId: clip(item.itemId, 128),
      subject: clip(item.subject, 80),
      topic: clip(item.topic, 160),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookmarks/${id}`);
  }
}

export async function removeBookmark(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bookmarks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bookmarks/${id}`);
  }
}

// =========================================================================
// Uganda Education Intelligence & Curriculum Update System Collections
// =========================================================================

export interface EducationUpdateRecord {
  id: string;
  sourceId: string;
  sourceOrganisation: string;
  sourceUrl: string;
  documentUrl?: string;
  title: string;
  contentHash: string;
  publicationDate?: string;
  lastCheckedDate?: string;
  curriculumVersion?: string;
  educationLevel: 'Lower Secondary' | 'Upper Secondary' | 'Both Secondary Levels' | 'Primary' | 'General';
  subjects?: string[];
  topics?: string[];
  applicableAssessmentPeriod?: string;
  documentPurpose: DocumentPurpose;
  changeType: UpdateChangeType;
  documentStatus: DocumentLifecycleStatus;
  versionNumber: number;
  previousVersionId?: string;
  verificationStatus: EducationVerificationStatus;
  extractedSummary: string;
  changeSummary?: string;
  answeringMethodNotes?: string;
  rawExcerpt?: string;
  isOcrUsed: boolean;
  affectsStudents: boolean;
  conflictFlag: boolean;
  conflictNote?: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface EducationSourceStatusRecord {
  sourceId: string;
  sourceName: string;
  organisation: string;
  url: string;
  status: 'ok' | 'partial' | 'failed' | 'blocked_by_robots';
  httpStatus?: number | null;
  checkedAt: string;
  lastSuccessAt?: string;
  discoveredCount: number;
  pdfCount: number;
  robotsAllowed: boolean;
  accessMode: SourceAccessMode;
  errorMessage?: string;
  updatedAt?: Timestamp | null;
}

export interface EducationUpdateLogRecord {
  id: string;
  action: string;
  summary: string;
  actorId: string;
  relatedUpdateId?: string;
  createdAt?: Timestamp | null;
}

const PUBLIC_VISIBLE_STATUSES: EducationVerificationStatus[] = [
  'Officially verified',
  'Supplementary teacher guidance',
  'Historical information',
];

export async function listPublicEducationUpdates(): Promise<EducationUpdateRecord[]> {
  try {
    const q = query(
      collection(db, 'educationUpdates'),
      where('verificationStatus', 'in', PUBLIC_VISIBLE_STATUSES),
      limit(120)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<EducationUpdateRecord, 'id'>),
    }));
    // Sync locally for offline AI retrieval
    writeOffline(
      'verified_education_updates',
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        sourceOrganisation: r.sourceOrganisation,
        sourceUrl: r.sourceUrl,
        publicationDate: r.publicationDate || 'Not stated',
        curriculumVersion: r.curriculumVersion || 'Uganda Secondary CBC',
        educationLevel: r.educationLevel,
        subjects: r.subjects || [],
        applicableAssessmentPeriod: r.applicableAssessmentPeriod || 'Current',
        documentPurpose: r.documentPurpose,
        changeType: r.changeType,
        verificationStatus: r.verificationStatus,
        documentStatus: r.documentStatus,
        extractedSummary: r.extractedSummary,
        answeringMethodNotes: r.answeringMethodNotes || '',
      }))
    );
    return rows;
  } catch {
    // Graceful offline fallback using cached verified updates
    const cached = readOffline<EducationUpdatePromptSnippet[]>('verified_education_updates', []);
    return cached.map((c) => ({
      id: c.id,
      sourceId: 'offline-cache',
      sourceOrganisation: c.sourceOrganisation,
      sourceUrl: c.sourceUrl,
      title: c.title,
      contentHash: 'offline_cached',
      publicationDate: c.publicationDate,
      curriculumVersion: c.curriculumVersion,
      educationLevel: c.educationLevel as EducationUpdateRecord['educationLevel'],
      subjects: c.subjects,
      applicableAssessmentPeriod: c.applicableAssessmentPeriod,
      documentPurpose: c.documentPurpose,
      changeType: c.changeType,
      documentStatus: c.documentStatus,
      versionNumber: 1,
      verificationStatus: c.verificationStatus,
      extractedSummary: c.extractedSummary,
      answeringMethodNotes: c.answeringMethodNotes,
      isOcrUsed: false,
      affectsStudents: true,
      conflictFlag: false,
      ownerId: 'cache',
    }));
  }
}

export async function listAllEducationUpdatesAdmin(): Promise<EducationUpdateRecord[]> {
  try {
    const q = query(collection(db, 'educationUpdates'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<EducationUpdateRecord, 'id'>),
      }))
      .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'educationUpdates');
  }
}

export async function saveEducationUpdate(
  uid: string,
  input: Omit<EducationUpdateRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeId('edu');
  const path = `educationUpdates/${id}`;
  try {
    const payload: Record<string, unknown> = {
      sourceId: clip(input.sourceId, 60),
      sourceOrganisation: clip(input.sourceOrganisation, 180),
      sourceUrl: safeExternalUrl(input.sourceUrl) || 'https://ncdc.go.ug/',
      title: clip(input.title, 200),
      contentHash: clip(input.contentHash, 80),
      educationLevel: input.educationLevel,
      documentPurpose: input.documentPurpose,
      changeType: input.changeType,
      documentStatus: input.documentStatus,
      versionNumber: Math.max(1, Math.min(500, Math.round(input.versionNumber || 1))),
      verificationStatus: input.verificationStatus,
      extractedSummary: clip(input.extractedSummary || 'No summary extracted yet.', 2500),
      isOcrUsed: Boolean(input.isOcrUsed),
      affectsStudents: Boolean(input.affectsStudents),
      conflictFlag: Boolean(input.conflictFlag),
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.documentUrl?.trim()) {
      const safe = safeExternalUrl(input.documentUrl);
      if (safe) payload.documentUrl = clip(safe, 800);
    }
    if (input.publicationDate?.trim()) payload.publicationDate = clip(input.publicationDate, 60);
    if (input.lastCheckedDate?.trim()) payload.lastCheckedDate = clip(input.lastCheckedDate, 60);
    if (input.curriculumVersion?.trim()) payload.curriculumVersion = clip(input.curriculumVersion, 120);
    if (input.subjects?.length) {
      payload.subjects = input.subjects.map((s) => clip(s, 80)).filter(Boolean).slice(0, 16);
    }
    if (input.topics?.length) {
      payload.topics = input.topics.map((t) => clip(t, 120)).filter(Boolean).slice(0, 16);
    }
    if (input.applicableAssessmentPeriod?.trim()) {
      payload.applicableAssessmentPeriod = clip(input.applicableAssessmentPeriod, 80);
    }
    if (input.previousVersionId?.trim()) payload.previousVersionId = clip(input.previousVersionId, 128);
    if (input.changeSummary?.trim()) payload.changeSummary = clip(input.changeSummary, 1500);
    if (input.answeringMethodNotes?.trim()) payload.answeringMethodNotes = clip(input.answeringMethodNotes, 2000);
    if (input.rawExcerpt?.trim()) payload.rawExcerpt = clip(input.rawExcerpt, 3500);
    if (input.conflictNote?.trim()) payload.conflictNote = clip(input.conflictNote, 600);

    await setDoc(doc(db, 'educationUpdates', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEducationUpdate(
  id: string,
  patch: Partial<Omit<EducationUpdateRecord, 'id' | 'sourceId' | 'ownerId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `educationUpdates/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.sourceOrganisation !== undefined) payload.sourceOrganisation = clip(patch.sourceOrganisation, 180);
    if (patch.sourceUrl !== undefined) payload.sourceUrl = safeExternalUrl(patch.sourceUrl) || 'https://ncdc.go.ug/';
    if (patch.documentUrl !== undefined && patch.documentUrl.trim()) {
      const safe = safeExternalUrl(patch.documentUrl);
      if (safe) payload.documentUrl = clip(safe, 800);
    }
    if (patch.title !== undefined) payload.title = clip(patch.title, 200);
    if (patch.contentHash !== undefined) payload.contentHash = clip(patch.contentHash, 80);
    if (patch.publicationDate !== undefined) payload.publicationDate = clip(patch.publicationDate, 60);
    if (patch.lastCheckedDate !== undefined) payload.lastCheckedDate = clip(patch.lastCheckedDate, 60);
    if (patch.curriculumVersion !== undefined) payload.curriculumVersion = clip(patch.curriculumVersion, 120);
    if (patch.educationLevel !== undefined) payload.educationLevel = patch.educationLevel;
    if (patch.subjects !== undefined) payload.subjects = patch.subjects.map((s) => clip(s, 80)).slice(0, 16);
    if (patch.topics !== undefined) payload.topics = patch.topics.map((t) => clip(t, 120)).slice(0, 16);
    if (patch.applicableAssessmentPeriod !== undefined) {
      payload.applicableAssessmentPeriod = clip(patch.applicableAssessmentPeriod, 80);
    }
    if (patch.documentPurpose !== undefined) payload.documentPurpose = patch.documentPurpose;
    if (patch.changeType !== undefined) payload.changeType = patch.changeType;
    if (patch.documentStatus !== undefined) payload.documentStatus = patch.documentStatus;
    if (patch.versionNumber !== undefined) payload.versionNumber = Math.max(1, Math.min(500, Math.round(patch.versionNumber)));
    if (patch.previousVersionId !== undefined) payload.previousVersionId = clip(patch.previousVersionId, 128);
    if (patch.verificationStatus !== undefined) payload.verificationStatus = patch.verificationStatus;
    if (patch.extractedSummary !== undefined) payload.extractedSummary = clip(patch.extractedSummary, 2500);
    if (patch.changeSummary !== undefined) payload.changeSummary = clip(patch.changeSummary, 1500);
    if (patch.answeringMethodNotes !== undefined) payload.answeringMethodNotes = clip(patch.answeringMethodNotes, 2000);
    if (patch.rawExcerpt !== undefined) payload.rawExcerpt = clip(patch.rawExcerpt, 3500);
    if (patch.isOcrUsed !== undefined) payload.isOcrUsed = Boolean(patch.isOcrUsed);
    if (patch.affectsStudents !== undefined) payload.affectsStudents = Boolean(patch.affectsStudents);
    if (patch.conflictFlag !== undefined) payload.conflictFlag = Boolean(patch.conflictFlag);
    if (patch.conflictNote !== undefined) payload.conflictNote = clip(patch.conflictNote, 600);

    await updateDoc(doc(db, 'educationUpdates', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEducationUpdate(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'educationUpdates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `educationUpdates/${id}`);
  }
}

export async function listEducationSourceStatuses(): Promise<EducationSourceStatusRecord[]> {
  try {
    const q = query(collection(db, 'educationSources'), limit(30));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => d.data() as EducationSourceStatusRecord);
    const lastOk = rows
      .map((r) => r.lastSuccessAt || '')
      .filter(Boolean)
      .sort()
      .reverse()[0];
    if (lastOk) {
      writeOffline('education_sync_meta', { lastSuccessfulCheck: lastOk, updatedAt: Date.now() });
    }
    return rows;
  } catch {
    return [];
  }
}

export async function upsertEducationSourceStatus(
  record: Omit<EducationSourceStatusRecord, 'updatedAt'>
): Promise<void> {
  const id = record.sourceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  const path = `educationSources/${id}`;
  try {
    const payload: Record<string, unknown> = {
      sourceId: id,
      sourceName: clip(record.sourceName, 120),
      organisation: clip(record.organisation, 180),
      url: safeExternalUrl(record.url) || 'https://ncdc.go.ug/',
      status: record.status,
      checkedAt: clip(record.checkedAt, 60),
      discoveredCount: Math.max(0, Math.min(5000, Math.round(record.discoveredCount || 0))),
      pdfCount: Math.max(0, Math.min(5000, Math.round(record.pdfCount || 0))),
      robotsAllowed: Boolean(record.robotsAllowed),
      accessMode: record.accessMode,
      updatedAt: serverTimestamp(),
    };
    if (typeof record.httpStatus === 'number' && record.httpStatus >= 100 && record.httpStatus <= 599) {
      payload.httpStatus = Math.round(record.httpStatus);
    }
    if (record.lastSuccessAt?.trim()) payload.lastSuccessAt = clip(record.lastSuccessAt, 60);
    if (record.errorMessage?.trim()) payload.errorMessage = clip(record.errorMessage, 500);
    await setDoc(doc(db, 'educationSources', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listEducationUpdateLogsAdmin(): Promise<EducationUpdateLogRecord[]> {
  try {
    const q = query(collection(db, 'educationUpdateLogs'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<EducationUpdateLogRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'educationUpdateLogs');
  }
}

export async function logEducationUpdateAction(
  actorId: string,
  action: string,
  summary: string,
  relatedUpdateId?: string
): Promise<void> {
  const id = makeId('log');
  try {
    const payload: Record<string, unknown> = {
      action: clip(action, 80),
      summary: clip(summary, 600),
      actorId,
      createdAt: serverTimestamp(),
    };
    if (relatedUpdateId?.trim()) payload.relatedUpdateId = clip(relatedUpdateId, 128);
    await setDoc(doc(db, 'educationUpdateLogs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `educationUpdateLogs/${id}`);
  }
}

/**
 * Full-text & metadata RAG matcher connecting verified Uganda Education Updates
 * directly to Student AI and Subject Answering Coach.
 * Respects historical vs current curriculum questions!
 */
export function matchVerifiedEducationUpdates(
  updates: EducationUpdateRecord[],
  opts: { subject: string; classLevel?: string; queryText: string }
): EducationUpdatePromptSnippet[] {
  if (!updates.length) return [];
  const wantsHistorical =
    /\b(old\s+(syllabus|curriculum|o[\s-]?level|a[\s-]?level)|pre[\s-]?cbc|former\s+curriculum|historical|past\s+format|201[0-9]|202[0-2])\b/i.test(
      opts.queryText
    );
  const subNorm = opts.subject.toLowerCase().trim();
  const cls = (opts.classLevel || '').toUpperCase();
  const isLower = ['S1', 'S2', 'S3', 'S4'].includes(cls);
  const isUpper = ['S5', 'S6'].includes(cls);
  const qWords = opts.queryText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  const scored = updates
    .filter((u) => {
      if (u.documentStatus === 'rejected') return false;
      if (u.verificationStatus === 'Awaiting verification' || u.verificationStatus === 'Unverified information') {
        return false;
      }
      if (!wantsHistorical && u.documentStatus === 'superseded' && u.verificationStatus === 'Historical information') {
        return false;
      }
      if (u.documentPurpose === 'Administrative Announcement' && !u.affectsStudents) {
        return false;
      }
      return true;
    })
    .map((u) => {
      let score = 0;
      const subjects = (u.subjects || []).map((s) => s.toLowerCase());
      if (subjects.some((s) => s === subNorm || s.includes(subNorm) || subNorm.includes(s))) score += 7;
      if (subjects.length === 0 && u.documentPurpose !== 'Administrative Announcement') score += 2;

      if (isLower && (u.educationLevel === 'Lower Secondary' || u.educationLevel === 'Both Secondary Levels')) {
        score += 3;
      }
      if (isUpper && (u.educationLevel === 'Upper Secondary' || u.educationLevel === 'Both Secondary Levels')) {
        score += 3;
      }

      if (wantsHistorical && u.verificationStatus === 'Historical information') score += 8;
      if (!wantsHistorical && u.verificationStatus === 'Officially verified' && u.documentStatus === 'current') {
        score += 6;
      }
      if (u.verificationStatus === 'Supplementary teacher guidance') score += 2;

      const blob = `${u.title} ${(u.topics || []).join(' ')} ${u.extractedSummary} ${u.answeringMethodNotes || ''}`.toLowerCase();
      for (const w of qWords.slice(0, 14)) {
        if (blob.includes(w)) score += 1;
      }
      return { u, score };
    })
    .filter((x) => x.score >= 6)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return scored.map(({ u }) => ({
    id: u.id,
    title: clip(u.title, 200),
    sourceOrganisation: clip(u.sourceOrganisation, 180),
    sourceUrl: safeExternalUrl(u.documentUrl || u.sourceUrl) || 'https://ncdc.go.ug/',
    publicationDate: u.publicationDate || 'Not stated',
    curriculumVersion: u.curriculumVersion || 'Uganda Secondary CBC',
    educationLevel: u.educationLevel,
    subjects: u.subjects || [],
    applicableAssessmentPeriod: u.applicableAssessmentPeriod || 'Current',
    documentPurpose: u.documentPurpose,
    changeType: u.changeType,
    verificationStatus: u.verificationStatus,
    documentStatus: u.documentStatus,
    extractedSummary: clip(u.extractedSummary, 1000),
    answeringMethodNotes: u.answeringMethodNotes ? clip(u.answeringMethodNotes, 900) : undefined,
  }));
}

// =========================================================================
// Bidirectional Topic-to-Item & Item-to-Topic Examination Item Index
// =========================================================================

export interface ExamItemMappingRecord extends ExamItemMappingSnippet {
  visibility: 'public' | 'private';
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function listExamItemMappings(): Promise<ExamItemMappingRecord[]> {
  try {
    const q = query(
      collection(db, 'examItemMappings'),
      where('visibility', '==', 'public'),
      limit(200)
    );
    const snap = await getDocs(q);
    const docs = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ExamItemMappingRecord, 'id'>),
      subtopics: Array.isArray(d.data().subtopics) ? d.data().subtopics : [],
      competencies: Array.isArray(d.data().competencies) ? d.data().competencies : [],
      commandWords: Array.isArray(d.data().commandWords) ? d.data().commandWords : [],
    }));
    writeOffline('exam_item_mappings', docs);
    return docs;
  } catch {
    return readOffline<ExamItemMappingRecord[]>('exam_item_mappings', []);
  }
}

export function mergeExamItemIndex(
  cloudRecords: ExamItemMappingRecord[]
): ExamItemMappingSnippet[] {
  const byId = new Map<string, ExamItemMappingSnippet>();
  for (const sample of BUNDLED_SAMPLE_EXAM_ITEMS) {
    byId.set(sample.id, sample);
  }
  const offlineRecords = readOffline<ExamItemMappingRecord[]>('exam_item_mappings', []);
  for (const rec of offlineRecords) {
    byId.set(rec.id, rec);
  }
  for (const rec of cloudRecords) {
    byId.set(rec.id, rec);
  }
  return Array.from(byId.values());
}

export async function saveExamItemMapping(
  uid: string,
  input: {
    subject: string;
    classLevel: string;
    examType: string;
    paper: string;
    year: number;
    itemNumber: string;
    questionText: string;
    mainTopic: string;
    subtopics?: string[];
    competencies?: string[];
    commandWords?: string[];
    questionFormat: string;
    marks?: number | null;
    expectedApproach: string;
    sourceDocument: string;
    sourcePage?: string;
    sourceType: ExamItemSourceType;
    verificationStatus: ExamItemVerificationStatus;
    visibility?: 'public' | 'private';
  }
): Promise<string> {
  const id = makeId('exi');
  const path = `examItemMappings/${id}`;
  try {
    const cleanMarks =
      typeof input.marks === 'number' && Number.isFinite(input.marks)
        ? Math.max(0, Math.min(200, Math.round(input.marks)))
        : null;
    const payload: Record<string, unknown> = {
      subject: clip(input.subject, 80),
      classLevel: clip(input.classLevel, 20),
      examType: clip(input.examType, 80) || 'UCE CBC',
      paper: clip(input.paper, 60) || 'Paper 1',
      year: Math.max(1990, Math.min(2040, Math.round(input.year || new Date().getFullYear()))),
      itemNumber: clip(input.itemNumber, 40),
      questionText: clip(input.questionText, 4000),
      mainTopic: clip(input.mainTopic, 160),
      subtopics: (input.subtopics || []).map((s) => clip(s, 120)).filter(Boolean).slice(0, 16),
      competencies: (input.competencies || []).map((s) => clip(s, 180)).filter(Boolean).slice(0, 12),
      commandWords: (input.commandWords || []).map((s) => clip(s, 40).toUpperCase()).filter(Boolean).slice(0, 10),
      questionFormat: clip(input.questionFormat, 80) || 'Structured',
      expectedApproach: clip(input.expectedApproach, 2500),
      sourceDocument: clip(input.sourceDocument, 240),
      sourceType: input.sourceType,
      verificationStatus: input.verificationStatus,
      visibility: input.visibility || 'public',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanMarks !== null) payload.marks = cleanMarks;
    if (input.sourcePage?.trim()) payload.sourcePage = clip(input.sourcePage, 40);

    await setDoc(doc(db, 'examItemMappings', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExamItemMapping(
  id: string,
  patch: Partial<{
    subject: string;
    classLevel: string;
    examType: string;
    paper: string;
    year: number;
    itemNumber: string;
    questionText: string;
    mainTopic: string;
    subtopics: string[];
    competencies: string[];
    commandWords: string[];
    questionFormat: string;
    marks: number | null;
    expectedApproach: string;
    sourceDocument: string;
    sourcePage: string;
    sourceType: ExamItemSourceType;
    verificationStatus: ExamItemVerificationStatus;
    visibility: 'public' | 'private';
  }>
): Promise<void> {
  const path = `examItemMappings/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.subject !== undefined) payload.subject = clip(patch.subject, 80);
    if (patch.classLevel !== undefined) payload.classLevel = clip(patch.classLevel, 20);
    if (patch.examType !== undefined) payload.examType = clip(patch.examType, 80);
    if (patch.paper !== undefined) payload.paper = clip(patch.paper, 60);
    if (patch.year !== undefined) payload.year = Math.max(1990, Math.min(2040, Math.round(patch.year)));
    if (patch.itemNumber !== undefined) payload.itemNumber = clip(patch.itemNumber, 40);
    if (patch.questionText !== undefined) payload.questionText = clip(patch.questionText, 4000);
    if (patch.mainTopic !== undefined) payload.mainTopic = clip(patch.mainTopic, 160);
    if (patch.subtopics !== undefined) {
      payload.subtopics = patch.subtopics.map((s) => clip(s, 120)).filter(Boolean).slice(0, 16);
    }
    if (patch.competencies !== undefined) {
      payload.competencies = patch.competencies.map((s) => clip(s, 180)).filter(Boolean).slice(0, 12);
    }
    if (patch.commandWords !== undefined) {
      payload.commandWords = patch.commandWords.map((s) => clip(s, 40).toUpperCase()).filter(Boolean).slice(0, 10);
    }
    if (patch.questionFormat !== undefined) payload.questionFormat = clip(patch.questionFormat, 80);
    if (patch.marks !== undefined) {
      payload.marks =
        patch.marks === null ? null : Math.max(0, Math.min(200, Math.round(patch.marks)));
    }
    if (patch.expectedApproach !== undefined) payload.expectedApproach = clip(patch.expectedApproach, 2500);
    if (patch.sourceDocument !== undefined) payload.sourceDocument = clip(patch.sourceDocument, 240);
    if (patch.sourcePage !== undefined) payload.sourcePage = clip(patch.sourcePage, 40);
    if (patch.sourceType !== undefined) payload.sourceType = patch.sourceType;
    if (patch.verificationStatus !== undefined) payload.verificationStatus = patch.verificationStatus;
    if (patch.visibility !== undefined) payload.visibility = patch.visibility;
    await updateDoc(doc(db, 'examItemMappings', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExamItemMapping(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'examItemMappings', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `examItemMappings/${id}`);
  }
}

// =========================================================================
// PER-STUDENT ADAPTIVE LEARNING PROFILES
// =========================================================================

function timestampToIso(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') {
      try {
        return fn.call(value).toISOString();
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function mapLearningProfileDoc(userId: string, data: Record<string, unknown>): StudentLearningProfile {
  return {
    userId,
    classLevel: typeof data.classLevel === 'string' ? data.classLevel : 'S1',
    subjectsStudied: Array.isArray(data.subjectsStudied) ? data.subjectsStudied.map(String) : [],
    topicsUnderstood: Array.isArray(data.topicsUnderstood) ? data.topicsUnderstood.map(String) : [],
    topicsNeedingHelp: Array.isArray(data.topicsNeedingHelp) ? data.topicsNeedingHelp.map(String) : [],
    recentMistakes: Array.isArray(data.recentMistakes) ? data.recentMistakes.map(String) : [],
    topicStats: Array.isArray(data.topicStats) ? (data.topicStats as StudentLearningProfile['topicStats']) : [],
    totalCorrect: typeof data.totalCorrect === 'number' ? data.totalCorrect : 0,
    totalIncorrect: typeof data.totalIncorrect === 'number' ? data.totalIncorrect : 0,
    sessionsCount: typeof data.sessionsCount === 'number' ? data.sessionsCount : 0,
    lastSubject: typeof data.lastSubject === 'string' ? data.lastSubject : undefined,
    lastTopic: typeof data.lastTopic === 'string' ? data.lastTopic : undefined,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function getLearningProfile(userId: string): Promise<StudentLearningProfile> {
  const path = `learningProfiles/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'learningProfiles', userId));
    if (snap.exists()) {
      const mapped = mapLearningProfileDoc(userId, snap.data() as Record<string, unknown>);
      writeOffline('learning_profile', mapped);
      return mapped;
    }
    const cached = readOffline<StudentLearningProfile | null>('learning_profile', null);
    if (cached && cached.userId === userId) return cached;
    return createEmptyLearningProfile(userId);
  } catch (error) {
    const cached = readOffline<StudentLearningProfile | null>('learning_profile', null);
    if (cached && cached.userId === userId) return cached;
    console.warn(`Learning profile read fallback for ${path}:`, error);
    return createEmptyLearningProfile(userId);
  }
}

export async function saveLearningProfile(
  profile: StudentLearningProfile
): Promise<StudentLearningProfile> {
  const path = `learningProfiles/${profile.userId}`;
  writeOffline('learning_profile', profile);
  try {
    const ref = doc(db, 'learningProfiles', profile.userId);
    const existingSnap = await getDoc(ref);
    const cleanStats = (profile.topicStats || []).slice(0, 35).map((s) => ({
      subject: clip(s.subject, 80),
      classLevel: clip(s.classLevel, 20),
      topic: clip(s.topic, 120),
      status: s.status === 'understood' || s.status === 'needs_support' ? s.status : 'studied',
      correctCount: Math.max(0, Math.min(999, Math.round(s.correctCount || 0))),
      incorrectCount: Math.max(0, Math.min(999, Math.round(s.incorrectCount || 0))),
      ...(s.lastMistakeNote ? { lastMistakeNote: clip(s.lastMistakeNote, 240) } : {}),
      lastPracticedAt: clip(s.lastPracticedAt || new Date().toISOString(), 60),
    }));

    const payload: Record<string, unknown> = {
      userId: profile.userId,
      classLevel: clip(profile.classLevel || 'S1', 20),
      subjectsStudied: (profile.subjectsStudied || []).map((s) => clip(s, 80)).filter(Boolean).slice(0, 20),
      topicsUnderstood: (profile.topicsUnderstood || []).map((s) => clip(s, 140)).filter(Boolean).slice(0, 30),
      topicsNeedingHelp: (profile.topicsNeedingHelp || []).map((s) => clip(s, 140)).filter(Boolean).slice(0, 30),
      recentMistakes: (profile.recentMistakes || []).map((s) => clip(s, 220)).filter(Boolean).slice(0, 20),
      topicStats: cleanStats,
      totalCorrect: Math.max(0, Math.min(99999, Math.round(profile.totalCorrect || 0))),
      totalIncorrect: Math.max(0, Math.min(99999, Math.round(profile.totalIncorrect || 0))),
      sessionsCount: Math.max(0, Math.min(99999, Math.round(profile.sessionsCount || 0))),
      updatedAt: serverTimestamp(),
    };
    if (profile.lastSubject) payload.lastSubject = clip(profile.lastSubject, 80);
    if (profile.lastTopic) payload.lastTopic = clip(profile.lastTopic, 120);

    if (existingSnap.exists()) {
      await updateDoc(ref, {
        classLevel: payload.classLevel,
        subjectsStudied: payload.subjectsStudied,
        topicsUnderstood: payload.topicsUnderstood,
        topicsNeedingHelp: payload.topicsNeedingHelp,
        recentMistakes: payload.recentMistakes,
        topicStats: payload.topicStats,
        totalCorrect: payload.totalCorrect,
        totalIncorrect: payload.totalIncorrect,
        sessionsCount: payload.sessionsCount,
        ...(profile.lastSubject ? { lastSubject: payload.lastSubject } : {}),
        ...(profile.lastTopic ? { lastTopic: payload.lastTopic } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return profile;
  } catch (error) {
    console.warn(`Learning profile save deferred offline for ${path}:`, error);
    return profile;
  }
}

export async function recordLearningInteraction(
  userId: string,
  current: StudentLearningProfile | null,
  update: LearningInteractionUpdate
): Promise<StudentLearningProfile> {
  const next = applyLearningInteraction(current, userId, update);
  return saveLearningProfile(next);
}

// =========================================================================
// RESEARCHED EDUCATIONAL RESOURCES (YouTube / Web URLs -> AI Knowledge Base)
// =========================================================================

function mapResearchedResourceDoc(id: string, data: Record<string, unknown>): ResearchedResourceRecord {
  return {
    id,
    sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : '',
    normalizedUrl: typeof data.normalizedUrl === 'string' ? data.normalizedUrl : '',
    sourceType:
      data.sourceType === 'youtube' || data.sourceType === 'webpage' || data.sourceType === 'manual_notes'
        ? (data.sourceType as ResearchedSourceType)
        : 'webpage',
    videoId: typeof data.videoId === 'string' ? data.videoId : undefined,
    title: typeof data.title === 'string' ? data.title : 'Untitled Resource',
    channelOrAuthor: typeof data.channelOrAuthor === 'string' ? data.channelOrAuthor : undefined,
    subject: typeof data.subject === 'string' ? data.subject : 'General',
    educationLevel:
      data.educationLevel === 'Primary' ||
      data.educationLevel === 'Lower Secondary' ||
      data.educationLevel === 'Upper Secondary'
        ? data.educationLevel
        : 'Lower Secondary',
    classLevel: typeof data.classLevel === 'string' ? data.classLevel : 'S3',
    topic: typeof data.topic === 'string' ? data.topic : 'General',
    transcriptAvailable: Boolean(data.transcriptAvailable),
    transcriptSource:
      data.transcriptSource === 'auto_captions' ||
      data.transcriptSource === 'manual_transcript' ||
      data.transcriptSource === 'webpage_text' ||
      data.transcriptSource === 'manual_notes' ||
      data.transcriptSource === 'metadata_only'
        ? (data.transcriptSource as ResearchedTranscriptSource)
        : 'metadata_only',
    limitationNote: typeof data.limitationNote === 'string' ? data.limitationNote : undefined,
    summary: typeof data.summary === 'string' ? data.summary : '',
    definitions: Array.isArray(data.definitions) ? data.definitions.map(String) : [],
    keyExplanations: Array.isArray(data.keyExplanations) ? data.keyExplanations.map(String) : [],
    workedExamples: Array.isArray(data.workedExamples) ? data.workedExamples.map(String) : [],
    teachingApproach: typeof data.teachingApproach === 'string' ? data.teachingApproach : '',
    lessonSequence: Array.isArray(data.lessonSequence) ? data.lessonSequence.map(String) : [],
    curriculumComparison: typeof data.curriculumComparison === 'string' ? data.curriculumComparison : '',
    examTechniques: Array.isArray(data.examTechniques) ? data.examTechniques.map(String) : [],
    structuredNotes: typeof data.structuredNotes === 'string' ? data.structuredNotes : '',
    researchDate: typeof data.researchDate === 'string' ? data.researchDate : '',
    status:
      data.status === 'approved' || data.status === 'rejected' || data.status === 'pending'
        ? (data.status as ResearchedStatus)
        : 'pending',
    visibility: data.visibility === 'public' ? 'public' : 'private',
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function listApprovedResearchedResources(): Promise<ResearchedResourceRecord[]> {
  try {
    const q = query(
      collection(db, 'researchedResources'),
      where('status', '==', 'approved'),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => mapResearchedResourceDoc(d.id, d.data() as Record<string, unknown>));
    rows.sort((a, b) => (b.researchDate || '').localeCompare(a.researchDate || ''));
    writeOffline('researched_resources', rows);
    return rows;
  } catch (error) {
    console.warn('Using cached researched resources:', error);
    return readOffline<ResearchedResourceRecord[]>('researched_resources', []);
  }
}

export async function listResearchedResourcesForReview(
  uid: string,
  isAdmin: boolean
): Promise<ResearchedResourceRecord[]> {
  try {
    const colRef = collection(db, 'researchedResources');
    if (isAdmin) {
      const snap = await getDocs(query(colRef, limit(150)));
      const rows = snap.docs.map((d) => mapResearchedResourceDoc(d.id, d.data() as Record<string, unknown>));
      rows.sort((a, b) => (b.researchDate || '').localeCompare(a.researchDate || ''));
      return rows;
    }
    const [approvedSnap, mineSnap] = await Promise.all([
      getDocs(query(colRef, where('status', '==', 'approved'), where('visibility', '==', 'public'), limit(100))),
      getDocs(query(colRef, where('ownerId', '==', uid), limit(80))),
    ]);
    const byId = new Map<string, ResearchedResourceRecord>();
    for (const d of approvedSnap.docs) {
      byId.set(d.id, mapResearchedResourceDoc(d.id, d.data() as Record<string, unknown>));
    }
    for (const d of mineSnap.docs) {
      byId.set(d.id, mapResearchedResourceDoc(d.id, d.data() as Record<string, unknown>));
    }
    return Array.from(byId.values()).sort((a, b) => (b.researchDate || '').localeCompare(a.researchDate || ''));
  } catch (error) {
    console.warn('Fallback loading researched resources for review:', error);
    return readOffline<ResearchedResourceRecord[]>('researched_resources', []);
  }
}

export async function saveResearchedResource(
  uid: string,
  input: Omit<ResearchedResourceRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'normalizedUrl'>,
  isAdmin: boolean
): Promise<string> {
  const id = generateSafeId('res');
  const path = `researchedResources/${id}`;
  try {
    const normalized = normalizeResearchUrl(input.sourceUrl || 'https://ncdc.go.ug/');
    const safeUrl = safeExternalUrl(input.sourceUrl || 'https://ncdc.go.ug/') || 'https://ncdc.go.ug/';
    const status: ResearchedStatus = isAdmin ? input.status : 'pending';
    const visibility: 'public' | 'private' = isAdmin && status === 'approved' ? 'public' : 'private';

    const payload: Record<string, unknown> = {
      sourceUrl: clip(safeUrl, 600),
      normalizedUrl: clip(safeExternalUrl(normalized) || safeUrl, 600),
      sourceType: input.sourceType,
      title: clip(input.title, 240),
      subject: clip(input.subject, 80),
      educationLevel: input.educationLevel,
      classLevel: clip(input.classLevel, 20),
      topic: clip(input.topic, 160),
      transcriptAvailable: Boolean(input.transcriptAvailable),
      transcriptSource: input.transcriptSource,
      summary: clip(input.summary, 2000),
      definitions: (input.definitions || []).map((s) => clip(s, 400)).filter(Boolean).slice(0, 20),
      keyExplanations: (input.keyExplanations || []).map((s) => clip(s, 500)).filter(Boolean).slice(0, 20),
      workedExamples: (input.workedExamples || []).map((s) => clip(s, 800)).filter(Boolean).slice(0, 15),
      teachingApproach: clip(input.teachingApproach || '', 1200),
      lessonSequence: (input.lessonSequence || []).map((s) => clip(s, 300)).filter(Boolean).slice(0, 15),
      curriculumComparison: clip(input.curriculumComparison || '', 1500),
      examTechniques: (input.examTechniques || []).map((s) => clip(s, 400)).filter(Boolean).slice(0, 15),
      structuredNotes: clip(input.structuredNotes || '', 12000),
      researchDate: clip(input.researchDate || new Date().toISOString(), 60),
      status,
      visibility,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.videoId?.trim()) payload.videoId = clip(input.videoId, 20);
    if (input.channelOrAuthor?.trim()) payload.channelOrAuthor = clip(input.channelOrAuthor, 160);
    if (input.limitationNote?.trim()) payload.limitationNote = clip(input.limitationNote, 600);
    if (isAdmin && status !== 'pending') payload.reviewedBy = uid;

    await setDoc(doc(db, 'researchedResources', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateResearchedResource(
  id: string,
  patch: Partial<Omit<ResearchedResourceRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `researchedResources/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) payload.title = clip(patch.title, 240);
    if (patch.subject !== undefined) payload.subject = clip(patch.subject, 80);
    if (patch.educationLevel !== undefined) payload.educationLevel = patch.educationLevel;
    if (patch.classLevel !== undefined) payload.classLevel = clip(patch.classLevel, 20);
    if (patch.topic !== undefined) payload.topic = clip(patch.topic, 160);
    if (patch.summary !== undefined) payload.summary = clip(patch.summary, 2000);
    if (patch.definitions !== undefined) {
      payload.definitions = patch.definitions.map((s) => clip(s, 400)).filter(Boolean).slice(0, 20);
    }
    if (patch.keyExplanations !== undefined) {
      payload.keyExplanations = patch.keyExplanations.map((s) => clip(s, 500)).filter(Boolean).slice(0, 20);
    }
    if (patch.workedExamples !== undefined) {
      payload.workedExamples = patch.workedExamples.map((s) => clip(s, 800)).filter(Boolean).slice(0, 15);
    }
    if (patch.teachingApproach !== undefined) payload.teachingApproach = clip(patch.teachingApproach, 1200);
    if (patch.lessonSequence !== undefined) {
      payload.lessonSequence = patch.lessonSequence.map((s) => clip(s, 300)).filter(Boolean).slice(0, 15);
    }
    if (patch.curriculumComparison !== undefined) {
      payload.curriculumComparison = clip(patch.curriculumComparison, 1500);
    }
    if (patch.examTechniques !== undefined) {
      payload.examTechniques = patch.examTechniques.map((s) => clip(s, 400)).filter(Boolean).slice(0, 15);
    }
    if (patch.structuredNotes !== undefined) payload.structuredNotes = clip(patch.structuredNotes, 12000);
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.visibility !== undefined) payload.visibility = patch.visibility;
    if (patch.reviewedBy !== undefined) payload.reviewedBy = clip(patch.reviewedBy, 128);
    await updateDoc(doc(db, 'researchedResources', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResearchedResource(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'researchedResources', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `researchedResources/${id}`);
  }
}




