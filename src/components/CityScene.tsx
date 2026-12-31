import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { Grid, OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import type {
  ArcViewMode,
  BuildingNode,
  CityColorMode,
  CityLayout,
  DependencyGraph,
  DistrictNode,
  HoverInfo,
  RepoActivityData,
} from '../types/repo'
import { LANGUAGE_PALETTE } from '../lib/format'
import type { StudioTheme } from '../lib/themes'
import {
  buildDistrictColorMap,
  computeFileRiskScore,
  riskScoreToColor,
} from '../lib/architect'
import {
  IMPACT_HOP_COLORS,
  TRACE_PATH_COLOR,
  getHopColor,
} from '../lib/graphAnalysis'
import type { BlastRadiusResult, ShortestPathResult } from '../lib/graphAnalysis'
import { DependencyArcs, INCOMING_COLOR, OUTGOING_COLOR } from './DependencyArcs'

const PAD_HEIGHT = 0.24
const ROOF_HEIGHT = 0.09
const CROWN_HEIGHT = 0.16
const FLY_DURATION_SECONDS = 0.62

const SHARED_BOX_GEOMETRY = new THREE.BoxGeometry(1, 1, 1)
const SHARED_EDGES_GEOMETRY = new THREE.EdgesGeometry(SHARED_BOX_GEOMETRY)
const SHARED_SPIRE_GEOMETRY = new THREE.CylinderGeometry(0.025, 0.055, 1, 8)
const SHARED_BEACON_GEOMETRY = new THREE.SphereGeometry(0.14, 12, 12)

const SKY_VERTEX_SHADER = `
  varying vec3 vWorldPosition;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = normalize(worldPosition.xyz);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SKY_FRAGMENT_SHADER = `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uBottom;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform vec3 uAuroraC;
  uniform float uAuroraStrength;
  uniform float uTime;
  varying vec3 vWorldPosition;

  void main() {
    vec3 dir = normalize(vWorldPosition);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    vec3 base = mix(uBottom, uMid, smoothstep(0.32, 0.62, h));
    base = mix(base, uTop, smoothstep(0.58, 0.96, h));

    float angle = atan(dir.z, dir.x);
    float horizonBand = exp(-pow((dir.y - 0.18) * 3.1, 2.0));
    float waveA = 0.5 + 0.5 * sin(angle * 2.0 + uTime * 0.12 + dir.y * 3.0);
    float waveB = 0.5 + 0.5 * sin(angle * 3.0 - uTime * 0.09 + 1.8);
    float waveC = 0.5 + 0.5 * cos(angle * 1.5 + uTime * 0.07 + 3.4);

    vec3 aurora = uAuroraA * waveA * 0.55 + uAuroraB * waveB * 0.5 + uAuroraC * waveC * 0.45;
    vec3 color = base + aurora * horizonBand * uAuroraStrength;

    gl_FragColor = vec4(color, 1.0);
  }
`

function SkyDome({ theme, radius }: { theme: StudioTheme; radius: number }) {
  const materialRef = useRef<THREE.ShaderMaterial | null>(null)

  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color(theme.scene.skyTop) },
      uMid: { value: new THREE.Color(theme.scene.skyMid) },
      uBottom: { value: new THREE.Color(theme.scene.skyBottom) },
      uAuroraA: { value: new THREE.Color(theme.scene.auroraA) },
      uAuroraB: { value: new THREE.Color(theme.scene.auroraB) },
      uAuroraC: { value: new THREE.Color(theme.scene.auroraC) },
      uAuroraStrength: { value: theme.scene.auroraStrength },
      uTime: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    const mat = materialRef.current
    if (!mat) return
    mat.uniforms.uTop.value.set(theme.scene.skyTop)
    mat.uniforms.uMid.value.set(theme.scene.skyMid)
    mat.uniforms.uBottom.value.set(theme.scene.skyBottom)
    mat.uniforms.uAuroraA.value.set(theme.scene.auroraA)
    mat.uniforms.uAuroraB.value.set(theme.scene.auroraB)
    mat.uniforms.uAuroraC.value.set(theme.scene.auroraC)
    mat.uniforms.uAuroraStrength.value = theme.scene.auroraStrength
  }, [theme])

  useFrame(({ clock }) => {
    const mat = materialRef.current
    if (!mat) return
    mat.uniforms.uTime.value = clock.getElapsedTime()
  })

  return (
    <mesh scale={[radius * 10, radius * 10, radius * 10]} raycast={() => null}>
      <sphereGeometry args={[1, 48, 32]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={SKY_VERTEX_SHADER}
        fragmentShader={SKY_FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  )
}

function createDistrictPillTexture(
  name: string,
  fileCount: number,
  accentColor: string,
  theme: StudioTheme,
): THREE.CanvasTexture {
  const displayName = name === 'root' ? 'root' : `${name}/`
  const label = displayName.length > 22 ? `${displayName.slice(0, 20)}…` : displayName

  const width = 512
  const height = 112
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, width, height)

    ctx.fillStyle = theme.scene.labelBg
    ctx.strokeStyle = theme.scene.labelBorder
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(10, 14, width - 20, height - 28, 42)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = accentColor
    ctx.beginPath()
    ctx.arc(50, height / 2, 12, 0, Math.PI * 2)
    ctx.fill()

    ctx.font = '700 34px "JetBrains Mono", Consolas, monospace'
    ctx.fillStyle = theme.scene.labelText
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(label, 78, height / 2 + 1)

    const countStr = `${fileCount}`
    ctx.font = '700 28px "JetBrains Mono", Consolas, monospace'
    ctx.fillStyle = theme.scene.labelCount
    ctx.textAlign = 'right'
    ctx.fillText(countStr, width - 38, height / 2 + 1)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

function createStepBadgeTexture(stepNumber: number): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, size, size)

    ctx.fillStyle = '#064e3b'
    ctx.strokeStyle = '#34d399'
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, 50, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    ctx.font = '800 58px "JetBrains Mono", Consolas, monospace'
    ctx.fillStyle = '#ecfdf5'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(stepNumber), size / 2, size / 2 + 3)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function PathStepBadge({ building, step }: { building: BuildingNode; step: number }) {
  const texture = useMemo(() => createStepBadgeTexture(step), [step])

  useEffect(() => {
    return () => {
      texture.dispose()
    }
  }, [texture])

  const crownOffset = building.height >= 4.2 ? CROWN_HEIGHT : 0
  const y = PAD_HEIGHT + building.height + ROOF_HEIGHT + crownOffset + 1.15

  return (
    <sprite position={[building.x, y, building.z]} scale={[1.35, 1.35, 1]} raycast={() => null}>
      <spriteMaterial map={texture} transparent depthTest={false} sizeAttenuation />
    </sprite>
  )
}

/**
 * Dual expanding 3D shockwave rings radiating outward from the origin building
 * during Multi-Hop "Simulate Impact" mode.
 */
function ShockwaveRipple({
  origin,
  maxRadius,
}: {
  origin: BuildingNode
  maxRadius: number
}) {
  const ring1Ref = useRef<THREE.Mesh | null>(null)
  const ring2Ref = useRef<THREE.Mesh | null>(null)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const updateRing = (mesh: THREE.Mesh | null, offset: number) => {
      if (!mesh) return
      const phase = ((t * 0.42 + offset) % 1)
      const scale = 1 + phase * Math.max(12, maxRadius * 0.9)
      mesh.scale.set(scale, scale, 1)
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.pow(1 - phase, 1.55) * 0.72
    }
    updateRing(ring1Ref.current, 0)
    updateRing(ring2Ref.current, 0.5)
  })

  return (
    <group position={[origin.x, PAD_HEIGHT + 0.05, origin.z]}>
      <mesh ref={ring1Ref} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.88, 1.0, 64]} />
        <meshBasicMaterial
          color="#ef4444"
          transparent
          opacity={0.65}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={ring2Ref} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.88, 1.0, 64]} />
        <meshBasicMaterial
          color="#f97316"
          transparent
          opacity={0.5}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

function DistrictPad({
  district,
  accentColor,
  emphasizeBorder,
  theme,
  showLabels,
}: {
  district: DistrictNode
  accentColor: string
  emphasizeBorder: boolean
  theme: StudioTheme
  showLabels: boolean
}) {
  const pillTexture = useMemo(
    () => createDistrictPillTexture(district.name, district.fileCount, accentColor, theme),
    [district.name, district.fileCount, accentColor, theme],
  )

  useEffect(() => {
    return () => {
      pillTexture.dispose()
    }
  }, [pillTexture])

  const spriteWidth = Math.min(Math.max(4.6, district.width * 0.56), 7.8)
  const spriteHeight = spriteWidth * (112 / 512)
  const labelZ = district.z + district.depth / 2 + 0.35

  return (
    <group>
      <mesh
        position={[district.x, PAD_HEIGHT / 2, district.z]}
        scale={[district.width, PAD_HEIGHT, district.depth]}
        geometry={SHARED_BOX_GEOMETRY}
        receiveShadow
      >
        <meshStandardMaterial
          color={theme.scene.padColor}
          roughness={theme.scene.padRoughness}
          metalness={theme.scene.padMetalness}
        />
      </mesh>

      <lineSegments
        position={[district.x, PAD_HEIGHT / 2 + 0.005, district.z]}
        scale={[district.width + 0.02, PAD_HEIGHT + 0.01, district.depth + 0.02]}
        geometry={SHARED_EDGES_GEOMETRY}
        raycast={() => null}
      >
        <lineBasicMaterial
          color={accentColor}
          transparent
          opacity={emphasizeBorder ? 0.92 : theme.scene.padBorderOpacity}
        />
      </lineSegments>

      {showLabels && (
        <sprite
          position={[district.x, PAD_HEIGHT + 0.85, labelZ]}
          scale={[spriteWidth, spriteHeight, 1]}
          raycast={() => null}
        >
          <spriteMaterial map={pillTexture} transparent depthTest={false} sizeAttenuation />
        </sprite>
      )}
    </group>
  )
}

interface InstancedGroupProps {
  buildings: BuildingNode[]
  displayColorMap: Map<string, string>
  hoveredId: string | null
  selectedId: string | null
  outgoingSet: Set<string>
  incomingSet: Set<string>
  overrideHighlightActive: boolean
  dimmed: boolean
  theme: StudioTheme
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingNode) => void
}

function InstancedBuildingGroup({
  buildings,
  displayColorMap,
  hoveredId,
  selectedId,
  outgoingSet,
  incomingSet,
  overrideHighlightActive,
  dimmed,
  theme,
  onHover,
  onSelect,
}: InstancedGroupProps) {
  const bodyRef = useRef<THREE.InstancedMesh | null>(null)
  const roofRef = useRef<THREE.InstancedMesh | null>(null)
  const crownRef = useRef<THREE.InstancedMesh | null>(null)

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tempColor = useMemo(() => new THREE.Color(), [])
  const whiteColor = useMemo(() => new THREE.Color('#f8fafc'), [])
  const dimTint = useMemo(() => new THREE.Color(theme.scene.dimTint), [theme.scene.dimTint])
  const outTint = useMemo(() => new THREE.Color(OUTGOING_COLOR), [])
  const inTint = useMemo(() => new THREE.Color(INCOMING_COLOR), [])

  const tallBuildings = useMemo(
    () => (dimmed ? [] : buildings.filter((b) => b.height >= 4.2)),
    [buildings, dimmed],
  )

  useEffect(() => {
    const body = bodyRef.current
    const roof = roofRef.current
    if (!body || !roof || buildings.length === 0) return

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i]
      dummy.position.set(b.x, PAD_HEIGHT + b.height / 2, b.z)
      dummy.scale.set(b.width, b.height, b.depth)
      dummy.updateMatrix()
      body.setMatrixAt(i, dummy.matrix)

      dummy.position.set(b.x, PAD_HEIGHT + b.height + ROOF_HEIGHT / 2, b.z)
      dummy.scale.set(b.width * 0.92, ROOF_HEIGHT, b.depth * 0.92)
      dummy.updateMatrix()
      roof.setMatrixAt(i, dummy.matrix)
    }

    body.instanceMatrix.needsUpdate = true
    roof.instanceMatrix.needsUpdate = true
    body.computeBoundingSphere()
    roof.computeBoundingSphere()
  }, [buildings, dummy])

  useEffect(() => {
    const crown = crownRef.current
    if (!crown || tallBuildings.length === 0) return

    for (let i = 0; i < tallBuildings.length; i++) {
      const b = tallBuildings[i]
      dummy.position.set(b.x, PAD_HEIGHT + b.height + ROOF_HEIGHT + CROWN_HEIGHT / 2, b.z)
      dummy.scale.set(b.width * 0.62, CROWN_HEIGHT, b.depth * 0.62)
      dummy.updateMatrix()
      crown.setMatrixAt(i, dummy.matrix)
    }
    crown.instanceMatrix.needsUpdate = true
    crown.computeBoundingSphere()
  }, [tallBuildings, dummy])

  useEffect(() => {
    const body = bodyRef.current
    const roof = roofRef.current
    const crown = crownRef.current
    if (!body || !roof || buildings.length === 0) return

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i]
      const isSelected = b.id === selectedId
      const isHovered = b.id === hoveredId
      const isOutgoing = outgoingSet.has(b.id)
      const isIncoming = incomingSet.has(b.id)

      const baseHex = displayColorMap.get(b.id) ?? b.color
      tempColor.set(baseHex)
      if (dimmed && !isHovered) {
        tempColor.lerp(dimTint, 0.74)
      } else if (!overrideHighlightActive) {
        if (isSelected) {
          tempColor.lerp(whiteColor, 0.36)
        } else if (isIncoming) {
          tempColor.lerp(inTint, 0.34)
        } else if (isOutgoing) {
          tempColor.lerp(outTint, 0.3)
        } else if (isHovered) {
          tempColor.lerp(whiteColor, 0.25)
        }
      } else if (isHovered) {
        tempColor.lerp(whiteColor, 0.22)
      }
      body.setColorAt(i, tempColor)

      tempColor.set(baseHex).lerp(whiteColor, theme.isLight ? 0.14 : 0.26)
      if (dimmed && !isHovered) {
        tempColor.lerp(dimTint, 0.8)
      } else if (!overrideHighlightActive) {
        if (isSelected) {
          tempColor.lerp(whiteColor, 0.5)
        } else if (isIncoming) {
          tempColor.copy(inTint).lerp(whiteColor, 0.22)
        } else if (isOutgoing) {
          tempColor.copy(outTint).lerp(whiteColor, 0.22)
        } else if (isHovered) {
          tempColor.lerp(whiteColor, 0.45)
        }
      }
      roof.setColorAt(i, tempColor)
    }

    if (crown && tallBuildings.length > 0) {
      for (let i = 0; i < tallBuildings.length; i++) {
        const b = tallBuildings[i]
        const baseHex = displayColorMap.get(b.id) ?? b.color
        tempColor.set(baseHex).lerp(whiteColor, theme.isLight ? 0.26 : 0.4)
        crown.setColorAt(i, tempColor)
      }
      if (crown.instanceColor) crown.instanceColor.needsUpdate = true
    }

    if (body.instanceColor) body.instanceColor.needsUpdate = true
    if (roof.instanceColor) roof.instanceColor.needsUpdate = true
  }, [
    buildings,
    tallBuildings,
    displayColorMap,
    hoveredId,
    selectedId,
    outgoingSet,
    incomingSet,
    overrideHighlightActive,
    dimmed,
    theme.isLight,
    tempColor,
    whiteColor,
    dimTint,
    outTint,
    inTint,
  ])

  if (buildings.length === 0) return null

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const instanceId = e.instanceId
    if (instanceId === undefined) return
    const building = buildings[instanceId]
    if (!building) return
    onHover({
      building,
      screenX: e.nativeEvent.clientX,
      screenY: e.nativeEvent.clientY,
    })
  }

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 6) return
    const instanceId = e.instanceId
    if (instanceId === undefined) return
    const building = buildings[instanceId]
    if (!building) return
    onSelect(building)
  }

  return (
    <group>
      <instancedMesh
        key={`${dimmed ? 'dim' : 'act'}-body-${buildings.length}`}
        ref={bodyRef}
        args={[SHARED_BOX_GEOMETRY, undefined, buildings.length]}
        castShadow={!dimmed}
        receiveShadow={!dimmed}
        onPointerMove={handlePointerMove}
        onPointerOut={() => onHover(null)}
        onClick={handleClick}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={dimmed ? 0.86 : theme.isLight ? 0.46 : 0.34}
          metalness={dimmed ? 0.08 : theme.isLight ? 0.12 : 0.28}
          transparent={dimmed}
          opacity={dimmed ? theme.scene.dimOpacity : 1}
          depthWrite={!dimmed}
        />
      </instancedMesh>

      <instancedMesh
        key={`${dimmed ? 'dim' : 'act'}-roof-${buildings.length}`}
        ref={roofRef}
        args={[SHARED_BOX_GEOMETRY, undefined, buildings.length]}
        castShadow={!dimmed}
        raycast={() => null}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={dimmed ? 0.75 : theme.isLight ? 0.35 : 0.22}
          metalness={dimmed ? 0.1 : theme.isLight ? 0.18 : 0.45}
          emissive={dimmed || theme.isLight ? '#000000' : overrideHighlightActive ? '#18181b' : '#1e293b'}
          emissiveIntensity={dimmed || theme.isLight ? 0 : overrideHighlightActive ? 0.55 : 0.42}
          transparent={dimmed}
          opacity={dimmed ? theme.scene.dimOpacity * 0.9 : 1}
          depthWrite={!dimmed}
        />
      </instancedMesh>

      {!dimmed && tallBuildings.length > 0 && (
        <instancedMesh
          key={`crown-${tallBuildings.length}`}
          ref={crownRef}
          args={[SHARED_BOX_GEOMETRY, undefined, tallBuildings.length]}
          castShadow
          raycast={() => null}
        >
          <meshStandardMaterial
            color="#ffffff"
            roughness={theme.isLight ? 0.3 : 0.18}
            metalness={theme.isLight ? 0.22 : 0.52}
          />
        </instancedMesh>
      )}
    </group>
  )
}

function LandmarkBeacons({
  buildings,
  graph,
  selectedId,
  theme,
}: {
  buildings: BuildingNode[]
  graph: DependencyGraph
  selectedId: string | null
  theme: StudioTheme
}) {
  const beacons = useMemo(() => {
    const items: Array<{ building: BuildingNode; color: string; spireHeight: number }> = []
    for (const b of buildings) {
      if (selectedId && b.id !== selectedId) continue
      const incoming = graph.importedBy[b.id]?.length ?? 0
      if (incoming >= 3) {
        items.push({
          building: b,
          color: INCOMING_COLOR,
          spireHeight: Math.min(2.4, 0.9 + incoming * 0.18),
        })
      } else if (b.isEntrypoint) {
        items.push({
          building: b,
          color: OUTGOING_COLOR,
          spireHeight: 0.95,
        })
      }
    }
    return items.slice(0, 48)
  }, [buildings, graph.importedBy, selectedId])

  if (beacons.length === 0) return null

  return (
    <group>
      {beacons.map(({ building, color, spireHeight }) => {
        const crownOffset = building.height >= 4.2 ? CROWN_HEIGHT : 0
        const baseY = PAD_HEIGHT + building.height + ROOF_HEIGHT + crownOffset
        return (
          <group key={`beacon-${building.id}`} position={[building.x, baseY, building.z]}>
            <mesh
              position={[0, spireHeight / 2, 0]}
              scale={[1, spireHeight, 1]}
              geometry={SHARED_SPIRE_GEOMETRY}
              raycast={() => null}
            >
              <meshStandardMaterial
                color={theme.isLight ? '#475569' : '#cbd5e1'}
                metalness={0.6}
                roughness={0.3}
              />
            </mesh>
            <mesh
              position={[0, spireHeight + 0.08, 0]}
              geometry={SHARED_BEACON_GEOMETRY}
              raycast={() => null}
            >
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

interface BuildingsLayerProps {
  buildings: BuildingNode[]
  graph: DependencyGraph
  displayColorMap: Map<string, string>
  boundsRadius: number
  hoveredId: string | null
  selectedId: string | null
  blastRadius: BlastRadiusResult | null
  shortestPath: ShortestPathResult | null
  theme: StudioTheme
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingNode) => void
}

function BuildingsLayer({
  buildings,
  graph,
  displayColorMap,
  boundsRadius,
  hoveredId,
  selectedId,
  blastRadius,
  shortestPath,
  theme,
  onHover,
  onSelect,
}: BuildingsLayerProps) {
  const overrideHighlightActive = Boolean(blastRadius || shortestPath)

  const { outgoingSet, incomingSet, activeBuildings, dimmedBuildings, pathSet } = useMemo(() => {
    if (blastRadius) {
      const active: BuildingNode[] = []
      const dim: BuildingNode[] = []
      for (const b of buildings) {
        if (blastRadius.hopMap.has(b.id)) active.push(b)
        else dim.push(b)
      }
      return {
        outgoingSet: new Set<string>(),
        incomingSet: new Set<string>(),
        activeBuildings: active,
        dimmedBuildings: dim,
        pathSet: new Set<string>(),
      }
    }

    if (shortestPath) {
      const pSet = new Set<string>(shortestPath.path)
      const active: BuildingNode[] = []
      const dim: BuildingNode[] = []
      for (const b of buildings) {
        if (pSet.has(b.id)) active.push(b)
        else dim.push(b)
      }
      return {
        outgoingSet: new Set<string>(),
        incomingSet: new Set<string>(),
        activeBuildings: active,
        dimmedBuildings: dim,
        pathSet: pSet,
      }
    }

    if (!selectedId) {
      return {
        outgoingSet: new Set<string>(),
        incomingSet: new Set<string>(),
        activeBuildings: buildings,
        dimmedBuildings: [] as BuildingNode[],
        pathSet: new Set<string>(),
      }
    }

    const out = new Set<string>(graph.imports[selectedId] ?? [])
    const inc = new Set<string>(graph.importedBy[selectedId] ?? [])

    const active: BuildingNode[] = []
    const dim: BuildingNode[] = []

    for (const b of buildings) {
      if (b.id === selectedId || out.has(b.id) || inc.has(b.id)) {
        active.push(b)
      } else {
        dim.push(b)
      }
    }

    return {
      outgoingSet: out,
      incomingSet: inc,
      activeBuildings: active,
      dimmedBuildings: dim,
      pathSet: new Set<string>(),
    }
  }, [buildings, graph.imports, graph.importedBy, selectedId, blastRadius, shortestPath])

  useEffect(() => {
    document.body.style.cursor = hoveredId ? 'pointer' : 'auto'
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [hoveredId])

  const hoveredBuilding = useMemo(
    () => (hoveredId ? buildings.find((b) => b.id === hoveredId) ?? null : null),
    [buildings, hoveredId],
  )

  const selectedBuilding = useMemo(
    () => (selectedId ? buildings.find((b) => b.id === selectedId) ?? null : null),
    [buildings, selectedId],
  )

  const originBuilding = useMemo(
    () =>
      blastRadius ? buildings.find((b) => b.id === blastRadius.originPath) ?? null : null,
    [buildings, blastRadius],
  )

  const orderedPathBuildings = useMemo(() => {
    if (!shortestPath) return []
    const map = new Map<string, BuildingNode>()
    for (const b of buildings) map.set(b.id, b)
    return shortestPath.path
      .map((p, idx) => {
        const b = map.get(p)
        return b ? { building: b, step: idx + 1 } : null
      })
      .filter((item): item is { building: BuildingNode; step: number } => item !== null)
  }, [shortestPath, buildings])

  const connectedHighlights = useMemo(() => {
    if (blastRadius) {
      const items: Array<{ building: BuildingNode; color: string }> = []
      for (const b of activeBuildings) {
        const hop = blastRadius.hopMap.get(b.id)
        if (hop === undefined || hop === 0) continue
        items.push({ building: b, color: getHopColor(hop) })
      }
      return items
    }

    if (shortestPath) {
      return activeBuildings
        .filter((b) => pathSet.has(b.id))
        .map((b) => ({ building: b, color: TRACE_PATH_COLOR }))
    }

    if (!selectedId) return []
    const items: Array<{ building: BuildingNode; color: string }> = []
    for (const b of activeBuildings) {
      if (b.id === selectedId) continue
      if (incomingSet.has(b.id)) {
        items.push({ building: b, color: INCOMING_COLOR })
      } else if (outgoingSet.has(b.id)) {
        items.push({ building: b, color: OUTGOING_COLOR })
      }
    }
    return items
  }, [blastRadius, shortestPath, selectedId, activeBuildings, incomingSet, outgoingSet, pathSet])

  return (
    <group>
      <InstancedBuildingGroup
        buildings={dimmedBuildings}
        displayColorMap={displayColorMap}
        hoveredId={hoveredId}
        selectedId={selectedId}
        outgoingSet={outgoingSet}
        incomingSet={incomingSet}
        overrideHighlightActive={overrideHighlightActive}
        dimmed
        theme={theme}
        onHover={onHover}
        onSelect={onSelect}
      />

      <InstancedBuildingGroup
        buildings={activeBuildings}
        displayColorMap={displayColorMap}
        hoveredId={hoveredId}
        selectedId={selectedId}
        outgoingSet={outgoingSet}
        incomingSet={incomingSet}
        overrideHighlightActive={overrideHighlightActive}
        dimmed={false}
        theme={theme}
        onHover={onHover}
        onSelect={onSelect}
      />

      {!overrideHighlightActive && (
        <LandmarkBeacons
          buildings={buildings}
          graph={graph}
          selectedId={selectedId}
          theme={theme}
        />
      )}

      {/* Expanding ground shockwave ripple in Simulate Impact mode */}
      {originBuilding && <ShockwaveRipple origin={originBuilding} maxRadius={boundsRadius} />}

      {/* Ring & wireframe highlights for connected / impacted / traced buildings */}
      {connectedHighlights.map(({ building, color }) => {
        const ringRadius = Math.max(building.width, building.depth) * 0.86
        return (
          <group key={`conn-${building.id}`}>
            <mesh
              position={[building.x, PAD_HEIGHT + 0.025, building.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={() => null}
            >
              <ringGeometry args={[ringRadius * 0.8, ringRadius, 32]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.88}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
            <lineSegments
              position={[building.x, PAD_HEIGHT + building.height / 2, building.z]}
              scale={[building.width * 1.06, building.height + 0.08, building.depth * 1.06]}
              geometry={SHARED_EDGES_GEOMETRY}
              raycast={() => null}
            >
              <lineBasicMaterial color={color} transparent opacity={0.85} />
            </lineSegments>
          </group>
        )
      })}

      {/* Numbered step badges above shortest path chain buildings */}
      {orderedPathBuildings.map(({ building, step }) => (
        <PathStepBadge key={`step-${building.id}-${step}`} building={building} step={step} />
      ))}

      {hoveredBuilding && (
        <HoverHighlight
          building={hoveredBuilding}
          color={
            displayColorMap.get(hoveredBuilding.id) ??
            LANGUAGE_PALETTE[hoveredBuilding.file.category].emissive
          }
          isLight={theme.isLight}
        />
      )}
      {selectedBuilding && (
        <SelectedHighlight
          building={selectedBuilding}
          color={
            blastRadius
              ? IMPACT_HOP_COLORS.hop1
              : shortestPath
                ? TRACE_PATH_COLOR
                : displayColorMap.get(selectedBuilding.id) ??
                  LANGUAGE_PALETTE[selectedBuilding.file.category].emissive
          }
          isLight={theme.isLight}
        />
      )}
    </group>
  )
}

function HoverHighlight({
  building,
  color,
  isLight,
}: {
  building: BuildingNode
  color: string
  isLight: boolean
}) {
  const centerY = PAD_HEIGHT + building.height / 2

  return (
    <group>
      <mesh
        position={[building.x, centerY, building.z]}
        scale={[building.width * 1.06, building.height + 0.08, building.depth * 1.06]}
        geometry={SHARED_BOX_GEOMETRY}
        raycast={() => null}
      >
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isLight ? 0.5 : 1.15}
          transparent
          opacity={0.24}
          depthWrite={false}
        />
      </mesh>
      <lineSegments
        position={[building.x, centerY, building.z]}
        scale={[building.width * 1.08, building.height + 0.1, building.depth * 1.08]}
        geometry={SHARED_EDGES_GEOMETRY}
        raycast={() => null}
      >
        <lineBasicMaterial color={isLight ? '#0969da' : '#e0f2fe'} transparent opacity={0.95} />
      </lineSegments>
    </group>
  )
}

function SelectedHighlight({
  building,
  color,
  isLight,
}: {
  building: BuildingNode
  color: string
  isLight: boolean
}) {
  const ringRef = useRef<THREE.Mesh | null>(null)
  const beaconRef = useRef<THREE.Mesh | null>(null)
  const centerY = PAD_HEIGHT + building.height / 2
  const outlineColor = isLight ? '#0969da' : '#f8fafc'

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 3.6) * 0.12
      ringRef.current.scale.set(pulse, pulse, 1)
    }
    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = (isLight ? 0.9 : 1.4) + Math.sin(t * 3.6) * 0.45
    }
  })

  const ringRadius = Math.max(building.width, building.depth) * 0.96
  const crownOffset = building.height >= 4.2 ? CROWN_HEIGHT : 0

  return (
    <group>
      <lineSegments
        position={[building.x, centerY, building.z]}
        scale={[building.width * 1.1, building.height + 0.14, building.depth * 1.1]}
        geometry={SHARED_EDGES_GEOMETRY}
        raycast={() => null}
      >
        <lineBasicMaterial color={color} />
      </lineSegments>

      <mesh
        ref={beaconRef}
        position={[
          building.x,
          PAD_HEIGHT + building.height + ROOF_HEIGHT + crownOffset + 0.08,
          building.z,
        ]}
        scale={[building.width * 0.68, 0.12, building.depth * 0.68]}
        geometry={SHARED_BOX_GEOMETRY}
        raycast={() => null}
      >
        <meshStandardMaterial
          color="#f8fafc"
          emissive={color}
          emissiveIntensity={1.5}
          toneMapped={false}
        />
      </mesh>

      <mesh
        ref={ringRef}
        position={[building.x, PAD_HEIGHT + 0.03, building.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <ringGeometry args={[ringRadius * 0.84, ringRadius, 36]} />
        <meshBasicMaterial
          color={outlineColor}
          transparent
          opacity={0.94}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

interface CameraAnim {
  startPos: THREE.Vector3
  startTarget: THREE.Vector3
  endPos: THREE.Vector3
  endTarget: THREE.Vector3
  elapsed: number
  duration: number
}

export type CameraFocusRequest =
  | { kind: 'building'; building: BuildingNode; nonce: number }
  | { kind: 'district'; district: DistrictNode; nonce: number }
  | null

interface CameraRigProps {
  layout: CityLayout
  focusTarget: CameraFocusRequest
  resetNonce: number
  repoKey: string
  autoOrbit: boolean
}

function CameraRig({ layout, focusTarget, resetNonce, repoKey, autoOrbit }: CameraRigProps) {
  const { camera } = useThree()
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const animRef = useRef<CameraAnim | null>(null)

  const overviewGoal = useMemo(() => {
    const r = Math.max(18, layout.bounds.radius)
    return {
      pos: new THREE.Vector3(r * 1.06, r * 0.86, r * 1.15),
      target: new THREE.Vector3(
        layout.bounds.centerX,
        Math.min(2.4, layout.bounds.maxHeight * 0.22),
        layout.bounds.centerZ,
      ),
    }
  }, [layout.bounds])

  const startTransition = (endPos: THREE.Vector3, endTarget: THREE.Vector3, duration: number) => {
    const controls = controlsRef.current
    const currentTarget = controls ? controls.target.clone() : new THREE.Vector3()
    animRef.current = {
      startPos: camera.position.clone(),
      startTarget: currentTarget,
      endPos: endPos.clone(),
      endTarget: endTarget.clone(),
      elapsed: 0,
      duration,
    }
  }

  useEffect(() => {
    startTransition(overviewGoal.pos, overviewGoal.target, 0.72)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoKey, resetNonce, overviewGoal])

  useEffect(() => {
    if (!focusTarget) return
    if (focusTarget.kind === 'building') {
      const b = focusTarget.building
      const targetY = PAD_HEIGHT + b.height * 0.55
      const dist = Math.max(10, Math.min(26, b.height * 1.35 + 8.5))
      startTransition(
        new THREE.Vector3(b.x + dist * 0.72, targetY + dist * 0.6, b.z + dist * 0.84),
        new THREE.Vector3(b.x, targetY, b.z),
        FLY_DURATION_SECONDS,
      )
    } else {
      const d = focusTarget.district
      const span = Math.max(d.width, d.depth, 9)
      const dist = span * 1.4
      startTransition(
        new THREE.Vector3(d.x + dist * 0.68, dist * 0.78, d.z + dist * 0.84),
        new THREE.Vector3(d.x, 1.2, d.z),
        FLY_DURATION_SECONDS,
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget])

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    const cancel = () => {
      animRef.current = null
    }
    controls.addEventListener('start', cancel)
    return () => {
      controls.removeEventListener('start', cancel)
    }
  }, [])

  useFrame((_, delta) => {
    const anim = animRef.current
    const controls = controlsRef.current
    if (!anim || !controls) return

    anim.elapsed += Math.min(delta, 0.05)
    const rawT = Math.min(1, anim.elapsed / anim.duration)
    const eased = 1 - Math.pow(1 - rawT, 3)

    camera.position.lerpVectors(anim.startPos, anim.endPos, eased)
    controls.target.lerpVectors(anim.startTarget, anim.endTarget, eased)
    controls.update()

    if (rawT >= 1) {
      animRef.current = null
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      autoRotate={autoOrbit}
      autoRotateSpeed={0.65}
      minDistance={3}
      maxDistance={Math.max(140, layout.bounds.radius * 4.4)}
      maxPolarAngle={Math.PI / 2 - 0.04}
      minPolarAngle={0.12}
    />
  )
}

function SnapshotExporter({
  snapshotNonce,
  repoSlug,
}: {
  snapshotNonce: number
  repoSlug: string
}) {
  const { gl, scene, camera } = useThree()
  const handledRef = useRef(0)

  useEffect(() => {
    if (snapshotNonce === 0 || snapshotNonce === handledRef.current) return
    handledRef.current = snapshotNonce
    gl.render(scene, camera)
    const dataUrl = gl.domElement.toDataURL('image/png')
    const safeName = repoSlug.toLowerCase().replace(/[^a-z0-9-_]+/g, '-')
    const link = document.createElement('a')
    link.download = `gitmap-${safeName}.png`
    link.href = dataUrl
    link.click()
  }, [snapshotNonce, repoSlug, gl, scene, camera])

  return null
}

interface CitySceneProps {
  layout: CityLayout
  graph: DependencyGraph
  activity: RepoActivityData | null
  repoKey: string
  repoSlug: string
  theme: StudioTheme
  colorMode: CityColorMode
  showLabels: boolean
  hoveredId: string | null
  selectedId: string | null
  blastRadius: BlastRadiusResult | null
  shortestPath: ShortestPathResult | null
  arcViewMode: ArcViewMode
  autoOrbit: boolean
  focusTarget: CameraFocusRequest
  resetNonce: number
  snapshotNonce: number
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingNode | null) => void
}

export function CityScene({
  layout,
  graph,
  activity,
  repoKey,
  repoSlug,
  theme,
  colorMode,
  showLabels,
  hoveredId,
  selectedId,
  blastRadius,
  shortestPath,
  arcViewMode,
  autoOrbit,
  focusTarget,
  resetNonce,
  snapshotNonce,
  onHover,
  onSelect,
}: CitySceneProps) {
  const { bounds } = layout

  const districtColorMap = useMemo(
    () => buildDistrictColorMap(layout.districts),
    [layout.districts],
  )

  const displayColorMap = useMemo(() => {
    const map = new Map<string, string>()

    // Phase 5 override: Simulate Impact colors buildings by hop distance
    if (blastRadius) {
      for (const b of layout.buildings) {
        const hop = blastRadius.hopMap.get(b.id)
        if (hop !== undefined) {
          map.set(b.id, getHopColor(hop))
        } else {
          map.set(b.id, b.color)
        }
      }
      return map
    }

    // Phase 5 override: Trace Path highlights chain in emerald
    if (shortestPath) {
      const pathSet = new Set(shortestPath.path)
      for (const b of layout.buildings) {
        map.set(b.id, pathSet.has(b.id) ? TRACE_PATH_COLOR : b.color)
      }
      return map
    }

    if (colorMode === 'language') {
      for (const b of layout.buildings) {
        map.set(b.id, b.color)
      }
      return map
    }

    if (colorMode === 'districts') {
      for (const b of layout.buildings) {
        map.set(b.id, districtColorMap.get(b.district) ?? b.color)
      }
      return map
    }

    if (colorMode === 'activity') {
      const mutedSlate = theme.isLight ? '#cbd5e1' : '#334155'
      const maxTouch = Math.max(1, activity?.maxTouchCount ?? 1)
      let newestTs = 0
      for (const c of activity?.commits ?? []) {
        const ts = Date.parse(c.date)
        if (!Number.isNaN(ts) && ts > newestTs) newestTs = ts
      }

      for (const b of layout.buildings) {
        const stats = activity?.fileActivity[b.id]
        if (!stats || stats.touchCount === 0) {
          map.set(b.id, mutedSlate)
          continue
        }
        const ageDays = newestTs > 0 ? Math.max(0, (newestTs - Date.parse(stats.latestDate)) / 86_400_000) : 0
        const recencyBoost = Math.max(0, 1 - ageDays / 30)
        const touchNorm = stats.touchCount / maxTouch
        const intensity = Math.min(1, touchNorm * 0.65 + recencyBoost * 0.35)
        const color = intensity > 0.7 ? '#34d399' : intensity > 0.4 ? '#10b981' : '#059669'
        map.set(b.id, color)
      }
      return map
    }

    let minScore = Infinity
    let maxScore = -Infinity
    const scores: Array<[string, number]> = []

    for (const b of layout.buildings) {
      const incoming = graph.importedBy[b.id]?.length ?? 0
      const score = computeFileRiskScore(b.file, incoming)
      if (score < minScore) minScore = score
      if (score > maxScore) maxScore = score
      scores.push([b.id, score])
    }

    const span = Math.max(1.5, maxScore - minScore)
    for (const [id, score] of scores) {
      map.set(id, riskScoreToColor((score - minScore) / span))
    }
    return map
  }, [blastRadius, shortestPath, colorMode, layout.buildings, districtColorMap, graph.importedBy, activity, theme.isLight])

  const initialPos = useMemo(() => {
    const r = Math.max(18, bounds.radius)
    return [r * 1.06, r * 0.86, r * 1.15] as [number, number, number]
  }, [bounds.radius])

  return (
    <div className="h-full w-full">
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: 42, near: 0.2, far: 1200, position: initialPos }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: theme.isLight ? 1.02 : 1.14,
        }}
        onPointerMissed={() => onSelect(null)}
      >
        <color attach="background" args={[theme.scene.background]} />
        <fog attach="fog" args={[theme.scene.fogColor, bounds.radius * 2.1, bounds.radius * 5.2]} />

        <SkyDome theme={theme} radius={Math.max(40, bounds.radius)} />

        <ambientLight intensity={theme.scene.ambientIntensity} color={theme.scene.ambientColor} />
        <hemisphereLight
          args={[theme.scene.hemiSky, theme.scene.hemiGround, theme.scene.hemiIntensity]}
        />

        <directionalLight
          position={[bounds.radius * 0.95, bounds.radius * 1.45, bounds.radius * 0.72]}
          intensity={theme.scene.keyIntensity}
          color={theme.scene.keyColor}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-bounds.radius * 1.35}
          shadow-camera-right={bounds.radius * 1.35}
          shadow-camera-top={bounds.radius * 1.35}
          shadow-camera-bottom={-bounds.radius * 1.35}
          shadow-camera-near={1}
          shadow-camera-far={bounds.radius * 4.5}
          shadow-bias={-0.0005}
        />

        <directionalLight
          position={[-bounds.radius * 1.1, bounds.radius * 0.65, -bounds.radius * 0.9]}
          intensity={theme.scene.rimIntensity}
          color={theme.scene.rimColor}
        />
        <directionalLight
          position={[0, bounds.radius * 0.4, -bounds.radius * 1.3]}
          intensity={theme.scene.fillIntensity}
          color={theme.scene.fillColor}
        />

        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.02, 0]}
          receiveShadow
          onClick={() => onSelect(null)}
        >
          <planeGeometry args={[bounds.radius * 16, bounds.radius * 16]} />
          <meshStandardMaterial
            color={theme.scene.groundColor}
            roughness={theme.isLight ? 0.96 : 0.92}
            metalness={theme.isLight ? 0.02 : 0.08}
          />
        </mesh>

        <Grid
          position={[0, 0.005, 0]}
          args={[bounds.radius * 7, bounds.radius * 7]}
          cellSize={2}
          cellThickness={0.55}
          cellColor={theme.scene.gridCell}
          sectionSize={10}
          sectionThickness={1.05}
          sectionColor={theme.scene.gridSection}
          fadeDistance={bounds.radius * 3.2}
          fadeStrength={1.65}
          infiniteGrid
        />

        {layout.districts.map((district) => {
          const accentColor =
            colorMode === 'districts'
              ? districtColorMap.get(district.name) ?? district.dominantColor
              : district.dominantColor
          return (
            <DistrictPad
              key={`${repoKey}-${district.name}`}
              district={district}
              accentColor={accentColor}
              emphasizeBorder={colorMode === 'districts'}
              theme={theme}
              showLabels={showLabels}
            />
          )
        })}

        <BuildingsLayer
          buildings={layout.buildings}
          graph={graph}
          displayColorMap={displayColorMap}
          boundsRadius={bounds.radius}
          hoveredId={hoveredId}
          selectedId={selectedId}
          blastRadius={blastRadius}
          shortestPath={shortestPath}
          theme={theme}
          onHover={onHover}
          onSelect={(building) => onSelect(building)}
        />

        <DependencyArcs
          buildings={layout.buildings}
          graph={graph}
          selectedId={selectedId}
          arcViewMode={arcViewMode}
          webColor={theme.scene.arcWebColor}
          webOpacity={theme.scene.arcWebOpacity}
          blastRadius={blastRadius}
          shortestPath={shortestPath}
        />

        <CameraRig
          layout={layout}
          focusTarget={focusTarget}
          resetNonce={resetNonce}
          repoKey={repoKey}
          autoOrbit={autoOrbit}
        />

        <SnapshotExporter snapshotNonce={snapshotNonce} repoSlug={repoSlug} />
      </Canvas>
    </div>
  )
}
