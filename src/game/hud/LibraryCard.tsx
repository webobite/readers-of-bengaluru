'use client'

import { useEffect, useState } from 'react'
import { useGame } from '../store'
import { active } from '../districts/active'
import { isTyping } from '../player/input'
import { LIBRARY_ATTRIBUTION, getLibrary, mapUrl, typeLabel } from '../libraries/data'
import { useMissions } from '../missionsStore'
import { fetchLibraryComments, type LibraryComment } from '@/lib/bookApp'

/** The library at a landmark you're standing in, if that landmark is a real library. */
export function libraryAt(landmark: string) {
  return getLibrary(active.def?.landmarks.find((l) => l.label === landmark)?.library)
}

/**
 * Walk up to a real library and its card shows: what the map knows about it, with sources,
 * and a link to its page on the libraries map. B opens or folds the details.
 */
export function LibraryCard() {
  const phase = useGame((s) => s.phase)
  const landmark = useGame((s) => s.landmark)
  useGame((s) => s.district)
  const busy = useGame((s) => !!s.openId || s.searchOpen || s.paused || s.connectOpen || s.invitesOpen || s.profileOpen || s.statusOpen)
  const [open, setOpen] = useState(false)
  const lib = libraryAt(landmark)
  // what readers wrote on this library's page in the book app (public there); undefined while loading
  const [talk, setTalk] = useState<{ id: string; comments: LibraryComment[] } | undefined>(undefined)
  useEffect(() => {
    if (!open || !lib || talk?.id === lib.id) return
    let live = true
    fetchLibraryComments(lib.id).then((comments) => live && setTalk({ id: lib.id, comments }))
    return () => {
      live = false
    }
  }, [open, lib, talk?.id])
  const comments = talk?.id === lib?.id ? talk?.comments : undefined

  // fold it again whenever you walk to another library
  useEffect(() => setOpen(false), [lib?.id])
  // FIRST CHAPTER: opening a library's details counts as visiting it
  useEffect(() => {
    if (open && lib) useMissions.getState().complete('library')
  }, [open, lib])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyB' || e.repeat || isTyping(e) || !libraryAt(useGame.getState().landmark)) return
      setOpen((o) => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (phase !== 'play' || busy || !lib) return null

  const facts: [string, string | null][] = [
    ['WHERE', lib.address ?? lib.area],
    ['NEAR', lib.landmark],
    ['OPEN', lib.openingHours],
    ['RUN BY', lib.operator],
  ]

  return (
    <aside className="lib-card" aria-label={`Library card: ${lib.name}`}>
      <div className="lib-kicker">
        {typeLabel(lib.type)} · LIBRARY CARD
      </div>
      <div className="lib-name">{lib.name}</div>
      {!open ? (
        <button className="lib-more" onClick={() => setOpen(true)}>
          SEE DETAILS <span className="keycap">B</span>
        </button>
      ) : (
        <>
          {lib.description && <p className="lib-desc">{lib.description}</p>}
          <dl className="lib-facts">
            {facts
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
          {lib.missing.length > 0 && (
            <div className="lib-missing">
              <div className="lib-sub">NOT KNOWN YET</div>
              <ul>
                {lib.missing.map((m) => (
                  <li key={m.field}>
                    <b>{m.label}:</b> {m.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {lib.sources.length > 0 && (
            <div className="lib-sources">
              <div className="lib-sub">SOURCES</div>
              <ul>
                {lib.sources.map((s) => (
                  <li key={s.id}>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.label}
                      </a>
                    ) : (
                      s.label
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="lib-sources lib-talk">
            <div className="lib-sub">READERS SAY</div>
            {comments === undefined ? (
              <p className="lib-talk-empty">Loading what readers wrote…</p>
            ) : comments.length ? (
              <ul>
                {comments.map((c, i) => (
                  <li key={i}>
                    <b>{c.name}:</b> {c.body}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="lib-talk-empty">No one has written about it yet. Be the first on its page in the book library.</p>
            )}
          </div>
          <a className="lib-map" href={mapUrl(lib.id)} target="_blank" rel="noopener noreferrer">
            SEE IT AND JOIN THE TALK ON THE LIBRARIES MAP ↗
          </a>
          <p className="lib-credit">{LIBRARY_ATTRIBUTION[0]}</p>
          <button className="lib-more" onClick={() => setOpen(false)}>
            FOLD <span className="keycap">B</span>
          </button>
        </>
      )}
    </aside>
  )
}
