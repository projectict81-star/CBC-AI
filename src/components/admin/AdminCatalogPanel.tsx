import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  createCurriculumCatalogItem,
  deleteCurriculumCatalogItem,
  listCurriculumCatalog,
  updateCurriculumCatalogStatus,
  type ActorInfo,
  type CatalogItemType,
  type CurriculumCatalogRecord,
} from '../../lib/adminControlDb';

const CATALOG_TYPES: Array<{ id: CatalogItemType; label: string }> = [
  { id: 'subject', label: 'Subject' },
  { id: 'level', label: 'Educational Level' },
  { id: 'topic', label: 'Topic' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'official_material', label: 'Official Material' },
  { id: 'certificate_template', label: 'Certificate Template' },
];

export function AdminCatalogPanel({ actor }: { actor: ActorInfo }) {
  const [items, setItems] = useState<CurriculumCatalogRecord[]>([]);
  const [filterType, setFilterType] = useState<'all' | CatalogItemType>('all');
  const [itemType, setItemType] = useState<CatalogItemType>('subject');
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('Lower Secondary');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    try {
      setItems(await listCurriculumCatalog());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load catalog items.');
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await createCurriculumCatalogItem(
        {
          itemType,
          title: title.trim(),
          level: level.trim(),
          subject: subject.trim(),
          description: description.trim(),
          resourceUrl: resourceUrl.trim() || undefined,
          status: 'published',
        },
        actor
      );
      setTitle('');
      setSubject('');
      setDescription('');
      setResourceUrl('');
      setNotice('Catalog entry published and logged.');
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save catalog item.');
    }
  }

  const visible = items.filter((it) => filterType === 'all' || it.itemType === filterType);

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
            Add Managed Curriculum Entry
          </h3>
          <select
            value={itemType}
            onChange={(e) => setItemType(e.target.value as CatalogItemType)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          >
            {CATALOG_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Title (e.g., S2 Biology — Nutrition)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Level (e.g., S1–S4)"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
          </div>
          <input
            type="url"
            placeholder="Official Resource URL (optional)"
            value={resourceUrl}
            onChange={(e) => setResourceUrl(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <textarea
            rows={3}
            placeholder="Notes, learning outcome summary, or certificate wording…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Publish Catalog Entry</span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                filterType === 'all' ? 'bg-[#0b1d36] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              All ({items.length})
            </button>
            {CATALOG_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterType(t.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                  filterType === t.id ? 'bg-[#0b1d36] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
              No managed catalog entries yet for this category.
            </p>
          ) : (
            <div className="space-y-2.5">
              {visible.map((it) => (
                <div
                  key={it.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0d6a45] dark:text-emerald-400">
                      {it.itemType.replace(/_/g, ' ')} {it.level ? `· ${it.level}` : ''} {it.subject ? `· ${it.subject}` : ''}
                    </p>
                    <p className="text-sm font-bold text-[#0b1d36] dark:text-white">{it.title}</p>
                    {it.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{it.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={it.status}
                      onChange={async (e) => {
                        await updateCurriculumCatalogStatus(
                          it.id,
                          it.title,
                          e.target.value as 'draft' | 'published' | 'archived',
                          actor
                        );
                        await loadItems();
                      }}
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCurriculumCatalogItem(it.id, it.title, actor);
                        await loadItems();
                      }}
                      aria-label={`Delete ${it.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
