import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import AthleteLanding from '@/components/AthleteLanding'
import { athleteLandingPath, findTeamAthlete } from '@/lib/athlete-landings'
import { pageMetadata } from '@/lib/site'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const athlete = findTeamAthlete(slug)
  if (!athlete) notFound()
  return pageMetadata(athleteLandingPath(slug), {
    title: `${athlete.name} × MOTION`,
    description: `Meet ${athlete.name} from Team MOTION. Shop nicotine-free performance pouches, build your flavor mix, and choose a subscription or one-time order.`,
    openGraph: { images: [{ url: athlete.image, width: 1254, height: 1254, alt: athlete.alt }] },
    twitter: { images: [athlete.image] },
  })
}

export default async function TeamAthletePage({ params }: Props) {
  const { slug } = await params
  const athlete = findTeamAthlete(slug)
  if (!athlete) notFound()
  if (slug === 'brendan-allen') redirect('/brendan-allen')
  return <AthleteLanding athlete={athlete} />
}
