import { describe, it, expect, beforeEach, vi } from "vitest"
import { useTheme, _resetForTesting } from "@/composables/useTheme"

describe("useTheme", () => {
  beforeEach(() => {
    _resetForTesting()
    localStorage.clear()

    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })

  it("defaults to light theme", () => {
    const { theme } = useTheme()
    expect(theme.value).toBe("light")
  })

  // The dark design is not finished, and only pages with a chart call useTheme: following the
  // system or an older stored choice made those pages dark and left the rest cream.
  for (const [label, systemDark, stored] of [
    ["a dark system", true, null],
    ["a dark choice stored by an older visit", false, "dark"],
    ["a dark choice stored under the old key", true, "old"],
  ] as const) {
    it(`opens in the cream theme for ${label}`, () => {
      window.matchMedia = vi.fn().mockImplementation(() => ({
        matches: systemDark,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
      if (stored === "dark") localStorage.setItem("wl-theme", "dark")
      if (stored === "old") localStorage.setItem("wealthlens-theme", "dark")

      _resetForTesting(true)

      const { theme } = useTheme()
      expect(theme.value).toBe("light")
      expect(document.documentElement.getAttribute("data-theme")).toBe("light")
      expect(document.documentElement.classList.contains("dark")).toBe(false)
    })
  }

  it("toggleTheme switches and persists", () => {
    const { theme, toggleTheme } = useTheme()
    expect(theme.value).toBe("light")

    toggleTheme()
    expect(theme.value).toBe("dark")
    expect(localStorage.getItem("wl-theme")).toBe("dark")

    toggleTheme()
    expect(theme.value).toBe("light")
    expect(localStorage.getItem("wl-theme")).toBe("light")
  })

  it("sets data-theme attribute on documentElement", () => {
    const { toggleTheme } = useTheme()
    expect(document.documentElement.getAttribute("data-theme")).toBe("light")

    toggleTheme()
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark")

    toggleTheme()
    expect(document.documentElement.getAttribute("data-theme")).toBe("light")
  })
})
