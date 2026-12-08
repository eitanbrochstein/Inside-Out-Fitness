// Takes the screenshots for the in-app manual (src/features/help) from the local app.
//
//   pnpm manual:shots              every shot
//   pnpm manual:shots home plan    only these (by name)
//
// Needs the local stack (pnpm db:start) and the dev server on :5188 (pnpm dev --port 5188 --strictPort).
// It rebuilds the throwaway tour accounts first (fixture.sh), signs in with codes from the local mail
// catcher, and drives the installed Google Chrome at a phone's size. Images go to src/assets/manual as
// WebP; their sizes and marker positions to scripts/manual-shots/shots.json and src/features/help/shots.gen.ts.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const BASE = process.env.MANUAL_BASE_URL ?? 'http://localhost:5188'
const MAILPIT = process.env.MANUAL_MAILPIT_URL ?? 'http://127.0.0.1:54324'
const OUT = 'src/assets/manual'
const DATA = 'scripts/manual-shots/shots.json'
const GEN = 'src/features/help/shots.gen.ts'
const WIDTH = 750
const VIEWPORT = { width: 390, height: 844 }
const ACCOUNTS = { demo: 'demo@tour.local.test', coach: 'coach@tour.local.test' }
const ALEX = 'a0000000-0000-4000-8000-000000000031'
const SAM = 'a0000000-0000-4000-8000-000000000001'

/** The live website's address (VITE_APP_URL), shown in place of the dev server's in invite links. */
const APP_URL = (() => {
  try {
    return readFileSync('.env.production.local', 'utf8').match(/^VITE_APP_URL=(\S+)/m)?.[1]?.replace(/\/$/, '')
  } catch {
    return undefined
  }
})()

/** SQL against the local database, as postgres. */
function sql(query) {
  const project = readFileSync('supabase/config.toml', 'utf8').match(/^project_id\s*=\s*"(.+)"/m)[1]
  execFileSync('docker', ['exec', '-i', `supabase_db_${project}`, 'psql', '-U', 'postgres', '-q', '-v', 'ON_ERROR_STOP=1'], { input: query })
}

const only = new Set(process.argv.slice(2))
const wanted = (name) => !only.size || only.has(name)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- Capturing ----------

const data = existsSync(DATA) ? JSON.parse(await readFile(DATA, 'utf8')) : {}

/** Waits for the page to be still: fonts in, loading placeholders gone, the last fade finished. */
async function settle(page, ms = 600) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page
    .waitForFunction(() => !document.querySelector('.animate-shimmer, [role="status"][aria-label="Loading"]'), null, { timeout: 15000 })
    .catch(() => {})
  await page.mouse.move(0, 0)
  await sleep(ms)
}

const round = (n) => Math.round(n * 10) / 10

/** Hides (or shows again) everything fixed to the screen: the tab bar and bottom bars. */
const hideFixed = (page, hide) =>
  page.evaluate((hide) => {
    if (hide) {
      for (const el of document.querySelectorAll('body *'))
        if (getComputedStyle(el).position === 'fixed') el.setAttribute('data-shot-hidden', el.style.visibility)
      for (const el of document.querySelectorAll('[data-shot-hidden]')) el.style.visibility = 'hidden'
    } else {
      for (const el of document.querySelectorAll('[data-shot-hidden]')) {
        el.style.visibility = el.getAttribute('data-shot-hidden') ?? ''
        el.removeAttribute('data-shot-hidden')
      }
    }
  }, hide)

/** The area around some elements, in the screen's coordinates. */
async function areaAround(name, parts, pad, clampBottom) {
  const boxes = await Promise.all(parts.map((p) => p.boundingBox()))
  if (boxes.some((b) => !b)) throw new Error(`${name}: crop target not visible`)
  const x0 = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad)
  const x1 = Math.min(VIEWPORT.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad)
  const y0 = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad)
  const y1 = Math.min(clampBottom, Math.max(...boxes.map((b) => b.y + b.height)) + pad)
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

/**
 * Saves one image. With `crop` (a locator, or several to take the area around all of them) it's a
 * close-up; otherwise the whole screen. `marks` are locators whose centres become numbered markers.
 * A crop of something on the page is scrolled to the top with the fixed bars hidden, and the screen is
 * made taller for a moment if it doesn't fit; a crop of a sheet (`sheet: true`) is taken where it sits.
 */
async function snap(page, name, { crop, marks = [], pad = 12, sheet = false, before } = {}) {
  if (!wanted(name)) return
  await settle(page)
  if (before) await before()

  let area = { x: 0, y: 0, width: VIEWPORT.width, height: VIEWPORT.height }
  let resized = false
  if (crop) {
    const parts = Array.isArray(crop) ? crop : [crop]
    if (sheet) {
      area = await areaAround(name, parts, pad, VIEWPORT.height)
    } else {
      await hideFixed(page, true)
      await parts[0].evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await page.evaluate(() => window.scrollBy(0, -24))
      await sleep(200)
      let rough = await areaAround(name, parts, pad, Infinity)
      if (rough.y + rough.height > VIEWPORT.height) {
        await page.setViewportSize({ width: VIEWPORT.width, height: Math.ceil(rough.y + rough.height + 24) })
        resized = true
        await settle(page, 400)
        await parts[0].evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await page.evaluate(() => window.scrollBy(0, -24))
        await sleep(200)
        rough = await areaAround(name, parts, pad, Infinity)
      }
      area = rough
    }
  }

  // Markers sit on each element's top-right corner, so they point at it without hiding it.
  const points = []
  for (const m of marks) {
    const b = await m.boundingBox()
    if (!b) throw new Error(`${name}: marker target not visible`)
    const x = Math.min(b.x + b.width - 2, area.x + area.width - 10)
    const y = Math.max(b.y + 2, area.y + 10)
    points.push({ x: round(((x - area.x) / area.width) * 100), y: round(((y - area.y) / area.height) * 100) })
  }
  const png = await page.screenshot({ clip: area, animations: 'disabled', caret: 'hide' })
  if (crop && !sheet) await hideFixed(page, false)
  if (resized) await page.setViewportSize(VIEWPORT)

  const { data: webp, info } = await sharp(png).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true })
  await writeFile(`${OUT}/${name}.webp`, webp)
  data[name] = { w: info.width, h: info.height, marks: points }
  console.log(`  ✓ ${name} (${Math.round(webp.length / 1024)} KB)`)
}

// ---------- Helpers for getting around the app ----------

async function go(page, path) {
  await page.goto(BASE + path)
  await settle(page, 300)
}

const dialog = (page, name) => page.getByRole('dialog', { name })

async function closeSheet(page) {
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
  await sleep(300)
}

/** The workout's own Edit/Train switch (Home has another radiogroup called Mode). */
const workoutMode = (page, mode) => page.getByRole('main').getByRole('radio', { name: mode, exact: true })

async function openTodaysWorkout(page) {
  await go(page, '/')
  await page.getByRole('link', { name: /Start workout/ }).click()
  await page.waitForURL('**/w/*')
  await settle(page, 300)
}

async function expand(page, exercise) {
  await page.getByRole('button', { name: new RegExp(`^${exercise}`) }).first().click()
  await sleep(400)
}

// ---------- Signing in ----------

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
  // The field signs in by itself at the sixth digit.
  await page.getByLabel('6-digit code').fill(await waitForCode(email, since))
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15000 })
  await page.close()
}

// ---------- The shots, scene by scene ----------
// A scene sets up one state and takes the shots that share it. Read-only scenes come first; the ones
// that write (logging, finishing, inviting) run last, on the tour accounts only.

const scenes = [
  {
    account: null,
    shots: ['sign-in', 'sign-in-code'],
    async run(page) {
      await go(page, '/login')
      await page.getByLabel('Email', { exact: true }).fill('you@example.com')
      await snap(page, 'sign-in', {
        marks: [
          page.getByRole('radiogroup', { name: 'Sign in or create account' }),
          page.getByLabel('Email', { exact: true }),
          page.getByRole('button', { name: 'Email me a code' }),
        ],
      })
      // The code page without sending an email: it reads the pending sign-in from storage.
      await page.evaluate(() =>
        localStorage.setItem('pendingSignIn', JSON.stringify({ email: 'you@example.com', mode: 'signin', sentAt: Date.now() - 61_000 })),
      )
      await go(page, '/login/verify')
      await snap(page, 'sign-in-code', {
        // Show what everyone else sees instead of the local mail catcher's link.
        before: () =>
          page.evaluate(() => {
            const p = [...document.querySelectorAll('p')].find((el) => el.textContent?.includes('Mailpit'))
            if (p) p.textContent = "Can't find it? Check your spam folder."
          }),
        marks: [page.getByLabel('6-digit code'), page.getByRole('button', { name: /Resend/ })],
      })
    },
  },
  {
    account: 'demo',
    shots: ['home', 'home-tiles', 'new-workout-sheet'],
    async run(page) {
      await go(page, '/')
      await snap(page, 'home', {
        marks: [
          page.getByRole('button', { name: 'New workout' }),
          page.getByRole('button', { name: 'How to use' }),
          page.getByRole('button', { name: 'Settings' }),
          page.getByRole('link', { name: /Start workout/ }),
          page.getByText('This week', { exact: true }),
          page.getByText('Volume this week'),
          page.getByRole('navigation').last(),
        ],
      })
      await snap(page, 'home-tiles', {
        crop: [page.getByText('Your training', { exact: true }), page.locator('nav').filter({ has: page.locator('a[href="/exercises"]') })],
      })
      await page.getByRole('button', { name: 'New workout' }).click()
      await dialog(page, 'New workout').waitFor()
      await snap(page, 'new-workout-sheet')
      await closeSheet(page)
    },
  },
  {
    account: 'demo',
    shots: ['workout-edit', 'set-grid-edit', 'block-actions', 'workout-menu'],
    async run(page) {
      await openTodaysWorkout(page)
      await expand(page, 'Bench Press')
      const bench = page.locator('[id^="block-"]').filter({ hasText: 'Bench Press' }).first()
      await bench.scrollIntoViewIfNeeded()
      await page.evaluate(() => window.scrollTo(0, 0))
      await snap(page, 'workout-edit', {
        marks: [
          page.getByLabel('Workout title'),
          workoutMode(page, 'Edit'),
          page.getByRole('main').getByRole('button', { name: 'More actions' }),
          page.getByRole('button', { name: /^Bench Press/ }).first(),
        ],
      })
      await snap(page, 'set-grid-edit', { crop: bench })
      await bench.getByRole('button', { name: 'Exercise actions' }).click()
      await dialog(page, 'Bench Press').waitFor()
      await snap(page, 'block-actions', { crop: dialog(page, 'Bench Press'), pad: 0, sheet: true })
      await closeSheet(page)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.getByRole('main').getByRole('button', { name: 'More actions' }).click()
      const menu = page.getByRole('dialog')
      await menu.waitFor()
      await snap(page, 'workout-menu', { crop: menu, pad: 0, sheet: true })
      await closeSheet(page)
    },
  },
  {
    account: 'demo',
    shots: ['train-mode'],
    async run(page) {
      await openTodaysWorkout(page)
      await workoutMode(page, 'Train').click()
      await sleep(500)
      await page.evaluate(() => window.scrollTo(0, 0))
      await snap(page, 'train-mode', {
        marks: [
          page.getByText('Target', { exact: true }).first(),
          page.getByLabel('Set 1 weight'),
          page.getByRole('button', { name: 'Complete set 1' }),
          page.getByLabel('Sets done', { exact: true }),
          page.getByRole('button', { name: 'Start workout' }),
        ],
      })
    },
  },
  {
    account: 'demo',
    shots: ['logged-workout', 'logged-bench'],
    async run(page) {
      await go(page, '/workouts/history')
      await page.getByRole('link').filter({ hasText: 'Upper Body A' }).filter({ hasText: 'Week 7' }).first().click()
      await page.waitForURL('**/w/*')
      await settle(page)
      await snap(page, 'logged-workout', {
        marks: [workoutMode(page, 'Logged'), page.getByText('Session', { exact: true }), page.getByRole('button', { name: /Rate effort/ })],
      })
      await expand(page, 'Bench Press')
      await snap(page, 'logged-bench', { crop: page.locator('[id^="block-"]').filter({ hasText: 'Bench Press' }).first() })
    },
  },
  {
    account: 'demo',
    shots: ['client-assigned'],
    async run(page) {
      await go(page, '/workouts')
      await page.getByRole('link').filter({ hasText: 'Lower Body — Day 2' }).first().click()
      await page.waitForURL('**/w/*')
      await settle(page)
      await expand(page, 'Back Squat')
      await page.evaluate(() => window.scrollTo(0, 0))
      await snap(page, 'client-assigned')
    },
  },
  {
    account: 'demo',
    shots: ['plan-week', 'save-weeks'],
    async run(page) {
      await go(page, '/workouts')
      await snap(page, 'plan-week')
      await page.getByRole('button', { name: 'Plan actions' }).click()
      await page.getByRole('button', { name: 'Save weeks as program…' }).click()
      const sheet = dialog(page, 'Save as program')
      await sheet.waitFor()
      await sheet.getByRole('button', { name: 'Previous week' }).click()
      await snap(page, 'save-weeks', { crop: sheet, pad: 0, sheet: true })
      await closeSheet(page)
    },
  },
  {
    account: 'demo',
    shots: ['saved', 'program', 'start-program'],
    async run(page) {
      await go(page, '/workouts/saved')
      await snap(page, 'saved')
      await page.getByRole('link').filter({ hasText: 'Volume block' }).first().click()
      await page.waitForURL('**/programs/*')
      await snap(page, 'program')
      await page.getByRole('button', { name: 'Start program', exact: true }).first().click()
      await dialog(page, 'Start program').waitFor()
      await snap(page, 'start-program', { crop: dialog(page, 'Start program'), pad: 0, sheet: true })
      await closeSheet(page)
    },
  },
  {
    account: 'demo',
    shots: ['add-to-program'],
    async run(page) {
      await go(page, '/workouts/saved')
      await page.getByRole('link').filter({ hasText: 'Upper Body A' }).first().click()
      await page.waitForURL('**/w/*')
      await settle(page, 300)
      await page.getByRole('main').getByRole('button', { name: 'More actions' }).click()
      await page.getByRole('button', { name: 'Add to program…' }).click()
      await dialog(page, 'Add to program').waitFor()
      await sleep(300)
      await dialog(page, 'Add to program').getByRole('button').filter({ hasText: 'Volume block' }).click()
      await sleep(400)
      await snap(page, 'add-to-program', { crop: page.getByRole('dialog'), pad: 0, sheet: true })
      await closeSheet(page)
    },
  },
  {
    account: 'demo',
    shots: ['exercises', 'exercise-detail', 'max-sheet', 'one-rep-max'],
    async run(page) {
      await go(page, '/exercises')
      await snap(page, 'exercises', {
        marks: [page.getByRole('button', { name: '1RM calculator' }), page.getByRole('button', { name: 'New exercise' })],
      })
      await page.getByRole('main').getByRole('button', { name: /^Bench Press/ }).first().click()
      await page.waitForURL('**/exercises/*')
      await page.locator('.recharts-surface').first().waitFor({ timeout: 10000 }).catch(() => {})
      await snap(page, 'exercise-detail')
      await page.getByRole('button', { name: /^Stored 1RM/ }).click()
      await dialog(page, 'Bench Press').waitFor()
      await snap(page, 'max-sheet', { crop: dialog(page, 'Bench Press'), pad: 0, sheet: true })
      await closeSheet(page)
      await page.evaluate(() => localStorage.removeItem('one-rep-max-method'))
      await page.getByRole('main').getByRole('link', { name: 'Estimate from a set' }).click()
      await page.waitForURL('**/tools/1rm*')
      await snap(page, 'one-rep-max')
    },
  },
  {
    account: 'demo',
    shots: ['progress', 'exercise-progress'],
    async run(page) {
      await go(page, '/progress')
      await page.locator('.recharts-surface').first().waitFor({ timeout: 10000 }).catch(() => {})
      await snap(page, 'progress')
      await page.getByRole('main').getByRole('link').filter({ hasText: 'Bench Press' }).first().click()
      await page.waitForURL('**/progress/*')
      await page.locator('.recharts-surface').first().waitFor({ timeout: 10000 }).catch(() => {})
      await snap(page, 'exercise-progress')
    },
  },
  {
    account: 'demo',
    shots: ['settings-loading', 'settings-notifications', 'settings-appearance', 'settings-coaching'],
    async run(page) {
      await go(page, '/settings')
      const label = (text) => page.getByRole('main').getByText(text, { exact: true }).first()
      const card = (group) => page.locator('main > div').filter({ has: page.getByRole('radiogroup', { name: group }) })
      await snap(page, 'settings-loading', { crop: [label('Loading'), card('Units')] })
      await snap(page, 'settings-notifications', { crop: [label('Notifications'), label('Loading').locator('xpath=preceding-sibling::*[1]')] })
      await snap(page, 'settings-appearance', { crop: [label('Appearance'), card('Theme')] })
      await snap(page, 'settings-coaching', {
        crop: [label('Coaching'), label('Your coach').locator('xpath=following-sibling::*[1]')],
      })
    },
  },
  {
    account: 'demo',
    shots: ['join'],
    async run(page) {
      await go(page, '/join/JOINTOUR')
      await snap(page, 'join')
    },
  },
  {
    account: 'coach',
    shots: ['coach-home', 'clients', 'client-page', 'coach-review', 'coach-edit-assigned'],
    async run(page) {
      await go(page, '/coach')
      await snap(page, 'coach-home', {
        marks: [page.getByRole('radiogroup', { name: 'Mode' }), page.getByRole('link', { name: /Clients/ }).first(), page.getByRole('navigation').last()],
      })
      await go(page, '/coach/clients')
      await snap(page, 'clients', { marks: [page.getByRole('button', { name: 'Invite a client' })] })
      await go(page, `/coach/clients/${ALEX}`)
      await snap(page, 'client-page')
      await page.getByRole('link').filter({ hasText: 'Upper Body A' }).first().click()
      await page.waitForURL('**/w/*')
      await settle(page)
      await page.getByText('Comments', { exact: true }).first().scrollIntoViewIfNeeded()
      await page.evaluate(() => window.scrollBy(0, 200))
      await snap(page, 'coach-review')
      await go(page, `/coach/clients/${ALEX}`)
      await page.getByRole('button', { name: 'Next week' }).first().click()
      await settle(page, 300)
      await page.getByRole('link').filter({ hasText: 'Upper Body' }).first().click()
      await page.waitForURL('**/w/*')
      await expand(page, 'Bench Press')
      await page.evaluate(() => window.scrollTo(0, 0))
      await snap(page, 'coach-edit-assigned')
    },
  },
  {
    account: 'coach',
    shots: ['template', 'assign-workout'],
    async run(page) {
      await go(page, '/coach/templates')
      await page.getByRole('link').filter({ hasText: 'Upper Body A' }).first().click()
      await page.waitForURL('**/w/*')
      await settle(page, 300)
      await page.getByRole('main').getByRole('button', { name: 'More actions' }).click()
      await page.getByRole('dialog').waitFor()
      await snap(page, 'template')
      await closeSheet(page)
      await go(page, '/coach/assign')
      await page.getByRole('button').filter({ hasText: 'Workout template' }).click()
      await page.getByRole('dialog').getByRole('button').filter({ hasText: 'Upper Body A' }).first().click()
      await page.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => {})
      for (const name of ['Alex Morgan', 'Jordan Lee', 'Taylor Smith']) await page.getByRole('checkbox', { name: new RegExp(name) }).click()
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await snap(page, 'assign-workout')
    },
  },

  // ---------- These write, to the tour accounts only ----------
  {
    account: 'demo',
    shots: ['train-logging', 'home-live', 'finish-sheet', 'workout-complete'],
    async run(page) {
      await openTodaysWorkout(page)
      await workoutMode(page, 'Train').click()
      await page.getByRole('button', { name: 'Start workout' }).click()
      await sleep(400)
      const bench = page.locator('[id^="block-"]').filter({ hasText: 'Bench Press' }).first()
      // Heavier than any set in the history on the last one, so it's a record; one rep short on the
      // second, so it differs from the plan.
      await page.getByLabel('Set 2 reps done').fill('4')
      await page.getByLabel('Set 3 weight').fill('195')
      for (const n of [1, 2, 3]) {
        await page.getByRole('button', { name: `Complete set ${n}` }).click()
        await sleep(500)
      }
      await snap(page, 'train-logging', { crop: bench })
      for (const exercise of ['Dumbbell Row', 'Overhead Press']) {
        const block = page.locator('[id^="block-"]').filter({ hasText: exercise }).first()
        if (!(await block.getByRole('button', { name: 'Complete set 1' }).isVisible())) await block.getByRole('button', { name: new RegExp(`^${exercise}`) }).first().click()
        for (const n of [1, 2, 3]) {
          await block.getByRole('button', { name: `Complete set ${n}` }).click()
          await sleep(400)
        }
      }
      // Started an hour ago, as if trained for real; the summary's time comes from this.
      sql(`update public.workouts set started_at = now() - interval '52 minutes' where owner_id = '${SAM}' and status = 'in_progress';`)
      await go(page, '/')
      await snap(page, 'home-live', { crop: page.locator('main section, main > div').filter({ hasText: /Continue/ }).first() })
      await page.getByRole('link', { name: /Continue/ }).click()
      await page.waitForURL('**/w/*')
      await settle(page, 300)
      await page.getByRole('button', { name: 'Finish workout' }).click()
      const finish = dialog(page, 'Finish workout?')
      await finish.waitFor()
      await snap(page, 'finish-sheet', { crop: finish, pad: 0, sheet: true })
      await finish.getByRole('button', { name: 'Finish workout' }).click()
      await page.getByRole('radio', { name: '7, Hard' }).click()
      await sleep(400)
      await snap(page, 'workout-complete', { crop: page.getByRole('dialog'), pad: 0, sheet: true })
    },
  },
  {
    account: 'coach',
    shots: ['invite-ready'],
    async run(page) {
      await go(page, '/coach/clients')
      await page.getByRole('button', { name: 'Invite a client' }).click()
      await page.getByRole('button', { name: 'Create invite link' }).click()
      await dialog(page, 'Invite ready').waitFor()
      await snap(page, 'invite-ready', {
        crop: dialog(page, 'Invite ready'),
        pad: 0,
        sheet: true,
        before: () => APP_URL && page.evaluate(([from, to]) => {
          const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          while (walk.nextNode()) walk.currentNode.textContent = walk.currentNode.textContent.replaceAll(from, to)
        }, [BASE, APP_URL]),
      })
    },
  },
]

// ---------- Run ----------

const todo = scenes.filter((s) => s.shots.some(wanted))
if (!todo.length) {
  console.error(`No shot is called ${[...only].join(', ')}. Shots: ${scenes.flatMap((s) => s.shots).join(', ')}`)
  process.exit(1)
}

console.log('Rebuilding the tour accounts…')
execFileSync('scripts/manual-shots/fixture.sh', { stdio: 'inherit' })
await mkdir(OUT, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const contexts = {}
async function contextFor(account) {
  const key = account ?? 'signed-out'
  if (contexts[key]) return contexts[key]
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    timezoneId: 'UTC', // the seed's dates are the database's, which runs on UTC
    locale: 'en-US',
    serviceWorkers: 'block',
    permissions: ['notifications'],
  })
  // Toasts would land on top of what's being shown.
  await context.addInitScript(() => {
    const hide = () => {
      const style = document.createElement('style')
      style.textContent = '[data-sonner-toaster]{display:none!important}'
      document.head.append(style)
    }
    if (document.head) hide()
    else document.addEventListener('DOMContentLoaded', hide)
  })
  if (account) await signIn(context, ACCOUNTS[account])
  return (contexts[key] = context)
}

const failed = []
for (const scene of todo) {
  console.log(`${scene.shots.join(', ')} (${scene.account ?? 'signed out'})`)
  const page = await (await contextFor(scene.account)).newPage()
  try {
    await scene.run(page)
  } catch (error) {
    failed.push(scene.shots.join(', '))
    console.error(`  ✗ ${error.message.split('\n')[0]}`)
    await page.screenshot({ path: join(tmpdir(), `manual-shot-failed-${scene.shots[0]}.png`) }).catch(() => {})
  }
  await page.close()
}
await browser.close()

// Only images that exist go in the manifest, so a shot the manual uses but nobody took fails tsc.
const names = Object.keys(data)
  .filter((n) => existsSync(`${OUT}/${n}.webp`))
  .sort()
await writeFile(DATA, `${JSON.stringify(Object.fromEntries(names.map((n) => [n, data[n]])), null, 2)}\n`)
const ident = (n) => n.replace(/-(\w)/g, (_, c) => c.toUpperCase())
await writeFile(
  GEN,
  `// Generated by scripts/manual-shots/capture.mjs (pnpm manual:shots). Don't edit by hand.
import type { ShotInfo } from './types'
${names.map((n) => `import ${ident(n)} from '@/assets/manual/${n}.webp'`).join('\n')}

export const SHOTS = {
${names.map((n) => `  '${n}': { src: ${ident(n)}, w: ${data[n].w}, h: ${data[n].h}, marks: [${data[n].marks.map((m) => `{ x: ${m.x}, y: ${m.y} }`).join(', ')}] },`).join('\n')}
} as const satisfies Record<string, ShotInfo>

export type ShotName = keyof typeof SHOTS
`,
)

if (failed.length) {
  console.error(`\nFailed: ${failed.join(' | ')} (screenshots of where they stopped: ${join(tmpdir(), 'manual-shot-failed-*.png')})`)
  process.exit(1)
}
console.log(`\nDone: ${names.length} images in ${OUT}.`)
