import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  GitCompare,
  History,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { AppSelect } from './CustomSelect';
import { useAuth } from '../lib/authContext';
import { safeExternalUrl } from '../lib/security';
import {
  analyzeEducationDocumentApi,
  checkEducationUpdatesApi,
  getEducationUpdateStatusApi,
  type EducationUpdateStatusResponse,
} from '../lib/api';
import {
  deleteEducationUpdate,
  listAllEducationUpdatesAdmin,
  listEducationSourceStatuses,
  listEducationUpdateLogsAdmin,
  logEducationUpdateAction,
  saveEducationUpdate,
  updateEducationUpdate,
  upsertEducationSourceStatus,
  type EducationSourceStatusRecord,
  type EducationUpdateLogRecord,
  type EducationUpdateRecord,
} from '../lib/db';
import {
  OFFICIAL_EDUCATION_SOURCES,
  computeEducationVersionDiff,
  type DiscoveredDocumentCandidate,
  type DocumentPurpose,
  type EducationVerificationStatus,
  type UpdateChangeType,
} from '../shared/curriculumUpdates';

const VERIFICATION_OPTIONS: EducationVerificationStatus[] = [
  'Officially verified',
  'Awaiting verification',
  'Supplementary teacher guidance',
  'Historical information',
  'Unverified information',
];

const PURPOSE_OPTIONS: DocumentPurpose[] = [
  'Syllabus',
  'Assessment Guideline',
  'Examination Notice',
  'Sample Assessment Item',
  'Curriculum Framework',
  'Ministry Circular',
  'Teaching Resource',
  'Administrative Announcement',
  'Other',
];

const CHANGE_TYPE_OPTIONS: UpdateChangeType[] = [
  'Syllabus Change',
  'Assessment Format Change',
  'Teaching Method Update',
  'Examination Notice',
  'Administrative Only',
  'Unknown / Needs Review',
];

function formatDateLabel(iso?: string | null): string {
  if (!iso) return 'Not yet checked';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-UG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusPillClasses(status: EducationVerificationStatus): string {
  if (status === 'Officially verified') {
    return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800';
  }
  if (status === 'Awaiting verification') {
    return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800';
  }
  if (status === 'Supplementary teacher guidance') {
    return 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-800';
  }
  if (status === 'Historical information') {
    return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';
  }
  return 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800';
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

export function EducationUpdatesAdminPanel() {
  const { user, refreshEducationUpdates } = useAuth();
  const [monitorStatus, setMonitorStatus] = useState<EducationUpdateStatusResponse | null>(null);
  const [sourceStatuses, setSourceStatuses] = useState<EducationSourceStatusRecord[]>([]);
  const [updates, setUpdates] = useState<EducationUpdateRecord[]>([]);
  const [logs, setLogs] = useState<EducationUpdateLogRecord[]>([]);
  const [candidates, setCandidates] = useState<DiscoveredDocumentCandidate[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [checking, setChecking] = useState(false);
  const [analyzingUrl, setAnalyzingUrl] = useState<string | null>(null);
  const [reprocessingId, setReprocessingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchText, setSearchText] = useState<string>('');

  // Manual Upload / Paste Form
  const [uploadSourceId, setUploadSourceId] = useState<string>('uneb-main');
  const [uploadTitle, setUploadTitle] = useState<string>('');
  const [uploadText, setUploadText] = useState<string>('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isSupplementary, setIsSupplementary] = useState<boolean>(false);
  const [uploadBusy, setUploadBusy] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Classification Modal
  const [editingDoc, setEditingDoc] = useState<EducationUpdateRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPubDate, setEditPubDate] = useState('');
  const [editVersion, setEditVersion] = useState('');
  const [editLevel, setEditLevel] = useState<EducationUpdateRecord['educationLevel']>('Lower Secondary');
  const [editSubjects, setEditSubjects] = useState('');
  const [editPeriod, setEditPeriod] = useState('');
  const [editPurpose, setEditPurpose] = useState<DocumentPurpose>('Assessment Guideline');
  const [editChangeType, setEditChangeType] = useState<UpdateChangeType>('Assessment Format Change');
  const [editAffectsStudents, setEditAffectsStudents] = useState(true);
  const [editSummary, setEditSummary] = useState('');
  const [editMethodNotes, setEditMethodNotes] = useState('');
  const [editConflictFlag, setEditConflictFlag] = useState(false);
  const [editConflictNote, setEditConflictNote] = useState('');

  // Diff Viewer Modal
  const [diffDoc, setDiffDoc] = useState<EducationUpdateRecord | null>(null);

  async function reloadAdminData() {
    const [statusResp, sourcesRows, updateRows, logRows] = await Promise.all([
      getEducationUpdateStatusApi().catch(() => null),
      listEducationSourceStatuses(),
      listAllEducationUpdatesAdmin(),
      listEducationUpdateLogsAdmin().catch(() => []),
    ]);
    if (statusResp) setMonitorStatus(statusResp);
    setSourceStatuses(sourcesRows);
    setUpdates(updateRows);
    setLogs(logRows);
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await reloadAdminData();
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load update dashboard.');
      } finally {
        if (active) setLoadingInitial(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const lastOk = sourceStatuses
      .map((s) => s.lastSuccessAt || '')
      .filter(Boolean)
      .sort()
      .reverse()[0];
    const verified = updates.filter((u) => u.verificationStatus === 'Officially verified' && u.documentStatus === 'current').length;
    const pending = updates.filter((u) => u.verificationStatus === 'Awaiting verification' || u.documentStatus === 'pending').length;
    const manualCount = sourceStatuses.filter((s) => s.accessMode === 'manual_required' || s.status === 'failed' || s.status === 'blocked_by_robots').length;
    const superseded = updates.filter((u) => u.documentStatus === 'superseded' || u.verificationStatus === 'Historical information').length;
    const subjectsSet = new Set<string>();
    for (const u of updates) {
      if (u.verificationStatus === 'Officially verified' && u.documentStatus === 'current') {
        for (const s of u.subjects || []) subjectsSet.add(s);
      }
    }
    return {
      sourcesTotal: OFFICIAL_EDUCATION_SOURCES.length,
      lastOk: lastOk || monitorStatus?.scheduler.lastSuccessfulRunAt || null,
      discovered: candidates.length,
      verified,
      pending,
      manualCount,
      updatedSubjects: subjectsSet.size,
      superseded,
    };
  }, [sourceStatuses, updates, candidates, monitorStatus]);

  const mergedSourceRows = useMemo(() => {
    const map = new Map<string, EducationSourceStatusRecord>();
    for (const row of sourceStatuses) map.set(row.sourceId, row);
    return OFFICIAL_EDUCATION_SOURCES.map((src) => ({
      src,
      status: map.get(src.id) || null,
    }));
  }, [sourceStatuses]);

  const filteredUpdates = useMemo(() => {
    return updates.filter((u) => {
      if (statusFilter !== 'All' && u.verificationStatus !== statusFilter) return false;
      if (searchText.trim()) {
        const hay = `${u.title} ${u.sourceOrganisation} ${(u.subjects || []).join(' ')} ${u.extractedSummary}`.toLowerCase();
        if (!hay.includes(searchText.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [updates, statusFilter, searchText]);

  const diffPreviousDoc = useMemo(() => {
    if (!diffDoc) return null;
    if (diffDoc.previousVersionId) {
      return updates.find((u) => u.id === diffDoc.previousVersionId) || null;
    }
    return (
      updates.find(
        (u) =>
          u.id !== diffDoc.id &&
          u.documentStatus === 'superseded' &&
          (u.documentUrl && diffDoc.documentUrl
            ? u.documentUrl === diffDoc.documentUrl
            : u.sourceId === diffDoc.sourceId && u.title.toLowerCase() === diffDoc.title.toLowerCase())
      ) || null
    );
  }, [diffDoc, updates]);

  async function handleCheckForUpdates() {
    if (!user) return;
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      const knownUrls = updates
        .map((u) => u.documentUrl || '')
        .filter(Boolean);
      const result = await checkEducationUpdatesApi(knownUrls);

      for (const r of result.results) {
        const existing = sourceStatuses.find((s) => s.sourceId === r.sourceId);
        await upsertEducationSourceStatus({
          sourceId: r.sourceId,
          sourceName: r.sourceName,
          organisation: r.organisation,
          url: r.url,
          status: r.status,
          httpStatus: r.httpStatus,
          checkedAt: r.checkedAt,
          lastSuccessAt: r.lastSuccessAt || existing?.lastSuccessAt,
          discoveredCount: r.discoveredCount,
          pdfCount: r.pdfCount,
          robotsAllowed: r.robotsAllowed,
          accessMode: r.accessMode,
          errorMessage: r.errorMessage,
        });
      }

      setCandidates(result.newCandidates);
      await logEducationUpdateAction(
        user.uid,
        'CHECK_SOURCES',
        `Checked ${result.results.length} official sources: ${result.succeeded} reachable, ${result.failed} unreachable/manual, ${result.totalPdfs} PDFs seen, ${result.newCandidates.length} new candidate(s).`
      );
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice(
        `Source check complete: ${result.succeeded}/${result.results.length} portals reachable, ${result.newCandidates.length} new candidate document(s) discovered.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Source check failed.');
    } finally {
      setChecking(false);
    }
  }

  async function handleAnalyzeCandidate(cand: DiscoveredDocumentCandidate) {
    if (!user) return;
    setAnalyzingUrl(cand.documentUrl);
    setError(null);
    setNotice(null);
    try {
      const knownHashes = updates.map((u) => u.contentHash).filter(Boolean);
      const previous = updates.find(
        (u) =>
          u.documentStatus === 'current' &&
          (u.documentUrl === cand.documentUrl ||
            (u.sourceId === cand.sourceId && u.title.toLowerCase() === cand.title.toLowerCase()))
      );
      const analyzed = await analyzeEducationDocumentApi({
        sourceId: cand.sourceId,
        sourceOrganisation: cand.sourceOrganisation,
        sourceUrl: cand.sourceUrl,
        documentUrl: cand.documentUrl,
        titleHint: cand.title,
        knownHashes,
        previousSummary: previous?.extractedSummary,
      });

      if (analyzed.isDuplicate) {
        setNotice(`Skipped duplicate: "${cand.title}" matches an already stored file hash.`);
        setCandidates((prev) => prev.filter((c) => c.documentUrl !== cand.documentUrl));
        return;
      }

      const newId = await saveEducationUpdate(user.uid, {
        sourceId: cand.sourceId,
        sourceOrganisation: analyzed.sourceOrganisation || cand.sourceOrganisation,
        sourceUrl: cand.sourceUrl,
        documentUrl: cand.documentUrl,
        title: analyzed.title || cand.title,
        contentHash: analyzed.contentHash,
        publicationDate: analyzed.publicationDate,
        lastCheckedDate: new Date().toISOString(),
        curriculumVersion: analyzed.curriculumVersion,
        educationLevel: analyzed.educationLevel || 'General',
        subjects: analyzed.subjects || [],
        topics: analyzed.topics || [],
        applicableAssessmentPeriod: analyzed.applicableAssessmentPeriod,
        documentPurpose: analyzed.documentPurpose || 'Other',
        changeType: analyzed.changeType || 'Unknown / Needs Review',
        documentStatus: 'pending',
        versionNumber: previous ? previous.versionNumber + 1 : 1,
        previousVersionId: previous?.id,
        verificationStatus: analyzed.suggestedVerificationStatus || 'Awaiting verification',
        extractedSummary: analyzed.extractedSummary || 'No summary extracted.',
        changeSummary: analyzed.changeSummary,
        answeringMethodNotes: analyzed.answeringMethodNotes,
        rawExcerpt: analyzed.rawExcerpt,
        isOcrUsed: Boolean(analyzed.isOcrUsed),
        affectsStudents: Boolean(analyzed.affectsStudents),
        conflictFlag: Boolean(analyzed.conflictFlag),
        conflictNote: analyzed.conflictNote,
      });

      await logEducationUpdateAction(
        user.uid,
        'ANALYZE_DISCOVERED',
        `Analyzed "${analyzed.title || cand.title}" (${analyzed.changeType}) — queued for admin verification.`,
        newId
      );
      setCandidates((prev) => prev.filter((c) => c.documentUrl !== cand.documentUrl));
      await reloadAdminData();
      setNotice(`Analyzed and queued "${analyzed.title || cand.title}" for review.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setAnalyzingUrl(null);
    }
  }

  async function handleManualUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!uploadFile && uploadText.trim().length < 20) {
      setError('Attach a PDF/text file or paste at least 20 characters of document text.');
      return;
    }
    setUploadBusy(true);
    setError(null);
    setNotice(null);
    try {
      const src = OFFICIAL_EDUCATION_SOURCES.find((s) => s.id === uploadSourceId) || OFFICIAL_EDUCATION_SOURCES[0];
      let uploadedBase64: string | undefined;
      let uploadedMimeType: 'application/pdf' | 'text/plain' | undefined;
      if (uploadFile) {
        if (uploadFile.size > 10 * 1024 * 1024) {
          throw new Error('File must be 10 MB or smaller.');
        }
        uploadedBase64 = await fileToBase64(uploadFile);
        uploadedMimeType =
          uploadFile.type === 'application/pdf' || /\.pdf$/i.test(uploadFile.name)
            ? 'application/pdf'
            : 'text/plain';
      }

      const knownHashes = updates.map((u) => u.contentHash).filter(Boolean);
      const previous = uploadTitle.trim()
        ? updates.find(
            (u) =>
              u.documentStatus === 'current' &&
              u.title.toLowerCase() === uploadTitle.trim().toLowerCase()
          )
        : undefined;

      const analyzed = await analyzeEducationDocumentApi({
        sourceId: src.id,
        sourceOrganisation: isSupplementary ? 'Teacher-Provided Guidance' : src.organisation,
        sourceUrl: src.url,
        titleHint: uploadTitle.trim() || uploadFile?.name || '',
        uploadedBase64,
        uploadedMimeType,
        rawText: !uploadFile ? uploadText.trim() : undefined,
        knownHashes,
        previousSummary: previous?.extractedSummary,
        isTeacherSupplementary: isSupplementary,
      });

      if (analyzed.isDuplicate) {
        setNotice('Duplicate detected: this exact document content is already stored.');
        return;
      }

      const finalVerification: EducationVerificationStatus = isSupplementary
        ? 'Supplementary teacher guidance'
        : analyzed.suggestedVerificationStatus || 'Awaiting verification';

      const newId = await saveEducationUpdate(user.uid, {
        sourceId: isSupplementary ? 'manual-supplementary' : src.id,
        sourceOrganisation: analyzed.sourceOrganisation || src.organisation,
        sourceUrl: src.url,
        title: analyzed.title || uploadTitle.trim() || 'Uploaded Document',
        contentHash: analyzed.contentHash,
        publicationDate: analyzed.publicationDate,
        lastCheckedDate: new Date().toISOString(),
        curriculumVersion: analyzed.curriculumVersion,
        educationLevel: analyzed.educationLevel || 'General',
        subjects: analyzed.subjects || [],
        topics: analyzed.topics || [],
        applicableAssessmentPeriod: analyzed.applicableAssessmentPeriod,
        documentPurpose: analyzed.documentPurpose || 'Other',
        changeType: analyzed.changeType || 'Unknown / Needs Review',
        documentStatus: isSupplementary ? 'current' : 'pending',
        versionNumber: previous ? previous.versionNumber + 1 : 1,
        previousVersionId: previous?.id,
        verificationStatus: finalVerification,
        extractedSummary: analyzed.extractedSummary || 'No summary extracted.',
        changeSummary: analyzed.changeSummary,
        answeringMethodNotes: analyzed.answeringMethodNotes,
        rawExcerpt: analyzed.rawExcerpt,
        isOcrUsed: Boolean(analyzed.isOcrUsed),
        affectsStudents: Boolean(analyzed.affectsStudents),
        conflictFlag: Boolean(analyzed.conflictFlag),
        conflictNote: analyzed.conflictNote,
      });

      await logEducationUpdateAction(
        user.uid,
        'MANUAL_UPLOAD',
        `Uploaded & analyzed "${analyzed.title || uploadTitle.trim()}" (${finalVerification}).`,
        newId
      );

      setUploadTitle('');
      setUploadText('');
      setUploadFile(null);
      setIsSupplementary(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice(`Document "${analyzed.title || 'Uploaded Document'}" analyzed and saved (${finalVerification}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual upload analysis failed.');
    } finally {
      setUploadBusy(false);
    }
  }

  async function handleApproveVerified(doc: EducationUpdateRecord) {
    if (!user) return;
    setBusyId(doc.id);
    setError(null);
    setNotice(null);
    try {
      const priorCurrent = updates.filter(
        (u) =>
          u.id !== doc.id &&
          u.documentStatus === 'current' &&
          ((doc.documentUrl && u.documentUrl === doc.documentUrl) ||
            (u.sourceId === doc.sourceId &&
              u.title.trim().toLowerCase() === doc.title.trim().toLowerCase()))
      );

      let nextVersion = doc.versionNumber || 1;
      let prevId = doc.previousVersionId;
      for (const old of priorCurrent) {
        await updateEducationUpdate(old.id, {
          documentStatus: 'superseded',
          verificationStatus: 'Historical information',
        });
        nextVersion = Math.max(nextVersion, (old.versionNumber || 1) + 1);
        prevId = old.id;
      }

      await updateEducationUpdate(doc.id, {
        verificationStatus: 'Officially verified',
        documentStatus: 'current',
        versionNumber: nextVersion,
        ...(prevId ? { previousVersionId: prevId } : {}),
      });

      await logEducationUpdateAction(
        user.uid,
        'APPROVE_VERIFIED',
        `Approved "${doc.title}" as Officially verified (v${nextVersion})${priorCurrent.length ? `; superseded ${priorCurrent.length} previous version(s)` : ''}.`,
        doc.id
      );
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice(`"${doc.title}" is now Officially verified and active for AI retrieval.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify document.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkSupplementary(doc: EducationUpdateRecord) {
    if (!user) return;
    setBusyId(doc.id);
    setError(null);
    try {
      await updateEducationUpdate(doc.id, {
        verificationStatus: 'Supplementary teacher guidance',
        documentStatus: 'current',
      });
      await logEducationUpdateAction(
        user.uid,
        'MARK_SUPPLEMENTARY',
        `Marked "${doc.title}" as Supplementary teacher guidance.`,
        doc.id
      );
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice(`"${doc.title}" marked as Supplementary teacher guidance.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update document status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(doc: EducationUpdateRecord) {
    if (!user) return;
    setBusyId(doc.id);
    setError(null);
    try {
      await updateEducationUpdate(doc.id, {
        verificationStatus: 'Unverified information',
        documentStatus: 'rejected',
        affectsStudents: false,
      });
      await logEducationUpdateAction(user.uid, 'REJECT_UPDATE', `Rejected "${doc.title}".`, doc.id);
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice(`"${doc.title}" marked as rejected and excluded from AI retrieval.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reject document.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReprocess(doc: EducationUpdateRecord) {
    if (!user) return;
    if (!doc.documentUrl && !doc.rawExcerpt) {
      setError('This record has neither an official document URL nor stored excerpt text to reprocess.');
      return;
    }
    setReprocessingId(doc.id);
    setError(null);
    setNotice(null);
    try {
      const analyzed = await analyzeEducationDocumentApi({
        sourceId: doc.sourceId,
        sourceOrganisation: doc.sourceOrganisation,
        sourceUrl: doc.sourceUrl,
        documentUrl: doc.documentUrl,
        titleHint: doc.title,
        rawText: !doc.documentUrl ? doc.rawExcerpt : undefined,
        knownHashes: [],
        previousSummary: doc.extractedSummary,
        isTeacherSupplementary: doc.verificationStatus === 'Supplementary teacher guidance',
      });
      await updateEducationUpdate(doc.id, {
        title: analyzed.title || doc.title,
        publicationDate: analyzed.publicationDate || doc.publicationDate,
        curriculumVersion: analyzed.curriculumVersion || doc.curriculumVersion,
        educationLevel: analyzed.educationLevel || doc.educationLevel,
        subjects: analyzed.subjects || doc.subjects,
        topics: analyzed.topics || doc.topics,
        applicableAssessmentPeriod: analyzed.applicableAssessmentPeriod || doc.applicableAssessmentPeriod,
        documentPurpose: analyzed.documentPurpose || doc.documentPurpose,
        changeType: analyzed.changeType || doc.changeType,
        extractedSummary: analyzed.extractedSummary || doc.extractedSummary,
        changeSummary: analyzed.changeSummary || doc.changeSummary,
        answeringMethodNotes: analyzed.answeringMethodNotes || doc.answeringMethodNotes,
        affectsStudents: analyzed.affectsStudents ?? doc.affectsStudents,
        conflictFlag: analyzed.conflictFlag ?? doc.conflictFlag,
        conflictNote: analyzed.conflictNote || doc.conflictNote,
        lastCheckedDate: new Date().toISOString(),
      });
      await logEducationUpdateAction(user.uid, 'REPROCESS_UPDATE', `Reprocessed metadata & summary for "${doc.title}".`, doc.id);
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice(`Reprocessed "${doc.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reprocessing failed.');
    } finally {
      setReprocessingId(null);
    }
  }

  async function handleDelete(doc: EducationUpdateRecord) {
    if (!user) return;
    setBusyId(doc.id);
    setError(null);
    try {
      await deleteEducationUpdate(doc.id);
      await logEducationUpdateAction(user.uid, 'DELETE_UPDATE', `Deleted "${doc.title}" (v${doc.versionNumber}).`, doc.id);
      setConfirmDeleteId(null);
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice(`Deleted "${doc.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  }

  function openEditModal(doc: EducationUpdateRecord) {
    setEditingDoc(doc);
    setEditTitle(doc.title);
    setEditPubDate(doc.publicationDate || '');
    setEditVersion(doc.curriculumVersion || '');
    setEditLevel(doc.educationLevel);
    setEditSubjects((doc.subjects || []).join(', '));
    setEditPeriod(doc.applicableAssessmentPeriod || '');
    setEditPurpose(doc.documentPurpose);
    setEditChangeType(doc.changeType);
    setEditAffectsStudents(doc.affectsStudents);
    setEditSummary(doc.extractedSummary);
    setEditMethodNotes(doc.answeringMethodNotes || '');
    setEditConflictFlag(doc.conflictFlag);
    setEditConflictNote(doc.conflictNote || '');
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !editingDoc) return;
    setBusyId(editingDoc.id);
    setError(null);
    try {
      const subjectsArr = editSubjects
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await updateEducationUpdate(editingDoc.id, {
        title: editTitle.trim(),
        publicationDate: editPubDate.trim(),
        curriculumVersion: editVersion.trim(),
        educationLevel: editLevel,
        subjects: subjectsArr,
        applicableAssessmentPeriod: editPeriod.trim(),
        documentPurpose: editPurpose,
        changeType: editChangeType,
        affectsStudents: editAffectsStudents,
        extractedSummary: editSummary.trim(),
        answeringMethodNotes: editMethodNotes.trim(),
        conflictFlag: editConflictFlag,
        conflictNote: editConflictNote.trim(),
      });
      await logEducationUpdateAction(user.uid, 'EDIT_CLASSIFICATION', `Updated metadata for "${editTitle.trim()}".`, editingDoc.id);
      setEditingDoc(null);
      await reloadAdminData();
      await refreshEducationUpdates();
      setNotice('Saved classification changes.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save edits.');
    } finally {
      setBusyId(null);
    }
  }

  if (loadingInitial) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-[#0d6a45]" />
        <span>Loading Uganda Education Intelligence dashboard...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Manual Trigger */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Uganda Education Intelligence &amp; Curriculum Update System
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
            Monitors NCDC, UNEB, and Ministry of Education &amp; Sports portals for new S1–S4 and S5–S6 syllabuses, assessment guidelines, circulars, and notices.{' '}
            {monitorStatus?.scheduler.limitationNote ||
              'Daily in-process checks run while the server stays warm; click Check for Updates anytime for an immediate scan.'}
          </p>
        </div>
        <button
          type="button"
          disabled={checking}
          onClick={() => void handleCheckForUpdates()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
        >
          <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Checking sources...' : 'Check for Updates'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Sources Monitored', value: String(kpis.sourcesTotal) },
          { label: 'Last Successful Check', value: kpis.lastOk ? new Date(kpis.lastOk).toLocaleDateString('en-UG', { month: 'short', day: 'numeric' }) : 'Never' },
          { label: 'New Discovered', value: String(kpis.discovered) },
          { label: 'Officially Verified', value: String(kpis.verified) },
          { label: 'Pending Review', value: String(kpis.pending) },
          { label: 'Manual / Unavailable', value: String(kpis.manualCount) },
          { label: 'Updated Subjects', value: String(kpis.updatedSubjects) },
          { label: 'Historical Versions', value: String(kpis.superseded) },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">{item.label}</p>
            <p className="text-lg font-bold tabular-nums text-[#0b1d36] dark:text-white mt-1">{item.value}</p>
          </div>
        ))}
      </div>

      {/* Official Source Status Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Official Education Sources (7)</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Last scan: {formatDateLabel(kpis.lastOk)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Source Portal</th>
                <th className="px-4 py-2.5 font-medium">Access Mode</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">PDFs / Docs</th>
                <th className="px-4 py-2.5 font-medium">Notes / Last Checked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {mergedSourceRows.map(({ src, status }) => {
                const safeUrl = safeExternalUrl(src.url);
                return (
                  <tr key={src.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0b1d36] dark:text-white">{src.name}</div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#0d6a45] dark:text-emerald-400 hover:underline mt-0.5"
                        >
                          <span>{src.url}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {status?.accessMode === 'automated'
                        ? 'Automated'
                        : status?.accessMode === 'portal_limited'
                          ? 'Portal Login Limited'
                          : status?.accessMode === 'manual_required'
                            ? 'Manual Upload Fallback'
                            : 'Not Checked Yet'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {status?.status === 'ok' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Reachable ({status.httpStatus || 200})
                        </span>
                      )}
                      {status?.status === 'partial' && (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                          <AlertTriangle className="h-3.5 w-3.5" /> Limited ({status.httpStatus || 200})
                        </span>
                      )}
                      {(status?.status === 'failed' || status?.status === 'blocked_by_robots') && (
                        <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-medium">
                          <XCircle className="h-3.5 w-3.5" />{' '}
                          {status.status === 'blocked_by_robots' ? 'Blocked by robots.txt' : 'Unreachable'}
                        </span>
                      )}
                      {!status && (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Clock className="h-3.5 w-3.5" /> Pending check
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                      {status ? `${status.pdfCount} / ${status.discoveredCount}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-xs">
                      {status?.errorMessage || src.notes}
                      {status?.checkedAt && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Checked {formatDateLabel(status.checkedAt)}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Discovered Candidates Queue */}
      {candidates.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
              Newly Discovered Documents ({candidates.length})
            </h3>
            <button
              type="button"
              onClick={() => setCandidates([])}
              className="text-xs text-slate-500 hover:underline"
            >
              Clear list
            </button>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {candidates.map((c) => {
              const safeUrl = safeExternalUrl(c.documentUrl);
              const isBusy = analyzingUrl === c.documentUrl;
              return (
                <div
                  key={c.documentUrl}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-[#0b1d36] dark:text-white truncate">
                      {c.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                      <span>{c.sourceOrganisation}</span>
                      <span>· {c.fileType.toUpperCase()}</span>
                      {c.dateHint && <span>· {c.dateHint}</span>}
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0d6a45] dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(analyzingUrl)}
                    onClick={() => void handleAnalyzeCandidate(c)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                    <span>{isBusy ? 'Analyzing...' : 'Analyze & Queue'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Manual Upload & Stored Updates Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleManualUploadSubmit}
          className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
              Manual Document Upload / Analysis
            </h3>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Use this for UNEB notices, DSpace PDFs when unreachable, scanned circulars (OCR supported), or supplementary teacher notes.
          </p>

          <AppSelect
            label="Source Organisation"
            value={uploadSourceId}
            onChange={(e) => setUploadSourceId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            {OFFICIAL_EDUCATION_SOURCES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </AppSelect>

          <input
            type="text"
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            placeholder="Document title (optional — auto-detected)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
            className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:text-xs file:font-medium file:text-slate-700 dark:file:text-slate-200"
          />

          <textarea
            rows={4}
            value={uploadText}
            onChange={(e) => setUploadText(e.target.value)}
            placeholder="Or paste official circular / guideline text here..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />

          <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isSupplementary}
              onChange={(e) => setIsSupplementary(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>Mark as supplementary teacher guidance (not an official UNEB/NCDC mandate)</span>
          </label>

          <button
            type="submit"
            disabled={uploadBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] disabled:opacity-60 text-white text-xs font-semibold"
          >
            {uploadBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>{uploadBusy ? 'Extracting & Classifying...' : 'Analyze & Save Document'}</span>
          </button>
        </form>

        {/* Stored Documents List */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search titles, subjects, or summaries..."
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <AppSelect
              label="Filter by Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="sm:w-56 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Verification Statuses</option>
              {VERIFICATION_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </AppSelect>
          </div>

          {filteredUpdates.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No education update records match this filter yet. Click <strong>Check for Updates</strong> or upload a PDF to begin.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredUpdates.map((doc) => {
                const safeUrl = safeExternalUrl(doc.documentUrl || doc.sourceUrl);
                const isBusy = busyId === doc.id || reprocessingId === doc.id;
                return (
                  <div
                    key={doc.id}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${statusPillClasses(doc.verificationStatus)}`}
                          >
                            {doc.verificationStatus}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            v{doc.versionNumber} · {doc.documentStatus} · {doc.changeType}
                          </span>
                          {doc.isOcrUsed && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">· OCR</span>
                          )}
                          {doc.conflictFlag && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3" /> Conflict flagged
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-[#0b1d36] dark:text-white">{doc.title}</h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {doc.sourceOrganisation} · {doc.educationLevel} · Published: {doc.publicationDate || 'Not stated'} · Period: {doc.applicableAssessmentPeriod || 'Current'}
                        </p>
                      </div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#0d6a45] dark:text-emerald-400 hover:underline shrink-0"
                        >
                          Source <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {doc.extractedSummary}
                    </p>

                    {doc.conflictFlag && doc.conflictNote && (
                      <div className="rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                        <strong>Review note:</strong> {doc.conflictNote}
                      </div>
                    )}

                    {(doc.subjects?.length || 0) > 0 && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-300">Subjects:</strong>{' '}
                        {doc.subjects?.join(', ')}
                        {doc.affectsStudents ? ' · Affects students' : ' · Admin/reference only'}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {doc.verificationStatus !== 'Officially verified' && doc.documentStatus !== 'superseded' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApproveVerified(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0d6a45] text-white text-[11px] font-semibold hover:bg-[#0a5236] disabled:opacity-50"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Approve Verified
                        </button>
                      )}
                      {doc.verificationStatus !== 'Supplementary teacher guidance' && doc.documentStatus !== 'superseded' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkSupplementary(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                        >
                          Mark Supplementary
                        </button>
                      )}
                      {doc.documentStatus !== 'rejected' && doc.documentStatus !== 'superseded' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReject(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiffDoc(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <GitCompare className="h-3 w-3" /> Version Diff
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReprocess(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${reprocessingId === doc.id ? 'animate-spin' : ''}`} />
                        Reprocess
                      </button>
                      {confirmDeleteId === doc.id ? (
                        <div className="inline-flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(doc)}
                            className="px-2 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-slate-300 text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          aria-label="Delete update"
                          className="ml-auto p-1.5 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Audit History Log */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">Update History Log</h3>
        </div>
        {logs.length === 0 ? (
          <p className="px-5 py-4 text-xs text-slate-500 dark:text-slate-400">
            No update actions recorded yet.
          </p>
        ) : (
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {logs.map((l) => (
              <div key={l.id} className="px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <div>
                  <span className="font-semibold text-[#0b1d36] dark:text-white">{l.action}</span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">{l.summary}</span>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  {l.createdAt ? l.createdAt.toDate().toLocaleString('en-UG') : 'Just now'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Classification Modal */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">Edit Document Classification</h3>
              <button type="button" onClick={() => setEditingDoc(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Title"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={editPubDate}
                onChange={(e) => setEditPubDate(e.target.value)}
                placeholder="Publication date"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                value={editVersion}
                onChange={(e) => setEditVersion(e.target.value)}
                placeholder="Curriculum version"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                value={editPeriod}
                onChange={(e) => setEditPeriod(e.target.value)}
                placeholder="Assessment period"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <AppSelect
                label="Education Level"
                value={editLevel}
                onChange={(e) => setEditLevel(e.target.value as EducationUpdateRecord['educationLevel'])}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="Lower Secondary">Lower Secondary</option>
                <option value="Upper Secondary">Upper Secondary</option>
                <option value="Both Secondary Levels">Both Secondary Levels</option>
                <option value="Primary">Primary</option>
                <option value="General">General</option>
              </AppSelect>
              <AppSelect
                label="Document Purpose"
                value={editPurpose}
                onChange={(e) => setEditPurpose(e.target.value as DocumentPurpose)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {PURPOSE_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </AppSelect>
              <AppSelect
                label="Change Type"
                value={editChangeType}
                onChange={(e) => setEditChangeType(e.target.value as UpdateChangeType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {CHANGE_TYPE_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </AppSelect>
            </div>
            <input
              type="text"
              value={editSubjects}
              onChange={(e) => setEditSubjects(e.target.value)}
              placeholder="Affected subjects (comma-separated)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              required
              value={editSummary}
              onChange={(e) => setEditSummary(e.target.value)}
              placeholder="Extracted summary"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              value={editMethodNotes}
              onChange={(e) => setEditMethodNotes(e.target.value)}
              placeholder="Subject-specific answering method notes (optional)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editAffectsStudents}
                  onChange={(e) => setEditAffectsStudents(e.target.checked)}
                />
                <span>Affects students (enables notification banner when verified)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editConflictFlag}
                  onChange={(e) => setEditConflictFlag(e.target.checked)}
                />
                <span>Flag conflict</span>
              </label>
            </div>
            {editConflictFlag && (
              <input
                type="text"
                value={editConflictNote}
                onChange={(e) => setEditConflictNote(e.target.value)}
                placeholder="Describe conflicting detail..."
                className="w-full rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs"
              />
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingDoc.id}
                className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Version Diff Modal */}
      {diffDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">
                  Version Comparison — {diffDoc.title} (v{diffDoc.versionNumber})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {diffPreviousDoc
                    ? `Comparing against v${diffPreviousDoc.versionNumber} (${diffPreviousDoc.publicationDate || 'unspecified date'})`
                    : 'No previous stored version found — showing current version metadata.'}
                </p>
              </div>
              <button type="button" onClick={() => setDiffDoc(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium w-40">Field</th>
                    <th className="px-3 py-2 font-medium">Previous Version</th>
                    <th className="px-3 py-2 font-medium">Selected Version</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {computeEducationVersionDiff(diffPreviousDoc || {}, diffDoc).map((row) => (
                    <tr key={row.field} className={row.changed && diffPreviousDoc ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''}>
                      <td className="px-3 py-2 font-medium text-[#0b1d36] dark:text-white align-top">
                        {row.field}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300 align-top">
                        {diffPreviousDoc ? row.previousValue : '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-900 dark:text-slate-100 align-top">
                        {row.currentValue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
