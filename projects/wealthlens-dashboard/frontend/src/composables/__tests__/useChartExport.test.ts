import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { ref } from "vue"
import { init, use } from "echarts/core"
import { SVGRenderer } from "echarts/renderers"
import { BarChart } from "echarts/charts"
import { GridComponent, TitleComponent, LegendComponent } from "echarts/components"
import {
  useChartExport,
  type ChartComponentRef,
  type EChartsExportable,
} from "@/composables/useChartExport"

describe("useChartExport", () => {
  let mockChart: EChartsExportable & {
    getOption: ReturnType<typeof vi.fn>
    setOption: ReturnType<typeof vi.fn>
    getDataURL: ReturnType<typeof vi.fn>
    getConnectedDataURL: ReturnType<typeof vi.fn>
    renderToSVGString?: ReturnType<typeof vi.fn>
  }

  let linkClicked: boolean
  let linkDownload: string

  beforeEach(() => {
    mockChart = {
      getOption: vi.fn<() => { graphic?: unknown[] }>(() => ({ graphic: [] })),
      setOption: vi.fn<(option: Record<string, unknown>) => void>(),
      getDataURL: vi.fn<
        (opts: { type: string; pixelRatio: number; backgroundColor: string }) => string
      >(() => "data:image/png;base64,fakedata"),
      getConnectedDataURL: vi.fn<(opts: { type: string }) => string>(
        () => "data:image/svg+xml;charset=UTF-8,%3Csvg%3E%3C/svg%3E",
      ),
    }

    linkClicked = false
    linkDownload = ""

    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "a") {
        const el = {
          href: "",
          download: "",
          style: { display: "" },
          click: () => {
            linkClicked = true
            linkDownload = el.download
          },
        }
        return el as unknown as HTMLElement
      }
      return document.createElement(tag)
    })

    vi.spyOn(document.body, "appendChild").mockImplementation(<T extends Node>(node: T) => node)
    vi.spyOn(document.body, "removeChild").mockImplementation(<T extends Node>(node: T) => node)

    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:http://localhost/fake-blob"),
      revokeObjectURL: vi.fn(),
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe("exportPNG", () => {
    it("returns true and triggers download on success", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      const result = exportPNG({ filename: "test-chart" })

      expect(result).toBe(true)
      expect(linkClicked).toBe(true)
      expect(linkDownload).toBe("test-chart.png")
      expect(mockChart.getDataURL).toHaveBeenCalledWith({
        type: "png",
        pixelRatio: 2,
        backgroundColor: "#fff",
      })
    })

    it("uses custom pixelRatio and backgroundColor", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      exportPNG({ filename: "test", pixelRatio: 3, backgroundColor: "#000" })

      expect(mockChart.getDataURL).toHaveBeenCalledWith({
        type: "png",
        pixelRatio: 3,
        backgroundColor: "#000",
      })
    })

    it("clamps pixelRatio to minimum of 1", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      exportPNG({ filename: "test", pixelRatio: -1 })

      expect(mockChart.getDataURL).toHaveBeenCalledWith(expect.objectContaining({ pixelRatio: 1 }))
    })

    it("adds and removes watermark during export", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      exportPNG({ filename: "test", source: "WID.world" })

      expect(mockChart.setOption).toHaveBeenCalledTimes(2)
      const addCall = mockChart.setOption.mock.calls[0][0]
      expect(addCall.graphic[0].style.text).toContain("WealthLens UK")
      expect(addCall.graphic[0].style.text).toContain("WID.world")
    })

    it("removes watermark even when getDataURL throws", () => {
      mockChart.getDataURL.mockImplementation(() => {
        throw new Error("Canvas tainted")
      })
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      const result = exportPNG({ filename: "test" })

      expect(result).toBe(false)
      // Watermark removal still attempted (second setOption call)
      const removeCalls = mockChart.setOption.mock.calls.filter((call) => {
        const option = call[0] as { graphic?: Array<{ $action?: string }> }
        return option.graphic?.[0]?.$action === "remove"
      })
      expect(removeCalls.length).toBe(1)
    })

    it("restores previous graphic elements after export", () => {
      const existingGraphic = [{ id: "existing-annotation", type: "text" }]
      mockChart.getOption.mockReturnValue({ graphic: existingGraphic })
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      exportPNG({ filename: "test" })

      // Should call setOption 3 times: add watermark, remove watermark, restore previous
      expect(mockChart.setOption).toHaveBeenCalledTimes(3)
      const restoreCall = mockChart.setOption.mock.calls[2][0]
      expect(restoreCall.graphic).toEqual(existingGraphic)
    })

    it("returns false when chart ref is null", () => {
      const chartRef = ref<ChartComponentRef>(null)
      const { exportPNG } = useChartExport(chartRef)

      expect(exportPNG({ filename: "test" })).toBe(false)
    })

    it("returns false when chart instance is null", () => {
      const chartRef = ref<ChartComponentRef>({ chart: null })
      const { exportPNG } = useChartExport(chartRef)

      expect(exportPNG({ filename: "test" })).toBe(false)
    })

    it("returns false for empty filename", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      expect(exportPNG({ filename: "" })).toBe(false)
    })

    it("returns false when getDataURL returns invalid data", () => {
      mockChart.getDataURL.mockReturnValue("")
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      expect(exportPNG({ filename: "test" })).toBe(false)
    })

    it("sanitizes filename by stripping special characters", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportPNG } = useChartExport(chartRef)

      exportPNG({ filename: "wealth../../etc/passwd" })

      expect(linkDownload).toBe("wealthetcpasswd.png")
    })
  })

  describe("exportSVG", () => {
    it("returns true and triggers download on success", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportSVG } = useChartExport(chartRef)

      const result = exportSVG({ filename: "test-chart" })

      expect(result).toBe(true)
      expect(linkClicked).toBe(true)
      expect(linkDownload).toBe("test-chart.svg")
      expect(mockChart.getConnectedDataURL).toHaveBeenCalledWith({ type: "svg" })
    })

    it("creates and revokes a blob URL", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportSVG } = useChartExport(chartRef)

      exportSVG({ filename: "test" })

      expect(URL.createObjectURL).toHaveBeenCalled()
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/fake-blob")
    })

    it("handles base64-encoded SVG data URLs", () => {
      const svgContent = "<svg><text>hello</text></svg>"
      const base64 = btoa(svgContent)
      mockChart.getConnectedDataURL.mockReturnValue(`data:image/svg+xml;base64,${base64}`)
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportSVG } = useChartExport(chartRef)

      const result = exportSVG({ filename: "test" })

      expect(result).toBe(true)
    })

    it("uses renderToSVGString when getConnectedDataURL is unavailable", () => {
      const chart = {
        ...mockChart,
        getConnectedDataURL: undefined,
        renderToSVGString: vi.fn(() => "<svg></svg>"),
      }
      const chartRef = ref<ChartComponentRef>({ chart })
      const { exportSVG } = useChartExport(chartRef)

      const result = exportSVG({ filename: "test" })

      expect(result).toBe(true)
      expect(chart.renderToSVGString).toHaveBeenCalled()
    })

    it("returns false when neither SVG method is available", () => {
      const chart = {
        ...mockChart,
        getConnectedDataURL: undefined,
        renderToSVGString: undefined,
      }
      const chartRef = ref<ChartComponentRef>({ chart })
      const { exportSVG } = useChartExport(chartRef)

      const result = exportSVG({ filename: "test" })

      expect(result).toBe(false)
    })

    it("removes watermark even when getConnectedDataURL throws", () => {
      mockChart.getConnectedDataURL.mockImplementation(() => {
        throw new Error("fail")
      })
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportSVG } = useChartExport(chartRef)

      const result = exportSVG({ filename: "test" })

      expect(result).toBe(false)
      const removeCalls = mockChart.setOption.mock.calls.filter((call) => {
        const option = call[0] as { graphic?: Array<{ $action?: string }> }
        return option.graphic?.[0]?.$action === "remove"
      })
      expect(removeCalls.length).toBe(1)
    })

    it("returns false when getConnectedDataURL returns invalid format", () => {
      mockChart.getConnectedDataURL.mockReturnValue("invalid-no-comma")
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportSVG } = useChartExport(chartRef)

      expect(exportSVG({ filename: "test" })).toBe(false)
    })

    it("returns false when chart ref is null", () => {
      const chartRef = ref<ChartComponentRef>(null)
      const { exportSVG } = useChartExport(chartRef)

      expect(exportSVG({ filename: "test" })).toBe(false)
    })

    it("adds watermark with source citation", () => {
      const chartRef = ref<ChartComponentRef>({ chart: mockChart })
      const { exportSVG } = useChartExport(chartRef)

      exportSVG({ filename: "test", source: "ONS" })

      const addCall = mockChart.setOption.mock.calls[0][0]
      expect(addCall.graphic[0].style.text).toContain("Source: ONS")
    })
  })

  describe("phone layout during export", () => {
    const phoneOption = () => ({
      graphic: [],
      title: [{ show: false, text: "Total Household Wealth by Decile", subtext: "GBP bn" }],
      grid: [{ top: 42, bottom: 36 }],
      legend: [{ top: null, bottom: 12 }],
      yAxis: [
        {
          type: "category",
          data: ["Yorkshire and Hull", "2nd"],
          axisLabel: { width: 100, overflow: "truncate" },
        },
      ],
    })

    function layoutCalls() {
      return mockChart.setOption.mock.calls
        .map((c) => c[0] as Record<string, unknown>)
        .filter((o) => o.graphic === undefined)
    }

    beforeEach(() => {
      mockChart.getWidth = vi.fn(() => 332)
      mockChart.getHeight = vi.fn(() => 480)
    })

    it("shows the hidden title wrapped, makes room, and restores everything", () => {
      mockChart.getOption.mockReturnValue(phoneOption())
      const { exportPNG } = useChartExport(ref<ChartComponentRef>({ chart: mockChart }))
      expect(exportPNG({ filename: "x", source: "ONS" })).toBe(true)

      const [during, after] = layoutCalls() as Array<{
        title: Array<{ show: boolean; textStyle: { fontSize: number; width: number } }>
        grid: Array<{ top: number; bottom: number }>
        legend: Array<{ bottom: number }>
        yAxis: Array<{ axisLabel?: { overflow: string } }>
      }>
      expect(during.title[0].show).toBe(true)
      expect(during.title[0].textStyle.fontSize).toBe(14)
      expect(during.title[0].textStyle.width).toBeLessThanOrEqual(332)
      expect(during.grid[0].top).toBeGreaterThan(42 + 30)
      expect(during.grid[0].bottom).toBeGreaterThan(36)
      expect(during.legend[0].bottom).toBeGreaterThan(12)
      // "Yorkshire and Hull" fits at full width while the plot stays over half the canvas.
      expect(during.yAxis[0].axisLabel?.overflow).toBe("none")
      expect((during.yAxis[0].axisLabel as { interval?: number }).interval).toBe(0)

      const restored = after as unknown as typeof during
      expect(restored.title[0].show).toBe(false)
      expect(restored.grid[0]).toEqual({ top: 42, bottom: 36 })
      expect(restored.legend[0]).toEqual({ bottom: 12 })
      expect(restored.yAxis[0].axisLabel).toEqual({ width: 100, overflow: "truncate" })
    })

    it("keeps truncated labels when the full text would squeeze the plot", () => {
      const o = phoneOption()
      o.yAxis[0].data = ["Kensington and Chelsea, and Hammersmith and Fulham"]
      mockChart.getOption.mockReturnValue(o)
      const { exportPNG } = useChartExport(ref<ChartComponentRef>({ chart: mockChart }))
      exportPNG({ filename: "x" })
      const [during] = layoutCalls() as Array<{
        yAxis: Array<{ axisLabel: { width?: number; overflow?: string; interval: number } }>
      }>
      expect(during.yAxis[0].axisLabel.width).toBeUndefined()
      expect(during.yAxis[0].axisLabel.overflow).toBeUndefined()
      // Every category label is still shown in the image, just not at full length.
      expect(during.yAxis[0].axisLabel.interval).toBe(0)
    })

    it("restores the layout even when the export throws", () => {
      mockChart.getOption.mockReturnValue(phoneOption())
      mockChart.getDataURL.mockImplementation(() => {
        throw new Error("boom")
      })
      vi.spyOn(console, "error").mockImplementation(() => {})
      const { exportPNG } = useChartExport(ref<ChartComponentRef>({ chart: mockChart }))
      expect(exportPNG({ filename: "x" })).toBe(false)
      const calls = layoutCalls() as Array<{ title: Array<{ show: boolean }> }>
      expect(calls).toHaveLength(2)
      expect(calls[1].title[0].show).toBe(false)
    })

    it("restores the layout after an SVG export", () => {
      mockChart.getOption.mockReturnValue(phoneOption())
      const { exportSVG } = useChartExport(ref<ChartComponentRef>({ chart: mockChart }))
      expect(exportSVG({ filename: "x" })).toBe(true)
      expect(layoutCalls()).toHaveLength(2)
    })

    it("leaves a visible title alone and only makes room for the watermark", () => {
      const o = phoneOption()
      o.title[0].show = true
      mockChart.getOption.mockReturnValue(o)
      const { exportPNG } = useChartExport(ref<ChartComponentRef>({ chart: mockChart }))
      exportPNG({ filename: "x" })
      const [during] = layoutCalls() as Array<{ title?: unknown; grid: Array<{ top: number }> }>
      expect(during.title).toBeUndefined()
      expect(during.grid[0].top).toBe(42)
    })

    it("wraps the watermark to the canvas width", () => {
      mockChart.getOption.mockReturnValue({ graphic: [] })
      const { exportPNG } = useChartExport(ref<ChartComponentRef>({ chart: mockChart }))
      exportPNG({ filename: "x", source: "Office for National Statistics" })
      const wm = (
        mockChart.setOption.mock.calls[0][0] as {
          graphic: Array<{ style: Record<string, unknown> }>
        }
      ).graphic[0].style
      expect(wm.overflow).toBe("break")
      expect(wm.width as number).toBeLessThanOrEqual(332)
    })
  })

  describe("restoring the live chart (real ECharts instance)", () => {
    it("puts the title's font size, width and wrapping back, not just show:false", () => {
      // The suite-wide createElement spy cannot build a real chart: undo it here.
      vi.restoreAllMocks()
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
      use([SVGRenderer, BarChart, GridComponent, TitleComponent, LegendComponent])
      const real = init(null, null, { renderer: "svg", ssr: true, width: 332, height: 480 })
      real.setOption({
        title: { show: false, text: "A long title for a phone", textStyle: { fontSize: 16 } },
        grid: { top: "10px", bottom: 36 },
        xAxis: { type: "category", data: ["a"] },
        yAxis: { type: "value" },
        series: [{ type: "bar", data: [1] }],
      })
      const during: Array<{ show: boolean; fontSize: number; width?: number }> = []
      real.getDataURL = vi.fn(() => {
        const t = (real.getOption().title as Array<Record<string, unknown>>)[0]
        const ts = t.textStyle as Record<string, number>
        during.push({ show: t.show as boolean, fontSize: ts.fontSize, width: ts.width })
        return "data:image/png;base64,x"
      })
      const { exportPNG } = useChartExport(
        ref<ChartComponentRef>({ chart: real as unknown as EChartsExportable }),
      )
      expect(exportPNG({ filename: "x" })).toBe(true)
      expect(during[0]).toMatchObject({ show: true, fontSize: 14 })
      expect(during[0].width).toBeGreaterThan(0)

      const t = (real.getOption().title as Array<Record<string, unknown>>)[0]
      const ts = t.textStyle as Record<string, unknown>
      expect(t.show).toBe(false)
      expect(ts.fontSize).toBe(16)
      expect(ts.width).toBeUndefined()
      expect(ts.overflow).toBeUndefined()
      // "10px" offsets are read as pixels, so the grid still got its extra room.
      const grid = (real.getOption().grid as Array<Record<string, unknown>>)[0]
      expect(grid.top).toBe("10px")
      real.dispose()
    })
  })

  describe("SVG availability", () => {
    it("refuses SVG for a canvas-backed chart and reports it cannot export SVG", () => {
      const canvasChart = { ...mockChart, getZr: () => ({ painter: { type: "canvas" } }) }
      const chartRef = ref<ChartComponentRef>({ chart: canvasChart })
      const { exportSVG, canExport, canExportSvg } = useChartExport(chartRef)
      vi.spyOn(console, "warn").mockImplementation(() => {})
      expect(exportSVG({ filename: "x" })).toBe(false)
      expect(canvasChart.getConnectedDataURL).not.toHaveBeenCalled()
      expect(canExport()).toBe(true)
      expect(canExportSvg()).toBe(false)
    })

    it("offers SVG for an SVG-backed chart and nothing when no chart is exposed", () => {
      const svgChart = { ...mockChart, getZr: () => ({ painter: { type: "svg" } }) }
      expect(useChartExport(ref<ChartComponentRef>({ chart: svgChart })).canExportSvg()).toBe(true)
      const none = useChartExport(ref<ChartComponentRef>({ chart: null }))
      expect(none.canExport()).toBe(false)
      expect(none.canExportSvg()).toBe(false)
    })
  })

  describe("graphic component registration", () => {
    it("registers lazily, on the first export", () => {
      const { exportPNG } = useChartExport(ref<ChartComponentRef>({ chart: mockChart }))
      expect(exportPNG({ filename: "x" })).toBe(true)
    })
  })
})
