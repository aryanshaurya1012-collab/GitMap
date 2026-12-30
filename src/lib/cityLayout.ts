import type {
  BuildingNode,
  CityLayout,
  DistrictNode,
  LanguageCategory,
  RepoFile,
} from '../types/repo'
import { LANGUAGE_PALETTE } from './format'

const MIN_HEIGHT = 0.4
const MAX_HEIGHT = 14
const BUILDING_FOOTPRINT = 1.15
const BUILDING_GAP = 0.36
const DISTRICT_PADDING = 0.9
const DISTRICT_LABEL_BAND = 1.15
const DISTRICT_GAP = 3.2

/**
 * Clean logarithmic height mapping from byte size into [MIN_HEIGHT, MAX_HEIGHT].
 * Handles tiny/empty files gracefully and prevents massive bundles from breaking camera framing.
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
  // Subtle width/depth variance so skyscrapers feel grounded and architectural
  const norm = Math.max(0, Math.min(1, (Math.log10(Math.max(1, bytes)) - 2) / 3.4))
  return Number((0.78 + norm * 0.32).toFixed(3))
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

/**
 * Arrange buildings in a neat grid inside a district, placing taller files near the center
 * for an appealing architectural skyline silhouette.
 */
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

  const districtMap = new Map<string, RepoFile[]>()

  for (const file of files) {
    categoryCounts[file.category] += 1
    totalSize += file.size
    if (file.size > maxBytes) maxBytes = file.size
    if (!largestFile || file.size > largestFile.size) largestFile = file

    const bucket = districtMap.get(file.district)
    if (bucket) {
      bucket.push(file)
    } else {
      districtMap.set(file.district, [file])
    }
  }

  const rawDistricts: RawDistrict[] = []

  for (const [name, groupFiles] of districtMap.entries()) {
    const count = groupFiles.length
    const cols = Math.max(1, Math.ceil(Math.sqrt(count * 1.15)))
    const rows = Math.max(1, Math.ceil(count / cols))

    const innerWidth = cols * BUILDING_FOOTPRINT + Math.max(0, cols - 1) * BUILDING_GAP
    const innerDepth = rows * BUILDING_FOOTPRINT + Math.max(0, rows - 1) * BUILDING_GAP

    const width = Math.max(4.4, innerWidth + DISTRICT_PADDING * 2)
    const depth = Math.max(3.8, innerDepth + DISTRICT_PADDING * 2 + DISTRICT_LABEL_BAND)

    const localCounts = createEmptyCategoryCounts()
    let groupSize = 0
    for (const f of groupFiles) {
      localCounts[f.category] += 1
      groupSize += f.size
    }

    let dominantCategory: LanguageCategory = 'other'
    let dominantCount = -1
    for (const [cat, c] of Object.entries(localCounts) as Array<[LanguageCategory, number]>) {
      if (c > dominantCount) {
        dominantCount = c
        dominantCategory = cat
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
      dominantColor: LANGUAGE_PALETTE[dominantCategory].color,
      accentColor: LANGUAGE_PALETTE[dominantCategory].emissive,
    })
  }

  // Sort districts: root last or biggest first so large districts form a strong city core
  rawDistricts.sort((a, b) => {
    if (a.name === 'root') return -1
    if (b.name === 'root') return 1
    return b.files.length - a.files.length || b.totalSize - a.totalSize || a.name.localeCompare(b.name)
  })

  // Shelf-pack districts into rows targeting a balanced square-ish city footprint
  const totalArea = rawDistricts.reduce(
    (sum, d) => sum + (d.width + DISTRICT_GAP) * (d.depth + DISTRICT_GAP),
    0,
  )
  const targetRowWidth = Math.max(
    Math.sqrt(totalArea) * 1.18,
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
      // Shift building block slightly toward -Z so the label sits cleanly along the front (+Z) edge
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
    14,
    Math.hypot(totalCityWidth / 2, totalCityDepth / 2, maxHeight * 0.65),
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
