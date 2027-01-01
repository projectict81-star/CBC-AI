import { useState } from 'react';
import { X } from 'lucide-react';

const CONSENT_KEY = 'ug_cbc_privacy_notice_v1';

export function PrivacyNoticeBanner({ onOpenPrivacy }: { onOpenPrivacy: () => void }) {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONSENT_KEY) === 'accepted';
    } catch {
      return true;
    }
  });

  if (dismissed) return null;

  function handleAccept() {
    try {
      localStorage.setItem(CONSENT_KEY, 'accepted');
    } catch {
      // Ignore storage failures
    }
    setDismissed(true);
  }

  return (
    <div
      role="region"
      aria-label="Privacy and cookie notice"
      className="fixed bottom-4 left-4 right-4 lg:left-72 z-40 max-w-2xl mx-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300"
    >
      <p className="leading-relaxed">
        We use essential browser storage for sign-in and offline study drafts, and future advertising cookies may support keeping this site free. See our{' '}
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="font-semibold text-[#0d6a45] dark:text-emerald-400 underline"
        >
          Privacy Policy
        </button>
        .
      </p>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleAccept}
          className="px-3.5 py-1.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white font-semibold"
        >
          Got it
        </button>
        <button
          type="button"
          onClick={handleAccept}
          aria-label="Dismiss privacy notice"
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
