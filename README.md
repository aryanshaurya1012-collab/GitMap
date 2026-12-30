# GitMap — 3D Codebase Explorer

Turn any public GitHub repository into an interactive 3D city. Folders become districts, source files become log-scaled skyscrapers, and live dependency graphs light up the skyline so you can inspect blast radius before touching a line of code.

## Features

- **3D Codebase City** — Instant rendering of any public GitHub repository (`owner/repo` or full URL) plus a built-in 73-file offline demo monorepo (`pulse-cloud/platform`).
- **Live Raw Code Inspector** — Fetches files directly from `raw.githubusercontent.com` (no REST API rate limit) with per-repo in-memory caching, line numbers, lightweight syntax coloring, and one-click copy.
- **Dependency Arcs & Blast Radius Mode** — Client-side ES/CommonJS import parser scans up to 60 source files in parallel batches to draw elevated 3D arcs:
  - **Cyan arcs**: outgoing imports this file depends on.
  - **Amber arcs**: incoming dependents (Blast Radius) that rely on this file.
  - Unrelated buildings dim automatically so coupled paths stand out immediately.
- **View Modes (`Language` · `Risk Heatmap` · `Districts`)** — Switch between extension coloring, a composite cool-to-hot risk heatmap (`incoming dependents × 3 + log(size)`), or distinct per-folder district palettes.
- **Command Palette (`Ctrl+K` / `Cmd+K`)** — Fuzzy-search across every file and district with full keyboard navigation (`↑`, `↓`, `Enter`, `Esc`).
- **Repo Architecture Report** — Top 5 core hub / high-risk files, language breakdown bar, and clickable jump-to-building links.
- **Instant Insights + Optional Gemini Explain** — Every file gets zero-key role classification, change risk badge, and a structural summary. Optionally add a Gemini API key in Settings to generate a plain-English summary and refactoring suggestion.
- **Demo Polish** — Gentle **Auto-Orbit** turntable toggle, one-click **Snapshot PNG** capture, and `R` shortcut to reset the camera.

## Getting Started

```bash
npm install
npm run dev
```

Build and lint:

```bash
npm run build
npm run lint
```

## Optional API Keys (Stored Locally)

Open **Settings** in the top bar to optionally configure:

- **GitHub Personal Access Token** — Raises the GitHub API rate limit from 60 to 5,000 requests/hour (saved in `localStorage`, sent only to `api.github.com`).
- **Gemini API Key** — Enables the on-demand **Explain with Gemini** button in the file inspector's Insights tab (saved in `localStorage`, truncates source to 8,000 chars).

## Architecture

```text
src/
  components/
    CityScene.tsx         # R3F Canvas, instanced buildings, view modes, smooth camera rig
    DependencyArcs.tsx    # Elevated QuadraticBezierLine arcs & animated pulse particles
    FileInspector.tsx     # Tabbed drawer (Overview, Code, Insights)
    CommandPalette.tsx    # Ctrl+K fuzzy search modal for files & districts
    RepoInsightsModal.tsx # Repo-wide risk ranking & language breakdown overlay
    TopBar.tsx            # Glassmorphic nav bar, search trigger, settings popover
    Legend.tsx            # Dynamic legend matching Language / Risk / Districts mode
    HoverTooltip.tsx      # Viewport-clamped compact hover HUD
  lib/
    github.ts             # GitHub metadata + recursive tree fetcher & noise filtering
    fileContent.ts        # raw.githubusercontent.com fetcher & in-memory cache
    importParser.ts       # Regex import/export/LOC parser & batched dependency scanner
    cityLayout.ts         # District shelf packing & log-scale height engine
    architect.ts          # Risk scoring, role classification, repo report, Gemini helper
    format.ts             # Extension palette & formatters
  data/
    demoRepo.ts           # Bundled 73-file full-stack TypeScript demo with real imports
  types/
    repo.ts               # Shared TypeScript interfaces
```
