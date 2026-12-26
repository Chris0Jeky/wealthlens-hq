import { test, expect, type Page } from "@playwright/test"

/**
 * /story: one scene, thirteen steps. Checks the way through, the reader's place and
 * the layout on a phone and a desktop. The picture itself is judged by eye.
 *
 * CI draws 3D in software, which takes seconds a frame at this size. So the way
 * through is checked with the plain bars, and one test checks that the scene starts.
 */
const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
]

/** Make the page behave as it does where WebGL is missing. */
const withoutWebGL = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
      return kind.startsWith("webgl") ? null : original.call(this, kind)
    } as typeof original
  })

for (const size of SIZES) {
  test.describe(`story on ${size.name}`, () => {
    test.use({
      viewport: { width: size.width, height: size.height },
      contextOptions: { reducedMotion: "reduce" },
    })

    test("reads from the first step to the last with Next, and back", async ({ page }) => {
      await withoutWebGL(page)
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await page.goto("story")
      const title = page.locator(".card.on h2")
      await expect(title).toHaveText("This is all of it.")
      const steps = await page.locator(".card").count()
      const read = async () => {
        const year = page.locator(".year")
        const at = (await year.count()) ? ` ${(await year.textContent())?.trim()}` : ""
        return `${(await title.textContent())?.trim()}${at}`
      }
      // One press a step, plus three more for the stops inside the long years step.
      const forward = [await read()]
      for (let i = 0; i < steps + 2; i++) {
        await page.locator(".step--next").click()
        await expect.poll(read).not.toBe(forward[forward.length - 1])
        forward.push(await read())
      }
      expect(new Set(forward).size).toBe(steps + 3)
      expect(forward.filter((t) => t.startsWith("Go back to 1900."))).toEqual(
        ["1900", "1950", "1984", "2025"].map((y) => `Go back to 1900. ${y}`),
      )
      const back = [await read()]
      for (let i = 0; i < steps + 2; i++) {
        await page.getByRole("button", { name: "Back" }).click()
        await expect.poll(read).not.toBe(back[back.length - 1])
        back.push(await read())
      }
      expect(back.reverse()).toEqual(forward)
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width).toBeLessThanOrEqual(size.width)
      expect(errors).toEqual([])
    })

    test("shows its title whole under the Beta bar, and after the bar has gone", async ({
      page,
    }) => {
      await withoutWebGL(page)
      await page.goto("story")
      await expect(page.locator(".card.on h2")).toHaveText("This is all of it.")
      // This build has no Beta bar, so give its place the height the bar takes on a phone.
      const setBar = (height: number) =>
        page.evaluate((h) => {
          const bar = document.querySelector<HTMLElement>("[data-pulseboard-bar]")!
          bar.hidden = h === 0
          bar.style.height = `${h}px`
        }, height)
      const edges = () =>
        page.evaluate(() => {
          const at = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
          return {
            clear: at(".opening").top - at(".masthead").bottom,
            below: window.innerHeight - at(".step--next").bottom,
          }
        })
      for (const height of [62, 0]) {
        await setBar(height)
        // The page measures again a frame after the bar changes, so wait for all three together.
        await expect(async () => {
          const { clear, below } = await edges()
          expect(clear).toBeGreaterThan(0)
          expect(clear).toBeLessThan(60)
          expect(below).toBeGreaterThanOrEqual(0)
        }).toPass({ timeout: 10_000 })
      }
    })

    test("keeps the reader's place from the slider to the end", async ({ page }) => {
      await withoutWebGL(page)
      await page.goto("story")
      for (let i = 0; i < 3; i++) await page.locator(".step--next").click()
      const typed = page.locator(".ask-type input")
      await typed.fill("16,500")
      await expect(page.locator(".ask-out")).toContainText("About 10 in every 100")
      for (let i = 0; i < 6; i++) await page.locator(".step--next").click()
      await expect(page.locator(".card.on")).toContainText(
        "About 10 in every 100 households have less",
      )
    })

    test("starts the scene and puts its labels in place", async ({ page }) => {
      test.setTimeout(120_000)
      await page.goto("story")
      for (let i = 0; i < 3; i++) await page.locator(".step--next").click()
      // A label is shown only once the scene has drawn a frame and measured where it goes.
      await expect(page.locator(".label--you")).toHaveCSS("visibility", "visible", {
        timeout: 90_000,
      })
      await expect(page.locator(".bars")).toHaveCount(0)
      // And the picture is more than blank paper: hide the text and count its colours.
      await page.addStyleTag({ content: ".stage > :not(canvas), .masthead { opacity: 0 }" })
      const png = (await page.screenshot({ timeout: 60_000 })).toString("base64")
      const colours = await page.evaluate(async (data) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const flat = new OffscreenCanvas(image.width, image.height).getContext("2d")!
        flat.drawImage(image, 0, 0)
        const pixels = new Uint32Array(
          flat.getImageData(0, 0, image.width, image.height).data.buffer,
        )
        return new Set(pixels).size
      }, png)
      expect(colours).toBeGreaterThan(500)
    })
  })
}

test("a phone turned on its side stays on the same step", async ({ page }) => {
  await withoutWebGL(page)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("story")
  const title = page.locator(".card.on h2")
  for (let i = 0; i < 3; i++) await page.locator(".step--next").click()
  await expect(title).toHaveText("Which one is yours?")
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(300)
  await page.mouse.wheel(0, 2)
  await page.waitForTimeout(300)
  await expect(title).toHaveText("Which one is yours?")
  const bar = await page.locator(".bars i").first().boundingBox()
  expect(bar?.width).toBeGreaterThan(1)
})

test("the front page leads into the story", async ({ page }) => {
  await withoutWebGL(page)
  await page.goto("")
  await page.getByRole("link", { name: /A hundred households, a thousand coins/ }).click()
  await expect(page).toHaveURL(/\/story$/)
  await expect(page.locator("h1")).toHaveText("A hundred households, a thousand coins")
})
