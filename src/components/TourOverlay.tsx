import { useEffect } from 'react'
import { ChevronLeft, ChevronRight, Compass, Pause, Play, X } from 'lucide-react'
import type { TourStop } from '../types/repo'

const AUTO_PLAY_INTERVAL_MS = 5000

interface TourOverlayProps {
  stops: TourStop[]
  currentIndex: number
  autoPlay: boolean
  onPrev: () => void
  onNext: () => void
  onToggleAutoPlay: () => void
  onExit: () => void
}

export function TourOverlay({
  stops,
  currentIndex,
  autoPlay,
  onPrev,
  onNext,
  onToggleAutoPlay,
  onExit,
}: TourOverlayProps) {
  const stop = stops[currentIndex]

  useEffect(() => {
    if (!autoPlay || stops.length <= 1) return
    const timer = window.setTimeout(() => {
      onNext()
    }, AUTO_PLAY_INTERVAL_MS)
    return () => window.clearTimeout(timer)
  }, [autoPlay, currentIndex, stops.length, onNext])

  if (!stop) return null

  return (
    <div className="pointer-events-auto fixed bottom-[76px] left-1/2 z-30 w-[min(540px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl glass-panel border-sky-400/35 shadow-2xl">
      {/* Subtle Auto-Play progress bar */}
      <div className="h-0.5 w-full bg-white/10">
        <div
          key={`${currentIndex}-${autoPlay}`}
          className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
          style={{
            width: `${((currentIndex + 1) / stops.length) * 100}%`,
            transition: autoPlay ? 'width 5s linear' : 'width 240ms ease',
          }}
        />
      </div>

      <div className="p-4">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-200">
                <Compass className="h-3 w-3" />
                {stop.badge}
              </span>
              <span className="font-mono text-[10.5px] text-slate-400">
                {currentIndex + 1} / {stops.length}
              </span>
              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                {stop.metricLabel}
              </span>
            </div>
            <h3 className="mt-1.5 truncate font-mono text-sm font-semibold text-white">
              {stop.title}
            </h3>
            {stop.targetPath && (
              <p className="truncate font-mono text-[10.5px] text-slate-400">{stop.targetPath}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onExit}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Exit tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tailored Explanation */}
        <p className="mt-2 text-xs leading-relaxed text-slate-300">{stop.description}</p>

        {/* Controls */}
        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              disabled={currentIndex === 0}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={onNext}
              className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              {currentIndex === stops.length - 1 ? 'Restart' : 'Next'}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleAutoPlay}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                autoPlay
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {autoPlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {autoPlay ? 'Pause' : 'Auto-Play'}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              Exit
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
