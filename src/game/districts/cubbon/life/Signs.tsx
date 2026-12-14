'use client'

import * as THREE from 'three'
import { useMemo } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fontVar, useFontsReady } from '../../../textures'
import { BUILDINGS } from '../layout'
import { TRACED } from '../map'
import { footY, groundY } from '../terrain'
import { PLACE_BOARDS, ROAD_SIGNS, textKey, type SignText } from './net'

// Road-name signs and place boards from the map, in Kannada and English (names from
// OpenStreetMap; see net.ts). Every face is painted into a few shared texture sheets, so all the
// signs together cost a handful of draw calls. Data © OpenStreetMap contributors, ODbL.

const ROAD = { bg: '#2F6B4F', fg: '#FFF6E5' }
const PLACE = { bg: '#F3EDE1', fg: '#22382D' }
const FRAME = new THREE.Color('#E9E4DA')
const POLE = new THREE.Color('#3A3D44')

// sheets of 5 × 21 cells, each 384 × 96 pixels
const CW = 384
const CH = 96
const COLS = 5
const ROWS = 21

type Face = { text: SignText; look: typeof ROAD }

function paint(ctx: CanvasRenderingContext2D, x: number, y: number, { text, look }: Face) {
  const kn = fontVar('--font-kannada')
  const body = fontVar('--font-body')
  ctx.fillStyle = look.bg
  ctx.fillRect(x, y, CW, CH)
  ctx.strokeStyle = look.fg
  ctx.lineWidth = 3
  ctx.globalAlpha = 0.85
  ctx.strokeRect(x + 6, y + 6, CW - 12, CH - 12)
  ctx.globalAlpha = 1
  const lines: { s: string; font: (px: number) => string; size: number }[] = []
  if (text.kn) lines.push({ s: text.kn, font: (px) => `700 ${px}px ${kn}`, size: text.en ? 0.3 : 0.44 })
  if (text.en) lines.push({ s: text.en.toUpperCase(), font: (px) => `700 ${px}px ${body}`, size: text.kn ? 0.25 : 0.36 })
  const gap = 0.06
  const total = lines.reduce((a, l) => a + l.size, 0) + gap * (lines.length - 1)
  let cy = y + ((1 - total) / 2) * CH
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = look.fg
  for (const l of lines) {
    let px = l.size * CH
    ctx.font = l.font(px)
    const w = ctx.measureText(l.s).width
    if (w > CW - 28) {
      px *= (CW - 28) / w
      ctx.font = l.font(px)
    }
    ctx.fillText(l.s, x + CW / 2, cy + (l.size * CH) / 2)
    cy += (l.size + gap) * CH
  }
}

/** Paints every face into sheets; returns each face's sheet and its uv rectangle. */
function sheets(faces: Face[]) {
  const per = COLS * ROWS
  const out: { tex: THREE.CanvasTexture; cells: Map<string, [number, number, number, number]> }[] = []
  for (let s = 0; s * per < faces.length; s++) {
    const part = faces.slice(s * per, (s + 1) * per)
    const rows = Math.ceil(part.length / COLS)
    const H = 2 ** Math.ceil(Math.log2(rows * CH))
    const c = document.createElement('canvas')
    c.width = 2048
    c.height = H
    const ctx = c.getContext('2d')!
    const cells = new Map<string, [number, number, number, number]>()
    part.forEach((f, i) => {
      const x = (i % COLS) * CW
      const y = Math.floor(i / COLS) * CH
      paint(ctx, x, y, f)
      // uv: u0, v0 (bottom), u1, v1 (top), half a pixel in so neighbours never bleed
      cells.set(`${f.look === ROAD ? 'r' : 'p'}${textKey(f.text)}`, [(x + 1) / 2048, 1 - (y + CH - 1) / H, (x + CW - 1) / 2048, 1 - (y + 1) / H])
    })
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    out.push({ tex, cells })
  }
  return out
}

/** A flat quad facing +Z (or −Z when `back`), w × h, centred, with the given uv rectangle. */
function quad(w: number, h: number, [u0, v0, u1, v1]: [number, number, number, number], back = false) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    uv.setXY(i, back ? u1 - u * (u1 - u0) : u0 + u * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
  }
  if (back) g.rotateY(Math.PI)
  return g
}

/** A solid piece of the sign's frame or post, in one colour. */
function solid(g: THREE.BufferGeometry, c: THREE.Color) {
  const n = g.getAttribute('position').count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g.index ? g.toNonIndexed() : g
}

const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, rot: number) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(1, 1, 1)))

const BLADE_W = 2.0
const BLADE_H = 0.5
const BLADE_Y = 2.65
const heightOf = new Map(BUILDINGS.map((b) => [b.id, b.h]))
const ringOf = new Map(TRACED.buildings.map((b) => [b.id, b.ring]))

export function CubbonSigns() {
  useFontsReady()
  const parts = useMemo(() => {
    const faces = new Map<string, Face>()
    for (const s of ROAD_SIGNS) faces.set(`r${textKey(s.text)}`, { text: s.text, look: ROAD })
    for (const b of PLACE_BOARDS) faces.set(`p${textKey(b.text)}`, { text: b.text, look: PLACE })
    const books = sheets([...faces.values()])
    const cellOf = (k: string) => books.find((b) => b.cells.has(k))!
    const faceGeos = new Map<THREE.CanvasTexture, THREE.BufferGeometry[]>()
    const addFace = (k: string, g: (uv: [number, number, number, number]) => THREE.BufferGeometry) => {
      const sheet = cellOf(k)
      faceGeos.set(sheet.tex, [...(faceGeos.get(sheet.tex) ?? []), g(sheet.cells.get(k)!)])
    }
    const frames: THREE.BufferGeometry[] = []

    for (const s of ROAD_SIGNS) {
      const y = groundY(s.x, s.z)
      const k = `r${textKey(s.text)}`
      addFace(k, (uv) => place(quad(BLADE_W, BLADE_H, uv).translate(0, 0, 0.031), s.x, y + BLADE_Y, s.z, s.rot))
      addFace(k, (uv) => place(quad(BLADE_W, BLADE_H, uv, true).translate(0, 0, -0.031), s.x, y + BLADE_Y, s.z, s.rot))
      frames.push(place(solid(new THREE.BoxGeometry(BLADE_W + 0.08, BLADE_H + 0.08, 0.05), FRAME), s.x, y + BLADE_Y, s.z, s.rot))
      frames.push(place(solid(new THREE.CylinderGeometry(0.045, 0.05, BLADE_Y + 0.35, 8), POLE), s.x, y + (BLADE_Y + 0.35) / 2, s.z, 0))
    }
    for (const b of PLACE_BOARDS) {
      const y = groundY(b.x, b.z)
      const k = `p${textKey(b.text)}`
      const h = Math.max(0.45, Math.min(0.9, b.w / 3.4))
      if (b.wall) {
        // above the door, and below the roof of the building as drawn (its foot is the lowest ground under it)
        const ring = ringOf.get(b.id)
        const roof = (ring ? footY(ring) : y) + (heightOf.get(b.id) ?? 3.5)
        const cy = Math.min(2.3, roof - y - h / 2 - 0.4)
        addFace(k, (uv) => place(quad(b.w, h, uv).translate(0, 0, 0.056), b.x, y + cy, b.z, b.rot))
        frames.push(place(solid(new THREE.BoxGeometry(b.w + 0.08, h + 0.08, 0.05).translate(0, 0, 0.025), FRAME), b.x, y + cy, b.z, b.rot))
      } else {
        const cy = 1.25
        addFace(k, (uv) => place(quad(b.w, h, uv).translate(0, 0, 0.031), b.x, y + cy, b.z, b.rot))
        frames.push(place(solid(new THREE.BoxGeometry(b.w + 0.08, h + 0.08, 0.05), FRAME), b.x, y + cy, b.z, b.rot))
        for (const side of [-1, 1])
          frames.push(place(solid(new THREE.BoxGeometry(0.07, cy + h / 2, 0.07).translate((side * b.w) / 2.6, (cy + h / 2) / 2 - cy, -0.04), POLE), b.x, y + cy, b.z, b.rot))
      }
    }

    const out: { geo: THREE.BufferGeometry; m: THREE.Material }[] = []
    for (const [tex, list] of faceGeos) out.push({ geo: mergeGeometries(list)!, m: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }) })
    if (frames.length) out.push({ geo: mergeGeometries(frames)!, m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }) })
    for (const o of out) o.geo.computeBoundingSphere()
    return out
  }, [])
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geo} material={p.m} castShadow receiveShadow />
      ))}
    </>
  )
}
