'use client'

import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { C } from '@/lib/palette'
import { BASE } from '../../layout'
import { canopyGeo } from '../../geometry'
import { leafMat, mat } from '../../materials'
import { Box, Cyl } from '../../world/kit'
import { ribbons } from './Traced'
import {
  BOATS,
  FOREST,
  LOTUS_PADS,
  POTS,
  ROSES,
  ROSE_GARDEN,
  ROSE_YAW,
  SHADE_HOUSES,
  SHRUBS,
  TRAIN_CARS,
  TRAIN_TRACK,
  alongTrack,
  trackSleepers,
  type Boat,
  type ForestTree,
  type TreeKind,
} from './nature'
import { G, groundAt, type XZ } from './map'
import { drapePositions, groundY } from './terrain'
import type { TracedLine } from './trace'

// Green.tsx draws nature.ts: the park's trees as instanced meshes in map chunks, with a detailed build near
// the camera and a light one further off, then the gardens, the Lotus Pond and Bal Bhavan's train.

const PI = Math.PI

// --- tree shapes, one per kind, near and far -------------------------------------------------------------

type Blob = [number, number, number, number]
type Look = { deep: string; mid: string; light: string; flower?: string; trunk: string; near: Blob[]; far: Blob[]; trunkParts: [rt: number, rb: number, h: number, x?: number, z?: number, tilt?: number, yaw?: number][] }

function ring(n: number, rad: number, y: number, r: number, jitter = 0, phase = 0): Blob[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * PI * 2 + phase
    return [Math.cos(a) * rad, y + ((i * 37) % 5) * jitter * 0.2, Math.sin(a) * rad, r] as Blob
  })
}

const LOOKS: Record<TreeKind, Look> = {
  // the rain tree's wide umbrella
  rain: {
    deep: C.LEAF_DEEP,
    mid: C.LEAF_MID,
    light: C.LEAF_LIGHT,
    trunk: C.TRUNK,
    near: [...ring(7, 3.2, 5.4, 1.9, 0.6), ...ring(3, 1.4, 6.4, 2.0, 0.3, 0.5), [0, 6.9, 0, 2.0]],
    far: [...ring(3, 2.4, 5.6, 2.6), [0, 6.6, 0, 2.4]],
    trunkParts: [[0.3, 0.5, 3.4], [0.15, 0.24, 3.2, 1.0, 0, 0.75, 0], [0.15, 0.24, 3.2, -0.5, 0.9, 0.75, 2.1], [0.15, 0.24, 3.2, -0.5, -0.9, 0.75, 4.2]],
  },
  // mahogany: a dense dark dome
  mahogany: {
    deep: '#1F3D22',
    mid: '#2F5A2E',
    light: '#5C8A43',
    trunk: '#5A4334',
    near: [...ring(6, 2.0, 5.2, 1.8, 0.8), ...ring(3, 1.0, 6.6, 1.7, 0.3, 0.7), [0, 7.4, 0, 1.4]],
    far: [...ring(3, 1.6, 5.6, 2.2), [0, 7, 0, 1.8]],
    trunkParts: [[0.26, 0.42, 4.6], [0.12, 0.2, 2.6, 0.6, 0, 0.6, 1.2], [0.12, 0.2, 2.6, -0.6, 0, 0.6, 4.3]],
  },
  // silver oak (Grevillea robusta): tall and narrow, grey-green
  silverOak: {
    deep: '#3E5638',
    mid: '#5E7A4A',
    light: '#9AAE78',
    trunk: '#6B5A4C',
    near: [[0, 5.2, 0, 1.5], [0.6, 6.4, 0.3, 1.4], [-0.5, 7.5, -0.2, 1.3], [0.3, 8.6, 0.2, 1.15], [-0.2, 9.6, 0, 0.9], [0.8, 5.8, -0.6, 1.1], [-0.8, 6.8, 0.7, 1.1]],
    far: [[0, 6, 0, 1.8], [0, 8.2, 0, 1.4]],
    trunkParts: [[0.16, 0.28, 9.4]],
  },
  // ficus: wide, deep shade, roots hanging from the branches
  ficus: {
    deep: '#1B3A1E',
    mid: '#2C5229',
    light: '#4F7C3C',
    trunk: '#6A5A48',
    near: [...ring(8, 4.0, 5.2, 2.1, 0.5), ...ring(4, 1.8, 6.3, 2.3, 0.3, 0.4), [0, 7.0, 0, 2.2]],
    far: [...ring(4, 3.0, 5.6, 2.8), [0, 6.8, 0, 2.6]],
    trunkParts: [[0.55, 0.85, 3.6], [0.05, 0.05, 4.4, 2.6, 0.4], [0.05, 0.05, 4.4, -2.2, 1.6], [0.05, 0.05, 4.4, 0.3, -2.8], [0.06, 0.06, 4.4, -1.6, -1.8], [0.22, 0.34, 4, 1.4, 0, 0.9, 0], [0.22, 0.34, 4, -0.7, 1.2, 0.9, 2.1], [0.22, 0.34, 4, -0.7, -1.2, 0.9, 4.2]],
  },
  // gulmohar: flame-red flowers over green
  gulmohar: {
    deep: C.LEAF_DEEP,
    mid: C.LEAF_MID,
    light: C.LEAF_LIGHT,
    flower: C.FLAME,
    trunk: C.TRUNK,
    near: [...ring(6, 2.2, 4.5, 1.45, 0.5), ...ring(3, 1.0, 5.2, 1.6, 0.3, 0.6)],
    far: [...ring(3, 1.6, 4.7, 1.9), [0, 5.3, 0, 1.6]],
    trunkParts: [[0.2, 0.34, 3.0], [0.1, 0.16, 2.2, 0.6, 0, 0.85, 0], [0.1, 0.16, 2.2, -0.4, 0.6, 0.85, 2.1]],
  },
  // Polyalthia (mast tree): a tall dark column
  polyalthia: {
    deep: '#16301A',
    mid: '#234525',
    light: '#3E6A36',
    trunk: '#4E3E31',
    near: [[0, 2.6, 0, 1.15], [0, 3.9, 0, 1.1], [0, 5.2, 0, 1.0], [0, 6.4, 0, 0.85], [0, 7.5, 0, 0.65], [0, 8.4, 0, 0.42]],
    far: [[0, 3.4, 0, 1.2], [0, 5.6, 0, 1.0], [0, 7.6, 0, 0.6]],
    trunkParts: [[0.1, 0.16, 2.2]],
  },
  // bamboo: a clump of canes with feathery tops leaning out
  bamboo: {
    deep: '#3F6B2A',
    mid: '#6E9A3A',
    light: '#A9C46A',
    trunk: '#8CA54A',
    near: [...ring(6, 1.6, 7.2, 1.05, 0.8), ...ring(4, 0.7, 8.6, 0.9, 0.4, 0.4), ...ring(5, 2.3, 5.8, 0.75, 0.5, 0.2)],
    far: [[0, 6.5, 0, 1.8], [0, 8.2, 0, 1.2]],
    trunkParts: Array.from({ length: 12 }, (_, i): [number, number, number, number, number, number, number] => {
      const a = (i / 12) * PI * 2
      const d = 0.25 + (i % 3) * 0.2
      return [0.06, 0.08, 7 + (i % 4) * 0.8, Math.cos(a) * d, Math.sin(a) * d, 0.08 + (i % 3) * 0.05, a]
    }),
  },
}

/** Paint every vertex one colour, as a vertex-colour attribute. */
function paintAll(g: THREE.BufferGeometry, colour: string) {
  const c = new THREE.Color(colour)
  const n = g.getAttribute('position').count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}

function trunkGeo(look: Look, far: boolean) {
  const parts = (far ? look.trunkParts.slice(0, 1) : look.trunkParts).map(([rt, rb, h, x = 0, z = 0, tilt = 0, yaw = 0]) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, far ? 5 : 7, 1, false)
    g.deleteAttribute('uv')
    g.translate(0, h / 2, 0)
    if (tilt) g.rotateX(tilt)
    if (yaw) g.rotateY(yaw)
    // branches start up the trunk; hanging roots and canes stand on the ground
    const y = tilt > 0.3 ? h * 0.5 : 0
    g.translate(x, y, z)
    return paintAll(g, look.trunk)
  })
  return mergeGeometries(parts)!
}

const shapes = new Map<string, THREE.BufferGeometry>()
/** One tree of a kind at s = 1: trunk and canopy as one indexed, vertex-coloured geometry. */
export function treeGeometry(kind: TreeKind, far: boolean) {
  const key = `${kind}|${far}`
  const hit = shapes.get(key)
  if (hit) return hit
  const look = LOOKS[kind]
  const canopy = canopyGeo(far ? look.far : look.near, {
    seed: 300 + Object.keys(LOOKS).indexOf(kind) * 10 + (far ? 1 : 0),
    deep: look.deep,
    mid: look.mid,
    light: look.light,
    detail: 2,
  }).clone()
  if (canopy.getAttribute('uv')) canopy.deleteAttribute('uv')
  let parts = [trunkGeo(look, far), canopy]
  if (parts.some((p) => !p.index)) parts = parts.map((p) => (p.index ? p.toNonIndexed() : p))
  for (const p of parts) for (const name of Object.keys(p.attributes)) if (!['position', 'normal', 'color'].includes(name)) p.deleteAttribute(name)
  const g = mergeGeometries(parts)!
  if (look.flower) {
    // the gulmohar's flowers: warm the top of the crown towards flame red
    const col = g.getAttribute('color') as THREE.BufferAttribute
    const pos = g.getAttribute('position')
    const fl = new THREE.Color(look.flower)
    for (let i = 0; i < col.count; i++) if (pos.getY(i) > (far ? 5.2 : 4.6)) col.setXYZ(i, (col.getX(i) + fl.r) / 2, (col.getY(i) + fl.g) / 2, (col.getZ(i) + fl.b) / 2)
  }
  g.computeBoundingSphere()
  shapes.set(key, g)
  return g
}

// --- the forest: chunks of instanced trees, near and far ------------------------------------------------

const CHUNK = 32
/** Inside this distance from the camera a chunk draws its detailed trees and casts shadows. */
const NEAR = 58

type Chunk = { cx: number; cz: number; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[]; isNear: boolean | null }

function instanced(geo: THREE.BufferGeometry, m: THREE.Material, trees: ForestTree[], shadow: boolean) {
  const im = new THREE.InstancedMesh(geo, m, trees.length)
  const o = new THREE.Object3D()
  const c = new THREE.Color()
  trees.forEach((t, i) => {
    o.position.set(t.x, groundY(t.x, t.z), t.z)
    o.rotation.set(0, t.yaw, 0)
    o.scale.setScalar(t.s)
    o.updateMatrix()
    im.setMatrixAt(i, o.matrix)
    // a little light and shade from tree to tree
    const v = 0.88 + t.tint * 0.2
    im.setColorAt(i, c.setRGB(v, v * (0.98 + t.tint * 0.04), v * 0.97))
  })
  im.instanceMatrix.needsUpdate = true
  if (im.instanceColor) im.instanceColor.needsUpdate = true
  im.computeBoundingSphere()
  im.castShadow = shadow
  im.receiveShadow = true
  im.userData.noMerge = true
  return im
}

export function buildForest(trees: ForestTree[]) {
  const cells = new Map<string, ForestTree[]>()
  for (const t of trees) {
    const k = `${Math.floor(t.x / CHUNK)},${Math.floor(t.z / CHUNK)}`
    cells.set(k, [...(cells.get(k) ?? []), t])
  }
  const leaf = leafMat()
  const chunks: Chunk[] = []
  for (const [k, list] of cells) {
    const [i, j] = k.split(',').map(Number)
    const byKind = new Map<TreeKind, ForestTree[]>()
    for (const t of list) byKind.set(t.kind, [...(byKind.get(t.kind) ?? []), t])
    const near: THREE.InstancedMesh[] = []
    const far: THREE.InstancedMesh[] = []
    for (const [kind, ts] of byKind) {
      near.push(instanced(treeGeometry(kind, false), leaf, ts, true))
      far.push(instanced(treeGeometry(kind, true), leaf, ts, false))
    }
    chunks.push({ cx: (i + 0.5) * CHUNK, cz: (j + 0.5) * CHUNK, near, far, isNear: null })
  }
  return chunks
}

function Forest() {
  const { group, chunks } = useMemo(() => {
    const chunks = buildForest(FOREST)
    const group = new THREE.Group()
    for (const c of chunks) group.add(...c.near, ...c.far)
    return { group, chunks }
  }, [])
  const frame = useRef(0)
  useFrame(({ camera }) => {
    if (frame.current++ % 8) return
    for (const c of chunks) {
      // distance from the camera to the nearest edge of the chunk
      const dx = Math.max(0, Math.abs(camera.position.x - c.cx) - CHUNK / 2)
      const dz = Math.max(0, Math.abs(camera.position.z - c.cz) - CHUNK / 2)
      const isNear = Math.hypot(dx, dz) < NEAR
      if (isNear === c.isNear) continue
      c.isNear = isNear
      for (const m of c.near) m.visible = isNear
      for (const m of c.far) m.visible = !isNear
    }
  })
  return <primitive object={group} />
}

// --- small instanced things: roses, shrubs, pots, pads -------------------------------------------------

function useInstances(count: number, geo: THREE.BufferGeometry, m: THREE.Material, set: (o: THREE.Object3D, c: THREE.Color, i: number) => void, shadow = false) {
  return useMemo(() => {
    if (!count) return null
    const im = new THREE.InstancedMesh(geo, m, count)
    const o = new THREE.Object3D()
    const c = new THREE.Color(1, 1, 1)
    for (let i = 0; i < count; i++) {
      o.position.set(0, 0, 0)
      o.rotation.set(0, 0, 0)
      o.scale.setScalar(1)
      c.setRGB(1, 1, 1)
      set(o, c, i)
      o.updateMatrix()
      im.setMatrixAt(i, o.matrix)
      im.setColorAt(i, c)
    }
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
    im.castShadow = shadow
    im.receiveShadow = true
    im.userData.noMerge = true
    return im
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, geo, m])
}

const blobGeo = (r: number, detail = 1) => {
  const g = new THREE.IcosahedronGeometry(r, detail)
  g.deleteAttribute('uv')
  return g
}
/** Three little blooms on top of a bush. */
const bloomsGeo = (() => {
  const parts = [
    [0, 0.62, 0],
    [0.16, 0.55, 0.1],
    [-0.13, 0.57, -0.12],
  ].map(([x, y, z]) => blobGeo(0.09, 0).translate(x, y, z))
  return mergeGeometries(parts)!
})()
const white = () => new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.75 })

function Roses() {
  const soilGeo = useMemo(() => new THREE.BoxGeometry(0.75, 0.1, 0.8), [])
  const bushGeo = useMemo(() => blobGeo(0.3).scale(1, 0.9, 1).translate(0, 0.38, 0), [])
  const soil = useInstances(ROSES.length, soilGeo, mat('#5B3F2A', { rough: 1, grade: false }), (o, _c, i) => {
    o.position.set(ROSES[i].x, groundY(ROSES[i].x, ROSES[i].z) + 0.05, ROSES[i].z)
    o.rotation.y = ROSE_YAW
  })
  const bushes = useInstances(ROSES.length, bushGeo, mat('#3F6B33', { rough: 0.9, grade: false }), (o, c, i) => {
    o.position.set(ROSES[i].x, groundY(ROSES[i].x, ROSES[i].z), ROSES[i].z)
    o.rotation.y = i * 1.7
    o.scale.setScalar(0.85 + ((i * 7) % 5) * 0.06)
    c.setRGB(1, 1, 1)
  })
  const blooms = useInstances(ROSES.length, bloomsGeo, white(), (o, c, i) => {
    o.position.set(ROSES[i].x, groundY(ROSES[i].x, ROSES[i].z), ROSES[i].z)
    o.rotation.y = i * 1.7
    o.scale.setScalar(0.85 + ((i * 7) % 5) * 0.06)
    c.set(ROSES[i].colour)
  })
  // a clipped hedge round the garden, broken where paths come in
  const hedge = useMemo(() => {
    if (!ROSE_GARDEN) return []
    const out: [number, number, number][] = []
    const ring = ROSE_GARDEN.ring
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i]
      const [bx, bz] = ring[(i + 1) % ring.length]
      const len = Math.hypot(bx - ax, bz - az)
      for (let d = 0.5; d < len; d += 1) {
        const x = ax + ((bx - ax) * d) / len
        const z = az + ((bz - az) * d) / len
        const g = groundAt(x, z)
        if (g === G.Path || g === G.Road || g === G.Paving) continue
        out.push([x, z, Math.atan2(bx - ax, bz - az)])
      }
    }
    return out
  }, [])
  const hedgeGeo = useMemo(() => new THREE.BoxGeometry(0.5, 0.7, 1.05).translate(0, 0.35, 0), [])
  const hedges = useInstances(hedge.length, hedgeGeo, mat('#2E5A2B', { rough: 0.95, grade: false }), (o, _c, i) => {
    o.position.set(hedge[i][0], groundY(hedge[i][0], hedge[i][1]), hedge[i][1])
    o.rotation.y = hedge[i][2]
  })
  return (
    <>
      {[soil, bushes, blooms, hedges].map((m, i) => (m ? <primitive key={i} object={m} /> : null))}
    </>
  )
}

function Shrubs() {
  const bushGeo = useMemo(() => blobGeo(0.45).scale(1, 0.85, 1).translate(0, 0.42, 0), [])
  const bushes = useInstances(SHRUBS.length, bushGeo, mat('#3B6631', { rough: 0.9, grade: false }), (o, _c, i) => {
    o.position.set(SHRUBS[i].x, groundY(SHRUBS[i].x, SHRUBS[i].z), SHRUBS[i].z)
    o.rotation.y = i * 2.3
    o.scale.setScalar(0.8 + ((i * 13) % 7) * 0.06)
  })
  const blooms = useInstances(SHRUBS.length, bloomsGeo, white(), (o, c, i) => {
    o.position.set(SHRUBS[i].x, groundY(SHRUBS[i].x, SHRUBS[i].z) + 0.15, SHRUBS[i].z)
    o.rotation.y = i * 2.3
    o.scale.setScalar(1.3 + ((i * 13) % 7) * 0.06)
    c.set(SHRUBS[i].colour)
  })
  return <>{[bushes, blooms].map((m, i) => (m ? <primitive key={i} object={m} /> : null))}</>
}

function Nursery() {
  const potGeo = useMemo(() => new THREE.CylinderGeometry(0.17, 0.13, 0.26, 7).translate(0, 0.13, 0), [])
  const leafGeo = useMemo(() => blobGeo(0.22, 1).scale(1, 1.3, 1).translate(0, 0.5, 0), [])
  const pots = useInstances(POTS.length, potGeo, mat('#262626', { rough: 0.8, grade: false }), (o, _c, i) => {
    o.position.set(POTS[i][0], groundY(POTS[i][0], POTS[i][1]), POTS[i][1])
  })
  const saplings = useInstances(POTS.length, leafGeo, mat('#4E8A3A', { rough: 0.9, grade: false }), (o, c, i) => {
    o.position.set(POTS[i][0], groundY(POTS[i][0], POTS[i][1]), POTS[i][1])
    o.scale.set(1, POTS[i][2], 1)
    const v = 0.85 + (i % 5) * 0.06
    c.setRGB(v, v, v)
  })
  const net = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2F5D3A', roughness: 0.9, transparent: true, opacity: 0.82, side: THREE.DoubleSide }), [])
  return (
    <>
      {[pots, saplings].map((m, i) => (m ? <primitive key={i} object={m} /> : null))}
      {SHADE_HOUSES.map((h, i) => (
        <group key={i} position={[h.x, groundY(h.x, h.z), h.z]} rotation={[0, h.yaw, 0]}>
          {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} rt={0.06} h={2.8} p={[sz * (h.d / 2), 1.4, sx * (h.w / 2)]} c={C.GRILLE} metal={0.4} />))}
          <mesh position={[0, 2.8, 0]} rotation={[-PI / 2, 0, 0]} material={net} userData={{ noMerge: true }}>
            <planeGeometry args={[h.d, h.w]} />
          </mesh>
        </group>
      ))}
    </>
  )
}

function Lotus() {
  const padGeo = useMemo(() => new THREE.CylinderGeometry(1, 1, 0.02, 10), [])
  const flowerGeo = useMemo(() => new THREE.ConeGeometry(0.11, 0.2, 6).translate(0, 0.1, 0), [])
  const flowers = LOTUS_PADS.filter((p) => p[3])
  const pads = useInstances(LOTUS_PADS.length, padGeo, mat('#4C7A34', { rough: 0.7, grade: false }), (o, c, i) => {
    const [x, z, r] = LOTUS_PADS[i]
    o.position.set(x, groundY(x, z) - 0.06 + 0.13, z)
    o.scale.set(r, 1, r)
    const v = 0.85 + (i % 4) * 0.07
    c.setRGB(v, v, v)
  })
  const blooms = useInstances(flowers.length, flowerGeo, mat('#F08CB4', { rough: 0.6, grade: false }), (o, _c, i) => {
    const [x, z] = flowers[i]
    o.position.set(x + 0.08, groundY(x, z) + 0.08, z)
  })
  return <>{[pads, blooms].map((m, i) => (m ? <primitive key={i} object={m} /> : null))}</>
}

// --- Bal Bhavan: the boats and the toy train -------------------------------------------------------------

function BoatModel({ b, i }: { b: Boat; i: number }) {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + i * 1.3
    ref.current.position.y = groundY(b.x, b.z) - 0.02 + Math.sin(t * 1.4) * 0.025
    ref.current.rotation.z = Math.sin(t * 1.1) * 0.03
  })
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <group ref={ref}>
        <Box s={[1.1, 0.35, 2.2]} p={[0, 0.18, 0]} c={b.colour} rough={0.5} />
        <Box s={[0.95, 0.06, 2.0]} p={[0, 0.36, 0]} c={C.WALL_WHITE} />
        <Box s={[0.9, 0.3, 0.4]} p={[0, 0.5, -0.2]} c={C.WALL_WHITE} />
        {b.kind === 'pedal' ? (
          <>
            {[-0.4, 0.4].flatMap((sx) => [-0.6, 0.3].map((sz) => <Cyl key={`${sx}${sz}`} rt={0.03} h={0.9} p={[sx, 0.8, sz]} c={C.GRILLE} metal={0.4} />))}
            <Box s={[1.05, 0.06, 1.2]} p={[0, 1.27, -0.15]} c={b.colour} />
          </>
        ) : (
          [-1, 1].map((sx) => <Box key={sx} s={[0.9, 0.04, 0.08]} p={[sx * 0.75, 0.4, 0.2]} r={[0, 0, sx * 0.3]} c={C.WOOD} />)
        )}
      </group>
    </group>
  )
}

/** Offset copies of the track line: the two rails. */
function rails(): TracedLine[] {
  const p = TRAIN_TRACK.pts
  const at = (k: number) => {
    const out: XZ[] = []
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)]
      const b = p[Math.min(p.length - 1, i + 1)]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      out.push([p[i][0] - ((b[1] - a[1]) / len) * k, p[i][1] + ((b[0] - a[0]) / len) * k])
    }
    return out
  }
  return [0.32, -0.32].map((k, i) => ({ id: i, kind: 'rail', pts: at(k), width: 0.07 }))
}

const CAR_GAP = 2.05
const SPEED = 2.2
const CAR_COLOURS = ['#C62828', '#F2C230', '#2E6FB7', '#2E8B4E']

function TrainCar({ i }: { i: number }) {
  const engine = i === 0
  const c = CAR_COLOURS[i % CAR_COLOURS.length]
  return (
    <>
      <Box s={[0.9, 0.18, 1.8]} p={[0, 0.3, 0]} c={'#2B2B2B'} metal={0.3} />
      {[-0.6, 0.6].flatMap((z) => [-0.42, 0.42].map((x) => <Cyl key={`${x}${z}`} rt={0.16} h={0.08} r={[0, 0, PI / 2]} p={[x, 0.2, z]} c={'#1E1E1E'} metal={0.5} seg={10} />))}
      {engine ? (
        <>
          <Cyl rt={0.34} h={1.1} r={[PI / 2, 0, 0]} p={[0, 0.75, 0.25]} c={c} seg={12} rough={0.4} />
          <Cyl rt={0.08} rb={0.12} h={0.45} p={[0, 1.25, 0.6]} c={'#2B2B2B'} />
          <Box s={[0.85, 0.95, 0.7]} p={[0, 0.85, -0.55]} c={c} rough={0.5} />
          <Box s={[0.95, 0.08, 0.85]} p={[0, 1.36, -0.55]} c={'#2B2B2B'} />
          <Box s={[0.5, 0.25, 0.05]} p={[0, 0.95, 0.83]} c={'#F2C230'} />
        </>
      ) : (
        <>
          <Box s={[0.85, 0.35, 1.7]} p={[0, 0.55, 0]} c={c} rough={0.5} />
          {[-0.55, 0, 0.55].map((z) => (
            <Cyl key={z} rt={0.025} h={0.5} p={[0.4, 0.97, z]} c={C.WALL_WHITE} />
          ))}
          {[-0.55, 0, 0.55].map((z) => (
            <Cyl key={`l${z}`} rt={0.025} h={0.5} p={[-0.4, 0.97, z]} c={C.WALL_WHITE} />
          ))}
          <Box s={[0.95, 0.07, 1.8]} p={[0, 1.24, 0]} c={C.WALL_WHITE} />
        </>
      )}
    </>
  )
}

function ToyTrain() {
  const cars = useRef<(THREE.Group | null)[]>([])
  const track = useMemo(() => {
    if (TRAIN_TRACK.pts.length < 3) return null
    const line: TracedLine = { id: -1, kind: 'track', pts: TRAIN_TRACK.pts, width: 1.3 }
    // laid flat, then lifted onto the slope vertex by vertex
    const drape = (g: THREE.BufferGeometry) => {
      drapePositions(g.getAttribute('position').array as Float32Array)
      g.getAttribute('position').needsUpdate = true
      g.computeVertexNormals()
      return g
    }
    return { bed: drape(ribbons([line], BASE + 0.088)), rails: drape(ribbons(rails(), BASE + 0.13)), sleepers: trackSleepers() }
  }, [])
  const sleeperGeo = useMemo(() => new THREE.BoxGeometry(1.0, 0.05, 0.18), [])
  const sleepers = useInstances(track?.sleepers.length ?? 0, sleeperGeo, mat(C.WOOD, { rough: 0.9, grade: false }), (o, _c, i) => {
    const [x, z, yaw] = track!.sleepers[i]
    o.position.set(x, groundY(x, z) + 0.1, z)
    o.rotation.y = yaw
  })
  useFrame(({ clock }) => {
    const d = clock.elapsedTime * SPEED
    cars.current.forEach((g, i) => {
      if (!g) return
      const p = alongTrack(d - i * CAR_GAP)
      g.position.set(p.x, groundY(p.x, p.z) + 0.02, p.z)
      g.rotation.y = p.yaw
    })
  })
  if (!track) return null
  return (
    <>
      <mesh geometry={track.bed} material={mat('#A59A88', { rough: 1, grade: false })} receiveShadow userData={{ noMerge: true }} />
      <mesh geometry={track.rails} material={mat('#6E6E6E', { rough: 0.4, metal: 0.6, grade: false })} userData={{ noMerge: true }} />
      {sleepers ? <primitive object={sleepers} /> : null}
      {Array.from({ length: TRAIN_CARS }, (_, i) => (
        <group key={i} ref={(g) => void (cars.current[i] = g)}>
          <TrainCar i={i} />
        </group>
      ))}
    </>
  )
}

export function CubbonNature() {
  return (
    <>
      <Forest />
      <Roses />
      <Shrubs />
      <Nursery />
      <Lotus />
      {BOATS.map((b, i) => (
        <BoatModel key={i} b={b} i={i} />
      ))}
      <ToyTrain />
    </>
  )
}
