import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Home,
  GraduationCap,
  ClipboardList,
  Calculator,
  PenTool,
  Compass,
  Layers,
  CheckSquare,
  BarChart3,
  BookOpen,
  Settings,
  Shield,
  Menu,
  X,
  Moon,
  Sun,
  Award,
  Library,
  Timer,
  CalendarClock,
  Presentation,
  WifiOff,
  FileText,
  Users,
  AudioLines,
} from 'lucide-react';
import { AuthProvider, useAuth } from './lib/authContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { UpdateNotificationBanner } from './components/UpdateNotificationBanner';
import { PlatformBanner } from './components/PlatformBanner';
import { PrivacyNoticeBanner } from './components/PrivacyNoticeBanner';
import { NotificationBell } from './components/NotificationBell';
import { CommunityHubPage } from './pages/CommunityHubPage';
import { VoiceTutorPage } from './pages/VoiceTutorPage';
import type { FeatureKey } from './shared/adminControlTypes';
import { saveFlashcard, saveMistakeEntry } from './lib/db';
import { readOffline, useOnlineStatus, writeOffline, type OfflineSyncOp } from './lib/offlineStore';
import type { PageKey } from './pages/HomePage';
import type { UnebMasterSeed } from './pages/UnebMasterPage';
import type { StudyHubTab } from './pages/StudyHubPage';
import type { LegalPageKind } from './pages/LegalPages';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((module) => ({ default: module.HomePage }))
);
const TutorPage = lazy(() =>
  import('./pages/TutorPage').then((module) => ({ default: module.TutorPage }))
);
const TeacherPage = lazy(() =>
  import('./pages/TeacherPage').then((module) => ({ default: module.TeacherPage }))
);
const AnsweringCoachPage = lazy(() =>
  import('./pages/AnsweringCoachPage').then((module) => ({ default: module.AnsweringCoachPage }))
);
const UnebMasterPage = lazy(() =>
  import('./pages/UnebMasterPage').then((module) => ({ default: module.UnebMasterPage }))
);
const QuestionBankPage = lazy(() =>
  import('./pages/QuestionBankPage').then((module) => ({ default: module.QuestionBankPage }))
);
const ExamSimulatorPage = lazy(() =>
  import('./pages/ExamSimulatorPage').then((module) => ({ default: module.ExamSimulatorPage }))
);
const StudyHubPage = lazy(() =>
  import('./pages/StudyHubPage').then((module) => ({ default: module.StudyHubPage }))
);
const TeachingBoardPage = lazy(() =>
  import('./pages/TeachingBoardPage').then((module) => ({ default: module.TeachingBoardPage }))
);
const CbcLearningPage = lazy(() =>
  import('./pages/CbcLearningPage').then((module) => ({ default: module.CbcLearningPage }))
);
const QuestionsPage = lazy(() =>
  import('./pages/QuestionsPage').then((module) => ({ default: module.QuestionsPage }))
);
const AssessmentsPage = lazy(() =>
  import('./pages/AssessmentsPage').then((module) => ({ default: module.AssessmentsPage }))
);
const ProgressPage = lazy(() =>
  import('./pages/ProgressPage').then((module) => ({ default: module.ProgressPage }))
);
const ResourcesPage = lazy(() =>
  import('./pages/ResourcesPage').then((module) => ({ default: module.ResourcesPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((module) => ({ default: module.ProfilePage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((module) => ({ default: module.AdminPage }))
);
const StudyGuidesPage = lazy(() =>
  import('./pages/StudyGuidesPage').then((module) => ({ default: module.StudyGuidesPage }))
);
const LegalPages = lazy(() =>
  import('./pages/LegalPages').then((module) => ({ default: module.LegalPages }))
);

const PUBLIC_HASH_ROUTES: PageKey[] = [
  'guides',
  'about',
  'privacy',
  'terms',
  'disclaimer',
  'contact',
];

function getInitialPageFromHash(): PageKey {
  if (typeof window === 'undefined') return 'home';
  const slug = window.location.hash.replace(/^#\/?/, '').trim() as PageKey;
  return PUBLIC_HASH_ROUTES.includes(slug) ? slug : 'home';
}

function PageLoading() {
  return (
    <div
      role="status"
      className="min-h-64 flex items-center justify-center p-8 text-sm text-slate-600 dark:text-slate-300"
    >
      Loading page...
    </div>
  );
}

const NAV_ITEMS: Array<{ key: PageKey; label: string; icon: typeof Home }> = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'uneb-master', label: 'UNEB Exam Master', icon: Award },
  { key: 'question-bank', label: 'Question Bank', icon: Library },
  { key: 'exam-simulator', label: 'Exam Simulator', icon: Timer },
  { key: 'study-hub', label: 'Study Hub & Coach', icon: CalendarClock },
  { key: 'teaching-board', label: 'Board, Projects & AoI', icon: Presentation },
  { key: 'student-ai', label: 'Student AI', icon: GraduationCap },
  { key: 'voice-tutor', label: 'Voice AI Tutor', icon: AudioLines },
  { key: 'math-tutor', label: 'Mathematics Tutor', icon: Calculator },
  { key: 'answering-coach', label: 'Answering Coach', icon: PenTool },
  { key: 'teacher-ai', label: 'Teacher AI', icon: ClipboardList },
  { key: 'cbc-learning', label: 'CBC Learning', icon: Compass },
  { key: 'practice-questions', label: 'Practice Questions', icon: Layers },
  { key: 'assessments', label: 'Assessments', icon: CheckSquare },
  { key: 'my-progress', label: 'My Progress', icon: BarChart3 },
  { key: 'community', label: 'Community', icon: Users },
  { key: 'resources', label: 'Resources', icon: BookOpen },
  { key: 'guides', label: 'Study Guides', icon: FileText },
  { key: 'profile', label: 'Profile and Settings', icon: Settings },
];

function AppShell() {
  const {
    user,
    profile,
    isAdmin,
    signingIn,
    authError,
    lastCurriculumSyncDate,
    featureFlags,
    customization,
    accountSuspended,
    suspendedReason,
    clearAuthError,
    signInWithGoogle,
  } = useAuth();
  const [page, setPage] = useState<PageKey>(getInitialPageFromHash);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ug_cbc_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [tutorSeed, setTutorSeed] = useState<{
    classLevel: string;
    subject: string;
    topic: string;
    mode?: string;
  } | null>(null);

  const [attemptSeed, setAttemptSeed] = useState<{
    classLevel: string;
    subject: string;
    topic: string;
    questionText: string;
    expectedGuide: string;
    maxScore: number;
  } | null>(null);

  const [answeringSeed, setAnsweringSeed] = useState<{
    subject?: string;
    classLevel?: string;
    topic?: string;
    question?: string;
  } | null>(null);

  const [unebSeed, setUnebSeed] = useState<UnebMasterSeed | null>(null);
  const [examSeed, setExamSeed] = useState<{
    classLevel: string;
    subject: string;
    topic: string;
  } | null>(null);
  const [studyHubTab, setStudyHubTab] = useState<StudyHubTab>('coach');
  const { online, pendingOps } = useOnlineStatus();

  // Flush queued offline mistakes & flashcards back to Firestore when back online
  useEffect(() => {
    if (!online || !user) return;
    let active = true;
    async function flushQueue() {
      const queue = readOffline<OfflineSyncOp[]>('sync_queue', []);
      if (queue.length === 0) return;
      const remaining: OfflineSyncOp[] = [];
      for (const op of queue) {
        if (!active) return;
        // Only sync operations belonging to this signed-in account (prevent cross-user leak on shared devices)
        if (op.ownerUid && op.ownerUid !== user!.uid) {
          remaining.push(op);
          continue;
        }
        try {
          if (op.kind === 'save_mistake') {
            await saveMistakeEntry(user!.uid, op.payload as Parameters<typeof saveMistakeEntry>[1]);
          } else if (op.kind === 'save_flashcard') {
            await saveFlashcard(user!.uid, op.payload as Parameters<typeof saveFlashcard>[1]);
          }
        } catch {
          remaining.push(op);
        }
      }
      writeOffline('sync_queue', remaining);
    }
    void flushQueue();
    return () => {
      active = false;
    };
  }, [online, user]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('ug_cbc_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  useEffect(() => {
    function handleHashChange() {
      const slug = window.location.hash.replace(/^#\/?/, '').trim() as PageKey;
      if (PUBLIC_HASH_ROUTES.includes(slug)) {
        setPage(slug);
      } else if (!slug) {
        setPage('home');
      }
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  function navigate(
    target: PageKey,
    seed?: { classLevel: string; subject: string; topic: string; mode?: string }
  ) {
    if (seed) setTutorSeed(seed);
    setPage(target);
    setDrawerOpen(false);
    if (typeof window !== 'undefined') {
      if (PUBLIC_HASH_ROUTES.includes(target)) {
        const nextHash = `#/${target}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(null, '', nextHash);
        }
      } else if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const navItems = isAdmin
    ? [...NAV_ITEMS, { key: 'admin' as PageKey, label: 'Admin Console', icon: Shield }]
    : NAV_ITEMS;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0b1d36] text-slate-100 border-r border-white/10">
        <div className="px-5 h-16 flex items-center justify-between gap-2 border-b border-white/10">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            {customization.brandName || 'Uganda CBC AI'}
          </button>
          <NotificationBell onNavigate={navigate} variant="dark" />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0d6a45] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <button
            type="button"
            onClick={() => setDarkMode((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <span>{darkMode ? 'Light theme' : 'Dark theme'}</span>
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="w-full text-left px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            >
              <p className="text-xs font-semibold text-white truncate">
                {profile?.displayName || user.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                {profile?.classLevel || 'S1'} · {isAdmin ? 'Admin' : profile?.role || 'student'}
              </p>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="w-full px-3 py-2 rounded-lg bg-[#128557] hover:bg-[#0d6a45] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#0b1d36] text-slate-100 flex flex-col h-full">
            <div className="px-5 h-14 flex items-center justify-between border-b border-white/10">
              <span className="text-base font-bold text-white whitespace-nowrap shrink-0">
                Uganda CBC AI
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = page === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-[#0d6a45] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setDarkMode((v) => !v)}
                className="inline-flex items-center gap-2 text-xs text-slate-300"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    void signInWithGoogle();
                  }}
                  className="text-xs font-semibold text-emerald-300"
                >
                  Sign in
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Mobile Top Header (<= 56px tall) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-4 bg-[#0b1d36] text-white border-b border-white/10">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="p-2 -ml-2 text-slate-200 hover:text-white"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="text-base font-bold tracking-tight whitespace-nowrap shrink-0"
          >
            Uganda CBC AI
          </button>
          <div className="flex items-center gap-1 -mr-2">
            <NotificationBell onNavigate={navigate} variant="dark" />
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label="Toggle theme"
              className="p-2 text-slate-200 hover:text-white"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          {authError && (
            <div
              role="alert"
              className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-300 dark:border-amber-800 px-4 py-2 text-xs text-amber-950 dark:text-amber-100 flex items-center justify-between gap-3"
            >
              <span className="max-w-4xl mx-auto">{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="Dismiss sign-in notice"
                className="p-1 text-amber-800 dark:text-amber-200 hover:bg-amber-200/60 dark:hover:bg-amber-900/60 rounded shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {(!online || pendingOps > 0) && (
            <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-1.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>
                {!online
                  ? `Offline — saved questions, explanations, and drafts remain available. Curriculum last checked: ${
                      lastCurriculumSyncDate
                        ? new Date(lastCurriculumSyncDate).toLocaleDateString('en-UG', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })
                        : 'Not yet checked online'
                    }.`
                  : `Syncing ${pendingOps} offline item(s)...`}
              </span>
            </div>
          )}
          <PlatformBanner />
          <UpdateNotificationBanner onOpenResources={() => navigate('resources')} />
          {accountSuspended && page !== 'admin' && (
            <div className="bg-red-50 dark:bg-red-950/70 border-b border-red-300 dark:border-red-900 px-4 py-2.5 text-xs text-red-900 dark:text-red-200 text-center">
              <strong>Account Restricted:</strong> {suspendedReason || 'Please contact an administrator for assistance.'}
            </div>
          )}
          <Suspense fallback={<PageLoading />}>
            {(() => {
              const pageToFeature: Partial<Record<PageKey, FeatureKey>> = {
                'student-ai': 'ai_tutor',
                'math-tutor': 'ai_tutor',
                'answering-coach': 'ai_tutor',
                'voice-tutor': 'voice_ai_tutor',
                community: 'community_chat',
                'teaching-board': 'virtual_classroom',
                'uneb-master': 'examination_centre',
                'question-bank': 'examination_centre',
                'exam-simulator': 'examination_centre',
                'teacher-ai': 'presentation_maker',
                'my-progress': 'learning_dashboard',
                resources: 'resource_library',
              };
              const mappedKey = pageToFeature[page];
              const flag = mappedKey ? featureFlags[mappedKey] : undefined;
              if (flag && !flag.enabled && !isAdmin) {
                return (
                  <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-3">
                    <h2 className="text-xl font-bold text-[#0b1d36] dark:text-white">
                      {flag.label} Temporarily Paused
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {flag.disabledMessage || 'This module is currently paused by an administrator.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('home')}
                      className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
                    >
                      Back to Home
                    </button>
                  </div>
                );
              }
              return (
                <>
            {page === 'home' && <HomePage onNavigate={navigate} />}
            {page === 'uneb-master' && (
              <UnebMasterPage
                seed={unebSeed}
                onClearSeed={() => setUnebSeed(null)}
                onOpenStudyHub={(t) => {
                  setStudyHubTab(t);
                  navigate('study-hub');
                }}
              />
            )}
            {page === 'question-bank' && (
              <QuestionBankPage
                onOpenInMaster={(s) => {
                  setUnebSeed(s);
                  navigate('uneb-master');
                }}
              />
            )}
            {page === 'exam-simulator' && (
              <ExamSimulatorPage
                seedExam={examSeed}
                onClearSeed={() => setExamSeed(null)}
                onOpenStudyHub={(t) => {
                  setStudyHubTab(t);
                  navigate('study-hub');
                }}
                onOpenTutor={(ctx) => navigate('student-ai', ctx)}
              />
            )}
            {page === 'study-hub' && (
              <StudyHubPage
                initialTab={studyHubTab}
                onPractiseInMaster={(s) => {
                  setUnebSeed(s);
                  navigate('uneb-master');
                }}
              />
            )}
            {page === 'teaching-board' && (
              <TeachingBoardPage onOpenTutor={(ctx) => navigate('student-ai', ctx)} />
            )}
            {page === 'student-ai' && (
              <TutorPage
                tutorKind="student"
                seedContext={tutorSeed}
                onClearSeed={() => setTutorSeed(null)}
                onOpenExamSimulator={(ctx) => {
                  setExamSeed(ctx);
                  navigate('exam-simulator');
                }}
              />
            )}
            {page === 'voice-tutor' && <VoiceTutorPage />}
            {page === 'math-tutor' && (
              <TutorPage
                tutorKind="math"
                seedContext={tutorSeed}
                onClearSeed={() => setTutorSeed(null)}
                onOpenExamSimulator={(ctx) => {
                  setExamSeed(ctx);
                  navigate('exam-simulator');
                }}
              />
            )}
            {page === 'answering-coach' && (
              <AnsweringCoachPage
                seedContext={answeringSeed}
                onClearSeed={() => setAnsweringSeed(null)}
                onRedirectMathOrLang={(target) => navigate(target)}
              />
            )}
            {page === 'teacher-ai' && <TeacherPage />}
            {page === 'cbc-learning' && (
              <CbcLearningPage onLaunchScenario={(ctx) => navigate('student-ai', ctx)} />
            )}
            {page === 'practice-questions' && (
              <QuestionsPage
                onPracticeQuestion={(q) => {
                  setAttemptSeed(q);
                  navigate('assessments');
                }}
                onOpenAnsweringCoach={(ctx) => {
                  setAnsweringSeed(ctx);
                  navigate('answering-coach');
                }}
              />
            )}
            {page === 'assessments' && (
              <AssessmentsPage
                seedAttempt={attemptSeed}
                onClearSeed={() => setAttemptSeed(null)}
                onOpenAnsweringCoach={(ctx) => {
                  setAnsweringSeed(ctx);
                  navigate('answering-coach');
                }}
              />
            )}
            {page === 'my-progress' && (
              <ProgressPage
                onStartLearning={() => navigate('student-ai')}
                onOpenCommunity={() => navigate('community')}
              />
            )}
            {page === 'community' && (
              <CommunityHubPage onOpenMyProgress={() => navigate('my-progress')} />
            )}
            {page === 'resources' && (
              <ResourcesPage
                onTeachTopic={(ctx) => navigate('student-ai', ctx)}
                onPracticeExam={(ctx) => {
                  setExamSeed(ctx);
                  navigate('exam-simulator');
                }}
              />
            )}
            {page === 'guides' && (
              <StudyGuidesPage
                onNavigateHome={() => navigate('home')}
                onStartTutor={(ctx) => navigate('student-ai', ctx)}
                onOpenExamSim={(ctx) => {
                  setExamSeed(ctx);
                  navigate('exam-simulator');
                }}
              />
            )}
            {(page === 'about' ||
              page === 'privacy' ||
              page === 'terms' ||
              page === 'disclaimer' ||
              page === 'contact') && (
              <LegalPages
                kind={page as LegalPageKind}
                onNavigate={(target) => navigate(target)}
              />
            )}
            {page === 'profile' && (
              <ProfilePage
                darkMode={darkMode}
                onToggleDarkMode={() => setDarkMode((v) => !v)}
              />
            )}
            {page === 'admin' && <AdminPage />}
                </>
              );
            })()}
          </Suspense>
        </main>

        <footer className="mt-8 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
            <div className="space-y-1">
              <p className="font-semibold text-[#0b1d36] dark:text-slate-200">
                © 2027 Uganda CBC AI
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Independent educational platform — not affiliated with NCDC, UNEB, or MoES.
              </p>
            </div>
            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href="#/guides"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('guides');
                }}
                className="hover:text-[#0d6a45] dark:hover:text-emerald-400 transition-colors"
              >
                Study Guides
              </a>
              <a
                href="#/about"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('about');
                }}
                className="hover:text-[#0d6a45] dark:hover:text-emerald-400 transition-colors"
              >
                About Us
              </a>
              <a
                href="#/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('privacy');
                }}
                className="hover:text-[#0d6a45] dark:hover:text-emerald-400 transition-colors"
              >
                Privacy Policy
              </a>
              <a
                href="#/terms"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('terms');
                }}
                className="hover:text-[#0d6a45] dark:hover:text-emerald-400 transition-colors"
              >
                Terms of Service
              </a>
              <a
                href="#/disclaimer"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('disclaimer');
                }}
                className="hover:text-[#0d6a45] dark:hover:text-emerald-400 transition-colors"
              >
                Disclaimer
              </a>
              <a
                href="#/contact"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('contact');
                }}
                className="hover:text-[#0d6a45] dark:hover:text-emerald-400 transition-colors"
              >
                Contact Us
              </a>
            </nav>
          </div>
        </footer>
      </div>
      <PrivacyNoticeBanner onOpenPrivacy={() => navigate('privacy')} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
