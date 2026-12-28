import { afterEach, describe, expect, it } from "vitest"
import {
  containsPreviewOrigin,
  fitPrerenderedCharts,
  normalizePrerenderedAssetUrls,
} from "../prerender-assets"

describe("fitPrerenderedCharts", () => {
  afterEach(() => {
    document.body.innerHTML = ""
  })

  it("lets a baked chart follow its column, and leaves the tooltip and other canvases alone", () => {
    document.body.innerHTML = `
      <div _echarts_instance_="ec_1">
        <div id="box" style="position: relative; width: 1128px; height: 480px">
          <canvas width="1128" height="480" style="width: 1128px; height: 480px"></canvas>
        </div>
        <div id="tip" style="width: 90px"></div>
      </div>
      <div _echarts_instance_="ec_2">
        <div id="not-drawn-yet" style="position: relative; width: 1264px"></div>
      </div>
      <canvas id="other" style="width: 300px"></canvas>
    `
    fitPrerenderedCharts()
    const style = (selector: string) => document.querySelector<HTMLElement>(selector)!.style
    expect(style("#box").width).toBe("100%")
    expect(style("#box").height).toBe("480px")
    expect(style("#box canvas").width).toBe("100%")
    expect(style("#not-drawn-yet").width).toBe("100%")
    expect(style("#tip").width).toBe("90px")
    expect(style("#other").width).toBe("300px")
  })
})

describe("normalizePrerenderedAssetUrls", () => {
  afterEach(() => {
    document.head.innerHTML = ""
    document.body.innerHTML = ""
  })

  it("removes the preview origin from Vite's runtime preloads and lazy stylesheets", () => {
    document.head.innerHTML = `
      <script type="module" src="http://localhost:4180/wealthlens-hq/assets/index.js"></script>
      <link rel="modulepreload" href="http://localhost:4180/wealthlens-hq/assets/chart.js">
      <link rel="stylesheet" href="http://localhost:4180/wealthlens-hq/assets/chart.css">
    `

    normalizePrerenderedAssetUrls("http://localhost:4180")

    expect(document.querySelector("script")?.getAttribute("src")).toBe(
      "/wealthlens-hq/assets/index.js",
    )
    expect(document.querySelector('[rel="modulepreload"]')?.getAttribute("href")).toBe(
      "/wealthlens-hq/assets/chart.js",
    )
    expect(document.querySelector('[rel="stylesheet"]')?.getAttribute("href")).toBe(
      "/wealthlens-hq/assets/chart.css",
    )
    expect(document.documentElement.outerHTML).not.toContain("localhost:4180")
  })

  it.each(["http://127.0.0.1:4181", "http://[::1]:4182"])(
    "uses the actual preview origin %s and preserves URL query and fragment",
    (origin) => {
      document.head.innerHTML = `<link rel="stylesheet" href="${origin}/wealthlens-hq/assets/page.css?v=1#font">`

      normalizePrerenderedAssetUrls(origin)

      expect(document.querySelector("link")?.getAttribute("href")).toBe(
        "/wealthlens-hq/assets/page.css?v=1#font",
      )
    },
  )

  it("preserves canonical identity, external resources and existing root-relative assets", () => {
    document.head.innerHTML = `
      <link rel="canonical" href="https://chris0jeky.github.io/wealthlens-hq/charts/wealth-shares">
      <link rel="stylesheet" href="https://cdn.example.com/site.css">
      <link rel="stylesheet" href="http://localhost:41800/assets/other.css">
      <script type="module" src="/wealthlens-hq/assets/index.js"></script>
    `
    const before = document.head.innerHTML

    normalizePrerenderedAssetUrls("http://localhost:4180")

    expect(document.head.innerHTML).toBe(before)
  })

  it("also preserves root-hosted deployment paths rather than hard-coding the repository base", () => {
    document.head.innerHTML = '<link rel="stylesheet" href="http://localhost:4180/assets/page.css">'

    normalizePrerenderedAssetUrls("http://localhost:4180")

    expect(document.querySelector("link")?.getAttribute("href")).toBe("/assets/page.css")
  })
})

describe("containsPreviewOrigin", () => {
  it("does not mistake a different port or hostname for the preview origin", () => {
    expect(
      containsPreviewOrigin(
        '<link href="http://localhost:41800/assets/other.css">',
        "http://localhost:4180",
      ),
    ).toBe(false)
    expect(containsPreviewOrigin("https://example.com/assets/app.js", "https://example.co")).toBe(
      false,
    )
  })

  it.each(["/assets/app.js", "?v=1", "#fragment", ""])(
    "detects an exact remaining preview origin before %s",
    (suffix) => {
      expect(
        containsPreviewOrigin(`<img src="http://[::1]:4182${suffix}">`, "http://[::1]:4182"),
      ).toBe(true)
    },
  )
})
