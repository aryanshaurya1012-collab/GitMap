import type { DependencyGraph, DistrictNode, RepoFile, TourStop } from '../types/repo'
import { formatBytes } from './format'

const ENTRYPOINT_PRIORITY_RE =
  /(^|\/)(main|index|app|server|router)\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|go|rs)$/i

function countDistrictsForPaths(paths: string[]): number {
  const set = new Set<string>()
  for (const p of paths) {
    const slash = p.indexOf('/')
    set.add(slash === -1 ? 'root' : p.slice(0, slash))
  }
  return set.size
}

/**
 * Generates a curated 5-stop interactive architectural walkthrough for any repository.
 * Automatically deduplicates candidates so each stop showcases a distinct landmark.
 */
export function generateRepoTour(
  files: RepoFile[],
  districts: DistrictNode[],
  graph: DependencyGraph,
): TourStop[] {
  if (files.length === 0) return []

  const usedPaths = new Set<string>()
  const stops: TourStop[] = []

  // 1. Entrypoint
  const entrypoints = [...files]
    .filter((f) => ENTRYPOINT_PRIORITY_RE.test(f.path))
    .sort((a, b) => {
      const aDepth = a.path.split('/').length
      const bDepth = b.path.split('/').length
      const aMain = /\/(main|app|server)\./i.test(`/${a.path}`) ? 1 : 0
      const bMain = /\/(main|app|server)\./i.test(`/${b.path}`) ? 1 : 0
      if (aMain !== bMain) return bMain - aMain
      if (aDepth !== bDepth) return aDepth - bDepth
      return b.size - a.size
    })

  const entry = entrypoints[0] ?? files[0]
  if (entry) {
    usedPaths.add(entry.path)
    const outCount = graph.imports[entry.path]?.length ?? 0
    stops.push({
      id: 'entrypoint',
      badge: 'Entrypoint',
      title: entry.name,
      targetPath: entry.path,
      description:
        outCount > 0
          ? `Where execution enters the codebase. Wires up ${outCount} downstream module${outCount === 1 ? '' : 's'} right at startup.`
          : `Where execution enters the codebase inside the ${entry.district === 'root' ? 'root' : `${entry.district}/`} district.`,
      metricLabel: entry.district === 'root' ? 'root' : `${entry.district}/`,
    })
  }

  // 2. Core Hub (Highest Blast Radius / incoming dependents)
  const hubCandidates = [...files]
    .filter((f) => !usedPaths.has(f.path))
    .sort(
      (a, b) =>
        (graph.importedBy[b.path]?.length ?? 0) - (graph.importedBy[a.path]?.length ?? 0) ||
        b.size - a.size,
    )

  const hub = hubCandidates[0]
  if (hub) {
    usedPaths.add(hub.path)
    const dependents = graph.importedBy[hub.path] ?? []
    const districtSpread = countDistrictsForPaths(dependents)
    stops.push({
      id: 'core-hub',
      badge: 'Core Hub · Blast Radius',
      title: hub.name,
      targetPath: hub.path,
      description:
        dependents.length > 0
          ? `Imported by ${dependents.length} module${dependents.length === 1 ? '' : 's'} across ${Math.max(1, districtSpread)} district${districtSpread === 1 ? '' : 's'}. Changes here ripple farthest through the city.`
          : `High-value central module (${formatBytes(hub.size)}) in ${hub.district === 'root' ? 'root' : `${hub.district}/`}. Scan dependencies to reveal its full ripple tree.`,
      metricLabel:
        dependents.length > 0 ? `${dependents.length} dependents` : formatBytes(hub.size),
      highlightBlastRadius: dependents.length > 0,
    })
  }

  // 3. Tallest Skyscraper (Largest File)
  const largestCandidates = [...files]
    .filter((f) => !usedPaths.has(f.path))
    .sort((a, b) => b.size - a.size)

  const tallest = largestCandidates[0]
  if (tallest) {
    usedPaths.add(tallest.path)
    const loc = graph.analyses[tallest.path]?.loc
    stops.push({
      id: 'tallest',
      badge: 'Tallest Skyscraper',
      title: tallest.name,
      targetPath: tallest.path,
      description: loc
        ? `Heaviest module at ${loc.toLocaleString()} LOC (${formatBytes(tallest.size)}) — a prime candidate to watch for growing complexity.`
        : `Heaviest module at ${formatBytes(tallest.size)} — a prime candidate to watch for growing complexity.`,
      metricLabel: formatBytes(tallest.size),
    })
  }

  // 4. Top Orchestrator (Highest outgoing imports)
  const orchestratorCandidates = [...files]
    .filter((f) => !usedPaths.has(f.path))
    .sort(
      (a, b) =>
        (graph.imports[b.path]?.length ?? 0) - (graph.imports[a.path]?.length ?? 0) ||
        b.size - a.size,
    )

  const orchestrator = orchestratorCandidates[0]
  if (orchestrator) {
    usedPaths.add(orchestrator.path)
    const imports = graph.imports[orchestrator.path] ?? []
    const districtSpread = countDistrictsForPaths(imports)
    stops.push({
      id: 'orchestrator',
      badge: 'Top Orchestrator',
      title: orchestrator.name,
      targetPath: orchestrator.path,
      description:
        imports.length > 0
          ? `Connects ${imports.length} module${imports.length === 1 ? '' : 's'} across ${Math.max(1, districtSpread)} district${districtSpread === 1 ? '' : 's'}, coordinating feature flow and shared logic.`
          : `Prominent coordinator file inside ${orchestrator.district === 'root' ? 'root' : `${orchestrator.district}/`} (${formatBytes(orchestrator.size)}).`,
      metricLabel: imports.length > 0 ? `${imports.length} imports` : formatBytes(orchestrator.size),
    })
  }

  // 5. City Skyline Overview
  stops.push({
    id: 'overview',
    badge: 'City Skyline Overview',
    title: 'Full Architecture',
    targetPath: null,
    description: `${files.length.toLocaleString()} source files organized into ${districts.length} district${districts.length === 1 ? '' : 's'} with ${graph.edges.length} mapped dependency links. Click any tower or press Ctrl+K to keep exploring.`,
    metricLabel: `${districts.length} districts`,
  })

  return stops
}
