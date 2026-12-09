import { Suspense } from 'react'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds } from '@/lib/hq-admins'
import { getOverview } from '@/lib/hq-data'
import HqShell from '@/components/hq/HqShell'

export const dynamic = 'force-dynamic'

export default async function HqLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin()
  let badges: Record<string, number> = {}
  try {
    const o = await getOverview(await scopeIds(admin))
    badges = { '/partners-hq/applications': o.applications, '/partners-hq/flags': o.openFlags }
  } catch {
    /* badges are a nicety */
  }
  return (
    <Suspense>
      <HqShell email={admin.email} role={admin.role} badges={badges}>{children}</HqShell>
    </Suspense>
  )
}
