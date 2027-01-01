import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Cpu,
  DatabaseBackup,
  Flag,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Palette,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppSelect } from '../components/CustomSelect';
import { EducationUpdatesAdminPanel } from '../components/EducationUpdatesAdminPanel';
import { ExamItemIndexPanel } from '../components/ExamItemIndexPanel';
import { EducationalResourceResearchPanel } from '../components/EducationalResourceResearchPanel';
import { CommunityAdminTab } from '../components/community/CommunityAdminTab';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminUsersTab } from '../components/admin/AdminUsersTab';
import { AdminFeaturesTab } from '../components/admin/AdminFeaturesTab';
import { AdminAiTab } from '../components/admin/AdminAiTab';
import { AdminSecurityTab } from '../components/admin/AdminSecurityTab';
import { AdminBackupsTab } from '../components/admin/AdminBackupsTab';
import { AdminCustomizationTab } from '../components/admin/AdminCustomizationTab';
import { AdminCatalogPanel } from '../components/admin/AdminCatalogPanel';
import { useAuth } from '../lib/authContext';
import {
  deleteCurriculumDoc,
  listQualityReportsAdmin,
  listSchools,
  saveCurriculumDoc,
  saveSchool,
  updateQualityReportStatus,
  type CurriculumDocRecord,
  type QualityReportRecord,
  type SchoolRecord,
} from '../lib/db';
import {
  fetchAggregatedAnalyticsCounts,
  logAdminAction,
  type ActorInfo,
} from '../lib/adminControlDb';
import {
  getAdminRoleDef,
  type AdminPermission,
} from '../shared/adminControlTypes';
import {
  CLASSES_BY_LEVEL,
  STARTER_REFERENCE_NOTES,
  SUBJECTS_BY_LEVEL,
  type EducationLevel,
} from '../shared/curriculumData';

type AdminSectionId =
  | 'overview'
  | 'users'
  | 'features'
  | 'ai'
  | 'content'
  | 'community'
  | 'reports'
  | 'security'
  | 'backups'
  | 'customization';

type ContentSubTab = 'docs' | 'catalog' | 'exam-items' | 'research' | 'updates' | 'schools';

export function AdminPage() {
  const {
    user,
    profile,
    isAdmin,
    adminRole,
    hasPermission,
    curriculumDocs,
    examItemMappings,
    researchedResources,
    refreshCurriculumDocs,
    refreshPlatformConfig,
  } = useAuth();

  const [section, setSection] = useState<AdminSectionId>('overview');
  const [contentSubTab, setContentSubTab] = useState<ContentSubTab>('docs');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [reports, setReports] = useState<QualityReportRecord[]>([]);
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [pendingAlertsCount, setPendingAlertsCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Existing New Curriculum Doc Form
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

  // Existing New School Form
  const [schoolName, setSchoolName] = useState('');
  const [district, setDistrict] = useState('');
  const [schoolLevel, setSchoolLevel] = useState<'Primary' | 'Secondary' | 'Mixed'>('Secondary');

  const actor: ActorInfo = {
    uid: user?.uid || 'unknown',
    name: profile?.displayName || user?.displayName || 'Administrator',
    role: adminRole || 'super_admin',
  };

  useEffect(() => {
    if (!isAdmin) return;
    void (async () => {
      try {
        const [rep, sch, agg] = await Promise.all([
          listQualityReportsAdmin().catch(() => []),
          listSchools().catch(() => []),
          fetchAggregatedAnalyticsCounts(30).catch(() => null),
        ]);
        setReports(rep);
        setSchools(sch);
        if (agg) {
          setPendingAlertsCount(
            agg.pendingTeacherVerifications +
              agg.openQualityReports +
              agg.openCommunityReports +
              agg.openSecurityAlerts
          );
        }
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
          Only verified administrators with an assigned role can open the CBC AI Super Admin Control Centre.
        </p>
      </div>
    );
  }

  const navSections: Array<{
    id: AdminSectionId;
    label: string;
    icon: typeof LayoutDashboard;
    required: AdminPermission;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview & Analytics', icon: BarChart3, required: 'overview.view' },
    { id: 'users', label: 'Users & Roles', icon: Users, required: 'users.view' },
    { id: 'features', label: 'Feature Control', icon: SlidersHorizontal, required: 'features.manage' },
    { id: 'ai', label: 'AI Management', icon: Cpu, required: 'ai.view' },
    { id: 'content', label: 'Content & Curriculum', icon: BookOpen, required: 'curriculum.manage' },
    { id: 'community', label: 'Community', icon: MessageSquare, required: 'community.manage' },
    {
      id: 'reports',
      label: 'Quality Reports',
      icon: Flag,
      required: 'reports.view',
      badge: reports.filter((r) => r.status === 'open').length || undefined,
    },
    { id: 'security', label: 'Security & Audit', icon: ShieldCheck, required: 'security.view' },
    { id: 'backups', label: 'Backups & Restore', icon: DatabaseBackup, required: 'backups.manage' },
    { id: 'customization', label: 'Customization', icon: Palette, required: 'customization.manage' },
  ];

  const allowedSections = navSections.filter((s) => hasPermission(s.required));
  const activeSection = allowedSections.some((s) => s.id === section)
    ? section
    : allowedSections[0]?.id || 'overview';

  const roleDef = getAdminRoleDef(adminRole);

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
      await logAdminAction(actor, {
        category: 'content',
        action: 'Published curriculum document',
        targetType: 'curriculumDocs',
        summary: `Published "${title}" (${classLevel} ${subject}).`,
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
      await logAdminAction(actor, {
        category: 'content',
        action: 'Registered school',
        targetType: 'schools',
        summary: `Registered school "${schoolName}" in ${district}.`,
      });
      setSchools(await listSchools());
      setSchoolName('');
      setDistrict('');
      setNotice('School registered.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register school.');
    }
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 text-[#0b1d36] dark:text-white">
          <LayoutDashboard className="h-5 w-5 text-[#0d6a45] dark:text-emerald-400" />
          <span className="font-bold text-sm">Control Centre</span>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
          Role: <strong className="text-slate-700 dark:text-slate-200">{roleDef?.label || adminRole}</strong>
        </p>
      </div>

      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
        {allowedSections.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#0b1d36] text-white dark:bg-[#0d6a45]'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge ? (
                <span className="rounded-full bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Control Centre Top Bar */}
      <header className="sticky top-0 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Control Centre menu"
            className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-[#0b1d36] dark:text-white truncate">
              CBC AI Super Admin Control Centre
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {allowedSections.find((s) => s.id === activeSection)?.label || 'Administration'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSection(pendingAlertsCount > 0 ? 'users' : 'overview')}
            title="Pending admin actions"
            className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Bell className="h-3.5 w-3.5" />
            <span className="tabular-nums">{pendingAlertsCount}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-w-0 relative">
        {/* Desktop Inner Sidebar */}
        <aside className="hidden lg:block w-60 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
          {sidebarContent}
        </aside>

        {/* Mobile Inner Sidebar Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full shadow-2xl border-r border-slate-200 dark:border-slate-800">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Active Panel Content */}
        <div className="flex-1 min-w-0 p-4 sm:p-6 max-w-7xl mx-auto w-full space-y-5">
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

          {activeSection === 'overview' && (
            <AdminOverviewTab canViewAnalytics={hasPermission('analytics.view')} />
          )}

          {activeSection === 'users' && (
            <AdminUsersTab
              actor={actor}
              canManageRoles={hasPermission('roles.manage')}
              canSuspend={hasPermission('users.suspend')}
              canVerifyTeachers={hasPermission('users.verify_teacher')}
            />
          )}

          {activeSection === 'features' && (
            <AdminFeaturesTab actor={actor} onConfigSaved={refreshPlatformConfig} />
          )}

          {activeSection === 'ai' && (
            <AdminAiTab actor={actor} canManageAi={hasPermission('ai.manage')} />
          )}

          {activeSection === 'content' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
                {[
                  { id: 'docs', label: `Curriculum (${curriculumDocs.length})` },
                  { id: 'catalog', label: 'Subjects, Quizzes & Certificates' },
                  { id: 'exam-items', label: `Exam Item Index (${examItemMappings.length})` },
                  { id: 'research', label: `Researched Lessons (${researchedResources.length})` },
                  { id: 'updates', label: 'Education Updates' },
                  { id: 'schools', label: `Schools (${schools.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setContentSubTab(t.id as ContentSubTab)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      contentSubTab === t.id
                        ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {contentSubTab === 'docs' && (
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
                        onChange={(e) =>
                          setSourceType(e.target.value as CurriculumDocRecord['sourceType'])
                        }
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
                            await logAdminAction(actor, {
                              category: 'content',
                              action: 'Deleted curriculum document',
                              targetType: 'curriculumDocs',
                              targetId: doc.id,
                              summary: `Removed curriculum doc "${doc.title}".`,
                            });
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

              {contentSubTab === 'catalog' && <AdminCatalogPanel actor={actor} />}
              {contentSubTab === 'exam-items' && <ExamItemIndexPanel mode="admin" />}
              {contentSubTab === 'research' && <EducationalResourceResearchPanel />}
              {contentSubTab === 'updates' && <EducationUpdatesAdminPanel />}

              {contentSubTab === 'schools' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleAddSchool}
                    className="md:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                  >
                    <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
                      Register School
                    </h2>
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
            </div>
          )}

          {activeSection === 'community' && <CommunityAdminTab />}

          {activeSection === 'reports' && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
                Academic Quality Reports
              </h2>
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
                        await logAdminAction(actor, {
                          category: 'community',
                          action: 'Updated quality report status',
                          targetType: 'qualityReports',
                          targetId: r.id,
                          summary: `Marked quality report "${r.topic}" as ${next}.`,
                        });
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

          {activeSection === 'security' && (
            <AdminSecurityTab
              actor={actor}
              canViewSecurity={hasPermission('security.view')}
              canViewAudit={hasPermission('audit.view')}
            />
          )}

          {activeSection === 'backups' && (
            <AdminBackupsTab actor={actor} onRestored={refreshPlatformConfig} />
          )}

          {activeSection === 'customization' && (
            <AdminCustomizationTab actor={actor} onConfigSaved={refreshPlatformConfig} />
          )}
        </div>
      </div>
    </div>
  );
}
