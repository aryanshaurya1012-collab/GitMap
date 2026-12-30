import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Info, KeyRound, RotateCcw, X } from 'lucide-react'
import { DEMO_REPO } from './data/demoRepo'
import { buildCityLayout } from './lib/cityLayout'
import {
  GitHubError,
  fetchGitHubRepo,
  getSavedToken,
  saveToken,
} from './lib/github'
import type { BuildingNode, HoverInfo, RepoData } from './types/repo'
import { CityScene } from './components/CityScene'
import { TopBar } from './components/TopBar'
import { Legend } from './components/Legend'
import { FilePanel } from './components/FilePanel'
import { HoverTooltip } from './components/HoverTooltip'

interface BannerError {
  message: string
  isRateLimit: boolean
}

export function App() {
  const [repoData, setRepoData] = useState<RepoData>(DEMO_REPO)
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<BannerError | null>(null)
  const [token, setToken] = useState<string>(() => getSavedToken())

  const [hover, setHover] = useState<HoverInfo | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusTarget, setFocusTarget] = useState<{ building: BuildingNode; nonce: number } | null>(
    null,
  )
  const [resetNonce, setResetNonce] = useState(0)

  const layout = useMemo(() => buildCityLayout(repoData.files), [repoData.files])

  const selectedBuilding = useMemo(
    () => (selectedId ? layout.buildings.find((b) => b.id === selectedId) ?? null : null),
    [layout.buildings, selectedId],
  )

  const handleSaveToken = useCallback((nextToken: string) => {
    const trimmed = nextToken.trim()
    saveToken(trimmed)
    setToken(trimmed)
  }, [])

  const handleLoadDemo = useCallback(() => {
    setError(null)
    setRepoData(DEMO_REPO)
    setInputValue('')
    setSelectedId(null)
    setHover(null)
    setFocusTarget(null)
    setResetNonce((n) => n + 1)
  }, [])

  const handleSubmitRepo = useCallback(
    async (rawInput: string) => {
      setLoading(true)
      setError(null)
      setHover(null)

      try {
        const fetched = await fetchGitHubRepo(rawInput, token)
        setRepoData(fetched)
        setInputValue(fetched.meta.fullName)
        setSelectedId(null)
        setFocusTarget(null)
        setResetNonce((n) => n + 1)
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
    [token],
  )

  const handleSelectBuilding = useCallback((building: BuildingNode | null) => {
    if (!building) {
      setSelectedId(null)
      return
    }
    setSelectedId(building.id)
    setFocusTarget({ building, nonce: Date.now() })
  }, [])

  const handleResetCamera = useCallback(() => {
    setFocusTarget(null)
    setResetNonce((n) => n + 1)
  }, [])

  // Keyboard shortcut: Escape closes FilePanel, R resets camera
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.key === 'Escape') {
        setSelectedId(null)
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetCamera()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleResetCamera])

  const repoKey = `${repoData.meta.isDemo ? 'demo' : 'gh'}-${repoData.meta.fullName}-${repoData.meta.defaultBranch}`

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090d16] text-slate-100">
      {/* 3D Canvas */}
      <CityScene
        layout={layout}
        repoKey={repoKey}
        hoveredId={hover?.building.id ?? null}
        selectedId={selectedId}
        focusTarget={focusTarget}
        resetNonce={resetNonce}
        onHover={setHover}
        onSelect={handleSelectBuilding}
      />

      {/* Top Glassmorphic Control Bar */}
      <TopBar
        activeRepo={repoData.meta}
        inputValue={inputValue}
        loading={loading}
        token={token}
        onInputChange={setInputValue}
        onSubmitRepo={handleSubmitRepo}
        onSelectDemo={handleLoadDemo}
        onSaveToken={handleSaveToken}
      />

      {/* Contextual Error / Rate-limit Banner & Cap Notices */}
      <div className="pointer-events-none fixed inset-x-0 top-[116px] z-20 flex flex-col items-center gap-2 px-4 lg:top-[76px]">
        {error && (
          <div className="pointer-events-auto flex w-full max-w-[680px] items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/80 px-3.5 py-2.5 text-xs text-rose-100 shadow-lg backdrop-blur-md">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <div className="flex-1 leading-relaxed">
              <p>{error.message}</p>
              {error.isRateLimit && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] text-rose-200/90">
                    <KeyRound className="h-3 w-3" />
                    Click <strong>Token</strong> in the top bar to add a free GitHub PAT
                  </span>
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

        {!error && (repoData.wasCapped || repoData.isTruncatedByGitHub) && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-950/70 px-3.5 py-1.5 text-[11px] text-amber-100 backdrop-blur-md">
            <Info className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>
              {repoData.wasCapped
                ? `Showing top ${repoData.capLimit} largest source files out of ${repoData.totalSourceFiles.toLocaleString()} for smooth 3D rendering.`
                : 'GitHub truncated this very large repository tree; displaying available files.'}
            </span>
          </div>
        )}

        {!error && !repoData.wasCapped && !repoData.isTruncatedByGitHub && repoData.meta.isDemo && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-950/55 px-3 py-1 text-[11px] text-emerald-200 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Offline Demo City — <span className="font-mono text-emerald-100">{repoData.meta.fullName}</span>
            <span className="hidden text-emerald-300/70 sm:inline">
              · Enter any public GitHub repo above
            </span>
          </div>
        )}
      </div>

      {/* Loading Overlay Pill */}
      {loading && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-[#090d16]/30 backdrop-blur-[2px]">
          <div className="flex items-center gap-3 rounded-2xl glass-panel px-5 py-3 text-sm font-medium text-slate-100">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
            Scanning repository tree &amp; constructing skyline…
          </div>
        </div>
      )}

      {/* Bottom-left Legend & Stats */}
      <Legend layout={layout} />

      {/* Reset Camera Button */}
      <button
        type="button"
        onClick={handleResetCamera}
        className={`pointer-events-auto fixed bottom-4 z-20 flex items-center gap-1.5 rounded-xl glass-panel px-3 py-2 text-xs font-medium text-slate-200 transition-all hover:border-sky-400/40 hover:text-white ${
          selectedBuilding ? 'right-[372px] hidden sm:flex' : 'right-4'
        }`}
        title="Reset camera overview (R)"
      >
        <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
        Reset Camera
      </button>

      {/* Right-side File Inspector Panel */}
      <FilePanel
        building={selectedBuilding}
        repoMeta={repoData.meta}
        onClose={() => setSelectedId(null)}
        onFocusBuilding={(b) => setFocusTarget({ building: b, nonce: Date.now() })}
      />

      {/* Hover Tooltip */}
      <HoverTooltip hover={hover} />
    </div>
  )
}

export default App
