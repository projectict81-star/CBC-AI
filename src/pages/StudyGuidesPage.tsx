import { useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, ChevronDown, GraduationCap } from 'lucide-react';
import { NCDC_REFERENCE_URL } from '../shared/curriculumData';

interface StudyGuideArticle {
  id: string;
  category: string;
  readTime: string;
  title: string;
  summary: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    bullets?: string[];
  }>;
  practiceSubject: string;
  practiceTopic: string;
  practiceClass: string;
}

const STUDY_GUIDES: StudyGuideArticle[] = [
  {
    id: 'cbc-scenario-items',
    category: 'Exam Strategy',
    readTime: '6 min read',
    title: 'How to Answer Scenario-Based CBC Items in S1–S4 Examinations',
    summary:
      'A step-by-step guide to reading Ugandan real-life scenarios, linking every response back to the evidence provided, and avoiding generic textbook lists.',
    sections: [
      {
        heading: '1. Read the Scenario Twice Before Writing',
        paragraphs: [
          'Unlike older recall-based questions that asked learners to list memorized definitions, Lower Secondary Competence-Based Curriculum (CBC) items place you inside a practical Ugandan situation—such as a school garden facing poor crop yields, a household budgeting with solar power, or a community water-quality complaint.',
          'On your first read, identify the setting, problem, and people involved. On your second read, underline every fact, number, unit, symptom, observation, or table value given in the prompt.',
        ],
      },
      {
        heading: '2. Connect Every Subquestion Back to the Context',
        bullets: [
          'Part (a) usually asks you to identify the underlying concept, substance, system, or problem directly visible in the scenario.',
          'Part (b) tests scientific, mathematical, historical, or moral explanation—always name the principle AND tie it to the specific facts given.',
          'Part (c) expects analysis, calculation, or comparison using the evidence from the prompt (show formula, substitution, working, and correct SI units).',
          'Part (d) rewards a practical, realistic recommendation suited to the Ugandan community described—explain WHY your suggestion solves the root cause.',
        ],
        paragraphs: [],
      },
      {
        heading: '3. Common Mistakes That Cost Marks',
        bullets: [
          'Copying memorized notes without mentioning the scenario names, numbers, or observations.',
          'Giving one-word answers where a command word asks you to Explain, Analyse, or Justify.',
          'Forgetting units (such as UGX, cm², kg, mol/dm³, or m/s) after numerical answers.',
          'Repeating the same point in different wording instead of offering distinct reasons.',
        ],
        paragraphs: [],
      },
    ],
    practiceSubject: 'Biology',
    practiceTopic: 'Nutrition & Enzymes',
    practiceClass: 'S4',
  },
  {
    id: 'command-words-guide',
    category: 'Study Skills',
    readTime: '5 min read',
    title: 'Decoding UNEB & CBC Command Words: Explain, Evaluate, Analyse, and Justify',
    summary:
      'Knowing exactly what each action verb demands helps you structure full-credit responses across Mathematics, Sciences, Humanities, and Religious Education.',
    sections: [
      {
        heading: 'Why Command Words Decide Your Depth',
        paragraphs: [
          'Two students can know the same chapter, yet score very differently simply because one reads the command word accurately and the other answers at the wrong level. Before drafting any paragraph, circle the command word at the start of each subquestion.',
        ],
      },
      {
        heading: 'Key Command Words Explained',
        bullets: [
          'State / Identify / Name: Give a clear, accurate point without a long essay.',
          'Describe: Paint a logical picture of what happens, how a process proceeds, or what a trend in a table shows.',
          'Explain: Go beyond what happens—state the point, give the scientific/historical/moral reason using linking words like "because", "therefore", or "as a result", and tie it to an example.',
          'Calculate / Determine: State the formula, substitute values cleanly in consistent units, show intermediate steps, and box your final answer with units.',
          'Compare / Distinguish: Show BOTH similarities and differences side by side using the same criteria for each item.',
          'Evaluate / Assess / Justify: Weigh strengths against limitations (or pros against cons) before stating a reasoned conclusion supported by evidence.',
        ],
        paragraphs: [],
      },
    ],
    practiceSubject: 'History & Political Education',
    practiceTopic: 'Colonial Rule & Resistance',
    practiceClass: 'S3',
  },
  {
    id: 'subject-answering-methods',
    category: 'Subject Guides',
    readTime: '7 min read',
    title: 'Subject-Specific Structures: Mathematics, Chemistry, Biology, Physics, History & CRE',
    summary:
      'Every discipline rewards a distinct reasoning style. Use this quick reference sheet when revising for end-of-term assessments and UCE mock papers.',
    sections: [
      {
        heading: 'Mathematics & Physics',
        paragraphs: [
          'Always begin by listing given values from the scenario in consistent SI units. Write the governing equation or model before plugging in numbers. Examiners award method marks for valid intermediate working, so neat, line-by-line steps protect your score even if you make a small arithmetic slip.',
        ],
      },
      {
        heading: 'Chemistry & Biology',
        paragraphs: [
          'Chemistry items reward correct chemical names, balanced equations with state symbols where appropriate, observable colour or gas changes, and safe environmental/industrial recommendations. Biology items reward accurate scientific terminology (such as active transport, denaturation, osmosis, photosynthesis), clear cause-and-effect chains, and practical health or agricultural solutions.',
        ],
      },
      {
        heading: 'History, Geography & Christian Religious Education',
        paragraphs: [
          'In History and Political Education, anchor every argument in real East African or Ugandan evidence and link past developments to present-day citizenship. In Geography, interpret provided climate tables, maps, or regional features before explaining physical and human causes. In CRE, identify the moral issue in the life situation, support your reasoning with genuine Christian/Biblical teachings and traditional African values where relevant, and recommend compassionate, realistic action.',
        ],
      },
    ],
    practiceSubject: 'Chemistry',
    practiceTopic: 'Acids, Bases and Salts',
    practiceClass: 'S3',
  },
  {
    id: 'active-revision-timetable',
    category: 'Revision Planning',
    readTime: '5 min read',
    title: 'Building an Effective Weekly Revision Timetable for S4 & S6 Candidates',
    summary:
      'Replace exhausting last-minute cramming with short active-recall blocks, spaced flashcards, mistake reviews, and timed scenario practice.',
    sections: [
      {
        heading: 'Focus on Weak Topics First',
        paragraphs: [
          'Many learners accidentally spend most of their evening revising chapters they already enjoy. Start each week by listing your three weakest topics across core subjects—the ones where you hesitated or lost marks in your last assessment or practice exam.',
        ],
      },
      {
        heading: 'The 45–15 Active Study Cycle',
        bullets: [
          'Minutes 0–15: Review a concise concept explanation or worked example with your notebook closed afterward.',
          'Minutes 15–35: Attempt one realistic multi-part scenario question under light time pressure without peeking at notes.',
          'Minutes 35–45: Check your answer honestly, record exact errors in a Mistake Notebook, and write one clear takeaway sentence.',
          'Minutes 45–60: Take a genuine 15-minute break away from screens—hydrate, stretch, and rest your mind.',
        ],
        paragraphs: [],
      },
      {
        heading: 'Balance Rest and Sleep Before Exams',
        paragraphs: [
          'Memory consolidation happens during sleep. Consistent 60–90 minute focused revision sessions spread across the term outperform overnight cramming every single time—especially for multi-step Mathematics and Science problem solving.',
        ],
      },
    ],
    practiceSubject: 'Mathematics',
    practiceTopic: 'Quadratic Equations',
    practiceClass: 'S4',
  },
];

export function StudyGuidesPage({
  onNavigateHome,
  onStartTutor,
  onOpenExamSim,
}: {
  onNavigateHome: () => void;
  onStartTutor: (ctx: { classLevel: string; subject: string; topic: string; mode?: string }) => void;
  onOpenExamSim: (ctx: { classLevel: string; subject: string; topic: string }) => void;
}) {
  const [openId, setOpenId] = useState<string>(STUDY_GUIDES[0].id);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="space-y-2">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Home</span>
        </button>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400">
          <BookOpen className="h-4 w-4" />
          <span>Free Open-Access Revision Guides</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0b1d36] dark:text-white">
          Uganda CBC &amp; UNEB Exam Preparation Guides
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
          Practical, original study articles written for Ugandan learners and teachers—no sign-in required. Always confirm official statutory syllabus wording at{' '}
          <a href={NCDC_REFERENCE_URL} target="_blank" rel="noopener noreferrer" className="text-[#0d6a45] dark:text-emerald-400 underline">
            ncdc.go.ug
          </a>
          .
        </p>
      </div>

      <div className="space-y-4">
        {STUDY_GUIDES.map((guide) => {
          const isOpen = openId === guide.id;
          return (
            <article
              key={guide.id}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? '' : guide.id)}
                className="w-full text-left p-5 sm:p-6 flex items-start justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#0d6a45] dark:text-emerald-400">
                    {guide.category} · {guide.readTime}
                  </p>
                  <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">{guide.title}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{guide.summary}</p>
                </div>
                <ChevronDown
                  className={`h-5 w-5 text-slate-400 shrink-0 mt-1 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isOpen && (
                <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {guide.sections.map((sec) => (
                    <section key={sec.heading} className="space-y-2">
                      <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">{sec.heading}</h3>
                      {sec.paragraphs.map((p, i) => (
                        <p key={i}>{p}</p>
                      ))}
                      {sec.bullets && (
                        <ul className="space-y-1.5 pl-1">
                          {sec.bullets.map((b, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}

                  <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() =>
                        onStartTutor({
                          classLevel: guide.practiceClass,
                          subject: guide.practiceSubject,
                          topic: guide.practiceTopic,
                          mode: 'Teach Me',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
                    >
                      <GraduationCap className="h-3.5 w-3.5" />
                      <span>Practice with AI Teacher</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenExamSim({
                          classLevel: guide.practiceClass,
                          subject: guide.practiceSubject,
                          topic: guide.practiceTopic,
                        })
                      }
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Try a Practice Exam Item
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
