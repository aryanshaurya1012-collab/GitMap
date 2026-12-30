import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Building2,
  Check,
  KeyRound,
  Loader2,
  Search,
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
  onInputChange: (value: string) => void
  onSubmitRepo: (repoInput: string) => void
  onSelectDemo: () => void
  onSaveToken: (token: string) => void
}

export function TopBar({
  activeRepo,
  inputValue,
  loading,
  token,
  onInputChange,
  onSubmitRepo,
  onSelectDemo,
  onSaveToken,
}: TopBarProps) {
  const [tokenOpen, setTokenOpen] = useState(false)
  const [draftToken, setDraftToken] = useState(token)
  const [justSaved, setJustSaved] = useState(false)
  const popoverRef = useRef<HTMLDivElement | null>(null)

  const toggleTokenPopover = () => {
    setTokenOpen((prev) => {
      const next = !prev
      if (next) setDraftToken(token)
      return next
    })
  }

  useEffect(() => {
    if (!tokenOpen) return
    const handleOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setTokenOpen(false)
      }
    }
    window.addEventListener('mousedown', handleOutside)
    return () => window.removeEventListener('mousedown', handleOutside)
  }, [tokenOpen])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || loading) return
    onSubmitRepo(inputValue)
  }

  const handleSaveToken = (e: FormEvent) => {
    e.preventDefault()
    onSaveToken(draftToken)
    setJustSaved(true)
    window.setTimeout(() => setJustSaved(false), 1400)
  }

  const handleClearToken = () => {
    setDraftToken('')
    onSaveToken('')
  }

  const hasToken = token.trim().length > 0

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col items-center gap-2 px-4 pt-3.5">
      <div className="pointer-events-auto flex w-full max-w-[1160px] flex-wrap items-center gap-2.5 rounded-2xl glass-panel px-3.5 py-2.5">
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
              3D Codebase City
            </span>
          </div>
        </div>

        {/* Divider */}
        <div className="hidden h-6 w-px bg-white/10 md:block" />

        {/* Repo Input Form */}
        <form onSubmit={handleSubmit} className="flex min-w-[210px] flex-1 items-center gap-2">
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
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-sm shadow-sky-500/30 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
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
        <div className="hidden items-center gap-1.5 lg:flex">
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

        {/* Active Repo Star Pill */}
        <div className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300 xl:flex">
          <Star className="h-3 w-3 text-amber-400" />
          <span className="font-mono">{formatCompactNumber(activeRepo.stars)}</span>
        </div>

        {/* Token Settings Popover */}
        <div ref={popoverRef} className="relative shrink-0">
          <button
            type="button"
            onClick={toggleTokenPopover}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              hasToken
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/20'
                : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
            title="Configure GitHub Personal Access Token"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{hasToken ? 'Token Set' : 'Token'}</span>
          </button>

          {tokenOpen && (
            <form
              onSubmit={handleSaveToken}
              className="absolute right-0 top-[calc(100%+10px)] z-50 w-[310px] rounded-2xl glass-panel p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-100">GitHub API Token</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    hasToken
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {hasToken ? '5,000 req/hr' : '60 req/hr'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                Optional fine-grained or classic PAT stored locally in your browser via{' '}
                <code className="font-mono text-slate-300">localStorage</code>. Sent only to{' '}
                <code className="font-mono text-slate-300">api.github.com</code>.
              </p>
              <input
                type="password"
                value={draftToken}
                onChange={(e) => setDraftToken(e.target.value)}
                placeholder="ghp_... or github_pat_..."
                className="mt-3 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-400/60"
              />
              <div className="mt-3 flex items-center justify-between gap-2">
                {hasToken ? (
                  <button
                    type="button"
                    onClick={handleClearToken}
                    className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-rose-300 transition hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  {justSaved ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    'Save Token'
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Mobile / tablet quick chips */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 lg:hidden">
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
