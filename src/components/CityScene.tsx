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
} from '../types/repo'
import { LANGUAGE_PALETTE } from '../lib/format'
import {
  buildDistrictColorMap,
  computeFileRiskScore,
  riskScoreToColor,
} from '../lib/architect'
import { DependencyArcs, INCOMING_COLOR, OUTGOING_COLOR } from './DependencyArcs'

const PAD_HEIGHT = 0.22
const ROOF_HEIGHT = 0.085
const FLY_DURATION_SECONDS = 0.62

const SHARED_BOX_GEOMETRY = new THREE.BoxGeometry(1, 1, 1)
const SHARED_EDGES_GEOMETRY = new THREE.EdgesGeometry(SHARED_BOX_GEOMETRY)

function createDistrictLabelTexture(
  name: string,
  fileCount: number,
  accentColor: string,
): THREE.CanvasTexture {
  const width = 512
  const height = 96
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, width, height)

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
    ctx.beginPath()
    ctx.roundRect(10, 12, width - 20, height - 24, 16)
    ctx.fill()

    ctx.fillStyle = accentColor
    ctx.beginPath()
    ctx.arc(38, height / 2, 8, 0, Math.PI * 2)
    ctx.fill()

    const displayName = name === 'root' ? 'root' : `${name}/`
    const truncated = displayName.length > 18 ? `${displayName.slice(0, 16)}…` : displayName
    ctx.font = '700 32px "JetBrains Mono", Consolas, monospace'
    ctx.fillStyle = '#e2e8f0'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(truncated, 60, height / 2 + 1)

    const countText = `${fileCount}`
    ctx.font = '600 26px "JetBrains Mono", Consolas, monospace'
    ctx.fillStyle = '#94a3b8'
    ctx.textAlign = 'right'
    ctx.fillText(countText, width - 34, height / 2 + 1)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

function DistrictPad({
  district,
  accentColor,
  emphasizeBorder,
}: {
  district: DistrictNode
  accentColor: string
  emphasizeBorder: boolean
}) {
  const labelTexture = useMemo(
    () => createDistrictLabelTexture(district.name, district.fileCount, accentColor),
    [district.name, district.fileCount, accentColor],
  )

  useEffect(() => {
    return () => {
      labelTexture.dispose()
    }
  }, [labelTexture])

  const labelWidth = Math.min(district.width - 0.5, 4.6)
  const labelHeight = labelWidth * (96 / 512)
  const labelZ = district.z + district.depth / 2 - 0.58

  return (
    <group>
      <mesh
        position={[district.x, PAD_HEIGHT / 2, district.z]}
        scale={[district.width, PAD_HEIGHT, district.depth]}
        geometry={SHARED_BOX_GEOMETRY}
        receiveShadow
      >
        <meshStandardMaterial color="#111827" roughness={0.86} metalness={0.22} />
      </mesh>

      <lineSegments
        position={[district.x, PAD_HEIGHT / 2 + 0.004, district.z]}
        scale={[district.width + 0.01, PAD_HEIGHT + 0.01, district.depth + 0.01]}
        geometry={SHARED_EDGES_GEOMETRY}
      >
        <lineBasicMaterial
          color={accentColor}
          transparent
          opacity={emphasizeBorder ? 0.85 : 0.42}
        />
      </lineSegments>

      <mesh position={[district.x, PAD_HEIGHT + 0.01, labelZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[labelWidth, labelHeight]} />
        <meshBasicMaterial map={labelTexture} transparent depthWrite={false} />
      </mesh>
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
  dimmed: boolean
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
  dimmed,
  onHover,
  onSelect,
}: InstancedGroupProps) {
  const bodyRef = useRef<THREE.InstancedMesh | null>(null)
  const roofRef = useRef<THREE.InstancedMesh | null>(null)

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tempColor = useMemo(() => new THREE.Color(), [])
  const whiteColor = useMemo(() => new THREE.Color('#f8fafc'), [])
  const dimTint = useMemo(() => new THREE.Color('#1e293b'), [])
  const outTint = useMemo(() => new THREE.Color(OUTGOING_COLOR), [])
  const inTint = useMemo(() => new THREE.Color(INCOMING_COLOR), [])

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
      dummy.scale.set(b.width * 0.9, ROOF_HEIGHT, b.depth * 0.9)
      dummy.updateMatrix()
      roof.setMatrixAt(i, dummy.matrix)
    }

    body.instanceMatrix.needsUpdate = true
    roof.instanceMatrix.needsUpdate = true
    body.computeBoundingSphere()
    roof.computeBoundingSphere()
  }, [buildings, dummy])

  useEffect(() => {
    const body = bodyRef.current
    const roof = roofRef.current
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
        tempColor.lerp(dimTint, 0.72)
      } else if (isSelected) {
        tempColor.lerp(whiteColor, 0.4)
      } else if (isIncoming) {
        tempColor.lerp(inTint, 0.35)
      } else if (isOutgoing) {
        tempColor.lerp(outTint, 0.3)
      } else if (isHovered) {
        tempColor.lerp(whiteColor, 0.28)
      }
      body.setColorAt(i, tempColor)

      tempColor.set(baseHex).lerp(whiteColor, 0.28)
      if (dimmed && !isHovered) {
        tempColor.lerp(dimTint, 0.8)
      } else if (isSelected) {
        tempColor.lerp(whiteColor, 0.55)
      } else if (isIncoming) {
        tempColor.copy(inTint).lerp(whiteColor, 0.25)
      } else if (isOutgoing) {
        tempColor.copy(outTint).lerp(whiteColor, 0.25)
      } else if (isHovered) {
        tempColor.lerp(whiteColor, 0.5)
      }
      roof.setColorAt(i, tempColor)
    }

    if (body.instanceColor) body.instanceColor.needsUpdate = true
    if (roof.instanceColor) roof.instanceColor.needsUpdate = true
  }, [
    buildings,
    displayColorMap,
    hoveredId,
    selectedId,
    outgoingSet,
    incomingSet,
    dimmed,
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
          roughness={dimmed ? 0.8 : 0.32}
          metalness={dimmed ? 0.1 : 0.28}
          transparent={dimmed}
          opacity={dimmed ? 0.24 : 1}
          depthWrite={!dimmed}
        />
      </instancedMesh>

      <instancedMesh
        key={`${dimmed ? 'dim' : 'act'}-roof-${buildings.length}`}
        ref={roofRef}
        args={[SHARED_BOX_GEOMETRY, undefined, buildings.length]}
        raycast={() => null}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={dimmed ? 0.7 : 0.2}
          metalness={dimmed ? 0.15 : 0.45}
          emissive={dimmed ? '#090d16' : '#1e293b'}
          emissiveIntensity={dimmed ? 0.05 : 0.55}
          transparent={dimmed}
          opacity={dimmed ? 0.2 : 1}
          depthWrite={!dimmed}
        />
      </instancedMesh>
    </group>
  )
}

interface BuildingsLayerProps {
  buildings: BuildingNode[]
  graph: DependencyGraph
  displayColorMap: Map<string, string>
  hoveredId: string | null
  selectedId: string | null
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingNode) => void
}

function BuildingsLayer({
  buildings,
  graph,
  displayColorMap,
  hoveredId,
  selectedId,
  onHover,
  onSelect,
}: BuildingsLayerProps) {
  const { outgoingSet, incomingSet, activeBuildings, dimmedBuildings } = useMemo(() => {
    if (!selectedId) {
      return {
        outgoingSet: new Set<string>(),
        incomingSet: new Set<string>(),
        activeBuildings: buildings,
        dimmedBuildings: [] as BuildingNode[],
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
    }
  }, [buildings, graph.imports, graph.importedBy, selectedId])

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

  const connectedHighlights = useMemo(() => {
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
  }, [selectedId, activeBuildings, incomingSet, outgoingSet])

  return (
    <group>
      <InstancedBuildingGroup
        buildings={dimmedBuildings}
        displayColorMap={displayColorMap}
        hoveredId={hoveredId}
        selectedId={selectedId}
        outgoingSet={outgoingSet}
        incomingSet={incomingSet}
        dimmed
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
        dimmed={false}
        onHover={onHover}
        onSelect={onSelect}
      />

      {connectedHighlights.map(({ building, color }) => {
        const ringRadius = Math.max(building.width, building.depth) * 0.82
        return (
          <group key={`conn-${building.id}`}>
            <mesh
              position={[building.x, PAD_HEIGHT + 0.02, building.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={() => null}
            >
              <ringGeometry args={[ringRadius * 0.82, ringRadius, 32]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.78}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
            <lineSegments
              position={[building.x, PAD_HEIGHT + building.height / 2, building.z]}
              scale={[building.width * 1.05, building.height + 0.06, building.depth * 1.05]}
              geometry={SHARED_EDGES_GEOMETRY}
              raycast={() => null}
            >
              <lineBasicMaterial color={color} transparent opacity={0.7} />
            </lineSegments>
          </group>
        )
      })}

      {hoveredBuilding && (
        <HoverHighlight
          building={hoveredBuilding}
          color={displayColorMap.get(hoveredBuilding.id) ?? LANGUAGE_PALETTE[hoveredBuilding.file.category].emissive}
        />
      )}
      {selectedBuilding && (
        <SelectedHighlight
          building={selectedBuilding}
          color={displayColorMap.get(selectedBuilding.id) ?? LANGUAGE_PALETTE[selectedBuilding.file.category].emissive}
        />
      )}
    </group>
  )
}

function HoverHighlight({ building, color }: { building: BuildingNode; color: string }) {
  const centerY = PAD_HEIGHT + building.height / 2

  return (
    <group>
      <mesh
        position={[building.x, centerY, building.z]}
        scale={[building.width * 1.05, building.height + 0.06, building.depth * 1.05]}
        geometry={SHARED_BOX_GEOMETRY}
        raycast={() => null}
      >
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={1.15}
          transparent
          opacity={0.26}
          depthWrite={false}
        />
      </mesh>
      <lineSegments
        position={[building.x, centerY, building.z]}
        scale={[building.width * 1.07, building.height + 0.08, building.depth * 1.07]}
        geometry={SHARED_EDGES_GEOMETRY}
        raycast={() => null}
      >
        <lineBasicMaterial color="#e0f2fe" transparent opacity={0.95} />
      </lineSegments>
    </group>
  )
}

function SelectedHighlight({ building, color }: { building: BuildingNode; color: string }) {
  const ringRef = useRef<THREE.Mesh | null>(null)
  const beaconRef = useRef<THREE.Mesh | null>(null)
  const centerY = PAD_HEIGHT + building.height / 2

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 3.4) * 0.1
      ringRef.current.scale.set(pulse, pulse, 1)
    }
    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = 1.25 + Math.sin(t * 3.4) * 0.45
    }
  })

  const ringRadius = Math.max(building.width, building.depth) * 0.92

  return (
    <group>
      <lineSegments
        position={[building.x, centerY, building.z]}
        scale={[building.width * 1.09, building.height + 0.12, building.depth * 1.09]}
        geometry={SHARED_EDGES_GEOMETRY}
        raycast={() => null}
      >
        <lineBasicMaterial color="#e0f2fe" />
      </lineSegments>

      <mesh
        ref={beaconRef}
        position={[building.x, PAD_HEIGHT + building.height + ROOF_HEIGHT + 0.08, building.z]}
        scale={[building.width * 0.88, 0.11, building.depth * 0.88]}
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
        position={[building.x, PAD_HEIGHT + 0.025, building.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <ringGeometry args={[ringRadius * 0.85, ringRadius, 36]} />
        <meshBasicMaterial
          color="#e0f2fe"
          transparent
          opacity={0.92}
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
    const r = Math.max(16, layout.bounds.radius)
    return {
      pos: new THREE.Vector3(r * 1.08, r * 0.92, r * 1.18),
      target: new THREE.Vector3(
        layout.bounds.centerX,
        Math.min(2.2, layout.bounds.maxHeight * 0.2),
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
      const dist = Math.max(9.5, Math.min(24, b.height * 1.35 + 8.5))
      startTransition(
        new THREE.Vector3(b.x + dist * 0.72, targetY + dist * 0.62, b.z + dist * 0.85),
        new THREE.Vector3(b.x, targetY, b.z),
        FLY_DURATION_SECONDS,
      )
    } else {
      const d = focusTarget.district
      const span = Math.max(d.width, d.depth, 8)
      const dist = span * 1.45
      startTransition(
        new THREE.Vector3(d.x + dist * 0.7, dist * 0.8, d.z + dist * 0.85),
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
      maxDistance={Math.max(120, layout.bounds.radius * 4.2)}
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
  repoKey: string
  repoSlug: string
  colorMode: CityColorMode
  hoveredId: string | null
  selectedId: string | null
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
  repoKey,
  repoSlug,
  colorMode,
  hoveredId,
  selectedId,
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

    // Risk Heatmap mode: cool teal -> amber -> crimson based on incoming dependents * 3 + log(size)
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
  }, [colorMode, layout.buildings, districtColorMap, graph.importedBy])

  const initialPos = useMemo(() => {
    const r = Math.max(16, bounds.radius)
    return [r * 1.08, r * 0.92, r * 1.18] as [number, number, number]
  }, [bounds.radius])

  return (
    <div className="h-full w-full">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 42, near: 0.2, far: 900, position: initialPos }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onPointerMissed={() => onSelect(null)}
      >
        <color attach="background" args={['#090d16']} />
        <fog attach="fog" args={['#090d16', bounds.radius * 1.9, bounds.radius * 4.8]} />

        <ambientLight intensity={0.34} color="#cbd5e1" />
        <hemisphereLight args={['#93c5fd', '#0f172a', 0.58]} />

        <directionalLight
          position={[bounds.radius * 0.95, bounds.radius * 1.45, bounds.radius * 0.7]}
          intensity={1.35}
          color="#f8fafc"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-bounds.radius * 1.3}
          shadow-camera-right={bounds.radius * 1.3}
          shadow-camera-top={bounds.radius * 1.3}
          shadow-camera-bottom={-bounds.radius * 1.3}
          shadow-camera-near={1}
          shadow-camera-far={bounds.radius * 4.5}
          shadow-bias={-0.0005}
        />

        <directionalLight
          position={[-bounds.radius * 1.1, bounds.radius * 0.65, -bounds.radius * 0.9]}
          intensity={0.55}
          color="#60a5fa"
        />
        <directionalLight
          position={[0, bounds.radius * 0.35, -bounds.radius * 1.3]}
          intensity={0.28}
          color="#a78bfa"
        />

        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.02, 0]}
          receiveShadow
          onClick={() => onSelect(null)}
        >
          <planeGeometry args={[bounds.radius * 14, bounds.radius * 14]} />
          <meshStandardMaterial color="#090d16" roughness={0.95} metalness={0.08} />
        </mesh>

        <Grid
          position={[0, 0.005, 0]}
          args={[bounds.radius * 6, bounds.radius * 6]}
          cellSize={2}
          cellThickness={0.55}
          cellColor="#1e293b"
          sectionSize={10}
          sectionThickness={1.05}
          sectionColor="#334155"
          fadeDistance={bounds.radius * 3.1}
          fadeStrength={1.6}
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
            />
          )
        })}

        <BuildingsLayer
          buildings={layout.buildings}
          graph={graph}
          displayColorMap={displayColorMap}
          hoveredId={hoveredId}
          selectedId={selectedId}
          onHover={onHover}
          onSelect={(building) => onSelect(building)}
        />

        <DependencyArcs
          buildings={layout.buildings}
          graph={graph}
          selectedId={selectedId}
          arcViewMode={arcViewMode}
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
