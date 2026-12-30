import { Building2, FileCode2, FolderKanban, Maximize2 } from 'lucide-react'
import type { CityLayout } from '../types/repo'
import { LANGUAGE_LIST, formatBytes } from '../lib/format'

interface LegendProps {
  layout: CityLayout
}

export function Legend({ layout }: LegendProps) {
  const { stats } = layout
  const activeLanguages = LANGUAGE_LIST.filter((item) => stats.categoryCounts[item.category] > 0)

  return (
    <aside className="pointer-events-auto fixed bottom-4 left-4 z-20 flex w-[276px] flex-col gap-3 rounded-2xl glass-panel p-3.5 text-xs">
      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-2 border-b border-white/10 pb-2.5">
        <div className="flex flex-col">
          <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <FileCode2 className="h-3 w-3 text-sky-400" />
            Files
          </span>
          <span className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
            {stats.totalFiles}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <FolderKanban className="h-3 w-3 text-indigo-400" />
            Districts
          </span>
          <span className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
            {stats.districtCount}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <Building2 className="h-3 w-3 text-emerald-400" />
            Total
          </span>
          <span className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
            {formatBytes(stats.totalSize)}
          </span>
        </div>
      </div>

      {/* Largest File */}
      {stats.largestFile && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5">
          <span className="flex shrink-0 items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
            <Maximize2 className="h-3 w-3 text-amber-400" />
            Tallest
          </span>
          <span
            className="truncate font-mono text-[11px] text-slate-200"
            title={stats.largestFile.path}
          >
            {stats.largestFile.name}
          </span>
          <span className="shrink-0 font-mono text-[11px] text-sky-300">
            {formatBytes(stats.largestFile.size)}
          </span>
        </div>
      )}

      {/* Language Legend */}
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5">
        {activeLanguages.map((lang) => (
          <div key={lang.category} className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{
                  backgroundColor: lang.color,
                  boxShadow: `0 0 6px ${lang.color}66`,
                }}
              />
              <span className="truncate text-[11px] text-slate-300" title={lang.extensions}>
                {lang.label}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10px] text-slate-500">
              {stats.categoryCounts[lang.category]}
            </span>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 pt-2 text-[10px] text-slate-400">
        Drag to orbit · Scroll to zoom · Click building to inspect
      </div>
    </aside>
  )
}
