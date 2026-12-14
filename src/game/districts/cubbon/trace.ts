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
export type TracedPoint = { id: number; kind: string; name: string; x: number; z: number }
export type TracedMap = { tracedAt: string | null; buildings: TracedArea[]; areas: TracedArea[]; lines: TracedLine[]; points: TracedPoint[] }

/**
 * Game widths for each kind of way. Real roads drawn at 1:6 would be too narrow to walk
 * beside a reader, so these are wider than the map says (like the buildings, drawn at 1:4).
 */
export const WIDTH: Record<string, number> = {
  trunk: 10,
  primary: 9,
  secondary: 8,
  tertiary: 7,
  unclassified: 6,
  residential: 5,
  service: 4,
  pedestrian: 4,
  living_street: 4,
  footway: 2.5,
  path: 2.5,
  steps: 2.5,
  cycleway: 2,
  track: 3,
}

const r1 = (v: number) => Math.round(v * 10) / 10
const xz = ([lat, lng]: LatLng): XZ => {
  const p = toGame(lat, lng)
  return [r1(p.x), r1(p.z)]
}
const nameOf = (t: Record<string, string>) => t['name:en'] || t.name || undefined
const closed = (g: LatLng[]) => g.length > 3 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1]
const AREA_KIND = ['leisure', 'landuse', 'natural', 'amenity', 'tourism', 'historic'] as const

export function convert(trace: OsmTrace): TracedMap {
  const out: TracedMap = { tracedAt: trace.generatedAt, buildings: [], areas: [], lines: [], points: [] }
  for (const el of trace.elements) {
    const t = el.tags
    const name = nameOf(t)
    if (el.type === 'node') {
      const kind = t.railway === 'subway_entrance' ? 'metro-entrance' : t.historic || t.tourism || t.amenity
      // a point is only worth drawing with a name (an unnamed bench tells a reader nothing)
      if (kind && (name || kind === 'metro-entrance')) {
        const [x, z] = xz(el.at)
        out.points.push({ id: el.id, kind, name: name ?? (t.ref ? `Exit ${t.ref}` : 'Metro entrance'), x, z })
      }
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
