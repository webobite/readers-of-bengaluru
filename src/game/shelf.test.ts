import { describe, expect, it } from 'vitest'
import { cleanShelf, parseShelfCode, sameShelf, SHELF_MAX, shelfFromBackup } from './shelf'

const book = (over: Record<string, unknown>) => ({
  id: String(Math.random()),
  title: 'A Book',
  authors: ['Some Author', 'Second Author'],
  format: 'physical',
  currentPage: 10,
  currentPositionSec: 0,
  status: 'reading',
  rating: 5,
  favourite: true,
  personalNote: 'private thoughts',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
  ...over,
})
const backup = (books: unknown[]) =>
  JSON.stringify({ app: 'personal-book-library', formatVersion: 1, exportedAt: '2026-12-13T00:00:00Z', data: { books, notes: [], activity: [], covers: [] } })

describe('shelf import', () => {
  it('keeps only title, first author and state', () => {
    const r = shelfFromBackup(backup([book({ title: 'Parva' })]))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.shelf).toEqual([{ title: 'Parva', author: 'Some Author', state: 'reading' }])
    expect(JSON.stringify(r.shelf)).not.toContain('private')
  })

  it('orders reading, then newest finished, then want; drops on hold and dropped', () => {
    const r = shelfFromBackup(
      backup([
        book({ title: 'Want', status: 'want_to_read' }),
        book({ title: 'Old', status: 'completed', completedOn: '2025-01-01' }),
        book({ title: 'Paused', status: 'on_hold' }),
        book({ title: 'New', status: 'completed', completedOn: '2026-11-01' }),
        book({ title: 'Gave up', status: 'dropped' }),
        book({ title: 'Now' }),
      ]),
    )
    expect(r.ok && r.shelf.map((b) => b.title)).toEqual(['Now', 'New', 'Old', 'Want'])
  })

  it('caps the shelf and says how many were left off', () => {
    const r = shelfFromBackup(backup(Array.from({ length: SHELF_MAX + 5 }, (_, i) => book({ title: `B${i}`, status: 'completed' }))))
    expect(r.ok && r.shelf.length).toBe(SHELF_MAX)
    expect(r.ok && r.skipped).toBe(5)
  })

  it('refuses files that are not book library backups', () => {
    expect(shelfFromBackup('not json').ok).toBe(false)
    expect(shelfFromBackup(JSON.stringify({ app: 'something-else', data: { books: [] } })).ok).toBe(false)
    expect(shelfFromBackup(backup([book({ status: 'dropped' })])).ok).toBe(false)
  })

  it('cleans stored shelves before showing them', () => {
    expect(cleanShelf(null)).toBeUndefined()
    expect(cleanShelf([{ title: 'X', author: 'Y', state: 'nope' }])).toBeUndefined()
    expect(cleanShelf([{ title: 'X'.repeat(300), state: 'want' }])![0].title.length).toBeLessThanOrEqual(120)
  })
})

describe('book library shelf links', () => {
  const code = '0123456789abcdef0123456789abcdef'

  it('reads the code from a shelf link, a bare code or a pasted line', () => {
    expect(parseShelfCode(`https://readers-of-bengaluru.vercel.app/?bookshelf=${code}`)).toBe(code)
    expect(parseShelfCode(`  ${code.toUpperCase()} `)).toBe(code)
    expect(parseShelfCode(`my link: https://readers-of-bengaluru.vercel.app/?bookshelf=${code}&x=1`)).toBe(code)
  })

  it('finds no code in anything else', () => {
    expect(parseShelfCode('')).toBeNull()
    expect(parseShelfCode('BLR-ABCD-1234')).toBeNull()
    expect(parseShelfCode('123456')).toBeNull()
    expect(parseShelfCode(code + 'ff')).toBeNull()
  })

  it('tells when a shelf changed', () => {
    const a = cleanShelf([{ title: 'Piranesi', author: 'Susanna Clarke', state: 'reading' }])
    const b = cleanShelf([{ title: 'Piranesi', author: 'Susanna Clarke', state: 'finished' }])
    expect(sameShelf(a, cleanShelf([{ title: 'Piranesi', author: 'Susanna Clarke', state: 'reading' }]))).toBe(true)
    expect(sameShelf(a, b)).toBe(false)
    expect(sameShelf(undefined, undefined)).toBe(true)
    expect(sameShelf(a, undefined)).toBe(false)
  })

  it('cleans a shelf from the book app the same way as a stored one', () => {
    const fromBookApp = [
      { title: 'Piranesi', author: 'Susanna Clarke', state: 'reading' },
      { title: '', author: 'Nobody', state: 'reading' },
      { title: 'Odd', author: 'X', state: 'dropped' },
    ]
    expect(cleanShelf(fromBookApp)).toEqual([{ title: 'Piranesi', author: 'Susanna Clarke', state: 'reading' }])
  })
})
