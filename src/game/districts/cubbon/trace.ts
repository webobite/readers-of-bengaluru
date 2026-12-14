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
export type TracedArea = { id: number; kind: string; name?: string; ring: XZ[]; levels?: number }
export type TracedLine = { id: number; kind: string; name?: string; pts: XZ[]; width: number }
export type TracedPoint = { id: number; kind: string; name?: string; ref?: string; x: number; z: number }
export type TracedTree = { id: number; x: number; z: number; species?: string; name?: string }
export type TracedMap = {
  tracedAt: string | null
  buildings: TracedArea[]
  areas: TracedArea[]
  lines: TracedLine[]
  points: TracedPoint[]
  trees: TracedTree[]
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

export function convert(trace: OsmTrace): TracedMap {
  const out: TracedMap = { tracedAt: trace.generatedAt, buildings: [], areas: [], lines: [], points: [], trees: [] }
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
      if (kind && (name || DRAWN.includes(kind))) out.points.push({ id: el.id, kind, ...(name ? { name } : {}), x, z })
      continue
    }
    const rings = el.type === 'way' ? [el.geometry] : el.rings
    if (t.building) {
      const levels = Number(t['building:levels'])
      for (const g of rings) if (closed(g)) out.buildings.push({ id: el.id, kind: t.building, name, ring: g.slice(0, -1).map(xz), ...(levels > 0 ? { levels } : {}) })
      continue
    }
    if (el.type === 'way' && t.highway && !(t.area === 'yes' && closed(el.geometry))) {
      const width = WIDTH[t.highway]
      if (width) out.lines.push({ id: el.id, kind: t.highway, name, pts: el.geometry.map(xz), width })
      continue
    }
    const key = AREA_KIND.find((k) => t[k])
    if (key) for (const g of rings) if (closed(g)) out.areas.push({ id: el.id, kind: `${key}:${t[key]}`, name, ring: g.slice(0, -1).map(xz) })
  }
  return out
}
