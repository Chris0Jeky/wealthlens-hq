import { describe, it, expect, vi, beforeEach } from "vitest"
import { mount, flushPromises } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { ref, shallowRef } from "vue"

/**
 * ProductivityPayChart tests — focused on the ADDITION in the a11y slice: the
 * accessible data-table fallback (WCAG 1.1.1). The shared loading/error/no-data
 * behaviour and the illustrative caveat toggle are already covered in
 * ChartComponents.test.ts. Here we test that:
 *   - the table headers match the chart's columns exactly,
 *   - the table mirrors the chart's verbatim per-year figures with correct
 *     per-row cell mapping (not just value presence),
 *   - the table reproduces the chart's own filter + ascending-year sort,
 *   - a missing gap_pct renders as "—" (never a fabricated "0"),
 *   - the caption carries the illustrative hedge only when the data is
 *     illustrative (consistent with the on-page caveat; no crying wolf).
 *
 * The component reads rows through useChartData() and the illustrative flag
 * through useDataStore().fetchMetadata() in onMounted; we mock both (mirroring
 * the other chart tests) to drive rows + data_type directly.
 */

let mockRows: ReturnType<typeof shallowRef<Record<string, unknown>[]>>
let mockLoading: ReturnType<typeof ref>
let mockError: ReturnType<typeof ref>
let mockDataType: string | null = null
let mockMetadataFailure = false

vi.mock("@/composables/useChartData", () => ({
  useChartData: () => ({
    rows: mockRows,
    loading: mockLoading,
    error: mockError,
  }),
}))

vi.mock("@/stores/data", () => ({
  useDataStore: () => ({
    fetchMetadata: vi.fn(async () => {
      if (mockMetadataFailure) throw new Error("metadata unavailable")
      return { data_type: mockDataType }
    }),
  }),
}))

// Stub vue-echarts so we exercise table behaviour without ECharts internals.
vi.mock("vue-echarts", () => ({
  default: {
    name: "VChart",
    template: '<div class="vchart-stub" />',
    props: ["option", "autoresize"],
  },
}))

vi.mock("echarts/core", () => ({ use: vi.fn() }))
vi.mock("echarts/renderers", () => ({ CanvasRenderer: {} }))
vi.mock("echarts/charts", () => ({ LineChart: {} }))
vi.mock("echarts/components", () => ({
  GridComponent: {},
  TooltipComponent: {},
  TitleComponent: {},
  LegendComponent: {},
}))

import ProductivityPayChart from "@/components/ProductivityPayChart.vue"

/** en-GB locale-formatting used by AccessibleDataTable for numeric columns. */
const gb = (n: number) => Number(n).toLocaleString("en-GB")

/**
 * Representative rows taken VERBATIM from the real productivity-pay dataset
 * (2000, 2008, 2025 rows of the pipeline output — see
 * automation/data-pipelines/fetch_productivity_pay.py), deliberately supplied
 * OUT of year order so the test proves the table reproduces the chart's
 * ascending-year sort, not input order. Using real rows keeps the fixture from
 * misleading a reader about what the dataset actually contains.
 */
const PRODUCTIVITY_ROWS = [
  { year: 2025, productivity_index: 134.3, pay_index: 123.7, gap_pct: 8.6 },
  { year: 2000, productivity_index: 100.0, pay_index: 100.0, gap_pct: 0.0 },
  { year: 2008, productivity_index: 113.5, pay_index: 118.1, gap_pct: -3.9 },
]

describe("ProductivityPayChart accessible data table", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    mockRows = shallowRef<Record<string, unknown>[]>([...PRODUCTIVITY_ROWS])
    mockLoading = ref(false)
    mockError = ref(null)
    mockDataType = "illustrative_fallback"
    mockMetadataFailure = false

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

  it("renders an accessible data table with the chart's column headers", () => {
    const wrapper = mount(ProductivityPayChart)
    expect(wrapper.text()).toContain("View data as table")
    const headers = wrapper.findAll("thead th").map((th) => th.text())
    expect(headers).toEqual(["Year", "Output per hour index", "Real earnings index", "Gap (%)"])
  })

  it("populates the table with VERBATIM per-row figures in ascending-year order", () => {
    const wrapper = mount(ProductivityPayChart)
    const bodyRows = wrapper.findAll("tbody tr")
    expect(bodyRows).toHaveLength(3)

    const cells = (i: number) => bodyRows[i].findAll("td").map((td) => td.text())
    // Year is NOT a numeric column → rendered as a plain string (no separators);
    // the index/gap columns are locale-formatted. Per-CELL assertions so a column
    // swap or a lost sort fails here.
    expect(cells(0)).toEqual(["2000", gb(100.0), gb(100.0), gb(0.0)])
    expect(cells(1)).toEqual(["2008", gb(113.5), gb(118.1), gb(-3.9)])
    expect(cells(2)).toEqual(["2025", gb(134.3), gb(123.7), gb(8.6)])
  })

  it("renders a missing gap_pct as em-dash, never a fabricated '0'", () => {
    // A row missing gap_pct still passes the chart's productivity/pay filter, so
    // it reaches the table; toNumberOrNaN(undefined) === NaN must show as "—".
    mockRows.value = [
      // gap_pct intentionally omitted
      { year: 2015, productivity_index: 124.0, pay_index: 113.5 },
    ]
    const wrapper = mount(ProductivityPayChart)
    const cells = wrapper
      .findAll("tbody tr")[0]
      .findAll("td")
      .map((td) => td.text())
    // Columns: Year, Output per hour index, Real earnings index, Gap (%)
    expect(cells).toEqual(["2015", gb(124.0), gb(113.5), "—"])
    expect(wrapper.text()).not.toContain("NaN")
  })

  it("drops a null / empty / whitespace gap_pct as em-dash but keeps a genuine 0", () => {
    // Data honesty: Number(null) / Number("") / Number("   ") all coerce to 0 in
    // JS. toNumberOrNaN must map each blank cell to NaN ("—") so the table never
    // fabricates a 0% gap, while a real numeric 0 must still render as "0".
    mockRows.value = [
      { year: 2010, productivity_index: 123.0, pay_index: 112.0, gap_pct: null },
      { year: 2011, productivity_index: 124.0, pay_index: 110.0, gap_pct: "" },
      { year: 2012, productivity_index: 124.5, pay_index: 109.5, gap_pct: "   " },
      // A genuine zero gap is real data, not missing — it must survive as "0".
      { year: 2013, productivity_index: 125.0, pay_index: 125.0, gap_pct: 0 },
    ]
    const wrapper = mount(ProductivityPayChart)
    const bodyRows = wrapper.findAll("tbody tr")
    const gapCell = (i: number) => bodyRows[i].findAll("td")[3].text()
    expect(gapCell(0)).toBe("—") // 2010 null
    expect(gapCell(1)).toBe("—") // 2011 empty string
    expect(gapCell(2)).toBe("—") // 2012 whitespace-only
    expect(gapCell(3)).toBe(gb(0)) // 2013 genuine zero stays "0"
    expect(wrapper.text()).not.toContain("NaN")
  })

  it("adds the illustrative provenance hedge to the caption only when illustrative", async () => {
    const wrapper = mount(ProductivityPayChart)
    await flushPromises()
    const caption = wrapper.find("table caption").text()
    // Always describes the table content...
    expect(caption).toContain(
      "UK output-per-hour index vs real average weekly earnings index by year",
    )
    // ...and adds the provenance hedge because this dataset is illustrative.
    expect(caption).toContain("Illustrative figures derived from ONS bulletins")
  })

  it.each(["live_ons", "static_published"])(
    "omits the caveat for verified %s data",
    async (dataType) => {
      mockDataType = dataType
      const wrapper = mount(ProductivityPayChart)
      await flushPromises()
      const caption = wrapper.find("table caption").text()
      // The table still renders (a11y is unconditional)...
      expect(wrapper.text()).toContain("View data as table")
      // ...but the caption carries no illustrative wording on genuine data.
      expect(caption).toContain(
        "UK output-per-hour index vs real average weekly earnings index by year",
      )
      expect(caption.toLowerCase()).not.toContain("illustrative")
      expect(wrapper.find('[role="note"]').exists()).toBe(false)
    },
  )

  it.each([null, "unverified", "invalid"])(
    "retains a caveat for %s provenance",
    async (dataType) => {
      mockDataType = dataType
      const wrapper = mount(ProductivityPayChart)
      await flushPromises()
      expect(wrapper.find('[role="note"]').text()).toContain("Unverified provenance")
      expect(wrapper.find("table caption").text()).toContain(
        "not been verified as official statistics",
      )
    },
  )

  it("retains a caveat while metadata is loading and after a failed fetch", async () => {
    mockMetadataFailure = true
    const wrapper = mount(ProductivityPayChart)
    expect(wrapper.find('[role="note"]').text()).toContain("Unverified provenance")
    await flushPromises()
    expect(wrapper.find('[role="note"]').text()).toContain("Unverified provenance")
  })

  it("drops a row with a missing PLOTTED column (productivity/pay) instead of fabricating a 0", () => {
    // The plotted columns gate the chart filter. Number(null)===0 would keep the
    // row and plot/table a fabricated 0 index; toNumberOrNaN must map it to NaN so
    // the row drops from BOTH the chart and the accessible table.
    mockRows.value = [
      { year: 2018, productivity_index: 126.0, pay_index: 113.0, gap_pct: 11.5 },
      { year: 2019, productivity_index: null, pay_index: 113.5, gap_pct: 11.0 }, // missing productivity
      { year: 2020, productivity_index: 128.0, pay_index: null, gap_pct: 12.3 }, // missing pay
    ]
    const wrapper = mount(ProductivityPayChart)
    const bodyRows = wrapper.findAll("tbody tr")
    // Only the fully-valid 2018 row survives; the two missing-plotted-column rows drop.
    expect(bodyRows).toHaveLength(1)
    expect(bodyRows[0].findAll("td")[0].text()).toBe("2018")
    const tableText = bodyRows.map((r) => r.text()).join(" ")
    expect(tableText).not.toContain("2019")
    expect(tableText).not.toContain("2020")
    expect(wrapper.text()).not.toContain("NaN")
  })
})
