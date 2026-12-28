/**
 * Runs in the snapshot browser via page.evaluate. Vite's runtime adds absolute
 * preload/stylesheet URLs; baking their preview origin would send visitors to
 * their own localhost. Keep the full deployment pathname, query and fragment.
 * This function must stay self-contained so Playwright can serialize it.
 */
export function normalizePrerenderedAssetUrls(previewOrigin: string): void {
  for (const element of document.querySelectorAll("script[src], link[href]")) {
    const attribute = element.tagName === "SCRIPT" ? "src" : "href"
    const value = element.getAttribute(attribute) ?? ""
    if (!/^(?:https?:)?\/\//.test(value)) continue
    const url = new URL(value, previewOrigin)
    if (url.origin === previewOrigin) {
      element.setAttribute(attribute, `${url.pathname}${url.search}${url.hash}`)
    }
  }
}

/**
 * Runs in the snapshot browser via page.evaluate, so it must stay self-contained. ECharts gives a
 * chart's inner box the snapshot browser's width in pixels. On a phone that made the whole page as
 * wide as a desktop until the app took over.
 */
export function fitPrerenderedCharts(): void {
  for (const box of document.querySelectorAll<HTMLElement>("[_echarts_instance_] > div")) {
    const canvases = box.querySelectorAll("canvas")
    // The other child is the tooltip, which sizes itself.
    if (!canvases.length) continue
    box.style.width = "100%"
    box.style.overflow = "hidden"
    for (const canvas of canvases) canvas.style.width = "100%"
  }
}

/** Reject leftover preview references without confusing another port for it. */
export function containsPreviewOrigin(html: string, previewOrigin: string): boolean {
  const escapedOrigin = previewOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(`${escapedOrigin}(?=[/?#"'\\s<>]|$)`).test(html)
}
