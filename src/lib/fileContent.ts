import type { RepoMeta } from '../types/repo'
import { getDemoFileContent } from '../data/demoRepo'

const repoCaches = new Map<string, Map<string, string>>()
const inFlightRequests = new Map<string, Promise<string>>()

function getRepoCacheKey(meta: RepoMeta): string {
  return `${meta.isDemo ? 'demo' : 'gh'}:${meta.fullName}@${meta.defaultBranch}`
}

function getRepoCache(repoKey: string): Map<string, string> {
  let cache = repoCaches.get(repoKey)
  if (!cache) {
    cache = new Map<string, string>()
    repoCaches.set(repoKey, cache)
  }
  return cache
}

export function getCachedFileContent(meta: RepoMeta, path: string): string | null {
  if (meta.isDemo) {
    return getDemoFileContent(path)
  }
  const cache = repoCaches.get(getRepoCacheKey(meta))
  return cache?.get(path) ?? null
}

function encodeGitHubPath(path: string): string {
  return path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
}

/**
 * Fetches raw file contents from raw.githubusercontent.com (no GitHub REST API rate limit!)
 * and caches results in memory per repo so repeat clicks are instant.
 */
export async function fetchFileContent(
  meta: RepoMeta,
  path: string,
  signal?: AbortSignal,
): Promise<string> {
  if (meta.isDemo) {
    const demo = getDemoFileContent(path)
    if (demo !== null) return demo
    throw new Error(`Demo source unavailable for "${path}".`)
  }

  const repoKey = getRepoCacheKey(meta)
  const cache = getRepoCache(repoKey)
  const cached = cache.get(path)
  if (cached !== undefined) return cached

  const flightKey = `${repoKey}::${path}`
  const existingFlight = inFlightRequests.get(flightKey)
  if (existingFlight) return existingFlight

  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(meta.owner)}/${encodeURIComponent(meta.repo)}/${encodeURIComponent(meta.defaultBranch)}/${encodeGitHubPath(path)}`

  const promise = fetch(rawUrl, { signal })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch raw file (${res.status} ${res.statusText || 'Error'})`)
      }
      const text = await res.text()
      cache.set(path, text)
      return text
    })
    .finally(() => {
      inFlightRequests.delete(flightKey)
    })

  inFlightRequests.set(flightKey, promise)
  return promise
}

export function clearRepoContentCache(meta?: RepoMeta): void {
  if (!meta) {
    repoCaches.clear()
    return
  }
  repoCaches.delete(getRepoCacheKey(meta))
}
