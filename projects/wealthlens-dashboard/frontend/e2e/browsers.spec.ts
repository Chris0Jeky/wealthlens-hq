import { test, expect, type Page } from "@playwright/test"
import { VALID_CHART_NAMES } from "../src/constants/charts"

/**
 * The same visit in Chromium, Firefox and WebKit, the engine of Safari, on a phone and a desktop:
 * every page opens without an error and fits its screen, and the tools answer.
 *
 * The tax and wealth figures below were worked out by hand from the rules each page cites, so a
 * change here is a change to what the site tells people.
 */
const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
]

/** Open a page and wait until the app has taken over from the baked one and is quiet. */
async function open(page: Page, path: string) {
  await page.goto(`./${path}`, { waitUntil: "networkidle" })
  await page.waitForFunction(() => {
    const app = document.getElementById("app") as { __vue_app__?: unknown } | null
    return Boolean(app?.__vue_app__)
  })
}

const PAGES = [
  "",
  "story",
  "tools",
  ...[
    "middle-household",
    "hundred-children",
    "year-you-turned-18",
    "inheritance-tax-guess",
    "pay-since-2008",
    "capital-gains-guess",
    "night-map",
    "wealth-scale",
    "wealth-calculator",
    "tax-calculator",
    "wealth-tax-simulator",
  ].map((tool) => `tools/${tool}`),
  "simulator",
  "data-sources",
  "methodology",
  "about",
  "contribute",
  "faq",
]

for (const { name, width, height } of SIZES) {
  test.describe(`on a ${name}`, () => {
    test.use({ viewport: { width, height }, contextOptions: { reducedMotion: "reduce" } })

    test("every page opens and fits the screen", async ({ page }) => {
      test.setTimeout(240_000)
      const faults: string[] = []
      let at = ""
      page.on("pageerror", (error) => faults.push(`${at}: ${error.message}`))
      const visit = async (path: string) => {
        at = `/${path}`
        await open(page, path)
        await expect(page.locator("main h1").first(), at).toBeVisible()
        const wide = await page.evaluate(() => document.documentElement.scrollWidth)
        if (wide > width) faults.push(`${at}: ${wide}px wide on a ${width}px screen`)
      }
      for (const path of PAGES) await visit(path)
      for (const chart of VALID_CHART_NAMES) {
        await visit(`charts/${chart}`)
        // A drawn chart: its canvas has a size and more than one colour.
        const canvas = page.locator("main canvas").first()
        await expect(canvas, at).toBeVisible()
        await expect
          .poll(
            () =>
              canvas.evaluate((el: HTMLCanvasElement) => {
                const { data } = el.getContext("2d")!.getImageData(0, 0, el.width, el.height)
                const seen = new Set<number>()
                for (let i = 0; i < data.length; i += 4 * 97)
                  seen.add((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3])
                return seen.size
              }),
            { message: at },
          )
          .toBeGreaterThan(2)
      }
      expect(faults).toEqual([])
    })

    test("the tax calculator takes typed amounts and gives the HMRC answer", async ({ page }) => {
      await open(page, "tools/tax-calculator")
      const box = page.locator("#salary-input")
      const answer = page.getByLabel("Tax calculation results")
      for (const [typed, combined, left] of [
        ["£50,000", "21.0%", "£39,520"],
        // Over £100,000 the allowance is £5,000 lower: tax £33,432.20, insurance £4,210.61.
        ["110000.50", "34.2%", "£72,358"],
        ["150 000", "39.1%", "£91,286"],
        ["0", "0.0%", "£0"],
      ]) {
        await box.fill(typed)
        await box.press("Enter")
        await expect(answer.locator(".calc__rate-value--primary")).toHaveText(combined)
        await expect(answer.locator(".calc__rate-value").last()).toHaveText(left)
      }
      // Beside the box the button is as tall as the box; on a phone it goes underneath.
      const sizes = await page.locator(".calc__input-row").evaluate((row) => {
        const [input, button] = ["input", "button"].map((tag) =>
          row.querySelector(tag)!.getBoundingClientRect(),
        )
        return { input: input!.height, button: button!.height, beside: button!.top === input!.top }
      })
      if (sizes.beside) expect(sizes.button).toBe(sizes.input)
      else expect(sizes.button).toBe(48)
      await box.fill("50.000,00")
      await expect(page.getByRole("alert")).toContainText("Enter a salary")
    })

    test("the wealth calculator places typed amounts", async ({ page }) => {
      await open(page, "tools/wealth-calculator")
      const box = page.locator("#wealth-input")
      const place = page.locator("#panel-single .calc__position")
      for (const [typed, tenth, share] of [
        ["£293,700", "6th", "50%"],
        ["1200500", "10th", "90%"],
        ["-£5,000", "1st", "lowest 3%"],
      ]) {
        await box.fill(typed)
        await box.press("Enter")
        await expect(place).toContainText(`You are in the ${tenth} decile`)
        await expect(place).toContainText(share)
      }
      // Every amount under the ten blocks is there in full; a phone leaves the row out.
      const cut = await page
        .locator("#panel-single .calc__bar-range")
        .evaluateAll((cells) =>
          cells.filter((cell) => cell.scrollWidth > cell.clientWidth).map((c) => c.textContent),
        )
      expect(cut).toEqual([])
    })

    test("the wealth tax sliders move the estimate", async ({ page }) => {
      await open(page, "tools/wealth-tax-simulator")
      const revenue = page.locator(".sim__revenue")
      // £10 billion / 0.57% is the wealth above £2 million in the source's Table 1; 1% of it.
      await expect(revenue).toHaveText("£17.5 billion")
      const start = page.locator("#threshold-0")
      for (let i = 0; i < 4; i++) await start.press("ArrowRight")
      await expect(start).toHaveAttribute("aria-valuetext", "£10m")
      await expect(revenue).toHaveText("£8.9 billion")
      await page.locator("#rate-0").press("ArrowRight")
      await expect(revenue).toHaveText("£13.4 billion")
    })

    test("each one-minute question takes a guess and answers it", async ({ page }) => {
      for (const tool of [
        "middle-household",
        "hundred-children",
        "year-you-turned-18",
        "inheritance-tax-guess",
        "pay-since-2008",
        "capital-gains-guess",
      ]) {
        await open(page, `tools/${tool}`)
        if (tool === "middle-household")
          await page.getByRole("button", { name: "Wales", exact: true }).click()
        await page.locator("main input[type=range]").first().press("ArrowRight")
        await page.locator('main button[class$="-go"]').first().click()
        await expect(page.locator("main"), tool).toContainText(/You (guessed|drew) £?\d/)
      }
    })

    test("the story shows its picture, in 3D or as plain bars, and moves on", async ({ page }) => {
      test.setTimeout(120_000)
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await open(page, "story")
      const next = page.locator(".step--next")
      for (let i = 0; i < 3; i++) await next.click()
      await expect(page.locator(".card.on h2")).toHaveText("Which one is yours?")
      // The scene puts up its labels once it has drawn; without WebGL the page shows bars.
      const drawn = page.locator(".label--you")
      const bars = page.locator(".bars")
      await expect
        .poll(
          async () =>
            (await bars.count()) > 0 ||
            ((await drawn.count()) > 0 &&
              (await drawn.first().evaluate((el) => getComputedStyle(el).visibility)) ===
                "visible"),
          { timeout: 90_000 },
        )
        .toBe(true)
      console.log(`${test.info().project.name}, ${name}: ${(await bars.count()) ? "bars" : "3D"}`)
      expect(errors).toEqual([])
    })
  })
}
