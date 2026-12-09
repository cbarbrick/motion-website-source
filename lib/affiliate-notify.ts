// ── Automatic partner emails, sent at most once each (Phase 8) ──
// `sendOnce` claims a row in affiliate_email_log first; if the row already exists the email was
// sent before and is skipped. Best-effort: a mail problem never breaks the caller.

import { sql } from './affiliate-db'
import { sendAffiliateEmail, type EmailMessage } from './affiliate-email'

export async function sendOnce(affiliateId: string, kind: string, ref: string, build: () => EmailMessage): Promise<boolean> {
  if (!sql) return false
  try {
    const claimed = (await sql`
      INSERT INTO affiliate_email_log (affiliate_id, kind, ref) VALUES (${affiliateId}, ${kind}, ${ref})
      ON CONFLICT DO NOTHING RETURNING affiliate_id
    `) as unknown[]
    if (!claimed.length) return false
    const res = await sendAffiliateEmail(build())
    if (!res.ok) {
      // Give the next run another chance.
      await sql`DELETE FROM affiliate_email_log WHERE affiliate_id = ${affiliateId} AND kind = ${kind} AND ref = ${ref}`
      return false
    }
    return true
  } catch {
    return false
  }
}
