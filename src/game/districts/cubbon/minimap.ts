import { BUILDINGS } from './layout'
import { G, HALF, groundAt } from './map'

// The corner map's picture of Cubbon Park: the same traced ground the world is drawn from (lawns, water,
// roads, paths) with every traced building on top, north up. Drawn once into an offscreen canvas.

const GROUND: Record<number, [number, number, number]> = {
  [G.City]: [214, 206, 192],
  [G.Lawn]: [163, 184, 124],
  [G.Pitch]: [178, 196, 136],
  [G.Track]: [196, 150, 120],
  [G.Water]: [137, 176, 194],
  [G.Paving]: [226, 218, 202],
  [G.Road]: [247, 243, 235],
  [G.Path]: [236, 226, 204],
}

export function drawCubbonMap(ctx: CanvasRenderingContext2D, size: number) {
  // one pixel of the picture per cell of ground, then scaled to fit
  const n = Math.max(64, Math.min(600, Math.round(size)))
  const img = ctx.createImageData(n, n)
  for (let j = 0; j < n; j++) {
    const z = -HALF + ((j + 0.5) / n) * HALF * 2
    for (let i = 0; i < n; i++) {
      const x = -HALF + ((i + 0.5) / n) * HALF * 2
      const [r, g, b] = GROUND[groundAt(x, z)] ?? GROUND[G.City]
      const k = (j * n + i) * 4
      img.data[k] = r
      img.data[k + 1] = g
      img.data[k + 2] = b
      img.data[k + 3] = 255
    }
  }
  const scratch = document.createElement('canvas')
  scratch.width = scratch.height = n
  scratch.getContext('2d')!.putImageData(img, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(scratch, 0, 0, size, size)

  const px = (v: number) => ((v + HALF) / (HALF * 2)) * size
  ctx.fillStyle = 'rgb(176, 160, 138)'
  ctx.strokeStyle = 'rgba(90, 70, 50, 0.35)'
  ctx.lineWidth = Math.max(0.5, size / 600)
  for (const b of BUILDINGS) {
    ctx.beginPath()
    b.ring.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), px(z)) : ctx.moveTo(px(x), px(z))))
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
}
