import type { RepoData } from '../types/repo'
import { MAX_RENDERED_FILES, toRepoFile } from '../lib/github'

const DEMO_ENTRIES: ReadonlyArray<readonly [string, number]> = [
  // Root config & metadata
  ['package.json', 2480],
  ['tsconfig.json', 740],
  ['turbo.json', 610],
  ['vite.config.ts', 980],
  ['docker-compose.yml', 1420],
  ['Dockerfile', 890],
  ['README.md', 6840],
  ['.eslintrc.json', 620],

  // apps/web frontend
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

  // src core domain & UI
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

  // server backend API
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

  // packages shared library
  ['packages/ui/Button.tsx', 2840],
  ['packages/ui/Dialog.tsx', 5280],
  ['packages/ui/DataGrid.tsx', 18920],
  ['packages/ui/Input.tsx', 2460],
  ['packages/config/env.json', 1320],
  ['packages/config/tsconfig.base.json', 860],

  // prisma database
  ['prisma/schema.prisma', 8420],
  ['prisma/seed.ts', 6310],
  ['prisma/migrations/001_init.sql', 4860],
  ['prisma/migrations/002_billing.sql', 3940],

  // scripts & automation
  ['scripts/deploy.sh', 2840],
  ['scripts/migrate.py', 5620],
  ['scripts/seedAnalytics.py', 7480],
  ['scripts/healthcheck.go', 3180],

  // tests
  ['tests/auth.spec.ts', 6420],
  ['tests/billing.spec.ts', 8940],
  ['tests/router.spec.ts', 5280],
  ['tests/store.test.ts', 4160],
  ['tests/fixtures/users.json', 2950],

  // docs
  ['docs/architecture.md', 9840],
  ['docs/api-reference.md', 14620],
  ['docs/deployment.md', 5420],
  ['docs/contributing.md', 3280],
]

export const DEMO_REPO: RepoData = {
  meta: {
    owner: 'pulse-cloud',
    repo: 'platform',
    fullName: 'pulse-cloud/platform',
    description: 'Offline demo — full-stack TypeScript cloud workspace with API, edge workers, UI kit, Prisma schema, and docs.',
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
