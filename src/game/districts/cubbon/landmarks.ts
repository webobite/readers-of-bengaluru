import raw from '@/data/cubbon-osm.json'
import { type OsmTrace } from './trace'
import { addPad } from './terrain'
import { LIMIT, TRACED, centroid, minRect, nearestRoad, type TracedArea, type XZ } from './map'

// Cubbon Park's named landmarks, statues and sights, modelled one by one (Landmarks.tsx draws them).
//
// Where each one stands, its outline and which way it turns all come from the OpenStreetMap trace
// (data © OpenStreetMap contributors, ODbL), found by the map's own ids. How each one LOOKS comes
// from public descriptions; every look below says where it came from:
//   SOURCE  what a cited page says (the page is named)
//   APPROX  from public photos and general knowledge, not checked against a cited page, so it may
//           differ in detail (a colour, a pose, how many floodlights). Kept as a note, never as a fact.
// Heights follow the rest of the traced city: about 1.3 game metres a storey on a 2.2 m base.

const PI = Math.PI
export const storeys = (n: number) => 2.2 + n * 1.3

// --- the landmark buildings ------------------------------------------------------------------------

export type LandmarkKind = 'museum' | 'gallery' | 'vitm' | 'aquarium' | 'vikasa' | 'gpo' | 'cathedral' | 'tower' | 'cricket' | 'athletics' | 'indoor'

type Spec = { id: number; kind: LandmarkKind; label: string; h: number; look: string; tower?: 'spire' | 'crown' | 'dome' }

const SPECS: Spec[] = [
  {
    id: 52032468,
    kind: 'museum',
    label: 'KARNATAKA GOVERNMENT MUSEUM',
    h: storeys(2) + 1.4,
    look: 'SOURCE Wikipedia, Government Museum, Bangalore: neoclassical (1877), two floors, Corinthian columns, circular arches, porticos either side, sloping eaves and parapet. APPROX: the deep red paint with white trim.',
  },
  {
    id: 52032474,
    kind: 'gallery',
    label: 'VENKATAPPA ART GALLERY',
    h: storeys(2) + 0.6,
    look: 'SOURCE Wikipedia, Government Museum, Bangalore: the gallery flanks the museum. APPROX: a plain two-storey block in the museum compound’s red, with a deep entrance canopy.',
  },
  {
    id: 52032475,
    kind: 'vitm',
    label: 'VISVESVARAYA INDUSTRIAL & TECHNOLOGICAL MUSEUM',
    h: storeys(7),
    look: 'OSM: 7 levels. APPROX: a cream modernist block with tall fins down the front, a glass entrance and the name across the top.',
  },
  {
    id: 52059214,
    kind: 'aquarium',
    label: 'BANGALORE AQUARIUM',
    h: storeys(3),
    look: 'SOURCE Wikipedia, Bengaluru Aquarium: an octagonal, three-storied building. APPROX: the colours and the wave band.',
  },
  {
    id: 3366845,
    kind: 'vikasa',
    label: 'VIKASA SOUDHA',
    h: storeys(8),
    look: 'SOURCE Wikipedia, Vikasa Soudha: Neo-Dravidian, eight floors, a strong resemblance to Vidhana Soudha. APPROX: the granite, the portico and the domes are drawn in Vidhana Soudha’s style.',
  },
  {
    id: 52058543,
    kind: 'gpo',
    label: 'BANGALORE GENERAL POST OFFICE',
    h: storeys(6),
    look: 'OSM: 6 levels. APPROX: grey granite with a raised middle bay, a cupola on top and the India Post red at the door.',
  },
  {
    id: 208745480,
    kind: 'cathedral',
    label: "ST MARK'S CATHEDRAL",
    h: storeys(3),
    look: 'SOURCE Wikipedia, St. Mark’s Cathedral: English Baroque, modelled on St Paul’s Cathedral in London, with a dome, a semi-circular chancel and Roman arches. APPROX: the cream walls and the grey dome.',
  },
  { id: 373431282, kind: 'tower', label: 'UB CITY · CONCORDE', h: storeys(20), tower: 'spire', look: 'OSM: 20 levels. APPROX: granite and blue glass, a stepped crown with a spire.' },
  { id: 1125334910, kind: 'tower', label: 'UB CITY · CANBERRA', h: storeys(18), tower: 'crown', look: 'OSM: 18 levels. APPROX: granite and blue glass, a stepped crown.' },
  { id: 364528078, kind: 'tower', label: 'UB CITY · COMET', h: storeys(11), tower: 'dome', look: 'OSM: 11 levels. APPROX: granite and blue glass, a small glass dome on top.' },
  {
    id: 447617,
    kind: 'cricket',
    label: 'M. CHINNASWAMY STADIUM',
    h: storeys(5),
    look: 'OSM: 5 levels, the outline of the bowl. APPROX: the tiers, the white roof canopies, the solar panels on them and six floodlight masts.',
  },
  {
    id: 446504,
    kind: 'athletics',
    label: 'SREE KANTEERAVA OUTDOOR STADIUM',
    h: storeys(3),
    look: 'OSM: the outline of the bowl; the track is drawn from the map’s own track if it has one. APPROX: the stands, the covered pavilion on the west side and four floodlight masts.',
  },
  {
    id: 38757928,
    kind: 'indoor',
    label: 'SREE KANTEERAVA INDOOR STADIUM',
    h: storeys(4),
    look: 'OSM: 30 m tall. APPROX: a hall under one long curved roof.',
  },
]

export type Landmark = Spec & {
  ring: XZ[]
  x: number
  z: number
  /** The long side, then the short side, of the turned rectangle around the outline. */
  w: number
  d: number
  /** Turns local +Z (the front) towards the nearest road: local +Z → (sin rot, cos rot). */
  rot: number
}

/** The front faces the nearest road: of the two sides across the short way, the one nearer a road. */
function frontOf(ring: XZ[]) {
  const r = minRect(ring)
  let nx = -r.uz
  let nz = r.ux
  const road = nearestRoad(r.cx, r.cz)
  if ((road.x - r.cx) * nx + (road.z - r.cz) * nz < 0) [nx, nz] = [-nx, -nz]
  return { x: r.cx, z: r.cz, w: r.long, d: r.short, rot: Math.atan2(nx, nz) }
}

export const LANDMARKS: Landmark[] = SPECS.flatMap((s) => {
  // a later trace without one of these just draws it as a plain building again
  const b = TRACED.buildings.find((q) => q.id === s.id)
  if (!b) return []
  const [cx, cz] = centroid(b.ring)
  if (Math.abs(cx) > LIMIT || Math.abs(cz) > LIMIT) return []
  return [{ ...s, ring: b.ring, ...frontOf(b.ring) }]
})
// each landmark stands on a level pad, blended into the slope with the pitches and pools (terrain.ts)
// (the stadiums already stand on the map's own leisure=stadium pads)
for (const l of LANDMARKS) if (l.kind !== 'cricket' && l.kind !== 'athletics') addPad(l.ring, false)
/** The traced buildings drawn here, so the plain building mesh leaves them out. */
export const LANDMARK_IDS = new Set(LANDMARKS.map((l) => l.id))

/** The open ground inside a stadium's outline: the outline drawn in towards its middle. */
export function innerRing(ring: XZ[], k: number): XZ[] {
  const [cx, cz] = centroid(ring)
  return ring.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k])
}
/** The traced athletics track inside the outdoor stadium, if the map has one. */
export const TRACK: TracedArea | undefined = (() => {
  const k = LANDMARKS.find((l) => l.kind === 'athletics')
  if (!k) return undefined
  return TRACED.areas.find((a) => a.kind === 'leisure:track' && Math.hypot(centroid(a.ring)[0] - k.x, centroid(a.ring)[1] - k.z) < 25)
})()

// --- statues ------------------------------------------------------------------------------------------

/** OSM tags the trace keeps on its points only as a kind: read them back for the few things that need them. */
const TAGS = new Map<number, Record<string, string>>()
for (const el of (raw as unknown as OsmTrace).elements) if (el.type === 'node' && (el.tags.historic || el.tags.tourism === 'artwork')) TAGS.set(el.id, el.tags)
export const tagsOf = (id: number) => TAGS.get(id) ?? {}

export type Pose = 'standing' | 'pointing' | 'walking' | 'seated' | 'meditating' | 'bust' | 'rider' | 'book' | 'goddess'
export type StatueLook = {
  pose: Pose
  stuff: 'bronze' | 'marble' | 'black' | 'gilt'
  dress: 'coat' | 'robe' | 'dhoti' | 'uniform' | 'gown' | 'suit' | 'sage'
  head?: 'crown' | 'peta' | 'cap' | 'topi' | 'bald' | 'hair'
  hold?: 'staff' | 'book' | 'sword' | 'sceptre' | 'ektara' | 'scroll' | 'stick'
  canopy?: boolean
  /** Whole height of figure and plinth in game metres. */
  h: number
  look: string
}

/** Each named statue, by its name on the map. */
export const STATUE_LOOKS: Record<string, StatueLook> = {
  'Queen Victoria': {
    pose: 'standing',
    stuff: 'marble',
    dress: 'gown',
    head: 'crown',
    hold: 'sceptre',
    h: 5,
    look: 'OSM: 3.35 m. SOURCE victorianweb.org, Thomas Brock: a marble statue. APPROX: crown, sceptre and orb.',
  },
  'Statue of Edward VII': {
    pose: 'standing',
    stuff: 'marble',
    dress: 'robe',
    head: 'hair',
    hold: 'sceptre',
    h: 5,
    look: 'SOURCE Wikipedia, Statue of Edward VII, Bengaluru: unveiled 1919, a 1914 source calls it a marble statue. APPROX: robes of state and a sceptre.',
  },
  'Seshadri Iyer Statue': {
    pose: 'standing',
    stuff: 'marble',
    dress: 'coat',
    head: 'peta',
    hold: 'scroll',
    h: 5.2,
    look: 'OSM: 6.5 m. APPROX: in a long coat and a Mysore peta.',
  },
  'Chamarajendra Wodeyar Statue': {
    pose: 'standing',
    stuff: 'marble',
    dress: 'robe',
    head: 'peta',
    hold: 'sword',
    canopy: true,
    h: 5,
    look: 'APPROX: a marble maharaja under a stone canopy.',
  },
  'Mahatma Gandhi Statue': { pose: 'walking', stuff: 'bronze', dress: 'dhoti', head: 'bald', hold: 'stick', h: 4.4, look: 'APPROX: walking with his stick.' },
  'Mahatma Gandhi': {
    pose: 'meditating',
    stuff: 'bronze',
    dress: 'dhoti',
    head: 'bald',
    h: 6,
    look: 'OSM: 8.2 m. SOURCE Business Standard, “Meditating Gandhi statue unveiled” (2014): Gandhi seated, meditating, near Vidhana Soudha.',
  },
  'Dr B R Ambedkar': { pose: 'pointing', stuff: 'bronze', dress: 'suit', head: 'hair', hold: 'book', h: 4.8, look: 'APPROX: in a suit, one hand pointing, the Constitution in the other.' },
  'Nadaprabhu Sri Kempegowda': { pose: 'standing', stuff: 'gilt', dress: 'robe', head: 'peta', hold: 'sword', h: 5, look: 'APPROX: the city’s founder with his sword.' },
  'Sri Basaveshwara': { pose: 'rider', stuff: 'gilt', dress: 'sage', head: 'hair', h: 5.4, look: 'APPROX: Basavanna on horseback.' },
  'Jawaharlal Nehru': { pose: 'standing', stuff: 'bronze', dress: 'coat', head: 'topi', h: 4.6, look: 'APPROX: in a long coat and a cap.' },
  'Netaji Subhash Chandra Bose': { pose: 'standing', stuff: 'bronze', dress: 'uniform', head: 'cap', h: 4.6, look: 'APPROX: in uniform and a peaked cap.' },
  Valmiki: { pose: 'seated', stuff: 'bronze', dress: 'sage', head: 'hair', hold: 'scroll', h: 4, look: 'APPROX: the sage seated, writing.' },
  Kanakadasa: { pose: 'standing', stuff: 'bronze', dress: 'sage', head: 'peta', hold: 'ektara', h: 4.4, look: 'APPROX: standing with his ektara.' },
  'Bharat Ratna Sir. M. Visvesvaraya': { pose: 'standing', stuff: 'bronze', dress: 'coat', head: 'peta', h: 4.6, look: 'APPROX: in his long coat and Mysore peta.' },
  'The Constitution of India': { pose: 'book', stuff: 'bronze', dress: 'robe', h: 1.6, look: 'APPROX: an open book on a low stand.' },
  'Nadadevi Bhuvaneshwari': {
    pose: 'goddess',
    stuff: 'bronze',
    dress: 'gown',
    head: 'crown',
    h: 6.4,
    look: 'SOURCE Deccan Herald, “8 months, 100 collaborators for Nada Devi statue”: bronze, 25 ft, seated before a 30-ft map of Karnataka, near the west entrance of Vidhana Soudha. APPROX: the map’s outline.',
  },
  'Thimmayya Bust': { pose: 'bust', stuff: 'bronze', dress: 'uniform', head: 'cap', h: 3, look: 'OSM: a bust. APPROX: in uniform and cap.' },
  'Dr. Vittal Mallya': { pose: 'bust', stuff: 'bronze', dress: 'suit', head: 'hair', h: 3, look: 'APPROX: drawn as a bust on a plinth.' },
}
/** A statue the map leaves unnamed has nothing to model it on, so it stays a plain figure. */
export const UNNAMED_STATUE: StatueLook = { pose: 'standing', stuff: 'bronze', dress: 'robe', h: 4, look: 'Unnamed on the map: a plain figure.' }
export const statueLook = (name?: string) => (name && STATUE_LOOKS[name]) || UNNAMED_STATUE

/** A memorial the map tags as a bench is a bench. */
export const isMemorialBench = (id: number) => tagsOf(id).amenity === 'bench'
/** The two stone lions at the Attara Kacheri gate. */
export const isLion = (name?: string) => !!name && /\blion\b/i.test(name)

// --- the HAL Marut, the Peninsular Gneiss and the Tejas -------------------------------------------------

/** The sights are drawn at about 1:2, like the Tejas, so a fighter still reads as one next to a person. */
export const SIGHT_SCALE = 0.5

const aircraft = (re: RegExp) => TRACED.areas.find((a) => (a.kind === 'historic:aircraft' || a.kind === 'tourism:attraction') && re.test(a.name ?? ''))
const along = (a: TracedArea | undefined) => {
  if (!a) return null
  const r = minRect(a.ring)
  return { x: r.cx, z: r.cz, yaw: Math.atan2(r.ux, r.uz) }
}
/** HAL HF-24 Marut, beside the Visvesvaraya museum: where the map has it, nose along its outline. */
export const MARUT = along(aircraft(/marut/i))
/** The Peninsular Gneiss: the map's bare rock beside the named point. */
export const GNEISS = (() => {
  const named = TRACED.points.find((p) => /peninsular gneiss/i.test(p.name ?? ''))
  if (!named) return null
  const rock = TRACED.areas
    .filter((a) => a.kind === 'natural:bare_rock')
    .map((a) => ({ a, d: Math.hypot(centroid(a.ring)[0] - named.x, centroid(a.ring)[1] - named.z) }))
    .sort((p, q) => p.d - q.d)[0]
  if (!rock || rock.d > 12) return { ring: null, x: named.x, z: named.z, sign: { x: named.x, z: named.z } }
  const [x, z] = centroid(rock.a.ring)
  return { ring: rock.a.ring, x, z, sign: { x: named.x, z: named.z } }
})()
export const NOTES = {
  marut: 'OSM: “HAL Marut HF-24”, its outline gives the spot and heading. Drawn at about 1:2 like the Tejas. APPROX: the camouflage and the plinth.',
  gneiss: 'OSM: the bare rock outline and the “Peninsular Gneiss” point. APPROX: its height, the grey and pink bands, and the board.',
  tejas: 'OSM: “LCA Tejas Model” gives the spot. APPROX: the heading, the plinth and the grey; the shape follows the published planform (tailless compound delta, one fin, intakes either side).',
} as const

export const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz)
export const HALF_PI = PI / 2
