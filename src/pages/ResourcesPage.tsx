import { useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { callNcdcSearchApi, type SourceCitation } from '../lib/api';
import { STATIC_HOST_405_MESSAGE, isLikelyStaticHost } from '../shared/apiBase';
import { NCDC_REFERENCE_URL } from '../shared/curriculumData';
import { MathMarkdown } from '../components/MathMarkdown';
import { EducationalResourceResearchPanel } from '../components/EducationalResourceResearchPanel';
import { safeExternalUrl } from '../lib/security';

export interface ResourcesPageProps {
  onTeachTopic?: (ctx: { classLevel: string; subject: string; topic: string; mode?: string }) => void;
  onPracticeExam?: (ctx: { classLevel: string; subject: string; topic: string }) => void;
}

export function ResourcesPage({ onTeachTopic, onPracticeExam }: ResourcesPageProps) {
  const { curriculumDocs, researchedResources } = useAuth();
  const [activeTab, setActiveTab] = useState<'ncdc' | 'research'>('ncdc');
  const [filterLevel, setFilterLevel] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  const [liveQuery, setLiveQuery] = useState('');
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveSummary, setLiveSummary] = useState('');
  const [liveSources, setLiveSources] = useState<SourceCitation[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);

  const docs = curriculumDocs.filter((d) => {
    const matchLevel = filterLevel === 'All' || d.educationLevel === filterLevel;
    const matchText =
      !searchTerm.trim() ||
      `${d.title} ${d.subject} ${d.topic} ${d.classLevel} ${d.contentExcerpt}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    return matchLevel && matchText;
  });

  async function handleLiveSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!liveQuery.trim()) return;
    setLiveError(null);
    if (isLikelyStaticHost()) {
      setLiveSummary(STATIC_HOST_405_MESSAGE);
      setLiveSources([]);
      return;
    }
    setLiveLoading(true);
    try {
      const res = await callNcdcSearchApi({ query: liveQuery.trim() });
      setLiveSummary(res.summary);
      setLiveSources(res.sources);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLiveLoading(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
            Curriculum Knowledge Base &amp; Resources
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Official NCDC curriculum records used for retrieval-augmented grounding. Primary source:{' '}
            <a
              href={NCDC_REFERENCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0d6a45] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              <span>ncdc.go.ug</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('ncdc')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'ncdc'
                ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Official NCDC ({curriculumDocs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('research')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'research'
                ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Researched Lessons ({researchedResources.length})
          </button>
        </div>
      </div>

      {activeTab === 'research' ? (
        <EducationalResourceResearchPanel
          onTeachTopic={onTeachTopic}
          onPracticeExam={onPracticeExam}
        />
      ) : (
        <>
          {/* Live Web Grounding Search */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">
            Search Official NCDC References Online
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Uses live grounded web search to locate syllabus notices and learning frameworks from verified sources.
          </p>
        </div>
        <form onSubmit={handleLiveSearch} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={liveQuery}
            onChange={(e) => setLiveQuery(e.target.value)}
            placeholder="e.g., S2 Chemistry syllabus competence-based curriculum ncdc.go.ug"
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={liveLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {liveLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>Search NCDC</span>
          </button>
        </form>
        {liveError && <p className="text-xs text-red-600 dark:text-red-400">{liveError}</p>}
        {liveSummary && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <MathMarkdown content={liveSummary} />
            {liveSources.length > 0 && (
              <div className="flex flex-wrap gap-3 text-xs pt-2">
                {liveSources.map((s, idx) => {
                  const safeUrl = safeExternalUrl(s.url);
                  if (!safeUrl) return null;
                  return (
                    <a
                      key={idx}
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#0d6a45] dark:text-emerald-400 hover:underline"
                    >
                      <span>{s.title}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Indexed Knowledge Base Docs */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Uploaded Curriculum Documents ({docs.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by topic or subject..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <AppSelect
              label="Filter by Level"
              value={filterLevel}
              onChange={(e) => setFilterLevel(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 min-w-[140px]"
            >
              <option value="All">All Levels</option>
              <option value="Primary">Primary</option>
              <option value="Lower Secondary">Lower Secondary</option>
              <option value="Upper Secondary">Upper Secondary</option>
            </AppSelect>
          </div>
        </div>

        {docs.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">
              No curriculum documents uploaded yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              School or system administrators can upload authentic NCDC syllabuses and teaching guides from the Admin Dashboard to strengthen RAG grounding. Until then, tutors clearly distinguish general curriculum explanations from verified source documents.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {docs.map((doc) => (
              <article
                key={doc.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {doc.educationLevel} · {doc.classLevel} · {doc.subject} ·{' '}
                  {doc.isRevisedCbc ? 'Revised CBC' : 'Historical (Pre-CBC)'}
                </p>
                <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">
                  {doc.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {doc.sourceType} · Topic: {doc.topic}
                  {doc.sectionRef ? ` · ${doc.sectionRef}` : ''}
                </p>
                {doc.learningOutcome && (
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Outcome:</span> {doc.learningOutcome}
                  </p>
                )}
                {doc.competency && (
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Competency:</span> {doc.competency}
                  </p>
                )}
                <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-4 leading-relaxed">
                  {doc.contentExcerpt}
                </p>
                {safeExternalUrl(doc.officialUrl) && (
                  <a
                    href={safeExternalUrl(doc.officialUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline pt-1"
                  >
                    <span>Official reference</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
