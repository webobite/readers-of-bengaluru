// Traces Cubbon Park and its surroundings from OpenStreetMap into src/data/cubbon-osm.json,
// so the game can place every building, road, path and landmark where it really is
// (src/game/districts/cubbon/trace.ts turns this file into game shapes).
//
//   node scripts/trace-cubbon.mjs
//
// Runs in the "Trace Cubbon Park map" GitHub Actions workflow, because OpenStreetMap's
// servers can't be reached from every machine. Data © OpenStreetMap contributors, ODbL:
// keep the attribution that the file carries.
import { writeFile } from 'node:fs/promises'

const OUT = new URL('../src/data/cubbon-osm.json', import.meta.url)
/** south, west, north, east: the park, Vidhana Soudha, the High Court and Minsk Square. */
const BBOX = [12.968, 77.586, 12.984, 77.601]
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']

const b = BBOX.join(',')
const QUERY = `[out:json][timeout:120];
(
  way["building"](${b}); relation["building"](${b});
  way["highway"](${b});
  way["leisure"](${b}); relation["leisure"](${b});
  way["landuse"](${b}); way["natural"](${b}); way["amenity"](${b}); way["tourism"](${b}); way["historic"](${b});
  node["historic"](${b}); node["tourism"](${b}); node["railway"="subway_entrance"](${b});
  node["amenity"~"^(fountain|library|place_of_worship|toilets)$"](${b});
);
out tags geom;`

/** Tags the game reads; everything else is dropped to keep the file small. */
const KEEP = ['name', 'name:en', 'name:kn', 'building', 'building:levels', 'height', 'highway', 'leisure', 'landuse', 'natural', 'amenity', 'tourism', 'historic', 'railway', 'water', 'ref', 'area']

async function overpass() {
  const errors = []
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: QUERY }), headers: { 'User-Agent': 'readers-of-bengaluru map trace' } })
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return await res.json()
    } catch (e) {
      errors.push(`${url}: ${e.message}`)
    }
  }
  throw new Error(`Every OpenStreetMap server failed:\n${errors.join('\n')}`)
}

const r6 = (v) => Math.round(v * 1e6) / 1e6
const pts = (g) => (g ?? []).filter(Boolean).map((p) => [r6(p.lat), r6(p.lon)])

function trim(el) {
  const tags = Object.fromEntries(Object.entries(el.tags ?? {}).filter(([k]) => KEEP.includes(k)))
  if (el.type === 'node') return { type: 'node', id: el.id, tags, at: [r6(el.lat), r6(el.lon)] }
  if (el.type === 'way') return { type: 'way', id: el.id, tags, geometry: pts(el.geometry) }
  // a relation (a park or a building with a courtyard): keep its outer rings
  const outer = (el.members ?? []).filter((m) => m.type === 'way' && (m.role === 'outer' || m.role === '') && m.geometry).map((m) => pts(m.geometry))
  return { type: 'relation', id: el.id, tags, rings: outer }
}

const data = await overpass()
const elements = data.elements.map(trim).sort((a, b) => a.id - b.id)
const out = {
  generatedAt: new Date().toISOString(),
  source: 'OpenStreetMap via the Overpass API',
  attribution: '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
  bbox: BBOX,
  elements,
}
await writeFile(OUT, JSON.stringify(out) + '\n')
const count = (f) => elements.filter(f).length
console.log(`Wrote ${elements.length} map features to src/data/cubbon-osm.json: ${count((e) => e.tags.building)} buildings, ${count((e) => e.tags.highway)} roads and paths, ${count((e) => e.type === 'node')} named points.`)
