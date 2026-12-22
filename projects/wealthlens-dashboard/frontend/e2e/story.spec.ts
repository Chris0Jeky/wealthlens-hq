import { test, expect } from "@playwright/test"

/**
 * /story: one scene, thirteen steps. Checks the way through, the reader's place and
 * the layout on a phone and a desktop. The picture itself is judged by eye.
 */
const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
]

for (const size of SIZES) {
  test.describe(`story on ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: "reduce" })

    test("reads from the first step to the last with the Next button", async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await page.goto("story")
      const card = page.locator(".card.on")
      await expect(card.locator("h2")).toHaveText("This is all of it.")
      const steps = await page.locator(".card").count()
      const seen = new Set<string>()
      const years = new Set<string>()
      // One press a step, plus three more for the stops inside the long years step.
      for (let i = 0; i < steps + 3; i++) {
        const title = (await card.locator("h2").textContent()) ?? ""
        seen.add(title)
        if (title === "Go back to 1900.") {
          years.add((await page.locator(".year").textContent())?.trim() ?? "")
        }
        if (i < steps + 2) await page.locator(".step--next").click()
        await page.waitForTimeout(80)
      }
      expect([...years]).toEqual(["1900", "1950", "1984", "2025"])
      expect(seen.size).toBe(steps)
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width).toBeLessThanOrEqual(size.width)
      expect(errors).toEqual([])
    })

    test("keeps the reader's place from the slider to the end", async ({ page }) => {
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
  })
}

test("the front page leads into the story", async ({ page }) => {
  await page.goto("")
  await page.getByRole("link", { name: /A hundred households, a thousand coins/ }).click()
  await expect(page).toHaveURL(/\/story$/)
  await expect(page.locator("h1")).toHaveText("A hundred households, a thousand coins")
})
