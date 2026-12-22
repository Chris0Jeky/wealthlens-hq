import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import { useTheme, _resetForTesting } from "@/composables/useTheme"

/**
 * Mock vue-echarts: the VChart component requires a full ECharts registry.
 * We replace it with a simple stub to test loading/error/data states.
 */
vi.mock("vue-echarts", () => ({
  default: {
    name: "VChart",
    template: '<div class="vchart-stub" />',
    props: ["option", "autoresize"],
  },
}))

/**
 * Mock echarts/core use() so registration calls don't fail in test env.
 */
vi.mock("echarts/core", () => ({
  use: vi.fn(),
}))
vi.mock("echarts/renderers", () => ({
  CanvasRenderer: {},
}))
vi.mock("echarts/charts", () => ({
  PieChart: {},
  BarChart: {},
}))
vi.mock("echarts/components", () => ({
  GridComponent: {},
  TooltipComponent: {},
  TitleComponent: {},
  LegendComponent: {},
}))

vi.mock("@/utils/fetchWithRetry", () => ({
  fetchWithRetry: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
}))

import InheritanceTaxChart from "@/components/InheritanceTaxChart.vue"

/** Sample valid IHT data matching the static JSON structure. */
const MOCK_IHT_DATA = {
  meta: {
    source: "HMRC Inheritance Tax liabilities statistics, Table 12.1 (July 2026 release)",
    url: "https://www.gov.uk/government/statistics/inheritance-tax-liabilities-statistics",
    accessed: "2026-12-22",
    notes: "Table 12.1",
  },
  summary: {
    year: "2023-24",
    total_deaths: 644000,
    taxed_pct: 4.72,
    not_taxed_pct: 5.9,
    not_reporting_pct: 89.38,
    estates_taxed: 30400,
    estates_not_taxed: 38000,
    tax_due_m: 7030,
    nil_rate_band: 325000,
    residence_nil_rate_band: 175000,
  },
  by_year: [
    {
      year: "2016-17",
      deaths: 609000,
      taxed_pct: 4.62,
      not_taxed_pct: 40.9,
      not_reporting_pct: 54.48,
    },
    {
      year: "2023-24",
      deaths: 644000,
      taxed_pct: 4.72,
      not_taxed_pct: 5.9,
      not_reporting_pct: 89.38,
    },
  ],
  by_estate_size: [
    { band: "£300k-£500k", estates: 4770, tax_paid_m: 137 },
    { band: "£500k-£1m", estates: 11400, tax_paid_m: 981 },
    { band: "£5m and over", estates: 710, tax_paid_m: 1845 },
  ],
}

describe("InheritanceTaxChart", () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    _resetForTesting()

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

    // Default fetch mock: resolves with valid data
    fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(MOCK_IHT_DATA),
    })
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("renders loading state initially", () => {
    // Make fetch never resolve so the component stays in loading state
    fetchMock.mockReturnValue(new Promise(() => {}))
    const wrapper = mount(InheritanceTaxChart)

    expect(wrapper.text()).toContain("Loading chart data...")
  })

  it("renders error state on fetch failure", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 })
    const wrapper = mount(InheritanceTaxChart)

    // Wait for onMounted to complete
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain("HTTP 404")
    })
    expect(wrapper.text()).toContain("Could not load inheritance tax data")
  })

  it("renders error state on network failure", async () => {
    fetchMock.mockRejectedValue(new Error("Network failure"))
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain("Network failure")
    })
  })

  it("renders error state when summary fields used by the template are missing", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          ...MOCK_IHT_DATA,
          summary: {
            ...MOCK_IHT_DATA.summary,
            estates_taxed: undefined,
          },
        }),
    })
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find("[role='alert']").exists()).toBe(true)
    })
    expect(wrapper.text()).toContain("Unexpected data format")
    expect(wrapper.find(".vchart-stub").exists()).toBe(false)
  })

  it("renders error state when by_year rows are partially malformed", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          ...MOCK_IHT_DATA,
          by_year: [
            {
              year: "2023-24",
              deaths: 644000,
              not_taxed_pct: 5.9,
              not_reporting_pct: 89.38,
            },
          ],
        }),
    })
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find("[role='alert']").exists()).toBe(true)
    })
    expect(wrapper.text()).toContain("Unexpected data format")
    expect(wrapper.find(".vchart-stub").exists()).toBe(false)
  })

  it("renders chart container on successful data load", async () => {
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find(".vchart-stub").exists()).toBe(true)
    })
    // Should have two chart panels (donut + bar)
    expect(wrapper.findAll(".vchart-stub")).toHaveLength(2)
    // Should not show loading or error
    expect(wrapper.text()).not.toContain("Loading chart data...")
    expect(wrapper.text()).not.toContain("Could not load")
  })

  it("defaults to the trend view (additive band view is opt-in)", async () => {
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find(".vchart-stub").exists()).toBe(true)
    })

    // The two view tabs are present, with "Trend" selected by default.
    const tabs = wrapper.findAll("[role='tab']")
    expect(tabs).toHaveLength(2)
    const trendTab = tabs.find((t) => t.text() === "Trend")
    const bandTab = tabs.find((t) => t.text() === "By estate size")
    expect(trendTab?.attributes("aria-selected")).toBe("true")
    expect(bandTab?.attributes("aria-selected")).toBe("false")

    // Default view renders the trend dual panel and its own data table.
    expect(wrapper.findAll(".vchart-stub")).toHaveLength(2)
    expect(wrapper.text()).toContain("View data as table")
  })

  it("exposes every plotted trend point in a captioned table with scoped headers and units", async () => {
    const wrapper = mount(InheritanceTaxChart)
    await vi.waitFor(() => expect(wrapper.findAllComponents({ name: "VChart" })).toHaveLength(2))

    const option = wrapper.findAllComponents({ name: "VChart" })[1].props("option")
    expect(option.xAxis.data).toEqual(MOCK_IHT_DATA.by_year.map((row) => row.year))
    expect(option.series[0].data).toEqual(MOCK_IHT_DATA.by_year.map((row) => row.taxed_pct))
    expect(wrapper.find("caption").text()).toContain("Share of all UK deaths by Inheritance Tax")
    expect(wrapper.findAll("th").map((th) => [th.text(), th.attributes("scope")])).toEqual([
      ["Tax year", "col"],
      ["Deaths", "col"],
      ["Taxed (%)", "col"],
      ["Not taxed (%)", "col"],
      ["Not reporting (%)", "col"],
    ])
    expect(
      wrapper.findAll("tbody tr").map((row) => row.findAll("td").map((td) => td.text())),
    ).toEqual(
      MOCK_IHT_DATA.by_year.map((r) => [
        r.year,
        r.deaths.toLocaleString("en-GB"),
        `${r.taxed_pct}%`,
        `${r.not_taxed_pct}%`,
        `${r.not_reporting_pct}%`,
      ]),
    )
    // The table must remain outside role=img so its semantics reach assistive technology.
    expect(wrapper.find("[role='img'] table").exists()).toBe(false)
    expect(wrapper.find("details summary").text()).toBe("View data as table")
  })

  it("updates chart text when the active theme changes", async () => {
    const wrapper = mount(InheritanceTaxChart)
    await vi.waitFor(() => expect(wrapper.findAllComponents({ name: "VChart" })).toHaveLength(2))
    const titles = () =>
      wrapper
        .findAllComponents({ name: "VChart" })
        .map((chart) => chart.props("option").title.textStyle.color)
    const light = titles()
    useTheme().toggleTheme()
    await nextTick()
    expect(titles()).not.toEqual(light)
    useTheme().toggleTheme()
    await nextTick()
    expect(titles()).toEqual(light)
    await wrapper.findAll("[role='tab']")[1].trigger("click")
    useTheme().toggleTheme()
    await nextTick()
    expect(titles()).toEqual(["#e8e8e8"])
    const bandOption = wrapper.findComponent({ name: "VChart" }).props("option")
    expect(bandOption.series[0].label.color).toBe("#cccccc")
    wrapper.unmount()
  })

  it("renders the by-estate-size band view when its tab is activated", async () => {
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find(".vchart-stub").exists()).toBe(true)
    })

    // Activate the "By estate size" tab.
    const bandTab = wrapper.findAll("[role='tab']").find((t) => t.text() === "By estate size")
    expect(bandTab).toBeDefined()
    await bandTab!.trigger("click")

    // The band view shows a single bar chart plus the accessible data table.
    expect(wrapper.findAll(".vchart-stub")).toHaveLength(1)
    expect(wrapper.text()).toContain("View data as table")

    // The table shows one row per band from by_estate_size (3 in the fixture).
    // Assert per-row CELL MAPPING (column order: band, estates, IHT paid £m) —
    // not just value presence — so a field/column swap in bandTableRows or a
    // column reorder would fail here.
    const bodyRows = wrapper.findAll("tbody tr")
    expect(bodyRows).toHaveLength(3)
    const cellTexts = (rowIdx: number) => bodyRows[rowIdx].findAll("td").map((td) => td.text())
    expect(cellTexts(0)).toEqual(["£300k-£500k", "4,770", "137"])
    expect(cellTexts(1)).toEqual(["£500k-£1m", "11,400", "981"])
    expect(cellTexts(2)).toEqual(["£5m and over", "710", "1,845"])
  })

  it("describes the band view with a data-driven aria-label (first and last band)", async () => {
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find(".vchart-stub").exists()).toBe(true)
    })

    const bandTab = wrapper.findAll("[role='tab']").find((t) => t.text() === "By estate size")
    await bandTab!.trigger("click")

    // The band view's role=img label reads the first and last band verbatim
    // from the data (locale-formatted figures), so a regression in the
    // aria-label logic (wrong band picked, broken interpolation) fails here.
    const label = wrapper.find("[role='img']").attributes("aria-label")
    expect(label).toContain('"£300k-£500k" band covers 4,770 taxed estates owing £137m')
    expect(label).toContain('"£5m and over" band covers 710 taxed estates owing £1,845m')
  })

  it("falls back to a generic band aria-label when no estate-size bands exist", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ...MOCK_IHT_DATA, by_estate_size: [] }),
    })
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find(".vchart-stub").exists()).toBe(true)
    })

    const bandTab = wrapper.findAll("[role='tab']").find((t) => t.text() === "By estate size")
    await bandTab!.trigger("click")

    // Empty bands → the guard fallback string, and the table renders no rows.
    expect(wrapper.find("[role='img']").attributes("aria-label")).toBe(
      "Bar chart of inheritance tax due by estate size band.",
    )
    expect(wrapper.findAll("tbody tr")).toHaveLength(0)
  })

  it("has correct accessibility attributes", async () => {
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find("[role='img']").exists()).toBe(true)
    })

    const imgDiv = wrapper.find("[role='img']")
    const ariaLabel = imgDiv.attributes("aria-label") ?? ""
    expect(ariaLabel).toContain("4.72% of the 644,000 deaths")
    expect(ariaLabel).toContain("Inheritance Tax")
    // Shares of deaths, never described as shares of estates.
    expect(ariaLabel).not.toContain("of UK estates")
  })

  it("shows loading with aria-live for screen readers", () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    const wrapper = mount(InheritanceTaxChart)

    const loadingDiv = wrapper.find("[aria-live='polite']")
    expect(loadingDiv.exists()).toBe(true)
  })

  it("shows error with role=alert for screen readers", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find("[role='alert']").exists()).toBe(true)
    })
  })

  it("includes source citation with correct URL", async () => {
    const wrapper = mount(InheritanceTaxChart)

    await vi.waitFor(() => {
      expect(wrapper.find(".vchart-stub").exists()).toBe(true)
    })

    const link = wrapper.find(
      "a[href='https://www.gov.uk/government/statistics/inheritance-tax-liabilities-statistics']",
    )
    expect(link.exists()).toBe(true)
    expect(wrapper.text()).toContain("accessed 2026-12-22")
  })
})
