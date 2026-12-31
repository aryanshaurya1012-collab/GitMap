import type { DependencyGraph } from '../types/repo'

export const IMPACT_HOP_COLORS = {
  origin: '#fff1f2',
  hop1: '#ef4444', // bright crimson
  hop2: '#f97316', // warm amber
  hop3Plus: '#eab308', // gold
} as const

export const TRACE_PATH_COLOR = '#10b981' // bright emerald

export interface CascadeEdge {
  from: string
  to: string
  hop: number
}

export interface BlastRadiusResult {
  originPath: string
  hopMap: Map<string, number>
  cascadeEdges: CascadeEdge[]
  totalImpacted: number
  percentImpacted: number
  hop1: number
  hop2: number
  hop3Plus: number
}

export interface ShortestPathResult {
  /** Ordered sequence of file paths along the directed import chain */
  path: string[]
  /** 'forward': fromPath imports ... -> toPath. 'reverse': toPath imports ... -> fromPath */
  direction: 'forward' | 'reverse'
  fromPath: string
  toPath: string
}

export function getHopColor(hop: number): string {
  if (hop <= 0) return IMPACT_HOP_COLORS.origin
  if (hop === 1) return IMPACT_HOP_COLORS.hop1
  if (hop === 2) return IMPACT_HOP_COLORS.hop2
  return IMPACT_HOP_COLORS.hop3Plus
}

/**
 * Breadth-First Search over `importedBy` starting from `startPath`
 * to compute the complete transitive blast radius (all downstream dependents).
 */
export function computeBlastRadius(
  startPath: string,
  graph: DependencyGraph,
): BlastRadiusResult {
  const hopMap = new Map<string, number>()
  const cascadeEdges: CascadeEdge[] = []
  const edgeKeys = new Set<string>()

  hopMap.set(startPath, 0)
  const queue: string[] = [startPath]

  while (queue.length > 0) {
    const current = queue.shift()!
    const currentHop = hopMap.get(current) ?? 0
    const dependents = graph.importedBy[current] ?? []

    for (const dep of dependents) {
      const nextHop = currentHop + 1
      const existingHop = hopMap.get(dep)

      if (existingHop === undefined) {
        hopMap.set(dep, nextHop)
        queue.push(dep)
        const key = `${current}->${dep}`
        if (!edgeKeys.has(key)) {
          edgeKeys.add(key)
          cascadeEdges.push({ from: current, to: dep, hop: nextHop })
        }
      } else if (existingHop === nextHop) {
        // Include alternate shortest-hop cascade edges for richer visual trees
        const key = `${current}->${dep}`
        if (!edgeKeys.has(key)) {
          edgeKeys.add(key)
          cascadeEdges.push({ from: current, to: dep, hop: nextHop })
        }
      }
    }
  }

  let hop1 = 0
  let hop2 = 0
  let hop3Plus = 0

  for (const [path, hop] of hopMap.entries()) {
    if (path === startPath) continue
    if (hop === 1) hop1 += 1
    else if (hop === 2) hop2 += 1
    else if (hop >= 3) hop3Plus += 1
  }

  const totalImpacted = hop1 + hop2 + hop3Plus
  const denominator = Math.max(1, graph.scannedCount || Object.keys(graph.imports).length)
  const percentImpacted = Math.min(100, Math.round((totalImpacted / denominator) * 1000) / 10)

  return {
    originPath: startPath,
    hopMap,
    cascadeEdges,
    totalImpacted,
    percentImpacted,
    hop1,
    hop2,
    hop3Plus,
  }
}

function bfsDirected(
  start: string,
  target: string,
  adjacency: Record<string, string[]>,
): string[] | null {
  if (start === target) return [start]

  const visited = new Set<string>([start])
  const parent = new Map<string, string>()
  const queue: string[] = [start]

  while (queue.length > 0) {
    const current = queue.shift()!
    const neighbors = adjacency[current] ?? []

    for (const next of neighbors) {
      if (visited.has(next)) continue
      visited.add(next)
      parent.set(next, current)

      if (next === target) {
        const path: string[] = [target]
        let cursor: string | undefined = current
        while (cursor !== undefined) {
          path.push(cursor)
          cursor = parent.get(cursor)
        }
        path.reverse()
        return path
      }

      queue.push(next)
    }
  }

  return null
}

/**
 * Finds the shortest directed import chain between `fromPath` and `toPath`.
 * If no forward path exists (`fromPath` -> ... -> `toPath`), attempts the reverse
 * direction (`toPath` -> ... -> `fromPath`) and flags it clearly.
 */
export function findShortestPath(
  fromPath: string,
  toPath: string,
  graph: DependencyGraph,
): ShortestPathResult | null {
  if (!fromPath || !toPath || fromPath === toPath) return null

  const forward = bfsDirected(fromPath, toPath, graph.imports)
  if (forward) {
    return {
      path: forward,
      direction: 'forward',
      fromPath,
      toPath,
    }
  }

  const reverse = bfsDirected(toPath, fromPath, graph.imports)
  if (reverse) {
    return {
      path: reverse,
      direction: 'reverse',
      fromPath,
      toPath,
    }
  }

  return null
}
