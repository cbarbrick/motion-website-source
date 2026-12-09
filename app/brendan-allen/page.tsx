import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/site'
import { findTeamAthlete } from '@/lib/athlete-landings'
import AthleteLanding from '@/components/AthleteLanding'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMetadata('/brendan-allen', {
  title: 'Brendan “All In” Allen × MOTION',
  description: 'All in. Always forward. Meet Brendan Allen and find your flavor of MOTION nicotine-free performance pouches.',
  robots: { index: false, follow: false },
  openGraph: { images: [{ url: '/ambassadors/headshots/brendan-allen.webp', width: 1254, height: 1254, alt: 'Brendan Allen, Team MOTION' }] },
  twitter: { images: ['/ambassadors/headshots/brendan-allen.webp'] },
})


export default function BrendanAllenPage() {
  return <AthleteLanding athlete={findTeamAthlete('brendan-allen')!} />
}
