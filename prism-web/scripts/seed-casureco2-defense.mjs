//   node scripts/seed-casureco2-defense.mjs             create the demo data
//   node scripts/seed-casureco2-defense.mjs --refresh   re-time live data (run before the defense)
//   node scripts/seed-casureco2-defense.mjs --cleanup   remove everything this script created

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createClient } from '@supabase/supabase-js'
import { randomUUID, randomBytes, createHash, createCipheriv } from 'node:crypto'

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
function loadEnvFile() {
  const file = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    let v = m[2]
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
}
loadEnvFile()
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Run from the folder with .env.local.')
  process.exit(1)
}
const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } })
const args = process.argv.slice(2)
const MODE = args.includes('--cleanup') ? 'cleanup' : args.includes('--refresh') ? 'refresh' : 'seed'
const NO_PHOTOS = args.includes('--no-photos')

const MARKER = '@casureco2-demo.test'
const PASSWORD = 'Casureco#2026'
const COOP_NAME = 'Camarines Sur II Electric Cooperative, Inc.'
const STATE_FILE = path.join(process.cwd(), 'scripts', '.casureco2-demo-state.json')
const NOW = Date.now()
const MIN = 60000
const DAY = 1440
const THRESHOLD = 10
const OVERDUE_AGE = 12
const OVERDUE_MARK = 'single seeded report intended to exceed the response-time threshold'
const MAX_ATTEMPTS = 5

const ISSUE_LABELS = {
  no_power: 'No Power / Total Power Interruption',
  partial_power: 'Partial Power Interruption',
  frequent_interruptions: 'Frequent Power Interruptions',
  low_voltage: 'Low Voltage / Weak Power Supply',
  damaged_power_lines: 'Damaged Power Lines',
  damaged_electric_post: 'Fallen or Damaged Electric Post',
  sparks_or_unusual_sounds: 'Sparks or Unusual Equipment Sounds',
  other: 'Other Concern',
}
const ISSUE_ROTATION = ['no_power', 'partial_power', 'low_voltage', 'frequent_interruptions', 'damaged_power_lines', 'sparks_or_unusual_sounds', 'damaged_electric_post', 'other']
const ISSUE_DETAILS = {
  no_power: ['Walang kuryente sa buong kalye namin simula pa kanina.', 'No electricity in our area since this afternoon. Neighbors are also affected.'],
  partial_power: ['Half of our house has no power while the other circuits still work.', 'Ang ilang saksakan lang ang may kuryente, yung iba wala.'],
  frequent_interruptions: ['The power keeps going off and on several times a day this week.', 'Paulit-ulit na namamatay ang kuryente ngayong linggo.'],
  low_voltage: ['Mahina ang boltahe at pumipitik ang ilaw buong gabi.', 'Voltage is very low. Our refrigerator and fan barely run.'],
  damaged_power_lines: ['A loose service wire is hanging from the pole in front of our house.', 'A fallen tree branch is touching the power lines beside the road.'],
  damaged_electric_post: ['The electric post in front of our house is leaning after the strong wind.', 'May nabaling poste ng kuryente sa tabi ng kalsada.'],
  sparks_or_unusual_sounds: ['Sparks were seen on the transformer near our house before the lights went out.', 'May narinig kaming malakas na pagsabog sa poste, tapos may kislap.'],
  other: ['The streetlight in front of our house stays on all day.', 'Our meter display is blank even though the lights are working.'],
}
const LANDMARKS = ['Beside the barangay hall', 'Near the public market', 'In front of the elementary school', 'Across the parish church', 'Near the basketball court', 'Beside the water refilling station', 'Near the covered court', 'In front of the sari-sari store']
const CHECKLIST = ['Replaced blown fuse cutout', 'Tightened loose service drop', 'Cleared tree branch from line', 'Replaced lightning arrester', 'Tightened jumper at transformer tap', 'Tested voltage at meter', 'Restored supply to feeder section']
const COMMENTS = ['Mabilis ang response ng crew. Salamat po!', 'Okay naman, medyo natagalan lang.', 'Very professional crew.', 'Maraming salamat po sa mabilis na pag-aayos.', 'Nawalan ulit ng ilang minuto matapos ayusin.', 'Thank you for the quick repair.', null, null]
const FIRST = ['Maria', 'Jose', 'Ana', 'Juan', 'Rosa', 'Pedro', 'Luz', 'Ramon', 'Carmen', 'Eduardo', 'Teresa', 'Antonio', 'Elena', 'Miguel', 'Corazon', 'Roberto', 'Lourdes', 'Fernando', 'Gloria', 'Ricardo', 'Josefina', 'Manuel', 'Imelda', 'Gregorio', 'Andres', 'Beatriz', 'Carlo', 'Daniela', 'Emilio', 'Faith', 'Gabriel', 'Hannah', 'Ivan', 'Julia', 'Kevin', 'Laura']
const LAST = ['Santos', 'Reyes', 'Cruz', 'Bautista', 'Ocampo', 'Garcia', 'Mendoza', 'Torres', 'Flores', 'Ramos', 'Aquino', 'Castillo', 'Villanueva', 'Domingo', 'Salazar', 'Pascual', 'Soriano', 'Valdez', 'Dizon', 'Padilla', 'Estrada', 'Lim', 'Tan', 'Hernandez', 'Rivera', 'Morales', 'Santiago', 'Mercado', 'Alvarez', 'Lopez']

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pad = (n, w = 2) => String(n).padStart(w, '0')
const ago = (min) => new Date(NOW - min * MIN).toISOString()
const at = (ms) => new Date(ms).toISOString()
const point = (lat, lng) => `SRID=4326;POINT(${lng} ${lat})`
const warn = (m) => console.warn(`  (warning) ${m}`)
const isTransient = (e) =>
  e?.status === 0 || e?.status === 429 || (e?.status >= 500 && e?.status <= 599) ||
  /fetch failed|network|timeout|timed out|ECONNRESET|ETIMEDOUT|EAI_AGAIN|rate limit|too many/i.test(String(e?.message || e))
// Runs a Supabase call, retries temporary network errors, returns data or throws.
async function q(label, make) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let res
    try { res = await make() } catch (e) { res = { error: e } }
    if (!res.error) return res.data

    if (!isTransient(res.error) || attempt === MAX_ATTEMPTS) {
      console.error(`\nDetailed error in: ${label}`)
      console.error('Error:', res.error)
      console.error('JSON:', JSON.stringify(
        res.error,
        Object.getOwnPropertyNames(res.error),
        2
      ))
      console.error('Cause:', res.error?.cause)

      throw new Error(
        `${label}: ${res.error?.message || JSON.stringify(res.error)}`
      )
    }
    const d = 2000 * attempt
    console.warn(`  Temporary network error (${label}). Retrying in ${d / 1000}s (${attempt + 1}/${MAX_ATTEMPTS})...`)
    await sleep(d)
  }
}
let seedState = 20261205
function rnd() { seedState = (seedState * 1664525 + 1013904223) % 4294967296; return seedState / 4294967296 }
const pick = (a) => a[Math.floor(rnd() * a.length)]
const between = (a, b) => a + rnd() * (b - a)
const manilaNow = new Date(NOW + 8 * 3600 * 1000)
const manilaMinutes = manilaNow.getUTCHours() * 60 + manilaNow.getUTCMinutes()
const hhmm = (off) => { const t = (((manilaMinutes + off) % 1440) + 1440) % 1440; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}` }
const manilaDate = (d = 0) => new Date(NOW + 8 * 3600 * 1000 + d * 86400000).toISOString().slice(0, 10)
function shiftName(start) { const h = Number(start.slice(0, 2)); return h >= 5 && h < 12 ? 'Morning Duty' : h >= 12 && h < 18 ? 'Afternoon Duty' : h >= 18 && h < 22 ? 'Evening Duty' : 'Night Duty' }
function relativeShift(a, b) { const s = hhmm(a); return [{ name: shiftName(s), start: s, end: hhmm(b), days: [0, 1, 2, 3, 4, 5, 6] }] }
function activeWindow(before = 60, after = 180) {
  let s = Math.max(0, manilaMinutes - before), e = Math.min(1439, manilaMinutes + after)
  if (s >= e) { s = 0; e = 1439 }
  const f = (t) => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
  return { start: f(s), end: f(e) }
}

// ---------------------------------------------------------------------------
// Billing connection (AES-256-GCM, iv.tag.data base64: same as the web app)
// ---------------------------------------------------------------------------
function encryptSecret(plain, secretHex) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', Buffer.from(secretHex, 'hex'), iv)
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()])
  return [iv, c.getAuthTag(), enc].map((p) => p.toString('base64')).join('.')
}
function billingSettings() {
  const rawUrl = process.env.SAMPLE_BILLING_URL, apiKey = process.env.SAMPLE_BILLING_KEY
  const header = process.env.SAMPLE_BILLING_HEADER || 'X-api-key', secret = process.env.BILLING_CONFIG_SECRET
  if (!rawUrl || !apiKey) { warn('SAMPLE_BILLING_URL / SAMPLE_BILLING_KEY not set: the Owner WILL see the billing setup popup.'); return {} }
  if (!secret || !/^[0-9a-fA-F]{64}$/.test(secret)) { warn('BILLING_CONFIG_SECRET missing or not 64 hex characters: no billing connection saved.'); return {} }
  let origin
  try { origin = new URL(rawUrl).origin } catch { warn('SAMPLE_BILLING_URL is not a valid URL.'); return {} }
  return { billing_api_url: origin, billing_api_header: header, billing_api_key_encrypted: encryptSecret(apiKey, secret), billing_enabled: true, billing_last_tested_at: new Date().toISOString(), billing_last_test_status: 'connected' }
}

const AREA_OFFICES = [
  'CASURECO II Main Office',
  'CASURECO II Pili Sub-office',
  'CASURECO II Canaman Sub-office',
  'CASURECO II Calabanga Sub-office',
  'CASURECO II Tinambac Sub-office',
]
const HOTLINES = {
  'CASURECO II Main Office': '(054) 473-2000',
  'CASURECO II Pili Sub-office': '0917 555 0201',
  'CASURECO II Canaman Sub-office': '0917 555 0202 / (054) 881-0202',
  'CASURECO II Calabanga Sub-office': '0918 555 0203',
  'CASURECO II Tinambac Sub-office': '0919 555 0204',
}
const PROVINCE = 'Camarines Sur'
const SUB_NAGA = 'San Felipe 20 MVA Substation'
const SUB_PILI = 'Pili 10 MVA Substation'
// [barangay, feeder, lat, lng]   (all Naga City barangays -> Main Office)
const NAGA = [
  ['Abella', 'Feeder 1', 13.625, 123.188], ['Dinaga', 'Feeder 1', 13.626, 123.19], ['Igualdad Interior', 'Feeder 1', 13.623, 123.187],
  ['Lerma', 'Feeder 1', 13.622, 123.189], ['Tabuco', 'Feeder 1', 13.619, 123.188], ['Tinago', 'Feeder 1', 13.62, 123.185], ['San Francisco', 'Feeder 1', 13.624, 123.191],
  ['Bagumbayan Norte', 'Feeder 2', 13.632, 123.196], ['Bagumbayan Sur', 'Feeder 2', 13.629, 123.195], ['Dayangdang', 'Feeder 2', 13.627, 123.194],
  ['Sabang', 'Feeder 2', 13.625, 123.197], ['Sta. Cruz', 'Feeder 2', 13.621, 123.193], ['Concepcion Pequeña', 'Feeder 2', 13.62, 123.199], ['Liboton', 'Feeder 2', 13.618, 123.196],
  ['Balatas', 'Feeder 3', 13.605, 123.202], ['Carolina', 'Feeder 3', 13.614, 123.215], ['Concepcion Grande', 'Feeder 3', 13.6, 123.19],
  ['Mabolo', 'Feeder 3', 13.615, 123.193], ['Peñafrancia', 'Feeder 3', 13.613, 123.199], ['San Felipe', 'Feeder 3', 13.615, 123.208], ['San Isidro', 'Feeder 3', 13.611, 123.203],
  ['Calauag', 'Feeder 4', 13.635, 123.18], ['Cararayan', 'Feeder 4', 13.633, 123.233], ['Del Rosario', 'Feeder 4', 13.577, 123.215], ['Pacol', 'Feeder 4', 13.647, 123.209],
  ['Panicuason', 'Feeder 4', 13.67, 123.285], ['Triangulo', 'Feeder 4', 13.604, 123.198],
]
// [barangay, municipality, office, substation, feeder, lat, lng, extra]
const OUTLYING = [
  ['Poblacion', 'Pili', 1, SUB_PILI, 'Feeder 5', 13.5822, 123.2753], ['San Isidro', 'Pili', 1, SUB_PILI, 'Feeder 5', 13.585, 123.28],
  ['Poblacion', 'Minalabac', 1, SUB_PILI, 'Feeder 5', 13.5754, 123.1665],
  ['Poblacion', 'Canaman', 2, SUB_PILI, 'Feeder 6', 13.6358, 123.1597], ['Poblacion', 'Magarao', 2, SUB_PILI, 'Feeder 6', 13.66, 123.18],
  ['Poblacion', 'Milaor', 2, SUB_PILI, 'Feeder 6', 13.5917, 123.1722],
  ['Poblacion', 'Bombon', 3, SUB_PILI, 'Feeder 7', 13.678, 123.133], ['Poblacion', 'Calabanga', 3, SUB_PILI, 'Feeder 7', 13.7083, 123.2147],
  ['Poblacion', 'Tinambac', 4, SUB_PILI, 'Feeder 7', 13.805, 123.315], ['Poblacion', 'Siruma', 4, SUB_PILI, 'Feeder 7', 13.85, 123.5],
  // one area with no office (shows "Unassigned") and one archived
  ['Sagrada', 'Milaor', null, SUB_PILI, 'Feeder 6', 13.595, 123.178],
  ['Old Site', 'Magarao', 2, SUB_PILI, 'Feeder 6', 13.662, 123.183, { archived: true }],
]
const AREAS = [
  ...NAGA.map(([b, f, lat, lng]) => ({ sub: SUB_NAGA, feeder: f, barangay: b, municipality: 'Naga City', office: 0, lat, lng })),
  ...OUTLYING.map(([b, m, o, s, f, lat, lng, x]) => ({ sub: s, feeder: f, barangay: b, municipality: m, office: o, lat, lng, ...(x || {}) })),
]
const areaIdx = (barangay, muni = 'Naga City') => {
  const i = AREAS.findIndex((a) => a.barangay === barangay && a.municipality === muni)
  if (i < 0) throw new Error(`unknown area ${barangay}`)
  return i
}
const NAGA_IDX = NAGA.map(([b]) => areaIdx(b))
const OUT_IDX = AREAS.map((a, i) => i).filter((i) => AREAS[i].municipality !== 'Naga City' && AREAS[i].office !== null && !AREAS[i].archived)

// schedule: on | off | none | fixed | overnight ; online = fresh location signal
const LINEMEN = [
  { first: 'Rico', last: 'Dela Cruz', office: 0, schedule: 'on', online: true, base: [13.6265, 123.1945] },      // on duty, fresh signal
  { first: 'Joel', last: 'Mercado', office: 0, schedule: 'on', online: true, base: [13.617, 123.195] },          // on duty, fresh signal
  { first: 'Ben', last: 'Navarro', office: 2, schedule: 'on', online: false, base: [13.6358, 123.16] },          // on duty, NO SIGNAL
  { first: 'Mario', last: 'Santos', office: 1, schedule: 'off', online: true, base: [13.583, 123.276] },         // OFF SCHEDULE
  { first: 'Allan', last: 'Ocampo', office: 0, schedule: 'none', online: true, base: [13.622, 123.19] },        // no schedule
  { first: 'Dennis', last: 'Villar', office: 3, schedule: 'off', online: true, oncall: true, base: [13.708, 123.215] }, // off shift but ON-CALL
  { first: 'Nestor', last: 'Quiambao', office: 0, schedule: 'overnight', online: true, base: [13.61, 123.2] },   // overnight shift
  { first: 'Edgar', last: 'Pineda', office: 4, schedule: 'none', online: false, inactive: true, base: [13.805, 123.315] }, // deactivated
]
function scheduleFor(kind) {
  if (kind === 'on') return relativeShift(-180, 300)
  if (kind === 'off') return relativeShift(180, 660)
  if (kind === 'overnight') return [{ name: 'Night Duty', start: '22:00', end: '06:00', days: [0, 1, 2, 3, 4, 5, 6] }]
  return []
}

function crc32(buf) { let c = 0xffffffff; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return (c ^ 0xffffffff) >>> 0 }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]) }
function makePng(w, h, sky, ground) {
  const stride = w * 3 + 1, raw = Buffer.alloc(stride * h), hz = Math.floor(h * 0.78), cx = Math.floor(w * 0.55)
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0
    for (let x = 0; x < w; x++) {
      let [r, g, b] = ground
      if (y < hz) { const t = y / hz; r = Math.round(sky[0] * (1 - t * 0.3)); g = Math.round(sky[1] * (1 - t * 0.2)); b = Math.round(sky[2] * (1 - t * 0.1)) }
      if ((Math.abs(x - cx) <= 5 && y > h * 0.12) || (y >= h * 0.2 && y <= h * 0.2 + 7 && Math.abs(x - cx) <= 90)) { r = 55; g = 45; b = 40 }
      const o = y * stride + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
function makeWav(seconds = 2) {
  const rate = 8000, n = rate * seconds, buf = Buffer.alloc(44 + n)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34); buf.write('data', 36); buf.writeUInt32LE(n, 40)
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(18 * Math.sin((2 * Math.PI * 440 * i) / rate))
  return buf
}
const PNG = { report: makePng(640, 360, [150, 170, 200], [90, 100, 85]), proof: makePng(640, 360, [170, 195, 220], [95, 110, 90]), advisory: makePng(640, 360, [200, 205, 215], [110, 115, 100]), logo: makePng(256, 256, [15, 75, 162], [2, 43, 103]) }
const WAV = makeWav()
const REAL_VIDEO = path.join(process.cwd(), 'scripts', 'demo-assets', 'report.mp4')
let mediaWarned = false
async function upload(bucket, filePath, buffer, contentType) {
  if (NO_PHOTOS) return null
  const { error } = await sb.storage.from(bucket).upload(filePath, buffer, { contentType, upsert: true })
  if (error) { if (!mediaWarned) { warn(`media upload skipped (${error.message}).`); mediaWarned = true } return null }
  return filePath
}
const uploadPng = (bucket, p, buf) => upload(bucket, p, buf, 'image/png')

async function uploadVideo(bucket, p) {
  if (!fs.existsSync(REAL_VIDEO)) { if (!mediaWarned) { warn('scripts/demo-assets/report.mp4 not found: videos upload as placeholders that will not play.'); mediaWarned = true } return upload(bucket, p, Buffer.from('placeholder'), 'video/mp4') }
  return upload(bucket, p, fs.readFileSync(REAL_VIDEO), 'video/mp4')
}
const CASURECO_IMAGE_FILE = path.join(
  process.cwd(),
  'scripts',
  'demo-assets',
  'casureco2-logo.png'
)

async function uploadCasurecoImage(bucket, filePath) {
  if (NO_PHOTOS) return null

  if (!fs.existsSync(CASURECO_IMAGE_FILE)) {
    throw new Error(
      `CASURECO II image not found: ${CASURECO_IMAGE_FILE}`
    )
  }

  return upload(
    bucket,
    filePath,
    fs.readFileSync(CASURECO_IMAGE_FILE),
    'image/png'
  )
}

// ---------------------------------------------------------------------------
// Advisories (key = title; refresh uses dayOffset to re-date them)
// ---------------------------------------------------------------------------
function advisoryList() {
  const w = activeWindow(60, 180), u = activeWindow(45, 600)
  return [
    { cat: 'power_interruption', title: 'Scheduled Maintenance: Feeder 6 Line Upgrade', desc: 'Crews are upgrading conductors along Feeder 6 (Canaman, Magarao, Milaor). Expect brief interruptions.', off: 0, start: w.start, end: w.end, photo: true, active: true, t: [['feeder', 'Feeder 6']] },
    { cat: 'unscheduled_interruption', title: 'Unscheduled Interruption: Pili Substation Tripping', desc: 'An unscheduled outage affects Pili. Crews are on site. The restoration time is not yet known.', off: 0, start: u.start, end: null, unscheduled: true, t: [['municipality', 'Pili']] },
    { cat: 'power_interruption', title: 'Power Interruption: Naga City Line Inspection', desc: 'Routine inspection of lines in the listed barangays. Brief interruptions may occur.', off: 1, start: '08:00', end: '12:00', t: [['barangay', 'Abella (Naga City)'], ['barangay', 'Dinaga (Naga City)']] },
    { cat: 'power_interruption', title: 'Pole Replacement in Poblacion', desc: 'Replacement of aging poles. Note: two towns share the barangay name Poblacion; only Canaman is targeted.', off: 3, start: '09:00', end: '15:00', t: [['barangay', 'Poblacion (Canaman)']] },
    { cat: 'power_interruption', title: 'Tree Trimming in Naga City', desc: 'Trimming of trees near lines to prevent outages in the rainy season.', off: -3, start: '08:00', end: '11:00', t: [['municipality', 'Naga City']] },
    { cat: 'power_interruption', title: 'Cooperative-wide System Maintenance', desc: 'Scheduled maintenance across the whole cooperative.', off: -9, start: '22:00', end: '23:59', t: [['entire_cooperative', null]] },
    { cat: 'power_rates', title: 'Power Rates: current month', desc: '(filled in below from the rates)', off: -2, start: '00:00', end: '23:59', allDay: true, rates: true, photo: true, t: [['entire_cooperative', null]] },
    { cat: 'collection_payment', title: 'Collection Schedule: Naga City Barangays', desc: 'Our collectors will visit the barangays of Naga City on the listed dates. Please prepare your bills.', off: 2, start: '00:00', end: '23:59', allDay: true, t: [['municipality', 'Naga City']] },
    { cat: 'programs', title: 'Free Electrical Safety Seminar', desc: 'A free seminar on household electrical safety for member-consumers. Bring a valid ID.', off: 5, start: '00:00', end: '23:59', allDay: true, photo: true, t: [['entire_cooperative', null]] },
    { cat: 'announcement', title: 'Office Hours During the Holiday Season', desc: 'Our offices will observe adjusted hours. Hotlines remain available for emergencies.', off: -1, start: '00:00', end: '23:59', allDay: true, t: [['entire_cooperative', null]] },
    { cat: 'power_interruption', title: 'Archived: Old Maintenance Notice', desc: 'An older notice that was archived by the supervisor.', off: -20, start: '08:00', end: '10:00', archived: true, t: [['municipality', 'Naga City']] },
  ]
}
const FAQS = [
  { c: 'outages', q: 'What should I do when there is a power outage in my area?', a: 'First check if your neighbors also have no power. If they do, report it in the PRISM app with your location and a photo.', k: 'walang kuryente, no power, blackout, brownout', qt: 'Ano ang gagawin kapag nawalan ng kuryente sa amin?', at: 'Tingnan muna kung wala ring kuryente ang mga kapitbahay. Kung gayon, i-report ito sa PRISM app kasama ang lokasyon at larawan.' },
  { c: 'outages', q: 'How long does it take to restore power?', a: 'It depends on the cause and the number of affected households. Reports are targeted for dispatch within 10 minutes.', k: 'restoration, how long, gaano katagal', qt: 'Gaano katagal bago maibalik ang kuryente?', at: 'Depende sa sanhi at sa dami ng apektadong tahanan. Target na maipasa sa crew ang report sa loob ng 10 minuto.' },
  { c: 'outages', q: 'Where can I see scheduled power interruptions?', a: 'Open the Advisories section of the app. It lists upcoming interruptions for your barangay, municipality or feeder.', k: 'advisory, schedule, maintenance', qt: null, at: null },
  { c: 'outages', q: 'Is it safe to go near a fallen power line?', a: 'No. Stay at least 10 meters away, keep others away, and report it immediately.', k: 'fallen line, safety, nahulog na kable', qt: null, at: null },
  { c: 'billing', q: 'How do I register my account number?', a: 'Enter your account number when registering or adding an account in the app. Your cooperative checks it against its billing records.', k: 'account number, link account, bill', qt: 'Paano ko ilalagay ang aking account number?', at: 'Ilagay ang account number sa pagpaparehistro o sa Billing ng app. Ito ay susuriin ng kooperatiba.' },
  { c: 'billing', q: 'Why is my bill higher this month?', a: 'Your bill depends on your kWh consumption and the current rate. Compare your meter readings with last month.', k: 'mataas na bill, high bill, consumption', qt: 'Bakit mas mataas ang bill ko ngayong buwan?', at: 'Nakadepende ang bill sa konsumo at sa kasalukuyang rate. Ihambing ang meter reading sa nakaraang buwan.' },
  { c: 'billing', q: 'Where can I pay my electric bill?', a: 'At any area office, accredited payment centers and partner banks. Bring your bill or account number.', k: 'pay bill, payment, bayad', qt: 'Saan ako puwedeng magbayad ng kuryente?', at: 'Sa area office, payment centers at partner banks. Dalhin ang bill o account number.' },
  { c: 'technical', q: 'Why are my lights flickering?', a: 'Flickering can be caused by a loose connection, a failing transformer, or heavy load. If it repeats, file a report.', k: 'flickering, pumipitik, dim lights', qt: 'Bakit pumipitik ang ilaw ko?', at: 'Maaaring maluwag na koneksyon, sirang transformer o sobrang karga. Kung paulit-ulit, mag-report.' },
  { c: 'technical', q: 'What causes low voltage?', a: 'Overloaded lines, long distance from the transformer, or loose connections. Report it so the office can measure voltage at your meter.', k: 'low voltage, mahina ang kuryente', qt: null, at: null },
  { c: 'technical', q: 'How do I request a meter inspection?', a: 'Visit your area office or send a question through the FAQ section of the app.', k: 'meter, inspection, metro', qt: null, at: null },
  { c: 'meter', q: 'How do I read my electric meter?', a: 'Read the digits left to right and ignore the red digit. The difference from last month is your consumption.', k: 'meter reading, basa ng metro', qt: 'Paano basahin ang metro ng kuryente?', at: 'Basahin mula kaliwa pakanan at huwag isama ang pulang digit.' },
  { c: 'meter', q: 'What if my meter display is blank?', a: 'Report it as Other Concern with a photo so a technician can check the meter.', k: 'blank meter, patay ang metro', qt: null, at: null, archived: true },
  { c: 'billing', q: 'Is there an installment option for large bills?', a: 'Please visit your area office to ask about available arrangements.', k: 'installment, hulugan', qt: null, at: null, archived: true },
]

// ---------------------------------------------------------------------------
// SEED
// ---------------------------------------------------------------------------
async function seed() {
  console.log('Creating the CASURECO II demo in 5 seconds. Press Ctrl+C to cancel...')
  await sleep(5000)
  const lc = await q('look for existing coops', () => sb.from('cooperatives').select('id').like('official_email', `%${MARKER}`))
  const lu = await q('look for existing users', () => sb.from('users').select('id').like('email', `%${MARKER}`))
  const ls = await q('look for existing superadmin', () => sb.from('super_admins').select('id').like('email', `%${MARKER}`))
  if (lc.length || lu.length || ls.length) { console.error('Demo data already exists. Run with --cleanup first.'); process.exit(1) }

  // ---- 1. Cooperatives ----------------------------------------------------
  console.log('1/9  Cooperatives and Superadmin history')
  const coop = await q('create coop', () => sb.from('cooperatives').insert({ cooperative_name: COOP_NAME, office_address: 'Del Rosario', municipality: 'Naga City', province: PROVINCE, contact_number: '(054) 473-2000', official_email: `info${MARKER}`, created_at: ago(60 * DAY) }).select().single())
  const coopId = coop.id
  await q('activate coop', () => sb.from('cooperatives').update({ status: 'Active' }).eq('id', coopId))
  // history: pending -> active -> deactivated -> reactivated
  const have = await q('read coop logs', () => sb.from('cooperative_status_logs').select('previous_status,new_status').eq('cooperative_id', coopId))
  const wanted = [
    { cooperative_id: coopId, previous_status: null, new_status: 'Pending Approval', changed_at: ago(60 * DAY) },
    { cooperative_id: coopId, previous_status: 'Pending Approval', new_status: 'Active', changed_at: ago(59 * DAY) },
    { cooperative_id: coopId, previous_status: 'Active', new_status: 'Deactivated', changed_at: ago(40 * DAY) },
    { cooperative_id: coopId, previous_status: 'Deactivated', new_status: 'Active', changed_at: ago(38 * DAY) },
  ].filter((w) => !have.some((h) => h.previous_status === w.previous_status && h.new_status === w.new_status))
  if (wanted.length) await q('coop history', () => sb.from('cooperative_status_logs').insert(wanted))
  const logoPath = await uploadCasurecoImage(
    'coop-logos',
    `${coopId}/casureco-logo-${NOW}.png`
  )
  if (logoPath) await q('logo url', () => sb.from('cooperatives').update({ logo_url: sb.storage.from('coop-logos').getPublicUrl(logoPath).data.publicUrl }).eq('id', coopId))

  async function otherCoop(name, muni, province, status, ageDays, reason) {
    const c = await q(`create ${name}`, () => sb.from('cooperatives').insert({ cooperative_name: name, office_address: `${muni} Poblacion`, municipality: muni, province, contact_number: '(052) 555-0300', official_email: `${muni.toLowerCase().replace(/\s/g, '')}${MARKER}`, created_at: ago(ageDays * DAY) }).select().single())
    await q('history', () => sb.from('cooperative_status_logs').insert({ cooperative_id: c.id, previous_status: null, new_status: 'Pending Approval', changed_at: ago(ageDays * DAY) }))
    if (status !== 'Pending Approval') {
      await q('status', () => sb.from('cooperatives').update({ status, ...(reason ? { rejection_reason: reason } : {}) }).eq('id', c.id))
      if (status === 'Deactivated') {
        await q('h', () => sb.from('cooperative_status_logs').insert([{ cooperative_id: c.id, previous_status: 'Pending Approval', new_status: 'Active', changed_at: ago((ageDays - 1) * DAY) }, { cooperative_id: c.id, previous_status: 'Active', new_status: 'Deactivated', changed_at: ago(3 * DAY) }]))
      } else {
        await q('h', () => sb.from('cooperative_status_logs').insert({ cooperative_id: c.id, previous_status: 'Pending Approval', new_status: status, changed_at: ago((ageDays - 1) * DAY) }))
      }
    }
    return c
  }
  await otherCoop('Albay Rural Electric Cooperative, Inc.', 'Legazpi City', 'Albay', 'Pending Approval', 2)
  await otherCoop('Sorsogon Electric Cooperative, Inc.', 'Sorsogon City', 'Sorsogon', 'Pending Approval', 1)
  await otherCoop('Catanduanes Electric Cooperative, Inc.', 'Virac', 'Catanduanes', 'Rejected', 9, 'The registration documents were incomplete. Please attach your business permit and resubmit.')
  await otherCoop('Masbate Electric Cooperative, Inc.', 'Masbate City', 'Masbate', 'Deactivated', 30)

  // ---- 2. Settings --------------------------------------------------------
  console.log('2/9  Settings, hotlines, billing connection')
  await q('settings', () => sb.from('cooperative_settings').upsert({ cooperative_id: coopId, area_offices: AREA_OFFICES, area_office_hotlines: HOTLINES, faq_categories: ['billing', 'technical', 'outages', 'meter'], response_time_threshold_minutes: THRESHOLD, resolution_target_minutes: 240, ...billingSettings() }, { onConflict: 'cooperative_id' }))

  // ---- 3. Service areas ---------------------------------------------------
  console.log('3/9  Service areas')
  await q('service areas', () => sb.from('service_areas').insert(AREAS.map((a) => ({ cooperative_id: coopId, substation: a.sub, feeder: a.feeder, barangay: a.barangay, municipality: a.municipality, province: PROVINCE, area_office: a.office === null ? null : AREA_OFFICES[a.office], archived_at: a.archived ? ago(5 * DAY) : null }))))

  // ---- 4. People ----------------------------------------------------------
  console.log('4/9  Accounts')
  const TARGET_FEEDER3_ACCOUNTS = [
    { email: 'reporter065', account: '02-3497-171', barangay: 'Balatas', zone: 'Zone 1' },
    { email: 'consumer015', account: '02-3105-115', barangay: 'Balatas', zone: 'Zone 1' },
    { email: 'reporter067', account: '02-3511-173', barangay: 'Balatas', zone: 'Zone 3' },
    { email: 'reporter068', account: '02-3518-174', barangay: 'Balatas', zone: 'Zone 4' },
    { email: 'reporter057', account: '02-3441-163', barangay: 'Balatas', zone: 'Zone 3' },
    { email: 'reporter059', account: '02-3455-165', barangay: 'Balatas', zone: 'Zone 5' },
    { email: 'reporter060', account: '02-3462-166', barangay: 'Balatas', zone: 'Zone 1' },
    { email: 'consumer016', account: '02-3112-116', barangay: 'Balatas', zone: 'Zone 2' },
    { email: 'reporter058', account: '02-3448-164', barangay: 'Balatas', zone: 'Zone 4' },
    { email: 'reporter056', account: '02-3434-162', barangay: 'Balatas', zone: 'Zone 2' },
    { email: 'reporter052', account: '02-3406-158', barangay: 'Balatas', zone: 'Zone 3' },
    { email: 'consumer017', account: '02-3119-117', barangay: 'Balatas', zone: 'Zone 3' },
    { email: 'consumer018', account: '02-3126-118', barangay: 'Balatas', zone: 'Zone 4' },
    { email: 'reporter074', account: '02-3560-180', barangay: 'Balatas', zone: 'Zone 5' },
    { email: 'reporter055', account: '02-3427-161', barangay: 'Balatas', zone: 'Zone 1' },
    { email: 'reporter049', account: '02-3385-155', barangay: 'Balatas', zone: 'Zone 5' },
    { email: 'consumer019', account: '02-3133-119', barangay: 'Balatas', zone: 'Zone 5' },
    { email: 'consumer020', account: '02-3140-120', barangay: 'Balatas', zone: 'Zone 1' },
    { email: 'reporter053', account: '02-3413-159', barangay: 'Balatas', zone: 'Zone 4' },
    { email: 'reporter048', account: '02-3378-154', barangay: 'Balatas', zone: 'Zone 4' },
    { email: 'consumer021', account: '02-3147-121', barangay: 'Balatas', zone: 'Zone 2' },
  ]

  let accountPool = []
  if (process.env.CASURECO2_ACCOUNTS_FILE) {
    try { accountPool = JSON.parse(fs.readFileSync(process.env.CASURECO2_ACCOUNTS_FILE, 'utf8')) } catch (e) { warn(`could not read accounts file: ${e.message}`) }
  } else warn('No CASURECO2_ACCOUNTS_FILE: generated account numbers will NOT exist in the billing service (bill viewing will fail).')
  let counter = 0, phone = 0, acctN = 0
  const normalizeAccountNumber = (value) => String(value ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
  // Feeder 3 demo accounts are fixed identities. Never let an automatically
  // generated consumer or extra billing link take one of these account numbers.
  const reservedFeeder3AccountNumbers = new Set(
    TARGET_FEEDER3_ACCOUNTS.map((row) => normalizeAccountNumber(row.account))
  )
  const issuedAccountNumbers = new Set(reservedFeeder3AccountNumbers)
  const nextAccount = () => {
    while (true) {
      acctN += 1
      const candidate = accountPool[acctN - 1] || `02-${3000 + acctN * 7}-${100 + acctN}`
      const normalized = normalizeAccountNumber(candidate)
      if (!normalized || issuedAccountNumbers.has(normalized)) continue
      issuedAccountNumbers.add(normalized)
      return candidate
    }
  }

  // If Auth commits a user but the response is lost, a retry must find and reuse
  // that same account instead of treating it as a new registration.
  async function findAuthUserByEmail(email) {
    for (let page = 1; page <= 20; page++) {
      const data = await q(`look up auth user ${email}`, () => sb.auth.admin.listUsers({ page, perPage: 1000 }))
      const found = (data.users || []).find((u) => String(u.email || '').toLowerCase() === email.toLowerCase())
      if (found) return found
      if ((data.users || []).length < 1000) return null
    }
    return null
  }

  async function createAuthUserSafely({ email, first, last, phoneNumber, token }) {
    const payload = {
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: {
        cooperative_id: coopId,
        first_name: first,
        last_name: last,
        phone_number: phoneNumber,
        user_type: 'consumer',
        registration_claim_token: token,
      },
    }
    const attempts = 8
    for (let attempt = 1; attempt <= attempts; attempt++) {
      let result
      try {
        result = await sb.auth.admin.createUser(payload)
      } catch (error) {
        result = { data: null, error }
      }
      if (!result.error && result.data?.user) return result.data.user

      const error = result.error || new Error('Supabase Auth did not return a user.')
      const alreadyExists = /already registered|already exists|user already/i.test(
        `${error.message || ''} ${error.code || ''}`
      )
      if (isTransient(error) || alreadyExists) {
        const existing = await findAuthUserByEmail(email)
        if (existing) {
          if (existing.user_metadata?.cooperative_id !== coopId) {
            throw new Error(`Auth account ${email} already exists outside this demo cooperative; refusing to reuse it.`)
          }
          return existing
        }
        if (alreadyExists || attempt === attempts || !isTransient(error)) {
          console.error(`\nDetailed Auth error for ${email}:`, error)
          throw new Error(`Could not safely create or recover Auth account ${email}: ${error.message || 'unknown Auth error'}`)
        }
        const delay = Math.min(2000 * attempt, 15000)
        console.warn(`  Temporary Auth error (${email}). Retrying in ${delay / 1000}s (${attempt + 1}/${attempts})...`)
        await sleep(delay)
        continue
      }

      console.error(`\nDetailed Auth error for ${email}:`, error)
      throw new Error(`Auth account ${email}: ${error.message || 'unknown Auth error'}`)
    }
    throw new Error(`Auth account ${email}: retry limit reached.`)
  }

  async function createUser({ email, first, last, type, area = AREAS[0], zone = 'Zone 1', account = null }) {
    phone += 1
    const token = randomUUID() + randomUUID()
    const acc = account || `STAFF-${pad(phone, 4)}`
    issuedAccountNumbers.add(normalizeAccountNumber(acc))
    await q('claim', () => sb.from('consumer_registration_claims').insert({ token_hash: createHash('sha256').update(token).digest('hex'), cooperative_id: coopId, normalized_account_number: normalizeAccountNumber(acc), account_number: acc, account_id: randomUUID(), meter_number: `MTR-${pad(phone, 5)}`, first_name: first, last_name: last, municipality: area.municipality, barangay: area.barangay, zone, account_type: 'residential', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 10 * MIN).toISOString() }))
    const user = await createAuthUserSafely({ email, first, last, phoneNumber: `0999${pad(7000000 + phone, 7)}`, token })
    if (type !== 'consumer') {
      await q('rm link', () => sb.from('consumer_bill_links').delete().eq('consumer_id', user.id))
      await q('rm consumer', () => sb.from('consumer').delete().eq('profile_id', user.id))
      await q('promote', () => sb.from('users').update({ user_type: type, updated_at: new Date().toISOString() }).eq('id', user.id))
    }
    return user.id
  }
  const staff = async (key, first, last, access, owner = false) => {
    const id = await createUser({ email: `${key}${MARKER}`, first, last, type: 'supervisor' })
    await q('supervisor row', () => sb.from('supervisor').insert({ profile_id: id, is_owner: owner, feature_access: access }))
    return id
  }
  const ownerId = await staff('owner', 'Marissa', 'Villanueva', [], true)
  await staff('dispatch', 'Paolo', 'Hernandez', ['dispatch'])
  await staff('advisories', 'Katrina', 'Bonifacio', ['advisories'])
  await staff('faq', 'Leonardo', 'Abad', ['faq'])
  await staff('noaccess', 'Rowena', 'Cabral', [])
  // Superadmin: created through the same path, then its temporary users row is removed
  const saId = await createUser({ email: `superadmin${MARKER}`, first: 'Platform', last: 'Admin', type: 'consumer' })
  await q('sa rm link', () => sb.from('consumer_bill_links').delete().eq('consumer_id', saId))
  await q('sa rm consumer', () => sb.from('consumer').delete().eq('profile_id', saId))
  await q('sa rm user', () => sb.from('users').delete().eq('id', saId))
  await q('super_admins', () => sb.from('super_admins').insert({ id: saId, first_name: 'Platform', last_name: 'Admin', email: `superadmin${MARKER}`, is_active: true }))

  const linemen = []
  for (let i = 0; i < LINEMEN.length; i++) {
    const L = LINEMEN[i]
    const id = await createUser({ email: `lineman${i + 1}${MARKER}`, first: L.first, last: L.last, type: 'lineman' })
    await q('lineman row', () => sb.from('lineman').insert({ profile_id: id, assigned_area_office: AREA_OFFICES[L.office], company_id_number: `CS2-${pad(i + 1, 4)}`, location: point(L.base[0], L.base[1]), location_updated_at: L.online ? ago(2) : ago(180), schedule: scheduleFor(L.schedule), duty_override_until: L.oncall ? at(NOW + 8 * 60 * MIN) : null }))
    if (L.inactive) await q('deactivate lineman', () => sb.from('users').update({ is_active: false }).eq('id', id))
    linemen.push({ id, office: L.office, first: L.first, last: L.last, inactive: !!L.inactive })
  }
  const activeLinemen = linemen.filter((l) => !l.inactive)
  const linemanForArea = (ai, n = 0) => { const pool = activeLinemen.filter((l) => l.office === AREAS[ai].office); const p = pool.length ? pool : activeLinemen; return p[n % p.length] }

  const consumers = []
  const byArea = AREAS.map(() => [])
  async function newConsumer(ai, label, first, last) {
    counter += 1
    const area = AREAS[ai]
    const f = first || FIRST[counter % FIRST.length], l = last || LAST[(counter * 7 + 3) % LAST.length]
    const zone = `Zone ${1 + (counter % 5)}`
    const account = nextAccount()
    const email = `${label}${pad(counter, 3)}${MARKER}`
    const id = await createUser({ email, first: f, last: l, type: 'consumer', area, zone, account })
    await q('consumer row', () => sb.from('consumer').update({ zone, barangay: area.barangay, municipality: area.municipality, feeder: area.feeder }).eq('profile_id', id))
    const c = { id, first: f, last: l, ai, zone, account, email }
    consumers.push(c); byArea[ai].push(c)
    return c
  }
  // base consumers: one per live area (the 4th loop gives Naga a second consumer)
  const liveIdx = AREAS.map((a, i) => i).filter((i) => !AREAS[i].archived)
  for (const ai of liveIdx) {
    await newConsumer(ai, 'consumer', ai === NAGA_IDX[0] ? 'Maria' : null, ai === NAGA_IDX[0] ? 'Santos' : null)
    if (consumers.length % 10 === 0) console.log(`      ${consumers.length} consumers`)
  }
  for (const ai of NAGA_IDX.slice(0, 8)) await newConsumer(ai, 'consumer')
  const walkthrough = byArea[NAGA_IDX[0]][0] // Maria Santos (Abella): in-progress + resolved rated + resolved unrated
  // consumers with several linked accounts
  for (const c of consumers.slice(1, 4)) {
    for (let k = 0; k < 2; k++) {
      const account = nextAccount()
      try {
        await q('extra link', () => sb.from('consumer_bill_links').insert({ consumer_id: c.id, account_number: account, account_name: `${c.first} ${c.last}`, account_type: k ? 'commercial' : 'residential', status: 'approved', approved_at: ago(10 * DAY), cooperative_id: coopId, normalized_account_number: account.replace(/[^a-zA-Z0-9]/g, '').toUpperCase(), is_primary: false, municipality: AREAS[c.ai].municipality, barangay: AREAS[c.ai].barangay, zone: c.zone, feeder: AREAS[c.ai].feeder }))
      } catch (e) { warn(`extra billing link skipped: ${e.message}`) }
    }
  }

  const targetConsumersByEmail = new Map(consumers.map((c) => [c.email, c]))
  for (let i = 0; i < TARGET_FEEDER3_ACCOUNTS.length; i++) {
    const row = TARGET_FEEDER3_ACCOUNTS[i]
    const ai = areaIdx(row.barangay)
    const area = AREAS[ai]
    const email = `${row.email}${MARKER}`
    let c = targetConsumersByEmail.get(email)
    if (!c) {
      nextAccount()
      const first = FIRST[(i * 3 + 5) % FIRST.length]
      const last = LAST[(i * 7 + 9) % LAST.length]
      const id = await createUser({ email, first, last, type: 'consumer', area, zone: row.zone, account: row.account })
      await q('target consumer row', () => sb.from('consumer').update({ zone: row.zone, barangay: area.barangay, municipality: area.municipality, feeder: area.feeder }).eq('profile_id', id))
      c = { id, first, last, ai, zone: row.zone, account: row.account, email }
      consumers.push(c); byArea[ai].push(c)
      targetConsumersByEmail.set(email, c)
    } else {
      const previousAi = c.ai
      if (previousAi !== ai) {
        byArea[previousAi] = byArea[previousAi].filter((existing) => existing.id !== c.id)
        byArea[ai].push(c)
      }
      c.ai = ai; c.zone = row.zone; c.account = row.account
      await q('target consumer metadata', () => sb.from('consumer').update({ zone: row.zone, barangay: area.barangay, municipality: area.municipality, feeder: area.feeder }).eq('profile_id', c.id))
      await q('target billing account', () => sb.from('consumer_bill_links').update({ account_number: row.account, normalized_account_number: row.account.replace(/[^a-zA-Z0-9]/g, '').toUpperCase(), municipality: area.municipality, barangay: area.barangay, zone: row.zone, feeder: area.feeder }).eq('consumer_id', c.id).eq('cooperative_id', coopId))
    }
  }
  for (const row of TARGET_FEEDER3_ACCOUNTS) {
    if (!targetConsumersByEmail.has(`${row.email}${MARKER}`)) throw new Error(`Missing target Feeder 3 account ${row.email}`)
  }

  // ---- Job order helpers -------------------------------------------------
  function stepsTo(final, assignedMs, repairMin) {
    const plan = [['on_the_way', assignedMs + between(3, 8) * MIN], ['arrived_at_site', assignedMs + between(15, 25) * MIN], ['in_progress', assignedMs + between(26, 30) * MIN], ['fixed', assignedMs + (repairMin - 2) * MIN], ['resolved', assignedMs + repairMin * MIN]]
    return plan.slice(0, plan.findIndex(([s]) => s === final) + 1).map(([status, atMs]) => ({ status, atMs }))
  }
  async function runJob({ reportId = null, masterId = null, lineman, assignedAgo, final, repairMin = 90, reopen = null, media = false, note = null }) {
    const assignmentId = randomUUID(), assignedMs = NOW - assignedAgo * MIN
    const reachesFixed = final === 'fixed' || final === 'resolved'
    const proof = reachesFixed && media
    ? await uploadCasurecoImage(
        'assignment-proofs',
        `${coopId}/${assignmentId}.png`
      )
    : null
    const voice = reachesFixed && media ? await upload('assignment-proofs', `${coopId}/${assignmentId}.wav`, WAV, 'audio/wav') : null
    const video = reachesFixed && media ? await uploadVideo('assignment-proofs', `${coopId}/${assignmentId}.mp4`) : null
    const noteText = note || `Completion checklist: ${pick(CHECKLIST)}; ${pick(CHECKLIST)}.`
    const steps = stepsTo(final, assignedMs, repairMin).map((s) => {
      if (s.status === 'fixed') return { ...s, patch: { photo_url: proof, voice_record: voice, video_url: video, repair_note: noteText } }
      if (s.status === 'resolved') return { ...s, patch: { completed_at: at(s.atMs) }, before: () => q('QA approval', () => sb.from('qa_reviews').insert({ assignment_id: assignmentId, reviewer_id: ownerId, reviewer_type: 'supervisor', decision: 'approved' })) }
      return s
    })
    await q('job order', () => sb.from('job_assignments').insert({ assignment_id: assignmentId, report_id: reportId, master_id: masterId, lineman_id: lineman.id, status: 'assigned', assigned_at: at(assignedMs), ...(reopen ? { reopen_reason: reopen.reason, reopen_source: reopen.source, reopened_by: ownerId } : {}) }))
    for (const s of steps) {
      if (s.before) await s.before()
      await q(`job -> ${s.status}`, () => sb.from('job_assignments').update({ status: s.status, ...(s.patch || {}) }).eq('assignment_id', assignmentId))
    }
    if (steps.length) {
      const logs = await q('read logs', () => sb.from('job_assignment_status_logs').select('id').eq('assignment_id', assignmentId).order('changed_at', { ascending: true }))
      for (let i = 0; i < logs.length && i < steps.length; i++) await q('time log', () => sb.from('job_assignment_status_logs').update({ changed_at: at(steps[i].atMs) }).eq('id', logs[i].id))
    }
    return { assignmentId, completedMs: assignedMs + repairMin * MIN }
  }
  let ratingSkips = 0
  async function confirmAndRate(assignmentId, consumer, lineman, completedMs, rating, comment) {
    try {
      const confirmMs = Math.min(completedMs + between(2, 14) * 60 * MIN, NOW - 30 * MIN)
      await q('confirm', () => sb.from('qa_reviews').insert({ assignment_id: assignmentId, reviewer_id: consumer.id, reviewer_type: 'consumer', decision: 'approved', reviewed_at: at(confirmMs) }))
      await q('rating', () => sb.from('job_ratings').insert({ assignment_id: assignmentId, consumer_id: consumer.id, lineman_id: lineman.id, rating, comment: comment || null, created_at: at(Math.min(confirmMs + 20 * MIN, NOW - 10 * MIN)) }))
    } catch (e) { ratingSkips++; if (ratingSkips <= 2) warn(`rating skipped: ${e.message}`) }
  }

  // ---- 5. Reports ---------------------------------------------------------
  console.log('5/9  Reports and job orders (the long step)')
  const year = new Date(NOW).getUTCFullYear()
  const A = (b, m = 'Naga City') => areaIdx(b, m)
  const SPECS = []
  const add = (s) => SPECS.push(s)
  // Exact household locations for the Dayangdang duplicate cluster
  const DAYANGDANG_CLUSTER_LOCATIONS = [
    { lat: 13.626844255797756, lng: 123.1941502111486 },
    { lat: 13.627367458526713, lng: 123.19348695446068 },
    { lat: 13.627376366071092, lng: 123.1948905385998 },
    { lat: 13.627305010304028, lng: 123.19344830669641 },
    { lat: 13.627519077540603, lng: 123.19485382724226 },
    { lat: 13.627396753429156, lng: 123.19505836194854 },
    { lat: 13.626163315101037, lng: 123.19354795180973 },
    { lat: 13.626871778398645, lng: 123.19291336977224 },
    { lat: 13.626117443303542, lng: 123.1947856490068 },
    { lat: 13.62810011620533, lng: 123.19294483665014 },
    { lat: 13.627172492393749, lng: 123.19214767574356 },
    { lat: 13.626300930440145, lng: 123.19181727352569 },
    { lat: 13.628960127572942, lng: 123.19539633821185 },
    { lat: 13.62824943522778, lng: 123.19343919984459 },
    { lat: 13.628346274805171, lng: 123.19213856889172 },
    { lat: 13.628866149752753, lng: 123.19241128183343 },
    { lat: 13.627270843587675, lng: 123.19089038273536 },
    { lat: 13.625772367286158, lng: 123.1947450752771 },
    { lat: 13.628524663396453, lng: 123.19135189694443 },
    { lat: 13.627072066665638, lng: 123.19261057206009 },
  ]
  // -- pending (all younger than the 10-minute threshold except ONE) --
  add({ key: 'OVERDUE', issue: 'no_power', kind: 'pending', area: A('Pacol'), fresh: true, minutesAgo: OVERDUE_AGE, priority: 'medium', details: `No power in several homes near Pacol; this is the ${OVERDUE_MARK}.` })
  add({ key: 'P1', kind: 'pending', area: A('Poblacion', 'Bombon'), fresh: true, minutesAgo: 6, priority: null })
  add({ key: 'P2', issue: 'frequent_interruptions', kind: 'pending', area: A('Cararayan'), fresh: true, minutesAgo: 8, priority: 'low' })
  // -- Highly Likely Duplicate cluster (Dayangdang, Feeder 2): 20 household locations --
  const DCEN = AREAS[A('Dayangdang')]

  for (let i = 0; i < DAYANGDANG_CLUSTER_LOCATIONS.length; i++) {
    add({
      key: `HLD${i + 1}`,
      issue: 'no_power',
      kind: 'pending',
      area: A('Dayangdang'),
      fresh: true,
      minutesAgo: 3 + (i % 4),
      homes: true,
      coordinates: DAYANGDANG_CLUSTER_LOCATIONS[i],
      proof: [true, true, null][i % 3]
    })
  }
  const FEEDER3_DUPLICATE_COORDINATES = [
    { lat: 13.6041863423, lng: 123.2020975788 },
    { lat: 13.6048568636, lng: 123.2029502500 },
    { lat: 13.6061104216, lng: 123.2018156347 },
    { lat: 13.6037936000, lng: 123.2021540906 },
    { lat: 13.6038887111, lng: 123.2027709718 },
    { lat: 13.6056260767, lng: 123.2022467591 },
    { lat: 13.6062031526, lng: 123.2028066454 },
    { lat: 13.6035530838, lng: 123.2018610894 },
    { lat: 13.6042789793, lng: 123.2012861620 },
    { lat: 13.6046818546, lng: 123.2012432663 },
    { lat: 13.6057915231, lng: 123.2020585469 },
    { lat: 13.6043888111, lng: 123.2007885465 },
    { lat: 13.6042753686, lng: 123.2029487012 },
    { lat: 13.6060067036, lng: 123.2009319859 },
    { lat: 13.6048639936, lng: 123.2017348947 },
    { lat: 13.6049810955, lng: 123.2005994288 },
    { lat: 13.6060840877, lng: 123.2024535398 },
    { lat: 13.6058278420, lng: 123.2023396186 },
    { lat: 13.6055732316, lng: 123.2030436597 },
    { lat: 13.6042246939, lng: 123.2032841016 },
    { lat: 13.6044657953, lng: 123.2018627765 }
  ]
  for (let i = 0; i < FEEDER3_DUPLICATE_COORDINATES.length; i++) {
    const loc = FEEDER3_DUPLICATE_COORDINATES[i]
    const accountRow = TARGET_FEEDER3_ACCOUNTS[i]
    const who = targetConsumersByEmail.get(`${accountRow.email}${MARKER}`)
    if (!who) throw new Error(`Missing Feeder 3 duplicate account ${accountRow.email}`)
    add({ key: `FEEDER3_DUP_${pad(i + 1, 2)}`, issue: 'no_power', kind: 'pending', area: A('Balatas'), who, minutesAgo: 2 + (i % 3), homes: true, coordinates: { lat: loc.lat, lng: loc.lng }, proof: [true, true, null][i % 3], details: 'No power interruption affecting our household. Nearby homes along this part of Balatas are also without electricity.', duplicateGroup: 'FEEDER3_21' })
  }
  // -- Different-feeder trap: ~70 m from that cluster but its barangay (Abella) is on Feeder 1 --
  add({ key: 'TRAP', issue: 'no_power', kind: 'pending', area: A('Abella'), fresh: true, minutesAgo: 5, homes: false, jitter: 0.00005, centerLat: DCEN.lat + 0.0006, centerLng: DCEN.lng, details: 'No power at our house near the boundary of the neighboring feeder; houses across the street still have power.' })
  // -- Possible Duplicate cluster (Poblacion, Pili; Feeder 5): 3 nearby reports, no neighbor confirmation --
  const POSSIBLE_DUPLICATE_LOCATIONS = [
    { lat: 13.582200, lng: 123.275300 },
    { lat: 13.583600, lng: 123.275300 },
    { lat: 13.582900, lng: 123.276750 },
  ]
  for (let i = 0; i < POSSIBLE_DUPLICATE_LOCATIONS.length; i++) add({ key: `POSS${i + 1}`, issue: 'low_voltage', kind: 'pending', area: A('Poblacion', 'Pili'), fresh: true, minutesAgo: 4 + i, homes: false, coordinates: POSSIBLE_DUPLICATE_LOCATIONS[i] })
  // -- Join suggestion: new pending report right beside an in-progress one (Poblacion, Canaman; Feeder 6) --
  add({ key: 'JOIN_TARGET', issue: 'no_power', kind: 'in_progress', area: A('Poblacion', 'Canaman'), fresh: true, minutesAgo: 140, assignedAgo: 132, priority: 'high', media: true, jitter: 0.0004 })
  add({ key: 'JOIN_NEW', issue: 'no_power', kind: 'pending', area: A('Poblacion', 'Canaman'), fresh: true, minutesAgo: 4, homes: true, jitter: 0.0004 })
  // -- Master Ticket (Carolina): 5 reports, one job order in progress --
  for (let i = 0; i < 5; i++) add({ key: `M${i + 1}`, issue: 'no_power', kind: 'master_member', area: A('Carolina'), fresh: true, minutesAgo: 120, homes: true, jitter: 0.0015, priority: 'high' })
  // -- dispatched / on the way / in progress --
  add({ key: 'D1', kind: 'dispatched', area: A('Del Rosario'), fresh: true, minutesAgo: 50, priority: 'medium', assignedAgo: 42, state: 'assigned' })
  add({ key: 'D2', kind: 'dispatched', area: A('Poblacion', 'Pili'), fresh: true, minutesAgo: 70, priority: 'low', assignedAgo: 62, state: 'on_the_way' })
  add({ key: 'IP1', kind: 'in_progress', area: A('Tinago'), fresh: true, minutesAgo: 150, priority: 'critical', assignedAgo: 142, media: true })
  add({ key: 'IP2', kind: 'in_progress', area: A('Poblacion', 'Calabanga'), fresh: true, minutesAgo: 110, priority: 'medium', assignedAgo: 102 })
  // -- QA waiting (photo + checklist note + voice + video); QA rejected then reworked --
  add({ key: 'QA1', issue: 'sparks_or_unusual_sounds', kind: 'qa_waiting', area: A('San Felipe'), fresh: true, minutesAgo: 180, priority: 'critical', assignedAgo: 172, fixedAgo: 40, media: true, proof: true })
  add({ key: 'QA2', issue: 'damaged_electric_post', kind: 'qa_waiting', area: A('Concepcion Grande'), fresh: true, minutesAgo: 200, priority: 'high', assignedAgo: 192, fixedAgo: 25, media: true, proof: false })
  add({ key: 'QAR', issue: 'damaged_power_lines', kind: 'qa_rejected', area: A('Triangulo'), fresh: true, minutesAgo: 600, priority: 'high', assignedAgo1: 592, fixedAgo1: 380, rejectAgo: 340, assignedAgo2: 330 })
  // -- reopen: consumer request (pending) and supervisor reopen --
  add({ key: 'RR', issue: 'low_voltage', kind: 'resolved', area: A('Peñafrancia'), fresh: true, minutesAgo: 29 * 60, priority: 'medium', assignedAgo: 29 * 60 - 10, repairMin: 80, rating: null, reopenRequest: true })
  add({ key: 'SR', issue: 'partial_power', kind: 'sup_reopen', area: A('Lerma'), fresh: true, minutesAgo: 6 * DAY, priority: 'high', assignedAgo: 6 * DAY - 8, repairMin: 100, reopenAgo: 300, fixedAgo2: 60 })
  // -- declined --
  add({ key: 'X1', issue: 'no_power', kind: 'declined', area: A('San Isidro'), fresh: true, minutesAgo: 2 * DAY, declineReason: 'Our check shows the outage is limited to your household. Please check your main breaker and call the area office if it still has no power.' })
  add({ key: 'X2', issue: 'no_power', kind: 'declined', area: A('Sabang'), fresh: true, minutesAgo: 6 * 60, declineReason: 'This outage was already reported by your neighbors and is being handled under an existing ticket.' })
  // -- consumer walkthrough: Maria Santos has in-progress + resolved rated + resolved unrated --
  add({ key: 'W_IP', issue: 'sparks_or_unusual_sounds', kind: 'in_progress', area: walkthrough.ai, who: walkthrough, minutesAgo: 88, priority: 'high', assignedAgo: 80, media: false })
  add({ key: 'W_UNRATED', issue: 'low_voltage', kind: 'resolved', area: walkthrough.ai, who: walkthrough, minutesAgo: 4 * DAY, priority: 'medium', assignedAgo: 4 * DAY - 8, repairMin: 85, rating: null })
  add({ key: 'W_RATED', issue: 'low_voltage', kind: 'resolved', area: walkthrough.ai, who: walkthrough, minutesAgo: 2 * DAY, priority: 'high', assignedAgo: 2 * DAY - 8, repairMin: 70, rating: 5, comment: 'The crew arrived quickly and restored power safely.' })
  // -- recurring group: 4 resolved damaged_power_lines in Tinago within 30 days --
  for (let i = 0; i < 4; i++) add({ key: `REC${i + 1}`, issue: 'damaged_power_lines', kind: 'resolved', area: A('Tinago'), minutesAgo: (4 + i * 6) * DAY, priority: 'high', assignedAgo: (4 + i * 6) * DAY - 8, repairMin: 90 + i * 10, rating: i % 2 ? 4 : 5 })
  // -- 60-90 days of history, ~190 resolved reports --
  const PRIORITIES = ['low', 'medium', 'medium', 'high', 'high', 'critical', null]
  for (let i = 0; i < 190; i++) {
    const naga = rnd() < 0.72
    const ai = naga ? pick(NAGA_IDX) : pick(OUT_IDX)
    const slow = rnd() < 0.2
    const repairMin = Math.round(slow ? between(200, 420) : between(40, 170))
    const resp = Math.round(between(4, 8))
    const created = Math.round(between(2 * DAY, 88 * DAY))
    add({ key: `H${i}`, issue: i < 3 ? null : undefined, kind: 'resolved', area: ai, minutesAgo: created, priority: pick(PRIORITIES), assignedAgo: created - resp, repairMin, rating: rnd() < 0.62 ? pick([5, 5, 5, 4, 4, 4, 3, 2, 1]) : null, comment: pick(COMMENTS), media: i % 9 === 0, history: true })
  }
  // Startup coverage checks, so a later edit cannot silently drop a scenario
  const need = (cond, msg) => { if (!cond) throw new Error(`SPEC coverage: ${msg}`) }
  need(SPECS.filter((s) => s.key.startsWith('HLD')).length >= 5, 'Highly Likely Duplicate cluster needs 5+ reports')
  need(SPECS.filter((s) => s.duplicateGroup === 'FEEDER3_21').length === 21, 'Feeder 3 duplicate cluster needs exactly 21 reports')
  need(SPECS.filter((s) => s.key.startsWith('POSS')).length >= 3, 'Possible Duplicate cluster needs 3 reports')
  need(SPECS.some((s) => s.key === 'TRAP'), 'different-feeder trap missing')
  need(SPECS.some((s) => s.key === 'JOIN_NEW') && SPECS.some((s) => s.key === 'JOIN_TARGET'), 'join suggestion pair missing')
  need(SPECS.filter((s) => s.kind === 'master_member').length >= 3, 'master ticket members missing')
  need(SPECS.filter((s) => s.pending !== false && s.kind === 'pending' && s.minutesAgo >= THRESHOLD).length === 1, 'exactly one overdue pending report required')
  need(SPECS.filter((s) => s.kind === 'pending' && s.key !== 'OVERDUE').every((s) => s.minutesAgo < THRESHOLD), 'other pending reports must be under the threshold')
  need(SPECS.filter((s) => s.key.startsWith('REC')).length >= 3, 'recurring group missing')
  for (const k of ['qa_waiting', 'qa_rejected', 'sup_reopen', 'declined', 'dispatched', 'in_progress']) need(SPECS.some((s) => s.kind === k), `kind ${k} missing`)

  const ordered = [...SPECS].sort((a, b) => b.minutesAgo - a.minutesAgo)
  const ticketPrefix = `TKT-${year}`
  ordered.forEach((s, i) => {
    s.ticket = `${ticketPrefix}-${pad(i + 1, 4)}`
  })
  const pendingState = {}
  const masterMembers = []
  const targetDuplicateReportIds = []
  let n = 0
  for (const spec of ordered) {
    n++
    const area = AREAS[spec.area]
    const consumer = spec.who || (spec.fresh ? await newConsumer(spec.area, 'scenario') : pick(byArea[spec.area].length ? byArea[spec.area] : consumers))
    const jitter = spec.jitter ?? 0.0012

    const lat = spec.coordinates?.lat ??
      ((spec.centerLat ?? area.lat) + between(-jitter, jitter))

    const lng = spec.coordinates?.lng ??
      ((spec.centerLng ?? area.lng) + between(-jitter, jitter))
    const reportId = randomUUID(), createdMs = NOW - spec.minutesAgo * MIN
    if (spec.duplicateGroup === 'FEEDER3_21') targetDuplicateReportIds.push(reportId)
    const photo = spec.media || spec.proof !== undefined || n % 5 === 0
    ? await uploadCasurecoImage(
        'report-photos',
        `${coopId}/${reportId}.png`
      )
    : null
    const video = spec.media && n % 2 === 0 ? await uploadVideo('report-photos', `${coopId}/${reportId}.mp4`) : null
    const seq = Number(spec.ticket.slice(-4))
    const issue = spec.issue === undefined ? ISSUE_ROTATION[seq % 8] : spec.issue
    const base = spec.details || (issue ? ISSUE_DETAILS[issue][seq % 2] : pick(['Walang kuryente sa amin.', 'May problema sa linya ng kuryente sa tapat ng bahay.']))
    const proofFlag = spec.proof !== undefined ? spec.proof : photo ? [true, true, false, null][seq % 4] : null
    await q(`report ${spec.ticket}`, () => sb.from('reports').insert({ report_id: reportId, consumer_id: consumer.id, ticket_number: spec.ticket, zone: consumer.zone, barangay: area.barangay, municipality: area.municipality, location: point(lat, lng), nearest_landmark: pick(LANDMARKS), report_details: issue ? `${ISSUE_LABELS[issue]}. ${base}` : base, issue_code: issue, photo_url: photo, video_url: video, upload_at: photo ? at(createdMs) : null, proof_location_consistent: proofFlag, priority: spec.priority ?? null, other_homes_affected: !!spec.homes, cooperative_id: coopId, account_number: consumer.account, created_at: at(createdMs) }))
    const lineman = linemanForArea(spec.area, n)
    if (spec.kind === 'pending') pendingState[spec.ticket] = spec.minutesAgo
    if (spec.kind === 'resolved') {
      const job = await runJob({ reportId, lineman, assignedAgo: spec.assignedAgo, final: 'resolved', repairMin: spec.repairMin, media: !!spec.media })
      if (spec.rating) await confirmAndRate(job.assignmentId, consumer, lineman, job.completedMs, spec.rating, spec.comment)
      if (spec.reopenRequest) {
        await q('reopen request', () => sb.from('reopen_requests').insert({ report_id: reportId, assignment_id: job.assignmentId, consumer_id: consumer.id, description: 'Nawalan ulit ng kuryente ilang oras matapos ayusin. Pakisuri po ulit ang linya sa harap ng bahay namin.', status: 'pending', requested_at: ago(180) }))
        await q('mark reopened', () => sb.from('reports').update({ reopened_at: ago(180) }).eq('report_id', reportId))
      }
    } else if (spec.kind === 'sup_reopen') {
      await runJob({ reportId, lineman, assignedAgo: spec.assignedAgo, final: 'resolved', repairMin: spec.repairMin, media: true })
      await runJob({ reportId, lineman, assignedAgo: spec.reopenAgo, final: 'fixed', repairMin: spec.reopenAgo - spec.fixedAgo2 + 2, media: true, reopen: { source: 'supervisor', reason: 'The consumer called the office: power went out again after the repair. Please recheck the service drop and the meter connection.' } })
      await q('mark reopened', () => sb.from('reports').update({ reopened_at: ago(spec.reopenAgo) }).eq('report_id', reportId))
    } else if (spec.kind === 'qa_waiting') {
      await runJob({ reportId, lineman, assignedAgo: spec.assignedAgo, final: 'fixed', repairMin: spec.assignedAgo - spec.fixedAgo + 2, media: true })
    } else if (spec.kind === 'qa_rejected') {
      const first = await runJob({ reportId, lineman, assignedAgo: spec.assignedAgo1, final: 'fixed', repairMin: spec.assignedAgo1 - spec.fixedAgo1 + 2, media: true })
      const remarks = 'The photo does not show the replaced fuse cutout. Please retake it and confirm the connection at the transformer.'
      await q('QA reject', () => sb.from('qa_reviews').insert({ assignment_id: first.assignmentId, reviewer_id: ownerId, reviewer_type: 'supervisor', decision: 'rejected', remarks }))
      await runJob({ reportId, lineman, assignedAgo: spec.assignedAgo2, final: 'in_progress', reopen: { source: 'qa_rejection', reason: remarks } })
    } else if (spec.kind === 'in_progress') {
      await runJob({ reportId, lineman, assignedAgo: spec.assignedAgo, final: 'in_progress' })
    } else if (spec.kind === 'dispatched') {
      await runJob({ reportId, lineman, assignedAgo: spec.assignedAgo, final: spec.state })
    } else if (spec.kind === 'declined') {
      await q('decline', () => sb.from('reports').update({ status: 'cancelled', decline_reason: spec.declineReason }).eq('report_id', reportId))
    } else if (spec.kind === 'master_member') masterMembers.push(reportId)
    if (n % 25 === 0) console.log(`      ${n}/${ordered.length} reports`)
  }
  {
    const a = AREAS[A('Carolina')]
    const mt = await q('master ticket', () => sb.from('master_tickets').insert({ master_ticket: `MT-${manilaDate(0).replace(/-/g, '')}-${Math.floor(rnd() * 0xffffff).toString(16).toUpperCase().padStart(6, '0')}`, barangay: a.barangay, municipality: a.municipality, location: point(a.lat, a.lng), priority: 'high', report_count: 0, status: 'pending', cooperative_id: coopId, created_at: ago(120) }).select().single())
    await q('group reports', () => sb.from('reports').update({ master_id: mt.master_id }).in('report_id', masterMembers))
    await q('master count', () => sb.from('master_tickets').update({ report_count: masterMembers.length, status: 'in_progress' }).eq('master_id', mt.master_id))
    await runJob({ masterId: mt.master_id, lineman: linemanForArea(A('Carolina'), 0), assignedAgo: 112, final: 'in_progress' })
  }
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true })
  fs.writeFileSync(STATE_FILE, JSON.stringify({ coopId, pending: pendingState, targetDuplicateReportIds }, null, 2))
  if (ratingSkips) warn(`${ratingSkips} ratings were rejected by the database (rating-window rule); Lineman Performance has fewer ratings than planned.`)

  // ---- 6. Power rates and advisories --------------------------------------
  console.log('6/9  Advisories and power rates')
  const advisoryIds = {}
  for (const adv of advisoryList()) {
    const id = randomUUID(); advisoryIds[adv.title] = id
    const photoPath = adv.photo
    ? await uploadCasurecoImage(
        'advisory-photos',
        `${coopId}/${id}-poster.png`
      )
    : null
    await q(`advisory`, () => sb.from('advisories').insert({ advisory_id: id, cooperative_id: coopId, created_by: ownerId, title: adv.title, description: adv.desc, date: manilaDate(adv.off), start_time: adv.start, end_time: adv.end ?? null, category: adv.cat, photo_url: photoPath, archived_at: adv.archived ? ago(7 * DAY) : null, created_at: ago(Math.max(0, -adv.off) * DAY + 600) }))
    await q('targets', () => sb.from('advisory_target').insert(adv.t.map(([s, v]) => ({ advisory_id: id, scope_type: s, target_value: v }))))
  }
  const rateAdvisoryId = advisoryIds['Power Rates: current month']
  const monthStart = (back) => { const d = new Date(Date.UTC(manilaNow.getUTCFullYear(), manilaNow.getUTCMonth() - back, 1)); return d.toISOString().slice(0, 10) }
  const parts = [['Generation', 6.8], ['Transmission', 1.1], ['System Loss', 0.9], ['Distribution', 1.6], ['Subsidies', 0.25], ['Government Taxes', 0.7], ['Universal Charges', 0.4]]
  const rateRows = []
  for (let back = 3; back >= 0; back--) {
    const drift = (3 - back) * 0.06
    const comps = parts.map(([label, amt], i) => ({ label, amount: Math.round((amt + (i === 0 ? drift : 0)) * 10000) / 10000 }))
    const resTotal = Math.round(comps.reduce((s, c) => s + c.amount, 0) * 10000) / 10000
    const common = { cooperative_id: coopId, billing_month: monthStart(back), created_by: ownerId, advisory_id: back === 0 ? rateAdvisoryId : null }
    rateRows.push({ ...common, consumer_class: 'residential', total_rate: resTotal, components: comps })
    rateRows.push({ ...common, consumer_class: 'low_voltage', total_rate: Math.round((resTotal - 0.35) * 10000) / 10000, components: [] })
    rateRows.push({ ...common, consumer_class: 'high_voltage', total_rate: Math.round((resTotal - 0.9) * 10000) / 10000, components: [] })
  }
  await q('power rates', () => sb.from('power_rates').insert(rateRows))
  const cur = rateRows.slice(-3)
  await q('rates advisory text', () => sb.from('advisories').update({ title: `Power Rates: ${new Date(monthStart(0)).toLocaleDateString('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`, description: cur.map((r) => `${r.consumer_class.replace('_', ' ')} rate is ₱${r.total_rate.toFixed(4)}/kWh.`).join('\n') }).eq('advisory_id', rateAdvisoryId))

  // ---- 7. FAQ -------------------------------------------------------------
  console.log('7/9  FAQ')
  await q('faq', () => sb.from('faq_entries').insert(FAQS.map((f, i) => ({ cooperative_id: coopId, category: f.c, question: f.q, answer: f.a, keywords: f.k, question_tl: f.qt, answer_tl: f.at, is_active: true, archived_at: f.archived ? ago(3 * DAY) : null, created_at: ago((20 - i) * DAY / 2), updated_at: ago((20 - i) * DAY / 2) }))))
  const cs = consumers
  for (const [c, text, m] of [[cs[3], 'Pwede po bang magpa-reconnect ng kuryente kahit may utang pa po?', 150], [cs[10], 'How do I update the name on my electric account?', 400], [cs[17], 'May schedule po ba ng brownout bukas sa Pili?', 45]]) await q('inquiry', () => sb.from('faq_inquiries').insert({ consumer_id: c.id, question: text, status: 'pending', submitted_at: ago(m) }))
  for (const [c, text, reply, m] of [[cs[6], 'Paano po magpa-transfer ng pangalan sa metro?', 'Magdala po ng valid ID at kopya ng title o kontrata sa inyong area office para maproseso ang transfer.', 3 * DAY], [cs[14], 'Is there a discount for senior citizens?', 'Yes. Senior citizens who meet the requirements may avail of the discount. Please visit your area office with a valid senior citizen ID.', 5 * DAY]]) {
    const inq = await q('inquiry', () => sb.from('faq_inquiries').insert({ consumer_id: c.id, question: text, status: 'pending', submitted_at: ago(m) }).select().single())
    await q('answer', () => sb.from('faq_inquiries').update({ status: 'answered', supervisor_answer: reply, supervisor_id: ownerId, answered_at: ago(m - 120) }).eq('faq_inquiries_id', inq.faq_inquiries_id))
  }

  // ---- 8. Notifications ---------------------------------------------------
  console.log('8/9  Notifications')
  const sups = await q('supervisors', () => sb.from('users').select('id').eq('cooperative_id', coopId).eq('user_type', 'supervisor'))
  for (const u of sups) {
    const rows = await q('read notifications', () => sb.from('notifications').select('notification_id').eq('user_id', u.id).order('created_at', { ascending: false }).limit(40))
    for (let i = 0; i < rows.length; i++) await q('time notification', () => sb.from('notifications').update({ created_at: ago(12 + i * 55), is_read: i >= 6 }).eq('notification_id', rows[i].notification_id))
  }

  // ---- 9. Verify ----------------------------------------------------------
  console.log('9/9  Verifying coverage')
  const ok = await verify(coopId, targetDuplicateReportIds)
  console.log('\nDONE. CASURECO II demo is ready.\n')
  console.log(`Password (all accounts): ${PASSWORD}`)
  console.log(`Superadmin  : superadmin${MARKER}  -> /superadmin/login`)
  console.log(`Owner       : owner${MARKER} | dispatch / advisories / faq / noaccess${MARKER} (sub-supervisors)`)
  console.log(`Linemen     : lineman1 ... lineman8${MARKER} (1,2 on duty; 3 no signal; 4 off schedule; 5 no schedule; 6 on-call; 7 overnight; 8 inactive)`)
  console.log(`Consumer demo: ${walkthrough.first} ${walkthrough.last} (see consumer001${MARKER}) has in-progress, resolved-unrated and resolved-rated reports`)
  console.log('Before the defense, run:  node scripts/seed-casureco2-defense.mjs --refresh')
  if (!ok) process.exitCode = 2
}

// ---------------------------------------------------------------------------
// Coverage verification (counts + the database functions the demo relies on)
// ---------------------------------------------------------------------------
async function verify(coopId, targetDuplicateReportIds = []) {
  let pass = true
  const t = (cond, msg) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) pass = false }
  const reports = await q('reports', () => sb.from('reports').select('report_id,status,priority,issue_code,proof_location_consistent,reopened_at,created_at,ticket_number').eq('cooperative_id', coopId).limit(2000))
  const statuses = new Set(reports.map((r) => r.status))
  for (const s of ['pending', 'dispatched', 'in_progress', 'qa_review', 'resolved', 'cancelled']) t(statuses.has(s), `report status ${s} present`)
  t(Object.keys(ISSUE_LABELS).every((c) => reports.some((r) => r.issue_code === c)), 'all 8 issue categories present')
  t(reports.filter((r) => !r.issue_code).length >= 3, 'older Uncategorized reports present')
  t(reports.some((r) => !r.priority), 'a "Not set" priority present')
  t([true, false, null].every((v) => reports.some((r) => r.proof_location_consistent === v)), 'all three evidence-location states present')
  const overdue = reports.filter((r) => r.status === 'pending' && NOW - new Date(r.created_at).getTime() > THRESHOLD * MIN)
  t(overdue.length === 1, `exactly one pending report past ${THRESHOLD} min (found ${overdue.length})`)
  const assignedReportIds = reports.filter((r) => ['dispatched', 'in_progress', 'qa_review', 'resolved'].includes(r.status)).map((r) => r.report_id)
  const assignmentRows = assignedReportIds.length
    ? await q('dispatch response times', () => sb.from('job_assignments').select('report_id,assigned_at').in('report_id', assignedReportIds))
    : []
  const reportById = new Map(reports.map((r) => [r.report_id, r]))
  const firstAssignmentByReport = new Map()
  for (const a of assignmentRows) {
    if (!a.report_id || !a.assigned_at) continue
    const previous = firstAssignmentByReport.get(a.report_id)
    if (!previous || new Date(a.assigned_at) < new Date(previous)) firstAssignmentByReport.set(a.report_id, a.assigned_at)
  }
  let dispatchTimingFailures = 0
  for (const [reportId, assignedAt] of firstAssignmentByReport) {
    const createdAt = new Date(reportById.get(reportId).created_at).getTime()
    const delay = (new Date(assignedAt).getTime() - createdAt) / MIN
    if (delay < 0 || delay > 10) dispatchTimingFailures++
  }
  t(firstAssignmentByReport.size > 0 && dispatchTimingFailures === 0, `all directly assigned reports dispatched within 10 minutes (failed ${dispatchTimingFailures})`)
  t(reports.filter((r) => r.status === 'resolved').length >= 150, 'at least 150 resolved reports for history')
  const reopen = await q('reopen', () => sb.from('reopen_requests').select('reopen_id').eq('status', 'pending'))
  t(reopen.length >= 1, 'a pending consumer reopen request exists')
  const ratings = await q('ratings', () => sb.from('job_ratings').select('rating_id'))
  const adv = await q('advisories', () => sb.from('advisories').select('category,archived_at,end_time').eq('cooperative_id', coopId))
  t(['power_interruption', 'unscheduled_interruption', 'power_rates', 'collection_payment', 'programs', 'announcement'].every((c) => adv.some((a) => a.category === c)), 'all 6 advisory categories present')
  t(adv.some((a) => a.archived_at) && adv.some((a) => a.category === 'unscheduled_interruption' && !a.end_time), 'archived and open-ended unscheduled advisories present')
  const faq = await q('faq', () => sb.from('faq_entries').select('faq_id,archived_at').eq('cooperative_id', coopId))
  t(faq.length >= 10 && faq.some((f) => f.archived_at), 'FAQ entries (some archived) present')
  const clusters = await q('clusters', () => sb.rpc('get_duplicate_clusters', { p_cooperative_id: coopId }))
  t(clusters.some((c) => c.confidence >= 80 && (c.report_ids || []).length >= 5), 'Highly Likely Duplicate cluster (>=80%, 5+ reports) returned')
  if (targetDuplicateReportIds.length === 21) {
    let pairChecks = 0, pairFailures = 0
    for (let i = 0; i < targetDuplicateReportIds.length; i++) {
      for (let j = i + 1; j < targetDuplicateReportIds.length; j++) {
        const b = await q('Feeder 3 duplicate pair score', () => sb.rpc('get_match_breakdown', { p_report_id_a: targetDuplicateReportIds[i], p_report_id_b: targetDuplicateReportIds[j] }).single())
        pairChecks++
        if (b.feeder_match !== true || Number(b.total_score) < 50) {
          pairFailures++
          if (pairFailures <= 5) warn(`Feeder 3 pair below suggestion threshold: ${b.total_score}% (same feeder: ${b.feeder_match})`)
        }
      }
    }
    t(pairChecks === 210 && pairFailures === 0, `all 210 Feeder 3 report pairs score >=50% (failed ${pairFailures})`)
    const targetCluster = clusters.find((c) => targetDuplicateReportIds.every((id) => (c.report_ids || []).includes(id)))
    t(!!targetCluster && (targetCluster.report_ids || []).length === 21, 'the Balatas Feeder 3 incident forms one exact 21-report duplicate cluster')
    if (targetCluster) console.log(`  info  Balatas Feeder 3 duplicate cluster: ${targetCluster.report_ids.length} reports, ${targetCluster.confidence}% confidence`)
  } else t(false, `21 Feeder 3 target report IDs available for verification (found ${targetDuplicateReportIds.length})`)
  t(clusters.some((c) => c.confidence >= 50 && c.confidence < 80), 'Possible Duplicate cluster (50-79%) returned')
  const joins = await q('joins', () => sb.rpc('get_join_suggestions', { p_cooperative_id: coopId }))
  t((joins || []).length >= 1, 'join suggestion returned')
  try {
    const trap = reports.find((r) => r.ticket_number) && (await q('trap pair', () => sb.from('reports').select('report_id,report_details').eq('cooperative_id', coopId).like('report_details', '%neighboring feeder%')))
    const hld = clusters.find((c) => c.confidence >= 80)
    if (trap?.[0] && hld) {
      const b = await q('breakdown', () => sb.rpc('get_match_breakdown', { p_report_id_a: hld.cluster_anchor_id, p_report_id_b: trap[0].report_id }).single())
      t(b.feeder_match === false && b.total_score <= 49, `different-feeder trap capped (score ${b.total_score}%)`)
    } else t(false, 'different-feeder trap pair could not be located')
  } catch (e) { t(false, `trap check: ${e.message}`) }
  const pending = reports.find((r) => r.status === 'pending')
  const recs = await q('recommendations', () => sb.rpc('get_lineman_recommendations', { p_report_id: pending.report_id }))
  t(recs.length >= 4 && recs.some((r) => r.is_available) && recs.some((r) => r.availability_reason === 'no_signal') && recs.some((r) => r.availability_reason === 'off_schedule'), 'lineman recommendation shows available, no-signal and off-schedule linemen')
  console.log(`  info  ${ratings.length} ratings recorded`)
  return pass
}

// ---------------------------------------------------------------------------
// REFRESH
// ---------------------------------------------------------------------------
async function refresh() {
  const coop = (await q('find coop', () => sb.from('cooperatives').select('id').eq('cooperative_name', COOP_NAME).like('official_email', `%${MARKER}`)))[0]
  if (!coop) throw new Error('No demo cooperative found. Run the script without options first.')
  const users = await q('linemen users', () => sb.from('users').select('id').eq('cooperative_id', coop.id).eq('user_type', 'lineman'))
  const rows = await q('linemen', () => sb.from('lineman').select('profile_id,company_id_number').in('profile_id', users.map((u) => u.id)))
  for (const row of rows) {
    const L = LINEMEN[Number(String(row.company_id_number).split('-')[1]) - 1]
    if (!L) continue
    await q(`lineman ${L.first}`, () => sb.from('lineman').update({ schedule: scheduleFor(L.schedule), location: point(L.base[0], L.base[1]), location_updated_at: L.online ? ago(2) : ago(180), duty_override_until: L.oncall ? at(NOW + 8 * 60 * MIN) : null }).eq('profile_id', row.profile_id))
  }
  for (const adv of advisoryList()) {
    const patch = { date: manilaDate(adv.off), start_time: adv.start, end_time: adv.end ?? null }
    await q('advisory', () => sb.from('advisories').update(patch).eq('cooperative_id', coop.id).eq('category', adv.cat).like('title', `${adv.title.split(':')[0]}%`).like('description', `${adv.desc.slice(0, 25)}%`))
  }
  await q('settings', () => sb.from('cooperative_settings').update({ response_time_threshold_minutes: THRESHOLD, ...billingSettings() }).eq('cooperative_id', coop.id))
  let state = null
  if (fs.existsSync(STATE_FILE)) {
    state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
    for (const [ticket, minutes] of Object.entries(state.pending || {})) await q('re-time pending', () => sb.from('reports').update({ created_at: ago(minutes) }).eq('ticket_number', ticket).eq('cooperative_id', coop.id).eq('status', 'pending'))
  } else warn('State file not found: pending report ages were not reset, so the overdue/duplicate scenarios may be off.')
  console.log('Refreshed: linemen duty/signal/on-call, advisory dates and windows, pending report ages, billing.')
  const ok = await verify(coop.id, state?.targetDuplicateReportIds || [])
  if (!ok) process.exitCode = 2
}

// ---------------------------------------------------------------------------
// CLEANUP
// ---------------------------------------------------------------------------
async function cleanup() {
  console.log('Removing the CASURECO II demo in 5 seconds. Press Ctrl+C to cancel...')
  await sleep(5000)
  const coopIds = (await q('coops', () => sb.from('cooperatives').select('id').like('official_email', `%${MARKER}`))).map((c) => c.id)
  const userIds = (await q('users', () => sb.from('users').select('id').like('email', `%${MARKER}`))).map((u) => u.id)
  const admins = (await q('admins', () => sb.from('super_admins').select('id').like('email', `%${MARKER}`))).map((a) => a.id)
  const del = async (table, col, ids, label, soft = false) => {
    if (!ids.length) return
    try { await q(`delete ${label}`, () => sb.from(table).delete().in(col, ids)) } catch (e) { if (!soft) throw e; warn(e.message) }
  }
  console.log('Removing notifications, tickets and job orders...')
  await del('notifications', 'user_id', userIds, 'notifications')
  await del('notifications', 'reference_id', coopIds, 'coop notifications', true)
  const reportIds = coopIds.length ? (await q('reports', () => sb.from('reports').select('report_id').in('cooperative_id', coopIds).limit(5000))).map((r) => r.report_id) : []
  const masterIds = coopIds.length ? (await q('masters', () => sb.from('master_tickets').select('master_id').in('cooperative_id', coopIds))).map((m) => m.master_id) : []
  let assignmentIds = []
  for (let i = 0; i < reportIds.length; i += 100) assignmentIds = assignmentIds.concat((await q('assignments', () => sb.from('job_assignments').select('assignment_id').in('report_id', reportIds.slice(i, i + 100)))).map((a) => a.assignment_id))
  if (masterIds.length) assignmentIds = assignmentIds.concat((await q('m assignments', () => sb.from('job_assignments').select('assignment_id').in('master_id', masterIds))).map((a) => a.assignment_id))
  const chunks = (arr) => Array.from({ length: Math.ceil(arr.length / 100) }, (_, i) => arr.slice(i * 100, i * 100 + 100))
  for (const c of chunks(assignmentIds)) { await del('job_ratings', 'assignment_id', c, 'ratings'); await del('qa_reviews', 'assignment_id', c, 'QA reviews'); await del('job_assignment_status_logs', 'assignment_id', c, 'status logs') }
  for (const c of chunks(reportIds)) await del('reopen_requests', 'report_id', c, 'reopen requests')
  for (const c of chunks(assignmentIds)) await del('job_assignments', 'assignment_id', c, 'job orders')
  for (const c of chunks(reportIds)) await del('reports', 'report_id', c, 'reports')
  await del('master_tickets', 'master_id', masterIds, 'master tickets')
  console.log('Removing advisories, rates, FAQ, billing links...')
  await del('power_rates', 'cooperative_id', coopIds, 'power rates')
  const advIds = coopIds.length ? (await q('advisories', () => sb.from('advisories').select('advisory_id').in('cooperative_id', coopIds))).map((a) => a.advisory_id) : []
  await del('advisory_target', 'advisory_id', advIds, 'advisory targets')
  await del('advisories', 'advisory_id', advIds, 'advisories')
  await del('faq_entries', 'cooperative_id', coopIds, 'FAQ entries')
  await del('faq_inquiries', 'consumer_id', userIds, 'FAQ questions')
  await del('consumer_bill_links', 'consumer_id', userIds, 'billing links')
  await del('consumer_bill_links', 'cooperative_id', coopIds, 'remaining billing links', true)
  console.log('Removing claims, tokens and accounts...')
  await del('consumer_registration_claims', 'cooperative_id', coopIds, 'registration claims', true)
  await del('registration_verification_limits', 'cooperative_id', coopIds, 'rate limits', true)
  await del('push_tokens', 'user_id', userIds, 'push tokens', true)
  await del('super_admins', 'id', admins, 'superadmin rows', true)
  for (const id of [...userIds, ...admins]) {
    const r = await sb.auth.admin.deleteUser(id)
    if (r.error) { const f = await sb.from('users').delete().eq('id', id); if (f.error) warn(`could not remove ${id}: ${f.error.message}`) }
  }
  console.log('Removing service areas and cooperatives...')
  await del('service_areas', 'cooperative_id', coopIds, 'service areas')
  await del('cooperative_status_logs', 'cooperative_id', coopIds, 'status history')
  await del('cooperative_settings', 'cooperative_id', coopIds, 'settings')
  await del('audit_logs', 'cooperative_id', coopIds, 'audit logs', true)
  await del('cooperatives', 'id', coopIds, 'cooperatives')
  for (const bucket of ['report-photos', 'assignment-proofs', 'advisory-photos', 'coop-logos']) {
    for (const id of coopIds) {
      const { data } = await sb.storage.from(bucket).list(id, { limit: 1000 })
      if (data?.length) await sb.storage.from(bucket).remove(data.map((f) => `${id}/${f.name}`))
    }
  }
  if (fs.existsSync(STATE_FILE)) fs.unlinkSync(STATE_FILE)
  console.log('\nDONE. All demo data has been removed.')
}

async function main() {
  console.log(`\nProject: ${new URL(SUPABASE_URL).host}`)
  if (MODE === 'cleanup') return cleanup()
  if (MODE === 'refresh') return refresh()
  return seed()
}
main().catch((e) => {
  console.error('\nERROR: ' + e.message)
  console.error('If this stopped part-way, run  node scripts/seed-casureco2-defense.mjs --cleanup  and try again.')
  process.exit(1)
})
