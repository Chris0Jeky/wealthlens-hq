import { describe, it, expect, vi, beforeEach } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { ref, shallowRef } from "vue"

/**
 * Mock the useChartData composable before importing chart components.
 */
let mockRows: ReturnType<typeof shallowRef>
let mockLoading: ReturnType<typeof ref>
let mockError: ReturnType<typeof ref>

vi.mock("@/composables/useChartData", () => ({
  useChartData: () => ({
    rows: mockRows,
    loading: mockLoading,
    error: mockError,
  }),
}))

/**
 * Mock vue-echarts: replace VChart with a stub.
 */
vi.mock("vue-echarts", () => ({
  default: {
    name: "VChart",
    template: '<div class="vchart-stub" />',
    props: ["option", "autoresize"],
  },
}))

/**
 * Mock echarts/core and sub-modules so registration calls don't fail.
 */
vi.mock("echarts/core", () => ({
  use: vi.fn(),
}))
vi.mock("echarts/renderers", () => ({
  CanvasRenderer: {},
}))
vi.mock("echarts/charts", () => ({
  LineChart: {},
}))
vi.mock("echarts/components", () => ({
  GridComponent: {},
  TooltipComponent: {},
  TitleComponent: {},
  LegendComponent: {},
  MarkPointComponent: {},
  MarkLineComponent: {},
}))

import WageStagChart from "@/components/WageStagChart.vue"

describe("WageStagChart", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    mockRows = shallowRef([])
    mockLoading = ref(true)
    mockError = ref(null)

    // Stub window.matchMedia (not available in jsdom by default)
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  it("shows loading state initially", () => {
    mockLoading.value = true
    const wrapper = mount(WageStagChart)
    expect(wrapper.text()).toContain("Loading chart data...")
  })

  it("shows error message when data fetch fails", () => {
    mockLoading.value = false
    mockError.value = "Network failure"
    const wrapper = mount(WageStagChart)

    expect(wrapper.text()).toContain("Network failure")
    expect(wrapper.text()).toContain("Make sure the backend API is running on port 8000")
  })

  it("shows no-data message when rows are empty", () => {
    mockLoading.value = false
    mockError.value = null
    mockRows.value = []
    const wrapper = mount(WageStagChart)

    expect(wrapper.text()).toContain("No data available for this chart.")
  })

  it("does not show loading message after data loads", () => {
    mockLoading.value = false
    mockError.value = null
    mockRows.value = []
    const wrapper = mount(WageStagChart)

    expect(wrapper.text()).not.toContain("Loading chart data...")
  })

  describe("happy path", () => {
    beforeEach(() => {
      mockLoading.value = false
      mockError.value = null
      mockRows.value = [
        { year: 2000, real_weekly: 462 },
        { year: 2008, real_weekly: 520 },
        { year: 2024, real_weekly: 504 },
      ]
    })

    it("renders VChart when data is available", () => {
      const wrapper = mount(WageStagChart)

      const vchart = wrapper.find(".vchart-stub")
      expect(vchart.exists()).toBe(true)
      expect(wrapper.text()).not.toContain("No data available")
      expect(wrapper.text()).not.toContain("Loading chart data...")
    })

    it("exposes the chart ref so the Export button has an ECharts instance", () => {
      const wrapper = mount(WageStagChart)
      const exposed = wrapper.vm as unknown as { chart: unknown }
      expect(exposed.chart).toBeTruthy()
    })

    it("marks 2008 with a small circle and a text label above it, not a clipped pin", () => {
      const wrapper = mount(WageStagChart)
      const option = wrapper.findComponent({ name: "VChart" }).props("option") as {
        series: Array<{
          markPoint?: {
            data: Array<{ symbol: string; symbolSize: number; label: { position: string } }>
          }
        }>
      }
      const point = option.series.find((s) => s.markPoint)!.markPoint!.data[0]
      expect(point.symbol).toBe("circle")
      expect(point.symbolSize).toBeLessThanOrEqual(12)
      expect(point.label.position).toBe("top")
    })

    it("displays the gap annotation", () => {
      const wrapper = mount(WageStagChart)

      // 2008 value 520 grown at 1.5% a year for 16 years is 660; 660 - 504 = 156.
      expect(wrapper.text()).toContain("£156 a week below an assumed 1.5% a year growth path")
      expect(wrapper.text()).toContain("assumption, not a forecast")
      expect(wrapper.text()).not.toContain("lost")
    })

    it("shades only the actual-to-counterfactual gap", () => {
      const wrapper = mount(WageStagChart)
      const option = wrapper.findComponent({ name: "VChart" }).props("option") as {
        series: Array<{
          name: string
          stack?: string
          areaStyle?: unknown
          data: Array<number | null>
        }>
      }

      const actual = option.series.find((series) => series.name === "Actual earnings")
      const gap = option.series.find((series) => series.name === "Gap to assumed path")
      const counterfactual = option.series.find(
        (series) => series.name === "Assumed 1.5% a year from 2008",
      )

      expect(actual?.stack).toBe("lost-wage-gap")
      expect(gap?.stack).toBe("lost-wage-gap")
      expect(gap?.areaStyle).toBeDefined()
      expect(counterfactual?.areaStyle).toBeUndefined()
      expect(gap?.data).toEqual([null, 0, 156])
    })

    it("displays the source citation", () => {
      const wrapper = mount(WageStagChart)

      expect(wrapper.text()).toContain("ONS ASHE Table 1.1a")
      expect(wrapper.text()).toContain("2026-12-22")
      expect(wrapper.find("a").attributes("href")).toBe(
        "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/allemployeesashetable1",
      )
    })

    it("displays the disclaimer", () => {
      const wrapper = mount(WageStagChart)

      expect(wrapper.text()).toContain("ONS does not publish this real series")
      expect(wrapper.text()).toContain("The dashed line is an assumption")
    })

    it("has an accessible aria-label describing the chart", () => {
      const wrapper = mount(WageStagChart)

      const imgDiv = wrapper.find('[role="img"]')
      expect(imgDiv.exists()).toBe(true)
      const label = imgDiv.attributes("aria-label")
      expect(label).toContain("Line chart showing UK median gross weekly pay in 2024 prices")
      expect(label).toContain("In 2008 it was £520 a week")
      expect(label).toContain("illustration and not a forecast")
    })
  })

  describe("schema mismatch", () => {
    it("shows no-data when rows lack expected fields", () => {
      mockLoading.value = false
      mockError.value = null
      mockRows.value = [
        { year: 2020, unrelated: "x" },
        { year: 2021, unrelated: "y" },
      ]
      const wrapper = mount(WageStagChart)

      // NaN values get filtered out, so no valid data
      expect(wrapper.text()).toContain("No data available for this chart.")
    })
  })

  /**
   * Accessible data-table fallback (WCAG 1.1.1) — the a11y slice addition.
   * Asserts the table mirrors the chart's plotted "actual earnings" series
   * EXACTLY: same filtered, year-sorted rows; verbatim figures; correct
   * per-row cell mapping; registered ONS ASHE source in the caption.
   */
  describe("accessible data table", () => {
    /** en-GB locale formatting computed from the data, not hardcoded. */
    const fmt = (n: number) => Number(n).toLocaleString("en-GB")

    beforeEach(() => {
      mockLoading.value = false
      mockError.value = null
      // Out-of-order rows: the chart sorts ascending by year, so the table must too.
      mockRows.value = [
        { year: 2008, real_weekly: 520 },
        { year: 2000, real_weekly: 462 },
        { year: 2024, real_weekly: 504 },
      ]
    })

    it("renders the table with the chart's exact column headers", () => {
      const wrapper = mount(WageStagChart)
      expect(wrapper.text()).toContain("View data as table")
      const headers = wrapper.findAll("thead th").map((th) => th.text())
      expect(headers).toEqual([
        "Year",
        "Median weekly pay, 2024 prices (£)",
        "Median weekly pay, nominal (£)",
      ])
    })

    it("cites the registered ONS ASHE source in the table caption", () => {
      const wrapper = mount(WageStagChart)
      const caption = wrapper.find("table caption").text()
      expect(caption).toContain(
        "Source: ONS Annual Survey of Hours and Earnings (ASHE), Table 1.1a.",
      )
    })

    it("populates the table with VERBATIM, year-sorted per-row figures (correct cell mapping)", () => {
      const wrapper = mount(WageStagChart)
      const bodyRows = wrapper.findAll("tbody tr")
      expect(bodyRows).toHaveLength(3)

      const cells = (i: number) => bodyRows[i].findAll("td").map((td) => td.text())
      // Ascending by year; per-CELL mapping so a column swap or re-sort fails here.
      expect(cells(0)).toEqual(["2000", fmt(462), "not available"])
      expect(cells(1)).toEqual(["2008", fmt(520), "not available"])
      expect(cells(2)).toEqual(["2024", fmt(504), "not available"])
    })

    it("drops a row with a missing pay value (mirrors the chart filter), never fabricating a figure", () => {
      // A row whose real_weekly is missing fails the chart's isNaN(value)
      // filter, so it is plotted nowhere — and must not appear in the table.
      mockRows.value = [
        { year: 2000, real_weekly: 462 },
        { year: 2001 }, // real_weekly omitted → Number(undefined) === NaN → dropped
        { year: 2002, real_weekly: 480 },
      ]
      const wrapper = mount(WageStagChart)
      const bodyRows = wrapper.findAll("tbody tr")
      expect(bodyRows).toHaveLength(2)
      const years = bodyRows.map((r) => r.findAll("td")[0].text())
      expect(years).toEqual(["2000", "2002"])
      // No fabricated "0" substituted for the dropped row, and no literal "NaN".
      expect(wrapper.text()).not.toContain("NaN")
    })

    it("drops a row whose pay is null or blank, never fabricating a £0 (Number(null/'') === 0 guard)", () => {
      // Regression guard: Number(null) === 0 and Number("") === 0 would slip past
      // an isNaN check and render a fabricated £0 wage. The chart's toNumber()
      // maps nullish/blank cells to NaN first, so these rows are dropped entirely
      // — they must appear in neither the chart nor the table fallback.
      const rowsWithNullPay: Record<string, unknown>[] = [
        { year: 2000, real_weekly: 462 },
        { year: 2001, real_weekly: null }, // null → NaN → dropped (not £0)
        { year: 2002, real_weekly: "" }, // blank → NaN → dropped (not £0)
        { year: 2003, real_weekly: "   " }, // whitespace → NaN → dropped (not £0)
        { year: 2004, real_weekly: 480 },
      ]
      mockRows.value = rowsWithNullPay
      const wrapper = mount(WageStagChart)

      const bodyRows = wrapper.findAll("tbody tr")
      // Only the two rows with real, finite pay survive.
      expect(bodyRows).toHaveLength(2)
      const years = bodyRows.map((r) => r.findAll("td")[0].text())
      expect(years).toEqual(["2000", "2004"])
      // The dropped years must not appear at all in the rendered table body.
      expect(years).not.toContain("2001")
      expect(years).not.toContain("2002")
      expect(years).not.toContain("2003")
      // No fabricated "0" pay cell and no literal "NaN" leaked into the output.
      const payCells = bodyRows.map((r) => r.findAll("td")[1].text())
      expect(payCells).toEqual([fmt(462), fmt(480)])
      expect(payCells).not.toContain("0")
      expect(wrapper.text()).not.toContain("NaN")
    })

    it("keeps a genuine zero pay value, rendering it as '0' (not dropped)", () => {
      // A real, finite 0 is valid data and must be preserved — only nullish/blank
      // cells are dropped. This proves the fix distinguishes "missing" from "zero".
      const rowsWithZeroPay: Record<string, unknown>[] = [
        { year: 2000, real_weekly: 462 },
        { year: 2001, real_weekly: 0 }, // genuine 0 → kept, rendered as "0"
        { year: 2002, real_weekly: 480 },
      ]
      mockRows.value = rowsWithZeroPay
      const wrapper = mount(WageStagChart)

      const bodyRows = wrapper.findAll("tbody tr")
      expect(bodyRows).toHaveLength(3)
      const cells = (i: number) => bodyRows[i].findAll("td").map((td) => td.text())
      expect(cells(0)).toEqual(["2000", fmt(462), "not available"])
      expect(cells(1)).toEqual(["2001", fmt(0), "not available"])
      expect(cells(2)).toEqual(["2002", fmt(480), "not available"])
    })
  })
})
