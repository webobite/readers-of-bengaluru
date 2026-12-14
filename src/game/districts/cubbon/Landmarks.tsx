'use client'

import * as THREE from 'three'
import type { ReactNode } from 'react'
import { C } from '@/lib/palette'
import { BASE } from '../../layout'
import { glassMat, mat } from '../../materials'
import { sphere } from '../../geometry'
import { Box, Cyl, Sign, type V3 } from '../../world/kit'
import { GNEISS, LANDMARKS, SIGHT_SCALE, isLion, statueLook, type Landmark, type StatueLook } from './landmarks'
import { MARUT_AT, TEJAS, type Thing } from './layout'
import { nearestRoad } from './map'

// The named landmarks, statues and sights of Cubbon Park, each modelled on its own (landmarks.ts says
// where each look comes from). Everything here is static, drawn at BASE and merged by CubbonWorld's
// StaticMerge, which also sets it on the ground's slope.

const PI = Math.PI
const INK = '#2B2F45'
const WHITE = C.WALL_WHITE
/** The museum compound's red (APPROX). */
const MUSEUM_RED = '#A8473A'
const GRANITE = '#CFC6B4'
const GRANITE_DARK = '#B3A993'
const GREY_GRANITE = '#A9A59C'
const CREAM = '#E9DFC6'
const DARK = '#3A3F48'
const BLUE_GLASS = '#41637F'
const SEAT = '#8E97A3'
const CANOPY_WHITE = '#F1F1EE'

/** A dark window, set just proud of a wall so it reads at a distance. */
function Pane({ p, r, w, h, c = DARK }: { p: V3; r?: V3; w: number; h: number; c?: string }) {
  return <Box s={[w, h, 0.08]} p={p} r={r} c={c} rough={0.35} shadow={false} />
}

/** Rows of windows round all four walls of a w × d block. */
function Windows({ w, d, y0, rows, gap = 1.1, ww = 0.5, wh = 0.8, c = DARK, step = 1.3, margin = 0.6 }: { w: number; d: number; y0: number; rows: number; gap?: number; ww?: number; wh?: number; c?: string; step?: number; margin?: number }) {
  const out: ReactNode[] = []
  const face = (len: number, at: (u: number) => [number, number], rot: number, key: string) => {
    const n = Math.max(1, Math.floor((len - margin * 2) / gap))
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < n; i++) {
        const u = -((n - 1) * gap) / 2 + i * gap
        const [x, z] = at(u)
        out.push(<Pane key={`${key}${row}-${i}`} p={[x, y0 + row * step, z]} r={[0, rot, 0]} w={ww} h={wh} c={c} />)
      }
  }
  face(w, (u) => [u, d / 2 + 0.02], 0, 'f')
  face(w, (u) => [u, -d / 2 - 0.02], PI, 'b')
  face(d, (u) => [w / 2 + 0.02, u], PI / 2, 'r')
  face(d, (u) => [-w / 2 - 0.02, u], -PI / 2, 'l')
  return <>{out}</>
}

/** A column with a base and a capital. */
function Column({ p, h, r = 0.14, c = WHITE }: { p: [number, number]; h: number; r?: number; c?: string }) {
  return (
    <>
      <Box s={[r * 2.6, 0.16, r * 2.6]} p={[p[0], 0.08, p[1]]} c={c} />
      <Cyl rt={r * 0.9} rb={r} h={h - 0.34} p={[p[0], 0.16 + (h - 0.34) / 2, p[1]]} c={c} seg={10} />
      <Box s={[r * 2.8, 0.18, r * 2.8]} p={[p[0], h - 0.09, p[1]]} c={c} />
    </>
  )
}

/** A triangular pediment, w wide, rise tall, facing +Z. */
function Pediment({ p, w, c, depth = 0.5 }: { p: V3; w: number; rise?: number; c: string; depth?: number }) {
  return <Cyl rt={w / Math.sqrt(3)} h={depth} p={p} r={[PI / 2, 0, PI / 2]} c={c} seg={3} />
}

/** A dome on a drum, with a lantern or finial. */
function Dome({ p, r, c, finial = '#C9A54A', drum = 0.5 }: { p: V3; r: number; c: string; finial?: string; drum?: number }) {
  return (
    <group position={p}>
      <Cyl rt={r} h={r * drum} p={[0, (r * drum) / 2, 0]} c={c} seg={16} />
      <mesh geometry={sphere(r * 0.98, 18, 10)} material={mat(c)} position={[0, r * drum, 0]} scale={[1, 0.85, 1]} castShadow receiveShadow />
      <Cyl rt={r * 0.18} h={r * 0.35} p={[0, r * drum + r * 0.95, 0]} c={c} seg={8} />
      <Cyl rt={0.02} rb={r * 0.12} h={r * 0.4} p={[0, r * drum + r * 1.3, 0]} c={finial} seg={8} metal={0.5} />
    </group>
  )
}

function NameSign({ p, w, title, sub, bg = WHITE, fg = INK }: { p: V3; w: number; title: string; sub?: string; bg?: string; fg?: string }) {
  return <Sign p={p} w={w} h={w * 0.22} spec={{ title, sub, bg, fg }} frame={bg} depth={0.05} />
}

// --- the buildings ------------------------------------------------------------------------------------

function Museum({ l }: { l: Landmark }) {
  const { w, d, h } = l
  const floor = (h - 1.4) / 2
  return (
    <>
      <Box s={[w + 0.3, 0.5, d + 0.3]} p={[0, 0.25, 0]} c={GRANITE_DARK} />
      <Box s={[w, h - 1.4, d]} p={[0, 0.5 + (h - 1.4) / 2, 0]} c={MUSEUM_RED} />
      {/* white bands at each floor and a deep cornice under sloping eaves */}
      <Box s={[w + 0.1, 0.16, d + 0.1]} p={[0, 0.5 + floor, 0]} c={WHITE} />
      <Box s={[w + 0.5, 0.22, d + 0.5]} p={[0, h - 0.9, 0]} c={WHITE} />
      <Box s={[w + 0.9, 0.12, d + 0.9]} p={[0, h - 0.7, 0]} r={[0, 0, 0]} c={'#8C3B30'} />
      <Box s={[w - 0.6, 0.6, d - 0.6]} p={[0, h - 0.35, 0]} c={MUSEUM_RED} />
      <Box s={[w - 0.4, 0.12, d - 0.4]} p={[0, h + 0.01, 0]} c={WHITE} />
      {/* tall round-headed windows, white framed */}
      <Windows w={w} d={d} y0={0.5 + floor * 0.45} rows={2} step={floor} gap={0.9} ww={0.42} wh={floor * 0.55} c={WHITE} />
      <Windows w={w} d={d} y0={0.5 + floor * 0.45} rows={2} step={floor} gap={0.9} ww={0.3} wh={floor * 0.48} />
      {/* the two porticos, Corinthian columns under a pediment */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * w * 0.3, 0.5, d / 2]}>
          {[-0.75, -0.25, 0.25, 0.75].map((cx) => (
            <Column key={cx} p={[cx, 1.0]} h={floor * 2 - 0.3} r={0.11} />
          ))}
          <Box s={[2.0, 0.3, 1.25]} p={[0, floor * 2 - 0.15, 0.55]} c={WHITE} />
          <Pediment p={[0, floor * 2 + 0.25, 0.55]} w={2.0} rise={0.5} c={WHITE} depth={1.2} />
          <Box s={[1.6, 0.25, 1.2]} p={[0, 0.12, 0.6]} c={GRANITE_DARK} />
        </group>
      ))}
      <NameSign p={[0, 0.5 + floor * 0.75, d / 2 + 0.1]} w={2.4} title="GOVERNMENT MUSEUM" sub="ESTD. 1865 · BENGALURU" />
    </>
  )
}

function Gallery({ l }: { l: Landmark }) {
  const { w, d, h } = l
  return (
    <>
      <Box s={[w, h, d]} p={[0, h / 2, 0]} c={MUSEUM_RED} />
      <Box s={[w + 0.2, 0.25, d + 0.2]} p={[0, h, 0]} c={WHITE} />
      <Box s={[w + 0.06, 0.14, d + 0.06]} p={[0, h * 0.5, 0]} c={WHITE} />
      <Windows w={w} d={d} y0={1.5} rows={2} step={h * 0.45} gap={1.0} ww={0.55} wh={0.9} />
      {/* the deep entrance canopy */}
      <Box s={[2.6, 0.2, 1.6]} p={[0, 2.4, d / 2 + 0.8]} c={WHITE} />
      {[-1.1, 1.1].map((x) => (
        <Cyl key={x} rt={0.08} h={2.3} p={[x, 1.15, d / 2 + 1.45]} c={WHITE} seg={8} />
      ))}
      <Box s={[1.4, 2, 0.1]} p={[0, 1, d / 2 + 0.03]} c={DARK} />
      <NameSign p={[0, 3.2, d / 2 + 0.08]} w={2.6} title="VENKATAPPA ART GALLERY" />
    </>
  )
}

function Vitm({ l }: { l: Landmark }) {
  const { w, d, h } = l
  return (
    <>
      <Box s={[w, h, d]} p={[0, h / 2, 0]} c={CREAM} />
      <Box s={[w + 0.25, 0.3, d + 0.25]} p={[0, h, 0]} c={'#D8CCB0'} />
      <Windows w={w} d={d} y0={2.6} rows={6} step={1.3} gap={1.0} ww={0.55} wh={0.75} c={'#4F5D6B'} />
      {/* the tall fins down the front */}
      {Array.from({ length: 9 }, (_, i) => -w / 2 + 0.6 + (i * (w - 1.2)) / 8).map((x) => (
        <Box key={x} s={[0.16, h - 2.4, 0.45]} p={[x, 2.4 + (h - 2.4) / 2, d / 2 + 0.22]} c={'#F3ECDA'} />
      ))}
      {/* the glass entrance */}
      <Box s={[w * 0.5, 2.2, 0.2]} p={[0, 1.1, d / 2 + 0.05]} material={glassMat()} />
      <Box s={[w * 0.56, 0.25, 1.4]} p={[0, 2.35, d / 2 + 0.6]} c={WHITE} />
      <NameSign p={[0, h - 0.9, d / 2 + 0.48]} w={4.6} title="VISVESVARAYA INDUSTRIAL & TECHNOLOGICAL MUSEUM" />
    </>
  )
}

function Aquarium({ l }: { l: Landmark }) {
  const r = Math.min(l.w, l.d) / 2
  const fl = l.h / 3
  return (
    <>
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <Cyl rt={r * (1 - i * 0.06)} h={fl} p={[0, fl * i + fl / 2, 0]} c={'#E5E1D6'} seg={8} />
          {/* the wave band of each floor */}
          <Cyl rt={r * (1 - i * 0.06) + 0.04} h={0.28} p={[0, fl * i + fl * 0.55, 0]} c={'#2F7FA6'} seg={8} />
        </group>
      ))}
      <Cyl rt={r * 0.92} h={0.2} p={[0, l.h + 0.1, 0]} c={WHITE} seg={8} />
      <Box s={[1.1, 1.9, 0.2]} p={[0, 0.95, r * 0.93]} c={DARK} />
      <NameSign p={[0, fl + 0.4, r * 0.98]} w={2} title="AQUARIUM" bg={'#2F7FA6'} fg={WHITE} />
    </>
  )
}

function VikasaSoudha({ l }: { l: Landmark }) {
  const { w, d, h } = l
  return (
    <>
      <Box s={[w + 0.6, 0.8, d + 0.6]} p={[0, 0.4, 0]} c={GRANITE_DARK} />
      <Box s={[w, h - 0.8, d]} p={[0, 0.8 + (h - 0.8) / 2, 0]} c={GRANITE} />
      <Box s={[w + 0.3, 0.35, d + 0.3]} p={[0, h, 0]} c={GRANITE_DARK} />
      <Windows w={w} d={d} y0={1.9} rows={8} step={1.3} gap={1.15} ww={0.5} wh={0.8} c={'#5B5148'} />
      {/* the portico: a row of columns three floors high under a deep entablature */}
      <Box s={[w * 0.5, 0.45, 2.6]} p={[0, 0.8, d / 2 + 1.3]} c={GRANITE_DARK} />
      {Array.from({ length: 8 }, (_, i) => -w * 0.22 + (i * w * 0.44) / 7).map((x) => (
        <Column key={x} p={[x, d / 2 + 2.2]} h={4.6} r={0.2} c={GRANITE} />
      ))}
      <group position={[0, 0, 0]}>
        <Box s={[w * 0.5, 0.7, 2.6]} p={[0, 5.4, d / 2 + 1.3]} c={GRANITE_DARK} />
        <Pediment p={[0, 6.1, d / 2 + 1.3]} w={w * 0.3} rise={1} c={GRANITE} depth={2.4} />
      </group>
      {/* steps up to it */}
      {[0, 1, 2].map((i) => (
        <Box key={i} s={[w * 0.4, 0.27, 0.5]} p={[0, 0.135 + i * 0.27, d / 2 + 2.9 + (2 - i) * 0.5]} c={GRANITE_DARK} />
      ))}
      {/* the central dome and the four corner domes, as on Vidhana Soudha */}
      <Box s={[3.4, 1.2, 3.4]} p={[0, h + 0.6, 0]} c={GRANITE} />
      <Dome p={[0, h + 1.2, 0]} r={1.7} c={GRANITE} />
      {[
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ].map(([sx, sz]) => (
        <Dome key={`${sx}${sz}`} p={[sx * (w / 2 - 1.2), h + 0.17, sz * (d / 2 - 1.2)]} r={0.8} c={GRANITE} />
      ))}
      <NameSign p={[0, 2.2, d / 2 + 0.06]} w={3.4} title="VIKASA SOUDHA" bg={GRANITE} />
    </>
  )
}

function PostOffice({ l }: { l: Landmark }) {
  const { w, d, h } = l
  const bay = w * 0.32
  return (
    <>
      <Box s={[w + 0.3, 0.5, d + 0.3]} p={[0, 0.25, 0]} c={GRANITE_DARK} />
      <Box s={[w, h - 0.5, d]} p={[0, 0.5 + (h - 0.5) / 2, 0]} c={GREY_GRANITE} />
      <Box s={[w + 0.25, 0.3, d + 0.25]} p={[0, h, 0]} c={GRANITE_DARK} />
      <Windows w={w} d={d} y0={1.8} rows={6} step={1.3} gap={1.15} ww={0.5} wh={0.8} c={'#4A4E55'} />
      {/* the raised middle bay with its cupola */}
      <Box s={[bay, h + 2.6, d * 0.3]} p={[0, (h + 2.6) / 2, d / 2 - d * 0.15 + 0.2]} c={GREY_GRANITE} />
      <Box s={[bay + 0.3, 0.3, d * 0.3 + 0.3]} p={[0, h + 2.6, d / 2 - d * 0.15 + 0.2]} c={GRANITE_DARK} />
      <Dome p={[0, h + 2.75, d / 2 - d * 0.15 + 0.2]} r={1} c={GREY_GRANITE} drum={0.7} />
      {/* India Post's red at the door */}
      <Box s={[bay * 0.8, 0.25, 1.4]} p={[0, 2.6, d / 2 + 0.9]} c={'#C8202F'} />
      <Box s={[2, 2.4, 0.12]} p={[0, 1.2, d / 2 + 0.36]} c={DARK} />
      <NameSign p={[0, 3.4, d / 2 + 0.38]} w={3.6} title="GENERAL POST OFFICE" sub="INDIA POST · BENGALURU GPO" />
    </>
  )
}

function Cathedral({ l }: { l: Landmark }) {
  const { w, d, h } = l
  const nave = w * 0.7
  const wallH = h * 0.75
  return (
    <>
      <Box s={[nave, wallH, d]} p={[-w / 2 + nave / 2 + 0.4, wallH / 2, 0]} c={CREAM} />
      {/* the transept, across the nave */}
      <Box s={[d * 0.9, wallH, d * 1.8]} p={[w * 0.12, wallH / 2, 0]} c={CREAM} />
      {/* the semi-circular chancel at the east end */}
      <Cyl rt={d * 0.45} h={wallH * 0.9} p={[w / 2 - d * 0.5, (wallH * 0.9) / 2, 0]} c={CREAM} seg={14} />
      <Box s={[nave + 0.2, 0.2, d + 0.2]} p={[-w / 2 + nave / 2 + 0.4, wallH, 0]} c={WHITE} />
      {/* Roman-arched windows */}
      {Array.from({ length: 5 }, (_, i) => -w / 2 + 1.3 + i * 0.95).map((x) =>
        [-1, 1].map((sz) => <Pane key={`${x}${sz}`} p={[x, wallH * 0.5, sz * (d / 2 + 0.02)]} r={[0, sz > 0 ? 0 : PI, 0]} w={0.45} h={wallH * 0.45} c={'#5E5A63'} />),
      )}
      {/* the west front: four columns and a pediment */}
      <group position={[-w / 2 + 0.4, 0, 0]} rotation={[0, -PI / 2, 0]}>
        {[-1.05, -0.35, 0.35, 1.05].map((x) => (
          <Column key={x} p={[x, 0.7]} h={wallH} r={0.13} c={WHITE} />
        ))}
        <Box s={[d * 0.85, 0.3, 1.3]} p={[0, wallH, 0.55]} c={WHITE} />
        <Pediment p={[0, wallH + 0.35, 0.55]} w={d * 0.85} rise={0.7} c={WHITE} depth={1.2} />
      </group>
      {/* the dome on its drum at the crossing, with a lantern (after St Paul's) */}
      <Cyl rt={d * 0.48} h={1.1} p={[w * 0.12, wallH + 0.55, 0]} c={CREAM} seg={16} />
      <Dome p={[w * 0.12, wallH + 1.1, 0]} r={d * 0.42} c={'#8E9599'} finial={WHITE} drum={0.3} />
      <NameSign p={[-w / 2 - 0.42, 1.4, 0]} w={1.6} title="ST MARK'S CATHEDRAL" />
    </>
  )
}

function Tower({ l }: { l: Landmark }) {
  const { w, d, h } = l
  const podium = 3.2
  const shaftW = w * 0.9
  const shaftD = d * 0.9
  const floors = Math.floor((h - podium) / 1.3)
  const glass = mat(BLUE_GLASS, { rough: 0.15, metal: 0.55 })
  return (
    <>
      <Box s={[w, podium, d]} p={[0, podium / 2, 0]} c={GRANITE_DARK} />
      <Box s={[w * 0.6, 2.2, 0.2]} p={[0, 1.1, d / 2 + 0.02]} material={glassMat()} />
      <Box s={[shaftW, h - podium, shaftD]} p={[0, podium + (h - podium) / 2, 0]} c={'#C9BFAC'} />
      {/* blue glass bands, a floor each, between granite piers */}
      {Array.from({ length: floors }, (_, i) => podium + 0.5 + i * 1.3).map((y) => (
        <group key={y}>
          <Box s={[shaftW + 0.06, 0.75, shaftD * 0.7]} p={[0, y, 0]} material={glass} shadow={false} />
          <Box s={[shaftW * 0.7, 0.75, shaftD + 0.06]} p={[0, y, 0]} material={glass} shadow={false} />
        </group>
      ))}
      {/* the crown */}
      <Box s={[shaftW * 0.78, 1.6, shaftD * 0.78]} p={[0, h + 0.8, 0]} c={'#C9BFAC'} />
      <Box s={[shaftW * 0.5, 1.2, shaftD * 0.5]} p={[0, h + 2.2, 0]} c={'#C9BFAC'} />
      {l.tower === 'spire' && <Cyl rt={0.04} rb={0.35} h={7} p={[0, h + 6.3, 0]} c={'#D6D3CC'} metal={0.6} seg={8} />}
      {l.tower === 'crown' && <Cyl rt={0.5} rb={shaftW * 0.25} h={1.6} p={[0, h + 3.6, 0]} c={'#D6D3CC'} seg={4} />}
      {l.tower === 'dome' && (
        <mesh geometry={sphere(shaftW * 0.25, 14, 8)} material={glass} position={[0, h + 2.8, 0]} scale={[1, 0.7, 1]} castShadow />
      )}
      {l.tower === 'spire' && <NameSign p={[0, podium + 0.4, d / 2 + 0.06]} w={2.2} title="UB CITY" bg={INK} fg={WHITE} />}
    </>
  )
}

/** A ring of stands round the outline: tiers stepping up and out, a back wall, and canopies. */
function Bowl({ l, tiers, roofed, seg = 28 }: { l: Landmark; tiers: number; roofed: (a: number) => boolean; seg?: number }) {
  const rx = l.w / 2
  const rz = l.d / 2
  const out: ReactNode[] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * PI * 2
    const span = (2 * PI * Math.sqrt((rx * rx + rz * rz) / 2)) / seg
    for (let t = 0; t < tiers; t++) {
      const k = 0.76 + (t / tiers) * 0.22
      const y = 0.4 + t * 0.9
      out.push(
        <Box key={`${i}-${t}`} s={[span * k * 1.04, y * 2, 1.6]} p={[Math.cos(a) * rx * k, y, Math.sin(a) * rz * k]} r={[0, -a + PI / 2, 0]} c={t % 2 ? SEAT : '#A3ABB5'} shadow={t === tiers - 1} />,
      )
    }
    // the back wall
    const back = 0.4 + tiers * 0.9 + 0.8
    out.push(<Box key={`w${i}`} s={[span * 1.02, back, 0.4]} p={[Math.cos(a) * rx * 0.99, back / 2, Math.sin(a) * rz * 0.99]} r={[0, -a + PI / 2, 0]} c={'#D9D4C7'} />)
    if (roofed(a))
      out.push(
        <group key={`r${i}`} position={[Math.cos(a) * rx * 0.9, back + 1.6, Math.sin(a) * rz * 0.9]} rotation={[0, -a + PI / 2, 0]}>
          <Box s={[span * 1.02, 0.14, 4.4]} r={[-0.12, 0, 0]} c={CANOPY_WHITE} />
          {/* solar panels on the roof (APPROX) */}
          <Box s={[span * 0.9, 0.06, 3.4]} p={[0, 0.11, 0.2]} r={[-0.12, 0, 0]} c={'#25324A'} rough={0.3} metal={0.4} shadow={false} />
          <Cyl rt={0.1} h={1.7} p={[0, -0.85, 1.6]} c={'#C8C8C4'} seg={6} />
        </group>,
      )
  }
  return <>{out}</>
}

/** A floodlight mast: a tall pole and a tilted bank of lamps. */
function Mast({ x, z, h, face }: { x: number; z: number; h: number; face: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, face, 0]}>
      <Cyl rt={0.14} rb={0.3} h={h} p={[0, h / 2, 0]} c={'#B9BCC0'} metal={0.4} seg={8} />
      <Box s={[2.4, 1.6, 0.25]} p={[0, h + 0.4, 0.1]} r={[-0.45, 0, 0]} c={'#DDE2E6'} rough={0.3} />
    </group>
  )
}

function Cricket({ l }: { l: Landmark }) {
  const rx = l.w / 2
  const rz = l.d / 2
  return (
    <>
      <Bowl l={l} tiers={6} roofed={() => true} />
      {[0.5, 1.55, 2.6, 3.65, 4.7, 5.75].map((a) => (
        <Mast key={a} x={Math.cos(a) * (rx + 1.2)} z={Math.sin(a) * (rz + 1.2)} h={18} face={-a - PI / 2} />
      ))}
      <NameSign p={[0, 2.4, rz + 0.3]} w={4} title="M. CHINNASWAMY STADIUM" bg={'#B3262B'} fg={WHITE} />
    </>
  )
}

function Athletics({ l }: { l: Landmark }) {
  const rx = l.w / 2
  const rz = l.d / 2
  return (
    <>
      <Bowl l={l} tiers={3} roofed={(a) => Math.cos(a) < -0.75} />
      {/* the covered pavilion on the west side */}
      <Box s={[3, 5.2, rz * 0.9]} p={[-rx + 1.7, 2.6, 0]} c={'#D9D4C7'} />
      <Box s={[5.2, 0.25, rz * 1.0]} p={[-rx + 2.2, 6.2, 0]} r={[0, 0, 0.12]} c={CANOPY_WHITE} />
      {[0.8, 2.35, 3.95, 5.5].map((a) => (
        <Mast key={a} x={Math.cos(a) * (rx + 1)} z={Math.sin(a) * (rz + 1)} h={15} face={-a - PI / 2} />
      ))}
      <NameSign p={[0, 2.0, rz + 0.3]} w={4} title="SREE KANTEERAVA STADIUM" />
    </>
  )
}

function IndoorStadium({ l }: { l: Landmark }) {
  const { w, d } = l
  const wall = 4.2
  const rise = l.h - wall
  return (
    <>
      <Box s={[w, wall, d]} p={[0, wall / 2, 0]} c={'#D8D2C2'} />
      <Box s={[w * 0.9, 0.7, 0.1]} p={[0, wall - 1, d / 2 + 0.02]} material={glassMat()} />
      <group position={[0, wall, 0]} scale={[1, rise / (d / 2), 1]}>
        <Cyl rt={d / 2} h={w + 0.3} r={[0, 0, PI / 2]} c={'#9AA3A8'} seg={24} metal={0.3} rough={0.5} />
      </group>
      <Box s={[3, 2.6, 0.15]} p={[0, 1.3, d / 2 + 0.05]} c={DARK} />
      <NameSign p={[0, 3.2, d / 2 + 0.1]} w={3.6} title="KANTEERAVA INDOOR STADIUM" />
    </>
  )
}

const DRAW: Record<Landmark['kind'], (p: { l: Landmark }) => ReactNode> = {
  museum: Museum,
  gallery: Gallery,
  vitm: Vitm,
  aquarium: Aquarium,
  vikasa: VikasaSoudha,
  gpo: PostOffice,
  cathedral: Cathedral,
  tower: Tower,
  cricket: Cricket,
  athletics: Athletics,
  indoor: IndoorStadium,
}

/** Every landmark, standing on its traced outline and facing its nearest road. */
export function Landmarks() {
  return (
    <>
      {LANDMARKS.map((l) => {
        const Draw = DRAW[l.kind]
        return (
          <group key={l.id} position={[l.x, BASE, l.z]} rotation={[0, l.rot, 0]}>
            <Draw l={l} />
          </group>
        )
      })}
    </>
  )
}

// --- statues -----------------------------------------------------------------------------------------

const STUFF: Record<StatueLook['stuff'], { c: string; metal?: number; rough?: number }> = {
  bronze: { c: '#5A5340', metal: 0.5, rough: 0.5 },
  marble: { c: '#ECE8DF', rough: 0.4 },
  black: { c: '#2E2D2B', metal: 0.2, rough: 0.4 },
  gilt: { c: '#B08A36', metal: 0.7, rough: 0.35 },
}
const PLINTH = '#CFC6B4'
const PLINTH_DARK = '#B3A993'

function Ball({ r, p, s, c }: { r: number; p: V3; s?: V3; c: { c: string; metal?: number; rough?: number } }) {
  return <mesh geometry={sphere(r, 12, 8)} material={mat(c.c, { metal: c.metal, rough: c.rough })} position={p} scale={s} castShadow receiveShadow />
}

/** The figure on top of a plinth, f tall, facing +Z. */
function Figure({ look, f }: { look: StatueLook; f: number }) {
  const m = STUFF[look.stuff]
  const gold = { c: '#C9A54A', metal: 0.7, rough: 0.3 }
  const head = f * 0.075
  const pose = look.pose
  const seated = pose === 'seated' || pose === 'meditating' || pose === 'goddess'
  const lean = pose === 'walking' ? 0.08 : 0
  const robe = look.dress === 'robe' || look.dress === 'gown' || look.dress === 'sage' || look.dress === 'dhoti'
  // the body
  const lowH = seated ? f * 0.22 : f * 0.48
  const lowR = seated ? f * 0.2 : robe ? f * 0.13 : f * 0.1
  const torsoH = f * 0.3
  const torsoY = lowH + torsoH / 2
  const headY = lowH + torsoH + head * 1.1
  const parts: ReactNode[] = []
  if (pose === 'meditating') {
    parts.push(<Cyl key="lap" rt={f * 0.2} rb={f * 0.24} h={lowH} p={[0, lowH / 2, 0]} {...m} seg={12} />)
  } else if (seated) {
    parts.push(<Box key="seat" s={[f * 0.36, lowH, f * 0.32]} p={[0, lowH / 2, -f * 0.04]} c={m.c} metal={m.metal} rough={m.rough} />)
    parts.push(<Box key="knees" s={[f * 0.3, f * 0.08, f * 0.22]} p={[0, lowH - f * 0.04, f * 0.18]} c={m.c} metal={m.metal} rough={m.rough} />)
    parts.push(<Box key="shins" s={[f * 0.26, lowH, f * 0.1]} p={[0, lowH / 2, f * 0.26]} c={m.c} metal={m.metal} rough={m.rough} />)
  } else if (robe) {
    parts.push(<Cyl key="robe" rt={lowR * 0.75} rb={lowR} h={lowH} p={[0, lowH / 2, 0]} {...m} seg={12} />)
  } else {
    for (const sx of [-1, 1]) parts.push(<Cyl key={`leg${sx}`} rt={f * 0.045} rb={f * 0.04} h={lowH} p={[sx * f * 0.055, lowH / 2, pose === 'walking' ? sx * f * 0.05 : 0]} {...m} seg={8} />)
    // a long coat or uniform skirts over the legs
    if (look.dress === 'coat' || look.dress === 'uniform') parts.push(<Cyl key="coat" rt={f * 0.11} rb={f * 0.125} h={lowH * 0.45} p={[0, lowH * 0.78, 0]} {...m} seg={10} />)
  }
  parts.push(<Cyl key="torso" rt={f * 0.12} rb={f * 0.1} h={torsoH} p={[0, torsoY, 0]} {...m} seg={10} />)
  parts.push(<Ball key="head" r={head} p={[0, headY, 0]} c={m} />)
  // what's on the head
  if (look.head === 'crown') parts.push(<Cyl key="crown" rt={head * 0.85} rb={head * 0.7} h={head * 0.7} p={[0, headY + head * 0.9, 0]} {...gold} seg={8} />)
  if (look.head === 'peta') parts.push(<Cyl key="peta" rt={head * 1.15} rb={head * 0.95} h={head * 0.9} p={[0, headY + head * 0.7, 0]} {...m} seg={10} />)
  if (look.head === 'topi') parts.push(<Box key="topi" s={[head * 1.6, head * 0.5, head * 1.1]} p={[0, headY + head * 0.95, 0]} c={m.c} metal={m.metal} rough={m.rough} />)
  if (look.head === 'cap') {
    parts.push(<Cyl key="cap" rt={head * 1.1} rb={head} h={head * 0.6} p={[0, headY + head * 0.85, 0]} {...m} seg={10} />)
    parts.push(<Box key="brim" s={[head * 1.4, head * 0.1, head * 0.7]} p={[0, headY + head * 0.6, head * 0.9]} c={m.c} metal={m.metal} rough={m.rough} />)
  }
  // the arms
  const shoulderY = lowH + torsoH * 0.9
  const arm = f * 0.28
  const armR = f * 0.035
  if (pose === 'meditating') {
    for (const sx of [-1, 1]) parts.push(<Cyl key={`arm${sx}`} rt={armR} h={arm} p={[sx * f * 0.12, shoulderY - arm * 0.45, f * 0.08]} r={[0.6, 0, sx * 0.25]} {...m} seg={6} />)
  } else {
    parts.push(<Cyl key="armL" rt={armR} h={arm} p={[-f * 0.15, shoulderY - arm / 2, 0]} r={[0, 0, -0.12]} {...m} seg={6} />)
    if (pose === 'pointing') parts.push(<Cyl key="armR" rt={armR} h={arm} p={[f * 0.15, shoulderY, arm * 0.45]} r={[PI / 2 - 0.25, 0, 0]} {...m} seg={6} />)
    else if (look.hold === 'sceptre' || look.hold === 'sword' || look.hold === 'staff' || look.hold === 'stick' || look.hold === 'ektara')
      parts.push(<Cyl key="armR" rt={armR} h={arm} p={[f * 0.17, shoulderY - arm * 0.4, arm * 0.25]} r={[0.6, 0, 0.12]} {...m} seg={6} />)
    else parts.push(<Cyl key="armR" rt={armR} h={arm} p={[f * 0.15, shoulderY - arm / 2, 0]} r={[0, 0, 0.12]} {...m} seg={6} />)
  }
  // what they hold
  const hand: V3 = [f * 0.2, shoulderY - arm * 0.7, arm * 0.5]
  if (look.hold === 'stick' || look.hold === 'staff') parts.push(<Cyl key="stick" rt={f * 0.012} h={hand[1] + f * 0.08} p={[hand[0] + f * 0.04, (hand[1] + f * 0.08) / 2, hand[2] + f * 0.04]} c={m.c} metal={m.metal} rough={m.rough} seg={5} />)
  if (look.hold === 'sceptre') {
    parts.push(<Cyl key="sceptre" rt={f * 0.012} h={f * 0.32} p={[hand[0], hand[1] + f * 0.1, hand[2]]} {...m} seg={5} />)
    parts.push(<Ball key="orb" r={f * 0.025} p={[hand[0], hand[1] + f * 0.27, hand[2]]} c={look.stuff === 'marble' ? m : gold} />)
  }
  if (look.hold === 'sword') parts.push(<Box key="sword" s={[f * 0.02, f * 0.5, f * 0.04]} p={[hand[0], hand[1] - f * 0.15, hand[2]]} r={[0.15, 0, 0]} c={m.c} metal={m.metal} rough={m.rough} />)
  if (look.hold === 'ektara') {
    parts.push(<Cyl key="ektara" rt={f * 0.012} h={f * 0.45} p={[hand[0], hand[1] + f * 0.12, hand[2]]} r={[0.2, 0, 0]} {...m} seg={5} />)
    parts.push(<Ball key="gourd" r={f * 0.05} p={[hand[0], hand[1] - f * 0.08, hand[2] - f * 0.03]} c={m} />)
  }
  if (look.hold === 'book') parts.push(<Box key="book" s={[f * 0.08, f * 0.11, f * 0.03]} p={[-f * 0.17, shoulderY - arm * 0.75, f * 0.05]} c={m.c} metal={m.metal} rough={m.rough} />)
  if (look.hold === 'scroll') parts.push(<Cyl key="scroll" rt={f * 0.02} h={f * 0.16} p={[seated ? 0 : -f * 0.17, seated ? lowH + f * 0.02 : shoulderY - arm * 0.85, seated ? f * 0.2 : f * 0.04]} r={[0, 0, PI / 2]} {...m} seg={6} />)
  return <group rotation={[lean, 0, 0]}>{parts}</group>
}

/** A horse and its rider, about 1:1 with the figure height f. */
function Rider({ look, f }: { look: StatueLook; f: number }) {
  const m = STUFF[look.stuff]
  const box = (s: V3, p: V3, r?: V3) => <Box s={s} p={p} r={r} c={m.c} metal={m.metal} rough={m.rough} />
  const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} rt={f * 0.035} h={f * 0.42} p={[sx * f * 0.09, f * 0.21, sz * f * 0.26]} {...m} seg={6} />))
  return (
    <group>
      {legs}
      {box([f * 0.26, f * 0.24, f * 0.7], [0, f * 0.53, 0])}
      {box([f * 0.14, f * 0.34, f * 0.16], [0, f * 0.72, f * 0.36], [-0.5, 0, 0])}
      {box([f * 0.12, f * 0.12, f * 0.26], [0, f * 0.86, f * 0.5])}
      {box([f * 0.06, f * 0.3, f * 0.06], [0, f * 0.5, -f * 0.38], [0.6, 0, 0])}
      <group position={[0, f * 0.55, -f * 0.02]}>
        <Figure look={{ ...look, pose: 'seated' }} f={f * 0.6} />
      </group>
    </group>
  )
}

/** One statue, on its plinth, facing the nearest road. */
export function StatueModel({ t }: { t: Thing }) {
  const look = statueLook(t.name)
  const road = nearestRoad(t.x, t.z)
  const yaw = Math.atan2(road.x - t.x, road.z - t.z)
  const bust = look.pose === 'bust'
  const book = look.pose === 'book'
  const plinth = book ? 0.6 : bust ? look.h * 0.6 : look.pose === 'goddess' ? look.h * 0.22 : look.h * 0.42
  const f = look.h - plinth
  const pw = book ? 0.9 : look.pose === 'rider' ? 2.2 : look.pose === 'goddess' ? 3 : bust ? 0.8 : 1.2
  const pd = look.pose === 'rider' ? 3 : pw
  const m = STUFF[look.stuff]
  return (
    <group position={[t.x, BASE, t.z]} rotation={[0, yaw, 0]}>
      <Box s={[pw + 0.5, 0.3, pd + 0.5]} p={[0, 0.15, 0]} c={PLINTH_DARK} />
      <Box s={[pw, plinth - 0.5, pd]} p={[0, 0.3 + (plinth - 0.5) / 2, 0]} c={look.stuff === 'marble' ? '#BDB4A2' : PLINTH} />
      <Box s={[pw + 0.16, 0.2, pd + 0.16]} p={[0, plinth - 0.1, 0]} c={PLINTH_DARK} />
      <group position={[0, plinth, 0]}>
        {bust ? (
          <>
            <Cyl rt={f * 0.18} rb={f * 0.24} h={f * 0.45} p={[0, f * 0.22, 0]} {...m} seg={12} />
            <Ball r={f * 0.17} p={[0, f * 0.62, 0]} c={m} />
            {look.head === 'cap' && <Cyl rt={f * 0.19} rb={f * 0.17} h={f * 0.12} p={[0, f * 0.78, 0]} {...m} seg={10} />}
          </>
        ) : book ? (
          <>
            <Box s={[0.4, 0.05, 0.55]} p={[-0.2, 0.12, 0]} r={[0, 0, 0.18]} c={m.c} metal={m.metal} rough={m.rough} />
            <Box s={[0.4, 0.05, 0.55]} p={[0.2, 0.12, 0]} r={[0, 0, -0.18]} c={m.c} metal={m.metal} rough={m.rough} />
          </>
        ) : look.pose === 'rider' ? (
          <Rider look={look} f={f} />
        ) : look.pose === 'goddess' ? (
          <>
            {/* the map of Karnataka behind her (APPROX: a plain upright slab) */}
            <Box s={[pw * 0.9, f * 1.15, 0.25]} p={[0, (f * 1.15) / 2, -pd * 0.35]} c={m.c} metal={m.metal} rough={m.rough} />
            <Figure look={look} f={f * 0.8} />
          </>
        ) : (
          <Figure look={look} f={f} />
        )}
      </group>
      {look.canopy && (
        <>
          {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} rt={0.1} h={look.h + 0.6} p={[sx * 1.05, (look.h + 0.6) / 2, sz * 1.05]} c={WHITE} seg={8} />))}
          <Box s={[2.6, 0.3, 2.6]} p={[0, look.h + 0.75, 0]} c={WHITE} />
          <Dome p={[0, look.h + 0.9, 0]} r={0.95} c={WHITE} drum={0.25} />
        </>
      )}
    </group>
  )
}

/** One of the stone lions at the Attara Kacheri gate, lying on its plinth. */
export function Lion({ t }: { t: Thing }) {
  const stone = '#C8BFAE'
  const road = nearestRoad(t.x, t.z)
  const yaw = Math.atan2(road.x - t.x, road.z - t.z)
  return (
    <group position={[t.x, BASE, t.z]} rotation={[0, yaw, 0]}>
      <Box s={[1.3, 1.1, 2.2]} p={[0, 0.55, 0]} c={'#B3A993'} />
      <group position={[0, 1.1, 0]}>
        <Box s={[0.8, 0.55, 1.5]} p={[0, 0.3, -0.1]} c={stone} />
        {[-0.28, 0.28].map((x) => (
          <Box key={x} s={[0.2, 0.18, 0.55]} p={[x, 0.09, 0.8]} c={stone} />
        ))}
        <Box s={[0.85, 0.75, 0.55]} p={[0, 0.65, 0.55]} c={stone} />
        <Box s={[0.5, 0.42, 0.35]} p={[0, 0.62, 0.95]} c={stone} />
        <Cyl rt={0.05} h={0.9} p={[0.25, 0.2, -0.85]} r={[1.2, 0, 0]} c={stone} seg={6} />
      </group>
    </group>
  )
}

/** Dispatches a traced statue or artwork to its own model; returns null for anything left to the generic draw. */
export function sightFor(t: Thing) {
  if (t.draw === 'statue') return <StatueModel key={t.id} t={t} />
  if (t.draw === 'artwork' && isLion(t.name)) return <Lion key={t.id} t={t} />
  return null
}

// --- the HAL Marut, the Peninsular Gneiss and the Tejas -----------------------------------------------------

/** A flat shape in the x/z plane (shape y = forward, +Z), extruded thin, for wings and tailplanes. */
function planform(pts: [number, number][], thick: number) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })
  g.rotateX(PI / 2) // shape y → +Z, depth → down
  g.translate(0, thick / 2, 0)
  return g
}
/** A flat shape in the y/z plane (shape x = forward, +Z; shape y = up), for fins. */
function finform(pts: [number, number][], thick: number) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })
  g.rotateY(-PI / 2) // shape x → +Z
  g.translate(thick / 2, 0, 0)
  return g
}
const mirror = (half: [number, number][]): [number, number][] => [...half, ...half.slice().reverse().map(([x, y]): [number, number] => [-x, y])]

// Tejas at 1:2 (13.2 m long, 8.2 m span): a tailless compound delta, one fin, intakes either side.
const TEJAS_WING = planform(mirror([[0, 1.6], [0.5, 0.6], [2.05, -2.0], [2.05, -2.35], [0.001, -2.6]]), 0.08)
const TEJAS_FIN = finform([[-3.1, 0], [-1.6, 0], [-2.6, 1.6], [-3.05, 1.6]], 0.07)
// Marut at 1:2 (15.9 m long, 9 m span): swept wings, swept tailplane, a tall swept fin
const MARUT_WING = planform(mirror([[0, 1.3], [2.25, -0.9], [2.25, -1.35], [0.001, -0.6]]), 0.08)
const MARUT_TAIL = planform(mirror([[0, -2.75], [1.25, -3.6], [1.25, -3.85], [0.001, -3.5]]), 0.06)
const MARUT_FIN = finform([[-3.0, 0], [-2.0, 0], [-3.4, 1.7], [-3.9, 1.7], [-3.95, 0]], 0.07)

function Jet({ len, r, grey, nose, children }: { len: number; r: number; grey: string; nose: number; children?: ReactNode }) {
  return (
    <>
      <Cyl rt={r} rb={r * 0.9} h={len} r={[PI / 2, 0, 0]} c={grey} seg={12} />
      <Cyl rt={0.02} rb={r} h={nose} r={[PI / 2, 0, 0]} p={[0, 0, len / 2 + nose / 2]} c={grey} seg={12} />
      <Cyl rt={r * 0.8} h={0.2} r={[PI / 2, 0, 0]} p={[0, 0, -len / 2 - 0.1]} c={'#3E4347'} seg={12} />
      <mesh geometry={sphere(r * 0.75, 12, 8)} material={mat('#2A3440', { rough: 0.2, metal: 0.3 })} position={[0, r * 0.7, len * 0.3]} scale={[0.8, 0.8, 2.2]} castShadow />
      {children}
    </>
  )
}

export function TejasModel() {
  const grey = mat('#8F989E', { rough: 0.5, metal: 0.25 })
  return (
    <group position={[TEJAS.x, BASE, TEJAS.z]} rotation={[0, TEJAS.yaw, 0]}>
      <Box s={[3.2, 1.2, 3.2]} p={[0, 0.6, 0]} c={C.CONCRETE_AGED} />
      <Box s={[3.5, 0.2, 3.5]} p={[0, 1.3, 0]} c={WHITE} />
      <Cyl rt={0.2} h={1.5} p={[0, 2.15, 0]} c={'#5E666C'} metal={0.4} />
      <Sign p={[0, 0.7, 1.62]} w={2.8} h={0.8} spec={{ title: 'LCA TEJAS', kn: 'ತೇಜಸ್', sub: 'HAL · BUILT IN BENGALURU', bg: WHITE, fg: INK }} frame={WHITE} depth={0.04} />
      {/* the plane, nose up a little, pointing local +Z */}
      <group position={[0, 3.25, 0]} rotation={[-0.1, 0, 0]}>
        <Jet len={4.9} r={0.38} grey={'#8F989E'} nose={1.4}>
          <mesh geometry={TEJAS_WING} material={grey} position={[0, -0.15, 0]} castShadow receiveShadow />
          <mesh geometry={TEJAS_FIN} material={grey} position={[0, 0.25, 0]} castShadow receiveShadow />
          {/* the two intakes under the wing roots */}
          {[-1, 1].map((sx) => (
            <Box key={sx} s={[0.32, 0.4, 1.3]} p={[sx * 0.48, -0.12, 0.9]} c={'#7D868C'} />
          ))}
          {/* wingtip missiles */}
          {[-1, 1].map((sx) => (
            <Cyl key={sx} rt={0.05} h={1.1} r={[PI / 2, 0, 0]} p={[sx * 2.05, -0.15, -1.7]} c={WHITE} seg={8} />
          ))}
        </Jet>
      </group>
    </group>
  )
}

export function MarutModel() {
  if (!MARUT_AT) return null
  const camo = '#6E7457'
  const body = mat(camo, { rough: 0.6 })
  const s = SIGHT_SCALE * 2 // the shapes above are already at 1:2
  return (
    <group position={[MARUT_AT.x, BASE, MARUT_AT.z]} rotation={[0, MARUT_AT.yaw, 0]} scale={[s, s, s]}>
      <Box s={[2.2, 0.4, 2.2]} p={[0, 0.2, 0]} c={C.CONCRETE_AGED} />
      <Box s={[0.7, 1.6, 0.9]} p={[0, 1.2, 0]} c={C.CONCRETE_AGED} />
      <Sign p={[0, 1.1, 0.47]} w={1.4} h={0.5} spec={{ title: 'HAL HF-24 MARUT', sub: 'FIRST INDIAN-BUILT JET FIGHTER', bg: WHITE, fg: INK }} frame={WHITE} depth={0.03} />
      <group position={[0, 2.45, 0]}>
        <Jet len={5.6} r={0.38} grey={camo} nose={1.7}>
          <mesh geometry={MARUT_WING} material={body} position={[0, -0.1, 0]} castShadow receiveShadow />
          <mesh geometry={MARUT_TAIL} material={body} position={[0, 0.05, 0]} castShadow receiveShadow />
          <mesh geometry={MARUT_FIN} material={body} position={[0, 0.25, 0]} castShadow receiveShadow />
          {[-1, 1].map((sx) => (
            <Box key={sx} s={[0.3, 0.42, 1.1]} p={[sx * 0.45, -0.1, 1.2]} c={'#5D6249'} />
          ))}
        </Jet>
      </group>
    </group>
  )
}

/** The Peninsular Gneiss: a low outcrop of banded grey and pink rock on its traced outline, and its board. */
export function GneissRock() {
  if (!GNEISS) return null
  const rocks: ReactNode[] = []
  const ring = GNEISS.ring
  if (ring) {
    // boulders spread round the inside of the outline, lower at the ends
    const n = 7
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      // walk the ring's points: an even spread of boulders inside it
      const [px, pz] = ring[Math.floor(t * (ring.length - 1))]
      const x = GNEISS.x + (px - GNEISS.x) * 0.55
      const z = GNEISS.z + (pz - GNEISS.z) * 0.55
      const h = 0.5 + 0.5 * Math.sin(t * PI)
      rocks.push(
        <mesh key={i} geometry={sphere(1.1, 9, 6)} material={mat(i % 2 ? '#8E8A86' : '#A58F86', { rough: 0.95 })} position={[x, BASE + h * 0.3, z]} scale={[1.2, h, 0.9]} rotation={[0, i * 1.3, 0]} castShadow receiveShadow />,
      )
    }
    rocks.push(<mesh key="core" geometry={sphere(1.4, 10, 6)} material={mat('#9A938C', { rough: 0.95 })} position={[GNEISS.x, BASE + 0.2, GNEISS.z]} scale={[1.6, 0.7, 1.1]} castShadow receiveShadow />)
    // the grey and pink bands of the gneiss
    rocks.push(<mesh key="band" geometry={sphere(1.42, 10, 6)} material={mat('#B88E86', { rough: 0.9 })} position={[GNEISS.x, BASE + 0.25, GNEISS.z]} scale={[1.62, 0.18, 1.12]} />)
  }
  const road = nearestRoad(GNEISS.sign.x, GNEISS.sign.z)
  const yaw = Math.atan2(road.x - GNEISS.sign.x, road.z - GNEISS.sign.z)
  return (
    <>
      {rocks}
      <group position={[GNEISS.sign.x, BASE, GNEISS.sign.z]} rotation={[0, yaw, 0]}>
        {[-0.55, 0.55].map((x) => (
          <Cyl key={x} rt={0.04} h={1.2} p={[x, 0.6, 0]} c={'#5E666C'} seg={6} />
        ))}
        <Sign p={[0, 1.15, 0.03]} w={1.3} h={0.6} spec={{ title: 'PENINSULAR GNEISS', bg: '#2F5D3A', fg: WHITE }} frame={'#2F5D3A'} depth={0.03} />
      </group>
    </>
  )
}
