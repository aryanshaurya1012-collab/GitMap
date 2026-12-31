import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { QuadraticBezierLine } from '@react-three/drei'
import * as THREE from 'three'
import type { ArcViewMode, BuildingNode, DependencyGraph } from '../types/repo'
import {
  TRACE_PATH_COLOR,
  getHopColor,
} from '../lib/graphAnalysis'
import type { BlastRadiusResult, ShortestPathResult } from '../lib/graphAnalysis'

const PAD_HEIGHT = 0.24
const ROOF_HEIGHT = 0.085
const SETBACK_THRESHOLD = 3.8
const SETBACK_HEIGHT_RATIO = 0.18
const MAX_ALL_ROADS_EDGES = 260
const MAX_ANIMATED_ARCS = 40
const PACKETS_PER_ARC = 2

export const OUTGOING_COLOR = '#38bdf8' // cyan — files this building imports
export const INCOMING_COLOR = '#fb923c' // amber/orange — blast radius dependents

interface ArcCurveData {
  key: string
  start: [number, number, number]
  mid: [number, number, number]
  end: [number, number, number]
  curve: THREE.QuadraticBezierCurve3
  color: string
  lineWidth: number
  endpointMode: 'end' | 'start' | 'none'
}

function getRoofAnchor(b: BuildingNode): [number, number, number] {
  const setbackH = b.height >= SETBACK_THRESHOLD ? b.height * SETBACK_HEIGHT_RATIO : 0
  return [b.x, PAD_HEIGHT + b.height + setbackH + ROOF_HEIGHT + 0.08, b.z]
}

function buildArc(
  key: string,
  from: BuildingNode,
  to: BuildingNode,
  color: string,
  lineWidth: number,
  endpointMode: 'end' | 'start' | 'none',
  extraLift = 0,
): ArcCurveData {
  const start = getRoofAnchor(from)
  const end = getRoofAnchor(to)
  const dx = end[0] - start[0]
  const dz = end[2] - start[2]
  const horizDist = Math.hypot(dx, dz)
  const peakY =
    Math.max(start[1], end[1]) + Math.min(20, Math.max(2.8, horizDist * 0.28)) + extraLift
  const mid: [number, number, number] = [(start[0] + end[0]) / 2, peakY, (start[2] + end[2]) / 2]

  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...start),
    new THREE.Vector3(...mid),
    new THREE.Vector3(...end),
  )

  return { key, start, mid, end, curve, color, lineWidth, endpointMode }
}

const PARTICLE_GEOMETRY = new THREE.SphereGeometry(0.19, 12, 12)

function PulseParticles({
  arcs,
  speed = 0.55,
  isLight = false,
}: {
  arcs: ArcCurveData[]
  speed?: number
  isLight?: boolean
}) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tempPos = useMemo(() => new THREE.Vector3(), [])
  const tempColor = useMemo(() => new THREE.Color(), [])
  const whiteColor = useMemo(() => new THREE.Color('#ffffff'), [])

  // Gracefully cap animated fiber-optic orbs to keep 60fps rock-solid on dense graphs
  const animatedArcs = useMemo(
    () => (arcs.length > MAX_ANIMATED_ARCS ? arcs.slice(0, MAX_ANIMATED_ARCS) : arcs),
    [arcs],
  )
  const instanceCount = animatedArcs.length * PACKETS_PER_ARC

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh || instanceCount === 0) return

    const elapsed = clock.getElapsedTime()
    let instanceIdx = 0

    for (let i = 0; i < animatedArcs.length; i++) {
      const arc = animatedArcs[i]
      const baseOffset = i * 0.17

      for (let p = 0; p < PACKETS_PER_ARC; p++) {
        // Lead bright packet + staggered trailing companion packet
        const stagger = p === 0 ? 0 : 0.5
        const rawT = (elapsed * speed + baseOffset + stagger) % 1
        arc.curve.getPoint(rawT, tempPos)

        const envelope = Math.sin(rawT * Math.PI)
        const packetScale = p === 0 ? 0.55 + envelope * 0.92 : 0.42 + envelope * 0.62
        dummy.position.copy(tempPos)
        dummy.scale.setScalar(packetScale)
        dummy.updateMatrix()
        mesh.setMatrixAt(instanceIdx, dummy.matrix)

        tempColor.set(arc.color)
        if (!isLight && p === 0) {
          tempColor.lerp(whiteColor, 0.35)
        }
        mesh.setColorAt(instanceIdx, tempColor)
        instanceIdx += 1
      }
    }

    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  if (instanceCount === 0) return null

  return (
    <instancedMesh
      key={`pulses-${instanceCount}-${isLight ? 'l' : 'd'}`}
      ref={meshRef}
      args={[PARTICLE_GEOMETRY, undefined, instanceCount]}
      raycast={() => null}
    >
      <meshBasicMaterial
        color="#ffffff"
        transparent
        opacity={isLight ? 0.92 : 0.96}
        blending={isLight ? THREE.NormalBlending : THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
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
  isLight: boolean
  blastRadius: BlastRadiusResult | null
  shortestPath: ShortestPathResult | null
}

export function DependencyArcs({
  buildings,
  graph,
  selectedId,
  arcViewMode,
  webColor,
  webOpacity,
  isLight,
  blastRadius,
  shortestPath,
}: DependencyArcsProps) {
  const buildingMap = useMemo(() => {
    const map = new Map<string, BuildingNode>()
    for (const b of buildings) {
      map.set(b.id, b)
    }
    return map
  }, [buildings])

  // City-wide low-opacity road web (hidden during simulation / path trace for clarity)
  const cityWebArcs = useMemo(() => {
    if (arcViewMode !== 'all' || blastRadius || shortestPath) return []
    const arcs: ArcCurveData[] = []
    for (const edge of graph.edges) {
      if (arcs.length >= MAX_ALL_ROADS_EDGES) break
      const from = buildingMap.get(edge.from)
      const to = buildingMap.get(edge.to)
      if (!from || !to || from.id === to.id) continue
      arcs.push(buildArc(`web-${edge.from}->${edge.to}`, from, to, webColor, 0.95, 'none'))
    }
    return arcs
  }, [arcViewMode, graph.edges, buildingMap, webColor, blastRadius, shortestPath])

  // Primary active arcs depending on mode: Simulate Impact > Trace Path > Focus Selected
  const activeArcs = useMemo(() => {
    if (blastRadius) {
      const arcs: ArcCurveData[] = []
      blastRadius.cascadeEdges.forEach((edge, idx) => {
        const from = buildingMap.get(edge.from)
        const to = buildingMap.get(edge.to)
        if (!from || !to || from.id === to.id) return
        const color = getHopColor(edge.hop)
        const width = edge.hop === 1 ? 2.8 : edge.hop === 2 ? 2.3 : 1.9
        arcs.push(
          buildArc(
            `blast-${edge.from}->${edge.to}`,
            from,
            to,
            color,
            width,
            'end',
            (idx % 3) * 0.4 + edge.hop * 0.35,
          ),
        )
      })
      return arcs
    }

    if (shortestPath && shortestPath.path.length >= 2) {
      const arcs: ArcCurveData[] = []
      for (let i = 0; i < shortestPath.path.length - 1; i++) {
        const from = buildingMap.get(shortestPath.path[i])
        const to = buildingMap.get(shortestPath.path[i + 1])
        if (!from || !to) continue
        arcs.push(
          buildArc(
            `trace-${i}-${from.id}->${to.id}`,
            from,
            to,
            TRACE_PATH_COLOR,
            3.2,
            'end',
            0.9,
          ),
        )
      }
      return arcs
    }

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
          2.2,
          'end',
          (idx % 3) * 0.45,
        ),
      )
    })

    incoming.forEach((sourceId, idx) => {
      const source = buildingMap.get(sourceId)
      if (!source || source.id === selected.id) return
      const isMutual = outgoing.includes(sourceId)
      arcs.push(
        buildArc(
          `in-${source.id}->${selected.id}`,
          source,
          selected,
          INCOMING_COLOR,
          2.6,
          'start',
          (isMutual ? 1.8 : 0.4) + (idx % 3) * 0.45,
        ),
      )
    })

    return arcs
  }, [blastRadius, shortestPath, selectedId, graph.imports, graph.importedBy, buildingMap])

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

      {/* Active arcs (Simulation cascade, Shortest Path emerald, or Focus Selected) */}
      {activeArcs.map((arc) => (
        <group key={arc.key}>
          <QuadraticBezierLine
            start={arc.start}
            mid={arc.mid}
            end={arc.end}
            color={arc.color}
            lineWidth={arc.lineWidth}
            transparent
            opacity={0.94}
            toneMapped={false}
            raycast={() => null}
          />
          {arc.endpointMode !== 'none' && (
            <mesh
              position={arc.endpointMode === 'end' ? arc.end : arc.start}
              raycast={() => null}
            >
              <sphereGeometry args={[shortestPath ? 0.24 : 0.2, 12, 12]} />
              <meshBasicMaterial color={arc.color} toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}

      {/* Traveling animated fiber-optic light orbs along active arcs */}
      <PulseParticles
        arcs={activeArcs}
        speed={blastRadius ? 0.68 : shortestPath ? 0.85 : 0.55}
        isLight={isLight}
      />
    </group>
  )
}
