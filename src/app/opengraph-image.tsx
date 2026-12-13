import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// The share card (Open Graph + X): the game's title card, design.md §10 — paper, ink and laterite, as in the book app's reading-room theme. Built once at build time. A real in-game screenshot can replace it later:
// drop an opengraph-image.png here and delete this file.

export const alt = 'Readers of Bengaluru: walk the city, meet its readers'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const font = (file: string) => readFile(join(process.cwd(), 'node_modules/@fontsource/barlow-condensed/files', file))

export default async function Image() {
  const [bold, semi] = await Promise.all([font('barlow-condensed-latin-800-normal.woff'), font('barlow-condensed-latin-600-normal.woff')])
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 80px 84px',
          background: '#F9F5EF',
          borderTop: '14px solid #A14122',
          color: '#1B1511',
          fontFamily: 'Barlow Condensed',
        }}
      >
        <div style={{ display: 'flex' }}>
          <div
            style={{
              display: 'flex',
              padding: '6px 22px',
              background: '#A14122',
              color: '#FEFCF9',
              fontSize: 40,
              fontWeight: 800,
              letterSpacing: 3,
            }}
          >
            READERS OF
          </div>
        </div>
        <div style={{ display: 'flex', marginTop: 8, fontSize: 210, fontWeight: 800, lineHeight: 0.9 }}>
          BENGALURU
        </div>
        <div style={{ display: 'flex', marginTop: 26, fontSize: 44, fontWeight: 600, color: '#645C55' }}>
          Walk the city. Meet the readers who live in it.
        </div>
        <div style={{ display: 'flex', marginTop: 34, fontSize: 30, fontWeight: 600, letterSpacing: 4, color: '#A14122' }}>
          BUILT ON PEOPLE OF CITY
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Barlow Condensed', data: bold, weight: 800, style: 'normal' },
        { name: 'Barlow Condensed', data: semi, weight: 600, style: 'normal' },
      ],
    },
  )
}
