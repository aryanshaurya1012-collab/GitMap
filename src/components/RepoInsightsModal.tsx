import {
  ArrowUpRight,
  Flame,
  FolderKanban,
  GitCommitHorizontal,
  Network,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import type {
  RepoActivityData,
  RepoInsightReport,
  RepoMeta,
  RiskLevel,
} from '../types/repo'
import { formatBytes } from '../lib/format'
import { formatRelativeDate } from '../lib/gitActivity'

interface RepoInsightsModalProps {
  open: boolean
  repoMeta: RepoMeta
  report: RepoInsightReport
  activity: RepoActivityData | null
  onClose: () => void
  onSelectFile: (path: string) => void
}

const RISK_STYLES: Record<RiskLevel, string> = {
  High: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
  Medium: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
  Low: 'border-teal-400/35 bg-teal-500/15 text-teal-200',
}

export function RepoInsightsModal({
  open,
  repoMeta,
  report,
  activity,
  onClose,
  onSelectFile,
}: RepoInsightsModalProps) {
  if (!open) return null

  const handleJump = (path: string) => {
    onSelectFile(path)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl glass-panel border-white/15 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Repository architecture report"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 p-5">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/25 to-rose-500/25 ring-1 ring-amber-400/35">
                <Sparkles className="h-4 w-4 text-amber-300" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Architecture Report</h2>
                <p className="font-mono text-[11px] text-slate-400">{repoMeta.fullName}</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Close report"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-5">
          <div className="flex flex-col gap-5">
            {/* Quick Stats */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <FolderKanban className="h-3.5 w-3.5 text-indigo-400" />
                  Districts
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-100">
                  {report.totalDistricts}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <Network className="h-3.5 w-3.5 text-sky-400" />
                  Scanned Links
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-100">
                  {report.totalEdges}
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  across {report.scannedCount} parsed files
                </div>
              </div>

              <button
                type="button"
                disabled={!report.mostImported}
                onClick={() => report.mostImported && handleJump(report.mostImported.file.path)}
                className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5 text-left transition hover:border-amber-400/45 hover:bg-amber-500/10 disabled:cursor-default disabled:hover:bg-amber-500/[0.06]"
              >
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                  <Flame className="h-3.5 w-3.5" />
                  Most Imported
                </div>
                <div className="mt-1 truncate font-mono text-sm font-bold text-amber-100">
                  {report.mostImported ? report.mostImported.file.name : '—'}
                </div>
                <div className="font-mono text-[10px] text-amber-300/75">
                  {report.mostImported
                    ? `${report.mostImported.incomingCount} dependents · click to inspect`
                    : 'Scan dependencies to detect hubs'}
                </div>
              </button>
            </div>

            {/* Language Breakdown Bar */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Language Breakdown
                </h3>
                <span className="font-mono text-[10px] text-slate-500">by file count</span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-900">
                {report.languageBreakdown.map((item) => (
                  <div
                    key={item.label}
                    style={{
                      width: `${Math.max(1.5, item.percent)}%`,
                      backgroundColor: item.color,
                    }}
                    title={`${item.label}: ${item.count} files (${item.percent}%)`}
                  />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                {report.languageBreakdown.map((item) => (
                  <div key={item.label} className="flex items-center gap-1.5 text-xs">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-slate-200">{item.label}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {item.percent}% ({item.count})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top 5 Core Hub / High-Risk Files */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <Flame className="h-3.5 w-3.5 text-rose-400" />
                  Top 5 Core Hub &amp; High-Risk Files
                </h3>
                <span className="font-mono text-[10px] text-slate-500">
                  dependents × 3 + log(size)
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {report.topHubFiles.map((item, idx) => (
                  <button
                    key={item.file.path}
                    type="button"
                    onClick={() => handleJump(item.file.path)}
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition hover:border-sky-400/40 hover:bg-sky-500/[0.08]"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] font-mono text-xs font-bold text-slate-300">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono text-xs font-semibold text-slate-100 group-hover:text-white">
                          {item.file.name}
                        </span>
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase ${RISK_STYLES[item.riskLevel]}`}
                        >
                          {item.riskLevel}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-slate-400">
                        {item.file.path}
                      </div>
                    </div>
                    <div className="hidden shrink-0 items-center gap-3 text-right font-mono text-[11px] sm:flex">
                      <div>
                        <div className="text-amber-300">{item.incomingCount} deps</div>
                        <div className="text-[10px] text-slate-500">
                          {item.loc !== null ? `${item.loc} LOC` : formatBytes(item.file.size)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/30 px-2 py-1 text-slate-200">
                        {item.riskScore.toFixed(1)}
                      </div>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-300" />
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Commit Activity & Active Contributors */}
            {activity && activity.commits.length > 0 && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                    <GitCommitHorizontal className="h-3.5 w-3.5" />
                    Recent Activity
                  </h3>
                  {activity.note && (
                    <span className="text-[10px] text-amber-300/90">{activity.note}</span>
                  )}
                </div>

                {activity.topContributors.length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
                      <Users className="h-3 w-3" />
                      Active
                    </span>
                    {activity.topContributors.map((c) => (
                      <span
                        key={c.name}
                        className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-200"
                      >
                        {c.name} <span className="font-mono opacity-75">({c.commits})</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  {activity.commits.slice(0, 5).map((commit) => (
                    <div
                      key={`${commit.sha}-${commit.date}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-200" title={commit.message}>
                          {commit.message}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-slate-400">
                          {commit.author} · <span className="font-mono">{commit.sha}</span>
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10.5px] text-emerald-300">
                        {formatRelativeDate(commit.date)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
