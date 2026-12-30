import type {
  DependencyEdge,
  DependencyGraph,
  ExportKind,
  ExportSymbol,
  ParsedFileAnalysis,
  RepoFile,
  RepoMeta,
} from '../types/repo'
import { fetchFileContent } from './fileContent'
import { getAllDemoSources } from '../data/demoRepo'

export const SCAN_BATCH_SIZE = 8
export const MAX_SCAN_FILES = 60

const CODE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
])

const RESOLVE_CANDIDATE_EXTS = [
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mts',
  '.cts',
  '.mjs',
  '.cjs',
  '/index.ts',
  '/index.tsx',
  '/index.js',
  '/index.jsx',
]

export function isScannableCodeFile(file: RepoFile): boolean {
  return CODE_EXTENSIONS.has(file.extension)
}

export function getScannableFiles(files: RepoFile[], limit = MAX_SCAN_FILES): RepoFile[] {
  const codeFiles = files.filter(isScannableCodeFile)
  // Prioritize entrypoints & larger core files first (capping at top 60)
  return [...codeFiles]
    .sort((a, b) => {
      const aEntry = /(^|\/)(index|main|app|router|store)\.(ts|tsx|js|jsx)$/i.test(a.path) ? 1 : 0
      const bEntry = /(^|\/)(index|main|app|router|store)\.(ts|tsx|js|jsx)$/i.test(b.path) ? 1 : 0
      if (aEntry !== bEntry) return bEntry - aEntry
      return b.size - a.size
    })
    .slice(0, limit)
}

export function countLinesOfCode(content: string): { loc: number; totalLines: number } {
  if (!content) return { loc: 0, totalLines: 0 }
  const lines = content.split(/\r?\n/)
  const totalLines = lines.length
  let loc = 0
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed === '*' || trimmed.startsWith('*/')) {
      continue
    }
    loc += 1
  }
  return { loc, totalLines }
}

/**
 * Normalizes POSIX relative path segments (`.` and `..`) without Node's `path` module.
 */
function normalizePosixPath(baseFile: string, relativeSpecifier: string): string {
  const baseParts = baseFile.split('/')
  baseParts.pop() // drop filename
  const relParts = relativeSpecifier.split('/')

  const stack = [...baseParts]
  for (const segment of relParts) {
    if (!segment || segment === '.') continue
    if (segment === '..') {
      if (stack.length > 0) stack.pop()
    } else {
      stack.push(segment)
    }
  }
  return stack.join('/')
}

export function resolveRelativeImport(
  fromPath: string,
  specifier: string,
  knownPaths: Set<string>,
): string | null {
  const cleanSpec = specifier.split('?')[0].split('#')[0]
  if (!cleanSpec.startsWith('./') && !cleanSpec.startsWith('../')) {
    return null
  }

  const normalized = normalizePosixPath(fromPath, cleanSpec)

  // 1. Exact match
  if (knownPaths.has(normalized)) return normalized

  // 2. Append standard extensions and index files
  for (const suffix of RESOLVE_CANDIDATE_EXTS) {
    const candidate = `${normalized}${suffix}`
    if (knownPaths.has(candidate)) return candidate
  }

  // 3. Handle ESM TypeScript imports ending in .js/.mjs/.cjs mapped to .ts/.tsx
  if (/\.(m|c)?js$/i.test(normalized)) {
    const stripped = normalized.replace(/\.(m|c)?js$/i, '')
    for (const suffix of ['.ts', '.tsx', '.mts', '.cts']) {
      const candidate = `${stripped}${suffix}`
      if (knownPaths.has(candidate)) return candidate
    }
  }

  return null
}

function extractPackageName(specifier: string): string | null {
  const cleaned = specifier.trim()
  if (!cleaned || cleaned.startsWith('.') || cleaned.startsWith('/')) return null
  // Ignore common TS path aliases like @/ or ~/
  if (cleaned.startsWith('@/') || cleaned.startsWith('~/')) return null
  if (cleaned.startsWith('node:')) return cleaned
  if (cleaned.startsWith('@')) {
    const parts = cleaned.split('/')
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : cleaned
  }
  return cleaned.split('/')[0] ?? null
}

function stripCommentsForParsing(code: string): string {
  // Replace block and line comments safely while keeping string literals intact
  return code.replace(
    /("([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`([^`\\]|\\.)*`)|\/\*[\s\S]*?\*\/|\/\/.*$/gm,
    (match, str) => (str ? match : ' '),
  )
}

export function extractRawSpecifiers(content: string): string[] {
  const cleaned = stripCommentsForParsing(content)
  const specifiers = new Set<string>()

  // 1a. ES import/export ... from '...' (safe character class prevents crossing statements/strings)
  const fromRe =
    /\b(?:import|export)\s+(?:type\s+)?[A-Za-z0-9_$*,\s{}]+?\s+from\s+['"]([^'"]+)['"]/g
  let match: RegExpExecArray | null
  while ((match = fromRe.exec(cleaned)) !== null) {
    const spec = match[1]?.trim()
    if (spec) specifiers.add(spec)
  }

  // 1b. Side-effect import '...'
  const sideEffectRe = /\bimport\s+['"]([^'"]+)['"]/g
  while ((match = sideEffectRe.exec(cleaned)) !== null) {
    const spec = match[1]?.trim()
    if (spec) specifiers.add(spec)
  }

  // 2. Dynamic import('...')
  const dynamicRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  while ((match = dynamicRe.exec(cleaned)) !== null) {
    const spec = match[1]?.trim()
    if (spec) specifiers.add(spec)
  }

  // 3. CommonJS require('...')
  const requireRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  while ((match = requireRe.exec(cleaned)) !== null) {
    const spec = match[1]?.trim()
    if (spec) specifiers.add(spec)
  }

  return Array.from(specifiers)
}

export function extractExports(content: string): ExportSymbol[] {
  const cleaned = stripCommentsForParsing(content)
  const found = new Map<string, ExportSymbol>()

  const add = (name: string, kind: ExportKind) => {
    const key = `${kind}:${name}`
    if (!found.has(key)) found.set(key, { name, kind })
  }

  // export default function/class Name or export default expr
  const defaultNamedRe = /\bexport\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Za-z_$][\w$]*)/g
  let m: RegExpExecArray | null
  while ((m = defaultNamedRe.exec(cleaned)) !== null) {
    add(m[1], 'default')
  }
  if (/\bexport\s+default\b/.test(cleaned) && !Array.from(found.values()).some((s) => s.kind === 'default')) {
    add('default', 'default')
  }

  const patterns: Array<{ re: RegExp; kind: ExportKind }> = [
    { re: /\bexport\s+(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/g, kind: 'function' },
    { re: /\bexport\s+(?:declare\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g, kind: 'const' },
    { re: /\bexport\s+(?:declare\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/g, kind: 'class' },
    { re: /\bexport\s+(?:declare\s+)?interface\s+([A-Za-z_$][\w$]*)/g, kind: 'interface' },
    { re: /\bexport\s+(?:declare\s+)?type\s+([A-Za-z_$][\w$]*)\s*(?:=|<)/g, kind: 'type' },
    { re: /\bexport\s+(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)/g, kind: 'enum' },
  ]

  for (const { re, kind } of patterns) {
    while ((m = re.exec(cleaned)) !== null) {
      if (m[1]) add(m[1], kind)
    }
  }

  return Array.from(found.values()).slice(0, 24)
}

export function parseFileContent(
  path: string,
  content: string,
  knownPaths: Set<string>,
): ParsedFileAnalysis {
  const { loc, totalLines } = countLinesOfCode(content)
  const rawSpecifiers = extractRawSpecifiers(content)

  const resolvedImports = new Set<string>()
  const externalPackages = new Set<string>()

  for (const spec of rawSpecifiers) {
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const target = resolveRelativeImport(path, spec, knownPaths)
      if (target && target !== path) {
        resolvedImports.add(target)
      }
    } else {
      const pkg = extractPackageName(spec)
      if (pkg) externalPackages.add(pkg)
    }
  }

  return {
    path,
    loc,
    totalLines,
    imports: Array.from(resolvedImports).sort(),
    externalPackages: Array.from(externalPackages).sort(),
    exports: extractExports(content),
  }
}

export function createEmptyDependencyGraph(scannableTotal = 0): DependencyGraph {
  return {
    imports: {},
    importedBy: {},
    analyses: {},
    edges: [],
    scannedCount: 0,
    scannableTotal,
  }
}

export function assembleDependencyGraph(
  analyses: Record<string, ParsedFileAnalysis>,
  scannableTotal: number,
): DependencyGraph {
  const imports: Record<string, string[]> = {}
  const importedBy: Record<string, string[]> = {}
  const edgeKeys = new Set<string>()
  const edges: DependencyEdge[] = []

  const addUnique = (map: Record<string, string[]>, key: string, value: string) => {
    const arr = map[key]
    if (!arr) {
      map[key] = [value]
    } else if (!arr.includes(value)) {
      arr.push(value)
    }
  }

  for (const analysis of Object.values(analyses)) {
    const from = analysis.path
    imports[from] = analysis.imports
    if (!importedBy[from]) importedBy[from] = []

    for (const to of analysis.imports) {
      addUnique(importedBy, to, from)
      const edgeKey = `${from}->${to}`
      if (!edgeKeys.has(edgeKey)) {
        edgeKeys.add(edgeKey)
        edges.push({ from, to })
      }
    }
  }

  for (const key of Object.keys(importedBy)) {
    importedBy[key].sort()
  }

  return {
    imports,
    importedBy,
    analyses,
    edges,
    scannedCount: Object.keys(analyses).length,
    scannableTotal,
  }
}

export function buildDemoDependencyGraph(files: RepoFile[]): DependencyGraph {
  const knownPaths = new Set(files.map((f) => f.path))
  const sources = getAllDemoSources()
  const analyses: Record<string, ParsedFileAnalysis> = {}

  for (const file of files) {
    const content = sources[file.path]
    if (!content) continue
    analyses[file.path] = parseFileContent(file.path, content, knownPaths)
  }

  return assembleDependencyGraph(analyses, files.filter(isScannableCodeFile).length)
}

/**
 * Lightweight Blast Radius Scanner: fetches up to top 60 source files in parallel batches of 8
 * directly from raw.githubusercontent.com and builds the outgoing/incoming dependency graph.
 */
export async function scanRepositoryDependencies(
  meta: RepoMeta,
  files: RepoFile[],
  options: {
    onProgress?: (completed: number, total: number, partial: DependencyGraph) => void
    signal?: AbortSignal
    limit?: number
  } = {},
): Promise<DependencyGraph> {
  if (meta.isDemo) {
    return buildDemoDependencyGraph(files)
  }

  const limit = options.limit ?? MAX_SCAN_FILES
  const targets = getScannableFiles(files, limit)
  const knownPaths = new Set(files.map((f) => f.path))
  const analyses: Record<string, ParsedFileAnalysis> = {}

  let completed = 0
  const total = targets.length

  for (let i = 0; i < total; i += SCAN_BATCH_SIZE) {
    if (options.signal?.aborted) break

    const batch = targets.slice(i, i + SCAN_BATCH_SIZE)
    await Promise.all(
      batch.map(async (file) => {
        try {
          const content = await fetchFileContent(meta, file.path, options.signal)
          analyses[file.path] = parseFileContent(file.path, content, knownPaths)
        } catch {
          // Skip unreadable/aborted files without halting the whole scan
        } finally {
          completed += 1
        }
      }),
    )

    if (!options.signal?.aborted && options.onProgress) {
      options.onProgress(completed, total, assembleDependencyGraph(analyses, total))
    }
  }

  return assembleDependencyGraph(analyses, total)
}
