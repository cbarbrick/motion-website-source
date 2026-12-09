import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { MOTION_LOGO } from '@/lib/brand'

export const alt = 'MOTION: Always Forward. Nicotine-free performance pouches. Blue Raspberry, Mint and Mango.'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function OpenGraphImage() {
  const [font, logo] = await Promise.all([
    readFile(path.join(process.cwd(), 'public/campaign/archivo-black.ttf')),
    readFile(path.join(process.cwd(), 'public/motion-logo-official.png')),
  ])
  const logoScale = 260 / MOTION_LOGO.bounds.width
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: '60px 68px', background: 'linear-gradient(115deg, #080e13 38%, #12384a 100%)', color: '#f5f7fa', fontFamily: 'Archivo' }}>
      <div style={{ display: 'flex', position: 'relative', width: 260, height: MOTION_LOGO.bounds.height * logoScale, overflow: 'hidden' }}>
        {/* ImageResponse embeds the supplied artwork directly. */}
        <img src={`data:image/png;base64,${logo.toString('base64')}`} alt="MOTION"
          width={MOTION_LOGO.width * logoScale} height={MOTION_LOGO.height * logoScale}
          style={{ position: 'absolute', left: -MOTION_LOGO.bounds.x * logoScale, top: -MOTION_LOGO.bounds.y * logoScale }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 106, lineHeight: .98, letterSpacing: '-5px', marginTop: 65 }}><span>ALWAYS</span><span style={{ color: '#00befe' }}>FORWARD.</span></div>
      <div style={{ display: 'flex', marginTop: 'auto', fontSize: 22, letterSpacing: '-.5px' }}>NICOTINE-FREE PERFORMANCE POUCHES</div>
      <div style={{ position: 'absolute', right: 68, top: 196, display: 'flex', gap: 20, transform: 'skewX(-16deg)' }}>{['#00befe', '#32e4a0', '#ff9a24'].map(color => <div key={color} style={{ width: 48, height: 230, background: color }} />)}</div>
      <div style={{ position: 'absolute', bottom: 0, left: 0, display: 'flex', width: '100%', height: 10, background: 'linear-gradient(90deg, #00befe, #32e4a0, #ff9a24)' }} />
    </div>,
    { ...size, fonts: [{ name: 'Archivo', data: font, weight: 400, style: 'normal' }] },
  )
}
