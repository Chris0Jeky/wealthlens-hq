import { ref, watchEffect } from "vue"

export type Theme = "light" | "dark"

const STORAGE_KEY = "wl-theme"
const OLD_STORAGE_KEY = "wealthlens-theme"

function migrateOldKey(): void {
  try {
    const old = localStorage.getItem(OLD_STORAGE_KEY)
    if (old === "light" || old === "dark") {
      localStorage.setItem(STORAGE_KEY, old)
      localStorage.removeItem(OLD_STORAGE_KEY)
    }
  } catch {
    // localStorage unavailable
  }
}

/**
 * Every visit opens in the site's own cream design. The dark one is not finished (the About page
 * and some dataset titles are not readable in it), and only pages with a chart call this, so
 * following the system's dark preference, or a choice stored by an older version's switch, turned
 * the front page and the chart pages dark and left the other pages cream. No page shows the switch
 * now; when the dark design is finished, read the stored choice here again.
 */
function getInitialTheme(): Theme {
  if (typeof window !== "undefined") migrateOldKey()
  return "light"
}

const theme = ref<Theme>(getInitialTheme())

function applyTheme() {
  if (typeof document === "undefined") return
  document.documentElement.setAttribute("data-theme", theme.value)
  document.documentElement.classList.toggle("dark", theme.value === "dark")
}

// Single module-scoped watcher — runs once regardless of how many components call useTheme()
let watcherCreated = false

function ensureWatcher() {
  if (watcherCreated) return
  watcherCreated = true
  watchEffect(applyTheme)
}

applyTheme()

export function useTheme() {
  ensureWatcher()

  function toggleTheme() {
    theme.value = theme.value === "light" ? "dark" : "light"
    try {
      localStorage.setItem(STORAGE_KEY, theme.value)
    } catch {
      // localStorage unavailable
    }
    applyTheme()
  }

  return { theme, toggleTheme }
}

export function _resetForTesting(detectFromEnv = false) {
  watcherCreated = false
  if (detectFromEnv) {
    theme.value = getInitialTheme()
  } else {
    theme.value = "light"
  }
  applyTheme()
}
