import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Camera,
  Crosshair,
  Flame,
  Globe,
  Info,
  KeyRound,
  Layers,
  Loader2,
  Network,
  Orbit,
  Palette,
  Play,
  Radar,
  RotateCcw,
  Route,
  Tag,
  X,
  Zap,
} from 'lucide-react'
import { DEMO_REPO } from './data/demoRepo'
import { buildCityLayout } from './lib/cityLayout'
import {
  GitHubError,
  fetchGitHubRepo,
  getSavedToken,
  saveToken,
} from './lib/github'
import {
  MAX_SCAN_FILES,
  assembleDependencyGraph,
  buildDemoDependencyGraph,
  createEmptyDependencyGraph,
  getScannableFiles,
  scanRepositoryDependencies,
} from './lib/importParser'
import {
  buildRepoReport,
  getSavedGeminiKey,
  saveGeminiKey,
} from './lib/architect'
import {
  computeBlastRadius,
  findShortestPath,
} from './lib/graphAnalysis'
import type { ShortestPathResult } from './lib/graphAnalysis'
import { generateRepoTour } from './lib/repoTour'
import {
  fetchRepoActivity,
  getCachedRepoActivity,
  getDemoActivityData,
} from './lib/gitActivity'
import { THEMES, getSavedTheme, saveTheme } from './lib/themes'
import type {
  ArcViewMode,
  BuildingNode,
  CityColorMode,
  DependencyGraph,
  DistrictNode,
  HoverInfo,
  ParsedFileAnalysis,
  RepoActivityData,
  RepoData,
  ScanProgress,
  ThemeId,
} from './types/repo'
import { CityScene } from './components/CityScene'
import type { CameraFocusRequest } from './components/CityScene'
import { TopBar } from './components/TopBar'
import { Legend } from './components/Legend'
import { FileInspector } from './components/FileInspector'
import { HoverTooltip } from './components/HoverTooltip'
import { CommandPalette } from './components/CommandPalette'
import { RepoInsightsModal } from './components/RepoInsightsModal'
import { TourOverlay } from './components/TourOverlay'

interface BannerError {
  message: string
  isRateLimit: boolean
}

function getBaseName(filePath: string): string {
  const parts = filePath.split('/')
  return parts[parts.length - 1] ?? filePath
}

export function App() {
  const [repoData, setRepoData] = useState<RepoData>(DEMO_REPO)
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<BannerError | null>(null)
  const [token, setToken] = useState<string>(() => getSavedToken())
  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey())
  const [themeId, setThemeId] = useState<ThemeId>(() => getSavedTheme())
  const [settingsOpenSignal, setSettingsOpenSignal] = useState(0)

  const [hover, setHover] = useState<HoverInfo | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusTarget, setFocusTarget] = useState<CameraFocusRequest>(null)
  const [resetNonce, setResetNonce] = useState(0)
  const [snapshotNonce, setSnapshotNonce] = useState(0)

  const [arcViewMode, setArcViewMode] = useState<ArcViewMode>('focus')
  const [colorMode, setColorMode] = useState<CityColorMode>('language')
  const [showLabels, setShowLabels] = useState(true)
  const [autoOrbit, setAutoOrbit] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [insightsOpen, setInsightsOpen] = useState(false)
  const [showQuickStart, setShowQuickStart] = useState(true)

  // Phase 5 mutual-exclusive modes
  const [simulationOrigin, setSimulationOrigin] = useState<string | null>(null)
  const [shortestPath, setShortestPath] = useState<ShortestPathResult | null>(null)
  const [traceError, setTraceError] = useState<string | null>(null)

  // Phase 6: Guided Tour & Commit Activity
  const [tourActive, setTourActive] = useState(false)
  const [tourIndex, setTourIndex] = useState(0)
  const [tourAutoPlay, setTourAutoPlay] = useState(false)
  const [activity, setActivity] = useState<RepoActivityData | null>(() => getDemoActivityData())
  const [activityLoading, setActivityLoading] = useState(false)
  const activityAbortRef = useRef<AbortController | null>(null)

  const activeTheme = THEMES[themeId]

  useEffect(() => {
    document.documentElement.dataset.theme = themeId
    saveTheme(themeId)
  }, [themeId])

  const [graph, setGraph] = useState<DependencyGraph>(() =>
    buildDemoDependencyGraph(DEMO_REPO.files),
  )
  const [scanProgress, setScanProgress] = useState<ScanProgress>(() => ({
    status: 'done',
    completed: DEMO_REPO.files.length,
    total: DEMO_REPO.files.length,
  }))
  const scanAbortRef = useRef<AbortController | null>(null)

  const layout = useMemo(() => buildCityLayout(repoData.files), [repoData.files])
  const knownPaths = useMemo(() => new Set(repoData.files.map((f) => f.path)), [repoData.files])

  const tourStops = useMemo(
    () => generateRepoTour(repoData.files, layout.districts, graph),
    [repoData.files, layout.districts, graph],
  )

  const blastRadius = useMemo(
    () => (simulationOrigin ? computeBlastRadius(simulationOrigin, graph) : null),
    [simulationOrigin, graph],
  )

  const repoReport = useMemo(
    () => buildRepoReport(repoData.files, graph, layout.districts),
    [repoData.files, graph, layout.districts],
  )

  const selectedBuilding = useMemo(
    () => (selectedId ? layout.buildings.find((b) => b.id === selectedId) ?? null : null),
    [layout.buildings, selectedId],
  )

  const scannableCount = useMemo(
    () => getScannableFiles(repoData.files, MAX_SCAN_FILES).length,
    [repoData.files],
  )

  const clearPhase5Modes = useCallback(() => {
    setSimulationOrigin(null)
    setShortestPath(null)
    setTraceError(null)
  }, [])

  const exitTour = useCallback(() => {
    setTourActive(false)
    setTourAutoPlay(false)
    setSimulationOrigin(null)
  }, [])

  const applyTourStop = useCallback(
    (index: number) => {
      const stop = tourStops[index]
      if (!stop) return
      setTourIndex(index)
      setShortestPath(null)
      setTraceError(null)
      setAutoOrbit(false)

      if (!stop.targetPath) {
        setSelectedId(null)
        setSimulationOrigin(null)
        setFocusTarget(null)
        setResetNonce((n) => n + 1)
        return
      }

      const target = layout.buildings.find((b) => b.id === stop.targetPath)
      if (!target) return
      setSelectedId(target.id)
      setSimulationOrigin(stop.highlightBlastRadius ? target.id : null)
      setFocusTarget({ kind: 'building', building: target, nonce: Date.now() })
    },
    [tourStops, layout.buildings],
  )

  const handleStartTour = useCallback(() => {
    setShowQuickStart(false)
    if (tourActive) {
      exitTour()
      return
    }
    setPaletteOpen(false)
    setInsightsOpen(false)
    setTourActive(true)
    setTourAutoPlay(false)
    applyTourStop(0)
  }, [tourActive, exitTour, applyTourStop])

  const handleQuickSimulateBlastRadius = useCallback(() => {
    setShowQuickStart(false)
    setPaletteOpen(false)
    setInsightsOpen(false)
    setTourActive(false)
    setTourAutoPlay(false)
    setShortestPath(null)
    setTraceError(null)
    setAutoOrbit(false)

    // Pick the repo's highest-impact Core Hub (most incoming dependents, tie-break by size)
    let best = layout.buildings[0]
    let bestDeps = -1
    for (const b of layout.buildings) {
      const deps = graph.importedBy[b.id]?.length ?? 0
      if (deps > bestDeps || (deps === bestDeps && best && b.file.size > best.file.size)) {
        bestDeps = deps
        best = b
      }
    }
    if (!best) return
    setSelectedId(best.id)
    setSimulationOrigin(best.id)
    setFocusTarget({ kind: 'building', building: best, nonce: Date.now() })
  }, [layout.buildings, graph.importedBy])

  const handleTourPrev = useCallback(() => {
    applyTourStop(Math.max(0, tourIndex - 1))
  }, [applyTourStop, tourIndex])

  const handleTourNext = useCallback(() => {
    const next = tourIndex >= tourStops.length - 1 ? 0 : tourIndex + 1
    applyTourStop(next)
  }, [applyTourStop, tourIndex, tourStops.length])

  const abortActiveScan = useCallback(() => {
    if (scanAbortRef.current) {
      scanAbortRef.current.abort()
      scanAbortRef.current = null
    }
  }, [])

  const loadActivityForRepo = useCallback(
    async (data: RepoData, force = false) => {
      if (data.meta.isDemo) {
        setActivity(getDemoActivityData())
        return
      }
      if (!force) {
        const cached = getCachedRepoActivity(data.meta)
        if (cached) {
          setActivity(cached)
          return
        }
      }

      if (activityAbortRef.current) {
        activityAbortRef.current.abort()
      }
      const controller = new AbortController()
      activityAbortRef.current = controller
      setActivityLoading(true)

      try {
        const result = await fetchRepoActivity(data.meta, token, controller.signal)
        if (!controller.signal.aborted) {
          setActivity(result)
        }
      } finally {
        if (activityAbortRef.current === controller) {
          activityAbortRef.current = null
          setActivityLoading(false)
        }
      }
    },
    [token],
  )

  const runDependencyScan = useCallback(
    async (data: RepoData) => {
      abortActiveScan()

      if (data.meta.isDemo) {
        const demoGraph = buildDemoDependencyGraph(data.files)
        setGraph(demoGraph)
        setScanProgress({
          status: 'done',
          completed: demoGraph.scannedCount,
          total: demoGraph.scannedCount,
        })
        return
      }

      const targets = getScannableFiles(data.files, MAX_SCAN_FILES)
      if (targets.length === 0) {
        setGraph(createEmptyDependencyGraph(0))
        setScanProgress({ status: 'done', completed: 0, total: 0 })
        return
      }

      const controller = new AbortController()
      scanAbortRef.current = controller
      setGraph(createEmptyDependencyGraph(targets.length))
      setScanProgress({ status: 'scanning', completed: 0, total: targets.length })

      try {
        const finalGraph = await scanRepositoryDependencies(data.meta, data.files, {
          signal: controller.signal,
          limit: MAX_SCAN_FILES,
          onProgress: (completed, total, partial) => {
            if (controller.signal.aborted) return
            setGraph(partial)
            setScanProgress({ status: 'scanning', completed, total })
          },
        })
        if (controller.signal.aborted) return
        setGraph(finalGraph)
        setScanProgress({
          status: 'done',
          completed: finalGraph.scannedCount,
          total: targets.length,
        })
      } catch (err) {
        if (controller.signal.aborted) return
        setScanProgress({
          status: 'error',
          completed: 0,
          total: targets.length,
          error: err instanceof Error ? err.message : 'Scan failed',
        })
      } finally {
        if (scanAbortRef.current === controller) {
          scanAbortRef.current = null
        }
      }
    },
    [abortActiveScan],
  )

  useEffect(() => {
    return () => {
      abortActiveScan()
      activityAbortRef.current?.abort()
    }
  }, [abortActiveScan])

  const handleSaveToken = useCallback((nextToken: string) => {
    const trimmed = nextToken.trim()
    saveToken(trimmed)
    setToken(trimmed)
  }, [])

  const handleSaveGeminiKey = useCallback((nextKey: string) => {
    const trimmed = nextKey.trim()
    saveGeminiKey(trimmed)
    setGeminiKey(trimmed)
  }, [])

  const handleLoadDemo = useCallback(() => {
    abortActiveScan()
    activityAbortRef.current?.abort()
    clearPhase5Modes()
    exitTour()
    setShowQuickStart(false)
    setError(null)
    setRepoData(DEMO_REPO)
    setInputValue('')
    setSelectedId(null)
    setHover(null)
    setFocusTarget(null)
    setResetNonce((n) => n + 1)
    setActivity(getDemoActivityData())

    const demoGraph = buildDemoDependencyGraph(DEMO_REPO.files)
    setGraph(demoGraph)
    setScanProgress({
      status: 'done',
      completed: demoGraph.scannedCount,
      total: demoGraph.scannedCount,
    })
  }, [abortActiveScan, clearPhase5Modes, exitTour])

  const handleSubmitRepo = useCallback(
    async (rawInput: string) => {
      abortActiveScan()
      activityAbortRef.current?.abort()
      clearPhase5Modes()
      exitTour()
      setShowQuickStart(false)
      setLoading(true)
      setError(null)
      setHover(null)

      try {
        const fetched = await fetchGitHubRepo(rawInput, token)
        setRepoData(fetched)
        setInputValue(fetched.meta.fullName)
        setSelectedId(null)
        setFocusTarget(null)
        setActivity(getCachedRepoActivity(fetched.meta))
        setResetNonce((n) => n + 1)
        void runDependencyScan(fetched)
        // Fetch commit activity immediately if user has a token or is in Activity mode
        if (token.trim() || colorMode === 'activity') {
          void loadActivityForRepo(fetched)
        }
      } catch (err) {
        if (err instanceof GitHubError) {
          setError({ message: err.message, isRateLimit: err.isRateLimit })
        } else if (err instanceof Error) {
          setError({ message: err.message, isRateLimit: false })
        } else {
          setError({
            message: 'Unable to load repository. Please check your connection and try again.',
            isRateLimit: false,
          })
        }
      } finally {
        setLoading(false)
      }
    },
    [token, colorMode, abortActiveScan, clearPhase5Modes, exitTour, runDependencyScan, loadActivityForRepo],
  )

  const handleSelectColorMode = useCallback(
    (nextMode: CityColorMode) => {
      setColorMode(nextMode)
      if (nextMode === 'activity' && !repoData.meta.isDemo && !activity) {
        void loadActivityForRepo(repoData)
      }
    },
    [repoData, activity, loadActivityForRepo],
  )

  const handleSelectBuilding = useCallback(
    (building: BuildingNode | null) => {
      if (!building) {
        setSelectedId(null)
        clearPhase5Modes()
        return
      }
      setAutoOrbit(false)
      setTourActive(false)
      setTourAutoPlay(false)
      setShowQuickStart(false)
      setSelectedId(building.id)
      setTraceError(null)
      setFocusTarget({ kind: 'building', building, nonce: Date.now() })
    },
    [clearPhase5Modes],
  )

  const handleSelectPath = useCallback(
    (path: string) => {
      const target = layout.buildings.find((b) => b.id === path)
      if (!target) return
      setAutoOrbit(false)
      setTourActive(false)
      setTourAutoPlay(false)
      setShowQuickStart(false)
      setSelectedId(target.id)
      setTraceError(null)
      setFocusTarget({ kind: 'building', building: target, nonce: Date.now() })
    },
    [layout.buildings],
  )

  const handleSelectDistrict = useCallback(
    (district: DistrictNode) => {
      setAutoOrbit(false)
      setTourActive(false)
      setTourAutoPlay(false)
      setShowQuickStart(false)
      setSelectedId(null)
      clearPhase5Modes()
      setFocusTarget({ kind: 'district', district, nonce: Date.now() })
    },
    [clearPhase5Modes],
  )

  const handleToggleImpactSimulation = useCallback(
    (path: string) => {
      setShortestPath(null)
      setTraceError(null)
      setAutoOrbit(false)

      setSimulationOrigin((prev) => {
        if (prev === path) return null
        const target = layout.buildings.find((b) => b.id === path)
        if (target) {
          setFocusTarget({ kind: 'building', building: target, nonce: Date.now() })
        }
        return path
      })
    },
    [layout.buildings],
  )

  const handleTracePathTo = useCallback(
    (targetPath: string) => {
      if (!selectedId) return
      setSimulationOrigin(null)
      setAutoOrbit(false)

      const result = findShortestPath(selectedId, targetPath, graph)
      if (!result) {
        setShortestPath(null)
        setTraceError('No direct or transitive import path found between these files.')
        return
      }

      setTraceError(null)
      setShortestPath(result)
    },
    [selectedId, graph],
  )

  const handleFileAnalyzed = useCallback((analysis: ParsedFileAnalysis) => {
    setGraph((prev) => {
      if (prev.analyses[analysis.path]) return prev
      const nextAnalyses = { ...prev.analyses, [analysis.path]: analysis }
      return assembleDependencyGraph(
        nextAnalyses,
        Math.max(prev.scannableTotal, Object.keys(nextAnalyses).length),
      )
    })
  }, [])

  const handleResetCamera = useCallback(() => {
    setFocusTarget(null)
    setResetNonce((n) => n + 1)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShowQuickStart(false)
        setInsightsOpen(false)
        setPaletteOpen((prev) => !prev)
        return
      }

      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return

      if (tourActive && !paletteOpen && !insightsOpen) {
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          handleTourNext()
          return
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          handleTourPrev()
          return
        }
      }

      if (e.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false)
        else if (insightsOpen) setInsightsOpen(false)
        else if (tourActive) exitTour()
        else if (simulationOrigin || shortestPath) clearPhase5Modes()
        else setSelectedId(null)
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetCamera()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    paletteOpen,
    insightsOpen,
    tourActive,
    simulationOrigin,
    shortestPath,
    exitTour,
    handleTourNext,
    handleTourPrev,
    clearPhase5Modes,
    handleResetCamera,
  ])

  const repoKey = `${repoData.meta.isDemo ? 'demo' : 'gh'}-${repoData.meta.fullName}-${repoData.meta.defaultBranch}`
  const scanPercent =
    scanProgress.total > 0
      ? Math.min(100, Math.round((scanProgress.completed / scanProgress.total) * 100))
      : 0

  const showInspector = Boolean(selectedBuilding) && !tourActive

  return (
    <div
      className="relative h-screen w-screen overflow-hidden"
      style={{ backgroundColor: activeTheme.scene.background }}
    >
      {/* 3D Canvas */}
      <CityScene
        layout={layout}
        graph={graph}
        activity={activity}
        repoKey={repoKey}
        repoSlug={repoData.meta.fullName}
        theme={activeTheme}
        colorMode={colorMode}
        showLabels={showLabels}
        hoveredId={hover?.building.id ?? null}
        selectedId={selectedId}
        blastRadius={blastRadius}
        shortestPath={shortestPath}
        arcViewMode={arcViewMode}
        autoOrbit={autoOrbit}
        focusTarget={focusTarget}
        resetNonce={resetNonce}
        snapshotNonce={snapshotNonce}
        onHover={setHover}
        onSelect={handleSelectBuilding}
      />

      {/* Top Glassmorphic Control Bar */}
      <TopBar
        activeRepo={repoData.meta}
        inputValue={inputValue}
        loading={loading}
        token={token}
        geminiKey={geminiKey}
        themeId={themeId}
        settingsOpenSignal={settingsOpenSignal}
        tourActive={tourActive}
        onInputChange={setInputValue}
        onSubmitRepo={handleSubmitRepo}
        onSelectDemo={handleLoadDemo}
        onSaveToken={handleSaveToken}
        onSaveGeminiKey={handleSaveGeminiKey}
        onChangeTheme={setThemeId}
        onOpenPalette={() => {
          setShowQuickStart(false)
          setInsightsOpen(false)
          setPaletteOpen(true)
        }}
        onOpenInsights={() => {
          setShowQuickStart(false)
          setPaletteOpen(false)
          setInsightsOpen(true)
          if (!repoData.meta.isDemo && !activity) {
            void loadActivityForRepo(repoData)
          }
        }}
        onStartTour={handleStartTour}
      />

      {/* Contextual Error / Cap / Simulation Banners */}
      <div className="pointer-events-none fixed inset-x-0 top-[116px] z-20 flex flex-col items-center gap-2 px-4 xl:top-[76px]">
        {error && (
          <div className="pointer-events-auto flex w-full max-w-[680px] items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/85 px-3.5 py-2.5 text-xs text-rose-100 shadow-lg backdrop-blur-md">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <div className="flex-1 leading-relaxed">
              <p>{error.message}</p>
              {error.isRateLimit && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSettingsOpenSignal((n) => n + 1)}
                    className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-medium text-rose-100 transition hover:bg-white/20"
                  >
                    <KeyRound className="h-3 w-3" />
                    Add GitHub Token in Settings
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadDemo}
                    className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white transition hover:bg-white/25"
                  >
                    Switch to Demo
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded p-0.5 text-rose-300 hover:bg-white/10 hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Phase 5: Floating Blast Radius Simulation Banner */}
        {!error && !tourActive && blastRadius && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl glass-panel border-rose-400/40 px-4 py-2.5 text-xs shadow-xl">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/20 text-rose-300">
                <Zap className="h-3.5 w-3.5" />
              </span>
              <span className="text-slate-100">
                Blast Radius for{' '}
                <strong className="font-mono text-rose-300">
                  {getBaseName(blastRadius.originPath)}
                </strong>
                :{' '}
                <strong className="font-mono">{blastRadius.totalImpacted}</strong>{' '}
                {blastRadius.totalImpacted === 1 ? 'file' : 'files'} impacted (
                <span className="font-mono">{blastRadius.percentImpacted}%</span> of scanned repo)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
              <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-rose-200">
                Direct: {blastRadius.hop1}
              </span>
              <span className="rounded-full border border-orange-500/40 bg-orange-500/15 px-2 py-0.5 text-orange-200">
                2nd Hop: {blastRadius.hop2}
              </span>
              <span className="rounded-full border border-yellow-500/40 bg-yellow-500/15 px-2 py-0.5 text-yellow-200">
                3rd+ Hop: {blastRadius.hop3Plus}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSimulationOrigin(null)}
              className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-400"
            >
              Exit Simulation
            </button>
          </div>
        )}

        {!error && !blastRadius && !tourActive && (repoData.wasCapped || repoData.isTruncatedByGitHub) && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-950/75 px-3.5 py-1.5 text-[11px] text-amber-100 backdrop-blur-md">
            <Info className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>
              {repoData.wasCapped
                ? `Showing top ${repoData.capLimit} largest source files out of ${repoData.totalSourceFiles.toLocaleString()} for smooth 3D rendering.`
                : 'GitHub truncated this very large repository tree; displaying available files.'}
            </span>
          </div>
        )}

        {!error && activityLoading && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full glass-panel px-3 py-1 text-[11px] text-emerald-200">
            <Loader2 className="h-3 w-3 animate-spin text-emerald-400" />
            Loading recent Git commit activity…
          </div>
        )}
      </div>

      {/* Loading Overlay Pill */}
      {loading && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-black/20 backdrop-blur-[2px]">
          <div className="flex items-center gap-3 rounded-2xl glass-panel px-5 py-3 text-sm font-medium text-slate-100">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
            Scanning repository tree &amp; constructing skyline…
          </div>
        </div>
      )}

      {/* Phase 8B: One-Click First-Impression Quick-Start Pill */}
      {showQuickStart && !loading && !tourActive && !showInspector && !blastRadius && !shortestPath && (
        <div className="pointer-events-auto fixed bottom-[76px] left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-2xl glass-panel px-2.5 py-2 shadow-2xl">
          <button
            type="button"
            onClick={handleQuickSimulateBlastRadius}
            className="flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:border-rose-400/60 hover:bg-rose-500/25"
          >
            <Zap className="h-3.5 w-3.5 text-rose-400" />
            Simulate Blast Radius
          </button>
          <button
            type="button"
            onClick={handleStartTour}
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:border-sky-400/60 hover:bg-sky-500/25"
          >
            <Play className="h-3.5 w-3.5 text-sky-400" />
            60s Guided Tour
          </button>
          <button
            type="button"
            onClick={() => void handleSubmitRepo('pmndrs/zustand')}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/60 hover:bg-emerald-500/25"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-400" />
            Explore Live Repo
          </button>
          <button
            type="button"
            onClick={() => setShowQuickStart(false)}
            className="ml-0.5 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Dismiss quick start"
            title="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Phase 6: Guided Tour Overlay Card */}
      {tourActive && (
        <TourOverlay
          stops={tourStops}
          currentIndex={tourIndex}
          autoPlay={tourAutoPlay}
          onPrev={handleTourPrev}
          onNext={handleTourNext}
          onToggleAutoPlay={() => setTourAutoPlay((prev) => !prev)}
          onExit={exitTour}
        />
      )}

      {/* Phase 5: Floating Shortest Path Breadcrumb Bar */}
      {shortestPath && !tourActive && (
        <div
          className={`pointer-events-auto fixed bottom-[68px] z-20 flex flex-wrap items-center gap-2 rounded-2xl glass-panel border-emerald-400/40 px-3.5 py-2 text-xs shadow-xl ${
            showInspector
              ? 'right-[420px] hidden max-w-[calc(100vw-736px)] lg:flex'
              : 'right-4 hidden max-w-[calc(100vw-320px)] sm:flex'
          }`}
        >
          <span className="flex items-center gap-1 font-semibold text-emerald-300">
            <Route className="h-3.5 w-3.5" />
            {shortestPath.direction === 'reverse' ? 'Reverse Chain' : 'Import Path'}
          </span>

          <div className="flex flex-wrap items-center gap-1">
            {shortestPath.path.map((nodePath, idx) => (
              <span key={`${nodePath}-${idx}`} className="flex items-center gap-1">
                {idx > 0 && <ArrowRight className="h-3 w-3 text-emerald-400/80" />}
                <button
                  type="button"
                  onClick={() => handleSelectPath(nodePath)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-100 transition hover:border-emerald-400/60 hover:bg-emerald-500/25"
                  title={nodePath}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/30 text-[9px] font-bold">
                    {idx + 1}
                  </span>
                  {getBaseName(nodePath)}
                </button>
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShortestPath(null)}
            className="ml-1 rounded-lg border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-medium text-slate-200 transition hover:bg-white/15"
          >
            Clear Path
          </button>
        </div>
      )}

      {/* Bottom-left Dynamic Legend & Stats */}
      <Legend layout={layout} graph={graph} activity={activity} colorMode={colorMode} />

      {/* Bottom HUD Controls */}
      <div
        className={`pointer-events-auto fixed bottom-4 z-20 flex flex-wrap items-center justify-end gap-2 transition-all ${
          showInspector
            ? 'right-[420px] hidden max-w-[calc(100vw-736px)] lg:flex'
            : 'right-4 hidden max-w-[calc(100vw-320px)] sm:flex'
        }`}
      >
        <div className="flex items-center rounded-xl glass-panel p-1 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => handleSelectColorMode('language')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 transition ${
              colorMode === 'language'
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Color buildings by GitHub Linguist language"
          >
            <Palette className="h-3 w-3" />
            Language
          </button>
          <button
            type="button"
            onClick={() => handleSelectColorMode('risk')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 transition ${
              colorMode === 'risk'
                ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Risk Heatmap: incoming dependents × 3 + log(size)"
          >
            <Flame className="h-3 w-3" />
            Risk
          </button>
          <button
            type="button"
            onClick={() => handleSelectColorMode('districts')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 transition ${
              colorMode === 'districts'
                ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Color each neighborhood district distinctly"
          >
            <Layers className="h-3 w-3" />
            Districts
          </button>
          <button
            type="button"
            onClick={() => handleSelectColorMode('activity')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 transition ${
              colorMode === 'activity'
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Highlight recently modified files from Git commit activity"
          >
            <Activity className="h-3 w-3" />
            Activity
          </button>
        </div>

        {scanProgress.status === 'scanning' ? (
          <div className="flex items-center gap-2 rounded-xl glass-panel px-3 py-2 text-[11px] text-sky-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
            <span className="font-mono">
              {scanProgress.completed}/{scanProgress.total}
            </span>
            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-sky-400 transition-all duration-150"
                style={{ width: `${scanPercent}%` }}
              />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void runDependencyScan(repoData)}
            className="flex items-center gap-1.5 rounded-xl glass-panel px-2.5 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-white"
            title={
              repoData.meta.isDemo
                ? 'Demo dependency graph is built offline'
                : `Scan top ${scannableCount} source files for imports & blast radius`
            }
          >
            <Radar
              className={`h-3.5 w-3.5 ${
                graph.edges.length > 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <span className="font-mono text-[11px]">
              {graph.scannedCount > 0 ? `${graph.edges.length} links` : 'Scan'}
            </span>
          </button>
        )}

        <div className="flex items-center rounded-xl glass-panel p-1 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setArcViewMode('focus')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 transition ${
              arcViewMode === 'focus'
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Show dependency arcs for the selected building"
          >
            <Crosshair className="h-3 w-3" />
            <span className="hidden xl:inline">Focus</span>
          </button>
          <button
            type="button"
            onClick={() => setArcViewMode('all')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 transition ${
              arcViewMode === 'all'
                ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Show low-opacity city-wide dependency roads"
          >
            <Network className="h-3 w-3" />
            <span className="hidden xl:inline">All Roads</span>
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-xl glass-panel p-1">
          <button
            type="button"
            onClick={() => setShowLabels((prev) => !prev)}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              showLabels
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
            }`}
            title={showLabels ? 'Hide district labels' : 'Show district labels'}
            aria-label="Toggle district labels"
          >
            <Tag className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAutoOrbit((prev) => !prev)}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              autoOrbit
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
            title={autoOrbit ? 'Stop Auto-Orbit' : 'Gentle Auto-Orbit turntable'}
            aria-label="Toggle auto-orbit"
          >
            <Orbit className={`h-3.5 w-3.5 ${autoOrbit ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setSnapshotNonce((n) => n + 1)}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="Download Snapshot PNG"
            aria-label="Download snapshot PNG"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="Reset camera overview (R)"
            aria-label="Reset camera"
          >
            <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
          </button>
        </div>
      </div>

      {/* Right-side File Inspector Drawer (hidden while Tour is active so focus stays on 3D city) */}
      <FileInspector
        building={showInspector ? selectedBuilding : null}
        allFiles={repoData.files}
        repoMeta={repoData.meta}
        repoKey={repoKey}
        geminiKey={geminiKey}
        knownPaths={knownPaths}
        graph={graph}
        activity={activity}
        isSimulatingImpact={Boolean(selectedBuilding && simulationOrigin === selectedBuilding.id)}
        isTracingPath={Boolean(shortestPath)}
        traceError={traceError}
        onClose={() => {
          setSelectedId(null)
          clearPhase5Modes()
        }}
        onSelectPath={handleSelectPath}
        onFocusBuilding={(b) => {
          setAutoOrbit(false)
          setFocusTarget({ kind: 'building', building: b, nonce: Date.now() })
        }}
        onToggleImpactSimulation={handleToggleImpactSimulation}
        onTracePathTo={handleTracePathTo}
        onClearTracePath={() => {
          setShortestPath(null)
          setTraceError(null)
        }}
        onOpenSettings={() => setSettingsOpenSignal((n) => n + 1)}
        onFileAnalyzed={handleFileAnalyzed}
      />

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        files={repoData.files}
        districts={layout.districts}
        graph={graph}
        onClose={() => setPaletteOpen(false)}
        onSelectFile={handleSelectPath}
        onSelectDistrict={handleSelectDistrict}
      />

      {/* Repo Architecture Report Modal */}
      <RepoInsightsModal
        open={insightsOpen}
        repoMeta={repoData.meta}
        report={repoReport}
        activity={activity}
        onClose={() => setInsightsOpen(false)}
        onSelectFile={handleSelectPath}
      />

      {/* Hover Tooltip */}
      <HoverTooltip hover={hover} />
    </div>
  )
}

export default App
