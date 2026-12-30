import type { HoverInfo } from '../types/repo'
import { formatBytes } from '../lib/format'

interface HoverTooltipProps {
  hover: HoverInfo | null
}

export function HoverTooltip({ hover }: HoverTooltipProps) {
  if (!hover) return null

  const { building, screenX, screenY } = hover
  const { file, district } = building

  // Keep tooltip safely inside viewport edges
  const tooltipWidth = 280
  const tooltipHeight = 84
  const offset = 16
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720

  const left =
    screenX + offset + tooltipWidth > vw ? Math.max(12, screenX - tooltipWidth - offset) : screenX + offset
  const top =
    screenY + offset + tooltipHeight > vh ? Math.max(12, screenY - tooltipHeight - offset) : screenY + offset

  return (
    <div
      className="pointer-events-none fixed z-40 max-w-[300px] rounded-xl glass-panel px-3 py-2.5 text-xs transition-opacity duration-100"
      style={{ left, top }}
    >
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-sm shadow-sm"
          style={{
            backgroundColor: file.color,
            boxShadow: `0 0 8px ${file.color}`,
          }}
        />
        <span className="truncate font-mono font-medium text-slate-100">{file.name}</span>
      </div>
      <div className="mt-1 truncate font-mono text-[11px] text-slate-400">{file.path}</div>
      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-300">
        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-slate-300">
          {district === 'root' ? 'root' : `${district}/`}
        </span>
        <span className="font-mono text-sky-300">{formatBytes(file.size)}</span>
        <span className="text-slate-400">{file.languageLabel}</span>
      </div>
    </div>
  )
}
