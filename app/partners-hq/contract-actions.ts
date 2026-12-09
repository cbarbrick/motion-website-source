'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/hq-session'
import { approveStandardApplicant } from '@/lib/standard-affiliate'
import { prepareAgreement, issueAgreement, activateAgreement, extendAgreement, endAgreement, recordPromotionalUse } from '@/lib/athlete-contract-db'
const value = (f: FormData, key: string) => String(f.get(key) || '').trim()
export async function contractAction(form: FormData) {
  const admin = await requireAdmin('admin')
  const id = value(form, 'id')
  if (!/^aff_[a-z0-9]+$/i.test(id)) throw new Error('Invalid application ID.')
  let error = ''
  try {
    const action = value(form, 'action')
    if (action === 'standard') await approveStandardApplicant(id, admin.email)
    else if (action === 'prepare') await prepareAgreement(id, Object.fromEntries(form.entries()), admin.email)
    else if (action === 'issue') await issueAgreement(id, value(form, 'hash'), value(form, 'signature'), form.get('authorized') === 'on', admin.email)
    else if (action === 'activate') await activateAgreement(id, form.get('ready') === 'on', admin.email)
    else if (action === 'extend') await extendAgreement(id, form.get('indefinite') === 'on' ? 'indefinite' : value(form, 'until'), form.get('notice') === 'on', admin.email)
    else if (action === 'end') await endAgreement(id, value(form, 'date'), form.get('notice') === 'on', admin.email)
    else if (action === 'usage') await recordPromotionalUse(id, value(form, 'date'), value(form, 'note'), admin.email)
    else throw new Error('Unknown action.')
  } catch (e) { error = (e as Error).message }
  revalidatePath('/partners-hq', 'layout'); revalidatePath('/partners', 'layout')
  redirect(`/partners-hq/contracts/${id}?${error ? 'err=' + encodeURIComponent(error) : 'ok=Saved'}`)
}
