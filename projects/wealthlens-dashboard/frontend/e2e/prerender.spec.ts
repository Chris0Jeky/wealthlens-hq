import { test, expect } from "@playwright/test"
import { readdirSync, readFileSync } from "node:fs"
import { buildPrerenderRoutes, routeToOutputFile } from "../scripts/prerender-manifest"

/**
 * Prerender contract (ADR 0001).
 *
 * The webServer builds + prerenders, so every route is a real HTML file in
 * dist with its meta baked in. These tests check the three legs of F5:
 * raw HTML served with baked per-route meta, meaningful no-JS content, and
 * clean hydration (exactly one live copy of each tag afterwards).
 *
 * Note: HTTP 404-for-unknown-routes is GitHub Pages behaviour (404.html);
 * vite preview serves an SPA fallback with 200 instead, so here we assert
 * the 404.html artifact itself rather than the status code.
 */

const SITE_URL = "https://chris0jeky.github.io/wealthlens-hq"

const DEEP_LINKS = [
  {
    path: "charts/wealth-shares",
    ogUrl: `${SITE_URL}/charts/wealth-shares`,
    ogImage: `${SITE_URL}/og/wealth-shares.png`,
  },
  {
    path: "tools/wealth-scale",
    ogUrl: `${SITE_URL}/tools/wealth-scale`,
    ogImage: `${SITE_URL}/og/og-default.png`,
  },
  ...[
    "middle-household",
    "hundred-children",
    "year-you-turned-18",
    "inheritance-tax-guess",
    "pay-since-2008",
    "capital-gains-guess",
    "night-map",
  ].map((slug) => ({
    path: `tools/${slug}`,
    ogUrl: `${SITE_URL}/tools/${slug}`,
    ogImage: `${SITE_URL}/og/${slug}.png`,
  })),
  // Two of the 318 council pages: a short name and the longest.
  ...["leeds", "bournemouth-christchurch-and-poole"].map((slug) => ({
    path: `tools/night-map/${slug}`,
    ogUrl: `${SITE_URL}/tools/night-map/${slug}`,
    ogImage: `${SITE_URL}/og/night-map/${slug}.png`,
  })),
  // Shared results of the wealth calculator: both ends of the line.
  ...["1", "10"].map((tenth) => ({
    path: `tools/wealth-calculator/${tenth}`,
    ogUrl: `${SITE_URL}/tools/wealth-calculator/${tenth}`,
    ogImage: `${SITE_URL}/og/wealth-calculator/${tenth}.png`,
  })),
  {
    path: "simulator",
    ogUrl: `${SITE_URL}/simulator`,
    ogImage: `${SITE_URL}/og/og-default.png`,
  },
]

test.describe("baked HTML (no JavaScript executed — what crawlers see)", () => {
  test("every baked route has portable assets that resolve under the deployment base", async ({
    request,
  }) => {
    const datasets = await (await request.get("data/datasets.json")).json()
    const files = [
      ...buildPrerenderRoutes(datasets.datasets).map((route) => routeToOutputFile(route.path)),
      "404.html",
    ]
    const assets = new Set<string>()

    for (const file of files) {
      const response = await request.get(file)
      expect(response.status(), file).toBe(200)
      const html = await response.text()
      // A missing .html can silently fall back to index.html with 200. Require
      // the actual generated file, and prove that its bytes are what is served.
      expect(html, file).toBe(readFileSync(new URL(`../dist/${file}`, import.meta.url), "utf8"))
      expect(html, file).not.toMatch(/(?:https?:)?\/\/(?:localhost|127(?:\.\d+){3}|\[::1\])[:/]/i)

      const resources = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)]
        .map((match) => match[1]!)
        .filter((url) => /\.(?:js|css)(?:[?#]|$)/.test(url))
      expect(
        resources.some((url) => url.endsWith(".js")),
        file,
      ).toBe(true)
      expect(
        resources.some((url) => url.endsWith(".css")),
        file,
      ).toBe(true)
      for (const url of resources) {
        // Root-relative, NOT route-relative or /assets/: both would break deep
        // links when the site is served from the GitHub Pages repository path.
        expect(url, `${file}: ${url}`).toMatch(/^\/wealthlens-hq\/assets\//)
        assets.add(url)
      }
    }

    for (const asset of assets) {
      const response = await request.get(asset)
      expect(response.status(), asset).toBe(200)
      // An SPA fallback can also return 200 for a missing asset. Prove that
      // each URL serves actual JavaScript/CSS rather than the HTML shell.
      expect(response.headers()["content-type"], asset).toMatch(
        asset.endsWith(".css") ? /text\/css/ : /(?:text|application)\/javascript/,
      )
    }
  })

  // Off until the owner turns the newsletter on (src/config/newsletter.ts).
  test("no built page asks for an email address", () => {
    const dist = new URL("../dist/", import.meta.url)
    const files = readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((file) =>
      file.endsWith(".html"),
    )
    // Every route, the 318 council pages, the embeds, 404.html and offline.html.
    expect(files.length).toBeGreaterThan(300)
    for (const file of files) {
      const html = readFileSync(new URL(file.replaceAll("\\", "/"), dist), "utf8")
      expect(html, file).not.toMatch(/type="email"|buttondown|stay informed/i)
    }
  })

  for (const link of DEEP_LINKS) {
    test(`raw ${link.path} returns 200 with baked route meta`, async ({ request }) => {
      const res = await request.get(link.path)
      expect(res.status()).toBe(200)
      const html = await res.text()

      // Baked, route-specific meta — not the generic shell
      expect(html).toContain(`content="${link.ogUrl}"`)
      expect(html).toContain(`content="${link.ogImage}"`)
      expect(html).toContain(`href="${link.ogUrl}"`) // canonical
      expect(html).toContain("data-wl-meta")
      // Absolute OG image (scrapers ignore relative URLs)
      expect(html).not.toMatch(/property="og:image" content="\/(?!\/)/)
    })
  }

  test("a council's page is small, says its figures, and has a picture of the promised size", async ({
    request,
  }) => {
    const html = await (await request.get("tools/night-map/leeds")).text()
    expect(html).toContain("A typical home cost 3.36 years' pay in 1997 and 6.48 in 2025.")
    expect(html.length).toBeLessThan(60_000)
    const picture = await request.get("og/night-map/leeds.png")
    expect(picture.headers()["content-type"]).toBe("image/png")
    const bytes = await picture.body()
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630])
  })

  test("a shared result has a picture of the promised size", async ({ request }) => {
    const picture = await request.get("og/wealth-calculator/7.png")
    expect(picture.headers()["content-type"]).toBe("image/png")
    const bytes = await picture.body()
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630])
  })

  test("baked chart page carries real article content in the raw HTML", async ({ request }) => {
    const res = await request.get("charts/wealth-shares")
    const html = await res.text()
    expect(html).toContain("<h1")
    // The source line is part of the article — crawlers should see citations
    expect(html.length).toBeGreaterThan(20_000)
  })

  test("404.html is the baked Page-not-found view with noindex", async ({ request }) => {
    const res = await request.get("404.html")
    expect(res.status()).toBe(200)
    const html = await res.text()
    expect(html).toContain("Page not found")
    expect(html).toMatch(/<meta name="robots"[^>]*content="noindex"/)
    expect(html).not.toContain('rel="canonical"')
  })

  test("sitemap.xml lists the prerendered routes with the canonical identity", async ({
    request,
  }) => {
    const res = await request.get("sitemap.xml")
    expect(res.status()).toBe(200)
    const xml = await res.text()
    expect(xml).toContain(`<loc>${SITE_URL}/</loc>`)
    expect(xml).toContain(`<loc>${SITE_URL}/charts/wealth-shares</loc>`)
    expect(xml).toContain(`<loc>${SITE_URL}/tools/wealth-scale</loc>`)
    expect(xml).not.toContain("night-map/")
    expect(xml).not.toContain("wealth-calculator/")
    expect(xml).not.toContain("wealthlens.uk")
    expect(xml).not.toContain("<lastmod>")
  })
})

test.describe("no-JS rendering", () => {
  test.use({ javaScriptEnabled: false })

  test("a deep-linked chart page shows readable content without JavaScript", async ({ page }) => {
    await page.goto("charts/wealth-shares")
    const h1 = page.locator("h1").first()
    await expect(h1).toBeVisible()
    expect((await h1.textContent())?.trim().length).toBeGreaterThan(10)
    // The accessible data fallback ships in the baked HTML
    await expect(page.locator("main")).toContainText(/source/i)
  })
})

test.describe("a phone, before the app has loaded", () => {
  // The baked pages are made at desktop width; on a phone they stand until the app takes over.
  test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" })

  test("no baked page is wider than the screen", async ({ page, request }) => {
    test.setTimeout(120_000)
    await page.route(/\/assets\/[^/]+\.js$/, (route) => route.abort())
    const { datasets } = await (await request.get("data/datasets.json")).json()
    const wide: string[] = []
    for (const { path } of buildPrerenderRoutes(datasets)) {
      await page.goto(`.${path}`, { waitUntil: "load" })
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      if (width > 390) wide.push(`${path}: ${width}px`)
    }
    expect(wide).toEqual([])
  })

  test("an amount typed while the app loads is still there afterwards", async ({ page }) => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    await page.route(/\/assets\/WealthCalculatorView-[^/]+\.js$/, async (route) => {
      await gate
      await route.continue()
    })
    await page.goto("tools/wealth-calculator", { waitUntil: "commit" })
    const box = page.locator("#wealth-input")
    await box.click()
    await box.pressSequentially("70,500")
    const baked = await box.elementHandle()
    release()
    await expect.poll(() => baked!.evaluate((el) => el.isConnected)).toBe(false)
    await expect(box).toHaveValue("70,500")
    await expect(box).toBeFocused()
    await box.press("Enter")
    await expect(page.locator("#panel-single .calc__position")).toContainText("3rd decile")
  })
})

test.describe("hydration over baked HTML", () => {
  test("the app takes over: SPA navigation works without a full reload", async ({ page }) => {
    await page.goto("charts/wealth-shares")
    await page.waitForLoadState("networkidle")
    // Marker survives only if navigation stays client-side
    await page.evaluate(() => {
      ;(window as unknown as { __wlE2eMarker: boolean }).__wlE2eMarker = true
    })
    await page
      .getByRole("navigation", { name: /site/i })
      .getByRole("link", { name: /about/i })
      .click()
    await expect(page).toHaveURL(/\/about$/)
    const markerAlive = await page.evaluate(
      () => (window as unknown as { __wlE2eMarker?: boolean }).__wlE2eMarker === true,
    )
    expect(markerAlive).toBe(true)
  })

  test("hydrated page has exactly one live copy of each meta tag", async ({ page }) => {
    await page.goto("charts/wealth-shares")
    await page.waitForLoadState("networkidle")
    const counts = await page.evaluate(() => ({
      ogTitle: document.head.querySelectorAll('meta[property="og:title"]').length,
      ogUrl: document.head.querySelectorAll('meta[property="og:url"]').length,
      canonical: document.head.querySelectorAll('link[rel="canonical"]').length,
      description: document.head.querySelectorAll('meta[name="description"]').length,
    }))
    expect(counts).toEqual({ ogTitle: 1, ogUrl: 1, canonical: 1, description: 1 })
  })

  test("hydrated title matches the baked title (no drift)", async ({ page, request }) => {
    const raw = await (await request.get("charts/wealth-shares")).text()
    const bakedTitle = raw.match(/<title>([^<]+)<\/title>/)?.[1]
    expect(bakedTitle).toBeTruthy()
    await page.goto("charts/wealth-shares")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveTitle(bakedTitle as string)
  })
})
