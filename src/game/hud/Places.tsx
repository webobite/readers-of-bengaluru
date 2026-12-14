'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { active, type PlaceKind } from '../districts/active'
import { player } from '../people/bodies'
import { isTouch } from '../device'
import { useGame } from '../store'
import { direction } from './Search'

// "Go to a place": the district's meeting points, nearest first. Picking one puts you there,
// looking at it, so a big map like Cubbon Park is easy to get round.

const KINDS: { id: PlaceKind | 'all'; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'read', label: 'READ' },
  { id: 'meet', label: 'MEET' },
  { id: 'sight', label: 'SIGHTS' },
  { id: 'metro', label: 'METRO' },
]
const BADGE: Record<PlaceKind, { icon: string; accent: string; ink: string }> = {
  read: { icon: '📖', accent: '#A2402E', ink: '#F9F5EF' },
  meet: { icon: '☕', accent: '#E8A33D', ink: '#231B17' },
  sight: { icon: '🏛', accent: '#CFC6B4', ink: '#231B17' },
  metro: { icon: 'Ⓜ', accent: '#7B3F98', ink: '#F9F5EF' },
}

/** The two halves of the find panel: people (F) and places (G). */
export function FindTabs({ mode }: { mode: 'people' | 'places' }) {
  const set = (m: 'people' | 'places') => useGame.getState().setSearch(true, m)
  return (
    <span className="find-tag find-tabs" role="tablist">
      <button role="tab" aria-selected={mode === 'people'} className={`find-tab${mode === 'people' ? ' find-tab--on' : ''}`} onClick={() => set('people')}>
        <span className="find-glass" /> FIND SOMEONE <span className="keycap">F</span>
      </button>
      <button role="tab" aria-selected={mode === 'places'} className={`find-tab${mode === 'places' ? ' find-tab--on' : ''}`} onClick={() => set('places')}>
        <span className="places-pin" /> GO TO A PLACE <span className="keycap">G</span>
      </button>
    </span>
  )
}

export function Places() {
  const goTo = useGame((s) => s.goTo)
  const setSearch = useGame((s) => s.setSearch)
  const district = useGame((s) => s.district)
  const [kind, setKind] = useState<PlaceKind | 'all'>('all')
  const [query, setQuery] = useState('')
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isTouch) requestAnimationFrame(() => input.current?.focus())
  }, [])

  const rows = useMemo(() => {
    const me = player.pos
    const q = query.toLowerCase().trim()
    return (active.def.places ?? [])
      .filter((p) => (kind === 'all' || p.kind === kind) && (!q || `${p.label} ${p.blurb}`.toLowerCase().includes(q)))
      .map((p) => ({ p, dist: me ? Math.hypot(p.x - me.x, p.z - me.z) : 0 }))
      .sort((a, b) => a.dist - b.dist)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, query, district])

  useEffect(() => {
    list.current?.querySelector('.find-row--sel')?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const choose = (i: number) => {
    const r = rows[i]
    if (r) goTo({ x: r.p.x, z: r.p.z, face: r.p.face })
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((s) => Math.min(rows.length - 1, s + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((s) => Math.max(0, s - 1))
    } else if (e.key === 'Enter') choose(sel)
  }

  const none = !(active.def.places ?? []).length
  return (
    <div className="find" onMouseDown={(e) => e.target === e.currentTarget && setSearch(false)}>
      <div className="find-card">
        <header className="find-bar">
          <FindTabs mode="places" />
          <span className="find-count">{(active.def.places ?? []).length} MEETING POINTS</span>
          <button className="find-esc" onClick={() => setSearch(false)} aria-label="Close places">
            <span className="keycap">ESC</span>
          </button>
        </header>

        <div className="find-body">
          <div className="find-input">
            <input
              ref={input}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setSel(0)
              }}
              onKeyDown={onKeyDown}
              placeholder="Library, bandstand, metro, statue…"
              spellCheck={false}
              aria-label="Search places"
            />
            {query && (
              <button className="find-clear" onClick={() => (setQuery(''), input.current?.focus())} aria-label="Clear search">
                CLEAR
              </button>
            )}
          </div>

          <div className="find-chips">
            {KINDS.map((c) => (
              <button
                key={c.id}
                className={`chip slant${kind === c.id ? ' chip--on' : ''}`}
                onClick={() => {
                  setKind(c.id)
                  setSel(0)
                  input.current?.focus()
                }}
              >
                <span className="unslant chip-name">{c.label}</span>
              </button>
            ))}
          </div>

          <div className="find-label">
            NEAREST FIRST <span>· {rows.length}</span>
          </div>

          <div className="find-results" ref={list}>
            {rows.length === 0 && (
              <div className="find-empty">
                <strong>{none ? 'No meeting points here yet.' : 'No place matches that.'}</strong>
                <span>{none ? 'Walk around, or take the portal to Cubbon Park.' : 'Try the library, the bandstand or the metro.'}</span>
              </div>
            )}
            {rows.map(({ p, dist }, i) => {
              const b = BADGE[p.kind]
              return (
                <button
                  key={p.id}
                  className={`find-row${i === sel ? ' find-row--sel' : ''}`}
                  onMouseEnter={() => setSel(i)}
                  onClick={() => choose(i)}
                  style={{ ['--accent' as string]: b.accent, ['--badge-ink' as string]: b.ink }}
                >
                  <span className="find-badge" aria-hidden>
                    {b.icon}
                  </span>
                  <span className="find-who">
                    <span className="find-name">{p.label}</span>
                    <span className="find-role">{p.blurb}</span>
                  </span>
                  <span className="find-where">
                    <span className="find-dir">
                      <b>{Math.round(dist)}m</b> · {direction(p.x, p.z, dist)}
                    </span>
                  </span>
                  <span className="find-go">GO ▸</span>
                </button>
              )
            })}
          </div>
        </div>

        <footer className="find-foot">
          <span>
            <span className="keycap">↑</span>
            <span className="keycap">↓</span> CHOOSE
          </span>
          <span>
            <span className="keycap keycap--wide">ENTER</span> TAKE ME THERE
          </span>
          <span>
            <span className="keycap keycap--wide">ESC</span> BACK TO THE CITY
          </span>
        </footer>
      </div>
    </div>
  )
}
