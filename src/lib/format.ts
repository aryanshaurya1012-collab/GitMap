import type { LanguageCategory, LanguagePaletteItem } from '../types/repo'

export const LANGUAGE_PALETTE: Record<LanguageCategory, LanguagePaletteItem> = {
  typescript: {
    category: 'typescript',
    label: 'TypeScript',
    extensions: '.ts / .tsx',
    color: '#3b82f6',
    emissive: '#60a5fa',
  },
  javascript: {
    category: 'javascript',
    label: 'JavaScript',
    extensions: '.js / .jsx',
    color: '#eab308',
    emissive: '#facc15',
  },
  styles: {
    category: 'styles',
    label: 'Styles',
    extensions: '.css / .scss',
    color: '#ec4899',
    emissive: '#f472b6',
  },
  config: {
    category: 'config',
    label: 'Config / Data',
    extensions: '.json / .yml',
    color: '#10b981',
    emissive: '#34d399',
  },
  markdown: {
    category: 'markdown',
    label: 'Docs',
    extensions: '.md / .mdx',
    color: '#94a3b8',
    emissive: '#cbd5e1',
  },
  python: {
    category: 'python',
    label: 'Python',
    extensions: '.py',
    color: '#06b6d4',
    emissive: '#22d3ee',
  },
  systems: {
    category: 'systems',
    label: 'Rust / Go',
    extensions: '.rs / .go',
    color: '#f97316',
    emissive: '#fb923c',
  },
  other: {
    category: 'other',
    label: 'Other',
    extensions: 'misc',
    color: '#8b5cf6',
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
  let category: LanguageCategory = 'other'
  let languageLabel = extension ? extension.slice(1).toUpperCase() : 'File'

  switch (extension) {
    case '.ts':
    case '.mts':
    case '.cts':
      category = 'typescript'
      languageLabel = 'TypeScript'
      break
    case '.tsx':
      category = 'typescript'
      languageLabel = 'TypeScript React'
      break
    case '.js':
    case '.mjs':
    case '.cjs':
      category = 'javascript'
      languageLabel = 'JavaScript'
      break
    case '.jsx':
      category = 'javascript'
      languageLabel = 'JavaScript React'
      break
    case '.css':
      category = 'styles'
      languageLabel = 'CSS'
      break
    case '.scss':
    case '.sass':
      category = 'styles'
      languageLabel = 'SCSS'
      break
    case '.less':
      category = 'styles'
      languageLabel = 'Less'
      break
    case '.json':
    case '.jsonc':
      category = 'config'
      languageLabel = 'JSON'
      break
    case '.yml':
    case '.yaml':
      category = 'config'
      languageLabel = 'YAML'
      break
    case '.toml':
      category = 'config'
      languageLabel = 'TOML'
      break
    case '.env':
    case '.ini':
    case '.conf':
      category = 'config'
      languageLabel = 'Config'
      break
    case '.md':
      category = 'markdown'
      languageLabel = 'Markdown'
      break
    case '.mdx':
      category = 'markdown'
      languageLabel = 'MDX'
      break
    case '.txt':
    case '.rst':
      category = 'markdown'
      languageLabel = 'Documentation'
      break
    case '.py':
    case '.pyi':
      category = 'python'
      languageLabel = 'Python'
      break
    case '.rs':
      category = 'systems'
      languageLabel = 'Rust'
      break
    case '.go':
      category = 'systems'
      languageLabel = 'Go'
      break
    case '.sql':
      category = 'other'
      languageLabel = 'SQL'
      break
    case '.prisma':
      category = 'other'
      languageLabel = 'Prisma'
      break
    case '.html':
    case '.htm':
      category = 'other'
      languageLabel = 'HTML'
      break
    case '.sh':
    case '.bash':
    case '.zsh':
      category = 'other'
      languageLabel = 'Shell'
      break
    case '.graphql':
    case '.gql':
      category = 'other'
      languageLabel = 'GraphQL'
      break
    case 'dockerfile':
      category = 'config'
      languageLabel = 'Dockerfile'
      break
    case 'makefile':
      category = 'config'
      languageLabel = 'Makefile'
      break
    default:
      category = 'other'
      break
  }

  return {
    extension,
    category,
    languageLabel,
    color: LANGUAGE_PALETTE[category].color,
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
