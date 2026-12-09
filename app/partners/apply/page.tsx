import { redirect } from 'next/navigation'
export default async function PartnerApplyPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams
  redirect(`/affiliates${ref ? `?ref=${encodeURIComponent(ref)}` : ''}#apply`)
}
