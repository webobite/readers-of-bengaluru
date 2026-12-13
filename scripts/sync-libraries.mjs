// Copies the Bengaluru libraries dataset from the Personal Book Library app (its 2D map's data)
// into src/data/bengaluru-libraries.json, so the city's library cards show the same cited facts.
//
//   node scripts/sync-libraries.mjs                       # from the live book app
//   node scripts/sync-libraries.mjs ../personal-book-library/public/data/bengaluru-libraries.json
//
// The data is ODbL (OpenStreetMap entries) plus hand-gathered, cited entries; keep its attribution.
import { readFile, writeFile } from 'node:fs/promises'

const DEFAULT = 'https://webobite.github.io/personal-book-library/data/bengaluru-libraries.json'
const OUT = new URL('../src/data/bengaluru-libraries.json', import.meta.url)

const from = process.argv[2] ?? DEFAULT
const text = /^https?:\/\//.test(from) ? await (await fetch(from)).text() : await readFile(from, 'utf8')
const data = JSON.parse(text)
if (!Array.isArray(data.libraries) || !Array.isArray(data.attribution)) throw new Error('That file does not look like the libraries dataset.')
await writeFile(OUT, JSON.stringify(data, null, 2) + '\n')
console.log(`Wrote ${data.libraries.length} libraries (generated ${data.generatedAt}) to src/data/bengaluru-libraries.json`)
