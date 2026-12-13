import dataset from '@/data/bengaluru-libraries.json'

// Real libraries, from the Personal Book Library app's Bengaluru libraries map
// (copied by scripts/sync-libraries.mjs). Nothing here is filled in by guesswork: a fact no
// source gave stays empty, with the note saying so, exactly as the map shows it.

export type LibrarySource = { id: string; label: string; url?: string }
export type MissingField = { field: string; label: string; note: string }
export type Library = {
  id: string
  name: string
  localName: string | null
  type: string
  area: string | null
  address: string | null
  landmark: string | null
  operator: string | null
  openingHours: string | null
  website: string | null
  description: string | null
  sources: LibrarySource[]
  missing: MissingField[]
}

export const LIBRARIES = dataset.libraries as unknown as Library[]
export const LIBRARY_ATTRIBUTION = dataset.attribution as string[]
export const LIBRARY_DATA_DATE = dataset.generatedAt as string

/** The library's own page on the 2D map in the book app. */
export const MAP_BASE = 'https://webobite.github.io/personal-book-library/#/libraries'
export const mapUrl = (id: string) => `${MAP_BASE}/${encodeURIComponent(id)}`

export const getLibrary = (id: string | undefined) => (id ? LIBRARIES.find((l) => l.id === id) : undefined)

const TYPE_LABEL: Record<string, string> = {
  public: 'PUBLIC LIBRARY',
  children: 'CHILDREN’S LIBRARY',
  private: 'PRIVATE LIBRARY',
  community: 'COMMUNITY LIBRARY',
  research: 'RESEARCH LIBRARY',
  academic: 'ACADEMIC LIBRARY',
}
export const typeLabel = (t: string) => TYPE_LABEL[t] ?? 'LIBRARY'
