'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { refreshDirectory, useDirectory } from '../people/directory'
import { cleanShelf, readShelfFile, shelfGroups, SHELF_HEADING, type ShelfBook } from '../shelf'
import { useGame } from '../store'
import { BOOK_APP_ACCOUNT_URL, BOOK_APP_URL } from '@/lib/site'
import { connectLink, disconnectLink, loadLink, syncShelf, useBookLink } from '../bookLink'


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

/** "4 min ago" for the last sync. */
function ago(iso: string | null) {
  if (!iso) return null
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (!Number.isFinite(mins) || mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`
}

/** YOU panel: the live link to the member's book library, which keeps their shelf up to date. */
export function BookLink() {
  const me = useDirectory((s) => s.me)
  const { code, syncedAt, busy, error } = useBookLink()
  const [paste, setPaste] = useState('')
  const [working, setWorking] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (me && useBookLink.getState().code === undefined) void loadLink()
  }, [me])

  if (!me || code === undefined) return null
  const toast = useGame.getState().showToast
  const shown = msg ?? error

  const run = async (fn: () => Promise<{ ok: true; count: number; changed: boolean } | { ok: false; error: string }>, done: (n: number, changed: boolean) => string) => {
    setWorking(true)
    setMsg(null)
    const r = await fn()
    setWorking(false)
    if (!r.ok) {
      setMsg(r.error)
      return false
    }
    useBookLink.setState({ error: null })
    toast(done(r.count, r.changed), 'good')
    return true
  }

  if (code) {
    return (
      <div className="you-shelf">
        <button
          className="you-row"
          disabled={working || busy}
          onClick={() => run(() => syncShelf(code), (n, changed) => (changed ? `Shelf updated: ${n} books` : 'Shelf already up to date'))}
        >
          <span className="cr-label">BOOK LIBRARY</span>
          <span className="you-row-v">{working || busy ? 'Syncing…' : `Connected · synced ${ago(syncedAt) ?? 'not yet'}`}</span>
          <span className="you-row-go">SYNC NOW ▸</span>
        </button>
        <p className="you-shelf-note">
          Your shelf follows{' '}
          <a href={BOOK_APP_URL} target="_blank" rel="noreferrer">
            your book library
          </a>{' '}
          each time you open the city.{' '}
          <button
            className="you-shelf-remove"
            disabled={working}
            onClick={() => run(disconnectLink, () => 'Book library disconnected. Your shelf stays as it is.')}
          >
            Disconnect
          </button>
        </p>
        {shown && <p className="you-shelf-err">{shown}</p>}
      </div>
    )
  }

  return (
    <div className="you-shelf">
      <form
        className="you-row you-link-form"
        onSubmit={(e) => {
          e.preventDefault()
          void run(() => connectLink(paste), (n) => `Book library connected: ${n} books on your shelf`).then((ok) => ok && setPaste(''))
        }}
      >
        <span className="cr-label">BOOK LIBRARY</span>
        <input
          className="you-link-input"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          placeholder="Paste your shelf link"
          aria-label="Shelf link from your book library"
          spellCheck={false}
          autoComplete="off"
        />
        <button className="you-row-go you-link-go" type="submit" disabled={working || !paste.trim()}>
          {working ? 'CONNECTING…' : 'CONNECT ▸'}
        </button>
      </form>
      <p className="you-shelf-note">
        Keep your shelf in step with your library: in{' '}
        <a href={BOOK_APP_ACCOUNT_URL} target="_blank" rel="noreferrer">
          the book library’s Account page
        </a>
        , turn on “Show my shelf in the city” and open or paste the link here.
      </p>
      {shown && <p className="you-shelf-err">{shown}</p>}
    </div>
  )
}

/** YOU panel row: import a shelf from a book app backup, see what's on it, or take it down. */
export function ShelfImport() {
  const me = useDirectory((s) => s.me)
  const linked = useBookLink((s) => !!s.code)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!me) return null
  const shelf = cleanShelf(me.shelf)
  if (linked) {
    // the book library link fills the shelf; a backup imported here would be replaced on the next sync
    const counts = shelf ? shelfGroups(shelf).map((g) => `${g.books.length} ${SHELF_HEADING[g.state].toLowerCase()}`).join(' · ') : null
    return (
      <div className="you-row you-row--static">
        <span className="cr-label">SHELF</span>
        <span className={`you-row-v${counts ? '' : ' you-row-v--empty'}`}>{counts ?? 'Nothing you’re reading, finished or want to read yet'}</span>
      </div>
    )
  }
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
