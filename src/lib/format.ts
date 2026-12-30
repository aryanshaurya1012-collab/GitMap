import type { LanguageCategory, LanguagePaletteItem } from '../types/repo'

/**
 * Broad category metadata (used by role classification & fallbacks).
 * Individual file colors & labels use the authentic GitHub Linguist palette below.
 */
export const LANGUAGE_PALETTE: Record<LanguageCategory, LanguagePaletteItem> = {
  typescript: {
    category: 'typescript',
    label: 'TypeScript',
    extensions: '.ts / .tsx',
    color: '#3178c6',
    emissive: '#60a5fa',
  },
  javascript: {
    category: 'javascript',
    label: 'JavaScript',
    extensions: '.js / .jsx',
    color: '#f1e05a',
    emissive: '#fde047',
  },
  styles: {
    category: 'styles',
    label: 'CSS / SCSS',
    extensions: '.css / .scss',
    color: '#c6538c',
    emissive: '#f472b6',
  },
  config: {
    category: 'config',
    label: 'JSON / YAML',
    extensions: '.json / .yml',
    color: '#2ea043',
    emissive: '#4ade80',
  },
  markdown: {
    category: 'markdown',
    label: 'Markdown',
    extensions: '.md / .mdx',
    color: '#8b949e',
    emissive: '#cbd5e1',
  },
  python: {
    category: 'python',
    label: 'Python',
    extensions: '.py',
    color: '#3572A5',
    emissive: '#60a5fa',
  },
  systems: {
    category: 'systems',
    label: 'Rust / Go',
    extensions: '.rs / .go',
    color: '#00ADD8',
    emissive: '#38bdf8',
  },
  other: {
    category: 'other',
    label: 'Other',
    extensions: 'misc',
    color: '#8957e5',
    emissive: '#a78bfa',
  },
}

export const LANGUAGE_LIST: LanguagePaletteItem[] = [
  LANGUAGE_PALETTE.typescript,
  LANGUAGE_PALETTE.javascript,
  LANGUAGE_PALETTE.styles,
  LANGUAGE_PALETTE.config,
  LANGUAGE_PALETTE.markdown,
  LANGUAGE_PALETTE.python,
  LANGUAGE_PALETTE.systems,
  LANGUAGE_PALETTE.other,
]

interface LinguistSpec {
  category: LanguageCategory
  languageLabel: string
  color: string
}

/** Authentic vibrant GitHub Linguist color mapping */
const LINGUIST_BY_EXT: Record<string, LinguistSpec> = {
  '.ts': { category: 'typescript', languageLabel: 'TypeScript', color: '#3178c6' },
  '.mts': { category: 'typescript', languageLabel: 'TypeScript', color: '#3178c6' },
  '.cts': { category: 'typescript', languageLabel: 'TypeScript', color: '#3178c6' },
  '.tsx': { category: 'typescript', languageLabel: 'TSX', color: '#0ea5e9' },
  '.js': { category: 'javascript', languageLabel: 'JavaScript', color: '#f1e05a' },
  '.mjs': { category: 'javascript', languageLabel: 'JavaScript', color: '#f1e05a' },
  '.cjs': { category: 'javascript', languageLabel: 'JavaScript', color: '#f1e05a' },
  '.jsx': { category: 'javascript', languageLabel: 'JSX', color: '#f59e0b' },
  '.py': { category: 'python', languageLabel: 'Python', color: '#3572A5' },
  '.pyi': { category: 'python', languageLabel: 'Python', color: '#3572A5' },
  '.rs': { category: 'systems', languageLabel: 'Rust', color: '#dea584' },
  '.go': { category: 'systems', languageLabel: 'Go', color: '#00ADD8' },
  '.css': { category: 'styles', languageLabel: 'CSS', color: '#c6538c' },
  '.scss': { category: 'styles', languageLabel: 'SCSS', color: '#c6538c' },
  '.sass': { category: 'styles', languageLabel: 'SCSS', color: '#c6538c' },
  '.less': { category: 'styles', languageLabel: 'CSS', color: '#c6538c' },
  '.html': { category: 'other', languageLabel: 'HTML', color: '#e34c26' },
  '.htm': { category: 'other', languageLabel: 'HTML', color: '#e34c26' },
  '.json': { category: 'config', languageLabel: 'JSON', color: '#2ea043' },
  '.jsonc': { category: 'config', languageLabel: 'JSON', color: '#2ea043' },
  '.yml': { category: 'config', languageLabel: 'YAML', color: '#2ea043' },
  '.yaml': { category: 'config', languageLabel: 'YAML', color: '#2ea043' },
  '.toml': { category: 'config', languageLabel: 'TOML', color: '#2ea043' },
  '.env': { category: 'config', languageLabel: 'Config', color: '#2ea043' },
  '.ini': { category: 'config', languageLabel: 'Config', color: '#2ea043' },
  '.conf': { category: 'config', languageLabel: 'Config', color: '#2ea043' },
  '.md': { category: 'markdown', languageLabel: 'Markdown', color: '#8b949e' },
  '.mdx': { category: 'markdown', languageLabel: 'MDX', color: '#8b949e' },
  '.txt': { category: 'markdown', languageLabel: 'Text', color: '#8b949e' },
  '.rst': { category: 'markdown', languageLabel: 'Markdown', color: '#8b949e' },
  '.sh': { category: 'other', languageLabel: 'Shell', color: '#89e051' },
  '.bash': { category: 'other', languageLabel: 'Shell', color: '#89e051' },
  '.zsh': { category: 'other', languageLabel: 'Shell', color: '#89e051' },
  '.vue': { category: 'other', languageLabel: 'Vue', color: '#41b883' },
  '.svelte': { category: 'other', languageLabel: 'Svelte', color: '#ff3e00' },
  '.c': { category: 'systems', languageLabel: 'C / C++', color: '#f34b7d' },
  '.h': { category: 'systems', languageLabel: 'C / C++', color: '#f34b7d' },
  '.cpp': { category: 'systems', languageLabel: 'C / C++', color: '#f34b7d' },
  '.cc': { category: 'systems', languageLabel: 'C / C++', color: '#f34b7d' },
  '.cxx': { category: 'systems', languageLabel: 'C / C++', color: '#f34b7d' },
  '.hpp': { category: 'systems', languageLabel: 'C / C++', color: '#f34b7d' },
  '.java': { category: 'other', languageLabel: 'Java', color: '#b07219' },
  '.kt': { category: 'other', languageLabel: 'Kotlin', color: '#A97BFF' },
  '.sql': { category: 'other', languageLabel: 'SQL', color: '#e38c00' },
  '.prisma': { category: 'other', languageLabel: 'Prisma', color: '#5a67d8' },
  '.graphql': { category: 'other', languageLabel: 'GraphQL', color: '#e10098' },
  '.gql': { category: 'other', languageLabel: 'GraphQL', color: '#e10098' },
  dockerfile: { category: 'config', languageLabel: 'Dockerfile', color: '#384d54' },
  makefile: { category: 'config', languageLabel: 'Makefile', color: '#427819' },
}

export function getExtension(path: string): string {
  const fileName = path.split('/').pop() ?? path
  const lower = fileName.toLowerCase()
  if (lower === 'dockerfile') return 'dockerfile'
  if (lower === 'makefile') return 'makefile'
  const lastDot = lower.lastIndexOf('.')
  if (lastDot <= 0) return ''
  return lower.slice(lastDot)
}

export function classifyFile(path: string): {
  extension: string
  category: LanguageCategory
  languageLabel: string
  color: string
} {
  const extension = getExtension(path)
  const spec = LINGUIST_BY_EXT[extension]
  if (spec) {
    return {
      extension,
      category: spec.category,
      languageLabel: spec.languageLabel,
      color: spec.color,
    }
  }

  return {
    extension,
    category: 'other',
    languageLabel: extension ? extension.slice(1).toUpperCase() : 'Other',
    color: '#8957e5',
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb.toFixed(2)} MB`
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`
  return String(value)
}
