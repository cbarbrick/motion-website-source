import { redirect } from 'next/navigation'

// Preserve the old community URL while the athlete page has its own clear name.
export default function AmbassadorsPage() {
  redirect('/athletes')
}
