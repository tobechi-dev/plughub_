import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const AXE_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22a',
  'wcag22aa',
  'best-practice',
]

const ROUTES: { name: string; path: string; heading: RegExp }[] = [
  {
    name: 'home',
    path: '/',
    heading: /Backend plumbing you can install or generate\./,
  },
  { name: 'docs index', path: '/docs', heading: /Run it without guessing\./ },
  { name: 'introduction', path: '/docs/introduction', heading: /Introduction/ },
  { name: 'quickstart', path: '/docs/quickstart', heading: /Quickstart/ },
  { name: 'concepts', path: '/docs/concepts', heading: /Core concepts/ },
  { name: 'cli reference', path: '/docs/cli', heading: /CLI reference/ },
  { name: 'registry guide', path: '/docs/registry', heading: /Registry/ },
  {
    name: 'email migration guide',
    path: '/docs/email-packages-migration',
    heading: /Email package migration/,
  },
  { name: 'troubleshooting', path: '/docs/troubleshooting', heading: /Troubleshooting/ },
  { name: 'community', path: '/docs/community', heading: /Community/ },
  {
    name: 'registry',
    path: '/registry',
    heading: /The registry behind the packages and optional CLI\./,
  },
  {
    name: 'not found',
    path: '/this-page-does-not-exist',
    heading: /That page is not in the registry\./,
  },
]

async function expectNoSeriousAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  const blocking = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  )
  expect(
    blocking.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target),
    })),
    'axe serious/critical violations',
  ).toEqual([])
}

test.describe('routes', () => {
  for (const route of ROUTES) {
    test(`${route.name} renders without overflow, console errors, or serious axe violations`, async ({
      page,
    }) => {
      const pageErrors: string[] = []
      page.on('pageerror', (error) => pageErrors.push(error.message))

      await page.goto(route.path, { waitUntil: 'networkidle' })
      await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible()

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0)

      await expectNoSeriousAxeViolations(page)
      expect(pageErrors).toEqual([])
    })
  }
})

test('brand metadata, icons, and social image are served', async ({ request }) => {
  for (const path of [
    '/favicon.svg',
    '/plughub-logo.svg',
    '/apple-touch-icon.png',
    '/og-image.png',
    '/llms.txt',
  ]) {
    const response = await request.get(path)
    expect(response.ok(), `${path} should be served`).toBe(true)
    expect((await response.body()).byteLength, `${path} should not be empty`).toBeGreaterThan(0)
  }

  const favicon = await (await request.get('/favicon.svg')).text()
  expect(favicon).toContain('#0b1519')
  expect(favicon).not.toContain('#d9ff43')

  const html = await (await request.get('/')).text()
  expect(html).toContain('rel="icon" type="image/svg+xml" href="/favicon.svg?v=2"')
  expect(html).toContain('rel="apple-touch-icon"')
  expect(html).toContain('property="og:image"')
  expect(html).toContain('content="https://plughub-navy.vercel.app/og-image.png"')
  expect(html).toContain('name="twitter:card" content="summary_large_image"')
})

test('footer colophon shows the current year and links back to the top', async ({ page }) => {
  await page.goto('/docs/quickstart', { waitUntil: 'networkidle' })
  const footer = page.getByRole('contentinfo')
  const year = await page.evaluate(() => new Date().getFullYear())

  await expect(footer.getByText('Packages first. Optional glue. Open contracts.')).toBeVisible()
  await expect(footer.getByText(`© ${year} Plughub contributors`)).toBeVisible()
  await expect(footer).not.toContainText('Tobechukwu')

  const backToTop = footer.getByRole('link', { name: 'Back to top' })
  await backToTop.scrollIntoViewIfNeeded()
  await backToTop.click()

  await expect(page).toHaveURL(/#top$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('registry console switches install path and providers using manifest data', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const consoleRegion = page.getByRole('complementary', { name: 'Registry quick start' })

  await expect(
    consoleRegion.getByRole('button', { name: 'Packages', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(
    consoleRegion.locator('code', {
      hasText: 'npm install @plughub_/email @plughub_/provider-email-resend',
    }),
  ).toBeVisible()
  await expect(
    consoleRegion.locator('code', { hasText: 'npm install @plughub_/provider-storage-s3' }),
  ).toBeVisible()

  await consoleRegion.getByRole('button', { name: 'SMTP', exact: true }).click()
  await expect(
    consoleRegion.locator('code', {
      hasText: 'npm install @plughub_/email @plughub_/provider-email-smtp',
    }),
  ).toBeVisible()

  await consoleRegion.getByRole('button', { name: 'Backkit glue', exact: true }).click()
  await expect(
    consoleRegion.getByRole('button', { name: 'Backkit glue', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(
    consoleRegion.locator('code', {
      hasText: /npx @plughub_\/backkit add email --provider smtp$/,
    }),
  ).toBeVisible()
  await expect(
    consoleRegion.locator('code', {
      hasText: 'npx @plughub_/backkit add email --provider smtp --http',
    }),
  ).toBeVisible()
  await expect(
    consoleRegion.locator('code', { hasText: 'npx @plughub_/backkit add storage' }),
  ).toBeVisible()

  await consoleRegion.getByRole('button', { name: 'Resend', exact: true }).click()
  await expect(
    consoleRegion.locator('code', {
      hasText: /npx @plughub_\/backkit add email --provider resend$/,
    }),
  ).toBeVisible()
})

test('copy reports success and failure to assistive tech', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const consoleRegion = page.getByRole('complementary', { name: 'Registry quick start' })
  const command = 'npm install @plughub_/email @plughub_/provider-email-resend'

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => undefined },
    })
  })
  await consoleRegion.getByRole('button', { name: `Copy command: ${command}` }).click()
  await expect(consoleRegion.getByRole('button', { name: 'Copied' })).toBeVisible()
  await expect(consoleRegion.getByRole('status').first()).toHaveText('Copied command to clipboard.')

  await page.reload({ waitUntil: 'networkidle' })
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => Promise.reject(new Error('denied')) },
    })
    document.execCommand = () => false
  })
  await consoleRegion.getByRole('button', { name: `Copy command: ${command}` }).click()
  await expect(consoleRegion.getByRole('button', { name: 'Copy failed. Try again' })).toBeVisible()
  await expect(consoleRegion.getByRole('button', { name: 'Copy failed. Try again' })).toHaveText(
    /Failed/,
  )
  await expect(consoleRegion.getByRole('status').first()).toHaveText(
    'Could not copy command. Select the text and copy it manually.',
  )
})

test('code samples, file trees, and env tables are focusable labelled regions', async ({
  page,
}) => {
  await page.goto('/docs/quickstart', { waitUntil: 'networkidle' })
  const codeRegion = page.getByRole('region', { name: /code sample/ }).first()
  await expect(codeRegion).toHaveAttribute('tabindex', '0')
  await codeRegion.focus()
  await expect(codeRegion).toBeFocused()

  await page.goto('/', { waitUntil: 'networkidle' })
  const treeRegion = page.getByRole('region', { name: 'Backkit glue file tree' })
  await expect(treeRegion).toHaveAttribute('tabindex', '0')

  await page.goto('/registry', { waitUntil: 'networkidle' })
  const envTable = page.getByRole('region', { name: 'Resend environment variables' })
  await expect(envTable).toHaveAttribute('tabindex', '0')
  await expect(envTable.getByRole('table')).toBeVisible()
})

test.describe('keyboard and focus', () => {
  test('desktop command palette traps focus and restores it to the trigger', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop header search trigger')
    await page.goto('/', { waitUntil: 'networkidle' })
    const trigger = page.locator('header [data-palette-trigger]')
    await trigger.click()

    const dialog = page.getByRole('dialog', { name: 'Search Plughub' })
    const input = dialog.getByRole('combobox', { name: 'Search docs, registry, and commands' })
    await expect(dialog).toBeVisible()
    await expect(input).toBeFocused()

    for (let press = 0; press < 16; press += 1) {
      await page.keyboard.press(press % 5 === 4 ? 'Shift+Tab' : 'Tab')
      const focusInsideDialog = await page.evaluate(
        () => document.activeElement?.closest('dialog') !== null,
      )
      expect(focusInsideDialog, `focus inside dialog after ${press + 1} tabs`).toBe(true)
    }

    await input.fill('email')
    await expect(dialog.getByRole('option').filter({ hasText: 'Resend provider' })).toBeVisible()
    await expectNoSeriousAxeViolations(page)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()

    await page.locator('h1').click()
    await page.keyboard.press('Control+K')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test('mobile menu closes on Escape and outside press, then palette restores to a visible trigger', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'mobile menu trigger')
    await page.goto('/', { waitUntil: 'networkidle' })
    const menuTrigger = page.locator('[data-mobile-menu-trigger]')
    const mobileNav = page.locator('#mobile-nav')

    await menuTrigger.click()
    await expect(menuTrigger).toHaveAttribute('aria-expanded', 'true')
    await expect(mobileNav).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(menuTrigger).toHaveAttribute('aria-expanded', 'false')
    await expect(mobileNav).toHaveCount(0)
    await expect(menuTrigger).toBeFocused()

    await menuTrigger.click()
    await page.locator('h1').click()
    await expect(menuTrigger).toHaveAttribute('aria-expanded', 'false')
    await expect(mobileNav).toHaveCount(0)

    await menuTrigger.click()
    await mobileNav.getByRole('button', { name: 'Search docs, registry, and commands' }).click()
    const dialog = page.getByRole('dialog', { name: 'Search Plughub' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('combobox')).toBeFocused()
    await expectNoSeriousAxeViolations(page)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(menuTrigger).toBeFocused()

    await page.locator('h1').click()
    await page.keyboard.press('Control+K')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(menuTrigger).toBeFocused()
  })
})
