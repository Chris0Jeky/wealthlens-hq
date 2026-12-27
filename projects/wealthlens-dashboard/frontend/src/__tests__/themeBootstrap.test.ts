import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

// The dark: utilities key off the "dark" class, while the page's background and ink come from the
// --wl-* tokens, which change only with data-theme="dark". A page that gets one without the other
// shows dark-mode text (near white) on the light cream page, which nobody can read.
const html = readFileSync(resolve(__dirname, "../../index.html"), "utf8")
const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
  (match) => match[1],
)

function runBootstrap(systemDark: boolean, stored: string | null) {
  document.documentElement.className = ""
  document.documentElement.removeAttribute("data-theme")
  localStorage.clear()
  if (stored) {
    localStorage.setItem("theme", stored)
    localStorage.setItem("wl-theme", stored)
  }
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: systemDark && query.includes("dark"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
  for (const source of inlineScripts) new Function(source)()
}

describe("index.html start-up script", () => {
  afterEach(() => vi.unstubAllGlobals())

  for (const [label, systemDark, stored] of [
    ["a dark system", true, null],
    ["a stored dark choice", false, "dark"],
    ["a light system", false, null],
  ] as const) {
    it(`never gives ${label} dark text without the dark page`, () => {
      runBootstrap(systemDark, stored)
      const root = document.documentElement
      if (root.classList.contains("dark")) expect(root.getAttribute("data-theme")).toBe("dark")
    })
  }
})
