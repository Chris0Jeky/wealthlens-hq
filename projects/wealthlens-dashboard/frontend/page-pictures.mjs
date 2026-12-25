import { chromium } from "@playwright/test"
import { mkdirSync } from "node:fs"
mkdirSync("pictures", { recursive: true })
const base = "http://localhost:4173/wealthlens-hq/"
const pages = ["housing-affordability", "cgt-concentration", "wage-stagnation", "inheritance-tax", "wealth-by-decile"]
const browser = await chromium.launch()
for (const [size, width, height] of [["desktop", 1280, 900], ["phone", 390, 844]]) {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, deviceScaleFactor: 1 })
    const page = await context.newPage()
    for (const name of pages) {
      if (theme === "dark" && name !== "housing-affordability") continue
      await page.goto(base + "charts/" + name, { waitUntil: "networkidle" })
      await page.waitForTimeout(2500)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      console.log(size, theme, name, "overflow", wide)
      await page.screenshot({ path: `pictures/${size}-${theme}-${name}.png`, fullPage: true })
    }
    if (theme === "light") {
      await page.goto(base, { waitUntil: "networkidle" })
      await page.locator("footer.foot").scrollIntoViewIfNeeded()
      await page.waitForTimeout(800)
      await page.locator("footer.foot").screenshot({ path: `pictures/${size}-footer.png` })
      await page.goto(base.replace(/$/, "charts/index.html"), { waitUntil: "networkidle" })
      await page.screenshot({ path: `pictures/${size}-old-overview.png`, fullPage: true })
    }
    await context.close()
  }
}
await browser.close()
