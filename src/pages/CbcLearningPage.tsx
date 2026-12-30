import { useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { ArrowRight } from 'lucide-react';
import {
  CBC_SCENARIO_SEEDS,
  CROSS_CUTTING_ISSUES,
  GENERIC_SKILLS,
  type EducationLevel,
} from '../shared/curriculumData';

export function CbcLearningPage({
  onLaunchScenario,
}: {
  onLaunchScenario: (ctx: { classLevel: string; subject: string; topic: string; mode: string }) => void;
}) {
  const [filter, setFilter] = useState<'All' | EducationLevel>('All');
  const [customContext, setCustomContext] = useState('');
  const [customClass, setCustomClass] = useState('S2');
  const [customSubject, setCustomSubject] = useState('Mathematics');

  const filtered =
    filter === 'All'
      ? CBC_SCENARIO_SEEDS
      : CBC_SCENARIO_SEEDS.filter((s) => s.level === filter);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
          Competence-Based Learning Engine
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
          Uganda’s revised curriculum develops practical competencies rather than memorisation. Launch a real-life Ugandan scenario directly in your tutor to practice critical thinking, collaboration, and problem-solving.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
        {(['All', 'Primary', 'Lower Secondary', 'Upper Secondary'] as const).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setFilter(lvl)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === lvl
                ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            {lvl}
          </button>
        ))}
      </div>

      {/* Scenario Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((s) => (
          <div
            key={s.id}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-3"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {s.level} · {s.classLevel} · {s.subject}
            </p>
            <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">{s.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
              {s.context}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Skills: {s.skills.join(' · ')}
            </p>
            <button
              type="button"
              onClick={() =>
                onLaunchScenario({
                  classLevel: s.classLevel,
                  subject: s.subject,
                  topic: `${s.topic} — ${s.title}`,
                  mode: 'Real-Life Application',
                })
              }
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline self-start pt-1"
            >
              <span>Practice with AI Tutor</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Build Your Own Local Ugandan Scenario */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
          Explore a Custom Community Scenario
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <AppSelect
            label="Select Class"
            value={customClass}
            onChange={(e) => setCustomClass(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            {['P4', 'P5', 'P6', 'P7', 'S1', 'S2', 'S3', 'S4'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </AppSelect>
          <input
            type="text"
            value={customSubject}
            onChange={(e) => setCustomSubject(e.target.value)}
            placeholder="Subject"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={customContext}
            onChange={(e) => setCustomContext(e.target.value)}
            placeholder="Describe a local problem (e.g., rainwater harvesting tank)"
            className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
        <button
          type="button"
          disabled={!customContext.trim()}
          onClick={() =>
            onLaunchScenario({
              classLevel: customClass,
              subject: customSubject || 'Mathematics',
              topic: customContext.trim(),
              mode: 'Real-Life Application',
            })
          }
          className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-50"
        >
          Open Scenario in Tutor
        </button>
      </section>

      {/* Generic Skills & Cross-Cutting Issues Reference */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 dark:border-slate-800 pt-6">
        <div className="space-y-3">
          <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">
            CBC Generic Skills
          </h3>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {GENERIC_SKILLS.map((skill) => (
              <li key={skill} className="pb-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                {skill}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">
            Cross-Cutting Issues
          </h3>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {CROSS_CUTTING_ISSUES.map((issue) => (
              <li key={issue} className="pb-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                {issue}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
