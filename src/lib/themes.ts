import type { ThemeId } from '../types/repo'

export const THEME_STORAGE_KEY = 'gitmap:theme'

export interface StudioTheme {
  id: ThemeId
  label: string
  shortLabel: string
  swatch: string
  isLight: boolean
  scene: {
    background: string
    skyTop: string
    skyMid: string
    skyBottom: string
    auroraA: string
    auroraB: string
    auroraC: string
    auroraStrength: number
    fogColor: string
    groundColor: string
    gridCell: string
    gridSection: string
    padColor: string
    padRoughness: number
    padMetalness: number
    padBorderOpacity: number
    ambientIntensity: number
    ambientColor: string
    hemiSky: string
    hemiGround: string
    hemiIntensity: number
    keyIntensity: number
    keyColor: string
    rimIntensity: number
    rimColor: string
    fillIntensity: number
    fillColor: string
    dimTint: string
    dimOpacity: number
    labelBg: string
    labelBorder: string
    labelText: string
    labelCount: string
    arcWebColor: string
    arcWebOpacity: number
    shadowOpacity: number
  }
}

export const THEMES: Record<ThemeId, StudioTheme> = {
  aurora: {
    id: 'aurora',
    label: 'GitHub Aurora',
    shortLabel: 'Aurora',
    swatch: 'linear-gradient(135deg, #3178c6, #8957e5, #2ea043)',
    isLight: false,
    scene: {
      background: '#0d1117',
      skyTop: '#0b0f1a',
      skyMid: '#181434',
      skyBottom: '#0d1f2d',
      auroraA: '#6e40c9', // GitHub violet
      auroraB: '#0ea5e9', // cyan glow
      auroraC: '#2ea043', // GitHub emerald
      auroraStrength: 0.42,
      fogColor: '#101626',
      groundColor: '#0d1117',
      gridCell: '#1f2a3c',
      gridSection: '#334663',
      padColor: '#151c28',
      padRoughness: 0.78,
      padMetalness: 0.22,
      padBorderOpacity: 0.62,
      ambientIntensity: 0.48,
      ambientColor: '#dbeafe',
      hemiSky: '#a78bfa',
      hemiGround: '#0d1117',
      hemiIntensity: 0.75,
      keyIntensity: 1.55,
      keyColor: '#f8fafc',
      rimIntensity: 0.85,
      rimColor: '#38bdf8',
      fillIntensity: 0.55,
      fillColor: '#34d399',
      dimTint: '#1f2937',
      dimOpacity: 0.22,
      labelBg: 'rgba(13, 17, 23, 0.88)',
      labelBorder: 'rgba(139, 148, 158, 0.42)',
      labelText: '#f0f6fc',
      labelCount: '#8b949e',
      arcWebColor: '#58a6ff',
      arcWebOpacity: 0.22,
      shadowOpacity: 0.55,
    },
  },
  light: {
    id: 'light',
    label: 'GitHub Light',
    shortLabel: 'Light',
    swatch: 'linear-gradient(135deg, #f6f8fa, #dbeafe, #c4b5fd)',
    isLight: true,
    scene: {
      background: '#f0f4f8',
      skyTop: '#d7e3f4',
      skyMid: '#edf2f8',
      skyBottom: '#f6f8fa',
      auroraA: '#bfdbfe',
      auroraB: '#e0e7ff',
      auroraC: '#d1fae5',
      auroraStrength: 0.28,
      fogColor: '#e6edf5',
      groundColor: '#eef2f6',
      gridCell: '#d0d7de',
      gridSection: '#afb8c1',
      padColor: '#ffffff',
      padRoughness: 0.9,
      padMetalness: 0.04,
      padBorderOpacity: 0.78,
      ambientIntensity: 0.72,
      ambientColor: '#ffffff',
      hemiSky: '#e0f2fe',
      hemiGround: '#cbd5e1',
      hemiIntensity: 0.85,
      keyIntensity: 1.5,
      keyColor: '#fffdf7',
      rimIntensity: 0.48,
      rimColor: '#93c5fd',
      fillIntensity: 0.35,
      fillColor: '#e2e8f0',
      dimTint: '#cbd5e1',
      dimOpacity: 0.28,
      labelBg: 'rgba(255, 255, 255, 0.94)',
      labelBorder: 'rgba(31, 35, 40, 0.18)',
      labelText: '#1f2328',
      labelCount: '#59636e',
      arcWebColor: '#0969da',
      arcWebOpacity: 0.22,
      shadowOpacity: 0.22,
    },
  },
  blueprint: {
    id: 'blueprint',
    label: 'Blueprint',
    shortLabel: 'Blueprint',
    swatch: 'linear-gradient(135deg, #0b2545, #134074, #38bdf8)',
    isLight: false,
    scene: {
      background: '#0b2545',
      skyTop: '#071930',
      skyMid: '#0e2f56',
      skyBottom: '#133c68',
      auroraA: '#1d4ed8',
      auroraB: '#0284c7',
      auroraC: '#38bdf8',
      auroraStrength: 0.24,
      fogColor: '#0e2c52',
      groundColor: '#0b2545',
      gridCell: '#25528a',
      gridSection: '#6ca6e8',
      padColor: '#0f3058',
      padRoughness: 0.85,
      padMetalness: 0.12,
      padBorderOpacity: 0.85,
      ambientIntensity: 0.56,
      ambientColor: '#dbeafe',
      hemiSky: '#7dd3fc',
      hemiGround: '#071930',
      hemiIntensity: 0.78,
      keyIntensity: 1.45,
      keyColor: '#f0f9ff',
      rimIntensity: 0.8,
      rimColor: '#38bdf8',
      fillIntensity: 0.42,
      fillColor: '#f59e0b',
      dimTint: '#163d6e',
      dimOpacity: 0.24,
      labelBg: 'rgba(11, 37, 69, 0.92)',
      labelBorder: 'rgba(125, 211, 252, 0.65)',
      labelText: '#e0f2fe',
      labelCount: '#7dd3fc',
      arcWebColor: '#7dd3fc',
      arcWebOpacity: 0.28,
      shadowOpacity: 0.45,
    },
  },
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian',
    shortLabel: 'Obsidian',
    swatch: 'linear-gradient(135deg, #070a0f, #1e293b, #38bdf8)',
    isLight: false,
    scene: {
      background: '#070a0f',
      skyTop: '#05070b',
      skyMid: '#090d16',
      skyBottom: '#0e1420',
      auroraA: '#1e293b',
      auroraB: '#0f172a',
      auroraC: '#1e3a5f',
      auroraStrength: 0.1,
      fogColor: '#070a0f',
      groundColor: '#070a0f',
      gridCell: '#192231',
      gridSection: '#2b384e',
      padColor: '#0f141e',
      padRoughness: 0.88,
      padMetalness: 0.2,
      padBorderOpacity: 0.45,
      ambientIntensity: 0.36,
      ambientColor: '#cbd5e1',
      hemiSky: '#94a3b8',
      hemiGround: '#05070b',
      hemiIntensity: 0.55,
      keyIntensity: 1.45,
      keyColor: '#f8fafc',
      rimIntensity: 0.58,
      rimColor: '#60a5fa',
      fillIntensity: 0.32,
      fillColor: '#818cf8',
      dimTint: '#111827',
      dimOpacity: 0.2,
      labelBg: 'rgba(10, 14, 22, 0.9)',
      labelBorder: 'rgba(148, 163, 184, 0.28)',
      labelText: '#e2e8f0',
      labelCount: '#94a3b8',
      arcWebColor: '#38bdf8',
      arcWebOpacity: 0.18,
      shadowOpacity: 0.6,
    },
  },
}

export const THEME_LIST: StudioTheme[] = [
  THEMES.aurora,
  THEMES.light,
  THEMES.blueprint,
  THEMES.obsidian,
]

export function getSavedTheme(): ThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (raw === 'aurora' || raw === 'light' || raw === 'blueprint' || raw === 'obsidian') {
      return raw
    }
  } catch {
    // ignore storage errors
  }
  return 'aurora'
}

export function saveTheme(themeId: ThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId)
  } catch {
    // ignore storage errors
  }
}
