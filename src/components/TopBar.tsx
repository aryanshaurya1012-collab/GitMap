import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  BarChart3,
  Building2,
  Check,
  Loader2,
  Search,
  Settings2,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react'
import type { RepoMeta } from '../types/repo'
import { formatCompactNumber } from '../lib/format'

const QUICK_REPOS = [
  { id: 'pmndrs/zustand', label: 'zustand' },
  { id: 'shadcn-ui/ui', label: 'shadcn-ui' },
  { id: 'trpc/trpc', label: 'trpc' },
] as const

interface TopBarProps {
  activeRepo: RepoMeta
  inputValue: string
  loading: boolean
  token: string
  geminiKey: string
  settingsOpenSignal: number
  onInputChange: (value: string) => void
  onSubmitRepo: (repoInput: string) => void
  onSelectDemo: () => void
  onSaveToken: (token: string) => void
  onSaveGeminiKey: (key: string) => void
  onOpenPalette: () => void
  onOpenInsights: () => void
}

export function TopBar({
  activeRepo,
  inputValue,
  loading,
  token,
  geminiKey,
  settingsOpenSignal,
  onInputChange,
  onSubmitRepo,
  onSelectDemo,
  onSaveToken,
  onSaveGeminiKey,
  onOpenPalette,
  onOpenInsights,
}: TopBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [draftToken, setDraftToken] = useState(token)
  const [draftGeminiKey, setDraftGeminiKey] = useState(geminiKey)
  const [justSaved, setJustSaved] = useState(false)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const lastSignalRef = useRef(settingsOpenSignal)

  useEffect(() => {
    if (settingsOpenSignal !== lastSignalRef.current) {
      lastSignalRef.current = settingsOpenSignal
      setDraftToken(token)
      setDraftGeminiKey(geminiKey)
      setSettingsOpen(true)
    }
  }, [settingsOpenSignal, token, geminiKey])

  const toggleSettingsPopover = () => {
    setSettingsOpen((prev) => {
      const next = !prev
      if (next) {
        setDraftToken(token)
        setDraftGeminiKey(geminiKey)
      }
      return next
    })
  }

  useEffect(() => {
    if (!settingsOpen) return
    const handleOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setSettingsOpen(false)
      }
    }
    window.addEventListener('mousedown', handleOutside)
    return () => window.removeEventListener('mousedown', handleOutside)
  }, [settingsOpen])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || loading) return
    onSubmitRepo(inputValue)
  }

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault()
    onSaveToken(draftToken)
    onSaveGeminiKey(draftGeminiKey)
    setJustSaved(true)
    window.setTimeout(() => setJustSaved(false), 1400)
  }

  const hasToken = token.trim().length > 0
  const hasGemini = geminiKey.trim().length > 0
  const hasAnyKey = hasToken || hasGemini

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col items-center gap-2 px-4 pt-3.5">
      <div className="pointer-events-auto flex w-full max-w-[1260px] flex-wrap items-center gap-2 rounded-2xl glass-panel px-3.5 py-2.5">
        {/* Wordmark */}
        <div className="flex shrink-0 items-center gap-2 pr-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/30 to-indigo-500/30 ring-1 ring-sky-400/40">
            <Building2 className="h-4 w-4 text-sky-300" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-bold tracking-tight text-white">
              Git<span className="text-sky-400">Map</span>
            </span>
            <span className="mt-0.5 hidden text-[10px] font-medium text-slate-400 sm:block">
              3D Codebase Explorer
            </span>
          </div>
        </div>

        <div className="hidden h-6 w-px bg-white/10 md:block" />

        {/* Repo Input Form */}
        <form onSubmit={handleSubmit} className="flex min-w-[190px] flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder="owner/repo or https://github.com/owner/repo"
              className="w-full rounded-xl border border-white/10 bg-slate-950/60 py-1.5 pl-8 pr-3 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-sky-400/60 focus:ring-2 focus:ring-sky-500/20"
              aria-label="GitHub repository URL or owner/repo"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !inputValue.trim()}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm shadow-sky-500/30 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading
              </>
            ) : (
              'Explore'
            )}
          </button>
        </form>

        {/* Quick-try Repo Chips */}
        <div className="hidden items-center gap-1.5 xl:flex">
          <button
            type="button"
            onClick={onSelectDemo}
            disabled={loading}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              activeRepo.isDemo
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                : 'bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            Demo
          </button>
          {QUICK_REPOS.map((repo) => {
            const isActive =
              !activeRepo.isDemo && activeRepo.fullName.toLowerCase() === repo.id.toLowerCase()
            return (
              <button
                key={repo.id}
                type="button"
                onClick={() => onSubmitRepo(repo.id)}
                disabled={loading}
                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] transition ${
                  isActive
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                    : 'bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {repo.label}
              </button>
            )
          })}
        </div>

        {/* Command Palette Trigger */}
        <button
          type="button"
          onClick={onOpenPalette}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-sky-400/40 hover:bg-white/10 hover:text-white"
          title="Search files & districts (Ctrl+K)"
        >
          <Search className="h-3.5 w-3.5 text-sky-400" />
          <kbd className="hidden rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
            Ctrl+K
          </kbd>
        </button>

        {/* Repo Architecture Report Button */}
        <button
          type="button"
          onClick={onOpenInsights}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-200 transition hover:border-amber-400/45 hover:bg-amber-500/20"
          title="Open Repo Architecture Report"
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Insights</span>
        </button>

        {/* Active Repo Star Pill */}
        <div className="hidden items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 2xl:flex">
          <Star className="h-3 w-3 text-amber-400" />
          <span className="font-mono">{formatCompactNumber(activeRepo.stars)}</span>
        </div>

        {/* Settings Popover (GitHub Token + Optional Gemini Key) */}
        <div ref={popoverRef} className="relative shrink-0">
          <button
            type="button"
            onClick={toggleSettingsPopover}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              hasAnyKey
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/20'
                : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
            title="Configure API keys (GitHub PAT & optional Gemini key)"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          {settingsOpen && (
            <form
              onSubmit={handleSaveSettings}
              className="absolute right-0 top-[calc(100%+10px)] z-50 w-[332px] rounded-2xl glass-panel p-4 text-left"
            >
              <h3 className="text-xs font-semibold text-slate-100">API Keys (Stored Locally)</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Saved only in your browser&apos;s <code className="font-mono text-slate-300">localStorage</code>.
              </p>

              {/* GitHub PAT */}
              <div className="mt-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-200">
                    GitHub Personal Access Token
                  </label>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                      hasToken
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {hasToken ? '5,000 req/hr' : '60 req/hr'}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <input
                    type="password"
                    value={draftToken}
                    onChange={(e) => setDraftToken(e.target.value)}
                    placeholder="ghp_... or github_pat_..."
                    className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-400/60"
                  />
                  {draftToken && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftToken('')
                        onSaveToken('')
                      }}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                      title="Clear GitHub token"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Gemini API Key */}
              <div className="mt-3.5 border-t border-white/10 pt-3.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1 text-[11px] font-medium text-slate-200">
                    <Sparkles className="h-3 w-3 text-indigo-300" />
                    Gemini API Key (optional)
                  </label>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                      hasGemini
                        ? 'bg-indigo-500/25 text-indigo-200'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {hasGemini ? 'Enabled' : 'Optional'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] text-slate-500">
                  Powers the &ldquo;Explain with Gemini&rdquo; button in the file Insights tab.
                </p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <input
                    type="password"
                    value={draftGeminiKey}
                    onChange={(e) => setDraftGeminiKey(e.target.value)}
                    placeholder="AIza..."
                    className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-400/60"
                  />
                  {draftGeminiKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftGeminiKey('')
                        onSaveGeminiKey('')
                      }}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                      title="Clear Gemini API key"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  {justSaved ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    'Save Settings'
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Tablet / mobile quick chips */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 xl:hidden">
        <button
          type="button"
          onClick={onSelectDemo}
          disabled={loading}
          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium glass-panel transition ${
            activeRepo.isDemo ? 'text-emerald-300 ring-1 ring-emerald-400/40' : 'text-slate-300'
          }`}
        >
          Demo
        </button>
        {QUICK_REPOS.map((repo) => {
          const isActive =
            !activeRepo.isDemo && activeRepo.fullName.toLowerCase() === repo.id.toLowerCase()
          return (
            <button
              key={repo.id}
              type="button"
              onClick={() => onSubmitRepo(repo.id)}
              disabled={loading}
              className={`rounded-lg px-2.5 py-1 font-mono text-[11px] glass-panel transition ${
                isActive ? 'text-sky-300 ring-1 ring-sky-400/40' : 'text-slate-300'
              }`}
            >
              {repo.label}
            </button>
          )
        })}
      </div>
    </header>
  )
}
