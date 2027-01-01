import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateSafeId } from './security';
import type {
  VoiceEducationLevelId,
  VoiceLanguageCode,
  VoiceLearningModeId,
} from '../shared/voiceTutorTypes';

export interface VoiceSessionRecord {
  id: string;
  userId: string;
  title: string;
  mode: VoiceLearningModeId;
  subject: string;
  educationLevel: VoiceEducationLevelId;
  language: VoiceLanguageCode;
  voiceName: string;
  durationSec: number;
  turnCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VoiceTurnRecord {
  id: string;
  sessionId: string;
  userId: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt?: Timestamp | null;
}

function clip(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

export async function listVoiceSessions(uid: string, maxItems = 30): Promise<VoiceSessionRecord[]> {
  try {
    const q = query(
      collection(db, 'voiceSessions'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(50, maxItems))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VoiceSessionRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'voiceSessions');
  }
}

export async function createVoiceSessionRecord(
  uid: string,
  input: {
    title: string;
    mode: VoiceLearningModeId;
    subject: string;
    educationLevel: VoiceEducationLevelId;
    language: VoiceLanguageCode;
    voiceName: string;
  }
): Promise<string> {
  const id = generateSafeId('voice');
  const payload = {
    userId: uid,
    title: clip(input.title, 120) || `${input.subject} voice lesson`,
    mode: input.mode,
    subject: clip(input.subject, 60) || 'Mathematics',
    educationLevel: input.educationLevel,
    language: input.language,
    voiceName: clip(input.voiceName, 64) || 'Zephyr',
    durationSec: 0,
    turnCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'voiceSessions', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `voiceSessions/${id}`);
  }
}

export async function updateVoiceSessionStats(
  sessionId: string,
  patch: { title?: string; durationSec: number; turnCount: number }
): Promise<void> {
  const safeDuration = Math.max(0, Math.min(7200, Math.floor(patch.durationSec)));
  const safeTurns = Math.max(0, Math.min(1000, Math.floor(patch.turnCount)));
  const body: Record<string, unknown> = {
    durationSec: safeDuration,
    turnCount: safeTurns,
    updatedAt: serverTimestamp(),
  };
  if (patch.title) {
    body.title = clip(patch.title, 120);
  }
  try {
    await updateDoc(doc(db, 'voiceSessions', sessionId), body);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceSessions/${sessionId}`);
  }
}

export async function saveVoiceTurnRecord(
  uid: string,
  sessionId: string,
  turn: { role: 'user' | 'assistant'; text: string }
): Promise<string | null> {
  const cleanText = clip(turn.text, 6000);
  if (!cleanText) return null;
  const id = generateSafeId('vt');
  try {
    await setDoc(doc(db, 'voiceSessions', sessionId, 'turns', id), {
      sessionId,
      userId: uid,
      role: turn.role,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `voiceSessions/${sessionId}/turns/${id}`);
  }
}

export async function listVoiceTurns(uid: string, sessionId: string): Promise<VoiceTurnRecord[]> {
  try {
    const q = query(
      collection(db, 'voiceSessions', sessionId, 'turns'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VoiceTurnRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `voiceSessions/${sessionId}/turns`);
  }
}

export async function deleteVoiceSessionRecord(uid: string, sessionId: string): Promise<void> {
  try {
    // Delete child text turns first (owner-scoped)
    const turnsSnap = await getDocs(
      query(collection(db, 'voiceSessions', sessionId, 'turns'), where('userId', '==', uid), limit(250))
    );
    if (!turnsSnap.empty) {
      const batch = writeBatch(db);
      for (const d of turnsSnap.docs) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'voiceSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voiceSessions/${sessionId}`);
  }
}

export async function deleteAllVoiceSessions(uid: string): Promise<void> {
  try {
    const sessions = await listVoiceSessions(uid, 50);
    for (const s of sessions) {
      await deleteVoiceSessionRecord(uid, s.id);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'voiceSessions');
  }
}
