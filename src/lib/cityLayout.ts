import type {
  BuildingNode,
  CityLayout,
  DistrictNode,
  LanguageCategory,
  RepoFile,
} from '../types/repo'

const MIN_HEIGHT = 0.5
const MAX_HEIGHT = 15
const BUILDING_FOOTPRINT = 1.12
const BUILDING_GAP = 0.62 // Generous street breathing room between buildings
const DISTRICT_PADDING = 1.2
const DISTRICT_LABEL_BAND = 1.35
const DISTRICT_GAP = 4.8 // Wide avenues separating neighborhoods
const SUB_DISTRICT_THRESHOLD = 30

const ENTRYPOINT_RE = /^(index|main|app|router|server)\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|go|rs)$/i

/**
 * Clean logarithmic height mapping from byte size into [MIN_HEIGHT, MAX_HEIGHT].
 */
export function computeBuildingHeight(bytes: number, maxBytesInRepo: number): number {
  const safeBytes = Math.max(1, bytes)
  const effectiveMax = Math.max(64 * 1024, maxBytesInRepo)
  const logMin = Math.log10(80)
  const logMax = Math.log10(effectiveMax)
  const normalized = (Math.log10(safeBytes) - logMin) / Math.max(0.5, logMax - logMin)
  const clamped = Math.max(0, Math.min(1, normalized))
  const curved = Math.pow(clamped, 1.08)
  return Number((MIN_HEIGHT + curved * (MAX_HEIGHT - MIN_HEIGHT)).toFixed(3))
}

function getFootprintScale(bytes: number): number {
  const norm = Math.max(0, Math.min(1, (Math.log10(Math.max(1, bytes)) - 2) / 3.4))
  return Number((0.76 + norm * 0.34).toFixed(3))
}

function createEmptyCategoryCounts(): Record<LanguageCategory, number> {
  return {
    typescript: 0,
    javascript: 0,
    styles: 0,
    config: 0,
    markdown: 0,
    python: 0,
    systems: 0,
    other: 0,
  }
}

/**
 * 2-Level Sub-District Grouping:
 * If a top-level folder has more than 30 files (e.g., packages/, src/),
 * automatically subdivide it into 2-segment neighborhoods (packages/server, src/hooks, etc.).
 */
function groupIntoDistricts(files: RepoFile[]): Map<string, RepoFile[]> {
  const topLevel = new Map<string, RepoFile[]>()

  for (const file of files) {
    const slash = file.path.indexOf('/')
    const top = slash === -1 ? 'root' : file.path.slice(0, slash)
    const bucket = topLevel.get(top)
    if (bucket) bucket.push(file)
    else topLevel.set(top, [file])
  }

  const finalMap = new Map<string, RepoFile[]>()

  for (const [top, groupFiles] of topLevel.entries()) {
    if (top === 'root' || groupFiles.length <= SUB_DISTRICT_THRESHOLD) {
      finalMap.set(top, groupFiles)
      continue
    }

    for (const file of groupFiles) {
      const parts = file.path.split('/')
      const key = parts.length >= 3 ? `${parts[0]}/${parts[1]}` : parts[0]
      const subBucket = finalMap.get(key)
      if (subBucket) subBucket.push(file)
      else finalMap.set(key, [file])
    }
  }

  return finalMap
}

interface RawDistrict {
  name: string
  files: RepoFile[]
  cols: number
  rows: number
  width: number
  depth: number
  totalSize: number
  dominantColor: string
  accentColor: string
}

function orderFilesCenterWeighted(files: RepoFile[], cols: number, rows: number): RepoFile[] {
  const sorted = [...files].sort((a, b) => b.size - a.size || a.path.localeCompare(b.path))
  const slots: Array<{ index: number; dist: number }> = []
  const cx = (cols - 1) / 2
  const cz = (rows - 1) / 2

  for (let i = 0; i < sorted.length; i++) {
    const row = Math.floor(i / cols)
    const col = i % cols
    const dx = col - cx
    const dz = row - cz
    slots.push({ index: i, dist: dx * dx + dz * dz })
  }

  slots.sort((a, b) => a.dist - b.dist || a.index - b.index)

  const placed = new Array<RepoFile>(sorted.length)
  for (let i = 0; i < sorted.length; i++) {
    placed[slots[i].index] = sorted[i]
  }
  return placed
}

export function buildCityLayout(files: RepoFile[]): CityLayout {
  const categoryCounts = createEmptyCategoryCounts()
  let totalSize = 0
  let maxBytes = 0
  let largestFile: RepoFile | null = null

  for (const file of files) {
    categoryCounts[file.category] += 1
    totalSize += file.size
    if (file.size > maxBytes) maxBytes = file.size
    if (!largestFile || file.size > largestFile.size) largestFile = file
  }

  const districtMap = groupIntoDistricts(files)
  const rawDistricts: RawDistrict[] = []

  for (const [name, groupFiles] of districtMap.entries()) {
    const count = groupFiles.length
    const cols = Math.max(1, Math.ceil(Math.sqrt(count * 1.2)))
    const rows = Math.max(1, Math.ceil(count / cols))

    const innerWidth = cols * BUILDING_FOOTPRINT + Math.max(0, cols - 1) * BUILDING_GAP
    const innerDepth = rows * BUILDING_FOOTPRINT + Math.max(0, rows - 1) * BUILDING_GAP

    const width = Math.max(5.2, innerWidth + DISTRICT_PADDING * 2)
    const depth = Math.max(4.6, innerDepth + DISTRICT_PADDING * 2 + DISTRICT_LABEL_BAND)

    const colorCounts = new Map<string, number>()
    let groupSize = 0
    for (const f of groupFiles) {
      colorCounts.set(f.color, (colorCounts.get(f.color) ?? 0) + 1)
      groupSize += f.size
    }

    let dominantColor = '#3178c6'
    let dominantCount = -1
    for (const [hex, c] of colorCounts.entries()) {
      if (c > dominantCount) {
        dominantCount = c
        dominantColor = hex
      }
    }

    rawDistricts.push({
      name,
      files: groupFiles,
      cols,
      rows,
      width,
      depth,
      totalSize: groupSize,
      dominantColor,
      accentColor: dominantColor,
    })
  }

  rawDistricts.sort((a, b) => {
    if (a.name === 'root') return -1
    if (b.name === 'root') return 1
    return b.files.length - a.files.length || b.totalSize - a.totalSize || a.name.localeCompare(b.name)
  })

  const totalArea = rawDistricts.reduce(
    (sum, d) => sum + (d.width + DISTRICT_GAP) * (d.depth + DISTRICT_GAP),
    0,
  )
  const targetRowWidth = Math.max(
    Math.sqrt(totalArea) * 1.22,
    rawDistricts.reduce((m, d) => Math.max(m, d.width), 0),
  )

  const shelves: Array<{ items: RawDistrict[]; width: number; depth: number }> = []
  let currentShelf: RawDistrict[] = []
  let currentWidth = 0
  let currentDepth = 0

  for (const district of rawDistricts) {
    const extraWidth = currentShelf.length === 0 ? district.width : DISTRICT_GAP + district.width
    if (currentShelf.length > 0 && currentWidth + extraWidth > targetRowWidth) {
      shelves.push({ items: currentShelf, width: currentWidth, depth: currentDepth })
      currentShelf = [district]
      currentWidth = district.width
      currentDepth = district.depth
    } else {
      currentShelf.push(district)
      currentWidth += extraWidth
      currentDepth = Math.max(currentDepth, district.depth)
    }
  }
  if (currentShelf.length > 0) {
    shelves.push({ items: currentShelf, width: currentWidth, depth: currentDepth })
  }

  const totalCityDepth =
    shelves.reduce((sum, s) => sum + s.depth, 0) + Math.max(0, shelves.length - 1) * DISTRICT_GAP
  const totalCityWidth = shelves.reduce((max, s) => Math.max(max, s.width), 0)

  const districts: DistrictNode[] = []
  const buildings: BuildingNode[] = []
  let maxHeight = MIN_HEIGHT

  let cursorZ = -totalCityDepth / 2

  for (const shelf of shelves) {
    let cursorX = -shelf.width / 2
    const rowCenterZ = cursorZ + shelf.depth / 2

    for (const raw of shelf.items) {
      const districtX = cursorX + raw.width / 2
      const districtZ = rowCenterZ

      const placedFiles = orderFilesCenterWeighted(raw.files, raw.cols, raw.rows)
      const innerWidth = raw.cols * BUILDING_FOOTPRINT + Math.max(0, raw.cols - 1) * BUILDING_GAP
      const innerDepth = raw.rows * BUILDING_FOOTPRINT + Math.max(0, raw.rows - 1) * BUILDING_GAP

      const startX = districtX - innerWidth / 2 + BUILDING_FOOTPRINT / 2
      const startZ =
        districtZ - DISTRICT_LABEL_BAND / 2 - innerDepth / 2 + BUILDING_FOOTPRINT / 2

      const districtBuildings: BuildingNode[] = []

      for (let i = 0; i < placedFiles.length; i++) {
        const file = placedFiles[i]
        const col = i % raw.cols
        const row = Math.floor(i / raw.cols)

        const height = computeBuildingHeight(file.size, maxBytes)
        if (height > maxHeight) maxHeight = height

        const footprint = BUILDING_FOOTPRINT * getFootprintScale(file.size)
        const bx = Number((startX + col * (BUILDING_FOOTPRINT + BUILDING_GAP)).toFixed(3))
        const bz = Number((startZ + row * (BUILDING_FOOTPRINT + BUILDING_GAP)).toFixed(3))

        const node: BuildingNode = {
          id: file.path,
          file,
          x: bx,
          z: bz,
          width: footprint,
          depth: footprint,
          height,
          district: raw.name,
          color: file.color,
          isEntrypoint: ENTRYPOINT_RE.test(file.name),
        }

        districtBuildings.push(node)
        buildings.push(node)
      }

      districts.push({
        name: raw.name,
        x: Number(districtX.toFixed(3)),
        z: Number(districtZ.toFixed(3)),
        width: Number(raw.width.toFixed(3)),
        depth: Number(raw.depth.toFixed(3)),
        fileCount: raw.files.length,
        totalSize: raw.totalSize,
        dominantColor: raw.dominantColor,
        accentColor: raw.accentColor,
        buildings: districtBuildings,
      })

      cursorX += raw.width + DISTRICT_GAP
    }

    cursorZ += shelf.depth + DISTRICT_GAP
  }

  const radius = Math.max(
    18,
    Math.hypot(totalCityWidth / 2, totalCityDepth / 2, maxHeight * 0.7),
  )

  return {
    districts,
    buildings,
    bounds: {
      width: totalCityWidth,
      depth: totalCityDepth,
      maxHeight,
      radius,
      centerX: 0,
      centerZ: 0,
    },
    stats: {
      totalFiles: files.length,
      districtCount: districts.length,
      totalSize,
      largestFile,
      categoryCounts,
    },
  }
}
