import { type Ref } from "vue"
import { use } from "echarts/core"
import { GraphicComponent } from "echarts/components"
import { SITE_URL } from "@/constants/site"

export type ExportFormat = "png" | "svg"

export interface EChartsExportable {
  getOption(): { graphic?: unknown[] }
  setOption(option: Record<string, unknown>): void
  getDataURL(opts: { type: string; pixelRatio: number; backgroundColor: string }): string
  getConnectedDataURL?(opts: { type: string }): string
  renderToSVGString?(): string
  getWidth?(): number
  getHeight?(): number
  resize?(): void
  getZr?(): { painter?: { type?: string } }
}

export type ChartComponentRef = { chart: EChartsExportable | null } | null

export interface ExportOptions {
  filename: string
  backgroundColor?: string
  pixelRatio?: number
  source?: string
}

let graphicRegistered = false

/**
 * The export watermark is a `graphic` element and no chart registers that
 * component, so the watermark was silently never drawn. Register it on first
 * export, not at module load, so importing this file stays side-effect free.
 */
function ensureGraphicComponent(): void {
  if (graphicRegistered) return
  use([GraphicComponent])
  graphicRegistered = true
}

type Obj = Record<string, unknown>

/**
 * The charts hand over the vue-echarts wrapper, whose `setOption` does nothing
 * unless `manual-update` is set (so the watermark was never drawn). The real
 * ECharts instance is its `chart` property; plain instances are used as they are.
 */
function resolveInstance(c: EChartsExportable): EChartsExportable {
  const inner = (c as unknown as { chart?: EChartsExportable }).chart
  return inner && typeof inner.setOption === "function" && typeof inner.getOption === "function"
    ? inner
    : c
}

/**
 * True unless the instance reports a non-SVG painter. These charts are drawn on a
 * canvas, where `getConnectedDataURL({ type: 'svg' })` returns a PNG: wrapping it
 * in an SVG file would be a lie, so SVG export is refused for them.
 */
function isSvgBacked(chart: EChartsExportable): boolean {
  const type = chart.getZr?.()?.painter?.type
  return type === undefined || type === "svg"
}

const WATERMARK_FONT_PX = 11
const WATERMARK_CHAR_PX = 6.6 // monospace 11px
const WATERMARK_MARGIN = 24

function asArray(v: unknown): Obj[] {
  if (Array.isArray(v)) return v.filter((x): x is Obj => !!x && typeof x === "object")
  return v && typeof v === "object" ? [v as Obj] : []
}

/** Lines needed to wrap `chars` characters of `charPx` wide text into `width` px. */
function wrappedLines(chars: number, charPx: number, width: number): number {
  return Math.max(1, Math.ceil((chars * charPx) / Math.max(40, width)))
}

/** A pixel or percentage offset as pixels, or null if it is not set. */
function toPx(v: unknown, total: number): number | null {
  if (typeof v === "number") return v
  if (typeof v === "string") {
    const pct = v.trim().match(/^(-?\d+(?:\.\d+)?)%$/)
    if (pct) return (parseFloat(pct[1]) / 100) * total
    const px = v.trim().match(/^(-?\d+(?:\.\d+)?)(?:px)?$/)
    if (px) return parseFloat(px[1])
  }
  return null
}

/**
 * Lay the chart out for one export, and return a function that puts it back.
 *
 * On a phone the on-screen chart hides its title and truncates long category
 * labels. An exported image is read away from the page, so for the export only:
 * show a hidden title (wrapped to the canvas), restore full category labels when
 * the plot still keeps half the width, and make room for the wrapped watermark
 * so it does not sit on the legend or axis labels. Every touched value is
 * written back by the returned function.
 */
function applyExportLayout(chart: EChartsExportable, watermarkChars: number): () => void {
  const width = chart.getWidth?.() ?? 0
  const height = chart.getHeight?.() ?? 0
  if (!width || !height) return () => {}
  const opt = chart.getOption() as Obj
  const patch: Obj = {}
  const undo: Obj = {}
  const room = { top: 0, bottom: 0 }

  const titles = asArray(opt.title)
  const hidden = titles.length > 0 && titles[0].show === false
  if (hidden && (titles[0].text || titles[0].subtext)) {
    const t = titles[0]
    const textWidth = width - 24
    const lines = wrappedLines(String(t.text ?? "").length, 8.2, textWidth)
    const subLines = t.subtext ? wrappedLines(String(t.subtext).length, 6.6, textWidth) : 0
    room.top = 8 + lines * 19 + subLines * 16 + 8
    patch.title = [
      {
        show: true,
        left: "center",
        top: 6,
        textStyle: { fontSize: 14, width: textWidth, overflow: "break" },
        subtextStyle: { fontSize: 12, width: textWidth, overflow: "break" },
      },
    ]
    // ECharts merges nested styles, so every export-only field is written back
    // explicitly (undefined clears it) or it would linger in the live option.
    const style = (v: unknown) => (v && typeof v === "object" ? (v as Obj) : {})
    undo.title = [
      {
        show: false,
        left: t.left,
        top: t.top,
        textStyle: {
          fontSize: style(t.textStyle).fontSize,
          width: style(t.textStyle).width,
          overflow: style(t.textStyle).overflow,
        },
        subtextStyle: {
          fontSize: style(t.subtextStyle).fontSize,
          width: style(t.subtextStyle).width,
          overflow: style(t.subtextStyle).overflow,
        },
      },
    ]
  }

  const wmLines = wrappedLines(watermarkChars, WATERMARK_CHAR_PX, width - WATERMARK_MARGIN)
  room.bottom = wmLines * (WATERMARK_FONT_PX + 4) + 12

  const grids = asArray(opt.grid)
  if (grids.length > 0) {
    const g = grids.map((x) => {
      const top = toPx(x.top, height)
      const bottom = toPx(x.bottom, height)
      return {
        top: top === null ? x.top : top + room.top,
        bottom: bottom === null ? x.bottom : bottom + room.bottom,
      }
    })
    patch.grid = g
    undo.grid = grids.map((x) => ({ top: x.top, bottom: x.bottom }))
  }
  const legends = asArray(opt.legend)
  if (legends.length > 0) {
    patch.legend = legends.map((x) => {
      const bottom = toPx(x.bottom, height)
      const placedFromTop = x.top != null && x.top !== "auto" // ECharts reports an unset top as null
      return bottom === null || placedFromTop ? {} : { bottom: bottom + room.bottom }
    })
    undo.legend = legends.map((x) => ({ bottom: x.bottom }))
  }

  const yAxes = asArray(opt.yAxis)
  const fullLabels = yAxes.map((a) => {
    const label = a.axisLabel as Obj | undefined
    if (
      a.type !== "category" ||
      label?.overflow !== "truncate" ||
      typeof label.width !== "number"
    ) {
      return null
    }
    const names = Array.isArray(a.data)
      ? a.data.map((d) => String(typeof d === "object" && d ? ((d as Obj).value ?? "") : d))
      : []
    const need = Math.ceil(Math.max(0, ...names.map((n) => n.length)) * 6.8) + 4
    // Full text only while the plot keeps at least half of the canvas width.
    return need > label.width && width - need - 30 >= width / 2 ? need : null
  })
  // Squeezing the plot (title and watermark room) makes ECharts hide every other
  // category label: show them all in the image.
  if (yAxes.some((a) => a.type === "category")) {
    patch.yAxis = yAxes.map((a, i) =>
      a.type !== "category"
        ? {}
        : {
            axisLabel: {
              interval: 0,
              ...(fullLabels[i] === null ? {} : { width: fullLabels[i], overflow: "none" }),
            },
          },
    )
    undo.yAxis = yAxes.map((a, i) => {
      const label = a.axisLabel as Obj | undefined
      return a.type !== "category"
        ? {}
        : {
            axisLabel: {
              interval: label?.interval,
              ...(fullLabels[i] === null ? {} : { width: label?.width, overflow: label?.overflow }),
            },
          }
    })
  }

  if (Object.keys(patch).length === 0) return () => {}
  chart.setOption(patch)
  // ECharts re-lays the grid out on the next frame; resize() does it now, before the image is read.
  chart.resize?.()
  return () => {
    try {
      chart.setOption(undo)
      chart.resize?.()
    } catch {
      // Best-effort cleanup: the chart may be disposed.
    }
  }
}

export function useChartExport(chartRef: Ref<ChartComponentRef>) {
  function buildWatermark(source?: string): string {
    // Canonical identity from constants/site.ts — the watermark previously
    // printed the unregistered wealthlens.uk (RFC-001h: one identity until
    // ACTION-REQUIRED #4 lands).
    let text = `WealthLens UK · ${SITE_URL.replace(/^https?:\/\//, "")}`
    if (source) {
      text += ` · Source: ${source}`
    }
    return text
  }

  function addWatermark(chart: EChartsExportable, source?: string): unknown[] {
    ensureGraphicComponent()
    const currentOption = chart.getOption()
    if (!currentOption) return []
    const previousGraphic = (currentOption.graphic as unknown[]) || []

    chart.setOption({
      graphic: [
        {
          type: "text",
          id: "wl-export-watermark",
          left: "center",
          bottom: 8,
          style: {
            text: buildWatermark(source),
            fontSize: 11,
            fontFamily: "monospace",
            fill: "#999",
            textAlign: "center",
            // Wrap on a narrow canvas instead of running over the legend.
            width: Math.max(120, (chart.getWidth?.() ?? 1000) - WATERMARK_MARGIN),
            overflow: "break",
          },
          z: 100,
        },
      ],
    })

    return previousGraphic
  }

  function removeWatermark(chart: EChartsExportable, previousGraphic: unknown[] | null): void {
    try {
      chart.setOption({
        graphic: [
          {
            id: "wl-export-watermark",
            $action: "remove",
          },
        ],
      })

      if (previousGraphic && previousGraphic.length > 0) {
        chart.setOption({ graphic: previousGraphic })
      }
    } catch {
      // Best-effort cleanup — chart may be disposed
    }
  }

  function triggerDownload(url: string, filename: string): void {
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    link.style.display = "none"
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  function sanitizeFilename(name: string): string {
    return name.replace(/[^a-zA-Z0-9_-]/g, "") || "chart"
  }

  function exportPNG(options: ExportOptions): boolean {
    const instance = chartRef.value
    if (!instance?.chart) {
      console.warn("[useChartExport] exportPNG: chart instance unavailable")
      return false
    }
    if (!options.filename) return false

    const chart = resolveInstance(instance.chart)
    const { filename, backgroundColor = "#fff", pixelRatio = 2, source } = options
    const safeName = sanitizeFilename(filename)

    let previousGraphic: unknown[] | null = null
    let undoLayout: () => void = () => {}
    try {
      previousGraphic = addWatermark(chart, source)
      undoLayout = applyExportLayout(chart, buildWatermark(source).length)
      const dataUrl = chart.getDataURL({
        type: "png",
        pixelRatio: Math.max(1, pixelRatio),
        backgroundColor,
      })
      if (!dataUrl || !dataUrl.startsWith("data:")) {
        console.error("[useChartExport] getDataURL returned invalid result")
        return false
      }
      triggerDownload(dataUrl, `${safeName}.png`)
      return true
    } catch (err) {
      console.error("[useChartExport] PNG export failed:", err)
      return false
    } finally {
      undoLayout()
      removeWatermark(chart, previousGraphic)
    }
  }

  function exportSVG(options: ExportOptions): boolean {
    const instance = chartRef.value
    if (!instance?.chart) {
      console.warn("[useChartExport] exportSVG: chart instance unavailable")
      return false
    }
    if (!options.filename) return false

    const chart = resolveInstance(instance.chart)
    if (!isSvgBacked(chart)) {
      console.warn("[useChartExport] exportSVG: chart is canvas-backed, SVG export unavailable")
      return false
    }
    const { filename, source } = options
    const safeName = sanitizeFilename(filename)

    let previousGraphic: unknown[] | null = null
    let undoLayout: () => void = () => {}
    try {
      previousGraphic = addWatermark(chart, source)
      undoLayout = applyExportLayout(chart, buildWatermark(source).length)
      let svgContent: string

      if (typeof chart.getConnectedDataURL === "function") {
        const dataUrl = chart.getConnectedDataURL({ type: "svg" })
        if (!dataUrl || !dataUrl.includes(",")) {
          console.error("[useChartExport] getConnectedDataURL returned invalid result")
          return false
        }
        const [header, payload] = dataUrl.split(",")
        if (header.includes(";base64")) {
          svgContent = atob(payload)
        } else {
          svgContent = decodeURIComponent(payload)
        }
      } else if (typeof chart.renderToSVGString === "function") {
        svgContent = chart.renderToSVGString()
      } else {
        console.warn("[useChartExport] SVG export unavailable — chart may use canvas renderer")
        return false
      }

      const blob = new Blob([svgContent], { type: "image/svg+xml;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      try {
        triggerDownload(url, `${safeName}.svg`)
      } finally {
        URL.revokeObjectURL(url)
      }
      return true
    } catch (err) {
      console.error("[useChartExport] SVG export failed:", err)
      return false
    } finally {
      undoLayout()
      removeWatermark(chart, previousGraphic)
    }
  }

  /** True once a chart instance is exposed, so the Export control has something to export. */
  function canExport(): boolean {
    const instance = chartRef.value?.chart
    return !!instance && typeof resolveInstance(instance).getDataURL === "function"
  }

  /** True only when the exposed chart can produce a real SVG. */
  function canExportSvg(): boolean {
    const instance = chartRef.value?.chart
    return !!instance && isSvgBacked(resolveInstance(instance))
  }

  return { exportPNG, exportSVG, canExport, canExportSvg }
}
