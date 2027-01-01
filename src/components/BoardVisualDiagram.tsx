import { ArrowDown, ArrowRight } from 'lucide-react';
import type { TeachingBoardDiagram } from '../shared/teachingBoardTypes';

export function BoardVisualDiagram({ diagram }: { diagram: TeachingBoardDiagram }) {
  const nodes = (diagram.nodes || []).slice(0, 6);

  // 1. FORMULA / VARIABLE BREAKDOWN BOARD
  if (diagram.layout === 'formula') {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
          <span className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
            Formula Breakdown
          </span>
        </div>

        {diagram.formulaText && (
          <div className="rounded-xl bg-[#0b1d36] text-white px-5 py-4 text-center font-mono text-lg sm:text-xl font-bold tracking-wide border border-[#0d6a45]/60">
            {diagram.formulaText}
          </div>
        )}

        {nodes.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {nodes.map((node, i) => (
              <div
                key={`${node.label}-${i}`}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#0b1d36] dark:text-white">
                    {node.label}
                  </span>
                  {node.badge && (
                    <span className="text-[11px] font-mono font-semibold text-[#0d6a45] dark:text-emerald-400">
                      {node.badge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {node.detail}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 2. SIDE-BY-SIDE COMPARISON BOARD
  if (diagram.layout === 'comparison') {
    const rows = diagram.comparisonRows || [];
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
          <span className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
            Comparison Board
          </span>
        </div>

        {rows.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0b1d36] text-white">
                  <th className="px-3.5 py-2.5 font-semibold">Feature</th>
                  <th className="px-3.5 py-2.5 font-semibold">
                    {diagram.comparisonLeftTitle || 'Column A'}
                  </th>
                  <th className="px-3.5 py-2.5 font-semibold">
                    {diagram.comparisonRightTitle || 'Column B'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="px-3.5 py-2.5 font-semibold text-[#0b1d36] dark:text-slate-100 whitespace-nowrap">
                      {r.aspect}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">{r.left}</td>
                    <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">{r.right}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {nodes.map((node, i) => (
              <div
                key={`${node.label}-${i}`}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1"
              >
                <p className="text-sm font-bold text-[#0b1d36] dark:text-white">{node.label}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {node.detail}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 3. STRUCTURED SUMMARY TABLE
  if (diagram.layout === 'table' && diagram.tableHeaders?.length && diagram.tableRows?.length) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
          <span className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
            Summary Table
          </span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0b1d36] text-white">
                {diagram.tableHeaders.map((h, i) => (
                  <th key={i} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
              {diagram.tableRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3.5 py-2.5 leading-relaxed ${
                        cIdx === 0
                          ? 'font-semibold text-[#0b1d36] dark:text-slate-100'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 4. TIMELINE / CHRONOLOGY TRACK
  if (diagram.layout === 'timeline' && nodes.length > 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
          <span className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
            Timeline
          </span>
        </div>
        <ol className="relative border-l-2 border-[#0d6a45] ml-3 space-y-4">
          {nodes.map((node, i) => (
            <li key={`${node.label}-${i}`} className="pl-5 relative">
              <span className="absolute -left-[9px] top-1.5 h-4 w-4 rounded-full bg-[#0d6a45] border-2 border-slate-50 dark:border-slate-950" />
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {node.badge && (
                    <span className="text-[11px] font-bold text-[#0d6a45] dark:text-emerald-400">
                      {node.badge}
                    </span>
                  )}
                  <p className="text-sm font-bold text-[#0b1d36] dark:text-white">{node.label}</p>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {node.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  // 5. HIERARCHY / CONCEPT MAP / ESSAY BLUEPRINT
  if (diagram.layout === 'hierarchy' && nodes.length > 0) {
    const [root, ...children] = nodes;
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
          <span className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
            Concept Map
          </span>
        </div>
        <div className="flex flex-col items-center">
          <div className="w-full max-w-md rounded-xl bg-[#0b1d36] text-white border-2 border-[#0d6a45] px-4 py-3 text-center">
            <p className="text-sm font-bold">{root.label}</p>
            <p className="text-xs text-slate-300 mt-0.5">{root.detail}</p>
          </div>
          {children.length > 0 && (
            <>
              <div className="w-0.5 h-5 bg-[#0d6a45]" />
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t-2 border-[#0d6a45]/60 pt-4">
                {children.map((child, i) => (
                  <div
                    key={`${child.label}-${i}`}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1"
                  >
                    <p className="text-xs font-bold text-[#0b1d36] dark:text-white">
                      {child.label}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {child.detail}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // 6. CYCLE DIAGRAM (real circular SVG ring + readable cards)
  if (diagram.layout === 'cycle' && nodes.length >= 2) {
    const cx = 210;
    const cy = 140;
    const rx = 145;
    const ry = 92;
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
          <span className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
            Cycle Diagram
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-6 overflow-x-auto">
            <svg viewBox="0 0 420 280" className="w-full max-w-[420px] mx-auto h-auto" role="img" aria-label={diagram.title}>
              <defs>
                <marker id="cycleArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#0d6a45" />
                </marker>
              </defs>
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#0d6a45" strokeWidth={2} strokeDasharray="6 4" />
              {nodes.map((node, i) => {
                const angle = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
                const x = cx + Math.cos(angle) * rx;
                const y = cy + Math.sin(angle) * ry;
                return (
                  <g key={`${node.label}-${i}`}>
                    <circle cx={x} cy={y} r={22} fill="#0b1d36" stroke="#0d6a45" strokeWidth={2.5} />
                    <text x={x} y={y + 4} textAnchor="middle" fill="#ffffff" fontSize={12} fontWeight="700">
                      {i + 1}
                    </text>
                  </g>
                );
              })}
              <text x={cx} y={cy + 4} textAnchor="middle" fill="#0d6a45" fontSize={11} fontWeight="700">
                Continuous Cycle
              </text>
            </svg>
          </div>
          <ol className="md:col-span-6 space-y-2">
            {nodes.map((node, i) => (
              <li
                key={`${node.label}-${i}`}
                className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-start gap-2.5"
              >
                <span className="h-5 w-5 rounded-full bg-[#0b1d36] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{node.label}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {node.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  }

  // 7. HORIZONTAL / RESPONSIVE PROCESS FLOW (never truncates text!)
  if (nodes.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-[#0b1d36] dark:text-white">{diagram.title}</p>
        <span className="text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
          Process Flow
        </span>
      </div>
      <div className="flex flex-col md:flex-row md:items-stretch gap-2">
        {nodes.map((node, i) => (
          <div key={`${node.label}-${i}`} className="flex flex-col md:flex-row items-center gap-2 flex-1 min-w-0">
            <div className="w-full h-full rounded-xl bg-[#0b1d36] text-white border-2 border-[#0d6a45] p-3.5 flex flex-col justify-center space-y-1">
              <p className="text-xs font-bold text-emerald-300">{node.label}</p>
              <p className="text-xs text-slate-200 leading-relaxed">{node.detail}</p>
            </div>
            {i < nodes.length - 1 && (
              <div className="flex flex-col items-center justify-center shrink-0 text-[#0d6a45] dark:text-emerald-400">
                <ArrowDown className="h-4 w-4 md:hidden" />
                <ArrowRight className="h-4 w-4 hidden md:block" />
                {node.connectorLabel && (
                  <span className="text-[10px] font-semibold leading-tight text-center max-w-[70px]">
                    {node.connectorLabel}
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
