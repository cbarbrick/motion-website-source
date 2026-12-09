// Offline, read-only reconciliation. Inputs remain private; output contains only
// Shopify order IDs and historical rate values, never emails or purchase amounts.
import fs from 'node:fs/promises'
const directory = new URL('../output/entry-rate-reconciliation-2026-11-10/', import.meta.url)
const read = async file => JSON.parse(await fs.readFile(new URL(file, directory), 'utf8'))
const provider = await read('viralsweep-before.private.json')
const shopify = await read('orders-current.private.json')
if (!provider.complete || !shopify.complete) throw new Error('Complete snapshots required')
const start = Date.parse('2026-09-11T00:00:01-04:00')
const cutoff = '2026-11-02T17:40:27.161-05:00' // User confirmed November 2 website launch.
const orders = shopify.nodes.filter(order => Date.parse(order.createdAt) >= start && Date.parse(order.createdAt) < Date.parse(cutoff))
  .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
const byName = new Map(orders.map(order => [order.name, order]))
const known = new Map()
const base = /^(\d+) Entries Per \$1 For Order (#\S+) - \$([\d,.]+) Eligible$/i
const backfill = /^Bonus backfill · Order (#\S+) · (\d+)\/\$1 \(\+(\d+)\)$/i
for (const entrant of provider.rows) for (const award of entrant.bonus || []) {
  const match = base.exec(award.title || '')
  const order = match && byName.get(match[2])
  if (!order) continue
  const rate = Number(match[1]), dollars = Math.floor(Number(match[3].replaceAll(',', '')))
  if (![5, 25].includes(rate) || Number(award.entries) !== dollars * rate) throw new Error('Unexpected historical base award')
  const adjustments = (entrant.bonus || []).map(value => ({ value, match: backfill.exec(value.title || '') }))
    .filter(item => item.match?.[1] === order.name)
  if (adjustments.length > 1) throw new Error('Multiple promotional backfills require review')
  for (const adjustment of adjustments) {
    const target = Number(adjustment.match[2])
    // These recorded backfills were calculated against the original 5/$1 base.
    // Some base awards already say 25. Preserve the higher stated rate, without
    // converting a separately stacked bonus into a new 30/$1 or 45/$1 rate.
    if (![10, 25].includes(target) || Number(adjustment.value.entries) !== dollars * (target - 5)
      || Number(adjustment.match[3]) !== Number(adjustment.value.entries)) throw new Error('Unexpected historical backfill')
  }
  const effective = Math.max(rate, ...adjustments.map(item => Number(item.match[2])))
  if (known.has(order.id) && known.get(order.id) !== effective) throw new Error('Conflicting historical rates')
  known.set(order.id, effective)
}
const rates = {}, inferred = []
for (let index = 0; index < orders.length; index++) {
  const order = orders[index]
  let rate = known.get(order.id)
  if (rate === undefined) {
    // The original campaign base is 5; the final pre-launch offer is 25.
    let before = 5, after = 25
    for (let i = index - 1; i >= 0; i--) if (known.has(orders[i].id)) { before = known.get(orders[i].id); break }
    for (let i = index + 1; i < orders.length; i++) if (known.has(orders[i].id)) { after = known.get(orders[i].id); break }
    if (before !== after) throw new Error(`Unresolved historical transition at ${order.name}`)
    rate = before
    inferred.push(order.id)
  }
  rates[order.id] = rate
}
const result = { version: 1, cutoff, snapshotAt: shopify.checkedAt, rates }
await fs.mkdir(new URL('../lib/data/', import.meta.url), { recursive: true })
await fs.writeFile(new URL('../lib/data/giveaway-historical-rates.json', import.meta.url), JSON.stringify(result, null, 2) + '\n')
const counts = {}
for (const rate of Object.values(rates)) counts[rate] = (counts[rate] || 0) + 1
const summary = { orders: orders.length, recordedRateOrders: known.size, continuityInferredOrders: inferred.length, counts, unresolved: 0 }
await fs.writeFile(new URL('historical-rate-coverage.json', directory), JSON.stringify(summary, null, 2) + '\n')
await fs.writeFile(new URL('historical-rate-inference.private.json', directory), JSON.stringify(inferred), { mode: 0o600 })
console.log(JSON.stringify(summary))
