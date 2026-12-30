import type {
  DependencyGraph,
  DistrictNode,
  FileInsights,
  GeminiExplanation,
  LanguageBreakdownItem,
  ParsedFileAnalysis,
  RankedRiskFile,
  RepoFile,
  RepoInsightReport,
  RiskLevel,
} from '../types/repo'
import { formatBytes } from './format'

export const GEMINI_KEY_STORAGE_KEY = 'gitmap:gemini-api-key'

const MAX_GEMINI_CODE_CHARS = 8000

const geminiCache = new Map<string, GeminiExplanation>()

/** Curated distinct cohesive colors for the "Districts" view mode */
export const DISTRICT_PALETTE: readonly string[] = [
  '#38bdf8', // sky
  '#a78bfa', // violet
  '#34d399', // emerald
  '#fb923c', // orange
  '#f472b6', // pink
  '#facc15', // amber-yellow
  '#22d3ee', // cyan
  '#818cf8', // indigo
  '#4ade80', // green
  '#fb7185', // rose
  '#60a5fa', // blue
  '#c084fc', // purple
]

export function getSavedGeminiKey(): string {
  try {
    return window.localStorage.getItem(GEMINI_KEY_STORAGE_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function saveGeminiKey(key: string): void {
  try {
    const trimmed = key.trim()
    if (trimmed) {
      window.localStorage.setItem(GEMINI_KEY_STORAGE_KEY, trimmed)
    } else {
      window.localStorage.removeItem(GEMINI_KEY_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Composite risk formula: incoming dependents * 3 + log10(size bytes).
 * Surfaces "God files" and tightly coupled architectural bottlenecks.
 */
export function computeFileRiskScore(file: RepoFile, incomingCount: number): number {
  const sizeComponent = Math.log10(Math.max(100, file.size))
  return Number((incomingCount * 3 + sizeComponent).toFixed(2))
}

export function classifyRiskLevel(
  incomingCount: number,
  loc: number | null,
  size: number,
): RiskLevel {
  const effectiveLoc = loc ?? Math.round(size / 38)
  if (incomingCount >= 4 || (incomingCount >= 2 && effectiveLoc >= 180) || effectiveLoc >= 500) {
    return 'High'
  }
  if (incomingCount >= 2 || effectiveLoc >= 140) {
    return 'Medium'
  }
  return 'Low'
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t))
  const a = parseInt(hexA.slice(1), 16)
  const b = parseInt(hexB.slice(1), 16)
  const ar = (a >> 16) & 0xff
  const ag = (a >> 8) & 0xff
  const ab = a & 0xff
  const br = (b >> 16) & 0xff
  const bg = (b >> 8) & 0xff
  const bb = b & 0xff
  const rr = Math.round(ar + (br - ar) * clamped)
  const rg = Math.round(ag + (bg - ag) * clamped)
  const rb = Math.round(ab + (bb - ab) * clamped)
  return `#${((1 << 24) + (rr << 16) + (rg << 8) + rb).toString(16).slice(1)}`
}

/**
 * Cool-to-hot risk color ramp: slate/teal (0) -> amber (0.55) -> crimson (1.0).
 */
export function riskScoreToColor(normalized: number): string {
  const t = Math.max(0, Math.min(1, normalized))
  if (t < 0.5) {
    return lerpHex('#0d9488', '#f59e0b', t / 0.5)
  }
  return lerpHex('#f59e0b', '#ef4444', (t - 0.5) / 0.5)
}

export function buildDistrictColorMap(districts: DistrictNode[]): Map<string, string> {
  const map = new Map<string, string>()
  districts.forEach((d, idx) => {
    map.set(d.name, DISTRICT_PALETTE[idx % DISTRICT_PALETTE.length])
  })
  return map
}

export function classifyFileRole(file: RepoFile, analysis: ParsedFileAnalysis | null): string {
  const lowerPath = file.path.toLowerCase()
  const lowerName = file.name.toLowerCase()

  if (/\.(spec|test)\.(ts|tsx|js|jsx)$/i.test(lowerName) || lowerPath.includes('/tests/')) {
    return 'Test Suite'
  }
  if (file.category === 'markdown') return 'Docs'
  if (file.category === 'styles') return 'Styles'
  if (
    lowerName.endsWith('.prisma') ||
    lowerName.endsWith('.sql') ||
    lowerPath.includes('/migrations/')
  ) {
    return 'Database / Schema'
  }
  if (
    file.category === 'config' ||
    lowerName.includes('config') ||
    lowerName === 'dockerfile' ||
    lowerName === 'makefile'
  ) {
    return 'Config'
  }
  if (/(^|\/)(hooks\/|use[A-Z])/.test(file.path) || lowerPath.includes('/state/') || lowerPath.includes('store')) {
    return 'State / Hook'
  }
  if (
    lowerPath.includes('/api') ||
    lowerPath.includes('client') ||
    lowerPath.includes('webhook') ||
    lowerPath.includes('socket') ||
    lowerPath.includes('proxy')
  ) {
    return 'API / Network'
  }
  if (
    lowerPath.includes('/server/') ||
    lowerPath.includes('/middleware/') ||
    lowerPath.includes('/services/') ||
    lowerPath.includes('router')
  ) {
    return 'Server / Service'
  }
  if (file.extension === '.tsx' || file.extension === '.jsx') {
    return 'React Component'
  }
  if (lowerPath.includes('/types/') || lowerName.endsWith('.d.ts')) {
    return 'Type Definitions'
  }
  if (lowerPath.includes('/scripts/') || lowerPath.includes('/jobs/') || file.extension === '.sh') {
    return 'Script / Worker'
  }
  if (file.category === 'systems' || file.category === 'python') {
    return 'Backend / Worker'
  }
  if (
    lowerPath.includes('/lib/') ||
    lowerPath.includes('/utils/') ||
    (analysis && analysis.exports.length >= 2)
  ) {
    return 'Core Library'
  }
  return 'Source Module'
}

export function buildFileInsights(
  file: RepoFile,
  analysis: ParsedFileAnalysis | null,
  incomingCount: number,
  outgoingCount: number,
): FileInsights {
  const role = classifyFileRole(file, analysis)
  const riskScore = computeFileRiskScore(file, incomingCount)
  const riskLevel = classifyRiskLevel(incomingCount, analysis?.loc ?? null, file.size)

  const bullets: string[] = []

  // Bullet 1: Exports & footprint
  const exportCount = analysis?.exports.length ?? 0
  if (exportCount > 0) {
    const sample = analysis!.exports
      .slice(0, 3)
      .map((s) => s.name)
      .join(', ')
    const extra = exportCount > 3 ? ` (+${exportCount - 3} more)` : ''
    bullets.push(`Exports ${exportCount} symbol${exportCount === 1 ? '' : 's'}: ${sample}${extra}.`)
  } else if (analysis) {
    bullets.push(`Contains ${analysis.loc.toLocaleString()} LOC (${formatBytes(file.size)}) with no named ES exports detected.`)
  } else {
    bullets.push(`Classified as ${role} (${formatBytes(file.size)}) in the ${file.district === 'root' ? 'root' : `${file.district}/`} district.`)
  }

  // Bullet 2: Coupling / Blast Radius position
  if (incomingCount >= 4) {
    bullets.push(
      `Core hub module — ${incomingCount} scanned files depend on it. Changes carry wide blast radius.`,
    )
  } else if (incomingCount >= 1) {
    bullets.push(
      `Imported by ${incomingCount} file${incomingCount === 1 ? '' : 's'} across the scanned graph.`,
    )
  } else {
    bullets.push('Leaf or entry module — no other scanned files import this file.')
  }

  // Bullet 3: Dependencies & external packages
  const pkgCount = analysis?.externalPackages.length ?? 0
  if (outgoingCount > 0 || pkgCount > 0) {
    const parts: string[] = []
    if (outgoingCount > 0) {
      parts.push(`${outgoingCount} internal module${outgoingCount === 1 ? '' : 's'}`)
    }
    if (pkgCount > 0) {
      parts.push(`${pkgCount} external package${pkgCount === 1 ? '' : 's'}`)
    }
    bullets.push(`Depends on ${parts.join(' and ')}.`)
  } else {
    bullets.push('Self-contained module with zero resolved internal or package imports.')
  }

  return { role, riskLevel, riskScore, bullets }
}

export function buildRepoReport(
  files: RepoFile[],
  graph: DependencyGraph,
  districts: DistrictNode[],
): RepoInsightReport {
  const ranked: RankedRiskFile[] = files.map((file) => {
    const incomingCount = graph.importedBy[file.path]?.length ?? 0
    const outgoingCount = graph.imports[file.path]?.length ?? 0
    const loc = graph.analyses[file.path]?.loc ?? null
    return {
      file,
      incomingCount,
      outgoingCount,
      loc,
      riskScore: computeFileRiskScore(file, incomingCount),
      riskLevel: classifyRiskLevel(incomingCount, loc, file.size),
    }
  })

  ranked.sort(
    (a, b) =>
      b.riskScore - a.riskScore ||
      b.incomingCount - a.incomingCount ||
      b.file.size - a.file.size,
  )

  const mostImportedCandidate = [...ranked].sort(
    (a, b) => b.incomingCount - a.incomingCount || b.file.size - a.file.size,
  )[0]

  const langCounts = new Map<string, { label: string; color: string; count: number }>()
  for (const f of files) {
    const existing = langCounts.get(f.languageLabel)
    if (existing) {
      existing.count += 1
    } else {
      langCounts.set(f.languageLabel, {
        label: f.languageLabel,
        color: f.color,
        count: 1,
      })
    }
  }

  const total = Math.max(1, files.length)
  const languageBreakdown: LanguageBreakdownItem[] = Array.from(langCounts.values())
    .map((item) => ({
      label: item.label,
      color: item.color,
      count: item.count,
      percent: Math.round((item.count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count)

  return {
    topHubFiles: ranked.slice(0, 5),
    languageBreakdown,
    totalDistricts: districts.length,
    totalEdges: graph.edges.length,
    scannedCount: graph.scannedCount,
    mostImported:
      mostImportedCandidate && mostImportedCandidate.incomingCount > 0
        ? mostImportedCandidate
        : null,
  }
}

export function getCachedGeminiExplanation(repoKey: string, path: string): GeminiExplanation | null {
  return geminiCache.get(`${repoKey}::${path}`) ?? null
}

/**
 * Optional client-side Gemini explanation using the user's own API key from localStorage.
 * Truncates source safely to 8,000 characters.
 */
export async function explainFileWithGemini(
  apiKey: string,
  repoKey: string,
  filePath: string,
  code: string,
): Promise<GeminiExplanation> {
  const cacheKey = `${repoKey}::${filePath}`
  const cached = geminiCache.get(cacheKey)
  if (cached) return cached

  const truncated = code.slice(0, MAX_GEMINI_CODE_CHARS)
  const prompt = [
    `You are a concise senior software architect explaining the file "${filePath}".`,
    'Respond strictly as valid JSON with two string fields:',
    '{"summary": "2-3 crisp plain-English sentences explaining what this file does and its role.", "suggestion": "1 practical refactoring or maintainability suggestion."}',
    'No markdown fences, no extra keys.',
    '',
    'Source code:',
    truncated,
  ].join('\n')

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 320,
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!res.ok) {
    let message = `Gemini request failed (${res.status}).`
    try {
      const errBody = (await res.json()) as { error?: { message?: string } }
      if (errBody?.error?.message) message = errBody.error.message
    } catch {
      // ignore json parse failure
    }
    throw new Error(message)
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? ''
  if (!rawText) {
    throw new Error('Gemini returned an empty response.')
  }

  let parsed: GeminiExplanation
  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
    const obj = JSON.parse(cleaned) as Partial<GeminiExplanation>
    parsed = {
      summary: String(obj.summary || rawText).trim(),
      suggestion: String(obj.suggestion || 'No specific refactoring suggestion provided.').trim(),
    }
  } catch {
    parsed = {
      summary: rawText,
      suggestion: 'Consider reviewing module responsibilities and keeping exports cohesive.',
    }
  }

  geminiCache.set(cacheKey, parsed)
  return parsed
}
