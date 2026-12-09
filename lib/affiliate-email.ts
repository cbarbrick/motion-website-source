import 'server-only'
// ── MOTION Affiliate emails (Phase 6) — Resend ──
// Sends the partner-program emails: one-time login code, application received, new-application
// notice to the team, and the approval/welcome email. Uses Resend's REST API directly (no SDK).
//
// Server-only: reads RESEND_API_KEY. With no key set, nothing is sent — in dev the email is
// printed to the server console instead (so the flow can be exercised locally); in production
// the send reports failure so the caller can surface it.

const KEY = process.env.RESEND_API_KEY
const FROM = process.env.AFFILIATE_EMAIL_FROM || process.env.SUPPORT_EMAIL_FROM || process.env.RESEND_FROM || 'MOTION Partners <partners@motionpouches.com>'
export const AFFILIATE_ADMIN_EMAIL = process.env.AFFILIATE_ADMIN_EMAIL || 'info@motionbrand.com'
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.motionpouches.com').replace(/\/$/, '')

export const affiliateEmailReady = () => !!KEY

export interface EmailMessage {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

export interface EmailResult {
  ok: boolean
  id?: string
  dev?: boolean // true when no key is set and the email was only logged (dev)
  error?: string
}

export async function sendAffiliateEmail(msg: EmailMessage): Promise<EmailResult> {
  if (!KEY) {
    if (process.env.NODE_ENV === 'production') return { ok: false, error: 'email not configured' }
    console.log(`[affiliate-email:dev] to=${msg.to} subject="${msg.subject}"\n${msg.text}\n`)
    return { ok: true, dev: true }
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
    })
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
    if (!res.ok) return { ok: false, error: json.message || `resend ${res.status}` }
    return { ok: true, id: json.id }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

// ── templates ────────────────────────────────────────────────────────────────
export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

// Dark, table-based shell shared by every partner email. Header is the MOTION logo image
// (standing rule: never the text wordmark).
function shell(heading: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#06080e;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#06080e;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding:0 0 28px;">
<a href="${SITE_URL}"><img src="https://www.motionpouches.com/logo.png" width="150" height="25" alt="MOTION" style="display:block;border:0;"></a>
</td></tr>
<tr><td style="background:#0e1421;border:1px solid #1c2636;border-radius:16px;padding:32px 28px;font-family:Arial,Helvetica,sans-serif;color:#ffffff;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:800;color:#ffffff;">${esc(heading)}</h1>
${bodyHtml}
</td></tr>
<tr><td align="center" style="padding:22px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#6c7a8c;">
MOTION Partner Program &middot; <a href="${SITE_URL}" style="color:#6c7a8c;">motionpouches.com</a><br>
Questions? Reply to this email or write to ${esc(AFFILIATE_ADMIN_EMAIL)}.
</td></tr>
</table>
</td></tr>
</table>
</body></html>`
}

const P = 'margin:0 0 16px;font-size:15px;line-height:1.65;color:#93a1b2;'
const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr><td style="border-radius:60px;background:#00befe;">
<a href="${href}" style="display:inline-block;padding:14px 30px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#04121c;text-decoration:none;">${esc(label)}</a>
</td></tr></table>`
const box = (label: string, value: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr><td style="background:#0a0e17;border:1px solid #1c2636;border-radius:10px;padding:14px 16px;font-family:Arial,Helvetica,sans-serif;">
<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6c7a8c;margin-bottom:6px;">${esc(label)}</div>
<div style="font-size:15px;font-weight:700;color:#00befe;word-break:break-all;">${value}</div>
</td></tr></table>`

export function loginCodeEmail(to: string, code: string, minutes: number): EmailMessage {
  return {
    to,
    subject: `${code} is your MOTION partner login code`,
    text: `Your MOTION partner login code is ${code}\n\nIt expires in ${minutes} minutes. If you didn't request it, you can ignore this email.`,
    html: shell(
      'Your login code',
      `<p style="${P}">Enter this code to sign in to the MOTION partner portal.</p>
<div style="margin:0 0 20px;padding:18px;background:#0a0e17;border:1px solid #1c2636;border-radius:12px;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:34px;font-weight:800;letter-spacing:.3em;color:#00befe;">${esc(code)}</div>
<p style="${P}margin-bottom:0;">It expires in ${minutes} minutes. If you didn&rsquo;t request it, you can ignore this email.</p>`,
    ),
  }
}

export function standardSignupEmail(to: string, firstName: string): EmailMessage {
  const intro = `${firstName || 'Your account'}, your MOTION affiliate signup is approved.`
  return {
    to, subject: 'Your MOTION affiliate account is approved', replyTo: AFFILIATE_ADMIN_EMAIL,
    text: `${intro}\n\nSign in with this email and enter the one-time code to verify your address and activate the standard terms you signed. You earn 15% of eligible Net Sales with no minimum payout. No team review is required.\n\n${SITE_URL}/partners/login`,
    html: shell('Welcome to Team MOTION', `<p style="${P}">${esc(intro)}</p><p style="${P}">Sign in with this email and enter the one-time code to verify your address and activate the standard terms you signed. Earn 15% of eligible Net Sales with no minimum payout. No team review is required.</p>${button(`${SITE_URL}/partners/login`, 'Verify email and open dashboard')}`),
  }
}

export function applicationReceivedEmail(to: string, firstName: string): EmailMessage {
  const hi = firstName ? `${firstName}, we` : 'We'
  return {
    to,
    subject: 'We got your MOTION partner application',
    replyTo: AFFILIATE_ADMIN_EMAIL,
    text: `${hi} got your application to the MOTION Partner Program.\n\nOur team reviews every application by hand. You'll hear from us by email once it's reviewed.\n\nCheck your status any time: ${SITE_URL}/partners/login`,
    html: shell(
      'Application received',
      `<p style="${P}">${esc(hi)} got your application to the MOTION Partner Program.</p>
<p style="${P}">Our team reviews every application by hand. You&rsquo;ll hear from us by email once it&rsquo;s reviewed.</p>
${button(`${SITE_URL}/partners/login`, 'Check your status')}`,
    ),
  }
}

export interface ApplicationSummary {
  firstName: string
  lastName: string
  email: string
  code: string
  instagram?: string | null
  tiktok?: string | null
  audience?: string | null
  about?: string | null
  recruiterCode?: string | null
}

export function adminNewApplicationEmail(a: ApplicationSummary): EmailMessage {
  const rows: [string, string][] = [
    ['Name', `${a.firstName} ${a.lastName}`.trim()],
    ['Email', a.email],
    ['Requested code', a.code],
    ['Instagram', a.instagram || '-'],
    ['TikTok', a.tiktok || '-'],
    ['Audience', a.audience || '-'],
    ['Recruited by', a.recruiterCode || '-'],
    ['About', a.about || '-'],
  ]
  return {
    to: AFFILIATE_ADMIN_EMAIL,
    replyTo: a.email,
    subject: `New partner application: ${a.firstName} ${a.lastName} (${a.code})`,
    text: rows.map(([k, v]) => `${k}: ${v}`).join('\n'),
    html: shell(
      'New partner application',
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;">
${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6c7a8c;vertical-align:top;white-space:nowrap;">${esc(k)}</td><td style="padding:6px 0;color:#ffffff;">${esc(v)}</td></tr>`).join('\n')}
</table>`,
    ),
  }
}

export interface WelcomeInput {
  to: string
  firstName: string
  code: string
  commissionPct: number // the affiliate's starting commission rate
  customerPct: number // what their code gives a customer
  codeLive: boolean // false when the Shopify code hasn't been created yet
}

export function welcomeEmail(w: WelcomeInput): EmailMessage {
  const link = `${SITE_URL}/r/${w.code}`
  const recruit = `${SITE_URL}/partners/apply?ref=${w.code}`
  const login = `${SITE_URL}/partners/login`
  const codeLine = w.codeLive
    ? `Your code gives new customers ${w.customerPct}% off their first order.`
    : 'Your discount code is being set up and will be live shortly. Your link works right now.'
  return {
    to: w.to,
    replyTo: AFFILIATE_ADMIN_EMAIL,
    subject: "You're in. Welcome to the MOTION Partner Program",
    text: [
      `${w.firstName ? w.firstName + ', you' : 'You'}'re approved. Welcome to the MOTION Partner Program.`,
      '',
      `Your code: ${w.code}`,
      codeLine,
      `Your link: ${link}`,
      `Your starting commission: ${w.commissionPct}% of every sale you refer.`,
      '',
      `Recruit other creators with ${recruit} and earn on the sales they make.`,
      '',
      'Two rules: add #ad to every post, and only use the approved claims in the creator playbook.',
      '',
      `Sign in to the partner portal: ${login}`,
    ].join('\n'),
    html: shell(
      "You're in.",
      `<p style="${P}">${esc(w.firstName ? `${w.firstName}, you` : 'You')}&rsquo;re approved. Welcome to the MOTION Partner Program.</p>
${box('Your code', esc(w.code))}
${box('Your link', `<a href="${link}" style="color:#00befe;text-decoration:none;">${esc(link)}</a>`)}
<p style="${P}">${esc(codeLine)} You start at <strong style="color:#ffffff;">${w.commissionPct}% commission</strong> on every sale you refer, and the rate climbs as your monthly sales grow.</p>
<p style="${P}">Know another creator who should be here? Send them your recruit link and earn on the sales they make.</p>
${box('Your recruit link', `<a href="${recruit}" style="color:#00befe;text-decoration:none;">${esc(recruit)}</a>`)}
<p style="${P}"><strong style="color:#ffffff;">Two rules:</strong> add #ad to every post, and only use the approved claims in the creator playbook.</p>
${button(login, 'Open the partner portal')}
<p style="${P}margin-bottom:0;font-size:13px;">Sign in with this email address. We&rsquo;ll send you a one-time code, no password needed.</p>`,
    ),
  }
}

// ── automatic partner emails (Phase 8) ───────────────────────────────────────
const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)
const portalBtn = (path: string, label: string) => button(`${SITE_URL}${path}`, label)
const hi = (name: string) => (name ? `${name}, ` : '')

export function adminLoginCodeEmail(to: string, code: string, minutes: number): EmailMessage {
  const m = loginCodeEmail(to, code, minutes)
  return { ...m, subject: `${code} is your MOTION Partner HQ login code`, text: m.text.replace('partner login code', 'Partner HQ login code'), html: m.html.replace('the MOTION partner portal', 'MOTION Partner HQ') }
}

export function firstSaleEmail(to: string, firstName: string, amount: number): EmailMessage {
  return {
    to, replyTo: AFFILIATE_ADMIN_EMAIL,
    subject: 'Your first MOTION sale just landed',
    text: `${hi(firstName)}you made your first sale and earned ${usd(amount)}.\n\nIt stays pending through the return window, then clears for payout.\n\nSee it: ${SITE_URL}/partners/sales`,
    html: shell('First sale. You are on the board.', `<p style="${P}">${esc(hi(firstName))}you made your first sale and earned <strong style="color:#00befe;">${usd(amount)}</strong>.</p>
<p style="${P}">It stays pending through the return window, then clears for payout. The fastest way to the next one is to post again while it is working.</p>
${portalBtn('/partners/sales', 'See your sales')}`),
  }
}

export function tierUpEmail(to: string, firstName: string, tierLabel: string, rate: number): EmailMessage {
  return {
    to, replyTo: AFFILIATE_ADMIN_EMAIL,
    subject: `You moved up to ${tierLabel}`,
    text: `${hi(firstName)}your sales last month moved you up to the ${tierLabel} tier. You now earn ${rate}% on every sale you refer.\n\n${SITE_URL}/partners`,
    html: shell(`You moved up to ${tierLabel}`, `<p style="${P}">${esc(hi(firstName))}your sales last month moved you up a tier.</p>
${box('Your new rate', `${rate}% on every sale you refer`)}
${portalBtn('/partners', 'Open the partner portal')}`),
  }
}

export function newRecruitEmail(to: string, firstName: string, recruitName: string, l1Pct: number): EmailMessage {
  return {
    to, replyTo: AFFILIATE_ADMIN_EMAIL,
    subject: `${recruitName} just joined your team`,
    text: `${hi(firstName)}${recruitName} was approved and is now on your team. You earn ${l1Pct}% of the sales they make.\n\n${SITE_URL}/partners/team`,
    html: shell('New on your team', `<p style="${P}">${esc(hi(firstName))}<strong style="color:#ffffff;">${esc(recruitName)}</strong> was approved and is now on your team.</p>
<p style="${P}">You earn ${l1Pct}% of the sales they make, in any month you make a sale of your own.</p>
${portalBtn('/partners/team', 'See your team')}`),
  }
}

export interface StatementInput { to: string; firstName: string; monthLabel: string; sales: number; orders: number; earned: number; cleared: number; tierLabel: string }
export function monthlyStatementEmail(s: StatementInput): EmailMessage {
  const rows: [string, string][] = [
    ['Referred sales', usd(s.sales)], ['Orders', String(s.orders)], ['You earned', usd(s.earned)],
    ['Cleared for payout', usd(s.cleared)], ['Tier', s.tierLabel],
  ]
  return {
    to: s.to, replyTo: AFFILIATE_ADMIN_EMAIL,
    subject: `Your MOTION statement for ${s.monthLabel}`,
    text: `${hi(s.firstName)}here is your ${s.monthLabel} statement.\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${SITE_URL}/partners/sales`,
    html: shell(`${s.monthLabel} statement`, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;margin:0 0 18px;">
${rows.map(([k, v]) => `<tr><td style="padding:9px 0;color:#93a1b2;border-bottom:1px solid #1c2636;">${esc(k)}</td><td align="right" style="padding:9px 0;color:#ffffff;font-weight:700;border-bottom:1px solid #1c2636;">${esc(v)}</td></tr>`).join('\n')}
</table>
${portalBtn('/partners/sales', 'See the full breakdown')}`),
  }
}

export function nudgeEmail(to: string, firstName: string, code: string): EmailMessage {
  return {
    to, replyTo: AFFILIATE_ADMIN_EMAIL,
    subject: 'Your MOTION link has been quiet',
    text: `${hi(firstName)}your link has had no clicks or sales in the last 30 days.\n\nOne post usually restarts it. The blueprint has hooks you can use today: ${SITE_URL}/partners/blueprint\n\nYour link: ${SITE_URL}/r/${code}`,
    html: shell('Your link has been quiet', `<p style="${P}">${esc(hi(firstName))}your link has had no clicks or sales in the last 30 days.</p>
<p style="${P}">One post usually restarts it. The blueprint has hooks you can use today.</p>
${box('Your link', esc(`${SITE_URL}/r/${code}`))}
${portalBtn('/partners/blueprint', 'Open the blueprint')}`),
  }
}
