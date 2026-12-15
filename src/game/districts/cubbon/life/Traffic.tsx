'use client'

import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { C } from '@/lib/palette'
import { isPhone } from '../../../device'
import { bodies, player, vehicles, type Vehicle } from '../../../people/bodies'
import { groundY } from '../terrain'
import { createLife, rand, step, type Agent, type Kind } from './sim'

// Cars, autos, buses and walkers moving on the traced roads and paths (sim.ts). Each kind is one
// instanced mesh, so the whole city's traffic is a few draw calls. These are background figures:
// no nameplates, no profiles, and they can't be clicked, so nobody mistakes them for readers.

type Part = { s: [number, number, number]; p: [number, number, number]; c: string; round?: boolean }

/** One merged shape for a kind, coloured per vertex; the instance colour tints the parts drawn in white. */
function shape(parts: Part[]) {
  const geos = parts.map(({ s, p, c, round }) => {
    const g = round ? new THREE.CylinderGeometry(s[0] / 2, s[0] / 2, s[1], 10).rotateZ(Math.PI / 2) : new THREE.BoxGeometry(...s)
    g.translate(...p)
    const col = new THREE.Color(c)
    const n = g.getAttribute('position').count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) arr.set([col.r, col.g, col.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g.index ? g.toNonIndexed() : g
  })
  const g = mergeGeometries(geos)!
  g.computeBoundingSphere()
  return g
}

const TINT = '#FFFFFF'
const GLASS = '#26303A'
const TYRE = '#1E1F22'
const LAMP = '#FFF2C8'
const wheels = (x: number, zs: number[], d: number, y = d / 2): Part[] => zs.flatMap((z) => [-x, x].map((wx) => ({ s: [d, 0.22, d] as [number, number, number], p: [wx, y, z] as [number, number, number], c: TYRE, round: true })))

const SHAPES: Record<Kind, Part[]> = {
  // a small hatchback, 3.8 m long, front to +Z
  car: [
    { s: [1.62, 0.6, 3.8], p: [0, 0.55, 0], c: TINT },
    { s: [1.42, 0.5, 2.0], p: [0, 1.1, -0.25], c: GLASS },
    { s: [1.44, 0.06, 2.0], p: [0, 1.38, -0.25], c: TINT },
    { s: [0.3, 0.12, 0.05], p: [-0.55, 0.65, 1.9], c: LAMP },
    { s: [0.3, 0.12, 0.05], p: [0.55, 0.65, 1.9], c: LAMP },
    ...wheels(0.72, [-1.25, 1.25], 0.6),
  ],
  // an autorickshaw: green body, yellow hood, three wheels
  auto: [
    { s: [1.3, 0.55, 2.4], p: [0, 0.55, -0.1], c: C.AUTO_GREEN },
    { s: [0.8, 0.5, 0.5], p: [0, 0.7, 1.15], c: C.AUTO_GREEN },
    { s: [1.36, 0.08, 2.0], p: [0, 1.78, -0.2], c: C.AUTO_YELLOW },
    { s: [1.3, 0.95, 0.06], p: [0, 1.3, -1.2], c: C.AUTO_YELLOW },
    { s: [1.1, 0.55, 0.05], p: [0, 1.25, 0.82], c: GLASS },
    { s: [0.05, 0.9, 0.05], p: [-0.62, 1.3, 0.8], c: TYRE },
    { s: [0.05, 0.9, 0.05], p: [0.62, 1.3, 0.8], c: TYRE },
    { s: [0.18, 0.12, 0.05], p: [0, 0.85, 1.42], c: LAMP },
    ...wheels(0.58, [-0.85], 0.5),
    { s: [0.5, 0.16, 0.5], p: [0, 0.25, 1.05], c: TYRE, round: true },
  ],
  // a city bus, 10 m long: coloured body, white band, dark windows
  bus: [
    { s: [2.5, 2.0, 10], p: [0, 1.5, 0], c: TINT },
    { s: [2.54, 0.85, 9.2], p: [0, 1.95, -0.2], c: GLASS },
    { s: [2.52, 0.3, 10.02], p: [0, 2.6, 0], c: '#F3EFE6' },
    { s: [2.2, 1.0, 0.05], p: [0, 1.9, 5.0], c: GLASS },
    { s: [0.35, 0.15, 0.05], p: [-0.9, 0.85, 5.0], c: LAMP },
    { s: [0.35, 0.15, 0.05], p: [0.9, 0.85, 5.0], c: LAMP },
    ...wheels(1.12, [-3.4, 3.6], 1.0),
  ],
  // a walker: shirt tinted per person; head and legs come from WALKER_REST
  walker: [{ s: [0.44, 0.62, 0.26], p: [0, 1.17, 0], c: TINT }],
}
const WALKER_REST: Part[] = [
  { s: [0.36, 0.84, 0.22], p: [0, 0.43, 0], c: '#4A4540' },
  { s: [0.24, 0.28, 0.24], p: [0, 1.66, 0], c: '#FFFFFF' },
  { s: [0.1, 0.55, 0.12], p: [-0.27, 1.15, 0], c: '#FFFFFF' },
  { s: [0.1, 0.55, 0.12], p: [0.27, 1.15, 0], c: '#FFFFFF' },
]

const PAINT: Record<Kind, string[]> = {
  car: ['#F2F2EE', '#E8E6E1', '#B9BEC4', '#8E949B', '#2B2F36', '#9B2C2C', '#2F4E7A', '#C9B79A', '#F2F2EE', '#5B6770'],
  auto: ['#FFFFFF'],
  bus: [C.BMTC_BLUE, '#2E7D4F', '#C4472D'],
  walker: ['#C24A3A', '#2F5E9E', '#E8D9B5', '#3C7A55', '#F2F0EA', '#6A4A8C', '#D98E2B', '#2E3440', '#B85C8A', '#8FA9C7'],
}
const SKIN = ['#8D5A3B', '#A86F4C', '#7A4A30', '#B57E5A', '#C68E68']

const COUNTS: Record<Kind, number> = isPhone ? { car: 28, auto: 18, bus: 4, walker: 40 } : { car: 46, auto: 28, bus: 6, walker: 70 }

const tmp = new THREE.Object3D()

export function CubbonTraffic() {
  const life = useMemo(() => createLife(COUNTS), [])
  const groups = useMemo(() => {
    const by = new Map<Kind, Agent[]>()
    for (const a of life.agents) by.set(a.kind, [...(by.get(a.kind) ?? []), a])
    return by
  }, [life])
  const meshes = useRef(new Map<string, THREE.InstancedMesh>())
  const geos = useMemo(() => {
    const out = new Map<string, THREE.BufferGeometry>()
    for (const k of Object.keys(SHAPES) as Kind[]) out.set(k, shape(SHAPES[k]))
    out.set('walker-rest', shape(WALKER_REST))
    return out
  }, [])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 }), [])

  // a fixed colour for each car and each person
  useEffect(() => {
    const r = rand(77)
    for (const [kind, list] of groups) {
      const m = meshes.current.get(kind)
      const rest = kind === 'walker' ? meshes.current.get('walker-rest') : null
      list.forEach((_, i) => {
        m?.setColorAt(i, new THREE.Color(PAINT[kind][Math.floor(r() * PAINT[kind].length)]))
        if (rest) {
          // one instance per walker for legs, head and arms: trousers dark, skin from the city's tones
          rest.setColorAt(i, new THREE.Color(SKIN[Math.floor(r() * SKIN.length)]))
        }
      })
      if (m?.instanceColor) m.instanceColor.needsUpdate = true
      if (rest?.instanceColor) rest.instanceColor.needsUpdate = true
    }
  }, [groups])

  // the vehicles as solid boxes for the player (half the drawn width each side)
  const solid = useMemo(() => {
    const wide: Record<Kind, number> = { car: 0.81, auto: 0.68, bus: 1.27, walker: 0 }
    return life.agents.filter((a) => a.kind !== 'walker').map((a) => ({ a, v: { x: a.x, z: a.z, yaw: a.yaw, half: a.half, side: wide[a.kind] } as Vehicle }))
  }, [life])
  useEffect(() => {
    vehicles.list = solid.map((s) => s.v)
    return () => {
      vehicles.list = []
    }
  }, [solid])

  const t = useRef(0)
  useFrame((_, dt) => {
    t.current += dt
    const people: { x: number; z: number }[] = []
    if (player.pos) people.push(player.pos)
    for (const [id, b] of bodies) if (id !== 'portal') people.push(b)
    step(life, dt, people)
    for (const { a, v } of solid) {
      v.x = a.x
      v.z = a.z
      v.yaw = a.yaw
      v.hidden = !!a.net.edges[a.edge].under
    }
    for (const [kind, list] of groups) {
      const m = meshes.current.get(kind)
      const rest = kind === 'walker' ? meshes.current.get('walker-rest') : null
      if (!m) continue
      list.forEach((a, i) => {
        const y = groundY(a.x, a.z)
        let pitch = 0
        let bob = 0
        if (kind === 'walker') bob = Math.abs(Math.sin(t.current * 6 * a.speed + i)) * 0.05 * Math.min(1, a.speed)
        else {
          const fx = Math.sin(a.yaw) * a.half
          const fz = Math.cos(a.yaw) * a.half
          pitch = -Math.atan2(groundY(a.x + fx, a.z + fz) - groundY(a.x - fx, a.z - fz), a.half * 2)
        }
        tmp.position.set(a.x, y + 0.08 + bob, a.z)
        tmp.rotation.set(pitch, a.yaw, 0, 'YXZ')
        // in an underpass (a way the map puts below ground) the car is out of sight
        const s = a.net.edges[a.edge].under ? 0 : 1
        tmp.scale.set(s, s, s)
        tmp.updateMatrix()
        m.setMatrixAt(i, tmp.matrix)
        rest?.setMatrixAt(i, tmp.matrix)
      })
      m.instanceMatrix.needsUpdate = true
      if (rest) rest.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      {[...groups].flatMap(([kind, list]) =>
        [kind, ...(kind === 'walker' ? ['walker-rest'] : [])].map((k) => (
          <instancedMesh
            key={k}
            ref={(m) => {
              if (m) meshes.current.set(k, m)
            }}
            args={[geos.get(k)!, material, list.length]}
            frustumCulled={false}
            castShadow={kind !== 'walker'}
            receiveShadow
            userData={{ noMerge: true }}
          />
        )),
      )}
    </>
  )
}
