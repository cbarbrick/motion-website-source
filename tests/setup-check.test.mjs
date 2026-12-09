import test from 'node:test'
import assert from 'node:assert/strict'
import { checkSetup } from '../scripts/check-setup.mjs'

const configured = {
  NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'test-store.myshopify.com', NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE: 'motion-limitless-pouches',
  NEXT_PUBLIC_SITE_URL: 'https://motionpouches.com', NEXT_PUBLIC_ALLOW_INDEXING: 'true',
  DATABASE_URL: 'postgresql://user:private-db-password@db.example.test/motion', FORM_RATE_LIMIT_SECRET: 'private-form-key',
  SUPPORT_SESSION_SECRET: 'a'.repeat(64), RESEND_API_KEY: 'private-mail-key', SUPPORT_EMAIL_FROM: 'MOTION <support@example.test>',
  GIVEAWAY_EMAIL_FROM: 'giveaway@example.test', AFFILIATE_EMAIL_FROM: 'partners@example.test', KLAVIYO_PRIVATE_API_KEY: 'private-marketing-key',
  NEXT_PUBLIC_KLAVIYO_PUBLIC_KEY: 'test-site', NEXT_PUBLIC_KLAVIYO_LIST_ID: 'newsletter-list', NEXT_PUBLIC_KLAVIYO_GIVEAWAY_LIST_ID: 'giveaway-list',
  VIRALSWEEP_API_KEY: 'private-entries-key', VIRALSWEEP_PROMOTION_ID: 'promotion-id', SHOPIFY_ADMIN_CLIENT_ID: 'admin-id',
  SHOPIFY_ADMIN_CLIENT_SECRET: 'private-shopify-key', SHOPIFY_WEBHOOK_SECRET: 'private-webhook-key',
  AFFILIATE_ADMIN_EMAILS: 'owner@example.test,staff@example.test', AFFILIATE_ADMIN_EMAIL: 'owner@example.test', CRON_SECRET: 'private-cron-key',
}

test('setup check does not mistake valid configuration for verified service connections', () => {
  const report = checkSetup(configured)
  assert.equal(report.configurationValid, true)
  assert.equal(report.connectionChecksPerformed, false)
  assert.equal(report.manualVerification.length, 4)
  assert.equal(checkSetup({ ...configured, NEXT_PUBLIC_SITE_URL: 'https://motion-staging.example.test', NEXT_PUBLIC_ALLOW_INDEXING: 'false' }, 'preview').configurationValid, true)
})

test('setup check catches missing services and malformed support signing secrets', () => {
  const report = checkSetup({ ...configured, DATABASE_URL: '', CRON_SECRET: '', SUPPORT_SESSION_SECRET: 'not-hex' })
  assert.equal(report.configurationValid, false)
  for (const key of ['DATABASE_URL', 'CRON_SECRET', 'SUPPORT_SESSION_SECRET']) assert.ok(report.issues.some(issue => issue.variable === key))
  assert.ok(checkSetup({}).issues.length >= 20)
})

test('missing Klaviyo onsite site ID is a configuration failure even with the private API connected', () => {
  const report = checkSetup({ ...configured, NEXT_PUBLIC_KLAVIYO_PUBLIC_KEY: '' })
  assert.equal(report.configurationValid, false)
  assert.ok(report.issues.some(issue => issue.variable === 'NEXT_PUBLIC_KLAVIYO_PUBLIC_KEY'))
})

test('preview and production cannot silently reuse wrong origins or indexing settings', () => {
  for (const [settings, mode, variable] of [
    [{ NEXT_PUBLIC_SITE_URL: 'http://localhost:3001' }, 'production', 'NEXT_PUBLIC_SITE_URL'],
    [{ NEXT_PUBLIC_SITE_URL: 'https://staging.example.test' }, 'production', 'NEXT_PUBLIC_SITE_URL'],
    [{}, 'preview', 'NEXT_PUBLIC_SITE_URL'],
    [{ NEXT_PUBLIC_ALLOW_INDEXING: 'false' }, 'production', 'NEXT_PUBLIC_ALLOW_INDEXING'],
    [{ VERCEL_ENV: 'preview' }, 'production', 'VERCEL_ENV'],
  ]) assert.ok(checkSetup({ ...configured, ...settings }, mode).issues.some(issue => issue.variable === variable))
})

test('optional integrations must be complete and secrets never appear in reports', () => {
  const report = checkSetup({ ...configured, SUPABASE_SERVICE_ROLE_KEY: 'private-storage-key', LOOX_API_KEY: 'private-review-key', SHOPIFY_CUSTOMER_CLIENT_ID: 'oauth-client', DATABASE_URL: 'private-invalid-url', SUPPORT_SESSION_SECRET: 'private-invalid-secret' })
  for (const variable of ['SUPABASE_URL', 'LOOX_PUBLIC_STORE_ID', 'SHOPIFY_CUSTOMER_CALLBACK_URL', 'DATABASE_URL', 'SUPPORT_SESSION_SECRET']) {
    assert.ok(report.issues.some(issue => issue.variable === variable))
  }
  assert.doesNotMatch(JSON.stringify(report), /private-|owner@example|staff@example/)
})
