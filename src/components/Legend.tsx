import { Activity, Building2, FileCode2, Flame, FolderKanban, Maximize2 } from 'lucide-react'
import { useMemo } from 'react'
import type { CityColorMode, CityLayout, DependencyGraph, RepoActivityData } from '../types/repo'
import { formatBytes } from '../lib/format'
import {
  buildDistrictColorMap,
  classifyRiskLevel,
  computeFileRiskScore,
} from '../lib/architect'

interface LegendProps {
  layout: CityLayout
  graph: DependencyGraph
  activity: RepoActivityData | null
  colorMode: CityColorMode
}

export function Legend({ layout, graph, activity, colorMode }: LegendProps) {
  const { stats, districts, buildings } = layout

  // Authentic GitHub Linguist breakdown: only languages present in this repo, sorted by count
  const activeLanguages = useMemo(() => {
    const map = new Map<string, { label: string; color: string; count: number }>()
    for (const b of buildings) {
      const key = b.file.languageLabel
      const existing = map.get(key)
      if (existing) {
        existing.count += 1
      } else {
        map.set(key, { label: b.file.languageLabel, color: b.file.color, count: 1 })
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  }, [buildings])

  const districtColors = useMemo(() => buildDistrictColorMap(districts), [districts])

  const riskSummary = useMemo(() => {
    let high = 0
    let medium = 0
    let maxScore = 0
    for (const b of buildings) {
      const incoming = graph.importedBy[b.id]?.length ?? 0
      const loc = graph.analyses[b.id]?.loc ?? null
      const score = computeFileRiskScore(b.file, incoming)
      if (score > maxScore) maxScore = score
      const level = classifyRiskLevel(incoming, loc, b.file.size)
      if (level === 'High') high += 1
      else if (level === 'Medium') medium += 1
    }
    return { high, medium, maxScore }
  }, [buildings, graph.importedBy, graph.analyses])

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

      {/* Dynamic Mode Legend */}
      {colorMode === 'language' && (
        <div className="custom-scrollbar grid max-h-[124px] grid-cols-2 gap-x-2.5 gap-y-1.5 overflow-y-auto pr-1">
          {activeLanguages.map((lang) => (
            <div key={lang.label} className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  style={{
                    backgroundColor: lang.color,
                    boxShadow: `0 0 6px ${lang.color}66`,
                  }}
                />
                <span className="truncate text-[11px] text-slate-300">{lang.label}</span>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">{lang.count}</span>
            </div>
          ))}
        </div>
      )}

      {colorMode === 'risk' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1 text-amber-300">
              <Flame className="h-3 w-3" />
              Risk Heatmap
            </span>
            <span className="font-mono text-slate-500">peak {riskSummary.maxScore.toFixed(1)}</span>
          </div>
          <div
            className="h-2.5 w-full rounded-full"
            style={{
              background: 'linear-gradient(90deg, #0d9488 0%, #f59e0b 50%, #ef4444 100%)',
            }}
          />
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>Low / Leaf</span>
            <span>Elevated</span>
            <span className="text-rose-300">Hub / Hot</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[10.5px]">
            <span className="font-mono text-rose-300">{riskSummary.high} high</span>
            <span className="font-mono text-amber-300">{riskSummary.medium} medium</span>
            <span className="text-slate-500">deps×3 + log(B)</span>
          </div>
        </div>
      )}

      {colorMode === 'districts' && (
        <div className="custom-scrollbar grid max-h-[124px] grid-cols-2 gap-x-2.5 gap-y-1.5 overflow-y-auto pr-1">
          {districts.map((d) => {
            const color = districtColors.get(d.name) ?? d.dominantColor
            return (
              <div key={d.name} className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                    style={{
                      backgroundColor: color,
                      boxShadow: `0 0 6px ${color}66`,
                    }}
                  />
                  <span className="truncate font-mono text-[10.5px] text-slate-300" title={d.name}>
                    {d.name === 'root' ? 'root' : `${d.name}/`}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-slate-500">{d.fileCount}</span>
              </div>
            )
          })}
        </div>
      )}

      {colorMode === 'activity' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1 text-emerald-300">
              <Activity className="h-3 w-3" />
              Commit Activity
            </span>
            <span className="font-mono text-slate-500">
              {activity?.detailedCommitsFetched ?? 0} commits
            </span>
          </div>
          <div
            className="h-2.5 w-full rounded-full"
            style={{
              background: 'linear-gradient(90deg, #334155 0%, #059669 45%, #34d399 100%)',
            }}
          />
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>Stable</span>
            <span>Recent</span>
            <span className="text-emerald-300">Hot / Churn</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[10.5px]">
            <span className="font-mono text-emerald-300">
              {Object.keys(activity?.fileActivity ?? {}).length} active files
            </span>
            <span className="text-slate-500">
              {activity?.isMock ? 'demo log' : `${activity?.commits.length ?? 0} recent`}
            </span>
          </div>
          {activity?.note && (
            <div className="text-[10px] text-amber-300/90">{activity.note}</div>
          )}
        </div>
      )}

      <div className="border-t border-white/10 pt-2 text-[10px] text-slate-400">
        Ctrl+K search · Drag orbit · R reset
      </div>
    </aside>
  )
}
