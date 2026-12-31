<div align="center">

<img src="public/favicon.svg" alt="GitMap icon" width="64" height="64" />

# GitMap

**Turn any public GitHub repository into an interactive 3D city.**
Inspect live code, trace dependency chains, simulate multi-hop blast radius, and spot commit hotspots before touching a line of code.

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-R3F-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
</p>

<br />

<img src="docs/gitmap-banner.jpg" alt="GitMap 3D codebase city skyline with glowing dependency arcs" width="100%" />

</div>

---

## Highlights

| Feature | What It Does |
| :--- | :--- |
| **3D City & Sub-Districts** | Renders any public GitHub repo (`owner/repo` or full URL) as raised neighborhood pads and log-scaled skyscrapers. Folders with `> 30` files automatically split into 2-level sub-districts (e.g., `packages/server`, `src/hooks`). |
| **Multi-Hop Blast Radius** | Runs a BFS over transitive dependents to ripple outward from any building with an animated 3D shockwave, hop-colored towers, and cascade arcs. |
| **Shortest Path Tracer** | Pick any target file to illuminate the shortest import chain in emerald 3D arcs with numbered step badges (`1 → 2 → 3`) and a clickable breadcrumb bar. |
| **60-Second Guided Tour** | Auto-generates a 5-stop walkthrough tailored to any repo (**Entrypoint → Core Hub → Tallest Skyscraper → Top Orchestrator → Overview**) with **Auto-Play**. |
| **Live Git Commit Activity** | Fetches recent commits from the GitHub API and lights up actively edited files in emerald/mint churn heatmaps, with offline demo support. |
| **Live Code Inspector** | Pulls raw source straight from `raw.githubusercontent.com` (zero REST API rate limit) with per-repo caching, syntax coloring, exports, LOC, and external packages. |
| **Instant Insights + Gemini** | Zero-key architectural role classification, change risk badges, and structural summaries — plus an optional **Explain with Gemini** button using your own local API key. |
| **Command Palette (`Ctrl+K`)** | Fuzzy-search every file and district with full keyboard navigation (`↑`, `↓`, `Enter`, `Esc`) and smooth camera fly-to. |

---

## Blast Radius Simulation

Click **Simulate Impact** on any file to trace every downstream module that depends on it — directly or transitively — before refactoring.

<div align="center">
  <img src="docs/gitmap-blast-radius.jpg" alt="GitMap multi-hop blast radius simulation with concentric shockwave rings" width="100%" />
</div>

| Ring | Depth | Color | Meaning |
| :--- | :---: | :--- | :--- |
| **Origin** | `Hop 0` | White / Crimson | Selected file where the change starts |
| **Direct** | `Hop 1` | `#ef4444` Crimson | Modules that directly import the origin file |
| **Indirect** | `Hop 2` | `#f97316` Amber | Second-hop dependents affected downstream |
| **Transitive** | `Hop 3+` | `#eab308` Gold | Deeper ripple targets across the city |
| **Unaffected** | — | Dimmed Slate | Safe modules outside the dependency tree |

---

## Studio Themes & View Modes

Switch both the WebGL environment and frosted-glass HUD panels instantaneously (saved in `localStorage`):

| Theme | Aesthetic | Best For |
| :--- | :--- | :--- |
| **GitHub Aurora** *(default)* | `#0d1117` slate with drifting indigo, violet, cyan & emerald GLSL sky dome | Everyday exploration & demos |
| **GitHub Light** | Crisp `#f6f8fa` daylight sky, soft ground shadows, `#d0d7de` glass panels | Presentations & light setups |
| **Blueprint** | Cobalt drafting-table gradient (`#0b2545` → `#133c68`) with ice-blue grid | Technical architecture reviews |
| **Obsidian** | Minimal high-contrast dark studio | Focused deep-dive inspection |

| View Mode | Coloring Logic |
| :--- | :--- |
| **Language** | Official GitHub Linguist colors (`TypeScript #3178c6`, `TSX #0ea5e9`, `JavaScript #f1e05a`, `Go #00ADD8`, `Rust #dea584`, `Python #3572A5`, `CSS #c6538c`, `JSON/YAML #2ea043`, and more) |
| **Risk** | Cool-to-hot gradient (`teal → amber → crimson`) scored by `incoming dependents × 3 + log10(size)` |
| **Districts** | Distinct cohesive accent palette per top-level / 2-level folder neighborhood |
| **Activity** | Emerald-to-mint churn heatmap based on recent Git commit recency and edit count |

---

## Architecture

```mermaid
flowchart LR
    A["GitHub REST API\n(Metadata, Tree, Commits)"] --> B["Noise Filter & Normalizer\n(github.ts)"]
    C["raw.githubusercontent.com\n(No REST Rate Limit)"] --> D["In-Memory Cache\n(fileContent.ts)"]
    E["Offline Demo Repo\n73-file TS Monorepo"] --> B
    E --> D

    B --> F["City Layout Engine\n2-Level Sub-Districts\nLog Height Scale"]
    D --> G["Import & Export Parser\nES / CJS / LOC / Symbols"]
    G --> H["Graph Analysis Engine\nBFS Blast Radius\nShortest Path"]
    A --> I["Commit Activity\n(gitActivity.ts)"]

    F --> J["React Three Fiber Scene\nInstancedMesh + GLSL Sky\nArcs & Shockwave Rings"]
    H --> J
    I --> J
    H --> K["Inspector, Tour, Palette\n& Repo Report HUD"]
```

### Performance & Defaults

| Metric | Value |
| :--- | :--- |
| **Max Rendered Files** | Top `500` largest source files (smooth 60fps via `InstancedMesh`) |
| **Dependency Scan Batch** | Up to `60` source files in parallel batches of `8` |
| **Commit Activity Scan** | Last `15` commits listed; file diffs for top `6` (`12` with GitHub PAT) |
| **Height Scale** | Logarithmic `[0.5, 15]` units so large bundles never break camera framing |
| **Offline Demo** | Bundled `73`-file full-stack TypeScript monorepo (`pulse-cloud/platform`) |

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` / `Cmd+K` | Open fuzzy **Command Palette** (files & districts) |
| `R` | Reset camera to full city overview |
| `←` / `→` | Step backward / forward during the guided **Tour** |
| `Esc` | Close palette, report, tour, simulation, or inspector |

---

## Local Setup

```bash
npm install
npm run dev
```

Visit `http://127.0.0.1:5173/`. The bundled offline demo loads instantly with zero API keys or network calls required.

### Optional API Keys (Stored Locally)

Open **Settings** in the top bar to optionally add keys stored exclusively in your browser's `localStorage`:

- **GitHub Personal Access Token** — Raises the GitHub API rate limit from `60` to `5,000` req/hr and enables deeper commit churn scans.
- **Gemini API Key** — Enables the on-demand **Explain with Gemini** button in the file inspector's **Insights** tab (code is truncated safely to `8,000` characters).

---

## Build & Deploy

```bash
npm run build   # TypeScript check + production Vite bundle
npm run lint    # Fast oxlint sweep
```

GitMap ships with a ready-to-use `vercel.json` for zero-config static deployment on Vercel.
