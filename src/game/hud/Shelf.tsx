'use client'

import { useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { refreshDirectory, useDirectory } from '../people/directory'
import { cleanShelf, readShelfFile, shelfGroups, SHELF_HEADING, type ShelfBook } from '../shelf'
import { useGame } from '../store'

/** The book app, where a reader exports the backup this reads. */
export const BOOK_APP_URL = 'https://webobite.github.io/personal-book-library/'

/** How many books each group shows before "+N more". */
const PER_GROUP = 5

/** Someone's shelf, in their profile panel. */
export function ShelfSection({ shelf }: { shelf?: ShelfBook[] }) {
  if (!shelf?.length) return null
  return (
    <section className="pp-section shelf">
      <h3>ON THEIR SHELF</h3>
      {shelfGroups(shelf).map((g) => (
        <div key={g.state} className="shelf-group">
          <span className="shelf-k">{SHELF_HEADING[g.state]}</span>
          <ul>
            {g.books.slice(0, PER_GROUP).map((b, i) => (
              <li key={i}>
                <span className="shelf-t">{b.title}</span>
                {b.author && <span className="shelf-a"> · {b.author}</span>}
              </li>
            ))}
          </ul>
          {g.books.length > PER_GROUP && <span className="shelf-more">+{g.books.length - PER_GROUP} more</span>}
        </div>
      ))}
    </section>
  )
}

/** Saves (or with null, removes) the signed-in member's shelf. */
async function saveShelf(shelf: ShelfBook[] | null): Promise<{ ok: boolean; error?: string }> {
  const me = useDirectory.getState().me
  if (!supabase || !me) return { ok: false, error: 'Sign in to put a shelf on your profile.' }
  const { error } = await supabase.from('profiles').update({ shelf }).eq('id', me.id)
  if (error) {
    const msg = error.code === 'PGRST204' || error.code === '42703' ? 'Shelves aren’t set up on the server yet.' : error.message
    return { ok: false, error: msg }
  }
  await refreshDirectory()
  return { ok: true }
}

/** YOU panel row: import a shelf from a book app backup, see what's on it, or take it down. */
export function ShelfImport() {
  const me = useDirectory((s) => s.me)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!me) return null
  const shelf = cleanShelf(me.shelf)
  const toast = useGame.getState().showToast

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    const read = await readShelfFile(file)
    if (!read.ok) {
      setError(read.error)
      setBusy(false)
      return
    }
    const saved = await saveShelf(read.shelf)
    setBusy(false)
    if (!saved.ok) return setError(saved.error ?? 'Couldn’t save your shelf.')
    toast(`Shelf saved: ${read.shelf.length} books${read.skipped ? `, ${read.skipped} left off` : ''}`, 'good')
  }

  const remove = async () => {
    setBusy(true)
    setError(null)
    const r = await saveShelf(null)
    setBusy(false)
    if (!r.ok) setError(r.error ?? 'Couldn’t remove your shelf.')
    else toast('Shelf taken down', 'info')
  }

  const counts = shelf ? shelfGroups(shelf).map((g) => `${g.books.length} ${SHELF_HEADING[g.state].toLowerCase()}`).join(' · ') : null

  return (
    <div className="you-shelf">
      <button className="you-row" onClick={() => input.current?.click()} disabled={busy}>
        <span className="cr-label">SHELF</span>
        <span className={`you-row-v${counts ? '' : ' you-row-v--empty'}`}>{busy ? 'Reading…' : counts ?? 'Import from your book library'}</span>
        <span className="you-row-go">{shelf ? 'REPLACE ▸' : 'IMPORT ▸'}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <p className="you-shelf-note">
        Export a backup from{' '}
        <a href={BOOK_APP_URL} target="_blank" rel="noreferrer">
          your book library
        </a>{' '}
        (Settings), then choose it here. Only titles, authors and reading, finished or want to read are shared. Notes,
        ratings and progress stay on your device.
        {shelf && (
          <>
            {' '}
            <button className="you-shelf-remove" onClick={remove} disabled={busy}>
              Take shelf down
            </button>
          </>
        )}
      </p>
      {error && <p className="you-shelf-err">{error}</p>}
    </div>
  )
}
