'use client'

import * as THREE from 'three'
import { C, UI } from '@/lib/palette'
import { BASE } from '../../layout'
import { mat } from '../../materials'
import { rng } from '../../textures'
import { Awning, Box, Cyl, Door, Pot, Sign, Win, type V3 } from '../../world/kit'
import { Bench } from '../../world/Park'
import { Bush, Gulmohar, RainTree } from '../../world/Trees'
import { Background } from '../../world/Background'
import { StaticMerge } from '../../world/StaticMerge'
import { Portal } from '../../world/Portal'
import {
  BAMBOO,
  BANDSTAND,
  BENCHES,
  CANOPY,
  CHILDRENS,
  CUBBON_PORTAL,
  CUBBON_TREES,
  ENTRANCES,
  HC_SIGN,
  LIBRARY,
  MATS,
  MODEL_SCALE,
  READING_LAWN,
  READ_BOARD,
  STALL,
  STALLS,
  STALL_Z,
  STATUE,
  TEJAS,
  VIDHANA,
  VS_FORECOURT,
  FORECOURT,
  type Entrance,
} from './layout'
import { CourtSign, Palm, Pine, TracedBuildings, TracedGround, TracedThings } from './Traced'
import { CubbonLife } from './life/Life'
import './ground'
import { heightAt } from './terrain'

const PI = Math.PI
/** The library's red (the State Central Library is painted a deep Pompeian red with white trim). */
const LIB_RED = '#A2402E'
const INK = '#2B2F45'
/** Vidhana Soudha's granite. */
const GRANITE = '#CFC6B4'
const GRANITE_DARK = '#B3A993'
/** Attara Kacheri is painted red with ochre trim. */
const HC_RED = '#A63A2B'
const OCHRE = '#D9A441'
/** Namma Metro's Purple Line. */
const PURPLE = '#7B3F98'

// --- ground: lawns, Ambedkar Veedhi, the avenue and the paths ---------------------------

/** Kota-stone paving: Vidhana Soudha's forecourt and the library's. */
function Forecourts() {
  const kota = mat(C.KOTA, { rough: 0.85, grade: false })
  const ring = VS_FORECOURT.map(([x, z]) => new THREE.Vector2(x, -z))
  const geo = new THREE.ShapeGeometry(new THREE.Shape(ring))
  return (
    <>
      <mesh geometry={geo} material={kota} position={[0, BASE + 0.09, 0]} rotation={[-PI / 2, 0, 0]} receiveShadow />
      <Box s={[FORECOURT.x1 - FORECOURT.x0, 0.05, FORECOURT.z1 - FORECOURT.z0]} p={[(FORECOURT.x0 + FORECOURT.x1) / 2, BASE + 0.08, (FORECOURT.z0 + FORECOURT.z1) / 2]} c={C.KOTA} rough={0.8} grade={false} shadow={false} />
    </>
  )
}

// --- Vidhana Soudha ----------------------------------------------------------------------

/** A stepped dome on a drum, with a gilded finial. */
function Dome({ p, r }: { p: V3; r: number }) {
  return (
    <group position={p}>
      <Cyl rt={r} h={r * 0.5} p={[0, r * 0.25, 0]} c={GRANITE} seg={16} />
      <Cyl rt={r * 0.85} rb={r} h={r * 0.45} p={[0, r * 0.725, 0]} c={GRANITE} seg={16} />
      <Cyl rt={r * 0.55} rb={r * 0.85} h={r * 0.4} p={[0, r * 1.15, 0]} c={GRANITE} seg={16} />
      <Cyl rt={0.08} rb={r * 0.55} h={r * 0.35} p={[0, r * 1.525, 0]} c={GRANITE} seg={16} />
      <Cyl rt={0.02} rb={r * 0.12} h={r * 0.45} p={[0, r * 1.925, 0]} c={UI.SAFFRON} seg={8} metal={0.5} />
    </group>
  )
}

function VidhanaSoudha() {
  // built facing local +Z, then turned to face the road it fronts, at the map's scale
  const W = VIDHANA.w
  const D = VIDHANA.d
  const H = 9
  const MID = 18
  const L = 1.2 // plinth
  const winX: number[] = []
  for (let x = MID / 2 + 1.8; x < W / 2 - 1.2; x += 3.2) winX.push(x, -x)
  return (
    <group position={[VIDHANA.x, BASE, VIDHANA.z]} rotation={[0, VIDHANA.rot, 0]} scale={MODEL_SCALE}>
      <Box s={[W + 1.2, L, D + 1.2]} p={[0, L / 2, 0]} c={GRANITE_DARK} />
      <Box s={[W, H, D]} p={[0, L + H / 2, 0]} c={GRANITE} />
      {[1, 2].map((k) => (
        <Box key={k} s={[W + 0.15, 0.25, D + 0.15]} p={[0, L + (k * H) / 3, 0]} c={GRANITE_DARK} />
      ))}
      <Box s={[W + 0.4, 0.5, D + 0.4]} p={[0, L + H + 0.25, 0]} c={GRANITE_DARK} />
      {/* the central block, a floor taller, under the great dome */}
      <Box s={[MID, H + 3.5, D - 3]} p={[0, L + (H + 3.5) / 2, -0.5]} c={GRANITE} />
      <Box s={[MID + 0.4, 0.5, D - 2.6]} p={[0, L + H + 3.75, -0.5]} c={GRANITE_DARK} />
      <Dome p={[0, L + H + 4, -1]} r={4.2} />
      {/* the four corner domes */}
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz]) => (
        <Dome key={`${sx}${sz}`} p={[sx * (W / 2 - 2.5), L + H + 0.5, sz * (D / 2 - 2.5)]} r={1.7} />
      ))}
      {/* three floors of windows along the east front */}
      {winX.flatMap((x) => [0, 1, 2].map((f) => <Win key={`${x}|${f}`} p={[x, L + 0.6 + (f * H) / 3, D / 2]} w={1.2} h={1.7} frame={GRANITE_DARK} shade={false} />))}
      {/* the portico: a raised platform, twelve columns, the inscription, and the steps */}
      <group position={[0, 0, D / 2]}>
        <Box s={[22, 2.2, 3.4]} p={[0, 1.1, 1.7]} c={GRANITE_DARK} />
        <Door p={[0, 2.2, 0]} w={3} h={4.6} c={C.WOOD} frame={GRANITE_DARK} />
        {Array.from({ length: 12 }, (_, i) => -9.9 + i * 1.8).map((x) => (
          <Cyl key={x} rt={0.42} h={8.4} p={[x, 6.4, 2.9]} c={GRANITE} seg={12} />
        ))}
        <Box s={[22.4, 1.4, 3.8]} p={[0, 11.3, 1.9]} c={GRANITE} />
        <Box s={[22.8, 0.35, 4.2]} p={[0, 12.15, 1.9]} c={GRANITE_DARK} />
        <Sign
          p={[0, 11.3, 3.82]}
          w={13}
          h={1.15}
          spec={{ title: 'VIDHANA SOUDHA', kn: 'ವಿಧಾನ ಸೌಧ', sub: 'GOVERNMENT’S WORK IS GOD’S WORK', bg: GRANITE, fg: INK }}
          frame={GRANITE_DARK}
          depth={0.06}
        />
        {[0, 1, 2, 3].map((k) => {
          const h = 1.76 - k * 0.44
          return <Box key={k} s={[17, h, 0.53]} p={[0, h / 2, 3.66 + k * 0.52]} c={GRANITE_DARK} grade={false} />
        })}
      </group>
    </group>
  )
}

// --- metro entrances ----------------------------------------------------------------------

function MetroEntrance({ e }: { e: Entrance }) {
  const { w, d, h } = CANOPY
  const name =
    e.station === 'ambedkar'
      ? { title: 'DR. B.R. AMBEDKAR STATION', kn: 'ಡಾ. ಬಿ.ಆರ್. ಅಂಬೇಡ್ಕರ್ ನಿಲ್ದಾಣ', sub: 'VIDHANA SOUDHA · PURPLE LINE' }
      : { title: 'CUBBON PARK', kn: 'ಕಬ್ಬನ್ ಉದ್ಯಾನವನ', sub: 'NAMMA METRO · PURPLE LINE' }
  if (e.ref) name.sub = `EXIT ${e.ref} · ${name.sub}`
  // the open side is local +Z; you walk in looking the way `face` says
  return (
    <group position={[e.x, BASE, e.z]} rotation={[0, e.face + PI, 0]}>
      <Box s={[w, 1, 0.25]} p={[0, 0.5, -d / 2 + 0.125]} c={C.CONCRETE_WARM} />
      {[-1, 1].map((sx) => (
        <Box key={sx} s={[0.25, 1, d]} p={[sx * (w / 2 - 0.125), 0.5, 0]} c={C.CONCRETE_WARM} />
      ))}
      {/* the stairwell going down */}
      <Box s={[w - 0.5, 0.03, d - 0.4]} p={[0, 0.02, 0.15]} c={'#3A3A40'} grade={false} shadow={false} />
      {[0, 1, 2, 3, 4].map((k) => (
        <Box key={k} s={[w - 0.6, 0.03, 0.08]} p={[0, 0.04, d / 2 - 0.5 - k * 0.9]} c={UI.SAFFRON} grade={false} shadow={false} />
      ))}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Box key={`${sx}${sz}`} s={[0.18, h, 0.18]} p={[sx * (w / 2 - 0.15), h / 2, sz * (d / 2 - 0.15)]} c={C.GRILLE} metal={0.4} />))}
      <Box s={[w + 0.6, 0.25, d + 0.6]} p={[0, h + 0.12, 0]} c={PURPLE} rough={0.5} />
      <Box s={[w + 0.7, 0.08, d + 0.7]} p={[0, h - 0.02, 0]} c={C.WALL_WHITE} />
      <Sign p={[0, h + 0.75, d / 2 + 0.2]} w={w + 0.4} h={0.9} spec={{ ...name, bg: PURPLE, fg: '#FFFFFF' }} frame={C.WALL_WHITE} depth={0.1} />
    </group>
  )
}

// --- HAL's Tejas, at Minsk Square --------------------------------------------------------------

function Tejas() {
  const GREY = '#8F989E'
  const DARK = '#5E666C'
  return (
    <group position={[TEJAS.x, BASE, TEJAS.z]} rotation={[0, TEJAS.yaw, 0]}>
      <Box s={[3.2, 1.2, 3.2]} p={[0, 0.6, 0]} c={C.CONCRETE_AGED} />
      <Box s={[3.5, 0.2, 3.5]} p={[0, 1.3, 0]} c={C.WALL_WHITE} />
      <Cyl rt={0.2} h={1.6} p={[0, 2.2, 0]} c={DARK} metal={0.4} />
      <Sign p={[0, 0.7, 1.62]} w={2.8} h={0.8} spec={{ title: 'LCA TEJAS', kn: 'ತೇಜಸ್', sub: 'HAL · BUILT IN BENGALURU', bg: C.WALL_WHITE, fg: INK }} frame={C.WALL_WHITE} depth={0.04} />
      {/* the plane, nose up a little, pointing local +Z */}
      <group position={[0, 3.4, 0]} rotation={[-0.12, 0, 0]}>
        <Cyl rt={0.42} h={5.2} r={[PI / 2, 0, 0]} c={GREY} seg={12} />
        <Cyl rt={0.02} rb={0.42} h={1.4} r={[PI / 2, 0, 0]} p={[0, 0, 3.3]} c={GREY} seg={12} />
        <Cyl rt={0.32} rb={0.38} h={0.3} r={[PI / 2, 0, 0]} p={[0, 0, -2.75]} c={DARK} seg={12} />
        <Box s={[0.42, 0.32, 1.3]} p={[0, 0.42, 1.7]} c={'#2A3440'} rough={0.2} metal={0.3} />
        {/* the delta wing, point forward */}
        <Cyl rt={2.37} h={0.1} p={[0, -0.12, -0.5]} c={GREY} seg={3} />
        {/* the fin */}
        <Box s={[0.08, 1.1, 1.0]} p={[0, 0.85, -2.0]} r={[0.5, 0, 0]} c={GREY} />
        {/* wingtip missiles */}
        {[-1, 1].map((sx) => (
          <Cyl key={sx} rt={0.06} h={1.2} r={[PI / 2, 0, 0]} p={[sx * 2.0, -0.12, -1.1]} c={C.WALL_WHITE} seg={8} />
        ))}
      </group>
    </group>
  )
}

// --- the Mark Cubbon statue ---------------------------------------------------------------

function MarkCubbonStatue() {
  const B = '#5A5340'
  const bronze = { c: B, metal: 0.5, rough: 0.5 } as const
  return (
    <group position={[STATUE.x, BASE, STATUE.z]} rotation={[0, STATUE.face, 0]}>
      <Box s={[3, 0.4, 3]} p={[0, 0.2, 0]} c={GRANITE_DARK} />
      <Box s={[2.2, 2.2, 2.6]} p={[0, 1.5, 0]} c={GRANITE} />
      <Box s={[2.5, 0.3, 2.9]} p={[0, 2.75, 0]} c={GRANITE_DARK} />
      <Sign p={[0, 1.6, 1.31]} w={1.9} h={0.7} spec={{ title: 'SIR MARK CUBBON', kn: 'ಮಾರ್ಕ್ ಕಬ್ಬನ್', sub: 'ON HORSEBACK', bg: GRANITE, fg: INK }} frame={GRANITE_DARK} depth={0.04} />
      {/* rider on horseback */}
      <group position={[0, 2.9, 0]}>
        <Box s={[0.6, 0.7, 1.7]} p={[0, 1.15, 0]} {...bronze} />
        {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Box key={`${sx}${sz}`} s={[0.16, 0.8, 0.16]} p={[sx * 0.2, 0.4, sz * 0.65]} {...bronze} />))}
        <Box s={[0.3, 0.7, 0.35]} p={[0, 1.6, 0.85]} r={[0.5, 0, 0]} {...bronze} />
        <Box s={[0.25, 0.3, 0.55]} p={[0, 1.95, 1.05]} r={[0.3, 0, 0]} {...bronze} />
        <Box s={[0.1, 0.6, 0.12]} p={[0, 1.1, -0.9]} r={[-0.4, 0, 0]} {...bronze} />
        <Box s={[0.45, 0.7, 0.3]} p={[0, 1.85, 0]} {...bronze} />
        <Cyl rt={0.13} h={0.26} p={[0, 2.35, 0]} {...bronze} />
        <Cyl rt={0.22} h={0.06} p={[0, 2.5, 0]} {...bronze} />
      </group>
    </group>
  )
}

// --- State Central Library: the red library in the middle of the park -------------------

/** A gable seen from the front: a triangular prism, point up. */
function Gable({ p, w, h, d, c }: { p: [number, number, number]; w: number; h: number; d: number; c: string }) {
  // a 3-sided cylinder lying along Z; scale it so the triangle is w wide and h tall
  return (
    <group position={p} scale={[w / 1.732, h / 1.5, 1]}>
      <Cyl rt={1} h={d} r={[-Math.PI / 2, 0, 0]} p={[0, 0.5, 0]} c={c} seg={3} />
    </group>
  )
}

function Turret({ p, h }: { p: [number, number, number]; h: number }) {
  return (
    <group position={p}>
      <Cyl rt={1.05} h={h} p={[0, h / 2, 0]} c={LIB_RED} seg={8} />
      <Cyl rt={1.2} h={0.3} p={[0, h + 0.15, 0]} c={C.WALL_WHITE} seg={8} />
      <Cyl rt={0.04} rb={1.15} h={2.2} p={[0, h + 1.4, 0]} c={C.ROOF_TILE} seg={8} />
      {[0, 1, 2, 3].map((k) => (
        <Box key={k} s={[0.35, 1.1, 0.1]} p={[Math.sin((k * Math.PI) / 2) * 1.04, h - 1.6, Math.cos((k * Math.PI) / 2) * 1.04]} r={[0, (k * Math.PI) / 2, 0]} c={C.WALL_WHITE} />
      ))}
    </group>
  )
}

function StateLibrary() {
  const { x, z, w, d, porch } = LIBRARY
  const H = 8.4
  const winX = [-11.2, -8.4, -5.6, 5.6, 8.4, 11.2]
  return (
    <group position={[x, BASE, z]}>
      {/* plinth and the main hall */}
      <Box s={[w + 0.6, 0.6, d + 0.6]} p={[0, 0.3, 0]} c={C.CONCRETE_AGED} />
      <Box s={[w, H, d]} p={[0, H / 2 + 0.6, 0]} c={LIB_RED} />
      {/* white bands at the floor line and the cornice */}
      <Box s={[w + 0.2, 0.25, d + 0.2]} p={[0, 4.6, 0]} c={C.WALL_WHITE} />
      <Box s={[w + 0.4, 0.45, d + 0.4]} p={[0, H + 0.8, 0]} c={C.WALL_WHITE} />
      {/* hipped roof */}
      <Box s={[w - 1, 1.6, d - 1]} p={[0, H + 1.8, 0]} c={C.ROOF_TILE} rough={0.8} />
      {/* tall windows, two floors, front and back */}
      {[d / 2, -d / 2].map((fz) =>
        winX.map((wx) => (
          <group key={`${fz}${wx}`} rotation={[0, fz < 0 ? Math.PI : 0, 0]}>
            <Win p={[wx, 2.5, d / 2]} w={1.3} h={2.4} frame={C.WALL_WHITE} shade={false} />
            <Win p={[wx, 6.6, d / 2]} w={1.3} h={2.2} frame={C.WALL_WHITE} shade={false} />
            <Gable p={[wx, 7.75, d / 2 + 0.02]} w={1.5} h={0.7} d={0.12} c={C.WALL_WHITE} />
          </group>
        )),
      )}
      {/* the porch: a taller gabled bay with the door */}
      <group position={[0, 0, d / 2 + porch / 2]}>
        <Box s={[8, H + 1.2, porch]} p={[0, (H + 1.2) / 2 + 0.6, 0]} c={LIB_RED} />
        <Box s={[8.3, 0.3, porch + 0.3]} p={[0, H + 1.9, 0]} c={C.WALL_WHITE} />
        <Gable p={[0, H + 2.05, 0]} w={8.3} h={2.6} d={porch + 0.2} c={LIB_RED} />
        {[-3.6, 3.6].map((px) => (
          <Box key={px} s={[0.6, H + 1.2, 0.6]} p={[px, (H + 1.2) / 2 + 0.6, porch / 2]} c={C.WALL_WHITE} />
        ))}
        <Door p={[0, 0.6, porch / 2]} w={2} h={3.2} c={C.WOOD} frame={C.WALL_WHITE} />
        <Gable p={[0, 3.85, porch / 2 + 0.04]} w={2.6} h={1.1} d={0.14} c={C.WALL_WHITE} />
        <Win p={[0, 7, porch / 2]} w={2.2} h={2.4} frame={C.WALL_WHITE} shade={false} />
        <Sign
          p={[0, 5.1, porch / 2 + 0.1]}
          w={6.4}
          h={1.0}
          spec={{ title: 'STATE CENTRAL LIBRARY', kn: 'ರಾಜ್ಯ ಕೇಂದ್ರ ಗ್ರಂಥಾಲಯ', sub: 'SESHADRI IYER MEMORIAL HALL', bg: C.WALL_WHITE, fg: LIB_RED }}
          frame={C.WALL_WHITE}
        />
        {/* steps down to the forecourt */}
        {[0, 1, 2].map((k) => (
          <Box key={k} s={[6 - k * 0.6, 0.2, 0.5]} p={[0, 0.1 + k * 0.2, porch / 2 + 1.3 - k * 0.5]} c={C.KOTA} grade={false} />
        ))}
      </group>
      {/* four corner turrets */}
      {[
        [-w / 2, d / 2],
        [w / 2, d / 2],
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
      ].map(([tx, tz]) => (
        <Turret key={`${tx}${tz}`} p={[tx, 0.6, tz]} h={H + 1.6} />
      ))}
      {/* flower beds either side of the steps */}
      {[-5.2, 5.2].map((bx) => (
        <group key={bx} position={[bx, 0, d / 2 + porch + 1.4]}>
          <Box s={[2.4, 0.4, 1.2]} p={[0, 0.2, 0]} c={C.CONCRETE_WARM} />
          <Bush p={[-0.5, 0.55, 0]} s={0.6} seed={Math.round(bx * 13) + 900} flower={C.BOUGAIN} />
          <Bush p={[0.6, 0.55, 0]} s={0.55} seed={Math.round(bx * 13) + 901} flower={UI.SAFFRON} />
        </group>
      ))}
    </group>
  )
}

// --- the Children's Library -------------------------------------------------------------

function ChildrensLibrary() {
  const { x, z, w, d } = CHILDRENS
  const H = 4.6
  return (
    <group position={[x, BASE, z]}>
      <Box s={[w, H, d]} p={[0, H / 2, 0]} c={C.WALL_BUTTER} />
      <Box s={[w + 0.1, 1.0, d + 0.1]} p={[0, 0.5, 0]} c={LIB_RED} />
      <Box s={[w + 0.5, 0.3, d + 0.5]} p={[0, H + 0.15, 0]} c={C.WALL_WHITE} />
      <Gable p={[0, H + 0.3, 0]} w={w + 0.4} h={2.4} d={d + 0.4} c={C.ROOF_TILE} />
      {[-4.4, -2.2, 2.2, 4.4].map((wx) => (
        <Win key={wx} p={[wx, 2.2, d / 2]} w={1.4} h={1.8} frame={C.WALL_WHITE} shade={false} />
      ))}
      <Door p={[0, 0, d / 2]} w={1.4} h={2.4} c={UI.SAFFRON} frame={C.WALL_WHITE} />
      <Sign
        p={[0, H - 0.75, d / 2 + 0.1]}
        w={5.6}
        h={0.9}
        spec={{ title: 'CHILDREN’S LIBRARY', kn: 'ಮಕ್ಕಳ ಗ್ರಂಥಾಲಯ', sub: 'INDIRA PRIYADARSHINI STATE CHILDREN’S LIBRARY', bg: C.BMTC_BLUE, fg: C.WALL_BUTTER }}
        frame={C.WALL_WHITE}
      />
      <Pot p={[-1.6, 0, d / 2 + 0.6]} s={1.1} />
      <Pot p={[1.6, 0, d / 2 + 0.6]} s={1.1} />
    </group>
  )
}

// --- book stalls --------------------------------------------------------------------------

function BookStall(s: (typeof STALLS)[number]) {
  const { w, d } = STALL
  const H = 2.6
  const r = rng(s.seed)
  const spines = ['#E8552E', '#2E6FB7', '#F2C230', '#2E8B4E', '#F3EDE1', '#E59AA6', '#2B2F45', '#C8643C']
  const books: { x: number; y: number; h: number; c: string }[] = []
  for (const y of [0.95, 1.55, 2.1])
    for (let bx = -w / 2 + 0.45; bx < w / 2 - 0.45; bx += 0.16 + r() * 0.05) books.push({ x: bx, y, h: 0.32 + r() * 0.12, c: spines[Math.floor(r() * spines.length)] })
  return (
    // local +Z faces the avenue (−Z world), so rotate π
    <group position={[s.x, BASE, STALL_Z]} rotation={[0, Math.PI, 0]}>
      <Box s={[w, H, d]} p={[0, H / 2, -0.2]} c={s.wall} />
      <Box s={[w + 0.3, 0.16, d + 0.5]} p={[0, H + 0.08, 0]} c={C.WALL_WHITE} />
      {/* open front with shelves of books */}
      <Box s={[w - 0.6, H - 0.6, 0.2]} p={[0, H / 2, d / 2 - 0.25]} c={C.INTERIOR} grade={false} />
      {[0.8, 1.4, 1.95].map((y) => (
        <Box key={y} s={[w - 0.7, 0.06, 0.5]} p={[0, y, d / 2 - 0.05]} c={C.WOOD} />
      ))}
      {books.map((b, i) => (
        <Box key={i} s={[0.12, b.h, 0.36]} p={[b.x, b.y - 0.15 + b.h / 2, d / 2 - 0.02]} c={b.c} rough={0.7} grade={false} shadow={false} />
      ))}
      {/* a trestle table of books out front */}
      <Box s={[w - 1, 0.08, 0.9]} p={[0, 0.8, d / 2 + 0.7]} c={C.WOOD} />
      {[-1, 1].map((k) => (
        <Box key={k} s={[0.08, 0.76, 0.8]} p={[k * (w / 2 - 0.7), 0.38, d / 2 + 0.7]} c={C.GRILLE} metal={0.3} />
      ))}
      {[-1.4, -0.7, 0, 0.7, 1.4].map((tx, i) => (
        <Box key={tx} s={[0.5, 0.12 + (i % 2) * 0.06, 0.36]} p={[tx, 0.9 + (i % 2) * 0.03, d / 2 + 0.7]} c={spines[(i * 3 + s.seed) % spines.length]} grade={false} />
      ))}
      <Awning p={[0, H - 0.1, d / 2]} w={w + 0.2} depth={1.4} a={s.a} b={s.b} />
      <Sign p={[0, H + 0.75, d / 2 - 0.1]} w={w - 0.2} h={1.0} spec={{ title: s.title, kn: s.kn, sub: s.sub, bg: s.wall, fg: C.WALL_BUTTER }} frame={C.WALL_WHITE} />
    </group>
  )
}

// --- the bandstand ----------------------------------------------------------------------

function Bandstand() {
  const { x, z, r } = BANDSTAND
  const cols = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4 + Math.PI / 8)
  return (
    <group position={[x, BASE, z]}>
      <Cyl rt={r} h={0.7} p={[0, 0.35, 0]} c={C.CONCRETE_WARM} seg={8} />
      <Cyl rt={r + 0.15} h={0.12} p={[0, 0.76, 0]} c={C.WALL_WHITE} seg={8} />
      {cols.map((a) => (
        <Cyl key={a} rt={0.16} h={3.4} p={[Math.sin(a) * (r - 0.5), 2.4, Math.cos(a) * (r - 0.5)]} c={C.WALL_WHITE} seg={10} />
      ))}
      {/* green fretwork band and the eight-sided roof */}
      <Cyl rt={r - 0.2} h={0.5} p={[0, 4.3, 0]} c={C.RAIL_GREEN} seg={8} />
      <Cyl rt={0.3} rb={r + 0.4} h={2.2} p={[0, 5.65, 0]} c={C.RAIL_GREEN} seg={8} rough={0.6} />
      <Cyl rt={0.05} rb={0.22} h={1.2} p={[0, 7.3, 0]} c={UI.SAFFRON} seg={8} metal={0.5} />
      {/* a music stand and a stack of books on the stage */}
      <Cyl rt={0.03} h={1.1} p={[0.8, 1.35, 0.6]} c={C.GRILLE} metal={0.5} />
      <Box s={[0.5, 0.35, 0.04]} p={[0.8, 1.9, 0.6]} r={[-0.5, 0, 0]} c={C.GRILLE} />
      <Box s={[0.6, 0.3, 0.4]} p={[-0.9, 0.97, -0.4]} c={'#E8552E'} grade={false} />
      <Box s={[0.5, 0.12, 0.36]} p={[-0.9, 1.18, -0.4]} c={'#2E6FB7'} grade={false} />
    </group>
  )
}

// --- the reading lawn -------------------------------------------------------------------

function ReadingLawn() {
  return (
    <>
      {MATS.map(([mx, mz, rot, c]) => (
        <group key={`${mx}${mz}`} position={[mx, BASE + 0.08, mz]} rotation={[0, rot, 0]}>
          <Box s={[1.9, 0.04, 1.2]} c={c} rough={0.95} grade={false} shadow={false} />
          <Box s={[1.9, 0.045, 0.12]} p={[0, 0.002, -0.4]} c={C.WALL_WHITE} rough={0.95} grade={false} shadow={false} />
          <Box s={[0.32, 0.06, 0.24]} p={[0.5, 0.05, 0.2]} c={INK} grade={false} />
        </group>
      ))}
      <group position={[READ_BOARD.x, BASE, READ_BOARD.z]} rotation={[0, READ_BOARD.rot + Math.PI, 0]}>
        {[-0.75, 0.75].map((px) => (
          <Box key={px} s={[0.12, 1.9, 0.12]} p={[px, 0.95, 0]} c={C.WOOD} />
        ))}
        <Sign p={[0, 1.45, 0.08]} w={1.6} h={1.0} spec={{ title: 'READ HERE', kn: 'ಓದಿ', sub: 'BRING A BOOK · SIT ANYWHERE', bg: '#2F4A3A', fg: UI.CREAM }} frame={C.WOOD} depth={0.05} />
      </group>
      <Bush p={[READING_LAWN.x0 + 0.8, BASE + 0.2, READING_LAWN.z0 + 0.8]} s={1.0} seed={951} flower={C.BOUGAIN} />
      <Bush p={[READING_LAWN.x0 + 0.8, BASE + 0.2, READING_LAWN.z1 - 0.8]} s={0.9} seed={952} />
      <Bush p={[READING_LAWN.x1 - 0.8, BASE + 0.2, READING_LAWN.z1 - 0.8]} s={0.9} seed={953} flower={UI.SAFFRON} />
    </>
  )
}

// --- the bamboo grove -------------------------------------------------------------------

function BambooClump({ x, z, rad, seed }: { x: number; z: number; rad: number; seed: number }) {
  const r = rng(seed)
  const canes = Array.from({ length: 11 }, () => {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * rad
    return { x: Math.sin(a) * d, z: Math.cos(a) * d, h: 6 + r() * 3.5, lean: (r() - 0.5) * 0.18, yaw: r() * Math.PI * 2 }
  })
  return (
    <group position={[x, BASE, z]}>
      {canes.map((c, i) => (
        <group key={i} position={[c.x, 0, c.z]} rotation={[c.lean, c.yaw, 0]}>
          <Cyl rt={0.07} rb={0.09} h={c.h} p={[0, c.h / 2, 0]} c={i % 3 ? '#7E9A3E' : '#9AAE4C'} seg={6} rough={0.5} />
          <Bush p={[0, c.h - 0.4, 0]} s={0.7} seed={seed * 13 + i} />
        </group>
      ))}
    </group>
  )
}

export function CubbonWorld() {
  return (
    <>
      <TracedGround />
      <TracedBuildings />
      {/* everything in here is drawn on flat ground and laid onto the real slopes as it merges (terrain.ts) */}
      <StaticMerge ground={heightAt}>
        <Forecourts />
        <TracedThings />
        <CourtSign {...HC_SIGN} />
        <VidhanaSoudha />
        {ENTRANCES.map((e, i) => (
          <MetroEntrance key={i} e={e} />
        ))}
        <Tejas />
        <MarkCubbonStatue />
        <StateLibrary />
        <ChildrensLibrary />
        {STALLS.map((s) => (
          <BookStall key={s.seed} {...s} />
        ))}
        <Bandstand />
        <ReadingLawn />
        {BAMBOO.map(([x, z, rad], i) => (
          <BambooClump key={i} x={x} z={z} rad={rad} seed={811 + i} />
        ))}
        {BENCHES.map((b, i) => (
          <Bench key={i} p={b.p} rot={b.rot} />
        ))}
        {CUBBON_TREES.map((t) =>
          t.kind === 'rain' ? (
            <RainTree key={t.seed} p={[t.x, BASE, t.z]} s={t.s} seed={t.seed} detail={t.mapped ? 4 : 3} />
          ) : t.kind === 'gulmohar' ? (
            <Gulmohar key={t.seed} p={[t.x, BASE + 0.05, t.z]} s={t.s} seed={t.seed} />
          ) : t.kind === 'palm' ? (
            <Palm key={t.seed} x={t.x} z={t.z} seed={t.seed} />
          ) : (
            <Pine key={t.seed} x={t.x} z={t.z} />
          ),
        )}
        <Background seed={157} metro={null} spread={2.6} clear={168} />
      </StaticMerge>
      <group position={[0, heightAt(CUBBON_PORTAL.x, CUBBON_PORTAL.z), 0]}>
        <Portal pose={CUBBON_PORTAL} />
      </group>
      <CubbonLife />
    </>
  )
}
