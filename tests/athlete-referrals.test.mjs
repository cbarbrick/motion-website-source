import test from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { middleware } from '../middleware.ts'

// Referral routing is tested without a live affiliate database or any click writes.
delete process.env.DATABASE_URL
const { GET } = await import('../app/r/[code]/route.ts')

test('ALLIN opens Brendan’s page without a site-wide referral cookie', async () => {
  const response = await GET(new NextRequest('https://motionpouches.com/r/ALLIN'), { params: Promise.resolve({ code: 'ALLIN' }) })
  assert.equal(new URL(response.headers.get('location'), 'https://motionpouches.com').href, 'https://motionpouches.com/brendan-allen')
  assert.equal(response.cookies.getAll().length, 0)
})

test('direct athlete visits stay unindexed without setting an affiliate cookie', () => {
  const response = middleware(new NextRequest('https://motionpouches.com/brendan-allen', { headers: { referer: 'https://stevewilldoit.com' } }))
  assert.equal(response.cookies.get('motion_ref'), undefined)
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

test('shopping elsewhere expires a legacy ALLIN referral cookie', () => {
  const response = middleware(new NextRequest('https://motionpouches.com/shop', { headers: { cookie: 'motion_ref=ALLIN' } }))
  assert.equal(response.cookies.get('motion_ref')?.value, '')
  assert.equal(response.cookies.get('motion_ref')?.expires?.getTime(), 0)
})

test('other referral destinations and Steve attribution retain their behavior', async () => {
  const response = await GET(new NextRequest('https://motionpouches.com/r/FRED'), { params: Promise.resolve({ code: 'FRED' }) })
  assert.equal(new URL(response.headers.get('location'), 'https://motionpouches.com').href, 'https://motionpouches.com/')
  assert.equal(middleware(new NextRequest('https://motionpouches.com/steve')).cookies.get('motion_ref')?.value, 'steve')
})

test('ALLIN keeps explicit internal destinations and rejects an external redirect', async () => {
  for (const [to, expected] of [['/shop', '/shop'], ['https://example.com', '/'], ['//evil.invalid', '/'], ['/\t/evil.invalid', '/'], ['/\\evil.invalid', '/']]) {
    const response = await GET(new NextRequest(`https://motionpouches.com/r/allin?to=${encodeURIComponent(to)}`), { params: Promise.resolve({ code: 'allin' }) })
    assert.equal(new URL(response.headers.get('location'), 'https://motionpouches.com').href, `https://motionpouches.com${expected}`)
    assert.equal(response.cookies.get('motion_ref'), undefined)
  }
})
