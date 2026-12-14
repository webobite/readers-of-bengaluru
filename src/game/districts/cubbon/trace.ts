import { toGame } from './geo'

// Turns the OpenStreetMap trace (src/data/cubbon-osm.json, written by scripts/trace-cubbon.mjs)
// into shapes on the game ground. Until the trace has run, the file is empty and the
// district uses the hand-placed layout in layout.ts.

type LatLng = [number, number]
export type OsmElement =
  | { type: 'node'; id: number; tags: Record<string, string>; at: LatLng }
  | { type: 'way'; id: number; tags: Record<string, string>; geometry: LatLng[] }
  | { type: 'relation'; id: number; tags: Record<string, string>; rings: LatLng[][] }
export type OsmTrace = { generatedAt: string | null; attribution: string; bbox: number[]; elements: OsmElement[] }

type XZ = [number, number]
/**
 * The building tags the game draws from, exactly as OpenStreetMap has them (only those present):
 * height, min_height, building:levels, building:min_level, roof:shape, roof:height, roof:levels,
 * roof:direction, roof:orientation, building:colour, roof:colour, building:material, roof:material,
 * religion, denomination, amenity, tourism, historic. See buildings.ts for how each is used.
 */
export type BuildingTags = Partial<Record<(typeof BUILDING_TAGS)[number], string>>
export const BUILDING_TAGS = [
  'height',
  'min_height',
  'building:levels',
  'building:min_level',
  'roof:shape',
  'roof:height',
  'roof:levels',
  'roof:direction',
  'roof:orientation',
  'building:colour',
  'roof:colour',
  'building:material',
  'roof:material',
  'religion',
  'denomination',
  'amenity',
  'tourism',
  'historic',
] as const
export type TracedArea = { id: number; kind: string; name?: string; ring: XZ[]; levels?: number; tags?: BuildingTags }
export type TracedLine = { id: number; kind: string; name?: string; pts: XZ[]; width: number }
export type TracedPoint = { id: number; kind: string; name?: string; ref?: string; x: number; z: number; religion?: string }
export type TracedTree = { id: number; x: number; z: number; species?: string; name?: string }
export type TracedMap = {
  tracedAt: string | null
  buildings: TracedArea[]
  areas: TracedArea[]
  lines: TracedLine[]
  points: TracedPoint[]
  trees: TracedTree[]
  /** building:part outlines: pieces of one building with their own height or roof (a tower, a dome). */
  parts: TracedArea[]
}

/**
 * Game widths for each kind of way: about the real width at 1:6, never narrower than a
 * reader can walk along (a 30 m avenue is 5 game metres; a 2 m footpath is still 1.5).
 */
export const WIDTH: Record<string, number> = {
  trunk: 7,
  primary: 6.5,
  secondary: 6,
  tertiary: 5,
  unclassified: 4.5,
  residential: 4,
  service: 3,
  pedestrian: 3,
  living_street: 3.5,
  footway: 1.5,
  path: 1.5,
  steps: 1.8,
  cycleway: 1.3,
  track: 2.5,
}

/** Points worth drawing without a name: a statue or a fountain is there to be seen. */
const DRAWN = ['memorial', 'fountain', 'artwork', 'locomotive', 'machine', 'toilets']

const r1 = (v: number) => Math.round(v * 10) / 10
const xz = ([lat, lng]: LatLng): XZ => {
  const p = toGame(lat, lng)
  return [r1(p.x), r1(p.z)]
}
const nameOf = (t: Record<string, string>) => t['name:en'] || t.name || undefined
const closed = (g: LatLng[]) => g.length > 3 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1]
const AREA_KIND = ['leisure', 'landuse', 'natural', 'amenity', 'tourism', 'historic'] as const

function buildingTags(t: Record<string, string>): BuildingTags | undefined {
  const out: BuildingTags = {}
  for (const k of BUILDING_TAGS) if (t[k] !== undefined && t[k] !== '') out[k] = t[k]
  return Object.keys(out).length ? out : undefined
}

export function convert(trace: OsmTrace): TracedMap {
  const out: TracedMap = { tracedAt: trace.generatedAt, buildings: [], areas: [], lines: [], points: [], trees: [], parts: [] }
  for (const el of trace.elements) {
    const t = el.tags
    const name = nameOf(t)
    if (el.type === 'node') {
      const [x, z] = xz(el.at)
      if (t.natural === 'tree') {
        out.trees.push({ id: el.id, x, z, ...(t.species ? { species: t.species } : {}), ...(name ? { name } : {}) })
        continue
      }
      if (t.railway === 'subway_entrance') {
        out.points.push({ id: el.id, kind: 'metro-entrance', name: name ?? (t.ref ? `Exit ${t.ref}` : 'Metro entrance'), ...(t.ref ? { ref: t.ref } : {}), x, z })
        continue
      }
      const kind = t.historic || t.tourism || t.amenity
      // an unnamed information board tells a reader nothing; an unnamed statue is still a statue
      if (kind && (name || DRAWN.includes(kind))) out.points.push({ id: el.id, kind, ...(name ? { name } : {}), x, z, ...(t.religion ? { religion: t.religion } : {}) })
      continue
    }
    const rings = el.type === 'way' ? [el.geometry] : el.rings
    if (t.building || t['building:part']) {
      const levels = Number(t['building:levels'])
      const tags = buildingTags(t)
      const list = t.building ? out.buildings : out.parts
      const kind = t.building ?? t['building:part']
      for (const g of rings)
        if (closed(g)) list.push({ id: el.id, kind, name, ring: g.slice(0, -1).map(xz), ...(levels > 0 ? { levels } : {}), ...(tags ? { tags } : {}) })
      continue
    }
    if (el.type === 'way' && t.highway && !(t.area === 'yes' && closed(el.geometry))) {
      const width = WIDTH[t.highway]
      if (width) out.lines.push({ id: el.id, kind: t.highway, name, pts: el.geometry.map(xz), width })
      continue
    }
    const key = AREA_KIND.find((k) => t[k])
    // a place of worship's own outline keeps its religion and the rest, in case it is the building itself
    const tags = t.amenity === 'place_of_worship' ? buildingTags(t) : undefined
    if (key) for (const g of rings) if (closed(g)) out.areas.push({ id: el.id, kind: `${key}:${t[key]}`, name, ring: g.slice(0, -1).map(xz), ...(tags ? { tags } : {}) })
  }
  return out
}
