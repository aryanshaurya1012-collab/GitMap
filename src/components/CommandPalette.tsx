import { useEffect, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, FileCode2, Folder, Search, X } from 'lucide-react'
import type { DependencyGraph, DistrictNode, RepoFile } from '../types/repo'
import { formatBytes } from '../lib/format'

interface CommandPaletteProps {
  open: boolean
  files: RepoFile[]
  districts: DistrictNode[]
  graph: DependencyGraph
  onClose: () => void
  onSelectFile: (path: string) => void
  onSelectDistrict: (district: DistrictNode) => void
}

type PaletteItem =
  | {
      kind: 'district'
      id: string
      label: string
      sublabel: string
      color: string
      score: number
      district: DistrictNode
    }
  | {
      kind: 'file'
      id: string
      label: string
      sublabel: string
      color: string
      score: number
      file: RepoFile
      loc: number | null
    }

/**
 * Lightweight fuzzy subsequence matcher with bonuses for prefix, basename, and word boundaries.
 */
function fuzzyScore(query: string, target: string): number {
  const q = query.toLowerCase()
  const t = target.toLowerCase()
  if (!q) return 1

  if (t === q) return 1000
  const exactIdx = t.indexOf(q)
  if (exactIdx !== -1) {
    const boundaryBonus = exactIdx === 0 || t[exactIdx - 1] === '/' || t[exactIdx - 1] === '-' ? 140 : 60
    return 400 + boundaryBonus - exactIdx * 0.5 - t.length * 0.1
  }

  let qi = 0
  let score = 0
  let streak = 0
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      streak += 1
      const isBoundary = ti === 0 || t[ti - 1] === '/' || t[ti - 1] === '_' || t[ti - 1] === '-' || t[ti - 1] === '.'
      score += 10 + streak * 4 + (isBoundary ? 8 : 0)
      qi += 1
    } else {
      streak = 0
    }
  }

  return qi === q.length ? score - t.length * 0.08 : -1
}

export function CommandPalette({
  open,
  files,
  districts,
  graph,
  onClose,
  onSelectFile,
  onSelectDistrict,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  const results = useMemo<PaletteItem[]>(() => {
    const trimmed = query.trim()
    const items: PaletteItem[] = []

    for (const d of districts) {
      const display = d.name === 'root' ? 'root' : `${d.name}/`
      const score = fuzzyScore(trimmed, display)
      if (score >= 0) {
        items.push({
          kind: 'district',
          id: `dist:${d.name}`,
          label: display,
          sublabel: `${d.fileCount} files · ${formatBytes(d.totalSize)}`,
          color: d.dominantColor,
          score: trimmed ? score + 15 : 500 + d.fileCount,
          district: d,
        })
      }
    }

    for (const f of files) {
      const nameScore = fuzzyScore(trimmed, f.name)
      const pathScore = fuzzyScore(trimmed, f.path)
      const best = Math.max(nameScore >= 0 ? nameScore + 25 : -1, pathScore)
      if (best >= 0) {
        const incoming = graph.importedBy[f.path]?.length ?? 0
        items.push({
          kind: 'file',
          id: `file:${f.path}`,
          label: f.name,
          sublabel: f.path,
          color: f.color,
          score: trimmed ? best : incoming * 10 + Math.log10(Math.max(100, f.size)),
          file: f,
          loc: graph.analyses[f.path]?.loc ?? null,
        })
      }
    }

    items.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    return items.slice(0, 40)
  }, [query, files, districts, graph.analyses, graph.importedBy])

  const clampedActive = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0

  useEffect(() => {
    if (!open || !listRef.current) return
    const activeEl = listRef.current.querySelector<HTMLElement>(`[data-index="${clampedActive}"]`)
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [clampedActive, open])

  if (!open) return null

  const handleClose = () => {
    setQuery('')
    setActiveIndex(0)
    onClose()
  }

  const chooseItem = (item: PaletteItem) => {
    if (item.kind === 'file') {
      onSelectFile(item.file.path)
    } else {
      onSelectDistrict(item.district)
    }
    handleClose()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      handleClose()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
      )
      return
    }
    if (e.key === 'Enter' && results[clampedActive]) {
      e.preventDefault()
      chooseItem(results[clampedActive])
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={handleClose}
    >
      <div
        className="flex w-full max-w-[600px] flex-col overflow-hidden rounded-2xl glass-panel border-white/15 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-sky-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="Jump to any file or district…"
            className="flex-1 bg-transparent font-mono text-sm text-slate-100 placeholder-slate-500 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setActiveIndex(0)
                inputRef.current?.focus()
              }}
              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="custom-scrollbar max-h-[380px] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-500">
              No files or districts matching <span className="font-mono text-slate-300">"{query}"</span>
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === clampedActive
              return (
                <button
                  key={item.id}
                  data-index={idx}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => chooseItem(item)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    isSelected
                      ? 'bg-sky-500/15 ring-1 ring-sky-400/35'
                      : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]">
                    {item.kind === 'district' ? (
                      <Folder className="h-3.5 w-3.5" style={{ color: item.color }} />
                    ) : (
                      <FileCode2 className="h-3.5 w-3.5" style={{ color: item.color }} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-slate-100">
                        {item.label}
                      </span>
                      {item.kind === 'district' ? (
                        <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-indigo-300">
                          District
                        </span>
                      ) : (
                        <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400">
                          {item.file.district === 'root' ? 'root' : `${item.file.district}/`}
                        </span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[10.5px] text-slate-500">
                      {item.sublabel}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-slate-400">
                    {item.kind === 'file' && (
                      <span>
                        {item.loc !== null ? `${item.loc} LOC` : formatBytes(item.file.size)}
                      </span>
                    )}
                    {isSelected && <CornerDownLeft className="h-3.5 w-3.5 text-sky-300" />}
                  </div>
                </button>
              )
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="flex items-center justify-between border-t border-white/10 bg-slate-950/40 px-4 py-2 text-[10.5px] text-slate-500">
          <div className="flex items-center gap-3">
            <span>↑↓ navigate</span>
            <span>↵ fly to target</span>
            <span>esc close</span>
          </div>
          <span className="font-mono">{results.length} shown</span>
        </div>
      </div>
    </div>
  )
}
