import { useCallback, useEffect, useState } from 'react';
import { Download, History, RefreshCw, Upload } from 'lucide-react';
import {
  createAndDownloadBackup,
  listBackupRecords,
  parseBackupFile,
  restorePlatformConfigsFromBackup,
  type ActorInfo,
  type BackupRecord,
  type ParsedBackupPreview,
} from '../../lib/adminControlDb';
import { ConfirmActionDialog } from './ConfirmActionDialog';

const BACKUP_COLLECTION_OPTIONS = [
  { id: 'platformConfig', label: 'Platform Config (flags, AI, branding)' },
  { id: 'curriculumDocs', label: 'NCDC Curriculum Docs' },
  { id: 'curriculumCatalog', label: 'Managed Curriculum Catalog' },
  { id: 'examItemMappings', label: 'Exam Item Index' },
  { id: 'educationUpdates', label: 'Education Updates' },
  { id: 'schools', label: 'Schools Directory' },
  { id: 'communityConfig', label: 'Community Config' },
  { id: 'communityRooms', label: 'Community Rooms' },
  { id: 'promptVersions', label: 'Prompt Version History' },
  { id: 'adminRoles', label: 'Admin Role Assignments' },
];

export function AdminBackupsTab({
  actor,
  onRestored,
}: {
  actor: ActorInfo;
  onRestored: () => Promise<void>;
}) {
  const [label, setLabel] = useState('Pre-release snapshot');
  const [selectedCols, setSelectedCols] = useState<string[]>([
    'platformConfig',
    'curriculumDocs',
    'curriculumCatalog',
    'schools',
    'communityConfig',
    'promptVersions',
  ]);
  const [records, setRecords] = useState<BackupRecord[]>([]);
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      setRecords(await listBackupRecords());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load backup history.');
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  function toggleCol(id: string) {
    setSelectedCols((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleCreateBackup() {
    if (!label.trim() || selectedCols.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const rec = await createAndDownloadBackup(label.trim(), selectedCols, actor);
      setNotice(
        `Backup "${rec.label}" downloaded (${rec.recordCount} records, SHA-256 ${rec.sha256.slice(0, 12)}…).`
      );
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create backup snapshot.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      setPreview(await parseBackupFile(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid backup file.');
      setPreview(null);
    }
  }

  async function handleConfirmRestore() {
    if (!preview) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await restorePlatformConfigsFromBackup(preview, actor);
      setNotice(
        `Restored ${res.restoredCount} platform configuration document(s) from "${preview.label}".`
      );
      setPreview(null);
      setRestoreOpen(false);
      await loadHistory();
      await onRestored();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Backup &amp; Recovery
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Export downloadable JSON snapshots with verified SHA-256 checksums, review history, and restore platform configuration safely.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadHistory()}
          className="self-start sm:self-auto p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          aria-label="Refresh backups"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Backup */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Create Snapshot Backup</h3>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Snapshot label"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {BACKUP_COLLECTION_OPTIONS.map((opt) => (
              <label
                key={opt.id}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedCols.includes(opt.id)}
                  onChange={() => toggleCol(opt.id)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={busy || !label.trim() || selectedCols.length === 0}
            onClick={() => void handleCreateBackup()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{busy ? 'Creating Snapshot…' : 'Export JSON Backup & Record Checksum'}</span>
          </button>
        </div>

        {/* Guarded Restore */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Guarded Configuration Restore</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Upload a previously exported Uganda CBC AI backup JSON file to inspect its checksum and record counts before restoring <code>platformConfig</code> documents.
          </p>

          <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 px-4 py-6 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#0d6a45] cursor-pointer">
            <Upload className="h-4 w-4" />
            <span>Select Backup JSON File</span>
            <input type="file" accept=".json,application/json" className="hidden" onChange={handleFileSelect} />
          </label>

          {preview && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2 text-xs">
              <p className="font-bold text-[#0b1d36] dark:text-white">{preview.label}</p>
              <p className="text-slate-500">
                Exported: {preview.exportedAt} · {preview.totalRecords} total records
              </p>
              <p className="font-mono text-[10px] text-slate-500 break-all">
                SHA-256: {preview.sha256}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {preview.collections.map((c) => (
                  <span key={c.name} className="rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px]">
                    {c.name}: {c.count}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setRestoreOpen(true)}
                className="w-full mt-2 px-3 py-2 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
              >
                Preview &amp; Restore Platform Config
              </button>
            </div>
          )}
        </div>
      </div>

      {/* History */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Backup &amp; Restore History</h3>
        </div>
        {records.length === 0 ? (
          <p className="text-xs text-slate-500">No backup snapshots recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {records.map((r) => (
              <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#0b1d36] dark:text-white">
                    {r.label}{' '}
                    <span className="uppercase text-[10px] text-emerald-700 dark:text-emerald-400 ml-1">
                      {r.status}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    {r.recordCount} records · {(r.sizeBytes / 1024).toFixed(1)} KB · By {r.createdByName || r.createdByUid}
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">SHA-256: {r.sha256.slice(0, 24)}…</p>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString() : 'Just now'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmActionDialog
        open={restoreOpen}
        title="Confirm Configuration Restore"
        description={`This will overwrite current platformConfig settings (feature flags, AI config, customization) using "${preview?.label || 'snapshot'}".`}
        confirmLabel="Restore Settings"
        tone="danger"
        requireTypedText="RESTORE"
        busy={busy}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreOpen(false)}
      />
    </div>
  );
}
