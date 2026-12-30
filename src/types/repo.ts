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
  stars: number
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
