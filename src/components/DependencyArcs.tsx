import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { QuadraticBezierLine } from '@react-three/drei'
import * as THREE from 'three'
import type { ArcViewMode, BuildingNode, DependencyGraph } from '../types/repo'

const PAD_HEIGHT = 0.22
const ROOF_HEIGHT = 0.085
const MAX_ALL_ROADS_EDGES = 260

export const OUTGOING_COLOR = '#38bdf8' // cyan — files this building imports
export const INCOMING_COLOR = '#fb923c' // amber/orange — blast radius dependents

interface ArcCurveData {
  key: string
  start: [number, number, number]
  mid: [number, number, number]
  end: [number, number, number]
  curve: THREE.QuadraticBezierCurve3
  color: string
  direction: 'outgoing' | 'incoming'
}

function getRoofAnchor(b: BuildingNode): [number, number, number] {
  return [b.x, PAD_HEIGHT + b.height + ROOF_HEIGHT + 0.08, b.z]
}

function buildArc(
  key: string,
  from: BuildingNode,
  to: BuildingNode,
  color: string,
  direction: 'outgoing' | 'incoming',
  extraLift = 0,
): ArcCurveData {
  const start = getRoofAnchor(from)
  const end = getRoofAnchor(to)
  const dx = end[0] - start[0]
  const dz = end[2] - start[2]
  const horizDist = Math.hypot(dx, dz)
  const peakY = Math.max(start[1], end[1]) + Math.min(18, Math.max(2.6, horizDist * 0.28)) + extraLift
  const mid: [number, number, number] = [(start[0] + end[0]) / 2, peakY, (start[2] + end[2]) / 2]

  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...start),
    new THREE.Vector3(...mid),
    new THREE.Vector3(...end),
  )

  return { key, start, mid, end, curve, color, direction }
}

interface PulseParticlesProps {
  arcs: ArcCurveData[]
}

const PARTICLE_GEOMETRY = new THREE.SphereGeometry(0.16, 10, 10)

function PulseParticles({ arcs }: PulseParticlesProps) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tempPos = useMemo(() => new THREE.Vector3(), [])
  const tempColor = useMemo(() => new THREE.Color(), [])

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh || arcs.length === 0) return

    const elapsed = clock.getElapsedTime()
    for (let i = 0; i < arcs.length; i++) {
      const arc = arcs[i]
      // Stagger each pulse nicely along its curve
      const rawT = (elapsed * 0.55 + (i * 0.17)) % 1
      arc.curve.getPoint(rawT, tempPos)

      // Smooth fade-in/out scale at endpoints
      const scale = 0.6 + Math.sin(rawT * Math.PI) * 0.75
      dummy.position.copy(tempPos)
      dummy.scale.setScalar(scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)

      tempColor.set(arc.color)
      mesh.setColorAt(i, tempColor)
    }

    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  if (arcs.length === 0) return null

  return (
    <instancedMesh
      key={`pulses-${arcs.length}`}
      ref={meshRef}
      args={[PARTICLE_GEOMETRY, undefined, arcs.length]}
      raycast={() => null}
    >
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  )
}

interface DependencyArcsProps {
  buildings: BuildingNode[]
  graph: DependencyGraph
  selectedId: string | null
  arcViewMode: ArcViewMode
  webColor: string
  webOpacity: number
}

export function DependencyArcs({
  buildings,
  graph,
  selectedId,
  arcViewMode,
  webColor,
  webOpacity,
}: DependencyArcsProps) {
  const buildingMap = useMemo(() => {
    const map = new Map<string, BuildingNode>()
    for (const b of buildings) {
      map.set(b.id, b)
    }
    return map
  }, [buildings])

  // City-wide low-opacity road web (only computed in "all" mode)
  const cityWebArcs = useMemo(() => {
    if (arcViewMode !== 'all') return []
    const arcs: ArcCurveData[] = []
    for (const edge of graph.edges) {
      if (arcs.length >= MAX_ALL_ROADS_EDGES) break
      const from = buildingMap.get(edge.from)
      const to = buildingMap.get(edge.to)
      if (!from || !to || from.id === to.id) continue
      arcs.push(buildArc(`web-${edge.from}->${edge.to}`, from, to, '#38bdf8', 'outgoing'))
    }
    return arcs
  }, [arcViewMode, graph.edges, buildingMap])

  // Focused selected-building arcs (outgoing cyan + incoming amber blast radius)
  const selectedArcs = useMemo(() => {
    if (!selectedId) return []
    const selected = buildingMap.get(selectedId)
    if (!selected) return []

    const arcs: ArcCurveData[] = []
    const outgoing = graph.imports[selectedId] ?? []
    const incoming = graph.importedBy[selectedId] ?? []

    outgoing.forEach((targetId, idx) => {
      const target = buildingMap.get(targetId)
      if (!target || target.id === selected.id) return
      arcs.push(
        buildArc(
          `out-${selected.id}->${target.id}`,
          selected,
          target,
          OUTGOING_COLOR,
          'outgoing',
          (idx % 3) * 0.45,
        ),
      )
    })

    incoming.forEach((sourceId, idx) => {
      const source = buildingMap.get(sourceId)
      if (!source || source.id === selected.id) return
      // Slightly higher lift when bidirectional so both arcs read clearly side-by-side
      const isMutual = outgoing.includes(sourceId)
      arcs.push(
        buildArc(
          `in-${source.id}->${selected.id}`,
          source,
          selected,
          INCOMING_COLOR,
          'incoming',
          (isMutual ? 1.8 : 0.4) + (idx % 3) * 0.45,
        ),
      )
    })

    return arcs
  }, [selectedId, graph.imports, graph.importedBy, buildingMap])

  return (
    <group>
      {/* Low-opacity city-wide dependency web */}
      {cityWebArcs.map((arc) => (
        <QuadraticBezierLine
          key={arc.key}
          start={arc.start}
          mid={arc.mid}
          end={arc.end}
          color={webColor}
          lineWidth={0.95}
          transparent
          opacity={selectedId ? webOpacity * 0.42 : webOpacity}
          depthWrite={false}
          raycast={() => null}
        />
      ))}

      {/* Bright glowing selected arcs */}
      {selectedArcs.map((arc) => (
        <group key={arc.key}>
          <QuadraticBezierLine
            start={arc.start}
            mid={arc.mid}
            end={arc.end}
            color={arc.color}
            lineWidth={arc.direction === 'incoming' ? 2.6 : 2.2}
            transparent
            opacity={0.92}
            toneMapped={false}
            raycast={() => null}
          />
          {/* Endpoint beacon dot */}
          <mesh
            position={arc.direction === 'outgoing' ? arc.end : arc.start}
            raycast={() => null}
          >
            <sphereGeometry args={[0.2, 12, 12]} />
            <meshBasicMaterial color={arc.color} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Traveling animated pulse beads along active arcs */}
      <PulseParticles arcs={selectedArcs} />
    </group>
  )
}
