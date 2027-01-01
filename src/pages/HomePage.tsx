import { ArrowRight, BookOpen, Calculator, ClipboardList, GraduationCap, Layers, Compass, BarChart3, FolderOpen, PenTool } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import { CBC_SCENARIO_SEEDS, NCDC_REFERENCE_URL } from '../shared/curriculumData';
import { useAuth } from '../lib/authContext';

export type PageKey =
  | 'home'
  | 'student-ai'
  | 'voice-tutor'
  | 'uneb-master'
  | 'question-bank'
  | 'exam-simulator'
  | 'study-hub'
  | 'teaching-board'
  | 'teacher-ai'
  | 'math-tutor'
  | 'answering-coach'
  | 'cbc-learning'
  | 'practice-questions'
  | 'assessments'
  | 'my-progress'
  | 'community'
  | 'resources'
  | 'guides'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'disclaimer'
  | 'contact'
  | 'profile'
  | 'admin';

import heroImg from '../assets/images/hero_uganda_classroom_1798607062758.jpg';
import mathImg from '../assets/images/math_tutor_geometry_1798607062546.jpg';
import gardenImg from '../assets/images/cbc_agriculture_garden_1798607063065.jpg';
import teacherImg from '../assets/images/teacher_lesson_studio_1798607062322.jpg';
import labImg from '../assets/images/science_lab_uganda_1798607062219.jpg';

const HERO_IMG = heroImg;
const MATH_IMG = mathImg;
const GARDEN_IMG = gardenImg;
const TEACHER_IMG = teacherImg;
const LAB_IMG = labImg;

export function HomePage({ onNavigate }: { onNavigate: (page: PageKey, seedTopic?: { classLevel: string; subject: string; topic: string; mode?: string }) => void }) {
  const { user, profile, curriculumDocs, signInWithGoogle } = useAuth();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 space-y-12">
      {/* Asymmetric Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
          <p className="text-xs font-medium tracking-wide text-[#0d6a45] dark:text-emerald-400">
            Uganda NCDC Competence-Based Curriculum
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.12] text-[#0b1d36] dark:text-white">
            Your smart study partner built for Ugandan students.
          </h1>
          <p className="text-[15.5px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
            Step-by-step tutoring from Primary 1 to Senior 6, clear Mathematics working, UNEB exam preparation, and real-life Ugandan scenarios aligned to official curriculum frameworks — with helpful tools for teachers too.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('student-ai')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0d6a45] text-white hover:bg-[#0a5236] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Start Student AI Tutor</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('math-tutor')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-[#0b1d36] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Mathematics Tutor</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span>P1–P7 Primary</span>
            <span aria-hidden="true">·</span>
            <span>S1–S4 Lower Secondary CBC</span>
            <span aria-hidden="true">·</span>
            <span>English, Luganda &amp; Kiswahili</span>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[280px] lg:min-h-[380px]">
          <ResilientImage
            src={HERO_IMG}
            alt="Ugandan secondary students collaborating over mathematics notebooks in a sunlit classroom"
            fallbackTitle="Ugandan Classroom Collaboration"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061121]/80 via-[#061121]/20 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 p-5 text-white">
            <p className="text-xs text-emerald-200">Competence over memorisation</p>
            <p className="text-sm font-medium mt-0.5">
              Grounded in NCDC structures with transparent citations to{' '}
              <a
                href={NCDC_REFERENCE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-emerald-300/70 hover:text-emerald-200"
              >
                ncdc.go.ug
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* Quiet 4-column summary strip (real account facts, zero fabricated metrics) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-slate-200 dark:border-slate-800 py-6">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Profile</p>
          <p className="text-lg font-bold text-[#0b1d36] dark:text-white mt-1 tabular-nums truncate">
            {user ? profile?.classLevel || 'S1' : 'Guest'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {user ? `${profile?.educationLevel || 'Lower Secondary'} · ${profile?.preferredLanguage || 'English'}` : (
              <button type="button" onClick={() => void signInWithGoogle()} className="text-[#0d6a45] dark:text-emerald-400 underline">
                Sign in to save progress
              </button>
            )}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Curriculum Docs</p>
          <p className="text-lg font-bold text-[#0b1d36] dark:text-white mt-1 tabular-nums">
            {curriculumDocs.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Uploaded in knowledge base
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Teaching Modes</p>
          <p className="text-lg font-bold text-[#0b1d36] dark:text-white mt-1 tabular-nums">10</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Teach Me to Correct My Work
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Languages</p>
          <p className="text-lg font-bold text-[#0b1d36] dark:text-white mt-1">3</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            English · Luganda · Kiswahili
          </p>
        </div>
      </section>

      {/* Primary Pillars — Varied Editorial Media Grid */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#0b1d36] dark:text-white">
              Core Student Study Tools
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Built to help learners understand every topic, master Mathematics, and prepare for exams — with extra tools available for teachers.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              key: 'math-tutor' as PageKey,
              title: 'Mathematics AI Tutor',
              kicker: 'P1 – S4 · Handwritten Photos',
              desc: 'Step-by-step derivations, LaTeX notation, mistake detection, and everyday Ugandan problem-solving.',
              img: MATH_IMG,
              icon: Calculator,
            },
            {
              key: 'teacher-ai' as PageKey,
              title: 'Teacher AI Studio',
              kicker: 'Lesson Plans · Schemes · Rubrics',
              desc: 'Generate NCDC-aligned lesson plans, classroom notes, differentiated guides, and marking rubrics.',
              img: TEACHER_IMG,
              icon: ClipboardList,
            },
            {
              key: 'cbc-learning' as PageKey,
              title: 'CBC Real-Life Scenarios',
              kicker: 'Generic Skills · Values',
              desc: 'Practice application through farming, trading centres, household budgets, and water investigations.',
              img: GARDEN_IMG,
              icon: Compass,
            },
            {
              key: 'resources' as PageKey,
              title: 'NCDC Knowledge Base',
              kicker: 'Verified Sources · RAG',
              desc: 'Inspect uploaded syllabus records, search official NCDC portals, and distinguish pre-CBC materials.',
              img: LAB_IMG,
              icon: BookOpen,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => onNavigate(card.key)}
                className="group text-left flex flex-col rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0d6a45] dark:hover:border-emerald-500 transition-colors"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <ResilientImage
                    src={card.img}
                    alt={card.title}
                    fallbackTitle={card.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{card.kicker}</p>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#0b1d36] dark:text-white group-hover:text-[#0d6a45] dark:group-hover:text-emerald-400 transition-colors">
                      {card.title}
                    </h3>
                    <Icon className="h-4 w-4 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                    {card.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Launch CBC Scenarios */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#0b1d36] dark:text-white">
              Jump into a Ugandan CBC Scenario
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Select a scenario to open it directly inside the Student AI Tutor.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cbc-learning')}
            className="text-sm font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
          >
            View all scenarios
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CBC_SCENARIO_SEEDS.slice(0, 3).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() =>
                onNavigate('student-ai', {
                  classLevel: s.classLevel,
                  subject: s.subject,
                  topic: `${s.topic}: ${s.title}`,
                  mode: 'Real-Life Application',
                })
              }
              className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0d6a45] dark:hover:border-emerald-500 transition-colors space-y-2"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {s.classLevel} · {s.subject}
              </p>
              <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">{s.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                {s.context}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Subject Answering Intelligence Callout */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="p-2.5 rounded-lg bg-[#0d6a45]/10 dark:bg-emerald-500/15 text-[#0d6a45] dark:text-emerald-400 shrink-0">
            <PenTool className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              History · Geography · Literature · CRE · IRE · Sciences · Entrepreneurship · Agriculture · Technology &amp; Design · PE
            </p>
            <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
              Subject Answering Coach &amp; Response Intelligence
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Learn subject-specific answer structures, decode 22 command words, upgrade short points into developed explanations, and review drafts across 8 academic criteria.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('uneb-master')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] transition-colors whitespace-nowrap"
          >
            <span>UNEB Exam Master</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('answering-coach')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0b1d36] text-white text-sm font-semibold hover:bg-[#12294a] transition-colors whitespace-nowrap"
          >
            <span>Answering Coach</span>
          </button>
        </div>
      </section>

      {/* UNEB Examination Master Upgrade Suite */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { key: 'question-bank' as PageKey, title: 'UNEB Question Bank', desc: 'Filter S1–S6 items, bookmark & save offline' },
          { key: 'exam-simulator' as PageKey, title: 'Exam Simulator', desc: 'Timed exams, auto-save & AI Examiner feedback' },
          { key: 'study-hub' as PageKey, title: 'Study Hub & Coach', desc: 'Timetable, Mistake Notebook & Flashcards' },
          { key: 'teaching-board' as PageKey, title: 'Board, Projects & AoI', desc: 'Visual lessons, S3–S4 projects & AoI scenarios' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onNavigate(item.key)}
            className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0d6a45] transition-colors"
          >
            <p className="text-sm font-bold text-[#0b1d36] dark:text-white">{item.title}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.desc}</p>
          </button>
        ))}
      </section>

      {/* Secondary Quick Links */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-6">
        {[
          { key: 'practice-questions' as PageKey, title: 'Practice Questions', desc: 'Generate structured & scenario items', icon: Layers },
          { key: 'assessments' as PageKey, title: 'AI Assessments', desc: 'Mark answers with competency feedback', icon: GraduationCap },
          { key: 'my-progress' as PageKey, title: 'My Progress', desc: 'Track real mastery across topics', icon: BarChart3 },
          { key: 'resources' as PageKey, title: 'Saved Library', desc: 'Lesson plans, notes & syllabus docs', icon: FolderOpen },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigate(item.key)}
              className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 transition-colors flex items-start gap-3"
            >
              <Icon className="h-5 w-5 text-[#0d6a45] dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">{item.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
