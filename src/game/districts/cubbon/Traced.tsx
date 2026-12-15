'use client'

import * as THREE from 'three'
import { useMemo } from 'react'
import { C, UI } from '@/lib/palette'
import { BASE } from '../../layout'
import { mat, texMat } from '../../materials'
import { asphaltTex, grassTex, repeated } from '../../textures'
import { Box, Cyl, Sign } from '../../world/kit'
import { Bench } from '../../world/Park'
import { HALF, PARK, ROADS, FOOTPATHS, TRACED, nearestRoad, type TracedLine, type XZ } from './map'
import { BUILDINGS, HC_HEIGHT, THINGS, type Building, type Thing } from './layout'
import { buildingGeometry, frontOf } from './buildingGeometry'
import { EDGE, drapePositions, heightAt, tessellate } from './terrain'
import { KERB_H, roadEdges } from './roadEdges'
import { LANDMARK_IDS } from './landmarks'
import { sightFor } from './Landmarks'

// Draws the OpenStreetMap trace: the ground (lawns, pitches, water, roads, paths) and every
// traced building and street object. Data © OpenStreetMap contributors, ODbL.

const PI = Math.PI
export const EXT = HALF + 15

// --- flat shapes on the ground ------------------------------------------------------------------

/** Triangles for one outline, lying flat at height y; UVs in world metres ÷ `uv`. */
export function flat(rings: XZ[][], y: number, uv = 4) {
  const pos: number[] = []
  const uvs: number[] = []
  for (const ring of rings) {
    const contour = ring.map(([x, z]) => new THREE.Vector2(x, z))
    if (contour.length < 3) continue
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      // triangulateShape winds them either way: make every triangle face up
      const [p, q, r] = [ring[a], ring[b], ring[c]]
      const up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0
      for (const v of up ? [p, q, r] : [p, r, q]) {
        pos.push(v[0], y, v[1])
        uvs.push(v[0] / uv, v[1] / uv)
      }
    }
  }
  return finish(pos, uvs)
}

/** Flat strips along each line, with round joints so bends don't open gaps. */
export function ribbons(lines: TracedLine[], y: number, uv = 10) {
  const pos: number[] = []
  const uvs: number[] = []
  const tri = (a: XZ, b: XZ, c: XZ) => {
    for (const v of [a, b, c]) {
      pos.push(v[0], y, v[1])
      uvs.push(v[0] / uv, v[1] / uv)
    }
  }
  for (const l of lines) {
    const r = l.width / 2
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, az] = l.pts[i - 1]
      const [bx, bz] = l.pts[i]
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 1e-3) continue
      const px = (-(bz - az) / len) * r
      const pz = ((bx - ax) / len) * r
      const a1: XZ = [ax + px, az + pz]
      const a2: XZ = [ax - px, az - pz]
      const b1: XZ = [bx + px, bz + pz]
      const b2: XZ = [bx - px, bz - pz]
      tri(a1, b1, a2)
      tri(a2, b1, b2)
    }
    for (const [cx, cz] of l.pts) {
      for (let k = 0; k < 8; k++) {
        const t0 = (k / 8) * PI * 2
        const t1 = ((k + 1) / 8) * PI * 2
        tri([cx, cz], [cx + Math.cos(t1) * r, cz + Math.sin(t1) * r], [cx + Math.cos(t0) * r, cz + Math.sin(t0) * r])
      }
    }
  }
  return finish(pos, uvs, 3)
}

/** Cut into small triangles and laid onto the ground's slopes (terrain.ts), so no flat sheet cuts through a rise. */
function finish(flatPos: number[], flatUvs: number[], cut = 2.5) {
  const t = tessellate(flatPos, flatUvs, cut)
  const pos = new Float32Array(t.pos)
  drapePositions(pos)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t.uvs!, 2))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** A square of ground, `half` each way from the middle, in `cell` squares, laid onto the slopes at `y` above them. */
export function groundSheet(half: number, cell: number, y: number, uv = 4) {
  const n = Math.ceil((half * 2) / cell)
  const pos = new Float32Array((n + 1) * (n + 1) * 3)
  const uvs = new Float32Array((n + 1) * (n + 1) * 2)
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = -half + (i * half * 2) / n
      const z = -half + (j * half * 2) / n
      const k = j * (n + 1) + i
      pos.set([x, y + heightAt(x, z), z], k * 3)
      uvs.set([x / uv, z / uv], k * 2)
    }
  const idx = new Uint32Array(n * n * 6)
  let q = 0
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i
      idx.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], q)
      q += 6
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** The flat land beyond the district, with a hole where the sloping ground is. */
function farLand(half: number, hole: number) {
  const outer = new THREE.Shape([new THREE.Vector2(-half, -half), new THREE.Vector2(half, -half), new THREE.Vector2(half, half), new THREE.Vector2(-half, half)])
  outer.holes.push(new THREE.Path([new THREE.Vector2(-hole, -hole), new THREE.Vector2(-hole, hole), new THREE.Vector2(hole, hole), new THREE.Vector2(hole, -hole)]))
  return new THREE.ShapeGeometry(outer)
}

const near = (ring: XZ[]) => ring.some(([x, z]) => Math.abs(x) < EXT && Math.abs(z) < EXT)

/** Each traced area kind and how it is drawn: a colour (or the lawn), and its layer. */
const AREA_LOOK: Record<string, { c: string | 'lawn'; layer: number }> = {
  'landuse:commercial': { c: '#C9BFAE', layer: 1 },
  'landuse:retail': { c: '#C9BFAE', layer: 1 },
  'landuse:residential': { c: '#CDC3B1', layer: 1 },
  'landuse:education': { c: '#CFC4AC', layer: 1 },
  'landuse:religious': { c: '#D3C6AA', layer: 1 },
  'landuse:military': { c: '#B9B49E', layer: 1 },
  'landuse:construction': { c: '#BFA889', layer: 1 },
  'amenity:parking': { c: '#9E9C96', layer: 2 },
  'leisure:park': { c: 'lawn', layer: 2 },
  'leisure:garden': { c: '#7FA457', layer: 3 },
  'landuse:grass': { c: 'lawn', layer: 3 },
  'landuse:recreation_ground': { c: 'lawn', layer: 2 },
  'natural:wood': { c: '#6F9148', layer: 3 },
  'leisure:pitch': { c: '#6FA54A', layer: 4 },
  'leisure:track': { c: '#B5573B', layer: 4 },
  'leisure:swimming_pool': { c: '#59A6C7', layer: 5 },
  'natural:water': { c: '#5E92AE', layer: 5 },
}

// --- kerbs, medians and lane lines ------------------------------------------------------------------

const ROAD_Y = BASE + 0.085
const KERB_YELLOW = new THREE.Color('#D9AE2E')
const KERB_BLACK = new THREE.Color('#2E2D2B')
const KERB_GREY = new THREE.Color('#A39E93')

/** Kerbs (Bengaluru's painted black and yellow), medians and lane lines, laid on the slopes. See roadEdges.ts. */
export function roadEdgeGeometry() {
  const { kerbs, dashes } = roadEdges(undefined, undefined, EXT)
  const pos: number[] = []
  const col: number[] = []
  const quad = (p: number[][], c: THREE.Color) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = p[k]
      pos.push(x, y + heightAt(x, z), z)
      col.push(c.r, c.g, c.b)
    }
  }
  const top = ROAD_Y + KERB_H
  const foot = ROAD_Y - 0.05
  for (const k of kerbs) {
    const [ax, az] = k.a
    const [bx, bz] = k.b
    const [cx, cz] = [bx + k.nx * k.w, bz + k.nz * k.w]
    const [dx, dz] = [ax + k.nx * k.w, az + k.nz * k.w]
    // wind each face so it faces up or away from its side; the side towards the road gets the paint
    const face = (k.b[0] - k.a[0]) * k.nz - (k.b[1] - k.a[1]) * k.nx > 0
    const paint = k.yellow ? KERB_YELLOW : KERB_BLACK
    const up = [[ax, top, az], [dx, top, dz], [cx, top, cz], [bx, top, bz]]
    const side = [[ax, foot, az], [ax, top, az], [bx, top, bz], [bx, foot, bz]]
    quad(face ? up : [...up].reverse(), k.median ? paint : KERB_GREY)
    quad(face ? side : [...side].reverse(), paint)
    if (!k.median) {
      const back = [[dx, foot, dz], [cx, foot, cz], [cx, top, cz], [dx, top, dz]]
      quad(face ? back : [...back].reverse(), KERB_GREY)
    }
  }
  const kerbGeo = new THREE.BufferGeometry()
  kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  kerbGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  kerbGeo.computeVertexNormals()
  kerbGeo.computeBoundingSphere()

  const lp: number[] = []
  const y = ROAD_Y + 0.006
  for (const d of dashes) {
    const len = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) || 1
    const nx = (-(d.b[1] - d.a[1]) / len) * (d.w / 2)
    const nz = ((d.b[0] - d.a[0]) / len) * (d.w / 2)
    const c = [
      [d.a[0] + nx, d.a[1] + nz],
      [d.b[0] + nx, d.b[1] + nz],
      [d.b[0] - nx, d.b[1] - nz],
      [d.a[0] - nx, d.a[1] - nz],
    ]
    // facing up whichever way the line runs
    const order = (c[1][0] - c[0][0]) * (c[3][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[3][0] - c[0][0]) < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    for (const k of order) lp.push(c[k][0], y + heightAt(c[k][0], c[k][1]), c[k][1])
  }
  const lineGeo = new THREE.BufferGeometry()
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3))
  lineGeo.computeVertexNormals()
  lineGeo.computeBoundingSphere()
  return { kerbGeo, lineGeo }
}

const kerbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })

export function TracedGround() {
  const [farGeo, aroundGeo, pavingGeo] = useMemo(() => [farLand(700, EDGE - 1), groundSheet(EDGE, 5, -0.05), groundSheet(EXT, 2, BASE)], [])
  const edges = useMemo(() => roadEdgeGeometry(), [])
  const parts = useMemo(() => {
    const out: { key: string; geo: THREE.BufferGeometry; m: THREE.Material }[] = []
    const lawn = texMat('cubbon-lawn-world', () => repeated(grassTex(), 1, 1), { rough: 0.95 })
    const groups = new Map<string, XZ[][]>()
    const add = (key: string, ring: XZ[]) => groups.set(key, [...(groups.get(key) ?? []), ring])
    for (const a of TRACED.areas) {
      const look = AREA_LOOK[a.kind]
      if (!look || !near(a.ring) || a.id === PARK.id) continue
      add(`${look.layer}|${look.c}`, a.ring)
    }
    out.push({ key: 'park', geo: flat([PARK.ring], BASE + 0.02), m: lawn })
    for (const [key, rings] of groups) {
      const [layer, c] = key.split('|')
      out.push({ key, geo: flat(rings, BASE + 0.02 + Number(layer) * 0.012), m: c === 'lawn' ? lawn : mat(c, { rough: 0.95, grade: false }) })
    }
    const asphalt = texMat('cubbon-asphalt-world', () => repeated(asphaltTex(), 1, 1), { rough: 0.92, vary: true })
    out.push({ key: 'roads', geo: ribbons(ROADS, BASE + 0.085), m: asphalt })
    const steps = FOOTPATHS.filter((l) => l.kind === 'steps')
    const inParkPaths = FOOTPATHS.filter((l) => l.kind !== 'steps')
    out.push({ key: 'paths', geo: ribbons(inParkPaths, BASE + 0.095), m: mat(C.PATH, { rough: 0.95, grade: false }) })
    out.push({ key: 'steps', geo: ribbons(steps, BASE + 0.1), m: mat(C.KOTA, { rough: 0.9, grade: false }) })
    return out
  }, [])
  return (
    <>
      <mesh geometry={farGeo} material={mat('#8FA765', { grade: false })} position={[0, -0.05, 0]} rotation={[-PI / 2, 0, 0]} />
      {/* the land around the district, easing from its slopes back to level */}
      <mesh geometry={aroundGeo} material={mat('#8FA765', { grade: false })} receiveShadow />
      {/* the city's paving, everywhere the trace has nothing else */}
      <mesh geometry={pavingGeo} material={mat('#C2B8A6', { rough: 0.95, grade: false })} receiveShadow />
      {parts.map((p) => (
        <mesh key={p.key} geometry={p.geo} material={p.m} receiveShadow />
      ))}
      <mesh geometry={edges.kerbGeo} material={kerbMat} receiveShadow />
      <mesh geometry={edges.lineGeo} material={mat('#EDEAE0', { rough: 0.7, grade: false })} receiveShadow />
    </>
  )
}

// --- buildings -------------------------------------------------------------------------------------

// How each building looks is decided in buildings.ts and drawn in buildingGeometry.ts.
export { buildingGeometry }

const buildingMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })

export function TracedBuildings() {
  // split into a few pieces by area, so the ones behind the camera are skipped
  const pieces = useMemo(() => {
    const cells = new Map<string, Building[]>()
    for (const b of BUILDINGS) {
      // the named landmarks are modelled on their own (Landmarks.tsx)
      if (LANDMARK_IDS.has(b.id)) continue
      const [x, z] = b.ring[0]
      const k = `${Math.floor(x / 60)}|${Math.floor(z / 60)}`
      cells.set(k, [...(cells.get(k) ?? []), b])
    }
    return [...cells.entries()].map(([k, list]) => ({ k, geo: buildingGeometry(list) }))
  }, [])
  return (
    <>
      {pieces.map((p) => (
        <mesh key={p.k} geometry={p.geo} material={buildingMat} castShadow receiveShadow />
      ))}
    </>
  )
}

/** The High Court's name, on the wall that faces the road. */
export function CourtSign({ x, z, rot, len }: { x: number; z: number; rot: number; len: number }) {
  return (
    <group position={[x, BASE, z]} rotation={[0, rot, 0]}>
      <Sign
        p={[0, Math.min(6.2, HC_HEIGHT * 0.62), 0.12]}
        w={Math.min(10, len - 1)}
        h={0.9}
        spec={{ title: 'HIGH COURT OF KARNATAKA', kn: 'ಕರ್ನಾಟಕ ಉಚ್ಚ ನ್ಯಾಯಾಲಯ', sub: 'ATTARA KACHERI', bg: '#D9A441', fg: '#A63A2B' }}
        frame={'#D9A441'}
        depth={0.05}
      />
    </group>
  )
}

/** A gallery's own name on a board over its glass front, on the wall nearest the road (from the mapped gallery inside). */
export function GalleryBoards() {
  const boards = useMemo(
    () =>
      BUILDINGS.filter((b) => b.look.gallery).map((b) => {
        const f = frontOf(b.ring, (x, z) => nearestRoad(x, z))
        const storeyH = b.look.wallH / b.look.storeys
        // drawn inside StaticMerge, which lifts it onto the slope where it stands: give its height above that
        return { b, f, y: b.foot - heightAt(f.x, f.z) + b.look.minH + Math.min(2.6, storeyH - 0.5) + 0.4 }
      }),
    [],
  )
  return (
    <>
      {boards.map(({ b, f, y }) => (
        <group key={b.id} position={[f.x, y, f.z]} rotation={[0, f.rot, 0]}>
          <Sign p={[0, 0, 0.12]} w={Math.max(1.4, Math.min(5, f.len - 0.6))} h={0.5} spec={{ title: b.look.gallery!.toUpperCase(), bg: C.WALL_WHITE, fg: C.GRILLE }} frame={C.GRILLE} depth={0.05} />
        </group>
      ))}
    </>
  )
}

// --- statues, fountains, boards and the rest ----------------------------------------------------------

const BRONZE = { c: '#5A5340', metal: 0.5, rough: 0.5 } as const
const STONE = '#CFC6B4'

function Statue({ t }: { t: Thing }) {
  return (
    <group position={[t.x, BASE, t.z]}>
      <Box s={[1.5, 0.3, 1.5]} p={[0, 0.15, 0]} c={'#B3A993'} />
      <Box s={[1.1, 1.6, 1.1]} p={[0, 1.1, 0]} c={STONE} />
      <Box s={[1.25, 0.2, 1.25]} p={[0, 1.95, 0]} c={'#B3A993'} />
      <Cyl rt={0.22} rb={0.3} h={1.2} p={[0, 2.65, 0]} {...BRONZE} />
      <Cyl rt={0.15} h={0.3} p={[0, 3.4, 0]} {...BRONZE} />
    </group>
  )
}

function Fountain({ t }: { t: Thing }) {
  return (
    <group position={[t.x, BASE, t.z]}>
      <Cyl rt={1.6} h={0.5} p={[0, 0.25, 0]} c={STONE} seg={20} />
      <Cyl rt={1.4} h={0.05} p={[0, 0.48, 0]} c={'#6FA3C1'} seg={20} rough={0.2} />
      <Cyl rt={0.25} h={1.2} p={[0, 0.9, 0]} c={STONE} seg={10} />
      <Cyl rt={0.55} rb={0.2} h={0.25} p={[0, 1.55, 0]} c={STONE} seg={12} />
    </group>
  )
}

function Artwork({ t }: { t: Thing }) {
  const hue = ['#E8552E', '#2E6FB7', '#F2C230', '#2E8B4E'][t.id % 4]
  return (
    <group position={[t.x, BASE, t.z]} rotation={[0, (t.id % 7) * 0.4, 0]}>
      <Box s={[1, 0.4, 1]} p={[0, 0.2, 0]} c={'#B3A993'} />
      <Box s={[0.35, 1.8, 0.35]} p={[0, 1.3, 0]} r={[0.25, 0, 0.2]} c={hue} />
      <Box s={[0.9, 0.3, 0.3]} p={[0, 2.1, 0]} r={[0, 0.6, 0.3]} c={hue} />
    </group>
  )
}

function Board({ t }: { t: Thing }) {
  return (
    <group position={[t.x, BASE, t.z]} rotation={[0, (t.id % 8) * (PI / 4), 0]}>
      {[-0.55, 0.55].map((x) => (
        <Box key={x} s={[0.1, 1.7, 0.1]} p={[x, 0.85, 0]} c={C.WOOD} />
      ))}
      <Sign p={[0, 1.35, 0.06]} w={1.3} h={0.75} spec={{ title: (t.name ?? 'INFORMATION').toUpperCase().slice(0, 28), kn: 'ಮಾಹಿತಿ', sub: 'CUBBON PARK', bg: '#2F4A3A', fg: UI.CREAM }} frame={C.WOOD} depth={0.04} />
    </group>
  )
}

function Toilet({ t }: { t: Thing }) {
  return (
    <group position={[t.x, BASE, t.z]}>
      <Box s={[3, 2.6, 2.4]} p={[0, 1.3, 0]} c={'#D9C7A7'} />
      <Box s={[3.3, 0.25, 2.7]} p={[0, 2.72, 0]} c={'#8E5A3C'} />
      <Sign p={[0, 2.1, 1.22]} w={1.6} h={0.45} spec={{ title: 'TOILETS', kn: 'ಶೌಚಾಲಯ', sub: '', bg: C.BMTC_BLUE, fg: '#FFFFFF' }} frame={C.WALL_WHITE} depth={0.03} />
    </group>
  )
}

function Locomotive({ t }: { t: Thing }) {
  const BLACK = '#2A2A2E'
  return (
    <group position={[t.x, BASE, t.z]}>
      <Box s={[6.4, 0.2, 1.6]} p={[0, 0.1, 0]} c={'#6B5B4B'} />
      <Cyl rt={0.6} h={3.4} r={[0, 0, PI / 2]} p={[0.6, 1.25, 0]} c={BLACK} seg={14} metal={0.4} />
      <Box s={[1.8, 2.2, 1.7]} p={[-2, 1.4, 0]} c={'#8C2F25'} />
      <Box s={[2, 0.2, 1.9]} p={[-2, 2.6, 0]} c={BLACK} />
      <Cyl rt={0.18} h={0.8} p={[2, 2.2, 0]} c={BLACK} />
      {[-2, -0.6, 0.8, 2.2].flatMap((x) => [-1, 1].map((s) => <Cyl key={`${x}${s}`} rt={0.45} h={0.12} r={[PI / 2, 0, 0]} p={[x, 0.5, s * 0.8]} c={'#B5523A'} seg={12} />))}
    </group>
  )
}

export function TracedThings() {
  return (
    <>
      {THINGS.map((t) =>
        sightFor(t) ??
        (t.draw === 'statue' ? (
          <Statue key={t.id} t={t} />
        ) : t.draw === 'bench' ? (
          <Bench key={t.id} p={[t.x, t.z]} rot={Math.atan2(nearestRoad(t.x, t.z).x - t.x, nearestRoad(t.x, t.z).z - t.z)} />
        ) : t.draw === 'fountain' ? (
          <Fountain key={t.id} t={t} />
        ) : t.draw === 'artwork' ? (
          <Artwork key={t.id} t={t} />
        ) : t.draw === 'board' ? (
          <Board key={t.id} t={t} />
        ) : t.draw === 'toilet' ? (
          <Toilet key={t.id} t={t} />
        ) : t.draw === 'locomotive' ? (
          <Locomotive key={t.id} t={t} />
        ) : null),
      )}
    </>
  )
}

// --- the palms and pines the map names ----------------------------------------------------------------

export function Palm({ x, z, seed }: { x: number; z: number; seed: number }) {
  return (
    <group position={[x, BASE, z]} rotation={[0, seed, 0]}>
      <Cyl rt={0.18} rb={0.26} h={7} p={[0, 3.5, 0]} c={'#B9B3A6'} seg={8} rough={0.8} />
      {Array.from({ length: 7 }, (_, i) => (
        <group key={i} position={[0, 7, 0]} rotation={[0, (i / 7) * PI * 2, 0]}>
          <Box s={[0.5, 0.06, 2.6]} p={[0, -0.35, 1.2]} r={[0.45, 0, 0]} c={'#4F7A35'} rough={0.7} grade={false} />
        </group>
      ))}
    </group>
  )
}

export function Pine({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, BASE, z]}>
      <Cyl rt={0.14} rb={0.22} h={2} p={[0, 1, 0]} c={C.TRUNK} seg={8} />
      <Cyl rt={0.02} rb={1.6} h={2.6} p={[0, 2.8, 0]} c={'#3F6B3A'} seg={9} grade={false} />
      <Cyl rt={0.02} rb={1.2} h={2.2} p={[0, 4.2, 0]} c={'#47743F'} seg={9} grade={false} />
      <Cyl rt={0.02} rb={0.8} h={1.8} p={[0, 5.4, 0]} c={'#4F7C45'} seg={9} grade={false} />
    </group>
  )
}
