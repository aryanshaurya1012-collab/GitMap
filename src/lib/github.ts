import type { RepoData, RepoFile } from '../types/repo'
import { classifyFile } from './format'

export const TOKEN_STORAGE_KEY = 'gitmap:github-token'
export const MAX_RENDERED_FILES = 500

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.turbo',
  'coverage',
  '.cache',
  '__pycache__',
])

const IGNORED_FILENAMES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'cargo.lock',
  'poetry.lock',
  'gemfile.lock',
  'composer.lock',
  '.ds_store',
])

const IGNORED_EXTENSIONS = new Set([
  // Images
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.bmp',
  '.ico',
  '.avif',
  '.tiff',
  '.tif',
  '.psd',
  '.ai',
  // Fonts
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  // Media / binaries / archives
  '.mp4',
  '.mov',
  '.webm',
  '.avi',
  '.mp3',
  '.wav',
  '.ogg',
  '.flac',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.rar',
  '.7z',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.wasm',
  '.map',
  '.bin',
  '.db',
  '.sqlite',
  '.sqlite3',
])

export interface ParsedRepoRef {
  owner: string
  repo: string
  fullName: string
}

export class GitHubError extends Error {
  status?: number
  isRateLimit: boolean

  constructor(message: string, status?: number, isRateLimit = false) {
    super(message)
    this.name = 'GitHubError'
    this.status = status
    this.isRateLimit = isRateLimit
  }
}

export function getSavedToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function saveToken(token: string): void {
  try {
    const trimmed = token.trim()
    if (trimmed) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, trimmed)
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota/access errors
  }
}

export function parseRepoInput(input: string): ParsedRepoRef | null {
  const cleaned = input.trim().replace(/\.git$/i, '').replace(/\/+$/, '')
  if (!cleaned) return null

  const ownerRepoPattern = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/

  if (ownerRepoPattern.test(cleaned)) {
    const [owner, repo] = cleaned.split('/')
    return { owner, repo, fullName: `${owner}/${repo}` }
  }

  try {
    const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`
    const url = new URL(withProtocol)
    if (!url.hostname.toLowerCase().endsWith('github.com')) {
      return null
    }
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts.length < 2) return null
    const owner = parts[0]
    const repo = parts[1].replace(/\.git$/i, '')
    if (!owner || !repo) return null
    return { owner, repo, fullName: `${owner}/${repo}` }
  } catch {
    return null
  }
}

export function shouldIgnorePath(path: string): boolean {
  const segments = path.split('/')
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return true
    }
  }

  const fileName = (segments[segments.length - 1] ?? '').toLowerCase()
  if (IGNORED_FILENAMES.has(fileName)) {
    return true
  }

  const dotIdx = fileName.lastIndexOf('.')
  if (dotIdx > 0) {
    const ext = fileName.slice(dotIdx)
    if (IGNORED_EXTENSIONS.has(ext)) {
      return true
    }
  }

  return false
}

export function getDistrictName(path: string): string {
  const slashIdx = path.indexOf('/')
  if (slashIdx === -1) return 'root'
  return path.slice(0, slashIdx)
}

export function toRepoFile(
  path: string,
  size: number,
  sha?: string,
  htmlUrlBase?: string,
): RepoFile {
  const segments = path.split('/')
  const name = segments[segments.length - 1] ?? path
  const district = getDistrictName(path)
  const classified = classifyFile(path)

  return {
    path,
    name,
    district,
    extension: classified.extension,
    size: Math.max(0, size || 0),
    sha,
    url: htmlUrlBase ? `${htmlUrlBase}/${path}` : undefined,
    category: classified.category,
    languageLabel: classified.languageLabel,
    color: classified.color,
  }
}

interface GitHubRepoResponse {
  name: string
  full_name: string
  description: string | null
  default_branch: string
  stargazers_count: number
  forks_count: number
  open_issues_count: number
  language: string | null
  html_url: string
  owner: { login: string }
}

interface GitHubTreeItem {
  path: string
  type: 'blob' | 'tree' | 'commit'
  size?: number
  sha: string
}

interface GitHubTreeResponse {
  tree: GitHubTreeItem[]
  truncated?: boolean
}

function buildHeaders(token?: string): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  }
  const effectiveToken = token?.trim()
  if (effectiveToken) {
    headers.Authorization = `Bearer ${effectiveToken}`
  }
  return headers
}

async function handleResponseError(response: Response, repoFullName: string): Promise<never> {
  const remaining = response.headers.get('x-ratelimit-remaining')
  const resetHeader = response.headers.get('x-ratelimit-reset')

  if (response.status === 403 && remaining === '0') {
    let resetNote = ''
    if (resetHeader) {
      const minutes = Math.max(1, Math.ceil((Number(resetHeader) * 1000 - Date.now()) / 60_000))
      resetNote = ` (resets in ~${minutes} min)`
    }
    throw new GitHubError(
      `GitHub API rate limit reached${resetNote}. Add a free Personal Access Token in the Token menu or switch back to Demo mode.`,
      403,
      true,
    )
  }

  if (response.status === 401) {
    throw new GitHubError(
      'GitHub rejected the Personal Access Token (401 Unauthorized). Check or clear your saved token and try again.',
      401,
      false,
    )
  }

  if (response.status === 404) {
    throw new GitHubError(
      `Repository "${repoFullName}" was not found or is private. Double-check the owner/repo name.`,
      404,
      false,
    )
  }

  if (response.status === 429) {
    throw new GitHubError(
      'Too many requests sent to GitHub API (429). Wait a moment, add a token, or explore Demo mode.',
      429,
      true,
    )
  }

  let apiMessage = ''
  try {
    const body = (await response.json()) as { message?: string }
    if (body?.message) apiMessage = body.message
  } catch {
    // ignore JSON parse failure
  }

  throw new GitHubError(
    apiMessage || `GitHub API request failed with status ${response.status}.`,
    response.status,
    false,
  )
}

export async function fetchGitHubRepo(input: string, token?: string): Promise<RepoData> {
  const parsed = parseRepoInput(input)
  if (!parsed) {
    throw new GitHubError('Enter a valid repository like "owner/repo" or "https://github.com/owner/repo".')
  }

  const headers = buildHeaders(token)
  const repoRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
    { headers },
  )

  if (!repoRes.ok) {
    await handleResponseError(repoRes, parsed.fullName)
  }

  const repoMeta = (await repoRes.json()) as GitHubRepoResponse
  const branch = repoMeta.default_branch || 'main'

  const treeRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(repoMeta.owner.login)}/${encodeURIComponent(repoMeta.name)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers },
  )

  if (!treeRes.ok) {
    await handleResponseError(treeRes, repoMeta.full_name)
  }

  const treeData = (await treeRes.json()) as GitHubTreeResponse
  const rawBlobs = (treeData.tree ?? []).filter((item) => item.type === 'blob')

  let filteredOutCount = 0
  const blobBaseUrl = `${repoMeta.html_url}/blob/${branch}`
  const keptFiles: RepoFile[] = []

  for (const item of rawBlobs) {
    if (shouldIgnorePath(item.path)) {
      filteredOutCount += 1
      continue
    }
    keptFiles.push(toRepoFile(item.path, item.size ?? 0, item.sha, blobBaseUrl))
  }

  const totalSourceFiles = keptFiles.length
  const wasCapped = keptFiles.length > MAX_RENDERED_FILES
  const finalFiles = wasCapped
    ? [...keptFiles].sort((a, b) => b.size - a.size).slice(0, MAX_RENDERED_FILES)
    : keptFiles

  return {
    meta: {
      owner: repoMeta.owner.login,
      repo: repoMeta.name,
      fullName: repoMeta.full_name,
      description: repoMeta.description,
      defaultBranch: branch,
      stars: typeof repoMeta.stargazers_count === 'number' ? repoMeta.stargazers_count : null,
      forksCount: typeof repoMeta.forks_count === 'number' ? repoMeta.forks_count : undefined,
      openIssuesCount:
        typeof repoMeta.open_issues_count === 'number' ? repoMeta.open_issues_count : undefined,
      primaryLanguage: repoMeta.language,
      htmlUrl: repoMeta.html_url,
      isDemo: false,
    },
    files: finalFiles,
    totalSourceFiles,
    filteredOutCount,
    wasCapped,
    capLimit: MAX_RENDERED_FILES,
    isTruncatedByGitHub: Boolean(treeData.truncated),
  }
}
