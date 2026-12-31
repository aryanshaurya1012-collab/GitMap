# GitMap — 3D Codebase Explorer

Turn any public GitHub repository into an interactive 3D city of neighborhoods and skyscrapers.
Inspect live code, trace dependency chains, simulate multi-hop blast radius, and spot commit hotspots before touching a line of code.

## Key Features

- **3D City & 2-Level Sub-Districts** — Renders any public GitHub repo (`owner/repo` or full URL) with authentic GitHub Linguist colors, log-scaled building heights, stepped crowns, rooftop beacons for hubs/entrypoints, soft shadows, and automatic 2-level sub-district grouping for large monorepos.
- **Multi-Hop Blast Radius Simulator** — Click **Simulate Impact** on any file to run a BFS across transitive dependents, coloring Hop 1 (crimson), Hop 2 (amber), and Hop 3+ (gold) with an expanding 3D ground shockwave and cascade arcs.
- **Shortest Path Tracer** — Click **Trace Path** to pick a target file and illuminate the shortest dependency chain in emerald 3D arcs with numbered step badges (`1 → 2 → 3`) and a clickable breadcrumb bar.
- **60-Second Guided Repo Tour** — Press **Tour** for an automated 5-stop walkthrough tailored to the loaded repo (Entrypoint, Core Hub, Tallest Skyscraper, Top Orchestrator, and City Overview) with **Auto-Play** and arrow-key navigation.
- **Live Git Commit Activity & Churn** — Switch to **Activity** mode to light up recently modified files from real GitHub commit history (with graceful offline demo fallback) and inspect recent commits and top contributors.
- **4 Studio Themes** — Switch seamlessly between **GitHub Aurora** (multi-color atmospheric sky dome), **GitHub Light**, **Blueprint**, and **Obsidian** (persisted in `localStorage`).
- **Live Code Inspector & Optional Gemini Explain** — Fetches raw source directly from `raw.githubusercontent.com` (zero REST API rate limit) with per-repo caching, syntax coloring, instant zero-key structural insights, and an optional Gemini API key in Settings.
- **Command Palette & Demo Polish** — Fuzzy-search files and districts with `Ctrl+K` / `Cmd+K`, open the **Insights** architecture report, toggle **Auto-Orbit**, or capture a **Snapshot PNG**.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **3D Engine:** Three.js, React Three Fiber, Drei
- **Data & Analysis:** GitHub REST API + `raw.githubusercontent.com`, client-side regex import/export parser, BFS graph analysis, optional Gemini REST API

## Local Setup

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. An offline 73-file full-stack TypeScript demo repository (`pulse-cloud/platform`) loads immediately so everything works out of the box without a network call or API key.

## Optional API Keys (Stored Locally)

Click **Settings** in the top bar to optionally add keys stored only in your browser's `localStorage`:

- **GitHub Personal Access Token** — Increases the GitHub API rate limit from 60 to 5,000 req/hr and enables deeper commit churn scans.
- **Gemini API Key** — Powers the on-demand **Explain with Gemini** card inside the file inspector's **Insights** tab.

## Production Build & Deploy

```bash
npm run build
npm run lint
```

Includes a ready-to-use `vercel.json` for zero-config static deployment on Vercel.
