import test from 'node:test'
import assert from 'node:assert/strict'
import { NEXT_BATCH, nextBatchLabel } from '../lib/ad-team-proof.ts'
const now = Date.parse('2026-11-18T22:00:00-05:00')
const batch = { source: 'Fulfillment confirmation', verifiedAt: '2026-11-18T12:00:00-05:00', shipsAt: '2026-11-21T02:00:00Z', expiresAt: '2026-11-20T23:00:00Z' }
test('shipping scarcity stays absent without a verified fulfillment record', () => {
  assert.equal(NEXT_BATCH, null)
  assert.equal(nextBatchLabel(null, now), null)
  assert.equal(nextBatchLabel({ ...batch, source: '' }, now), null)
})
test('expired, malformed and future-verified shipping claims are suppressed', () => {
  for (const patch of [
    { shipsAt: 'not a date' }, { expiresAt: '2026-11-18T00:00:00Z' },
    { shipsAt: '2026-11-17T00:00:00Z' }, { verifiedAt: '2026-11-20T00:00:00Z' },
    { expiresAt: '2026-11-22T00:00:00Z' },
  ]) assert.equal(nextBatchLabel({ ...batch, ...patch }, now), null)
})
test('confirmed shipping date uses Eastern time instead of execution-host time', () => {
  assert.equal(nextBatchLabel(batch, now), 'Next batch ships Nov 20')
})
