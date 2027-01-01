import { useEffect, useState } from 'react';
import { generateSafeId } from './security';

/**
 * Browser offline storage & sync queue for Uganda CBC AI.
 * Keeps notes, saved questions, flashcards, mistakes, study plans, saved explanations,
 * and active exam simulator drafts available without an internet connection.
 *
 * NOTE: This provides genuine browser offline data persistence and queued sync.
 * Local LLM weights (e.g. Qwen 2.5 3B Instruct GGUF / llama.cpp) are NOT bundled
 * in this web cloud runtime; live AI generation requires connectivity.
 */

const PREFIX = 'ug_cbc_offline_v1:';

export type OfflineKey =
  | 'saved_explanations'
  | 'downloaded_questions'
  | 'bookmarks'
  | 'mistakes'
  | 'flashcards'
  | 'study_plans'
  | 'exam_draft'
  | 'exam_attempts'
  | 'sync_queue'
  | 'verified_education_updates'
  | 'education_sync_meta'
  | 'dismissed_update_ids'
  | 'exam_item_mappings'
  | 'learning_profile'
  | 'researched_resources';

export interface SavedExplanationItem {
  id: string;
  title: string;
  subject: string;
  classLevel: string;
  topic: string;
  commandWord: string;
  marks: number | null;
  mode: string;
  content: string;
  savedAt: number;
}

export interface OfflineSyncOp {
  id: string;
  ownerUid?: string;
  kind: 'save_mistake' | 'save_flashcard' | 'toggle_mistake' | 'review_flashcard';
  payload: Record<string, unknown>;
  createdAt: number;
}

export function readOffline<T>(key: OfflineKey, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeOffline<T>(key: OfflineKey, value: T): boolean {
  try {
    localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeOffline(key: OfflineKey): void {
  try {
    localStorage.removeItem(`${PREFIX}${key}`);
  } catch {
    // Ignore storage errors
  }
}

export function enqueueSyncOp(op: Omit<OfflineSyncOp, 'id' | 'createdAt'>): void {
  const queue = readOffline<OfflineSyncOp[]>('sync_queue', []);
  queue.push({
    ...op,
    id: generateSafeId('op'),
    createdAt: Date.now(),
  });
  writeOffline('sync_queue', queue.slice(-100));
}

export function saveExplanationOffline(item: Omit<SavedExplanationItem, 'id' | 'savedAt'>): SavedExplanationItem {
  const list = readOffline<SavedExplanationItem[]>('saved_explanations', []);
  const entry: SavedExplanationItem = {
    ...item,
    id: generateSafeId('exp'),
    savedAt: Date.now(),
  };
  writeOffline('saved_explanations', [entry, ...list].slice(0, 60));
  return entry;
}

export function listSavedExplanationsOffline(): SavedExplanationItem[] {
  return readOffline<SavedExplanationItem[]>('saved_explanations', []);
}

export function deleteSavedExplanationOffline(id: string): void {
  const list = readOffline<SavedExplanationItem[]>('saved_explanations', []);
  writeOffline(
    'saved_explanations',
    list.filter((e) => e.id !== id)
  );
}

/**
 * Simple SM-2 spaced repetition scheduler for flashcards.
 * quality: 1 = Again, 3 = Hard, 4 = Good, 5 = Easy
 */
export function computeSm2Review(
  card: { easeFactor: number; intervalDays: number; repetitions: number },
  quality: 1 | 3 | 4 | 5
): { easeFactor: number; intervalDays: number; repetitions: number; nextReviewAtMs: number } {
  let ease = card.easeFactor || 2.5;
  let reps = card.repetitions || 0;
  let interval = card.intervalDays || 0;

  if (quality < 3) {
    reps = 0;
    interval = 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 3;
    else interval = Math.max(1, Math.round(interval * ease));
    reps += 1;
  }

  ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  ease = Math.max(1.3, Math.min(3.5, Math.round(ease * 100) / 100));

  const nextReviewAtMs = Date.now() + interval * 24 * 60 * 60 * 1000;
  return { easeFactor: ease, intervalDays: interval, repetitions: reps, nextReviewAtMs };
}

export function useOnlineStatus(): { online: boolean; pendingOps: number } {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingOps, setPendingOps] = useState<number>(
    () => readOffline<OfflineSyncOp[]>('sync_queue', []).length
  );

  useEffect(() => {
    const updateOnline = () => {
      setOnline(navigator.onLine);
      setPendingOps(readOffline<OfflineSyncOp[]>('sync_queue', []).length);
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    const interval = window.setInterval(() => {
      setPendingOps(readOffline<OfflineSyncOp[]>('sync_queue', []).length);
    }, 4000);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.clearInterval(interval);
    };
  }, []);

  return { online, pendingOps };
}
