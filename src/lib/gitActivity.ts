import type {
  CommitSummary,
  ContributorStat,
  FileActivityStats,
  RepoActivityData,
  RepoMeta,
} from '../types/repo'

const activityCache = new Map<string, RepoActivityData>()

function getCacheKey(meta: RepoMeta): string {
  return `${meta.isDemo ? 'demo' : 'gh'}:${meta.fullName}@${meta.defaultBranch}`
}

export function formatRelativeDate(isoDate: string): string {
  const ts = Date.parse(isoDate)
  if (Number.isNaN(ts)) return isoDate
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHrs = Math.floor(diffMin / 60)
  if (diffHrs < 24) return `${diffHrs}h ago`
  const diffDays = Math.floor(diffHrs / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  const diffMonths = Math.floor(diffDays / 30)
  if (diffMonths < 12) return `${diffMonths}mo ago`
  return `${Math.floor(diffMonths / 12)}y ago`
}

function aggregateActivity(
  commits: CommitSummary[],
  meta: {
    detailedCommitsFetched: number
    rateLimited: boolean
    isMock: boolean
    note?: string
  },
): RepoActivityData {
  const fileActivity: Record<string, FileActivityStats> = {}
  const contributorCounts = new Map<string, number>()
  let maxTouchCount = 0

  for (const commit of commits) {
    contributorCounts.set(commit.author, (contributorCounts.get(commit.author) ?? 0) + 1)

    for (const filePath of commit.files) {
      const existing = fileActivity[filePath]
      if (!existing) {
        fileActivity[filePath] = {
          touchCount: 1,
          latestDate: commit.date,
          commits: [commit],
        }
      } else {
        existing.touchCount += 1
        existing.commits.push(commit)
        if (Date.parse(commit.date) > Date.parse(existing.latestDate)) {
          existing.latestDate = commit.date
        }
      }
      if (fileActivity[filePath].touchCount > maxTouchCount) {
        maxTouchCount = fileActivity[filePath].touchCount
      }
    }
  }

  const topContributors: ContributorStat[] = Array.from(contributorCounts.entries())
    .map(([name, count]) => ({ name, commits: count }))
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name))
    .slice(0, 6)

  return {
    commits,
    fileActivity,
    topContributors,
    maxTouchCount,
    detailedCommitsFetched: meta.detailedCommitsFetched,
    rateLimited: meta.rateLimited,
    isMock: meta.isMock,
    note: meta.note,
  }
}

export function getDemoActivityData(): RepoActivityData {
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()

  const mockCommits: CommitSummary[] = [
    {
      sha: 'f4a92c1',
      message: 'feat(router): add structured validation for project creation',
      author: 'Aryan',
      date: hoursAgo(4),
      files: ['server/router.ts', 'src/lib/validator.ts', 'tests/router.spec.ts'],
    },
    {
      sha: 'd81e4b2',
      message: 'perf(dashboard): stream live deploy metrics via WebSocket hook',
      author: 'Maya',
      date: hoursAgo(18),
      files: [
        'apps/src/routes/DashboardPage.tsx',
        'apps/src/hooks/useWebSocket.ts',
        'apps/src/components/MetricsChart.tsx',
      ],
    },
    {
      sha: 'c2091a7',
      message: 'feat(billing): format receipts and notify workspace owners',
      author: 'Aryan',
      date: hoursAgo(46),
      files: [
        'server/services/billingService.ts',
        'apps/src/routes/BillingPage.tsx',
        'src/lib/formatters.js',
        'tests/billing.spec.ts',
      ],
    },
    {
      sha: 'b77f319',
      message: 'refactor(api): share LRU cache across client and rate limiter',
      author: 'Liam',
      date: hoursAgo(92),
      files: ['src/lib/apiClient.ts', 'src/lib/cache.ts', 'server/middleware/rateLimit.ts'],
    },
    {
      sha: 'a15c804',
      message: 'fix(ui): polish CommandPalette keyboard navigation & Dialog focus',
      author: 'Maya',
      date: hoursAgo(144),
      files: ['apps/src/components/CommandPalette.tsx', 'packages/ui/Dialog.tsx'],
    },
    {
      sha: '992d6e0',
      message: 'chore(api): harden auth header checks and update router tests',
      author: 'Aryan',
      date: hoursAgo(210),
      files: ['server/router.ts', 'src/lib/auth.ts', 'src/lib/apiClient.ts'],
    },
    {
      sha: '804b12f',
      message: 'feat(store): expose active project and error selectors',
      author: 'Sofia',
      date: hoursAgo(290),
      files: ['src/state/store.ts', 'src/state/selectors.ts'],
    },
  ]

  return aggregateActivity(mockCommits, {
    detailedCommitsFetched: mockCommits.length,
    rateLimited: false,
    isMock: true,
  })
}

export function getCachedRepoActivity(meta: RepoMeta): RepoActivityData | null {
  if (meta.isDemo) return getDemoActivityData()
  return activityCache.get(getCacheKey(meta)) ?? null
}

interface GitHubCommitListItem {
  sha: string
  html_url?: string
  commit: {
    message: string
    author?: {
      name?: string
      date?: string
    }
  }
  author?: {
    login?: string
  } | null
}

interface GitHubCommitDetail {
  files?: Array<{ filename: string }>
}

function buildHeaders(token?: string): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  }
  const trimmed = token?.trim()
  if (trimmed) {
    headers.Authorization = `Bearer ${trimmed}`
  }
  return headers
}

/**
 * Fetches recent commit activity gently:
 * - Lists last 15 commits in 1 call
 * - Fetches changed file lists for top 6 commits (or top 12 if a GitHub token is configured)
 * - Gracefully degrades without throwing if rate-limited.
 */
export async function fetchRepoActivity(
  meta: RepoMeta,
  token?: string,
  signal?: AbortSignal,
): Promise<RepoActivityData> {
  if (meta.isDemo) {
    return getDemoActivityData()
  }

  const cacheKey = getCacheKey(meta)
  const cached = activityCache.get(cacheKey)
  if (cached) return cached

  const headers = buildHeaders(token)
  const hasToken = Boolean(token?.trim())
  const detailLimit = hasToken ? 12 : 6

  try {
    const listRes = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(meta.owner)}/${encodeURIComponent(meta.repo)}/commits?per_page=15&sha=${encodeURIComponent(meta.defaultBranch)}`,
      { headers, signal },
    )

    if (!listRes.ok) {
      const remaining = listRes.headers.get('x-ratelimit-remaining')
      const rateLimited = listRes.status === 403 && remaining === '0'
      const fallback = aggregateActivity([], {
        detailedCommitsFetched: 0,
        rateLimited,
        isMock: false,
        note: rateLimited
          ? 'Add a GitHub token for live commit churn'
          : 'Commit history temporarily unavailable',
      })
      return fallback
    }

    const listData = (await listRes.json()) as GitHubCommitListItem[]
    const baseCommits: CommitSummary[] = listData.map((c) => ({
      sha: c.sha.slice(0, 7),
      message: (c.commit.message ?? '').split('\n')[0] || 'Untitled commit',
      author: c.author?.login ?? c.commit.author?.name ?? 'Unknown',
      date: c.commit.author?.date ?? new Date().toISOString(),
      url: c.html_url,
      files: [],
    }))

    let rateLimited = false
    let detailedFetched = 0

    const detailTargets = listData.slice(0, detailLimit)
    await Promise.all(
      detailTargets.map(async (item, idx) => {
        try {
          const detailRes = await fetch(
            `https://api.github.com/repos/${encodeURIComponent(meta.owner)}/${encodeURIComponent(meta.repo)}/commits/${encodeURIComponent(item.sha)}`,
            { headers, signal },
          )
          if (!detailRes.ok) {
            if (detailRes.status === 403 && detailRes.headers.get('x-ratelimit-remaining') === '0') {
              rateLimited = true
            }
            return
          }
          const detail = (await detailRes.json()) as GitHubCommitDetail
          baseCommits[idx].files = (detail.files ?? []).map((f) => f.filename)
          detailedFetched += 1
        } catch {
          // Skip individual commit detail failures gracefully
        }
      }),
    )

    const result = aggregateActivity(baseCommits, {
      detailedCommitsFetched: detailedFetched,
      rateLimited,
      isMock: false,
      note:
        rateLimited || (!hasToken && listData.length > detailLimit)
          ? rateLimited
            ? 'Add a GitHub token for deeper commit churn'
            : `Scanned ${detailedFetched} latest commits · add a token for 12+`
          : undefined,
    })

    activityCache.set(cacheKey, result)
    return result
  } catch {
    return aggregateActivity([], {
      detailedCommitsFetched: 0,
      rateLimited: false,
      isMock: false,
      note: 'Add a GitHub token for deeper commit churn',
    })
  }
}
