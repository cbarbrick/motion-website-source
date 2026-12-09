import { pathToFileURL } from 'node:url'

// Offline configuration check. Only variable names and fixed guidance are returned.
// This never loads local env files, contacts services, or changes production data.
export function checkSetup(env, mode = 'production') {
  const issues = []
  const value = key => typeof env[key] === 'string' ? env[key].trim() : ''
  const add = (variable, message) => issues.push({ variable, message })
  const required = [
    'NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN', 'NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE',
    'NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_ALLOW_INDEXING', 'DATABASE_URL',
    'FORM_RATE_LIMIT_SECRET', 'SUPPORT_SESSION_SECRET', 'RESEND_API_KEY',
    'SUPPORT_EMAIL_FROM', 'GIVEAWAY_EMAIL_FROM', 'AFFILIATE_EMAIL_FROM',
    'KLAVIYO_PRIVATE_API_KEY', 'NEXT_PUBLIC_KLAVIYO_PUBLIC_KEY', 'NEXT_PUBLIC_KLAVIYO_LIST_ID',
    'NEXT_PUBLIC_KLAVIYO_GIVEAWAY_LIST_ID', 'VIRALSWEEP_API_KEY',
    'VIRALSWEEP_PROMOTION_ID', 'SHOPIFY_ADMIN_CLIENT_ID',
    'SHOPIFY_ADMIN_CLIENT_SECRET', 'SHOPIFY_WEBHOOK_SECRET',
    'AFFILIATE_ADMIN_EMAILS', 'AFFILIATE_ADMIN_EMAIL', 'CRON_SECRET',
  ]
  for (const key of required) {
    if (!value(key)) add(key, 'Required for the existing storefront and service flows.')
    else if (/^(?:<.*>|change[-_ ]?me|replace[-_ ]?me|your[-_ ].*|placeholder)$/i.test(value(key))) {
      add(key, 'Replace the placeholder in the hosting platform.')
    }
  }
  if (!['production', 'preview'].includes(mode)) add('mode', 'Use production or preview.')
  function url(key, protocols) {
    if (!value(key)) return null
    try {
      const parsed = new URL(value(key))
      if (!protocols.includes(parsed.protocol) || !parsed.hostname) throw new Error()
      return parsed
    } catch { add(key, 'Invalid URL format or protocol.'); return null }
  }
  if (value('NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN') && !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(value('NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN'))) {
    add('NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN', 'Use the existing myshopify.com hostname without a scheme or path.')
  }
  const database = url('DATABASE_URL', ['postgres:', 'postgresql:'])
  if (database && (!database.username || !database.password || database.pathname.length < 2)) {
    add('DATABASE_URL', 'Use the existing complete Postgres connection string.')
  }
  const origin = url('NEXT_PUBLIC_SITE_URL', ['https:'])
  if (origin && (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/')) {
    add('NEXT_PUBLIC_SITE_URL', 'Use an HTTPS origin without credentials, query, fragment, or path.')
  }
  if (origin && mode === 'production' && !['https://motionpouches.com', 'https://www.motionpouches.com'].includes(origin.origin)) {
    add('NEXT_PUBLIC_SITE_URL', 'Production email links must use the confirmed motionpouches.com origin.')
  }
  if (origin && mode === 'preview' && ['motionpouches.com', 'www.motionpouches.com'].includes(origin.hostname)) {
    add('NEXT_PUBLIC_SITE_URL', 'Use the staging origin for preview email links.')
  }
  if (value('NEXT_PUBLIC_ALLOW_INDEXING') && value('NEXT_PUBLIC_ALLOW_INDEXING') !== (mode === 'production' ? 'true' : 'false')) {
    add('NEXT_PUBLIC_ALLOW_INDEXING', 'Use true for the final production build and false for previews.')
  }
  if (mode === 'production' && value('VERCEL_ENV') === 'preview') add('VERCEL_ENV', 'Check production settings in a production-target build.')
  if (value('SUPPORT_SESSION_SECRET') && !/^[a-f0-9]{64}$/i.test(value('SUPPORT_SESSION_SECRET'))) {
    add('SUPPORT_SESSION_SECRET', 'Must be 32 random bytes encoded as exactly 64 hexadecimal characters.')
  }
  const email = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/
  for (const key of ['SUPPORT_EMAIL_FROM', 'GIVEAWAY_EMAIL_FROM', 'AFFILIATE_EMAIL_FROM']) {
    const sender = value(key)
    if (sender && (sender.length > 254 || /[\r\n]/.test(sender) || !/^(?:[^<>]+ <)?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(sender))) {
      add(key, 'Use a valid verified sender address, optionally with a display name.')
    }
  }
  if (value('AFFILIATE_ADMIN_EMAIL') && !email.test(value('AFFILIATE_ADMIN_EMAIL'))) add('AFFILIATE_ADMIN_EMAIL', 'Use the existing administrator notification email.')
  if (value('AFFILIATE_ADMIN_EMAILS') && value('AFFILIATE_ADMIN_EMAILS').split(',').some(item => !email.test(item.trim()))) {
    add('AFFILIATE_ADMIN_EMAILS', 'Preserve the existing comma-separated staff allowlist.')
  }
  for (const group of [['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'], ['LOOX_PUBLIC_STORE_ID', 'LOOX_API_KEY']]) {
    if (group.some(key => value(key))) for (const key of group) if (!value(key)) add(key, 'Complete this optional integration or leave both settings absent.')
  }
  url('SUPABASE_URL', ['https:'])
  if (value('SHOPIFY_CUSTOMER_CLIENT_ID') || value('SHOPIFY_CUSTOMER_CALLBACK_URL') || value('SHOPIFY_CUSTOMER_CLIENT_SECRET')) {
    for (const key of ['SHOPIFY_CUSTOMER_CLIENT_ID', 'SHOPIFY_CUSTOMER_CALLBACK_URL']) if (!value(key)) add(key, 'Required when optional Shopify customer OAuth is enabled.')
    const callback = url('SHOPIFY_CUSTOMER_CALLBACK_URL', ['https:'])
    if (callback && (!origin || callback.origin !== origin.origin || callback.pathname !== '/api/support/auth/callback' || callback.search || callback.hash || callback.username || callback.password)) {
      add('SHOPIFY_CUSTOMER_CALLBACK_URL', 'Use this deployment origin plus /api/support/auth/callback and register it in Shopify.')
    }
  }
  if (value('SUPPORT_PREVIEW_ORIGIN')) add('SUPPORT_PREVIEW_ORIGIN', 'Remove the local-only support preview override from hosted environments.')
  if (value('NEXT_PUBLIC_GA_ID') && !/^G-[A-Z0-9]+$/.test(value('NEXT_PUBLIC_GA_ID'))) {
    add('NEXT_PUBLIC_GA_ID', 'Use the GA4 web stream measurement ID beginning G-.')
  }
  if (value('NEXT_PUBLIC_GOOGLE_ADS_ID') && !/^AW-\d+$/.test(value('NEXT_PUBLIC_GOOGLE_ADS_ID'))) {
    add('NEXT_PUBLIC_GOOGLE_ADS_ID', 'Use the Google Ads tag ID beginning AW-, not the script snippet.')
  }
  if (value('NEXT_PUBLIC_CLARITY_PROJECT_ID') && !/^[a-z0-9]{5,30}$/.test(value('NEXT_PUBLIC_CLARITY_PROJECT_ID'))) {
    add('NEXT_PUBLIC_CLARITY_PROJECT_ID', 'Use the Clarity project ID, not an API token or script snippet.')
  }
  return {
    mode, configurationValid: issues.length === 0, connectionChecksPerformed: false, issues,
    manualVerification: [
      'Administrator confirms the existing database, records, provider accounts, list/promotion IDs, and partner settings are preserved.',
      'Confirm verified senders, inbox delivery, customer verification, entry lookup, marketing consent, and partner/HQ login on staging.',
      'Confirm Shopify read_orders access, checkout/payment, and all three signed webhook deliveries in a coordinated test setup.',
      'Confirm scheduled jobs, resource storage, rollback snapshot, and DNS/email records before cutover.',
    ],
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const mode = args.find(arg => arg.startsWith('--mode='))?.slice(7) || 'production'
  if (args.some(arg => arg !== '--json' && !arg.startsWith('--mode='))) {
    console.error('Usage: npm run setup:check -- [--mode=production|preview] [--json]')
    process.exitCode = 1
  } else {
    const report = checkSetup(process.env, mode)
    if (args.includes('--json')) console.log(JSON.stringify(report, null, 2))
    else {
      console.log(`MOTION ${mode} configuration: ${report.configurationValid ? 'format checks passed' : 'incomplete'}`)
      for (const issue of report.issues) console.log(`- ${issue.variable}: ${issue.message}`)
      console.log('No service connections were tested. Passing this check is not launch approval.')
      for (const check of report.manualVerification) console.log(`- ${check}`)
    }
    process.exitCode = report.configurationValid ? 0 : 1
  }
}
