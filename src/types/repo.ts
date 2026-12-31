export type ThemeId = 'aurora' | 'light' | 'blueprint' | 'obsidian'

export type LanguageCategory =
  | 'typescript'
  | 'javascript'
  | 'styles'
  | 'config'
  | 'markdown'
  | 'python'
  | 'systems'
  | 'other'

export interface RepoFile {
  path: string
  name: string
  district: string
  extension: string
  size: number
  sha?: string
  url?: string
  category: LanguageCategory
  languageLabel: string
  color: string
}

export interface RepoMeta {
  owner: string
  repo: string
  fullName: string
  description: string | null
  defaultBranch: string
  stars: number | null
  forksCount?: number
  openIssuesCount?: number
  primaryLanguage: string | null
  htmlUrl: string
  isDemo: boolean
}

export interface RepoData {
  meta: RepoMeta
  files: RepoFile[]
  totalSourceFiles: number
  filteredOutCount: number
  wasCapped: boolean
  capLimit: number
  isTruncatedByGitHub: boolean
}

export interface BuildingNode {
  id: string
  file: RepoFile
  x: number
  z: number
  width: number
  depth: number
  height: number
  district: string
  color: string
  isEntrypoint: boolean
}

export interface DistrictNode {
  name: string
  x: number
  z: number
  width: number
  depth: number
  fileCount: number
  totalSize: number
  dominantColor: string
  accentColor: string
  buildings: BuildingNode[]
}

export interface CityBounds {
  width: number
  depth: number
  maxHeight: number
  radius: number
  centerX: number
  centerZ: number
}

export interface CityLayout {
  districts: DistrictNode[]
  buildings: BuildingNode[]
  bounds: CityBounds
  stats: {
    totalFiles: number
    districtCount: number
    totalSize: number
    largestFile: RepoFile | null
    categoryCounts: Record<LanguageCategory, number>
  }
}

export interface HoverInfo {
  building: BuildingNode
  screenX: number
  screenY: number
}

export interface LanguagePaletteItem {
  category: LanguageCategory
  label: string
  extensions: string
  color: string
  emissive: string
}

export type ExportKind = 'default' | 'function' | 'const' | 'class' | 'interface' | 'type' | 'enum'

export interface ExportSymbol {
  name: string
  kind: ExportKind
}

export interface ParsedFileAnalysis {
  path: string
  loc: number
  totalLines: number
  imports: string[]
  externalPackages: string[]
  exports: ExportSymbol[]
}

export interface DependencyEdge {
  from: string
  to: string
}

export interface DependencyGraph {
  imports: Record<string, string[]>
  importedBy: Record<string, string[]>
  analyses: Record<string, ParsedFileAnalysis>
  edges: DependencyEdge[]
  scannedCount: number
  scannableTotal: number
}

export interface ScanProgress {
  status: 'idle' | 'scanning' | 'done' | 'error'
  completed: number
  total: number
  error?: string
}

export type ArcViewMode = 'focus' | 'all'

export type CityColorMode = 'language' | 'risk' | 'districts' | 'activity'

export type RiskLevel = 'Low' | 'Medium' | 'High'

export interface FileInsights {
  role: string
  riskLevel: RiskLevel
  riskScore: number
  bullets: string[]
}

export interface GeminiExplanation {
  summary: string
  suggestion: string
}

export interface RankedRiskFile {
  file: RepoFile
  incomingCount: number
  outgoingCount: number
  loc: number | null
  riskScore: number
  riskLevel: RiskLevel
}

export interface LanguageBreakdownItem {
  label: string
  color: string
  count: number
  percent: number
}

export interface RepoInsightReport {
  topHubFiles: RankedRiskFile[]
  languageBreakdown: LanguageBreakdownItem[]
  totalDistricts: number
  totalEdges: number
  scannedCount: number
  mostImported: RankedRiskFile | null
}

export interface TourStop {
  id: string
  badge: string
  title: string
  targetPath: string | null
  description: string
  metricLabel: string
  highlightBlastRadius?: boolean
}

export interface CommitSummary {
  sha: string
  message: string
  author: string
  date: string
  url?: string
  files: string[]
}

export interface FileActivityStats {
  touchCount: number
  latestDate: string
  commits: CommitSummary[]
}

export interface ContributorStat {
  name: string
  commits: number
}

export interface RepoActivityData {
  commits: CommitSummary[]
  fileActivity: Record<string, FileActivityStats>
  topContributors: ContributorStat[]
  maxTouchCount: number
  detailedCommitsFetched: number
  rateLimited: boolean
  isMock: boolean
  note?: string
}
