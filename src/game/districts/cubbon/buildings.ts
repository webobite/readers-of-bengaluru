import * as THREE from 'three'
import { C } from '@/lib/palette'
import { centroid, inRing, minRect, type TracedArea, type TracedPoint, type XZ } from './map'
import type { BuildingTags } from './trace'

// How each traced building is drawn: its height, its roof, its colours and what kind of front it
// has, from the OpenStreetMap tags where the map has them (src/data/cubbon-osm.json).
//
// His data rule: "real data, no backfill data ... for any kind of data that is not available ...
// keep the note". So every value below says where it came from: `map` when OpenStreetMap has it,
// `name` when it is read from the building's own mapped name (a "Masjid" is a mosque), and
// `default` when the map has nothing and the game uses a stated default. docs/cubbon-buildings.md
// lists the defaults and how many buildings use each; cubbon-buildings.test.ts keeps the counts honest.
//
// THE SCALE. Positions and footprints are at 1:6 (map.ts). Heights are drawn true to a reader
// (1.75 m) up to 15 real metres, about four storeys, the same storey height as the game's other
// districts; above that each real metre draws as 0.4 m, so a 60 m tower on a 1:6 footprint still
// reads as a tower and not as a needle. The map's numbers stay as they are: only the drawing scales.

export type Source = 'map' | 'name' | 'default'

/** Real metres per storey, where the map gives storeys but no height (OpenStreetMap's usual reckoning). */
export const STOREY_M = 3.2
/** Up to this many real metres a building is drawn at true height next to a reader... */
export const TRUE_UP_TO = 15
/** ...and above it, each real metre draws as this much. */
export const ABOVE = 0.4

/** Real metres → drawn game metres. */
export const drawn = (m: number) => (m <= TRUE_UP_TO ? m : TRUE_UP_TO + (m - TRUE_UP_TO) * ABOVE)

/**
 * Storeys for a building the map gives neither a height nor storeys for, by its kind. A stated
 * default, not data: in Cubbon Park's streets most of these are 2 to 5 storey RCC buildings.
 */
export const DEFAULT_LEVELS: Record<string, number> = {
  house: 2,
  detached: 2,
  residential: 3,
  terrace: 2,
  apartments: 5,
  commercial: 4,
  retail: 2,
  hotel: 5,
  office: 5,
  school: 3,
  college: 3,
  university: 3,
  hospital: 4,
  government: 3,
  public: 3,
  civic: 3,
  train_station: 1,
  temple: 1,
  mosque: 2,
  church: 2,
  chapel: 1,
  cathedral: 3,
  shrine: 1,
  shed: 1,
  service: 1,
  garage: 1,
  kiosk: 1,
  construction: 3,
  roof: 1,
}
/** A place of worship known from its name or a point inside it, where the building itself is only "yes". */
const WORSHIP_LEVELS: Partial<Record<string, number>> = { temple: 1, mantapa: 1, dargah: 1, mosque: 2, church: 2, agiary: 2, worship: 1 }
/** Every other kind ("yes" and the rest). */
export const FALLBACK_LEVELS = 3

export type Facade =
  | 'plain' // windows on every storey
  | 'house'
  | 'apartments' // balconies
  | 'shops' // shopfronts on the ground floor
  | 'office'
  | 'glass' // a tall glass tower
  | 'institution' // a school, college or hospital: long rows of big windows
  | 'heritage'
  | 'granite'
  | 'court'
  | 'temple'
  | 'mantapa' // an open pillared hall
  | 'mosque'
  | 'dargah'
  | 'church'
  | 'agiary' // a Parsi fire temple
  | 'worship' // a place of worship whose religion the map doesn't give
  | 'bare' // a shed, a service block, a building under construction: no windows
  | 'shelter' // a roof on posts

export type Roof = 'flat' | 'gabled' | 'hipped' | 'pyramidal' | 'skillion' | 'dome' | 'onion'
export type Religion = 'hindu' | 'muslim' | 'christian' | 'zoroastrian' | 'other'

export type Look = {
  facade: Facade
  /** Height of the walls and of the roof above them, and where the building starts above the ground (a part on stilts), in game metres. */
  wallH: number
  roofH: number
  minH: number
  storeys: number
  roof: Roof
  /** The roof's ridge or slope direction, radians from north, clockwise (OpenStreetMap's convention); undefined: along the long side. */
  roofDir?: number
  wall: string
  trim: string
  roofColour: string
  /** A shop sign or a temple's stripe: the one accent a building may have (design.md 3.2). */
  accent?: string
  religion?: Religion
  /** A gallery inside: its name goes on a board over a gallery front. */
  gallery?: string
  /** A mosque's minarets: four where its mapped name is a Charminar ("four minarets"), else two (a stated default). */
  minarets?: number
  /** Where each value came from. */
  src: { height: Source; roof: Source; colour: Source; kind: Source }
}

// --- colours: the map's colour, snapped to the game's palette (design.md: never a colour outside it) ---

const WALLS: string[] = [C.WALL_WHITE, C.WALL_BUTTER, C.WALL_MINT, C.WALL_POWDER, C.WALL_SALMON, C.WALL_PINK, C.CONCRETE_WARM, C.KOTA, C.PAVER]
const SNAP = [...WALLS, C.CONCRETE_AGED, C.TERRACOTTA, C.ROOF_TILE, C.GLASS, C.STEEL, C.WOOD, C.RAIL_GREEN, C.GRILLE, C.SIGN_RED, C.BMTC_BLUE, C.AUTO_YELLOW]
const col = new THREE.Color()
const tmp = new THREE.Color()
/** An OpenStreetMap colour (a name or #hex) → the nearest palette colour, or undefined if it isn't a colour. */
export function snapColour(v: string | undefined, choices: readonly string[] = SNAP) {
  if (!v) return undefined
  const s = v.trim().toLowerCase().replace(/\s+/g, '')
  try {
    const ok = /^#?[0-9a-f]{3}([0-9a-f]{3})?$/.test(s) ? col.set(s.startsWith('#') ? s : `#${s}`) : s in THREE.Color.NAMES ? col.setColorName(s) : null
    if (!ok) return undefined
  } catch {
    return undefined
  }
  let best = choices[0]
  let bd = Infinity
  for (const c of choices) {
    tmp.set(c)
    const d = (tmp.r - col.r) ** 2 + (tmp.g - col.g) ** 2 + (tmp.b - col.b) ** 2
    if (d < bd) [best, bd] = [c, d]
  }
  return best
}

const MATERIAL_WALL: Record<string, string> = {
  brick: C.TERRACOTTA,
  stone: C.CONCRETE_AGED,
  granite: C.CONCRETE_AGED,
  sandstone: C.WALL_BUTTER,
  concrete: C.CONCRETE_WARM,
  plaster: C.WALL_WHITE,
  cement_block: C.CONCRETE_WARM,
  metal: C.STEEL,
  wood: C.WOOD,
  glass: C.GLASS,
}
const MATERIAL_ROOF: Record<string, string> = {
  roof_tiles: C.ROOF_TILE,
  tile: C.ROOF_TILE,
  concrete: C.CONCRETE_AGED,
  metal: C.STEEL,
  tin: C.STEEL,
  glass: C.GLASS,
  stone: C.CONCRETE_AGED,
  copper: C.RAIL_GREEN,
  slate: C.GRILLE,
}
const SIGNS = [C.SIGN_RED, C.AUTO_YELLOW, C.BMTC_BLUE, C.AUTO_GREEN, C.TERRACOTTA]
const hash = (n: number) => {
  let h = n | 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}
const pick = <T,>(list: readonly T[], id: number) => list[hash(id) % list.length]

// --- numbers from tags ---------------------------------------------------------------------------

/** "25", "25 m", "25.5m" → 25.5; "82'" (feet) → metres. Anything else: undefined. */
export function metres(v: string | undefined) {
  if (!v) return undefined
  const s = v.trim().toLowerCase()
  const ft = /^(\d+(?:\.\d+)?)\s*(?:ft|')$/.exec(s)
  if (ft) return Number(ft[1]) * 0.3048
  const m = /^(\d+(?:\.\d+)?)\s*(?:m)?$/.exec(s)
  return m ? Number(m[1]) : undefined
}
const count = (v: string | undefined) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}
/** OpenStreetMap's direction: degrees or a compass point, clockwise from north. */
function direction(v: string | undefined) {
  if (!v) return undefined
  const pts = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  const i = pts.indexOf(v.trim().toUpperCase())
  const deg = i >= 0 ? i * 22.5 : Number(v)
  return Number.isFinite(deg) ? (deg * Math.PI) / 180 : undefined
}
const ROOFS: Record<string, Roof> = {
  flat: 'flat',
  gabled: 'gabled',
  hipped: 'hipped',
  'half-hipped': 'hipped',
  side_hipped: 'hipped',
  mansard: 'hipped',
  gambrel: 'gabled',
  saltbox: 'gabled',
  pyramidal: 'pyramidal',
  skillion: 'skillion',
  lean_to: 'skillion',
  dome: 'dome',
  round: 'dome',
  onion: 'onion',
}

// --- what kind of building ------------------------------------------------------------------------

const GRANITE_NAMES = /soudha|secretariat|revenue|court|office|government/i

/** A place of worship's religion: the map's religion tag, else its kind of building, else its mapped name. */
export function religionOf(kind: string, name: string | undefined, religion: string | undefined): { r: Religion; src: Source } | undefined {
  const r = religion?.toLowerCase()
  if (r) return { r: r === 'hindu' || r === 'jain' ? 'hindu' : r === 'muslim' ? 'muslim' : r === 'christian' ? 'christian' : r === 'zoroastrian' ? 'zoroastrian' : 'other', src: 'map' }
  if (kind === 'mosque') return { r: 'muslim', src: 'map' }
  if (kind === 'church' || kind === 'cathedral' || kind === 'chapel') return { r: 'christian', src: 'map' }
  const n = name ?? ''
  if (/fire temple|agiary|atash/i.test(n)) return { r: 'zoroastrian', src: 'name' }
  if (/masjid|mosque|dargah|idgah/i.test(n)) return { r: 'muslim', src: 'name' }
  if (/church|cathedral|chapel/i.test(n)) return { r: 'christian', src: 'name' }
  if (/temple|mandir|devasthana|gudi|mantapa|swamy|swami/i.test(n)) return { r: 'hindu', src: 'name' }
  if (kind === 'temple') return { r: 'hindu', src: 'map' }
  return undefined
}

/** What sits inside a building and changes how it is drawn: a temple, a mosque, a gallery. */
export type Inside = { worship?: TracedPoint[]; gallery?: TracedPoint[] }

export function lookOf(b: TracedArea, inside: Inside = {}): Look {
  const t: BuildingTags = b.tags ?? {}
  const kind = b.kind
  const tall = (b.levels ?? 0) >= 8 || (metres(t.height) ?? 0) >= 25

  // --- religion and kind
  // a temple or mosque mapped as a point inside an outline is that building, unless the building has a
  // name of its own that isn't a place of worship (Fern House has a "Temple Ruins" point inside it)
  if (b.name && !/temple|mandir|gudi|mantapa|masjid|mosque|dargah|church|chapel|cathedral|agiary/i.test(b.name)) inside = { ...inside, worship: [] }
  const worshipHere = t.amenity === 'place_of_worship' || ['temple', 'mosque', 'church', 'cathedral', 'chapel', 'shrine'].includes(kind) || (inside.worship?.length ?? 0) > 0
  let rel: { r: Religion; src: Source } | undefined
  if (worshipHere) {
    rel = religionOf(kind, b.name, t.religion)
    for (const p of inside.worship ?? []) rel ??= religionOf('yes', p.name, p.religion)
  }
  let facade: Facade
  let kindSrc: Source = 'map'
  if (rel) {
    const small = minRect(b.ring).short < 2.6
    const named = `${b.name ?? ''} ${(inside.worship ?? []).map((p) => p.name ?? '').join(' ')}`
    facade =
      rel.r === 'hindu'
        ? /mantapa|mandapa/i.test(named)
          ? 'mantapa'
          : 'temple'
        : rel.r === 'muslim'
          ? /dargah/i.test(named) || small
            ? 'dargah'
            : 'mosque'
          : rel.r === 'christian'
            ? 'church'
            : rel.r === 'zoroastrian'
              ? 'agiary'
              : 'worship'
    kindSrc = rel.src
  } else if (worshipHere) facade = 'worship'
  else if (kind === 'roof' || kind === 'carport') facade = 'shelter'
  else if (['construction', 'shed', 'service', 'garage', 'garages', 'industrial', 'warehouse', 'hut', 'kiosk', 'transformer_tower'].includes(kind)) facade = 'bare'
  else if (b.name && GRANITE_NAMES.test(b.name)) facade = 'granite'
  else if (['house', 'detached', 'semidetached_house', 'terrace', 'bungalow'].includes(kind)) facade = 'house'
  else if (['apartments', 'residential', 'dormitory'].includes(kind) || (kind === 'hotel' && !tall)) facade = 'apartments'
  else if (tall && ['commercial', 'office', 'hotel', 'yes', 'retail'].includes(kind)) facade = 'glass'
  else if (['commercial', 'retail', 'shop', 'supermarket'].includes(kind) || ['restaurant', 'cafe', 'bank', 'fast_food', 'pharmacy'].includes(t.amenity ?? '')) facade = 'shops'
  else if (kind === 'office') facade = 'office'
  else if (['school', 'college', 'university', 'hospital', 'kindergarten'].includes(kind)) facade = 'institution'
  else if (['public', 'government', 'civic', 'museum'].includes(kind) || t.amenity === 'courthouse' || t.amenity === 'library') facade = 'heritage'
  else {
    facade = 'plain'
    kindSrc = 'default'
  }
  const religion = rel?.r

  // --- height
  const h = metres(t.height)
  const minM = metres(t.min_height) ?? (count(t['building:min_level']) ?? 0) * STOREY_M
  const levels = b.levels ?? count(t['building:levels'])
  let realH: number
  let heightSrc: Source = 'map'
  if (h && h > 0) realH = h
  else if (levels && levels > 0) realH = levels * STOREY_M + (count(t['roof:levels']) ?? 0) * STOREY_M
  else {
    realH = (WORSHIP_LEVELS[facade] ?? DEFAULT_LEVELS[kind] ?? FALLBACK_LEVELS) * STOREY_M
    heightSrc = 'default'
  }
  // a church's nave and a mosque's prayer hall stand a storey taller than their storey count
  if (heightSrc === 'default' && (facade === 'church' || facade === 'mosque')) realH += STOREY_M

  // --- roof
  const r = minRect(b.ring)
  let roof: Roof = ROOFS[t['roof:shape'] ?? ''] ?? 'flat'
  let roofSrc: Source = t['roof:shape'] && ROOFS[t['roof:shape']] ? 'map' : 'default'
  if (roofSrc === 'default' && facade === 'church') roof = 'gabled' // a church's nave: a pitched roof, by default
  if (roofSrc === 'default' && facade === 'shelter') roof = 'flat'
  const roofM = metres(t['roof:height']) ?? (count(t['roof:levels']) ? count(t['roof:levels'])! * STOREY_M : undefined)
  let roofH = 0
  if (roof !== 'flat') {
    // the roof's own height (it is part of the building's height); else a default pitch from the footprint
    const pitched = roofM !== undefined ? drawn(realH) - drawn(Math.max(0, realH - roofM)) : Math.min(4, r.short * (roof === 'dome' || roof === 'onion' ? 0.5 : 0.45))
    roofH = Math.max(0.6, pitched)
  }
  const total = drawn(realH)
  const minH = drawn(minM)
  const wallH = Math.max(1.2, total - minH - (roofM !== undefined ? roofH : 0))
  const storeys = Math.max(1, Math.round(levels && levels > 0 ? levels : wallH / (STOREY_M * 0.95)))

  // --- colours
  let colourSrc: Source = 'map'
  const mapWall = snapColour(t['building:colour'], WALLS.concat([C.CONCRETE_AGED, C.TERRACOTTA, C.GLASS, C.RAIL_GREEN, C.WOOD])) ?? MATERIAL_WALL[t['building:material'] ?? '']
  const mapRoof = snapColour(t['roof:colour']) ?? MATERIAL_ROOF[t['roof:material'] ?? '']
  let wall: string
  let trim: string = C.WALL_WHITE
  let accent: string | undefined
  const byFacade: Record<Facade, () => string> = {
    plain: () => pick(WALLS, b.id),
    house: () => pick([C.WALL_MINT, C.WALL_BUTTER, C.WALL_POWDER, C.WALL_SALMON, C.WALL_PINK, C.WALL_WHITE], b.id),
    apartments: () => pick([C.WALL_BUTTER, C.WALL_WHITE, C.WALL_SALMON, C.CONCRETE_WARM, C.WALL_POWDER, C.KOTA], b.id),
    shops: () => pick([C.WALL_WHITE, C.CONCRETE_WARM, C.WALL_BUTTER, C.KOTA, C.PAVER], b.id),
    office: () => pick([C.CONCRETE_WARM, C.WALL_WHITE, C.KOTA], b.id),
    glass: () => C.GLASS,
    institution: () => pick([C.WALL_BUTTER, C.CONCRETE_WARM, C.WALL_WHITE], b.id),
    heritage: () => '#DCC496',
    granite: () => '#CFC6B4',
    court: () => '#A63A2B',
    temple: () => C.WALL_WHITE,
    mantapa: () => C.CONCRETE_AGED,
    mosque: () => C.WALL_WHITE,
    dargah: () => C.WALL_WHITE,
    church: () => C.WALL_WHITE,
    agiary: () => '#DCC496',
    worship: () => C.WALL_WHITE,
    bare: () => C.CONCRETE_AGED,
    shelter: () => '#8E8A84',
  }
  if (mapWall) wall = mapWall
  else {
    wall = byFacade[facade]()
    colourSrc = 'default'
  }
  if (facade === 'heritage' || facade === 'agiary') trim = '#F1E9D8'
  if (facade === 'granite') trim = '#B3A993'
  if ((facade as Facade) === 'court') trim = '#D9A441'
  if (facade === 'glass') trim = C.STEEL
  if (facade === 'bare') trim = C.CONCRETE_WARM
  if (facade === 'shops') accent = pick(SIGNS, b.id >>> 3)
  if (facade === 'temple' || facade === 'mantapa') accent = C.TERRACOTTA // the red-ochre and white stripes of a South Indian temple
  if (facade === 'mosque' || facade === 'dargah') accent = C.RAIL_GREEN
  const roofColour =
    mapRoof ??
    (facade === 'glass'
      ? C.STEEL
      : roof === 'dome' || roof === 'onion'
        ? facade === 'mosque' || facade === 'dargah'
          ? C.RAIL_GREEN
          : C.WALL_WHITE
        : roof === 'flat'
          ? (facade as Facade) === 'court'
            ? '#8C3324'
            : facade === 'shelter'
              ? '#7B776F'
              : C.CONCRETE_AGED
          : facade === 'church'
            ? C.GRILLE
            : C.ROOF_TILE)

  const gallery = inside.gallery?.find((p) => p.name)?.name ?? (t.tourism === 'gallery' ? b.name : undefined)
  return {
    facade,
    wallH,
    roofH,
    minH,
    storeys,
    roof,
    ...(direction(t['roof:direction']) !== undefined ? { roofDir: direction(t['roof:direction']) } : {}),
    wall,
    trim,
    roofColour,
    ...(accent ? { accent } : {}),
    ...(religion ? { religion } : {}),
    ...(gallery ? { gallery } : {}),
    ...(facade === 'mosque' ? { minarets: /charminar/i.test(`${b.name ?? ''} ${(inside.worship ?? []).map((p) => p.name ?? '').join(' ')}`) ? 4 : 2 } : {}),
    src: { height: heightSrc, roof: roofSrc, colour: colourSrc, kind: kindSrc },
  }
}

/** Points (temples, galleries) that stand inside an outline. */
export function insideOf(ring: XZ[], points: TracedPoint[]): Inside {
  const here = points.filter((p) => inRing(p.x, p.z, ring))
  return {
    worship: here.filter((p) => p.kind === 'place_of_worship'),
    gallery: here.filter((p) => p.kind === 'gallery'),
  }
}

/** A worship area the map draws with no building in it: small enough to be the building itself. */
export function worshipAreaIsBuilding(a: TracedArea, buildings: TracedArea[]) {
  if (a.kind !== 'amenity:place_of_worship') return false
  const [cx, cz] = centroid(a.ring)
  if (buildings.some((b) => inRing(cx, cz, b.ring) || b.ring.some(([x, z]) => inRing(x, z, a.ring)))) return false
  const r = minRect(a.ring)
  return r.long * r.short < 60 && !!religionOf('yes', a.name, a.tags?.religion)
}
