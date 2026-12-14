'use client'

import { useEffect, useRef, useState } from 'react'
import { boundsOf } from '@shared/net/config'
import { useGame } from '../store'
import { getDistrict, type DistrictDef } from '../districts/active'
import { bodies, player } from '../people/bodies'
import { getPeople } from '../people/directory'
import { isTyping } from '../player/input'

// The corner map (like a game's mini map): the whole district from above, north up. You are the red arrow,
// other members are green dots, and the sample readers are small grey dots. Click it, or press Z, to make it
// bigger; the bigger one also marks the meeting points you can jump to with G.

const SMALL = 168
const BIG = 340
const YOU = '#A14122'
const MEMBER = '#2F7D57'
const SAMPLE = 'rgba(60, 52, 46, 0.55)'

/** The picture under the dots, drawn once per district and size. */
function basePicture(def: DistrictDef, half: number, px: number) {
  const c = document.createElement('canvas')
  c.width = c.height = px
  const ctx = c.getContext('2d')!
  if (def.minimap) def.minimap(ctx, px)
  else {
    // no traced map: plain ground with the district's buildings as blocks
    ctx.fillStyle = 'rgb(214, 206, 192)'
    ctx.fillRect(0, 0, px, px)
    ctx.fillStyle = 'rgb(176, 160, 138)'
    const k = px / (half * 2)
    for (const b of def.colliders) {
      if (b.max[1] < 1) continue
      ctx.fillRect((b.min[0] + half) * k, (b.min[2] + half) * k, (b.max[0] - b.min[0]) * k, (b.max[2] - b.min[2]) * k)
    }
  }
  return c
}

export function MiniMap() {
  const district = useGame((s) => s.district)
  const hidden = useGame((s) => !!s.openId || s.searchOpen || s.paused || s.connectOpen || s.invitesOpen || s.profileOpen)
  const [big, setBig] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyZ' || e.repeat || isTyping(e)) return
      if (useGame.getState().phase !== 'play') return
      setBig((b) => !b)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const el = canvas.current
    if (!el || hidden) return
    const def = getDistrict(district)
    const half = boundsOf(district)
    const css = el.clientWidth || (big ? BIG : SMALL)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const px = Math.round(css * dpr)
    el.width = el.height = px
    const base = basePicture(def, half, px)
    const ctx = el.getContext('2d')!
    const at = (v: number) => ((v + half) / (half * 2)) * px
    let members = new Set<string>()
    let lastPeople = 0
    let raf = 0
    let last = 0

    const dot = (x: number, z: number, r: number, fill: string) => {
      ctx.beginPath()
      ctx.arc(at(x), at(z), r * dpr, 0, Math.PI * 2)
      ctx.fillStyle = fill
      ctx.fill()
      ctx.lineWidth = 1.2 * dpr
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.95)'
      ctx.stroke()
    }

    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      if (t - last < 66) return // about 15 times a second is plenty for a map
      last = t
      if (t - lastPeople > 1000) {
        members = new Set(getPeople().filter((p) => !p.sample).map((p) => p.id))
        lastPeople = t
      }
      ctx.drawImage(base, 0, 0)

      if (big)
        for (const p of def.places ?? []) {
          ctx.beginPath()
          ctx.arc(at(p.x), at(p.z), 3.2 * dpr, 0, Math.PI * 2)
          ctx.lineWidth = 1.4 * dpr
          ctx.strokeStyle = 'rgba(35, 27, 23, 0.7)'
          ctx.stroke()
          ctx.font = `${600} ${9 * dpr}px ui-sans-serif, system-ui, sans-serif`
          ctx.fillStyle = 'rgba(35, 27, 23, 0.8)'
          ctx.fillText(p.label, at(p.x) + 5 * dpr, at(p.z) + 3 * dpr)
        }

      // sample readers under members, members under you
      for (const [id, pos] of bodies) if (id !== 'portal' && !members.has(id)) dot(pos.x, pos.z, 2.4, SAMPLE)
      for (const [id, pos] of bodies) if (members.has(id)) dot(pos.x, pos.z, 3.6, MEMBER)

      const me = player.pos
      if (me) {
        const f = player.facing
        const s = Math.sin(f)
        const c = Math.cos(f)
        const x = at(me.x)
        const y = at(me.z)
        const L = 8 * dpr
        const W = 5 * dpr
        ctx.beginPath()
        ctx.moveTo(x + s * L, y + c * L)
        ctx.lineTo(x - s * L * 0.55 + c * W, y - c * L * 0.55 - s * W)
        ctx.lineTo(x - s * L * 0.25, y - c * L * 0.25)
        ctx.lineTo(x - s * L * 0.55 - c * W, y - c * L * 0.55 + s * W)
        ctx.closePath()
        ctx.fillStyle = YOU
        ctx.fill()
        ctx.lineWidth = 1.4 * dpr
        ctx.strokeStyle = 'rgba(255, 252, 245, 0.95)'
        ctx.stroke()
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [district, big, hidden])

  if (hidden) return null
  return (
    <button
      className={`minimap${big ? ' minimap--big' : ''}`}
      onClick={() => setBig((b) => !b)}
      aria-label={big ? 'Make the map smaller' : 'Make the map bigger'}
      title={big ? 'Smaller map (Z)' : 'Bigger map (Z)'}
    >
      <canvas ref={canvas} className="minimap-canvas" />
      <span className="minimap-n">N</span>
      <span className="minimap-key">
        <i className="minimap-you" /> YOU <i className="minimap-member" /> READERS <span className="keycap">Z</span>
      </span>
    </button>
  )
}
