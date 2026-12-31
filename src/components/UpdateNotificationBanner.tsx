import { useMemo, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { readOffline, writeOffline } from '../lib/offlineStore';

/**
 * Compact student notification banner that surfaces ONLY officially verified
 * curriculum or assessment updates that directly affect the learner's level.
 * Administrative announcements, pending reviews, and rejected docs never appear.
 */
export function UpdateNotificationBanner({ onOpenResources }: { onOpenResources?: () => void }) {
  const { user, profile, educationUpdates } = useAuth();
  const [dismissedIds, setDismissedIds] = useState<string[]>(() =>
    readOffline<string[]>('dismissed_update_ids', [])
  );

  const relevantUpdates = useMemo(() => {
    if (!user || educationUpdates.length === 0) return [];
    const cls = (profile?.classLevel || 'S1').toUpperCase();
    const isLower = ['S1', 'S2', 'S3', 'S4'].includes(cls);
    const isUpper = ['S5', 'S6'].includes(cls);

    return educationUpdates.filter((u) => {
      if (u.verificationStatus !== 'Officially verified') return false;
      if (u.documentStatus !== 'current') return false;
      if (!u.affectsStudents) return false;
      if (u.documentPurpose === 'Administrative Announcement') return false;
      if (dismissedIds.includes(u.id)) return false;

      if (u.educationLevel === 'Both Secondary Levels' || u.educationLevel === 'General') {
        return true;
      }
      if (isLower && u.educationLevel === 'Lower Secondary') return true;
      if (isUpper && u.educationLevel === 'Upper Secondary') return true;
      if (profile?.educationLevel === 'Primary' && u.educationLevel === 'Primary') return true;
      return false;
    });
  }, [user, profile, educationUpdates, dismissedIds]);

  if (relevantUpdates.length === 0) return null;

  const latest = relevantUpdates[0];
  const subjectsLabel = latest.subjects?.length ? latest.subjects.slice(0, 3).join(', ') : 'General Secondary';

  function handleDismiss() {
    const next = Array.from(new Set([...dismissedIds, latest.id])).slice(-100);
    setDismissedIds(next);
    writeOffline('dismissed_update_ids', next);
  }

  return (
    <div
      role="status"
      className="bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900 px-4 py-2 text-xs text-emerald-950 dark:text-emerald-100"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <Bell className="h-3.5 w-3.5 text-[#0d6a45] dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          <p className="leading-snug">
            <span className="font-semibold">Officially verified update ({subjectsLabel}):</span>{' '}
            <span>{latest.title}</span>
            <span className="text-emerald-800/80 dark:text-emerald-300/80">
              {' '}
              — {latest.sourceOrganisation} · {latest.educationLevel}
              {latest.publicationDate ? ` · ${latest.publicationDate}` : ''}
            </span>
            {onOpenResources && (
              <button
                type="button"
                onClick={onOpenResources}
                className="ml-2 underline font-medium text-[#0d6a45] dark:text-emerald-300"
              >
                View details
              </button>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss update notification"
          className="p-1 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-200/50 dark:hover:bg-emerald-900/50 rounded shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
