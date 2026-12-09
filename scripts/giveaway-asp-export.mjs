#!/usr/bin/env node
// Urus Giveaway — ASP export join script (draft, ViralSweep path)
//
// Merges ViralSweep's purchase-entry export with the stevewilldoit.com registration list and
// writes the file ASP uses for the drawing. Per the Official Rules, entries ONLY COUNT if the
// entrant also registered — so anyone in ViralSweep who is NOT in the registration list is kept
// in the file but exported with 0 entries (flagged), so ASP can see why.
//
// Usage:
//   node scripts/giveaway-asp-export.mjs --viralsweep vs.csv --registrations reg.csv --out asp-final.csv
//   (add --exploded for one row per entry instead of one weighted row per entrant — see the ASP question)
//   (add --drop-zero to omit unregistered/0-entry rows if ASP asks for that)
//
// No external deps. CONFIRM the column names below once we see the real ViralSweep + registration
// exports — the auto-detect covers common headers but ASP data integrity depends on getting this right.

import { readFileSync, writeFileSync } from 'node:fs'

// ---- column auto-detect candidates (adjust after seeing the real exports) ----
const VS_COLS  = { email: ['email','Email','entrant_email','Entrant Email'], entries: ['entries','Entries','total_entries','Total Entries'], orders: ['orders','orders_count','Orders','order_count'], spend: ['spend','gross_spend','total_spent','Total Spent','Amount Spent'], clawback: ['clawback','clawback_entries','reversed_entries'] }
const REG_COLS = { email: ['email','Email'], first: ['first_name','first','First Name','fname'], last: ['last_name','last','Last Name','lname'], ig: ['ig_handle','instagram','ig','Instagram','Instagram Handle'] }

// ---- tiny CSV parser (handles quotes, commas, CRLF) ----
function parseCSV(text) {
  const rows = []; let row = [], field = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++ } else q = false }
      else field += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (c === '\r') { /* skip */ }
    else field += c
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  return rows.filter(r => r.length && r.some(x => x !== ''))
}
function toObjects(rows) {
  const head = rows[0].map(h => h.trim())
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])))
}
function pick(obj, candidates) {
  for (const c of candidates) if (c in obj) return obj[c]
  // case-insensitive fallback
  const lower = Object.fromEntries(Object.keys(obj).map(k => [k.toLowerCase(), k]))
  for (const c of candidates) if (c.toLowerCase() in lower) return obj[lower[c.toLowerCase()]]
  return ''
}
const normEmail = e => (e || '').trim().toLowerCase()
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

// ---- args ----
const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d }
const has = k => args.includes('--' + k)
const vsPath = opt('viralsweep'), regPath = opt('registrations'), outPath = opt('out', 'asp-final.csv')
if (!vsPath || !regPath) { console.error('Need --viralsweep <file> and --registrations <file>'); process.exit(1) }

// ---- load ----
const vs = toObjects(parseCSV(readFileSync(vsPath, 'utf8')))
const reg = toObjects(parseCSV(readFileSync(regPath, 'utf8')))

const regByEmail = new Map()
for (const r of reg) { const e = normEmail(pick(r, REG_COLS.email)); if (e) regByEmail.set(e, r) }

// ---- join ----
const out = []
let totalEntries = 0, registeredCount = 0, zeroed = 0
for (const v of vs) {
  const email = normEmail(pick(v, VS_COLS.email))
  if (!email) continue
  const earned = parseInt(pick(v, VS_COLS.entries) || '0', 10) || 0
  const r = regByEmail.get(email)
  const registered = !!r
  const finalEntries = registered ? earned : 0   // the rule: no registration => 0 entries
  if (registered) registeredCount++; else if (earned > 0) zeroed++
  totalEntries += finalEntries
  out.push({
    email,
    first_name: registered ? pick(r, REG_COLS.first) : '',
    last_name:  registered ? pick(r, REG_COLS.last) : '',
    total_entries: finalEntries,
    registered: registered ? 'Y' : 'N',
    ig_handle: registered ? pick(r, REG_COLS.ig) : '',
    orders_count: pick(v, VS_COLS.orders),
    gross_spend: pick(v, VS_COLS.spend),
    clawback_entries: pick(v, VS_COLS.clawback),
  })
}

// registered entrants who never purchased (0 earned) — still valid via mail-in? No: mail-in is ASP's.
// They simply won't appear in the ViralSweep purchase export, which is correct here.

const dropZero = has('drop-zero')
const rowsForFile = dropZero ? out.filter(r => r.total_entries > 0) : out

// ---- write ----
const header = ['email','first_name','last_name','total_entries','registered','ig_handle','orders_count','gross_spend','clawback_entries']
let body
if (has('exploded')) {
  // one row per entry — WARNING: at 5/$1 this can be millions of rows. Only if ASP requires it.
  const lines = [['email','first_name','last_name','ig_handle'].join(',')]
  for (const r of rowsForFile) for (let i = 0; i < r.total_entries; i++) lines.push([r.email, r.first_name, r.last_name, r.ig_handle].map(csvCell).join(','))
  body = lines.join('\n')
} else {
  body = [header.join(','), ...rowsForFile.map(r => header.map(h => csvCell(r[h])).join(','))].join('\n')
}
writeFileSync(outPath, body + '\n')

console.log(`Wrote ${outPath}`)
console.log(`Entrants in file: ${rowsForFile.length}  (registered: ${registeredCount}, zeroed-unregistered w/ earned entries: ${zeroed})`)
console.log(`Total counting entries: ${totalEntries}${has('exploded') ? ' (exploded rows)' : ''}`)
console.log('Reconcile totalEntries against Shopify order reports before sending to ASP.')
