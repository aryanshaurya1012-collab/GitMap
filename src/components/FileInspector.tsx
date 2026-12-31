import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Box,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Flame,
  Folder,
  GitCommitHorizontal,
  HardDrive,
  Layers,
  Lightbulb,
  Loader2,
  Package,
  Route,
  Search,
  Settings2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react'
import type {
  BuildingNode,
  DependencyGraph,
  ExportKind,
  GeminiExplanation,
  ParsedFileAnalysis,
  RepoActivityData,
  RepoFile,
  RepoMeta,
  RiskLevel,
} from '../types/repo'
import { formatBytes } from '../lib/format'
import { formatRelativeDate } from '../lib/gitActivity'
import { fetchFileContent, getCachedFileContent } from '../lib/fileContent'
import { parseFileContent } from '../lib/importParser'
import {
  buildFileInsights,
  explainFileWithGemini,
  getCachedGeminiExplanation,
} from '../lib/architect'

interface FileInspectorProps {
  building: BuildingNode | null
  allFiles: RepoFile[]
  repoMeta: RepoMeta
  repoKey: string
  geminiKey: string
  knownPaths: Set<string>
  graph: DependencyGraph
  activity: RepoActivityData | null
  isSimulatingImpact: boolean
  isTracingPath: boolean
  traceError: string | null
  onClose: () => void
  onSelectPath: (path: string) => void
  onFocusBuilding: (building: BuildingNode) => void
  onToggleImpactSimulation: (path: string) => void
  onTracePathTo: (targetPath: string) => void
  onClearTracePath: () => void
  onOpenSettings: () => void
  onFileAnalyzed?: (analysis: ParsedFileAnalysis) => void
}

type InspectorTab = 'overview' | 'code' | 'insights'

const EXPORT_BADGE_STYLES: Record<ExportKind, string> = {
  default: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  function: 'border-sky-400/30 bg-sky-500/15 text-sky-200',
  const: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200',
  class: 'border-purple-400/30 bg-purple-500/15 text-purple-200',
  interface: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  type: 'border-teal-400/30 bg-teal-500/15 text-teal-200',
  enum: 'border-pink-400/30 bg-pink-500/15 text-pink-200',
}

const RISK_BADGE_STYLES: Record<RiskLevel, string> = {
  High: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
  Medium: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  Low: 'border-teal-400/40 bg-teal-500/15 text-teal-200',
}

interface Token {
  text: string
  className?: string
}

const JS_KEYWORDS = new Set([
  'import',
  'from',
  'export',
  'default',
  'const',
  'let',
  'var',
  'function',
  'async',
  'await',
  'return',
  'if',
  'else',
  'for',
  'while',
  'switch',
  'case',
  'break',
  'continue',
  'new',
  'class',
  'extends',
  'implements',
  'interface',
  'type',
  'enum',
  'try',
  'catch',
  'finally',
  'throw',
  'typeof',
  'void',
  'null',
  'undefined',
  'true',
  'false',
  'def',
  'package',
  'func',
  'pub',
  'fn',
  'struct',
  'impl',
  'model',
  'datasource',
  'CREATE',
  'TABLE',
  'PRIMARY',
  'KEY',
  'NOT',
  'NULL',
  'UNIQUE',
  'DEFAULT',
  'FROM',
  'WORKDIR',
  'COPY',
  'RUN',
  'EXPOSE',
  'CMD',
])

const TOKEN_REGEX =
  /(\/\/.*$|#.*$|"([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`([^`\\]|\\.)*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][\w$]*\b)/gm

function tokenizeLine(line: string, isScriptLang: boolean): Token[] {
  const trimmed = line.trim()
  if (trimmed.startsWith('//') || (isScriptLang && trimmed.startsWith('/*')) || trimmed.startsWith('* ')) {
    return [{ text: line, className: 'text-slate-500 italic' }]
  }

  const tokens: Token[] = []
  let lastIndex = 0
  TOKEN_REGEX.lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index) })
    }
    const word = match[0]
    if (word.startsWith('//') || (!isScriptLang && word.startsWith('#'))) {
      tokens.push({ text: word, className: 'text-slate-500 italic' })
    } else if (word.startsWith('"') || word.startsWith("'") || word.startsWith('`')) {
      tokens.push({ text: word, className: 'text-emerald-300' })
    } else if (/^\d/.test(word)) {
      tokens.push({ text: word, className: 'text-amber-300' })
    } else if (JS_KEYWORDS.has(word)) {
      tokens.push({ text: word, className: 'text-purple-300' })
    } else if (/^[A-Z][\w$]*$/.test(word)) {
      tokens.push({ text: word, className: 'text-sky-300' })
    } else {
      tokens.push({ text: word, className: 'text-slate-200' })
    }
    lastIndex = match.index + word.length
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex) })
  }

  return tokens
}

function CodeViewer({ content, extension }: { content: string; extension: string }) {
  const [copied, setCopied] = useState(false)
  const isScriptLang = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs', '.css', '.scss'].includes(
    extension,
  )

  const lines = useMemo(() => content.split(/\r?\n/), [content])
  const previewLines = useMemo(() => lines.slice(0, 600), [lines])
  const isTruncated = lines.length > 600

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/50 px-3.5 py-2 text-[11px] text-slate-400">
        <span className="font-mono">
          {lines.length} lines{isTruncated ? ' (showing first 600)' : ''}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/10"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <div className="code-viewer-surface custom-scrollbar flex-1 overflow-auto bg-[#070b13] py-2 font-mono text-[11.5px] leading-[1.6]">
        <table className="w-full border-collapse">
          <tbody>
            {previewLines.map((line, i) => (
              <tr key={i} className="hover:bg-white/[0.03]">
                <td className="select-none pl-3 pr-3 text-right align-top text-slate-600">
                  {i + 1}
                </td>
                <td className="whitespace-pre pr-4 align-top">
                  {line.length === 0
                    ? '\u00A0'
                    : tokenizeLine(line, isScriptLang).map((tok, idx) =>
                        tok.className ? (
                          <span key={idx} className={tok.className}>
                            {tok.text}
                          </span>
                        ) : (
                          tok.text
                        ),
                      )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function FileInspector({
  building,
  allFiles,
  repoMeta,
  repoKey,
  geminiKey,
  knownPaths,
  graph,
  activity,
  isSimulatingImpact,
  isTracingPath,
  traceError,
  onClose,
  onSelectPath,
  onFocusBuilding,
  onToggleImpactSimulation,
  onTracePathTo,
  onClearTracePath,
  onOpenSettings,
  onFileAnalyzed,
}: FileInspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('overview')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [targetQuery, setTargetQuery] = useState('')
  const [fileState, setFileState] = useState<{
    key: string
    content: string | null
    error: string | null
  }>({ key: '', content: null, error: null })

  const [geminiState, setGeminiState] = useState<{
    key: string
    loading: boolean
    result: GeminiExplanation | null
    error: string | null
  }>({ key: '', loading: false, result: null, error: null })

  const activePath = building?.id ?? ''
  const requestKey = building
    ? `${repoMeta.isDemo ? 'demo' : 'gh'}:${repoMeta.fullName}@${repoMeta.defaultBranch}::${activePath}`
    : ''

  const cachedContent = useMemo(
    () => (building ? getCachedFileContent(repoMeta, building.id) : null),
    [repoMeta, building],
  )

  useEffect(() => {
    if (!building) return
    if (cachedContent !== null) return

    const controller = new AbortController()
    const currentKey = requestKey

    fetchFileContent(repoMeta, building.id, controller.signal)
      .then((text) => {
        if (controller.signal.aborted) return
        setFileState({ key: currentKey, content: text, error: null })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        const msg = err instanceof Error ? err.message : 'Unable to fetch file content.'
        setFileState({ key: currentKey, content: null, error: msg })
      })

    return () => controller.abort()
  }, [building, repoMeta, cachedContent, requestKey])

  const content = cachedContent ?? (fileState.key === requestKey ? fileState.content : null)
  const fetchError = cachedContent === null && fileState.key === requestKey ? fileState.error : null
  const isLoadingContent = Boolean(building) && cachedContent === null && fileState.key !== requestKey

  const liveAnalysis = useMemo(() => {
    if (!building || content === null) return null
    return parseFileContent(building.id, content, knownPaths)
  }, [building, content, knownPaths])

  const filteredTargetFiles = useMemo(() => {
    if (!building || !pickerOpen) return []
    const q = targetQuery.trim().toLowerCase()
    return allFiles
      .filter((f) => f.path !== building.id)
      .filter((f) => !q || f.path.toLowerCase().includes(q) || f.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aScore = (graph.importedBy[a.path]?.length ?? 0) + (graph.imports[a.path]?.length ?? 0)
        const bScore = (graph.importedBy[b.path]?.length ?? 0) + (graph.imports[b.path]?.length ?? 0)
        return bScore - aScore || a.path.localeCompare(b.path)
      })
      .slice(0, 24)
  }, [allFiles, building, pickerOpen, targetQuery, graph.importedBy, graph.imports])

  useEffect(() => {
    if (!building || !liveAnalysis || !onFileAnalyzed) return
    if (!graph.analyses[building.id]) {
      onFileAnalyzed(liveAnalysis)
    }
  }, [building, liveAnalysis, graph.analyses, onFileAnalyzed])

  if (!building) return null

  const { file } = building
  const analysis = liveAnalysis ?? graph.analyses[file.path] ?? null
  const outgoingImports = graph.imports[file.path] ?? analysis?.imports ?? []
  const incomingDependents = graph.importedBy[file.path] ?? []
  const pathSegments = file.path.split('/')

  const insights = buildFileInsights(
    file,
    analysis,
    incomingDependents.length,
    outgoingImports.length,
  )

  const cachedGemini = getCachedGeminiExplanation(repoKey, file.path)
  const activeGeminiResult =
    cachedGemini ?? (geminiState.key === requestKey ? geminiState.result : null)
  const activeGeminiLoading = geminiState.key === requestKey && geminiState.loading
  const activeGeminiError = geminiState.key === requestKey ? geminiState.error : null

  const handleExplainWithGemini = async () => {
    if (!geminiKey.trim() || content === null) return
    const currentKey = requestKey
    setGeminiState({ key: currentKey, loading: true, result: null, error: null })
    try {
      const result = await explainFileWithGemini(geminiKey, repoKey, file.path, content)
      setGeminiState({ key: currentKey, loading: false, result, error: null })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini API.'
      setGeminiState({ key: currentKey, loading: false, result: null, error: msg })
    }
  }

  return (
    <aside className="pointer-events-auto fixed bottom-4 right-4 top-[116px] z-30 flex w-[392px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl glass-panel xl:top-[84px]">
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
          aria-label="Close file inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Phase 5 Action Bar: Simulate Impact & Trace Path */}
      <div className="flex flex-col gap-2 border-b border-white/10 px-3.5 py-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setPickerOpen(false)
              onToggleImpactSimulation(file.path)
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
              isSimulatingImpact
                ? 'border-rose-400/70 bg-rose-500 text-white shadow-sm shadow-rose-500/40'
                : 'border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            {isSimulatingImpact ? 'Exit Impact' : 'Simulate Impact'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isTracingPath && !pickerOpen) {
                onClearTracePath()
              } else {
                setPickerOpen((prev) => !prev)
                setTargetQuery('')
              }
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
              isTracingPath || pickerOpen
                ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
            }`}
          >
            <Route className="h-3.5 w-3.5" />
            {isTracingPath && !pickerOpen ? 'Clear Path' : 'Trace Path'}
          </button>
        </div>

        {/* Inline Searchable Target File Picker */}
        {pickerOpen && (
          <div className="rounded-xl border border-emerald-400/30 bg-slate-950/60 p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3 w-3 text-emerald-400" />
              <input
                type="text"
                autoFocus
                value={targetQuery}
                onChange={(e) => setTargetQuery(e.target.value)}
                placeholder="Select target file..."
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-1.5 pl-7 pr-7 font-mono text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-emerald-400/60"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="absolute right-1.5 rounded p-0.5 text-slate-400 hover:text-white"
                aria-label="Close target picker"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <div className="custom-scrollbar mt-1.5 max-h-[156px] overflow-y-auto">
              {filteredTargetFiles.length === 0 ? (
                <div className="px-2 py-3 text-center text-[11px] text-slate-500">
                  No matching files
                </div>
              ) : (
                filteredTargetFiles.map((tf) => (
                  <button
                    key={tf.path}
                    type="button"
                    onClick={() => {
                      setPickerOpen(false)
                      setTargetQuery('')
                      onTracePathTo(tf.path)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-emerald-500/15"
                  >
                    <span className="truncate font-mono text-[10.5px] text-slate-200">
                      {tf.path}
                    </span>
                    <span className="shrink-0 font-mono text-[9.5px] text-slate-500">
                      {tf.district}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Friendly inline message when no path connects the two files */}
        {traceError && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="flex-1">{traceError}</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10 px-2 pt-2">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`relative flex items-center gap-1.5 px-3 pb-2.5 text-xs font-medium transition ${
            activeTab === 'overview' ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          Overview
          {incomingDependents.length > 0 && (
            <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-amber-300">
              {incomingDependents.length}
            </span>
          )}
          {activeTab === 'overview' && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-sky-400" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('code')}
          className={`relative flex items-center gap-1.5 px-3 pb-2.5 text-xs font-medium transition ${
            activeTab === 'code' ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Code
          {activeTab === 'code' && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-sky-400" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('insights')}
          className={`relative flex items-center gap-1.5 px-3 pb-2.5 text-xs font-medium transition ${
            activeTab === 'insights' ? 'text-indigo-300' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Insights
          {activeTab === 'insights' && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-indigo-400" />
          )}
        </button>
      </div>

      {/* Tab Body */}
      {activeTab === 'overview' && (
        <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
          <div className="flex flex-col gap-4">
            {/* Breadcrumb path */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-slate-300">
              {pathSegments.map((seg, idx) => (
                <span key={`${seg}-${idx}`} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-slate-600">/</span>}
                  <span
                    className={
                      idx === pathSegments.length - 1
                        ? 'font-semibold text-sky-300'
                        : 'text-slate-400'
                    }
                  >
                    {seg}
                  </span>
                </span>
              ))}
            </div>

            {/* Metric Pills */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  <Layers className="h-3 w-3 text-indigo-400" />
                  LOC
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
                  {isLoadingContent ? (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      parsing
                    </span>
                  ) : analysis ? (
                    analysis.loc.toLocaleString()
                  ) : (
                    '—'
                  )}
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  {analysis ? `${analysis.totalLines} total lines` : file.languageLabel}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  <HardDrive className="h-3 w-3 text-sky-400" />
                  File Size
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
                  {formatBytes(file.size)}
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  <Folder className="mr-1 inline h-2.5 w-2.5" />
                  {file.district === 'root' ? 'root' : `${file.district}/`}
                </div>
              </div>

              <div className="rounded-xl border border-sky-400/20 bg-sky-500/[0.06] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-sky-300/90">
                  <ArrowUpRight className="h-3 w-3" />
                  Imports
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-sky-200">
                  {outgoingImports.length}
                </div>
                <div className="text-[10px] text-sky-300/65">Outgoing cyan arcs</div>
              </div>

              <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-amber-300/90">
                  <Flame className="h-3 w-3" />
                  Dependents
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-amber-200">
                  {incomingDependents.length}
                </div>
                <div className="text-[10px] text-amber-300/65">Blast radius (amber)</div>
              </div>
            </div>

            {/* External Packages */}
            {analysis && analysis.externalPackages.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <Package className="h-3 w-3 text-emerald-400" />
                  External Packages ({analysis.externalPackages.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.externalPackages.map((pkg) => (
                    <span
                      key={pkg}
                      className="rounded-md border border-emerald-400/20 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10.5px] text-emerald-200"
                    >
                      {pkg}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Exported Symbols */}
            {analysis && analysis.exports.length > 0 && (
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Exports ({analysis.exports.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.exports.map((sym) => (
                    <span
                      key={`${sym.kind}:${sym.name}`}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10.5px] ${EXPORT_BADGE_STYLES[sym.kind]}`}
                    >
                      <span className="text-[9px] uppercase opacity-70">{sym.kind}</span>
                      {sym.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Dependents */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                <ArrowDownLeft className="h-3.5 w-3.5" />
                Dependents / Blast Radius ({incomingDependents.length})
              </div>
              {incomingDependents.length === 0 ? (
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px] text-slate-500">
                  {graph.scannedCount > 0
                    ? 'No scanned files import this module.'
                    : 'Run "Scan Dependencies" in the bottom bar to reveal blast radius.'}
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  {incomingDependents.map((depPath) => (
                    <button
                      key={depPath}
                      type="button"
                      onClick={() => onSelectPath(depPath)}
                      className="group flex items-center justify-between gap-2 rounded-lg border border-amber-400/15 bg-amber-500/[0.05] px-2.5 py-1.5 text-left transition hover:border-amber-400/45 hover:bg-amber-500/15"
                    >
                      <span className="truncate font-mono text-[11px] text-amber-100 group-hover:text-white">
                        {depPath}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-amber-400/70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Imports */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300/90">
                <ArrowUpRight className="h-3.5 w-3.5" />
                Imports ({outgoingImports.length})
              </div>
              {outgoingImports.length === 0 ? (
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px] text-slate-500">
                  No resolved relative imports inside this repository.
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  {outgoingImports.map((impPath) => (
                    <button
                      key={impPath}
                      type="button"
                      onClick={() => onSelectPath(impPath)}
                      className="group flex items-center justify-between gap-2 rounded-lg border border-sky-400/15 bg-sky-500/[0.05] px-2.5 py-1.5 text-left transition hover:border-sky-400/45 hover:bg-sky-500/15"
                    >
                      <span className="truncate font-mono text-[11px] text-sky-100 group-hover:text-white">
                        {impPath}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-sky-400/70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Git Commit Activity */}
            {activity?.fileActivity[file.path]?.commits.length ? (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  <GitCommitHorizontal className="h-3.5 w-3.5" />
                  Recent Activity ({activity.fileActivity[file.path].touchCount})
                </div>
                <div className="flex flex-col gap-1.5">
                  {activity.fileActivity[file.path].commits.slice(0, 4).map((commit) => (
                    <div
                      key={`${commit.sha}-${commit.date}`}
                      className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.06] px-2.5 py-2 text-[11px]"
                    >
                      <p className="truncate font-medium text-slate-200" title={commit.message}>
                        {commit.message}
                      </p>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span className="truncate">{commit.author}</span>
                        <span className="shrink-0 font-mono text-emerald-300/90">
                          {formatRelativeDate(commit.date)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Actions */}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => onFocusBuilding(building)}
                className="flex items-center justify-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25"
              >
                <Box className="h-3.5 w-3.5" />
                Fly Camera to Building
              </button>

              {!repoMeta.isDemo && file.url && (
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open on GitHub
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'code' && (
        <div className="flex min-h-0 flex-1 flex-col">
          {isLoadingContent ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 text-xs text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
              Loading source from raw.githubusercontent.com…
            </div>
          ) : fetchError ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-rose-200">
              <AlertCircle className="h-5 w-5 text-rose-400" />
              <p>{fetchError}</p>
            </div>
          ) : content !== null ? (
            <CodeViewer content={content} extension={file.extension} />
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-500">
              No source preview available for this file.
            </div>
          )}
        </div>
      )}

      {activeTab === 'insights' && (
        <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
          <div className="flex flex-col gap-4">
            {/* Role & Change Risk Header Card */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Architectural Role
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-100">{insights.role}</div>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide ${RISK_BADGE_STYLES[insights.riskLevel]}`}
                  >
                    <Flame className="h-3 w-3" />
                    {insights.riskLevel} Risk
                  </span>
                  <div className="mt-1 font-mono text-[10px] text-slate-500">
                    score {insights.riskScore.toFixed(1)}
                  </div>
                </div>
              </div>
            </div>

            {/* Zero-key Instant Structural Summary */}
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
                Instant Structural Summary
              </div>
              <ul className="flex flex-col gap-2 text-xs leading-relaxed text-slate-300">
                {insights.bullets.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400/80" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Optional Gemini AI Explain Card */}
            <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/[0.06] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
                  Explain with Gemini
                </span>
                {geminiKey.trim() && (
                  <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[9.5px] font-medium text-indigo-200">
                    Ready
                  </span>
                )}
              </div>

              {!geminiKey.trim() ? (
                <div className="mt-2.5 flex flex-col gap-2.5 text-[11.5px] leading-relaxed text-slate-300">
                  <p>
                    Add an optional free Gemini API key in Settings to generate a plain-English
                    explanation and refactoring suggestion for this file.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-100 transition hover:bg-indigo-500/25"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Open Settings to Add Key
                  </button>
                </div>
              ) : activeGeminiResult ? (
                <div className="mt-3 flex flex-col gap-3 text-xs leading-relaxed">
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-300/80">
                      Summary
                    </div>
                    <p className="text-slate-200">{activeGeminiResult.summary}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.08] p-2.5">
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                      Refactoring Suggestion
                    </div>
                    <p className="text-emerald-100/90">{activeGeminiResult.suggestion}</p>
                  </div>
                </div>
              ) : (
                <div className="mt-2.5 flex flex-col gap-2">
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Sends up to 8,000 characters of this file directly to Gemini using your local
                    API key.
                  </p>
                  {activeGeminiError && (
                    <div className="rounded-lg border border-rose-400/30 bg-rose-950/60 px-2.5 py-2 text-[11px] text-rose-200">
                      {activeGeminiError}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={activeGeminiLoading || content === null}
                    onClick={() => void handleExplainWithGemini()}
                    className="flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {activeGeminiLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Analyzing with Gemini…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Generate AI Explanation
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
