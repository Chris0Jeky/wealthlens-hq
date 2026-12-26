import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, it, expect } from "vitest"

/**
 * The site asks nobody for an email address until the owner turns the newsletter on.
 *
 * To turn it on: create the list, set VITE_BUTTONDOWN_NEWSLETTER_ID in deploy.yml, and
 * change "no published build turns the form on" below in the same pull request, so that it
 * is a decision and not a slip.
 */

const FRONTEND = process.cwd()
const REPO = resolve(FRONTEND, "../../..")
const FORM = "src/components/NewsletterSignup.vue"

/**
 * Ways a page can ask for an email address, or send one to a mailing list. The services are
 * the common ones, not every one there is, so a second <form> anywhere fails as well.
 */
const ASKS_FOR_EMAIL =
  /(?:type|inputmode|autocomplete|name|id|placeholder|aria-label)=["'][^"]*e-?mail|buttondown|mailchimp|list-manage|substack|beehiiv|convertkit|formspree|tally\.so|typeform|forms\.gle|docs\.google\.com\/forms/i

function filesUnder(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name).replaceAll("\\", "/"))
    .filter((path) => !path.includes("/__tests__/"))
}

function relative(path: string): string {
  return path.slice(FRONTEND.length + 1)
}

describe("collecting email addresses", () => {
  it("has one form that asks for an address, and only the footer uses it", () => {
    const sources = filesUnder(resolve(FRONTEND, "src"), /\.(?:vue|ts)$/)
    expect(sources.length).toBeGreaterThan(100)

    // This config file names the setting, so it is the one other match.
    const asking = sources.filter((path) => ASKS_FOR_EMAIL.test(readFileSync(path, "utf8")))
    expect(asking.map(relative).sort()).toEqual([FORM, "src/config/newsletter.ts"])

    const forms = sources.filter((path) => /<form\b/i.test(readFileSync(path, "utf8")))
    expect(forms.map(relative)).toEqual([FORM])

    const using = sources.filter((path) => readFileSync(path, "utf8").includes("NewsletterSignup"))
    expect(using.map(relative).sort()).toEqual(["src/components/AppFooter.vue", FORM])
  })

  it("has no form on the pages served outside the app", () => {
    const pages = [
      resolve(FRONTEND, "index.html"),
      ...filesUnder(resolve(FRONTEND, "public"), /\.html$/),
      ...filesUnder(resolve(FRONTEND, "../charts"), /\.html$/),
    ]
    expect(pages.length).toBeGreaterThan(5)
    for (const page of pages) {
      const html = readFileSync(page, "utf8")
      expect(ASKS_FOR_EMAIL.test(html), page).toBe(false)
      expect(/<form\b/i.test(html), page).toBe(false)
    }
  })

  it("no published build turns the form on", () => {
    const configs = [
      ...filesUnder(resolve(REPO, ".github/workflows"), /\.ya?ml$/),
      ...readdirSync(FRONTEND)
        .filter((name) => /^(?:\.env.*|vite\.config\.ts|Dockerfile)$/.test(name))
        .filter((name) => !name.endsWith(".local"))
        .map((name) => join(FRONTEND, name)),
    ]
    expect(configs.some((path) => path.endsWith("/deploy.yml"))).toBe(true)
    for (const path of configs) {
      const set = readFileSync(path, "utf8")
        .split("\n")
        .filter((line) => line.includes("VITE_BUTTONDOWN_NEWSLETTER_ID"))
        .filter((line) => !line.trimStart().startsWith("#"))
      expect(set, path).toEqual([])
    }
  })
})
