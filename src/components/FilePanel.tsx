import { useState } from 'react'
import {
  Box,
  Code2,
  ExternalLink,
  FileCode2,
  Folder,
  GitBranch,
  HardDrive,
  Sparkles,
  X,
} from 'lucide-react'
import type { BuildingNode, RepoMeta } from '../types/repo'
import { formatBytes } from '../lib/format'

interface FilePanelProps {
  building: BuildingNode | null
  repoMeta: RepoMeta
  onClose: () => void
  onFocusBuilding: (building: BuildingNode) => void
}

type InspectorTab = 'details' | 'code'

export function FilePanel({ building, repoMeta, onClose, onFocusBuilding }: FilePanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('details')

  if (!building) return null

  const { file } = building
  const pathSegments = file.path.split('/')

  return (
    <aside className="pointer-events-auto fixed bottom-4 right-4 top-[116px] z-30 flex w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl glass-panel lg:top-[84px]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-white/10 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-sm"
              style={{
                backgroundColor: file.color,
                boxShadow: `0 0 10px ${file.color}`,
              }}
            />
            <span className="truncate font-mono text-sm font-semibold text-slate-100">
              {file.name}
            </span>
          </div>
          <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-slate-400">
            {file.path}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
          aria-label="Close file panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10 px-3 pt-2">
        <button
          type="button"
          onClick={() => setActiveTab('details')}
          className={`relative flex items-center gap-1.5 px-3 pb-2.5 text-xs font-medium transition ${
            activeTab === 'details'
              ? 'text-sky-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileCode2 className="h-3.5 w-3.5" />
          Details
          {activeTab === 'details' && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-sky-400" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('code')}
          className={`relative flex items-center gap-1.5 px-3 pb-2.5 text-xs font-medium transition ${
            activeTab === 'code'
              ? 'text-sky-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Code &amp; Deps
          <span className="ml-1 rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-indigo-300">
            Phase 2
          </span>
          {activeTab === 'code' && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-sky-400" />
          )}
        </button>
      </div>

      {/* Content */}
      <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
        {activeTab === 'details' ? (
          <div className="flex flex-col gap-4">
            {/* Breadcrumb path */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-slate-300">
              {pathSegments.map((seg, idx) => (
                <span key={`${seg}-${idx}`} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-slate-600">/</span>}
                  <span
                    className={
                      idx === pathSegments.length - 1 ? 'font-semibold text-sky-300' : 'text-slate-400'
                    }
                  >
                    {seg}
                  </span>
                </span>
              ))}
            </div>

            {/* Key Properties Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  <Folder className="h-3 w-3 text-indigo-400" />
                  District
                </div>
                <div className="mt-1 truncate font-mono text-xs font-semibold text-slate-100">
                  {file.district === 'root' ? 'root' : `${file.district}/`}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  <HardDrive className="h-3 w-3 text-sky-400" />
                  File Size
                </div>
                <div className="mt-1 font-mono text-xs font-semibold text-slate-100">
                  {formatBytes(file.size)}
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  {file.size.toLocaleString()} bytes
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  <Code2 className="h-3 w-3 text-emerald-400" />
                  Language
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: file.color }}
                  />
                  {file.languageLabel}
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  {file.extension || 'no extension'}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  <Box className="h-3 w-3 text-amber-400" />
                  Tower Height
                </div>
                <div className="mt-1 font-mono text-xs font-semibold text-slate-100">
                  {building.height.toFixed(2)} u
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  log-scaled (0.4–14)
                </div>
              </div>
            </div>

            {/* Repo Context */}
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-slate-500" />
                  {repoMeta.fullName}
                </span>
                <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                  {repoMeta.defaultBranch}
                </span>
              </div>
              {file.sha && (
                <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px]">
                  <span className="text-slate-500">Blob SHA</span>
                  <span className="font-mono text-slate-300">{file.sha.slice(0, 10)}</span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onFocusBuilding(building)}
                className="flex items-center justify-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25"
              >
                <Box className="h-3.5 w-3.5" />
                Refocus Camera on Building
              </button>

              {file.url && (
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  View Source on GitHub
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-indigo-400/30 bg-indigo-500/[0.06] px-5 py-8 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-100">
              Code &amp; Dependency Inspector
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Coming in Phase 2: live syntax-highlighted source preview, import/export
              dependency arcs hovering between city buildings, and blast-radius heatmaps.
            </p>
            <div className="mt-4 flex w-full flex-col gap-1.5 text-left text-[11px] text-slate-300">
              <div className="rounded-lg bg-black/25 px-3 py-2 font-mono text-slate-400">
                • AST import &amp; export graph
              </div>
              <div className="rounded-lg bg-black/25 px-3 py-2 font-mono text-slate-400">
                • 3D arc links between connected files
              </div>
              <div className="rounded-lg bg-black/25 px-3 py-2 font-mono text-slate-400">
                • Inline source viewer &amp; symbol outline
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
