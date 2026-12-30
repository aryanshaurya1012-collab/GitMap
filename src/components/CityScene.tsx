import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { Grid, OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import type { BuildingNode, CityLayout, DistrictNode, HoverInfo } from '../types/repo'
import { LANGUAGE_PALETTE } from '../lib/format'

const PAD_HEIGHT = 0.22
const ROOF_HEIGHT = 0.085

const SHARED_BOX_GEOMETRY = new THREE.BoxGeometry(1, 1, 1)
const SHARED_EDGES_GEOMETRY = new THREE.EdgesGeometry(SHARED_BOX_GEOMETRY)

function createDistrictLabelTexture(name: string, fileCount: number, accentColor: string): THREE.CanvasTexture {
  const width = 512
  const height = 96
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, width, height)

    // Subtle dark pill backing
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
    ctx.beginPath()
    ctx.roundRect(10, 12, width - 20, height - 24, 16)
    ctx.fill()

    // Left accent dot
    ctx.fillStyle = accentColor
    ctx.beginPath()
    ctx.arc(38, height / 2, 8, 0, Math.PI * 2)
    ctx.fill()

    // Folder label text
    const displayName = name === 'root' ? 'root' : `${name}/`
    const truncated = displayName.length > 18 ? `${displayName.slice(0, 16)}…` : displayName
    ctx.font = '700 32px "JetBrains Mono", Consolas, monospace'
    ctx.fillStyle = '#e2e8f0'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(truncated, 60, height / 2 + 1)

    // File count badge on right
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

interface DistrictPadProps {
  district: DistrictNode
}

function DistrictPad({ district }: DistrictPadProps) {
  const labelTexture = useMemo(
    () => createDistrictLabelTexture(district.name, district.fileCount, district.accentColor),
    [district.name, district.fileCount, district.accentColor],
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
      {/* Raised slate foundation slab */}
      <mesh
        position={[district.x, PAD_HEIGHT / 2, district.z]}
        scale={[district.width, PAD_HEIGHT, district.depth]}
        geometry={SHARED_BOX_GEOMETRY}
        receiveShadow
      >
        <meshStandardMaterial color="#111827" roughness={0.86} metalness={0.22} />
      </mesh>

      {/* Subtle glowing perimeter outline */}
      <lineSegments
        position={[district.x, PAD_HEIGHT / 2 + 0.004, district.z]}
        scale={[district.width + 0.01, PAD_HEIGHT + 0.01, district.depth + 0.01]}
        geometry={SHARED_EDGES_GEOMETRY}
      >
        <lineBasicMaterial color={district.dominantColor} transparent opacity={0.45} />
      </lineSegments>

      {/* Flat high-DPI folder name plate */}
      <mesh
        position={[district.x, PAD_HEIGHT + 0.01, labelZ]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[labelWidth, labelHeight]} />
        <meshBasicMaterial map={labelTexture} transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

interface BuildingsLayerProps {
  buildings: BuildingNode[]
  hoveredId: string | null
  selectedId: string | null
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingNode) => void
}

function BuildingsLayer({
  buildings,
  hoveredId,
  selectedId,
  onHover,
  onSelect,
}: BuildingsLayerProps) {
  const bodyRef = useRef<THREE.InstancedMesh | null>(null)
  const roofRef = useRef<THREE.InstancedMesh | null>(null)

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tempColor = useMemo(() => new THREE.Color(), [])
  const whiteColor = useMemo(() => new THREE.Color('#f8fafc'), [])

  // Populate instance transforms
  useEffect(() => {
    const body = bodyRef.current
    const roof = roofRef.current
    if (!body || !roof) return

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i]
      // Body shaft
      dummy.position.set(b.x, PAD_HEIGHT + b.height / 2, b.z)
      dummy.scale.set(b.width, b.height, b.depth)
      dummy.updateMatrix()
      body.setMatrixAt(i, dummy.matrix)

      // Roof cap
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

  // Populate instance colors (updates smoothly on hover/selection without rebuilding matrices)
  useEffect(() => {
    const body = bodyRef.current
    const roof = roofRef.current
    if (!body || !roof) return

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i]
      const isSelected = b.id === selectedId
      const isHovered = b.id === hoveredId

      tempColor.set(b.color)
      if (isSelected) {
        tempColor.lerp(whiteColor, 0.38)
      } else if (isHovered) {
        tempColor.lerp(whiteColor, 0.28)
      }
      body.setColorAt(i, tempColor)

      tempColor.set(LANGUAGE_PALETTE[b.file.category].emissive)
      if (isSelected || isHovered) {
        tempColor.lerp(whiteColor, 0.55)
      }
      roof.setColorAt(i, tempColor)
    }

    if (body.instanceColor) body.instanceColor.needsUpdate = true
    if (roof.instanceColor) roof.instanceColor.needsUpdate = true
  }, [buildings, hoveredId, selectedId, tempColor, whiteColor])

  // Cursor feedback
  useEffect(() => {
    document.body.style.cursor = hoveredId ? 'pointer' : 'auto'
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [hoveredId])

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

  const handlePointerOut = () => {
    onHover(null)
  }

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 6) return // ignore drag-orbit release
    const instanceId = e.instanceId
    if (instanceId === undefined) return
    const building = buildings[instanceId]
    if (!building) return
    onSelect(building)
  }

  const hoveredBuilding = useMemo(
    () => (hoveredId ? buildings.find((b) => b.id === hoveredId) ?? null : null),
    [buildings, hoveredId],
  )

  const selectedBuilding = useMemo(
    () => (selectedId ? buildings.find((b) => b.id === selectedId) ?? null : null),
    [buildings, selectedId],
  )

  // Key forces clean InstancedMesh allocation when count changes across repos
  const meshKey = buildings.length

  return (
    <group>
      {/* Main building bodies (1 draw call) */}
      <instancedMesh
        key={`body-${meshKey}`}
        ref={bodyRef}
        args={[SHARED_BOX_GEOMETRY, undefined, Math.max(1, buildings.length)]}
        castShadow
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.34} metalness={0.28} />
      </instancedMesh>

      {/* Subtle architectural roof caps (1 draw call) */}
      <instancedMesh
        key={`roof-${meshKey}`}
        ref={roofRef}
        args={[SHARED_BOX_GEOMETRY, undefined, Math.max(1, buildings.length)]}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.22}
          metalness={0.45}
          emissive="#1e293b"
          emissiveIntensity={0.45}
        />
      </instancedMesh>

      {/* Emissive hover highlight shell */}
      {hoveredBuilding && (
        <HoverHighlight building={hoveredBuilding} />
      )}

      {/* Persistent selected building beacon & ring */}
      {selectedBuilding && (
        <SelectedHighlight building={selectedBuilding} />
      )}
    </group>
  )
}

function HoverHighlight({ building }: { building: BuildingNode }) {
  const emissive = LANGUAGE_PALETTE[building.file.category].emissive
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
          color={emissive}
          emissive={emissive}
          emissiveIntensity={1.15}
          transparent
          opacity={0.24}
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

function SelectedHighlight({ building }: { building: BuildingNode }) {
  const ringRef = useRef<THREE.Mesh | null>(null)
  const beaconRef = useRef<THREE.Mesh | null>(null)
  const emissive = LANGUAGE_PALETTE[building.file.category].emissive
  const centerY = PAD_HEIGHT + building.height / 2

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 3.2) * 0.09
      ringRef.current.scale.set(pulse, pulse, 1)
    }
    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = 1.2 + Math.sin(t * 3.2) * 0.45
    }
  })

  const ringRadius = Math.max(building.width, building.depth) * 0.85

  return (
    <group>
      {/* Crisp white-cyan frame */}
      <lineSegments
        position={[building.x, centerY, building.z]}
        scale={[building.width * 1.09, building.height + 0.12, building.depth * 1.09]}
        geometry={SHARED_EDGES_GEOMETRY}
        raycast={() => null}
      >
        <lineBasicMaterial color="#38bdf8" />
      </lineSegments>

      {/* Glowing rooftop beacon */}
      <mesh
        ref={beaconRef}
        position={[building.x, PAD_HEIGHT + building.height + ROOF_HEIGHT + 0.08, building.z]}
        scale={[building.width * 0.86, 0.1, building.depth * 0.86]}
        geometry={SHARED_BOX_GEOMETRY}
        raycast={() => null}
      >
        <meshStandardMaterial
          color="#f0f9ff"
          emissive={emissive}
          emissiveIntensity={1.4}
          toneMapped={false}
        />
      </mesh>

      {/* Pulsing ground ring */}
      <mesh
        ref={ringRef}
        position={[building.x, PAD_HEIGHT + 0.025, building.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <ringGeometry args={[ringRadius * 0.86, ringRadius, 36]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

interface CameraRigProps {
  layout: CityLayout
  focusTarget: { building: BuildingNode; nonce: number } | null
  resetNonce: number
  repoKey: string
}

function CameraRig({ layout, focusTarget, resetNonce, repoKey }: CameraRigProps) {
  const { camera } = useThree()
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const animGoal = useRef<{
    pos: THREE.Vector3
    target: THREE.Vector3
  } | null>(null)

  const overviewGoal = useMemo(() => {
    const r = Math.max(16, layout.bounds.radius)
    return {
      pos: new THREE.Vector3(r * 1.08, r * 0.92, r * 1.18),
      target: new THREE.Vector3(layout.bounds.centerX, Math.min(2.2, layout.bounds.maxHeight * 0.2), layout.bounds.centerZ),
    }
  }, [layout.bounds])

  // Frame city on repo change or reset button click
  useEffect(() => {
    animGoal.current = {
      pos: overviewGoal.pos.clone(),
      target: overviewGoal.target.clone(),
    }
  }, [repoKey, resetNonce, overviewGoal])

  // Focus selected building smoothly
  useEffect(() => {
    if (!focusTarget) return
    const b = focusTarget.building
    const targetY = PAD_HEIGHT + b.height * 0.55
    const dist = Math.max(7.5, Math.min(18, b.height * 1.25 + 6.5))
    animGoal.current = {
      target: new THREE.Vector3(b.x, targetY, b.z),
      pos: new THREE.Vector3(b.x + dist * 0.72, targetY + dist * 0.58, b.z + dist * 0.85),
    }
  }, [focusTarget])

  // Cancel smooth camera lerp the moment the user grabs the controls
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    const cancel = () => {
      animGoal.current = null
    }
    controls.addEventListener('start', cancel)
    return () => {
      controls.removeEventListener('start', cancel)
    }
  }, [])

  useFrame((_, delta) => {
    const goal = animGoal.current
    const controls = controlsRef.current
    if (!goal || !controls) return

    const step = 1 - Math.exp(-Math.min(delta, 0.05) * 5.2)
    camera.position.lerp(goal.pos, step)
    controls.target.lerp(goal.target, step)
    controls.update()

    if (
      camera.position.distanceTo(goal.pos) < 0.06 &&
      controls.target.distanceTo(goal.target) < 0.06
    ) {
      camera.position.copy(goal.pos)
      controls.target.copy(goal.target)
      controls.update()
      animGoal.current = null
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      minDistance={3}
      maxDistance={Math.max(120, layout.bounds.radius * 4.2)}
      maxPolarAngle={Math.PI / 2 - 0.04}
      minPolarAngle={0.12}
    />
  )
}

interface CitySceneProps {
  layout: CityLayout
  repoKey: string
  hoveredId: string | null
  selectedId: string | null
  focusTarget: { building: BuildingNode; nonce: number } | null
  resetNonce: number
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingNode | null) => void
}

export function CityScene({
  layout,
  repoKey,
  hoveredId,
  selectedId,
  focusTarget,
  resetNonce,
  onHover,
  onSelect,
}: CitySceneProps) {
  const { bounds } = layout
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
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onPointerMissed={() => onSelect(null)}
      >
        <color attach="background" args={['#090d16']} />
        <fog attach="fog" args={['#090d16', bounds.radius * 1.9, bounds.radius * 4.6]} />

        {/* Architectural dark-mode lighting */}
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

        {/* Cool rim light & subtle violet fill for building depth */}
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

        {/* Ground plane receiving soft shadows */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.02, 0]}
          receiveShadow
          onClick={() => onSelect(null)}
        >
          <planeGeometry args={[bounds.radius * 14, bounds.radius * 14]} />
          <meshStandardMaterial color="#090d16" roughness={0.95} metalness={0.08} />
        </mesh>

        {/* Crisp infinite-fade street grid */}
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

        {/* District foundation pads & labels */}
        {layout.districts.map((district) => (
          <DistrictPad key={`${repoKey}-${district.name}`} district={district} />
        ))}

        {/* Instanced city buildings */}
        <BuildingsLayer
          buildings={layout.buildings}
          hoveredId={hoveredId}
          selectedId={selectedId}
          onHover={onHover}
          onSelect={(building) => onSelect(building)}
        />

        <CameraRig
          layout={layout}
          focusTarget={focusTarget}
          resetNonce={resetNonce}
          repoKey={repoKey}
        />
      </Canvas>
    </div>
  )
}
