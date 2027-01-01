import { useEffect, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { EducationUpdatesAdminPanel } from '../components/EducationUpdatesAdminPanel';
import { ExamItemIndexPanel } from '../components/ExamItemIndexPanel';
import { EducationalResourceResearchPanel } from '../components/EducationalResourceResearchPanel';
import { CommunityAdminTab } from '../components/community/CommunityAdminTab';
import { Trash2, Plus } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import {
  deleteCurriculumDoc,
  listAllUsersAdmin,
  listQualityReportsAdmin,
  listSchools,
  saveCurriculumDoc,
  saveSchool,
  updateQualityReportStatus,
  type CurriculumDocRecord,
  type QualityReportRecord,
  type SchoolRecord,
  type UserProfileRecord,
} from '../lib/db';
import {
  CLASSES_BY_LEVEL,
  STARTER_REFERENCE_NOTES,
  SUBJECTS_BY_LEVEL,
  type EducationLevel,
} from '../shared/curriculumData';

export function AdminPage() {
  const { user, isAdmin, curriculumDocs, examItemMappings, researchedResources, refreshCurriculumDocs } = useAuth();
  const [tab, setTab] = useState<'curriculum' | 'exam-items' | 'research' | 'updates' | 'reports' | 'schools' | 'users' | 'community'>('curriculum');
  const [reports, setReports] = useState<QualityReportRecord[]>([]);
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Curriculum Doc Form
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState<CurriculumDocRecord['sourceType']>('NCDC Syllabus');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>('Lower Secondary');
  const [classLevel, setClassLevel] = useState('S1');
  const [subject, setSubject] = useState('Mathematics');
  const [topic, setTopic] = useState('');
  const [learningOutcome, setLearningOutcome] = useState('');
  const [competency, setCompetency] = useState('');
  const [sectionRef, setSectionRef] = useState('');
  const [officialUrl, setOfficialUrl] = useState('https://ncdc.go.ug/');
  const [isRevisedCbc, setIsRevisedCbc] = useState(true);
  const [contentExcerpt, setContentExcerpt] = useState('');

  // New School Form
  const [schoolName, setSchoolName] = useState('');
  const [district, setDistrict] = useState('');
  const [schoolLevel, setSchoolLevel] = useState<'Primary' | 'Secondary' | 'Mixed'>('Secondary');

  useEffect(() => {
    if (!isAdmin) return;
    void (async () => {
      try {
        const [rep, sch, usr] = await Promise.all([
          listQualityReportsAdmin(),
          listSchools(),
          listAllUsersAdmin(),
        ]);
        setReports(rep);
        setSchools(sch);
        setUsers(usr);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load admin records.');
      }
    })();
  }, [isAdmin]);

  if (!isAdmin || !user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-2">
        <h1 className="text-xl font-bold text-[#0b1d36] dark:text-white">
          Administrator access required
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Only verified curriculum administrators can manage NCDC documents, schools, users, and quality review reports.
        </p>
      </div>
    );
  }

  async function handleAddCurriculum(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setNotice(null);
    try {
      await saveCurriculumDoc(user.uid, {
        title,
        sourceType,
        educationLevel,
        classLevel,
        subject,
        topic,
        learningOutcome,
        competency,
        sectionRef,
        officialUrl,
        isRevisedCbc,
        contentExcerpt,
        visibility: 'public',
      });
      await refreshCurriculumDocs();
      setTitle('');
      setTopic('');
      setLearningOutcome('');
      setCompetency('');
      setSectionRef('');
      setContentExcerpt('');
      setNotice('Curriculum document added to the RAG knowledge base.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save document.');
    }
  }

  async function handleLoadStarterFramework() {
    if (!user) return;
    setError(null);
    setNotice(null);
    try {
      for (const note of STARTER_REFERENCE_NOTES) {
        await saveCurriculumDoc(user.uid, {
          title: note.title,
          sourceType: note.sourceType as CurriculumDocRecord['sourceType'],
          educationLevel: note.educationLevel,
          classLevel: note.classLevel,
          subject: note.subject,
          topic: note.topic,
          learningOutcome: note.learningOutcome,
          competency: note.competency,
          learningActivity: note.learningActivity,
          assessmentStandard: note.assessmentStandard,
          contentExcerpt: note.contentExcerpt,
          officialUrl: note.officialUrl,
          sectionRef: note.sectionRef,
          isRevisedCbc: note.isRevisedCbc,
          visibility: 'public',
        });
      }
      await refreshCurriculumDocs();
      setNotice('Added 3 official NCDC framework reference guides to the knowledge base.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add framework notes.');
    }
  }

  async function handleAddSchool(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setNotice(null);
    try {
      await saveSchool(user.uid, { name: schoolName, district, level: schoolLevel });
      setSchools(await listSchools());
      setSchoolName('');
      setDistrict('');
      setNotice('School registered.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register school.');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
            Administrator Console
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage NCDC curriculum knowledge base documents, schools, accounts, and academic quality reports.
          </p>
        </div>
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'curriculum', label: `Curriculum (${curriculumDocs.length})` },
            { id: 'exam-items', label: `Exam Item Index (${examItemMappings.length})` },
            { id: 'research', label: `Researched Lessons (${researchedResources.length})` },
            { id: 'updates', label: 'Education Updates' },
            { id: 'reports', label: `Reports (${reports.length})` },
            { id: 'schools', label: `Schools (${schools.length})` },
            { id: 'users', label: `Users (${users.length})` },
            { id: 'community', label: 'Community' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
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

      {tab === 'curriculum' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddCurriculum}
            className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                Add Curriculum Document
              </h2>
              {curriculumDocs.length === 0 && (
                <button
                  type="button"
                  onClick={() => void handleLoadStarterFramework()}
                  className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Load NCDC guides
                </button>
              )}
            </div>

            <input
              type="text"
              required
              placeholder="Document title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <AppSelect
                label="Document Source Type"
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as CurriculumDocRecord['sourceType'])}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="NCDC Syllabus">NCDC Syllabus</option>
                <option value="Teaching Guide">Teaching Guide</option>
                <option value="Learning Framework">Learning Framework</option>
                <option value="Assessment Guideline">Assessment Guideline</option>
                <option value="Historical UNEB (Pre-CBC)">Historical UNEB (Pre-CBC)</option>
              </AppSelect>
              <AppSelect
                label="Education Level"
                value={educationLevel}
                onChange={(e) => {
                  const lvl = e.target.value as EducationLevel;
                  setEducationLevel(lvl);
                  setClassLevel(CLASSES_BY_LEVEL[lvl][0]);
                  setSubject(SUBJECTS_BY_LEVEL[lvl][0]);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Primary">Primary</option>
                <option value="Lower Secondary">Lower Secondary</option>
                <option value="Upper Secondary">Upper Secondary</option>
              </AppSelect>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <AppSelect
                label="Select Class"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {CLASSES_BY_LEVEL[educationLevel].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </AppSelect>
              <AppSelect
                label="Select Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS_BY_LEVEL[educationLevel].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </AppSelect>
            </div>
            <input
              type="text"
              required
              placeholder="Topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              placeholder="Learning Outcome (from syllabus)"
              value={learningOutcome}
              onChange={(e) => setLearningOutcome(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              placeholder="Competency / Generic Skill"
              value={competency}
              onChange={(e) => setCompetency(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Section / Page Ref"
                value={sectionRef}
                onChange={(e) => setSectionRef(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="url"
                placeholder="Official URL"
                value={officialUrl}
                onChange={(e) => setOfficialUrl(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isRevisedCbc}
                onChange={(e) => setIsRevisedCbc(e.target.checked)}
              />
              <span>Revised CBC document (uncheck if historical pre-CBC)</span>
            </label>
            <textarea
              rows={5}
              required
              placeholder="Paste authentic syllabus excerpt or teaching guide content..."
              value={contentExcerpt}
              onChange={(e) => setContentExcerpt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236]"
            >
              <Plus className="h-4 w-4" />
              <span>Publish to Knowledge Base</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {curriculumDocs.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {doc.classLevel} · {doc.subject} · {doc.sourceType}
                  </p>
                  <p className="text-sm font-bold text-[#0b1d36] dark:text-white">{doc.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {doc.contentExcerpt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCurriculumDoc(doc.id);
                    await refreshCurriculumDocs();
                  }}
                  aria-label="Delete document"
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'updates' && <EducationUpdatesAdminPanel />}

      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No academic quality feedback reports submitted yet.
            </p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {r.issueType} · {r.classLevel} · {r.subject} · Status: {r.status}
                  </p>
                  <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">{r.topic}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{r.details}</p>
                </div>
                <AppSelect
                  label="Report Status"
                  value={r.status}
                  onChange={async (e) => {
                    const next = e.target.value as 'open' | 'reviewed' | 'resolved';
                    await updateQualityReportStatus(r.id, next);
                    setReports(await listQualityReportsAdmin());
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 min-w-[120px]"
                >
                  <option value="open">Open</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="resolved">Resolved</option>
                </AppSelect>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'exam-items' && <ExamItemIndexPanel mode="admin" />}

      {tab === 'schools' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddSchool}
            className="md:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">Register School</h2>
            <input
              type="text"
              required
              placeholder="School name"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="District"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <AppSelect
              label="School Level"
              value={schoolLevel}
              onChange={(e) => setSchoolLevel(e.target.value as 'Primary' | 'Secondary' | 'Mixed')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="Primary">Primary</option>
              <option value="Secondary">Secondary</option>
              <option value="Mixed">Mixed</option>
            </AppSelect>
            <button
              type="submit"
              className="w-full px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold"
            >
              Add School
            </button>
          </form>
          <div className="md:col-span-7 space-y-2.5">
            {schools.map((s) => (
              <div
                key={s.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4"
              >
                <p className="text-sm font-bold text-[#0b1d36] dark:text-white">{s.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {s.district} · {s.level}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3">Language</th>
                <th className="px-4 py-3">School</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="px-4 py-3 font-medium">{u.displayName}</td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3 tabular-nums">{u.classLevel}</td>
                  <td className="px-4 py-3">{u.preferredLanguage}</td>
                  <td className="px-4 py-3 text-slate-500">{u.schoolName || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'research' && (
        <div className="space-y-4">
          <EducationalResourceResearchPanel />
        </div>
      )}

      {tab === 'community' && <CommunityAdminTab />}
    </div>
  );
}
