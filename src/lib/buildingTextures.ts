import * as THREE from 'three'

export interface BuildingTextureSet {
  facadeMap: THREE.CanvasTexture
  windowEmissiveMap: THREE.CanvasTexture
  glowSpriteTexture: THREE.CanvasTexture
  dispose: () => void
}

/** Deterministic PRNG (Mulberry32) so window layouts never flicker across reloads */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function createFacadeAlbedoTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const rand = createSeededRandom(1337)
    // Bright neutral glass base so InstancedMesh per-building Linguist color multiplies cleanly
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(0, 0, size, size)

    const cols = 8
    const rows = 16
    const cellW = size / cols
    const cellH = size / rows

    // Subtle panel-to-panel glass curtain-wall tonal variation
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const shade = Math.round(212 + rand() * 38)
        const blueShift = Math.round(rand() * 10)
        ctx.fillStyle = `rgb(${shade}, ${Math.min(255, shade + 4)}, ${Math.min(255, shade + 8 + blueShift)})`
        ctx.fillRect(c * cellW + 3, r * cellH + 4, cellW - 6, cellH - 7)

        // Subtle vertical diagonal specular sheen on each glass pane
        const grad = ctx.createLinearGradient(
          c * cellW + 3,
          r * cellH + 4,
          c * cellW + cellW - 3,
          r * cellH + cellH - 3,
        )
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.22)')
        grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.02)')
        grad.addColorStop(1, 'rgba(15, 23, 42, 0.08)')
        ctx.fillStyle = grad
        ctx.fillRect(c * cellW + 3, r * cellH + 4, cellW - 6, cellH - 7)
      }
    }

    // Crisp horizontal floor slab spandrels
    ctx.fillStyle = 'rgba(30, 41, 59, 0.42)'
    for (let r = 0; r <= rows; r++) {
      const y = Math.floor(r * cellH)
      ctx.fillRect(0, y, size, r % 4 === 0 ? 5 : 3)
    }

    // Subtle vertical aluminum curtain-wall mullions
    ctx.fillStyle = 'rgba(30, 41, 59, 0.34)'
    for (let c = 0; c <= cols; c++) {
      const x = Math.floor(c * cellW)
      ctx.fillRect(x, 0, c % 2 === 0 ? 4 : 2, size)
    }
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

function createWindowEmissiveTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const rand = createSeededRandom(4242)
    // Pure dark mullions/slabs so emissive glows only through glass window bands
    ctx.fillStyle = '#05070b'
    ctx.fillRect(0, 0, size, size)

    const cols = 8
    const rows = 16
    const cellW = size / cols
    const cellH = size / rows

    for (let r = 0; r < rows; r++) {
      const isLobby = r >= rows - 2
      const isPenthouse = r <= 1
      // Realistic horizontal floor lighting tendency
      const floorBias = isLobby ? 0.85 : isPenthouse ? 0.72 : 0.32 + rand() * 0.48

      for (let c = 0; c < cols; c++) {
        const roll = rand()
        let lum = 18
        if (isLobby || isPenthouse) {
          lum = Math.round(150 + rand() * 95)
        } else if (roll < floorBias * 0.52) {
          lum = Math.round(165 + rand() * 88) // warmly lit office pane
        } else if (roll < floorBias * 0.92) {
          lum = Math.round(72 + rand() * 68) // softly lit pane
        } else {
          lum = Math.round(14 + rand() * 24) // dark sleeping floor
        }

        const warmTint = rand() > 0.72 ? 12 : 0
        const coolTint = warmTint === 0 ? 16 : 0
        ctx.fillStyle = `rgb(${Math.min(255, lum + warmTint)}, ${Math.min(255, lum + 4)}, ${Math.min(255, lum + coolTint)})`
        ctx.fillRect(c * cellW + 5, r * cellH + 6, cellW - 10, cellH - 11)
      }
    }

    // Crisp luminous top & lobby cornice hairline strips
    ctx.fillStyle = 'rgba(240, 249, 255, 0.75)'
    ctx.fillRect(0, 0, size, 4)
    ctx.fillStyle = 'rgba(226, 232, 240, 0.5)'
    ctx.fillRect(0, size - 6, size, 6)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, size, size)
    const cx = size / 2
    const cy = size / 2
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, size / 2)
    gradient.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)')
    gradient.addColorStop(0.14, 'rgba(255, 255, 255, 0.88)')
    gradient.addColorStop(0.32, 'rgba(224, 242, 254, 0.45)')
    gradient.addColorStop(0.62, 'rgba(186, 230, 253, 0.14)')
    gradient.addColorStop(1.0, 'rgba(186, 230, 253, 0.0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.needsUpdate = true
  return texture
}

export function createBuildingTextureSet(): BuildingTextureSet {
  const facadeMap = createFacadeAlbedoTexture()
  const windowEmissiveMap = createWindowEmissiveTexture()
  const glowSpriteTexture = createGlowSpriteTexture()

  return {
    facadeMap,
    windowEmissiveMap,
    glowSpriteTexture,
    dispose: () => {
      facadeMap.dispose()
      windowEmissiveMap.dispose()
      glowSpriteTexture.dispose()
    },
  }
}
