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
import { generateSafeId, safeExternalUrl } from './security';
import type {
  ConversationMode,
  CurriculumSnippet,
  EducationLevel,
  SupportedLanguage,
  TeacherResourceType,
  UserRole,
} from '../shared/curriculumData';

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

