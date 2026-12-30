import { useState } from 'react';
import { AppSelect } from './CustomSelect';
import { X } from 'lucide-react';
import { submitQualityReport } from '../lib/db';
import { useAuth } from '../lib/authContext';

const ISSUE_TYPES = [
  'Curriculum Mismatch',
  'Math Calculation Error',
  'Old vs CBC Confusion',
  'Translation Issue',
  'Other',
] as const;

export function QualityReportModal({
  open,
  onClose,
  subject,
  classLevel,
  topic,
  excerpt,
}: {
  open: boolean;
  onClose: () => void;
  subject: string;
  classLevel: string;
  topic: string;
  excerpt: string;
}) {
  const { user, signInWithGoogle } = useAuth();
  const [issueType, setIssueType] = useState<(typeof ISSUE_TYPES)[number]>('Curriculum Mismatch');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (details.trim().length < 5) {
      setError('Please describe the issue briefly so reviewers can verify it.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitQualityReport(user.uid, {
        subject,
        classLevel,
        topic,
        issueType,
        excerpt: excerpt.slice(0, 1800) || topic,
        details: details.trim(),
      });
      setDone(true);
      setDetails('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Report Academic Quality Issue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {classLevel} · {subject} · {topic}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="space-y-4 py-2">
            <p className="text-sm text-slate-700 dark:text-slate-200">
              Thank you. Your report has been logged for curriculum administrator review.
            </p>
            <button
              type="button"
              onClick={() => {
                setDone(false);
                onClose();
              }}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0d6a45] text-white hover:bg-[#0a5236]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Issue category
              </label>
              <AppSelect
                label="Issue Category"
                value={issueType}
                onChange={(e) => setIssueType(e.target.value as (typeof ISSUE_TYPES)[number])}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {ISSUE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                What needs correction?
              </label>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Explain the calculation error, curriculum mismatch, or translation concern..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0d6a45] text-white hover:bg-[#0a5236] disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : user ? 'Submit Report' : 'Sign in & Submit'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
