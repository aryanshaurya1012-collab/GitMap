import type { RepoData } from '../types/repo'
import { MAX_RENDERED_FILES, toRepoFile } from '../lib/github'

/**
 * Realistic offline full-stack TypeScript monorepo (`pulse-cloud/platform`).
 * Every file carries authentic code and real relative imports/exports so
 * Phase 2's code viewer, import parser, blast radius, and 3D arcs work completely offline.
 */
const DEMO_SOURCES: Record<string, string> = {
  'package.json': `{
  "name": "@pulse-cloud/platform",
  "version": "2.4.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "test": "vitest run",
    "db:migrate": "prisma migrate dev"
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^3.24.1",
    "lucide-react": "^0.470.0",
    "@prisma/client": "^6.2.0"
  }
}`,
  'tsconfig.json': `{
  "extends": "./packages/config/tsconfig.base.json",
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@core/*": ["src/*"],
      "@ui/*": ["packages/ui/*"]
    }
  },
  "include": ["src", "apps/src", "server", "packages", "tests"]
}`,
  'turbo.json': `{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "dev": { "cache": false, "persistent": true },
    "test": { "dependsOn": ["build"] }
  }
}`,
  'vite.config.ts': `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 3000 },
  build: { target: 'es2022', sourcemap: true },
})
`,
  'docker-compose.yml': `services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: pulse
      POSTGRES_PASSWORD: dev
    ports:
      - "5432:5432"
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
`,
  'Dockerfile': `FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json turbo.json ./
COPY src ./src
COPY apps ./apps
COPY server ./server
RUN npm ci && npm run build

FROM node:22-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
EXPOSE 8080
CMD ["node", "dist/server/index.js"]
`,
  'README.md': `# Pulse Cloud Platform

Full-stack TypeScript cloud workspace featuring a React dashboard, modular API server,
shared UI kit, Prisma database layer, Go edge proxy, and Rust content hasher.

## Quick Start

\`\`\`bash
npm install
docker compose up -d
npm run dev
\`\`\`

## Architecture
- \`apps/src/\` — Web dashboard routes, hooks, and visualizations
- \`src/\` — Core domain store, API client, validators, and types
- \`server/\` — HTTP router, middleware, services, and edge workers
- \`packages/\` — Shared UI components and tsconfig presets
- \`prisma/\` — Database schema and SQL migrations
`,
  '.eslintrc.json': `{
  "root": true,
  "extends": ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  "ignorePatterns": ["dist", "node_modules"]
}`,

  // ---- apps/src (Frontend) ----
  'apps/src/main.tsx': `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles/globals.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
`,
  'apps/src/App.tsx': `import { useState } from 'react'
import { Navbar } from './components/Navbar'
import { Sidebar } from './components/Sidebar'
import { CommandPalette } from './components/CommandPalette'
import { ToastProvider } from './components/ToastProvider'
import { DashboardPage } from './routes/DashboardPage'
import { ProjectsPage } from './routes/ProjectsPage'
import { SettingsPage } from './routes/SettingsPage'
import { BillingPage } from './routes/BillingPage'
import { AuthPage } from './routes/AuthPage'
import { useAuth } from './hooks/useAuth'

export type RouteKey = 'dashboard' | 'projects' | 'settings' | 'billing'

export function App() {
  const { user } = useAuth()
  const [route, setRoute] = useState<RouteKey>('dashboard')

  if (!user) return <AuthPage />

  return (
    <ToastProvider>
      <div className="app-shell">
        <Sidebar active={route} onNavigate={setRoute} />
        <main className="app-content">
          <Navbar userName={user.name} />
          {route === 'dashboard' && <DashboardPage />}
          {route === 'projects' && <ProjectsPage />}
          {route === 'settings' && <SettingsPage />}
          {route === 'billing' && <BillingPage />}
        </main>
        <CommandPalette onNavigate={setRoute} />
      </div>
    </ToastProvider>
  )
}
`,
  'apps/src/routes/DashboardPage.tsx': `import { useEffect } from 'react'
import { MetricsChart } from '../components/MetricsChart'
import { DeploymentTable } from '../components/DeploymentTable'
import { useWebSocket } from '../hooks/useWebSocket'
import { useStore } from '../../../src/state/store'
import { selectActiveProjects } from '../../../src/state/selectors'
import { apiClient } from '../../../src/lib/apiClient'
import { formatRelativeTime } from '../../../src/lib/dateUtils'

export function DashboardPage() {
  const projects = useStore(selectActiveProjects)
  const setProjects = useStore((s) => s.setProjects)
  const { lastEvent, connected } = useWebSocket('/ws/deployments')

  useEffect(() => {
    void apiClient.listProjects().then(setProjects)
  }, [setProjects])

  return (
    <section className="page-grid">
      <header className="page-header">
        <h1>Overview</h1>
        <span>{connected ? 'Live stream connected' : 'Reconnecting...'}</span>
        {lastEvent && <small>{formatRelativeTime(lastEvent.timestamp)}</small>}
      </header>
      <MetricsChart series={projects.map((p) => p.requestsPerMin)} />
      <DeploymentTable projects={projects} />
    </section>
  )
}
`,
  'apps/src/routes/ProjectsPage.tsx': `import { useState } from 'react'
import { Button } from '../../../packages/ui/Button'
import { Dialog } from '../../../packages/ui/Dialog'
import { Input } from '../../../packages/ui/Input'
import { useStore } from '../../../src/state/store'
import { validateProjectName } from '../../../src/lib/validator'
import { apiClient } from '../../../src/lib/apiClient'
import { useToast } from '../components/ToastProvider'

export function ProjectsPage() {
  const projects = useStore((s) => s.projects)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const { pushToast } = useToast()

  async function handleCreate() {
    const check = validateProjectName(name)
    if (!check.ok) {
      pushToast(check.error, 'error')
      return
    }
    await apiClient.createProject({ name })
    setOpen(false)
    setName('')
    pushToast('Project created', 'success')
  }

  return (
    <section className="page-grid">
      <Button onClick={() => setOpen(true)}>New Project</Button>
      <div className="project-list">
        {projects.map((project) => (
          <article key={project.id}>{project.name}</article>
        ))}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Create Project">
        <Input value={name} onChange={setName} placeholder="edge-gateway" />
        <Button onClick={handleCreate}>Create</Button>
      </Dialog>
    </section>
  )
}
`,
  'apps/src/routes/SettingsPage.tsx': `import { useState } from 'react'
import { Button } from '../../../packages/ui/Button'
import { Input } from '../../../packages/ui/Input'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../components/ToastProvider'
import { sanitizeSlug } from '../../../src/lib/formatters'

export function SettingsPage() {
  const { user, refreshSession } = useAuth()
  const { pushToast } = useToast()
  const [workspaceSlug, setWorkspaceSlug] = useState(user?.workspace ?? 'acme')

  function handleSave() {
    const clean = sanitizeSlug(workspaceSlug)
    setWorkspaceSlug(clean)
    void refreshSession()
    pushToast(\`Saved workspace "\${clean}"\`, 'success')
  }

  return (
    <section className="settings-card">
      <h2>Workspace Settings</h2>
      <Input value={workspaceSlug} onChange={setWorkspaceSlug} label="Slug" />
      <Button onClick={handleSave}>Save Changes</Button>
    </section>
  )
}
`,
  'apps/src/routes/BillingPage.tsx': `import { Button } from '../../../packages/ui/Button'
import { formatCurrency } from '../../../src/lib/formatters'
import { apiClient } from '../../../src/lib/apiClient'
import { useToast } from '../components/ToastProvider'
import type { Invoice } from '../../../src/types/models'

const SAMPLE_INVOICES: Invoice[] = [
  { id: 'inv_01', amountCents: 4900, status: 'paid', period: '2026-11' },
  { id: 'inv_02', amountCents: 4900, status: 'paid', period: '2026-12' },
]

export function BillingPage() {
  const { pushToast } = useToast()

  async function upgradePlan() {
    await apiClient.post('/billing/upgrade', { plan: 'pro' })
    pushToast('Upgraded to Pro plan', 'success')
  }

  return (
    <section className="billing-grid">
      <h2>Billing &amp; Usage</h2>
      <Button onClick={upgradePlan}>Upgrade to Pro</Button>
      <ul>
        {SAMPLE_INVOICES.map((inv) => (
          <li key={inv.id}>
            {inv.period} — {formatCurrency(inv.amountCents)} ({inv.status})
          </li>
        ))}
      </ul>
    </section>
  )
}
`,
  'apps/src/routes/AuthPage.tsx': `import { useState } from 'react'
import { Button } from '../../../packages/ui/Button'
import { Input } from '../../../packages/ui/Input'
import { useAuth } from '../hooks/useAuth'
import { validateEmail } from '../../../src/lib/validator'

export function AuthPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!validateEmail(email)) {
      setError('Enter a valid work email address.')
      return
    }
    setError(null)
    await signIn(email)
  }

  return (
    <div className="auth-layout">
      <h1>Sign in to Pulse Cloud</h1>
      <Input value={email} onChange={setEmail} placeholder="you@company.com" />
      {error && <p className="error-text">{error}</p>}
      <Button onClick={submit}>Continue</Button>
    </div>
  )
}
`,
  'apps/src/components/Navbar.tsx': `import { Button } from '../../../packages/ui/Button'
import { useAuth } from '../hooks/useAuth'

export interface NavbarProps {
  userName: string
}

export function Navbar({ userName }: NavbarProps) {
  const { signOut } = useAuth()

  return (
    <header className="navbar">
      <span className="brand">Pulse Cloud</span>
      <div className="navbar-actions">
        <span>{userName}</span>
        <Button variant="ghost" onClick={signOut}>
          Sign out
        </Button>
      </div>
    </header>
  )
}
`,
  'apps/src/components/Sidebar.tsx': `import type { RouteKey } from '../App'
import { selectTotalErrors } from '../../../src/state/selectors'
import { useStore } from '../../../src/state/store'

export interface SidebarProps {
  active: RouteKey
  onNavigate: (route: RouteKey) => void
}

const ITEMS: Array<{ key: RouteKey; label: string }> = [
  { key: 'dashboard', label: 'Overview' },
  { key: 'projects', label: 'Projects' },
  { key: 'billing', label: 'Billing' },
  { key: 'settings', label: 'Settings' },
]

export function Sidebar({ active, onNavigate }: SidebarProps) {
  const errorCount = useStore(selectTotalErrors)

  return (
    <nav className="sidebar">
      {ITEMS.map((item) => (
        <button
          key={item.key}
          data-active={active === item.key}
          onClick={() => onNavigate(item.key)}
        >
          {item.label}
          {item.key === 'dashboard' && errorCount > 0 && <em>{errorCount}</em>}
        </button>
      ))}
    </nav>
  )
}
`,
  'apps/src/components/CommandPalette.tsx': `import { useEffect, useState } from 'react'
import { Dialog } from '../../../packages/ui/Dialog'
import { Input } from '../../../packages/ui/Input'
import type { RouteKey } from '../App'

export function CommandPalette({ onNavigate }: { onNavigate: (r: RouteKey) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const commands: Array<{ label: string; route: RouteKey }> = [
    { label: 'Go to Overview', route: 'dashboard' },
    { label: 'Open Projects', route: 'projects' },
    { label: 'Manage Billing', route: 'billing' },
    { label: 'Workspace Settings', route: 'settings' },
  ]

  const matches = commands.filter((c) => c.label.toLowerCase().includes(query.toLowerCase()))

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Command Palette">
      <Input value={query} onChange={setQuery} placeholder="Jump to..." />
      {matches.map((cmd) => (
        <button
          key={cmd.route}
          onClick={() => {
            onNavigate(cmd.route)
            setOpen(false)
          }}
        >
          {cmd.label}
        </button>
      ))}
    </Dialog>
  )
}
`,
  'apps/src/components/MetricsChart.tsx': `import { useMemo } from 'react'
import { formatCompact } from '../../../src/lib/formatters'

export interface MetricsChartProps {
  series: number[]
}

export function MetricsChart({ series }: MetricsChartProps) {
  const stats = useMemo(() => {
    const peak = Math.max(1, ...series)
    const total = series.reduce((acc, n) => acc + n, 0)
    return { peak, total }
  }, [series])

  return (
    <div className="metrics-chart">
      <div className="metrics-summary">
        <span>Total req/min</span>
        <strong>{formatCompact(stats.total)}</strong>
      </div>
      <div className="bars">
        {series.map((val, i) => (
          <div
            key={i}
            className="bar"
            style={{ height: \`\${Math.max(8, (val / stats.peak) * 100)}%\` }}
          />
        ))}
      </div>
    </div>
  )
}
`,
  'apps/src/components/DeploymentTable.tsx': `import { DataGrid } from '../../../packages/ui/DataGrid'
import { formatRelativeTime } from '../../../src/lib/dateUtils'
import type { Project } from '../../../src/types/models'

export function DeploymentTable({ projects }: { projects: Project[] }) {
  return (
    <DataGrid
      rows={projects}
      columns={[
        { key: 'name', label: 'Project' },
        { key: 'region', label: 'Region' },
        { key: 'status', label: 'Status' },
        {
          key: 'updatedAt',
          label: 'Last Deploy',
          render: (row) => formatRelativeTime(row.updatedAt),
        },
      ]}
    />
  )
}
`,
  'apps/src/components/ToastProvider.tsx': `import { createContext, useCallback, useContext, useState } from 'react'
import type { ReactNode } from 'react'

export type ToastTone = 'info' | 'success' | 'error'

interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

interface ToastContextValue {
  pushToast: (message: string, tone?: ToastTone) => void
}

const ToastContext = createContext<ToastContextValue>({ pushToast: () => {} })

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const pushToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now()
    setItems((prev) => [...prev, { id, message, tone }])
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id))
    }, 3200)
  }, [])

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="toast-stack">
        {items.map((item) => (
          <div key={item.id} className={\`toast toast-\${item.tone}\`}>
            {item.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
`,
  'apps/src/hooks/useAuth.ts': `import { useCallback, useState } from 'react'
import { apiClient } from '../../../src/lib/apiClient'
import { readSessionToken, writeSessionToken } from '../../../src/lib/auth'
import type { User } from '../../../src/types/models'

export function useAuth() {
  const [user, setUser] = useState<User | null>(() => {
    return readSessionToken()
      ? { id: 'usr_1', name: 'Aryan', email: 'aryan@pulse.cloud', workspace: 'pulse' }
      : null
  })

  const signIn = useCallback(async (email: string) => {
    const res = await apiClient.post<{ token: string; user: User }>('/auth/login', { email })
    writeSessionToken(res.token)
    setUser(res.user)
  }, [])

  const signOut = useCallback(() => {
    writeSessionToken(null)
    setUser(null)
  }, [])

  const refreshSession = useCallback(async () => {
    const profile = await apiClient.get<User>('/auth/me')
    setUser(profile)
  }, [])

  return { user, signIn, signOut, refreshSession }
}
`,
  'apps/src/hooks/useWebSocket.ts': `import { useEffect, useState } from 'react'
import { createCache } from '../../../src/lib/cache'

export interface StreamEvent {
  type: 'deploy.ready' | 'deploy.failed'
  projectId: string
  timestamp: number
}

const eventCache = createCache<StreamEvent>(50)

export function useWebSocket(endpoint: string) {
  const [connected, setConnected] = useState(false)
  const [lastEvent, setLastEvent] = useState<StreamEvent | null>(null)

  useEffect(() => {
    const ws = new WebSocket(\`wss://api.pulse.cloud\${endpoint}\`)
    ws.onopen = () => setConnected(true)
    ws.onclose = () => setConnected(false)
    ws.onmessage = (msg) => {
      const payload = JSON.parse(msg.data) as StreamEvent
      eventCache.set(payload.projectId, payload)
      setLastEvent(payload)
    }
    return () => ws.close()
  }, [endpoint])

  return { connected, lastEvent }
}
`,
  'apps/src/styles/globals.css': `@import "./tokens.scss";
@import "./animations.css";

body {
  margin: 0;
  font-family: var(--font-sans);
  background: var(--bg-canvas);
  color: var(--text-primary);
}
.app-shell {
  display: grid;
  grid-template-columns: 240px 1fr;
  min-height: 100vh;
}
`,
  'apps/src/styles/tokens.scss': `:root {
  --font-sans: "Inter", system-ui, sans-serif;
  --bg-canvas: #090d16;
  --bg-surface: #0f172a;
  --text-primary: #f1f5f9;
  --accent-sky: #38bdf8;
}
`,
  'apps/src/styles/animations.css': `@keyframes pulseRing {
  0%, 100% { opacity: 0.6; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.06); }
}
.toast {
  animation: pulseRing 220ms ease-out;
}
`,

  // ---- src (Core domain) ----
  'src/index.ts': `export * from './types/models'
export * from './types/api'
export { apiClient } from './lib/apiClient'
export { useStore } from './state/store'
export * from './state/selectors'
`,
  'src/lib/apiClient.ts': `import { readSessionToken } from './auth'
import { createCache } from './cache'
import type { ApiResponse, CreateProjectPayload } from '../types/api'
import type { Project } from '../types/models'

const responseCache = createCache<unknown>(100)

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = readSessionToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: \`Bearer \${token}\` } : {}),
  }

  const res = await fetch(\`/api\${path}\`, { ...init, headers })
  if (!res.ok) throw new Error(\`API error \${res.status}\`)
  const body = (await res.json()) as ApiResponse<T>
  return body.data
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, payload: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(payload) }),
  listProjects: async () => {
    const cached = responseCache.get('projects') as Project[] | undefined
    if (cached) return cached
    const data = await request<Project[]>('/projects')
    responseCache.set('projects', data)
    return data
  },
  createProject: (payload: CreateProjectPayload) =>
    request<Project>('/projects', { method: 'POST', body: JSON.stringify(payload) }),
}
`,
  'src/lib/auth.ts': `import type { User } from '../types/models'

const TOKEN_KEY = 'pulse:session-token'

export function readSessionToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function writeSessionToken(token: string | null): void {
  if (!token) {
    localStorage.removeItem(TOKEN_KEY)
  } else {
    localStorage.setItem(TOKEN_KEY, token)
  }
}

export function verifyJwtHeader(header?: string): User | null {
  if (!header?.startsWith('Bearer ')) return null
  return { id: 'usr_1', name: 'Aryan', email: 'aryan@pulse.cloud', workspace: 'pulse' }
}
`,
  'src/lib/cache.ts': `export interface LruCache<V> {
  get: (key: string) => V | undefined
  set: (key: string, value: V) => void
  clear: () => void
}

export function createCache<V>(maxSize = 64): LruCache<V> {
  const store = new Map<string, V>()
  return {
    get(key) {
      const value = store.get(key)
      if (value !== undefined) {
        store.delete(key)
        store.set(key, value)
      }
      return value
    },
    set(key, value) {
      if (store.size >= maxSize) {
        const oldest = store.keys().next().value
        if (oldest !== undefined) store.delete(oldest)
      }
      store.set(key, value)
    },
    clear() {
      store.clear()
    },
  }
}
`,
  'src/lib/validator.ts': `import { z } from 'zod'

export const projectSchema = z.object({
  name: z.string().min(3).max(40),
})

export function validateEmail(email: string): boolean {
  return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim())
}

export function validateProjectName(
  name: string,
): { ok: true } | { ok: false; error: string } {
  const result = projectSchema.safeParse({ name })
  if (result.success) return { ok: true }
  return { ok: false, error: 'Project name must be 3–40 characters.' }
}
`,
  'src/lib/dateUtils.js': `export function formatRelativeTime(timestamp) {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSec < 60) return \`\${diffSec}s ago\`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return \`\${diffMin}m ago\`
  return \`\${Math.floor(diffMin / 60)}h ago\`
}

export function isExpired(timestamp, ttlMs) {
  return Date.now() - timestamp > ttlMs
}
`,
  'src/lib/formatters.js': `export function formatCompact(value) {
  if (value >= 1000000) return \`\${(value / 1000000).toFixed(1)}M\`
  if (value >= 1000) return \`\${(value / 1000).toFixed(1)}k\`
  return String(value)
}

export function formatCurrency(cents) {
  return \`$\${(cents / 100).toFixed(2)}\`
}

export function sanitizeSlug(input) {
  return String(input).toLowerCase().replace(/[^a-z0-9-]/g, '-')
}
`,
  'src/state/store.ts': `import type { Project } from '../types/models'

export interface AppState {
  projects: Project[]
  setProjects: (next: Project[]) => void
}

let state: AppState = {
  projects: [],
  setProjects(next) {
    state = { ...state, projects: next }
  },
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return selector(state)
}
`,
  'src/state/selectors.ts': `import type { AppState } from './store'
import type { Project } from '../types/models'

export function selectActiveProjects(state: AppState): Project[] {
  return state.projects.filter((p) => p.status !== 'archived')
}

export function selectTotalErrors(state: AppState): number {
  return state.projects.filter((p) => p.status === 'failed').length
}
`,
  'src/types/models.ts': `export interface User {
  id: string
  name: string
  email: string
  workspace: string
}

export interface Project {
  id: string
  name: string
  region: string
  status: 'active' | 'deploying' | 'failed' | 'archived'
  requestsPerMin: number
  updatedAt: number
}

export interface Invoice {
  id: string
  amountCents: number
  status: 'paid' | 'open'
  period: string
}
`,
  'src/types/api.ts': `export interface ApiResponse<T> {
  ok: boolean
  data: T
  requestId: string
}

export interface CreateProjectPayload {
  name: string
  region?: string
}
`,

  // ---- server (Backend API) ----
  'server/index.ts': `import { createRouter } from './router'
import { createContext } from './context'
import { authMiddleware } from './middleware/auth'
import { rateLimitMiddleware } from './middleware/rateLimit'

export async function startServer(port = 8080) {
  const router = createRouter({
    contextFactory: createContext,
    middleware: [rateLimitMiddleware, authMiddleware],
  })
  console.log(\`Pulse API listening on :\${port}\`)
  return router
}
`,
  'server/router.ts': `import { billingService } from './services/billingService'
import { projectService } from './services/projectService'
import { notificationService } from './services/notificationService'
import { handleWebhook } from './services/webhookHandler'
import { validateProjectName } from '../src/lib/validator'
import type { RequestContext } from './context'

export interface RouterOptions {
  contextFactory: () => RequestContext
  middleware: Array<(ctx: RequestContext) => boolean>
}

export function createRouter(options: RouterOptions) {
  return {
    async dispatch(path: string, body: unknown) {
      const ctx = options.contextFactory()
      for (const mw of options.middleware) {
        if (!mw(ctx)) return { status: 403 }
      }
      if (path === '/projects') {
        const name = String((body as { name?: string })?.name ?? '')
        if (!validateProjectName(name).ok) return { status: 400 }
        const created = await projectService.create(ctx, name)
        await notificationService.sendDeployAlert(created.id)
        return { status: 201, data: created }
      }
      if (path === '/billing/upgrade') {
        return billingService.upgradeWorkspace(ctx)
      }
      if (path === '/webhooks/stripe') {
        return handleWebhook(body)
      }
      return { status: 404 }
    },
  }
}
`,
  'server/context.ts': `import type { User } from '../src/types/models'

export interface RequestContext {
  requestId: string
  user: User | null
  ip: string
}

export function createContext(): RequestContext {
  return {
    requestId: crypto.randomUUID(),
    user: null,
    ip: '127.0.0.1',
  }
}
`,
  'server/middleware/auth.ts': `import { verifyJwtHeader } from '../../src/lib/auth'
import type { RequestContext } from '../context'

export function authMiddleware(ctx: RequestContext): boolean {
  const user = verifyJwtHeader('Bearer demo-token')
  ctx.user = user
  return Boolean(user)
}
`,
  'server/middleware/rateLimit.ts': `import { createCache } from '../../src/lib/cache'
import { isExpired } from '../../src/lib/dateUtils'
import type { RequestContext } from '../context'

const buckets = createCache<{ count: number; startedAt: number }>(500)

export function rateLimitMiddleware(ctx: RequestContext): boolean {
  const now = Date.now()
  const existing = buckets.get(ctx.ip)
  if (!existing || isExpired(existing.startedAt, 60_000)) {
    buckets.set(ctx.ip, { count: 1, startedAt: now })
    return true
  }
  existing.count += 1
  return existing.count <= 120
}
`,
  'server/services/billingService.ts': `import type { RequestContext } from '../context'
import { formatCurrency } from '../../src/lib/formatters'
import { notificationService } from './notificationService'

export const billingService = {
  async upgradeWorkspace(ctx: RequestContext) {
    const label = formatCurrency(4900)
    await notificationService.sendBillingReceipt(ctx.user?.email ?? '', label)
    return { status: 200, plan: 'pro', price: label }
  },
}
`,
  'server/services/projectService.ts': `import type { RequestContext } from '../context'
import type { Project } from '../../src/types/models'
import { createCache } from '../../src/lib/cache'

const cache = createCache<Project>(200)

export const projectService = {
  async create(_ctx: RequestContext, name: string): Promise<Project> {
    const project: Project = {
      id: \`prj_\${Date.now()}\`,
      name,
      region: 'iad1',
      status: 'active',
      requestsPerMin: 120,
      updatedAt: Date.now(),
    }
    cache.set(project.id, project)
    return project
  },
}
`,
  'server/services/notificationService.ts': `export const notificationService = {
  async sendDeployAlert(projectId: string) {
    console.log(\`[notify] deploy ready: \${projectId}\`)
  },
  async sendBillingReceipt(email: string, amount: string) {
    console.log(\`[notify] receipt \${amount} sent to \${email}\`)
  },
}
`,
  'server/services/webhookHandler.ts': `import { billingService } from './billingService'
import { createContext } from '../context'

export async function handleWebhook(payload: unknown) {
  const evt = payload as { type?: string }
  if (evt?.type === 'invoice.paid') {
    await billingService.upgradeWorkspace(createContext())
  }
  return { received: true }
}
`,
  'server/jobs/cleanupWorker.ts': `import { isExpired } from '../../src/lib/dateUtils'

export function pruneStaleRecords(timestamps: number[], ttlMs = 86_400_000): number[] {
  return timestamps.filter((ts) => !isExpired(ts, ttlMs))
}
`,
  'server/jobs/analyticsRollup.py': `"""Nightly rollup aggregator for deployment latency metrics."""
from datetime import datetime

def rollup_hourly(rows: list[dict]) -> dict:
    total = sum(r.get("requests", 0) for r in rows)
    return {
        "generated_at": datetime.utcnow().isoformat(),
        "total_requests": total,
    }
`,
  'server/edge/proxy.go': `package edge

import "net/http"

func ProxyHandler(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("X-Pulse-Edge", "iad1")
    w.WriteHeader(http.StatusOK)
}
`,
  'server/edge/hasher.rs': `/// Fast FNV-1a content hasher used for artifact deduplication.
pub fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in bytes {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}
`,

  // ---- packages (Shared UI & Config) ----
  'packages/ui/Button.tsx': `import type { ButtonHTMLAttributes } from 'react'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost'
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return <button className={\`btn btn-\${variant} \${className}\`} {...props} />
}
`,
  'packages/ui/Dialog.tsx': `import type { ReactNode } from 'react'
import { Button } from './Button'

export interface DialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

export function Dialog({ open, title, onClose, children }: DialogProps) {
  if (!open) return null
  return (
    <div className="dialog-backdrop">
      <div className="dialog-card">
        <header>
          <h3>{title}</h3>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </header>
        {children}
      </div>
    </div>
  )
}
`,
  'packages/ui/DataGrid.tsx': `import type { ReactNode } from 'react'

export interface ColumnDef<T> {
  key: keyof T & string
  label: string
  render?: (row: T) => ReactNode
}

export function DataGrid<T extends { id: string }>({
  rows,
  columns,
}: {
  rows: T[]
  columns: ColumnDef<T>[]
}) {
  return (
    <table className="data-grid">
      <thead>
        <tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            {columns.map((c) => (
              <td key={c.key}>{c.render ? c.render(row) : String(row[c.key])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
`,
  'packages/ui/Input.tsx': `export interface InputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
}

export function Input({ value, onChange, placeholder, label }: InputProps) {
  return (
    <label className="input-field">
      {label && <span>{label}</span>}
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
`,
  'packages/config/env.json': `{
  "API_BASE_URL": "https://api.pulse.cloud",
  "DEFAULT_REGION": "iad1",
  "ENABLE_EDGE_CACHE": true
}`,
  'packages/config/tsconfig.base.json': `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "strict": true,
    "skipLibCheck": true
  }
}`,

  // ---- prisma ----
  'prisma/schema.prisma': `datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Project {
  id        String   @id @default(cuid())
  name      String   @unique
  region    String   @default("iad1")
  createdAt DateTime @default(now())
}
`,
  'prisma/seed.ts': `import { PrismaClient } from '@prisma/client'
import { sanitizeSlug } from '../src/lib/formatters'

const prisma = new PrismaClient()

export async function seed() {
  const names = ['Core API', 'Marketing Site', 'Edge Proxy']
  for (const raw of names) {
    await prisma.project.upsert({
      where: { name: sanitizeSlug(raw) },
      update: {},
      create: { name: sanitizeSlug(raw) },
    })
  }
}
`,
  'prisma/migrations/001_init.sql': `CREATE TABLE "Project" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "region" TEXT NOT NULL DEFAULT 'iad1',
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
`,
  'prisma/migrations/002_billing.sql': `CREATE TABLE "Invoice" (
  "id" TEXT PRIMARY KEY,
  "amountCents" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open'
);
`,

  // ---- scripts ----
  'scripts/deploy.sh': `#!/usr/bin/env bash
set -euo pipefail
echo "Building Pulse Cloud..."
npm run build
echo "Deploying edge workers..."
`,
  'scripts/migrate.py': `"""Runs pending SQL migrations safely."""
import pathlib

def list_migrations(directory: str = "prisma/migrations") -> list[str]:
    return sorted(p.name for p in pathlib.Path(directory).glob("*.sql"))
`,
  'scripts/seedAnalytics.py': `"""Seeds synthetic hourly traffic records for staging."""
import random

def generate_samples(hours: int = 24) -> list[int]:
    return [random.randint(120, 980) for _ in range(hours)]
`,
  'scripts/healthcheck.go': `package main

import (
    "fmt"
    "net/http"
)

func main() {
    resp, err := http.Get("http://127.0.0.1:8080/health")
    if err != nil {
        panic(err)
    }
    fmt.Println("Status:", resp.StatusCode)
}
`,

  // ---- tests ----
  'tests/auth.spec.ts': `import { describe, expect, it } from 'vitest'
import { verifyJwtHeader } from '../src/lib/auth'

describe('auth', () => {
  it('verifies bearer headers', () => {
    expect(verifyJwtHeader('Bearer demo')?.email).toBe('aryan@pulse.cloud')
    expect(verifyJwtHeader(undefined)).toBeNull()
  })
})
`,
  'tests/billing.spec.ts': `import { describe, expect, it } from 'vitest'
import { billingService } from '../server/services/billingService'
import { createContext } from '../server/context'

describe('billingService', () => {
  it('upgrades a workspace to pro', async () => {
    const res = await billingService.upgradeWorkspace(createContext())
    expect(res.plan).toBe('pro')
  })
})
`,
  'tests/router.spec.ts': `import { describe, expect, it } from 'vitest'
import { createRouter } from '../server/router'
import { createContext } from '../server/context'
import { authMiddleware } from '../server/middleware/auth'

describe('router', () => {
  it('rejects unknown routes with 404', async () => {
    const router = createRouter({ contextFactory: createContext, middleware: [authMiddleware] })
    const res = await router.dispatch('/missing', {})
    expect(res.status).toBe(404)
  })
})
`,
  'tests/store.test.ts': `import { describe, expect, it } from 'vitest'
import { selectTotalErrors } from '../src/state/selectors'
import { useStore } from '../src/state/store'

describe('store selectors', () => {
  it('counts failed projects accurately', () => {
    expect(useStore(selectTotalErrors)).toBeGreaterThanOrEqual(0)
  })
})
`,
  'tests/fixtures/users.json': `[
  { "id": "usr_1", "name": "Aryan", "email": "aryan@pulse.cloud", "workspace": "pulse" },
  { "id": "usr_2", "name": "Maya", "email": "maya@pulse.cloud", "workspace": "acme" }
]`,

  // ---- docs ----
  'docs/architecture.md': `# Architecture Overview

Pulse Cloud separates UI routes (\`apps/src/\`), shared domain logic (\`src/\`),
shared UI primitives (\`packages/ui/\`), and backend services (\`server/\`).
`,
  'docs/api-reference.md': `# API Reference

- \`GET /api/projects\` — list active workspace projects
- \`POST /api/projects\` — create a new project
- \`POST /api/billing/upgrade\` — upgrade workspace subscription
`,
  'docs/deployment.md': `# Deployment Guide

Build production bundles with \`npm run build\` and deploy using the root \`Dockerfile\`.
`,
  'docs/contributing.md': `# Contributing

Run \`npm test\` and ensure TypeScript builds cleanly before opening a pull request.
`,
}

const DEMO_ENTRIES: ReadonlyArray<readonly [string, number]> = [
  ['package.json', 2480],
  ['tsconfig.json', 740],
  ['turbo.json', 610],
  ['vite.config.ts', 980],
  ['docker-compose.yml', 1420],
  ['Dockerfile', 890],
  ['README.md', 6840],
  ['.eslintrc.json', 620],

  ['apps/src/main.tsx', 640],
  ['apps/src/App.tsx', 3180],
  ['apps/src/routes/DashboardPage.tsx', 12450],
  ['apps/src/routes/ProjectsPage.tsx', 8920],
  ['apps/src/routes/SettingsPage.tsx', 7340],
  ['apps/src/routes/BillingPage.tsx', 6180],
  ['apps/src/routes/AuthPage.tsx', 4890],
  ['apps/src/components/Navbar.tsx', 4320],
  ['apps/src/components/Sidebar.tsx', 5640],
  ['apps/src/components/CommandPalette.tsx', 9480],
  ['apps/src/components/MetricsChart.tsx', 11260],
  ['apps/src/components/DeploymentTable.tsx', 8450],
  ['apps/src/components/ToastProvider.tsx', 2980],
  ['apps/src/hooks/useAuth.ts', 3420],
  ['apps/src/hooks/useWebSocket.ts', 4160],
  ['apps/src/styles/globals.css', 5240],
  ['apps/src/styles/tokens.scss', 3120],
  ['apps/src/styles/animations.css', 1840],

  ['src/index.ts', 1240],
  ['src/lib/apiClient.ts', 6720],
  ['src/lib/auth.ts', 5890],
  ['src/lib/cache.ts', 4120],
  ['src/lib/validator.ts', 7850],
  ['src/lib/dateUtils.js', 2140],
  ['src/lib/formatters.js', 1890],
  ['src/state/store.ts', 9320],
  ['src/state/selectors.ts', 3860],
  ['src/types/models.ts', 5410],
  ['src/types/api.ts', 4280],

  ['server/index.ts', 3840],
  ['server/router.ts', 14200],
  ['server/context.ts', 2680],
  ['server/middleware/auth.ts', 5420],
  ['server/middleware/rateLimit.ts', 4890],
  ['server/services/billingService.ts', 16480],
  ['server/services/projectService.ts', 13250],
  ['server/services/notificationService.ts', 7640],
  ['server/services/webhookHandler.ts', 8910],
  ['server/jobs/cleanupWorker.ts', 5120],
  ['server/jobs/analyticsRollup.py', 9840],
  ['server/edge/proxy.go', 11420],
  ['server/edge/hasher.rs', 7450],

  ['packages/ui/Button.tsx', 2840],
  ['packages/ui/Dialog.tsx', 5280],
  ['packages/ui/DataGrid.tsx', 18920],
  ['packages/ui/Input.tsx', 2460],
  ['packages/config/env.json', 1320],
  ['packages/config/tsconfig.base.json', 860],

  ['prisma/schema.prisma', 8420],
  ['prisma/seed.ts', 6310],
  ['prisma/migrations/001_init.sql', 4860],
  ['prisma/migrations/002_billing.sql', 3940],

  ['scripts/deploy.sh', 2840],
  ['scripts/migrate.py', 5620],
  ['scripts/seedAnalytics.py', 7480],
  ['scripts/healthcheck.go', 3180],

  ['tests/auth.spec.ts', 6420],
  ['tests/billing.spec.ts', 8940],
  ['tests/router.spec.ts', 5280],
  ['tests/store.test.ts', 4160],
  ['tests/fixtures/users.json', 2950],

  ['docs/architecture.md', 9840],
  ['docs/api-reference.md', 14620],
  ['docs/deployment.md', 5420],
  ['docs/contributing.md', 3280],
]

export function getDemoFileContent(path: string): string | null {
  return DEMO_SOURCES[path] ?? null
}

export function getAllDemoSources(): Readonly<Record<string, string>> {
  return DEMO_SOURCES
}

export const DEMO_REPO: RepoData = {
  meta: {
    owner: 'pulse-cloud',
    repo: 'platform',
    fullName: 'pulse-cloud/platform',
    description:
      'Offline demo — full-stack TypeScript cloud workspace with live code inspection, dependency arcs, and blast radius analysis.',
    defaultBranch: 'main',
    stars: 4280,
    primaryLanguage: 'TypeScript',
    htmlUrl: 'https://github.com/pulse-cloud/platform',
    isDemo: true,
  },
  files: DEMO_ENTRIES.map(([path, size]) => toRepoFile(path, size)),
  totalSourceFiles: DEMO_ENTRIES.length,
  filteredOutCount: 14,
  wasCapped: false,
  capLimit: MAX_RENDERED_FILES,
  isTruncatedByGitHub: false,
}
