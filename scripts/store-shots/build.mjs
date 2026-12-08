// The App Store and Google Play images in store-images/, from the local app in the default (Spruce) theme.
//
//   pnpm store:shots            capture the screens, then compose every image
//   pnpm store:shots compose    compose again from the last capture (to change captions or layout)
//
// Needs the local stack (pnpm db:start) and the dev server on :5188 (pnpm dev --port 5188 --strictPort).
// Capturing rebuilds the throwaway tour accounts (scripts/manual-shots/fixture.sh), signs in with codes
// from the local mail catcher, and drives the installed Google Chrome at an iPhone 6.9" size (440×956 pt
// at 3×). It runs a live session with four clients, so it writes to the tour accounts only.
//
// Composing frames each screen in an iPhone with a caption over a Spruce backdrop. Two crescents from the
// logo sit on every seam between images, so the set reads as one strip: the first three are what App
// Store search results show. It writes:
//   store-images/iphone-dynamic-island-large-1320x2868/   App Store, 6.9" displays
//   store-images/iphone-dynamic-island-medium-1206x2622/  App Store, 6.3" displays
//   store-images/google-play-phone-1080x1920/             Google Play phone screenshots (at most 2:1)
//   store-images/google-play-feature-graphic.png          Google Play's header image (1024×500)
//   store-images/header/header-<W>x<H>.png                the header, at 5244×2950, 3840×2560 and 1920×1280
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdir, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const BASE = process.env.STORE_BASE_URL ?? 'http://localhost:5188'
const MAILPIT = process.env.STORE_MAILPIT_URL ?? 'http://127.0.0.1:54324'
const RAW = join(tmpdir(), 'inside-out-store-shots')
const OUT = 'store-images'
const VIEWPORT = { width: 440, height: 956 } // iPhone 6.9", in points
const ACCOUNTS = { sam: 'demo@tour.local.test', coach: 'coach@tour.local.test' }
const SAM = 'a0000000-0000-4000-8000-000000000001'
const COACH = 'a0000000-0000-4000-8000-000000000002'

// ---------- What each image says, in order: the first three are the search-result strip ----------

const SCREENS = [
  { raw: 'home', file: '01-journal', logo: true, headline: 'Your strength<br><em>journal</em>', sub: 'Plan, lift and log every workout in one place.' },
  { raw: 'train', file: '02-train', headline: 'Log every<br><em>set you lift</em>', sub: 'Tap Start, then check off each set as you go.' },
  { raw: 'live-session', file: '03-live-session', headline: 'Train clients<br><em>live</em>', sub: 'Run a session for one client or a whole group at once.' },
  { raw: 'live-client', file: '04-live-client', headline: 'Your coach,<br><em>in sync</em>', sub: 'You both log sets and change the plan as you train.' },
  { raw: 'progress', file: '05-progress', headline: 'Watch it<br><em>add up</em>', sub: 'Streaks, weekly volume and every session you’ve logged.' },
  { raw: 'percent', file: '06-percent-of-max', headline: 'Every set,<br><em>planned</em>', sub: 'Loads from a % of your 1RM, rounded to the plates you use.' },
  { raw: 'chart', file: '07-exercise-chart', headline: 'See your<br><em>1RM climb</em>', sub: 'Estimated max, top sets and records for every lift.' },
  { raw: 'plan', file: '08-plan', headline: 'Plan<br><em>your weeks</em>', sub: 'Workouts and multi-week programs on one calendar.' },
  { raw: 'assign', file: '09-coach-assign', headline: 'Coach a<br><em>whole team</em>', sub: 'Assign once. Each client’s weights come from their own max.' },
  { raw: 'onerm', file: '10-1rm-calculator', headline: 'Find<br><em>your max</em>', sub: 'Estimate your 1RM from one set with ten formulas.' },
]

const FEATURE = { tagline: 'Plan, lift and log every set.<br>Train live with your coach.', left: 'home', right: 'live-session' }

// The header, at each size a store takes it.
const HEADERS = [
  { W: 5244, H: 2950 },
  { W: 3840, H: 2560 },
  { W: 1920, H: 1280 },
]

// ---------- Capturing ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** SQL against the local database, as postgres; returns what it prints. */
function sql(query) {
  const project = readFileSync('supabase/config.toml', 'utf8').match(/^project_id\s*=\s*"(.+)"/m)[1]
  return execFileSync('docker', ['exec', '-i', `supabase_db_${project}`, 'psql', '-U', 'postgres', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], {
    input: query,
  })
    .toString()
    .trim()
}

/** Waits for the page to be still: fonts in, loading placeholders gone, the last fade finished. */
async function settle(page, ms = 700) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page
    .waitForFunction(() => !document.querySelector('.animate-shimmer, [role="status"][aria-label="Loading"]'), null, { timeout: 15000 })
    .catch(() => {})
  await page.mouse.move(0, 0)
  await sleep(ms)
}

async function go(page, path) {
  await page.goto(BASE + path)
  await settle(page, 300)
}

async function waitForCode(email, since) {
  for (let i = 0; i < 60; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`)
    const message = (await res.json()).messages?.[0]
    const code = message && Date.parse(message.Created) >= since - 5000 && message.Snippet.match(/\b(\d{6})\b/)?.[1]
    if (code) return code
    await sleep(500)
  }
  throw new Error(`No sign-in code arrived for ${email}`)
}

async function signIn(context, email) {
  const page = await context.newPage()
  const since = Date.now()
  await page.goto(`${BASE}/login`)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await page.waitForURL('**/login/verify')
  await page.getByLabel('6-digit code').fill(await waitForCode(email, since))
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15000 })
  await page.close()
}

// The browser has no notch: the app is told the iPhone's safe areas, so the status bar and home
// indicator drawn on later sit over empty space, as on a phone.
const SAFE_AREAS = `
.pt-safe{padding-top:62px!important}
.pb-safe{padding-bottom:34px!important}
:root{--chrome-bottom:calc(64px + 34px + 24px)!important}
[data-sonner-toaster]{display:none!important}`

async function snap(page, name) {
  await settle(page)
  await page.screenshot({ path: join(RAW, `${name}.png`), animations: 'disabled', caret: 'hide' })
  console.log(`  ✓ ${name}`)
}

const workoutMode = (page, mode) => page.getByRole('main').getByRole('radio', { name: mode, exact: true })
const block = (page, exercise) => page.locator('[id^="block-"]').filter({ hasText: exercise }).first()

async function scrollToBlock(page, exercise, offset) {
  await block(page, exercise).evaluate((el, offset) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - offset), offset)
  await sleep(300)
}

async function openTodaysWorkout(page) {
  await go(page, '/')
  await page.getByRole('link', { name: /Start workout/ }).click()
  await page.waitForURL('**/w/*')
  await settle(page, 300)
}

async function expand(page, exercise) {
  const b = block(page, exercise)
  if (await b.locator('input').count()) return
  await page.getByRole('button', { name: new RegExp(`^${exercise}`) }).first().click()
  await sleep(400)
}

async function capture() {
  await fetch(BASE).catch(() => {
    console.error(`The app isn't running at ${BASE}. Start it with: pnpm dev --port 5188 --strictPort`)
    process.exit(1)
  })
  console.log('Rebuilding the tour accounts…')
  execFileSync('scripts/manual-shots/fixture.sh', { stdio: 'inherit' })
  await rm(RAW, { recursive: true, force: true })
  await mkdir(RAW, { recursive: true })

  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const contexts = {}
  /** A page signed in as `account`; with `at`, its clock stands still at that time. */
  const pageFor = async (account, at) => {
    const key = `${account}@${at?.toISOString() ?? 'now'}`
    if (!contexts[key]) {
      const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
        colorScheme: 'dark',
        timezoneId: 'UTC', // the seed's dates are the database's, which runs on UTC
        locale: 'en-US',
        serviceWorkers: 'block',
        permissions: ['notifications'],
      })
      await context.addInitScript((css) => {
        const add = () => document.head.append(Object.assign(document.createElement('style'), { textContent: css }))
        if (document.head) add()
        else document.addEventListener('DOMContentLoaded', add)
      }, SAFE_AREAS)
      await signIn(context, ACCOUNTS[account])
      if (at) await context.clock.setFixedTime(at)
      contexts[key] = context
    }
    return contexts[key].newPage()
  }

  // The tour's dates are relative to today, and this week has nothing logged yet. Home and Progress
  // are taken on the evening of the last Sunday instead, when that week's training is all in.
  const sunday = new Date()
  sunday.setUTCDate(sunday.getUTCDate() - (sunday.getUTCDay() || 7))
  sunday.setUTCHours(18, 0, 0, 0)

  // Sam, last Sunday evening.
  console.log('Sam')
  let page = await pageFor('sam', sunday)
  await go(page, '/')
  await snap(page, 'home')
  await go(page, '/progress')
  await page.locator('.recharts-surface').first().waitFor({ timeout: 10000 }).catch(() => {})
  await snap(page, 'progress')
  await page.close()

  // Sam today, before anything is logged.
  page = await pageFor('sam')
  await openTodaysWorkout(page)
  await workoutMode(page, 'Edit').click()
  await expand(page, 'Bench Press')
  await scrollToBlock(page, 'Bench Press', 104)
  await snap(page, 'percent')

  await go(page, '/progress')
  await page.getByRole('main').getByRole('link').filter({ hasText: 'Bench Press' }).first().click()
  await page.waitForURL('**/progress/*')
  await page.locator('.recharts-surface').first().waitFor({ timeout: 10000 }).catch(() => {})
  await snap(page, 'chart')

  await go(page, '/workouts')
  await snap(page, 'plan')

  await go(page, '/tools/1rm?w=225&r=5')
  await snap(page, 'onerm')

  // Today's workout, under way: two bench sets in, the third to go.
  await openTodaysWorkout(page)
  await workoutMode(page, 'Train').click()
  await page.getByRole('button', { name: 'Start workout' }).click()
  await sleep(500)
  for (const n of [1, 2]) {
    await block(page, 'Bench Press').getByRole('button', { name: `Complete set ${n}` }).click()
    await sleep(500)
  }
  sql(`update public.workouts set started_at = now() - interval '14 minutes 32 seconds' where owner_id = '${SAM}' and status = 'in_progress';`)
  await page.reload()
  await settle(page)
  await scrollToBlock(page, 'Bench Press', 104)
  await snap(page, 'train')
  await page.close()

  // The coach: assigning, then a live session with four clients.
  page = await pageFor('coach')
  console.log('Coach Casey')
  await go(page, '/coach/assign')
  await page.getByRole('button').filter({ hasText: 'Workout template' }).click()
  await page.getByRole('dialog').getByRole('button').filter({ hasText: 'Upper Body A' }).first().click()
  await page.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => {})
  for (const name of ['Alex Morgan', 'Jordan Lee', 'Taylor Smith']) await page.getByRole('checkbox', { name: new RegExp(name) }).click()
  await settle(page, 300)
  await page
    .getByRole('main')
    .getByRole('radiogroup')
    .first()
    .evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 118))
  await snap(page, 'assign')

  await go(page, '/coach/live/new')
  await page.getByRole('button').filter({ hasText: /^Workout/ }).first().click()
  await page.getByRole('dialog').getByRole('button').filter({ hasText: 'Upper Body A' }).first().click()
  await page.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => {})
  for (const name of ['Sam Carter', 'Alex Morgan', 'Jordan Lee', 'Taylor Smith']) await page.getByRole('checkbox', { name: new RegExp(name) }).click()
  await page.getByRole('button', { name: /^Go live with/ }).click()
  await page.waitForURL((url) => /^\/coach\/live\/[0-9a-f-]{36}$/.test(url.pathname))
  const session = new URL(page.url()).pathname.split('/').pop()
  await settle(page, 300)
  await page.getByRole('button', { name: 'Start session' }).click()
  await page.getByRole('button', { name: 'End session' }).waitFor()

  // Everyone a little way in, by a different amount: the coach logs their sets.
  const done = { Alex: 3, Sam: 2, Jordan: 1, Taylor: 0 }
  const participants = sql(
    `select w.id, split_part(p.display_name, ' ', 1) from public.workouts w join public.profiles p on p.id = w.owner_id where w.live_session_id = '${session}';`,
  )
    .split('\n')
    .map((line) => line.split('|'))
  for (const [id, first] of participants) {
    if (!done[first]) continue
    await go(page, `/w/${id}`)
    for (let n = 1; n <= done[first]; n++) {
      await page.getByRole('button', { name: `Complete set ${n}` }).first().click()
      await sleep(450)
    }
  }
  sql(`
    update public.live_sessions set started_at = now() - interval '23 minutes 10 seconds' where id = '${session}';
    update public.workouts set started_at = now() - interval '23 minutes 10 seconds' where live_session_id = '${session}';`)
  await go(page, `/coach/live/${session}`)
  await snap(page, 'live-session')
  await page.close()

  // Sam's side of the same session.
  page = await pageFor('sam')
  const samLive = sql(`select id from public.workouts where live_session_id = '${session}' and owner_id = '${SAM}';`)
  await go(page, `/w/${samLive}`)
  await snap(page, 'live-client')
  await page.close()

  // Leave the coach without an open session.
  sql(`update public.live_sessions set ended_at = now() where host_id = '${COACH}' and ended_at is null;`)
  await browser.close()
}

// ---------- Composing ----------

const b64 = (path) => readFileSync(path).toString('base64')
const font = (pkg, file) => b64(`node_modules/@fontsource-variable/${pkg}/files/${file}`)
const FONTS = `
@font-face{font-family:Sora;font-weight:100 800;src:url(data:font/woff2;base64,${font('sora', 'sora-latin-wght-normal.woff2')}) format('woff2')}
@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${font('inter', 'inter-latin-wght-normal.woff2')}) format('woff2')}
*{box-sizing:border-box;margin:0}`
const LOGO = `data:image/png;base64,${b64('src/assets/brand/logo-light.png')}` // INSIDE near-white, OUT sage: for dark backgrounds

// Spruce, from src/styles/themes.css.
const BG = '#061216'
const BG_TOP = '#0b1f26'
const TEXT = '#e8f2ef'
const MUTED = '#9bb1ab'
const SAGE = '#9fb59b'

/** The iPhone's status bar, island and home indicator, drawn in points and scaled to the screen width. */
const chrome = (k) => `
<div style="position:absolute;inset:0;pointer-events:none;color:#fff;font-family:-apple-system,system-ui;z-index:2">
  <div style="position:absolute;left:0;right:0;top:0;height:${76 * k}px;background:linear-gradient(180deg,${BG} 0%,rgba(6,18,22,.92) 48%,rgba(6,18,22,0) 100%)"></div>
  <div style="position:absolute;left:${34 * k}px;top:${17.5 * k}px;width:${72 * k}px;text-align:center;font-weight:600;font-size:${17 * k}px;letter-spacing:-0.01em">9:41</div>
  <div style="position:absolute;left:50%;top:${11 * k}px;width:${126 * k}px;height:${37 * k}px;margin-left:${-63 * k}px;background:#000;border-radius:${19 * k}px"></div>
  <svg style="position:absolute;right:${27 * k}px;top:${21.5 * k}px" width="${80 * k}" height="${13 * k}" viewBox="0 0 80 13" fill="#fff">
    <rect x="0" y="8" width="3.2" height="4.5" rx="1"/><rect x="4.7" y="6" width="3.2" height="6.5" rx="1"/><rect x="9.4" y="3.5" width="3.2" height="9" rx="1"/><rect x="14.1" y="1" width="3.2" height="11.5" rx="1"/>
    <path d="M30.5 3.2a10.6 10.6 0 0 1 7.5 3.1l1.2-1.3a12.4 12.4 0 0 0-17.4 0l1.2 1.3a10.6 10.6 0 0 1 7.5-3.1zm0 3.7a6.9 6.9 0 0 1 4.9 2l1.2-1.3a8.7 8.7 0 0 0-12.2 0l1.2 1.3a6.9 6.9 0 0 1 4.9-2zm0 3.6a3.2 3.2 0 0 1 2.2.9l-2.2 2.4-2.2-2.4a3.2 3.2 0 0 1 2.2-.9z"/>
    <rect x="46.5" y="0.75" width="25" height="11.5" rx="3.6" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1"/>
    <rect x="48.5" y="2.75" width="21" height="7.5" rx="2"/><path d="M73 4.6v3.8a2 2 0 0 0 0-3.8z" fill-opacity=".45"/>
  </svg>
  <div style="position:absolute;left:50%;bottom:${8 * k}px;width:${144 * k}px;height:${5 * k}px;margin-left:${-72 * k}px;background:#fff;border-radius:${3 * k}px;opacity:.92"></div>
</div>`

/** A screen in an iPhone `w` px wide (the screen's width; the frame adds its bezel). */
const phone = (raw, w) => {
  const k = w / VIEWPORT.width
  const h = (w * VIEWPORT.height) / VIEWPORT.width
  const bezel = Math.round(w * 0.0215)
  const r = 55 * k
  return `<div style="position:relative;width:${w + 2 * bezel}px;height:${h + 2 * bezel}px;padding:${bezel}px;border-radius:${r + bezel}px;
    background:linear-gradient(150deg,#56625f 0%,#1b2324 22%,#0b1012 50%,#1d2627 78%,#525e5b 100%);
    box-shadow:0 0 0 ${Math.max(1, k)}px rgba(230,242,238,.12) inset,0 ${30 * k}px ${80 * k}px rgba(0,0,0,.6),0 0 ${120 * k}px rgba(143,169,139,.16)">
    <div style="position:relative;width:${w}px;height:${h}px;border-radius:${r}px;overflow:hidden;background:${BG};box-shadow:0 0 0 ${2 * k}px #000">
      <img src="data:image/png;base64,${b64(join(RAW, `${raw}.png`))}" style="display:block;width:100%;height:100%">${chrome(k)}
    </div></div>`
}

/**
 * The logo's two crescents (a deep teal one opening right, a sage one opening left) centered on the seam
 * at `x`, over a panorama of every image side by side. Each image shows its slice, so they join up.
 */
const crescents = (x, y, r, flip) => {
  const d = r * 0.12 // how thick each crescent is at its widest
  const teal = flip ? 1 : -1
  return `
  <mask id="m${x}a"><circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x - teal * d}" cy="${y}" r="${r}" fill="#000"/></mask>
  <mask id="m${x}b"><circle cx="${x + teal * r * 0.09}" cy="${y}" r="${r * 0.97}" fill="#fff"/><circle cx="${x + teal * (r * 0.09 + d * 0.8)}" cy="${y}" r="${r * 0.97}" fill="#000"/></mask>
  <circle cx="${x}" cy="${y}" r="${r}" fill="url(#teal)" mask="url(#m${x}a)" opacity=".75"/>
  <circle cx="${x + teal * r * 0.09}" cy="${y}" r="${r * 0.97}" fill="url(#sage)" mask="url(#m${x}b)" opacity=".55"/>`
}

const panorama = (count, height) => {
  const seams = Array.from({ length: count + 1 }, (_, i) => i * 1320)
  return `<svg width="${count * 1320}" height="${height}" viewBox="0 0 ${count * 1320} ${height}" style="position:absolute;top:0;left:0">
  <defs>
    <linearGradient id="teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6470"/><stop offset="1" stop-color="#173a43"/></linearGradient>
    <linearGradient id="sage" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8ccb3"/><stop offset="1" stop-color="#6a8566"/></linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
  </defs>
  <g filter="url(#soft)">${seams.map((x, i) => crescents(x, height * (i % 2 ? 0.76 : 0.6), height * (i % 2 ? 0.19 : 0.25), i % 2 === 1)).join('')}</g>
  </svg>`
}

/** One store image laid out 1320 px wide and `H / K` tall, scaled by K to W×H. */
function storeImage(screen, i, { W, H, count }) {
  const K = W / 1320
  const height = Math.round(H / K)
  const top = screen.logo ? 330 : 178
  const textHeight = top + 2 * 123 + 34 + 2 * 61 // headline, gap, up to two lines of sub
  const room = height - textHeight - 70 - 90 // above the phone, and below it
  const screenW = Math.min(screen.logo ? 880 : 936, Math.floor((room / (VIEWPORT.height / VIEWPORT.width + 0.043)) / 2) * 2)
  return `<!doctype html><style>${FONTS}
body{width:${W}px;height:${H}px;overflow:hidden;background:${BG}}
.canvas{position:relative;width:1320px;height:${height}px;transform:scale(${K});transform-origin:0 0;overflow:hidden;font-family:Inter;color:${TEXT};text-align:center;
  background:radial-gradient(ellipse 70% 26% at 50% 10%,rgba(143,169,139,.26),transparent 72%),
    radial-gradient(ellipse 80% 30% at 50% 96%,rgba(106,169,176,.14),transparent 70%),
    linear-gradient(180deg,${BG_TOP} 0%,${BG} 52%,#040d10 100%)}
.pano{position:absolute;top:0;left:${-i * 1320}px}
.logo{position:absolute;left:50%;top:118px;width:330px;transform:translateX(-50%)}
h1,p{text-wrap:balance}
h1{position:relative;font-family:Sora;font-weight:700;font-size:118px;line-height:1.04;letter-spacing:-.03em;padding-top:${top}px}
h1 em{font-style:normal;background:linear-gradient(90deg,#d3e0cf,${SAGE} 70%,#8fa98b);-webkit-background-clip:text;background-clip:text;color:transparent}
p{position:relative;font-weight:500;font-size:46px;line-height:1.32;color:${MUTED};margin:34px auto 0;max-width:1000px}
.device{position:absolute;left:50%;bottom:90px;transform:translateX(-50%)}
</style><div class="canvas"><div class="pano">${panorama(count, height)}</div>
${screen.logo ? `<img class="logo" src="${LOGO}">` : ''}<h1>${screen.headline}</h1><p>${screen.sub}</p>
<div class="device">${phone(screen.raw, screenW)}</div></div>`
}

/** Google Play's feature graphic: the logo and a line on the left, two phones on the right. */
const featureGraphic = () => `<!doctype html><style>${FONTS}
body{width:1024px;height:500px;overflow:hidden;position:relative;font-family:Inter;color:${TEXT};
  background:radial-gradient(ellipse 55% 70% at 78% 20%,rgba(143,169,139,.28),transparent 70%),
    radial-gradient(ellipse 50% 60% at 8% 100%,rgba(106,169,176,.14),transparent 70%),
    linear-gradient(160deg,${BG_TOP} 0%,${BG} 55%,#040d10 100%)}
.copy{position:absolute;left:68px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;width:430px}
.logo{width:300px}
p{font-size:27px;font-weight:500;color:${MUTED};margin-top:30px;line-height:1.38}
.a{position:absolute;left:560px;top:62px;transform:rotate(-7deg)}
.b{position:absolute;left:765px;top:34px;transform:rotate(6deg)}
</style><div class="copy"><img class="logo" src="${LOGO}"><p>${FEATURE.tagline}</p></div>
<div class="a">${phone(FEATURE.left, 196)}</div><div class="b">${phone(FEATURE.right, 196)}</div>`

/**
 * The header at any size: laid out 1920 wide and as tall as the size's shape needs, then scaled. The logo
 * and the line on the left; two phones on the right, over the logo's crescents.
 */
function header({ W, H }) {
  const K = W / 1920
  const height = H / K
  const screenW = Math.min(Math.round(height * 0.33), 366) // two side by side fill the right half
  const frameW = screenW + 2 * Math.round(screenW * 0.0215)
  const frameH = (screenW * VIEWPORT.height) / VIEWPORT.width + 2 * Math.round(screenW * 0.0215)
  const left = 1420 - frameW // the pair, centered on the right half
  const top = (height - frameH) / 2
  return `<!doctype html><style>${FONTS}
body{width:${W}px;height:${H}px;overflow:hidden;background:${BG}}
.canvas{position:relative;width:1920px;height:${height}px;transform:scale(${K});transform-origin:0 0;overflow:hidden;font-family:Inter;color:${TEXT};
  background:radial-gradient(ellipse 50% 65% at 74% 30%,rgba(143,169,139,.26),transparent 70%),
    radial-gradient(ellipse 45% 55% at 6% 100%,rgba(106,169,176,.13),transparent 70%),
    linear-gradient(160deg,${BG_TOP} 0%,${BG} 55%,#040d10 100%)}
.copy{position:absolute;left:150px;top:0;bottom:0;width:800px;display:flex;flex-direction:column;justify-content:center}
.logo{width:540px}
p{font-size:46px;font-weight:500;color:${MUTED};margin-top:46px;line-height:1.38}
.a{position:absolute;left:${left}px;top:${top + 30}px;transform:rotate(-7deg)}
.b{position:absolute;left:${left + frameW}px;top:${top - 18}px;transform:rotate(6deg)}
</style><div class="canvas">
<svg width="1920" height="${height}" style="position:absolute;inset:0">
  <defs>
    <linearGradient id="teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6470"/><stop offset="1" stop-color="#173a43"/></linearGradient>
    <linearGradient id="sage" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8ccb3"/><stop offset="1" stop-color="#6a8566"/></linearGradient>
  </defs>${crescents(1420, height * 0.52, Math.min(height * 0.44, 520), false)}
</svg>
<div class="copy"><img class="logo" src="${LOGO}"><p>${FEATURE.tagline}</p></div>
<div class="a">${phone(FEATURE.left, screenW)}</div><div class="b">${phone(FEATURE.right, screenW)}</div></div>`
}

async function compose() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const render = async (html, width, height, path) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    await page.setContent(html, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    // Opaque RGB: both stores reject images with an alpha channel.
    await sharp(await page.screenshot()).flatten({ background: BG }).png({ compressionLevel: 9 }).toFile(path)
    await page.close()
  }

  const sets = [
    { dir: 'iphone-dynamic-island-large-1320x2868', W: 1320, H: 2868 },
    { dir: 'iphone-dynamic-island-medium-1206x2622', W: 1206, H: 2622 },
    { dir: 'google-play-phone-1080x1920', W: 1080, H: 1920 },
  ]
  for (const set of sets) {
    const dir = join(OUT, set.dir)
    // A screen dropped from the list mustn't linger in the folder.
    await rm(dir, { recursive: true, force: true })
    await mkdir(dir, { recursive: true })
    for (const [i, screen] of SCREENS.entries()) await render(storeImage(screen, i, { ...set, count: SCREENS.length }), set.W, set.H, join(dir, `${screen.file}.png`))
    console.log(`  ✓ ${set.dir} (${(await readdir(dir)).length} images)`)
  }
  await render(featureGraphic(), 1024, 500, join(OUT, 'google-play-feature-graphic.png'))
  console.log('  ✓ google-play-feature-graphic.png')
  await rm(join(OUT, 'header'), { recursive: true, force: true })
  await mkdir(join(OUT, 'header'), { recursive: true })
  for (const size of HEADERS) await render(header(size), size.W, size.H, join(OUT, 'header', `header-${size.W}x${size.H}.png`))
  console.log(`  ✓ header (${HEADERS.map((h) => `${h.W}×${h.H}`).join(', ')})`)
  await browser.close()
}

// ---------- Run ----------

if (process.argv[2] !== 'compose') {
  console.log('Capturing…')
  await capture()
}
console.log('Composing…')
await compose()
console.log(`\nDone: ${OUT}/`)
