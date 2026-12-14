// SHELF — the books a reader chooses to show on their profile, imported from a
// Personal Book Library backup (https://github.com/webobite/personal-book-library).
//
// Only public fields leave the backup: title, first author and whether it's being read,
// finished or wanted. Notes, ratings, progress, dates, covers and history stay on the
// reader's own device. Stored on profiles.shelf (supabase/migrations/20261213120000_shelf.sql).

export type ShelfState = 'reading' | 'finished' | 'want'
export type ShelfBook = { title: string; author: string; state: ShelfState }

/** Most books a shelf shows; the database allows the same. */
export const SHELF_MAX = 30
const TITLE_MAX = 120
const AUTHOR_MAX = 80
const FILE_MAX_BYTES = 200 * 1024 * 1024

const STATE_OF: Record<string, ShelfState | undefined> = {
  reading: 'reading',
  completed: 'finished',
  want_to_read: 'want',
}
const ORDER: ShelfState[] = ['reading', 'finished', 'want']

export type ShelfResult = { ok: true; shelf: ShelfBook[]; skipped: number } | { ok: false; error: string }

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}

/**
 * Reads the text of a Personal Book Library backup and keeps only the shelf.
 * Reading first, then the most recently finished, then want-to-read; on hold and dropped are left out.
 */
export function shelfFromBackup(json: string): ShelfResult {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { ok: false, error: 'That file isn’t a book library backup (it isn’t valid JSON).' }
  }
  const file = raw as { app?: unknown; data?: { books?: unknown } }
  if (!file || typeof file !== 'object' || file.app !== 'personal-book-library' || !Array.isArray(file.data?.books)) {
    return { ok: false, error: 'That file isn’t a Personal Book Library backup. Export one from the book app’s Settings.' }
  }

  type Row = ShelfBook & { at: string }
  const rows: Row[] = []
  for (const b of file.data!.books as unknown[]) {
    if (!b || typeof b !== 'object') continue
    const { title, authors, status, completedOn, updatedAt } = b as Record<string, unknown>
    const state = typeof status === 'string' ? STATE_OF[status] : undefined
    if (!state || typeof title !== 'string' || !title.trim()) continue
    const author = Array.isArray(authors) && typeof authors[0] === 'string' ? authors[0] : ''
    const at = typeof completedOn === 'string' ? completedOn : typeof updatedAt === 'string' ? updatedAt : ''
    rows.push({ title: clip(title, TITLE_MAX), author: clip(author, AUTHOR_MAX), state, at })
  }
  if (!rows.length) return { ok: false, error: 'No books you’re reading, have finished or want to read were in that backup.' }

  rows.sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || b.at.localeCompare(a.at))
  const shelf = rows.slice(0, SHELF_MAX).map(({ title, author, state }) => ({ title, author, state }))
  return { ok: true, shelf, skipped: rows.length - shelf.length }
}

/** A shelf as stored, made safe to show (the database already checks it; this keeps bad rows from breaking the panel). */
export function cleanShelf(v: unknown): ShelfBook[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out: ShelfBook[] = []
  for (const b of v.slice(0, SHELF_MAX)) {
    if (!b || typeof b !== 'object') continue
    const { title, author, state } = b as Record<string, unknown>
    if (typeof title !== 'string' || !title.trim() || !ORDER.includes(state as ShelfState)) continue
    out.push({ title: clip(title, TITLE_MAX), author: typeof author === 'string' ? clip(author, AUTHOR_MAX) : '', state: state as ShelfState })
  }
  return out.length ? out : undefined
}

/** The shelf split by state, in display order. */
export function shelfGroups(shelf: ShelfBook[]) {
  return ORDER.map((state) => ({ state, books: shelf.filter((b) => b.state === state) })).filter((g) => g.books.length)
}

export const SHELF_HEADING: Record<ShelfState, string> = {
  reading: 'READING NOW',
  finished: 'FINISHED',
  want: 'WANTS TO READ',
}

/** Reads a chosen file and returns the shelf in it, without saving. */
export async function readShelfFile(file: File): Promise<ShelfResult> {
  if (file.size > FILE_MAX_BYTES) return { ok: false, error: 'That file is too big to be a book library backup.' }
  try {
    return shelfFromBackup(await file.text())
  } catch {
    return { ok: false, error: 'Couldn’t read that file.' }
  }
}

/**
 * The code in a shelf link from the book app (its Account page → Readers of Bengaluru), or the bare
 * 32-character code itself. Null when there's no code in it.
 */
export function parseShelfCode(input: string): string | null {
  const t = input.trim()
  const m = /(?:[?&#]bookshelf=)?\b([0-9a-f]{32})\b/i.exec(t)
  return m ? m[1].toLowerCase() : null
}

/** Two shelves hold the same books in the same order. */
export function sameShelf(a: ShelfBook[] | undefined, b: ShelfBook[] | undefined) {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? [])
}
