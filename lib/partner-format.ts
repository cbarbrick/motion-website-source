// Display helpers for the partner portal.
export const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)
export const shortDate = (iso: string | Date) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso))
export const monthLabel = (period: string) => {
  const [y, m] = period.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, (m || 1) - 1, 1)))
}
const STATUS: Record<string, string> = {
  pending: 'Pending', approved: 'Cleared', queued: 'Awaiting payment', paid: 'Paid', reversed: 'Not payable', void_inactive: 'Not earned',
}
export const statusLabel = (s: string) => STATUS[s] ?? s
const KIND: Record<string, string> = { sale: 'Your sale', override_l1: 'Team sale', override_l2: 'Team sale (level 2)' }
export const kindLabel = (k: string, renewal: boolean) => k.startsWith('refund:') ? 'Refund adjustment' : (k === 'sale' && renewal ? 'Renewal' : KIND[k] ?? k)
