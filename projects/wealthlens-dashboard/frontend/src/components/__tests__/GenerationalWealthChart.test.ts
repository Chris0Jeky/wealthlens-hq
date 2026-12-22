import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { nextTick, ref, shallowRef } from "vue"
import { _resetForTesting, useTheme } from "@/composables/useTheme"

/**
 * GenerationalWealthChart tests — focused on the ADDITION in the a11y slice:
 * the accessible data-table fallback (WCAG 1.1.1). The shared
 * loading/error/no-data/happy-path behaviour is covered in
 * ChartComponents.test.ts. Here we test that:
 *   - the data table renders the chart's exact column headers,
 *   - the tbody has one row per plotted bar (generation x age milestone),
 *   - per-row CELL MAPPING is verbatim (not just value presence), so a column
 *     swap or reorder fails the assertion,
 *   - the "Basis" column separates projections, estimates and survey-year values: not measured
 *     figures (data honesty — an estimate must never read as a measurement).
 *
 * The component reads data through useChartData(), so we mock that composable
 * (mirroring the other chart tests) to drive rows/loading/error directly.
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
vi.mock("echarts/charts", () => ({ BarChart: {} }))
vi.mock("echarts/components", () => ({
  GridComponent: {},
  TooltipComponent: {},
  TitleComponent: {},
  LegendComponent: {},
}))

import GenerationalWealthChart from "@/components/GenerationalWealthChart.vue"

/**
 * Verbatim rows from the curated dataset (automation/data-pipelines/
 * fetch_generational_wealth.py). A mix of measured rows and a projected one so
 * we can assert the "Projected?" cell. Every value below is unique per cell so a
 * column swap/reorder would break the per-cell mapping assertions.
 */
const GEN_ROWS = [
  // Baby Boomers — dated before the survey began, age 30
  {
    generation: "Baby Boomers",
    birth_years: "1946-1964",
    age_milestone: 30,
    median_wealth_gbp: 68000,
    year_measured: 1994,
    projected: false,
  },
  // Baby Boomers — dated after the latest survey wave, age 60 (distinct wealth/year)
  {
    generation: "Baby Boomers",
    birth_years: "1946-1964",
    age_milestone: 60,
    median_wealth_gbp: 395000,
    year_measured: 2024,
    projected: false,
  },
  // Millennials — PROJECTED, age 40 (must show "Projection" in Basis)
  {
    generation: "Millennials",
    birth_years: "1981-1996",
    age_milestone: 40,
    median_wealth_gbp: 82000,
    year_measured: 2026,
    projected: true,
  },
]

describe("GenerationalWealthChart accessible data table", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    _resetForTesting()
    localStorage.clear()
    setActivePinia(createPinia())
    mockRows = shallowRef(GEN_ROWS)
    mockLoading = ref(false)
    mockError = ref(null)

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

  afterEach(() => {
    _resetForTesting()
    localStorage.clear()
  })

  it.each(["light", "dark"] as const)(
    "pairs every generation's legend color with its bars in the %s theme",
    async (theme) => {
      // Synthetic mix of all three generations, measured and projected bars,
      // and missing milestones. Existing source-data fixtures stay unchanged.
      mockRows.value = [
        ...GEN_ROWS.slice(0, 2),
        { ...GEN_ROWS[0], generation: "Gen X" },
        { ...GEN_ROWS[2], age_milestone: 30, year_measured: 2016, projected: false },
        GEN_ROWS[2],
      ]
      if (theme === "dark") useTheme().toggleTheme()
      await nextTick()
      const wrapper = mount(GenerationalWealthChart)
      try {
        const option = wrapper.findComponent({ name: "VChart" }).props("option")
        const palette =
          theme === "dark" ? ["#98b3ef", "#8ec2b3", "#ef9d9d"] : ["#1a56db", "#047857", "#dc2626"]
        expect(option.legend.data).toEqual(["Baby Boomers", "Gen X", "Millennials"])
        expect(option.series).toHaveLength(3)
        option.series.forEach(
          (
            series: {
              name: string
              itemStyle: { color: string }
              data: ({ itemStyle: { color: string } } | null)[]
            },
            i: number,
          ) => {
            expect(series.name).toBe(option.legend.data[i])
            // ECharts uses the series-level color for its legend swatch.
            expect(series.itemStyle).toEqual({ color: palette[i] })
            for (const datum of series.data) {
              if (datum) expect(datum.itemStyle.color).toBe(series.itemStyle.color)
            }
          },
        )
        const millennials = option.series[2]
        expect(millennials.data[0].itemStyle).toEqual({ color: palette[2] })
        expect(millennials.data[1].itemStyle).toEqual({
          color: palette[2],
          opacity: 0.75,
          borderWidth: 2,
          borderColor: palette[2],
          borderType: "dashed",
        })
        expect(millennials.data[2]).toBeNull()
      } finally {
        wrapper.unmount()
      }
    },
  )

  it("renders an accessible data table with the chart's column headers", () => {
    const wrapper = mount(GenerationalWealthChart)
    expect(wrapper.text()).toContain("View data as table")
    const headers = wrapper.findAll("thead th").map((th) => th.text())
    expect(headers).toEqual([
      "Generation",
      "Birth years",
      "Age",
      "Median wealth (£)",
      "Year",
      "Basis",
    ])
  })

  it("has one tbody row per plotted bar (generation x age milestone)", () => {
    const wrapper = mount(GenerationalWealthChart)
    const bodyRows = wrapper.findAll("tbody tr")
    expect(bodyRows).toHaveLength(GEN_ROWS.length)
  })

  it("populates the table with VERBATIM per-row figures (correct cell mapping)", () => {
    const wrapper = mount(GenerationalWealthChart)
    const bodyRows = wrapper.findAll("tbody tr")
    const cells = (i: number) => bodyRows[i].findAll("td").map((td) => td.text())

    // Compute the wealth cell text the SAME way AccessibleDataTable does (en-GB
    // locale formatting) so the assertion is robust without running the suite.
    // Columns: Generation, Birth years, Age, Median wealth (£), Year, Basis
    expect(cells(0)).toEqual([
      "Baby Boomers",
      "1946-1964",
      "30",
      Number(68000).toLocaleString("en-GB"),
      "1994",
      "Estimate",
    ])
    expect(cells(1)).toEqual([
      "Baby Boomers",
      "1946-1964",
      "60",
      Number(395000).toLocaleString("en-GB"),
      "2024",
      "Estimate",
    ])
    expect(cells(2)).toEqual([
      "Millennials",
      "1981-1996",
      "40",
      Number(82000).toLocaleString("en-GB"),
      "2026",
      "Projection",
    ])
  })

  it("never presents a value outside the survey's years as a survey figure", () => {
    const committed = JSON.parse(
      readFileSync(resolve("public/data/generational-wealth.json"), "utf-8"),
    ).data
    mockRows = shallowRef(committed)
    const wrapper = mount(GenerationalWealthChart)
    const basisByYear = Object.fromEntries(
      wrapper.findAll("tbody tr").map((r) => {
        const cells = r.findAll("td").map((td) => td.text())
        return [cells[4], cells[5]]
      }),
    )
    expect(basisByYear).toEqual({
      1994: "Estimate",
      2004: "Estimate",
      2005: "Estimate",
      2014: "Survey years, not confirmed",
      2015: "Survey years, not confirmed",
      2016: "Survey years, not confirmed",
      2024: "Estimate",
      2025: "Projection",
      2026: "Projection",
    })
  })

  it("renders a year without thousands separators (calendar year, not a count)", () => {
    const wrapper = mount(GenerationalWealthChart)
    const firstRowCells = wrapper
      .findAll("tbody tr")[0]
      .findAll("td")
      .map((td) => td.text())
    // Year is column index 4; must be "1994", never "1,994".
    expect(firstRowCells[4]).toBe("1994")
  })

  it("renders a missing year_measured as '—', never the misleading year '0'", () => {
    // Number(null)/Number("") both coerce to 0; a naive Number() parse would
    // print the calendar year "0" for a missing source cell. We map nullish/
    // empty cells to NaN so AccessibleDataTable renders the "—" placeholder.
    // age/wealth stay present so the row is NOT dropped by the isNaN guard —
    // this isolates the missing-year path. Basis must not claim a kind.
    mockRows = shallowRef([
      {
        generation: "Gen X",
        birth_years: "1965-1980",
        age_milestone: 50,
        median_wealth_gbp: 210000,
        year_measured: null,
        projected: false,
      },
    ])
    const wrapper = mount(GenerationalWealthChart)
    const cells = wrapper
      .findAll("tbody tr")[0]
      .findAll("td")
      .map((td) => td.text())
    // Columns: Generation, Birth years, Age, Median wealth (£), Year, Basis
    expect(cells[4]).toBe("—")
    expect(cells[4]).not.toBe("0")
    // The rest of the row is unaffected and the basis is not guessed.
    expect(cells[0]).toBe("Gen X")
    expect(cells[2]).toBe("50")
    expect(cells[5]).toBe("Not known")
  })

  it("keeps the table caption honest about the source and projected caveat", () => {
    const wrapper = mount(GenerationalWealthChart)
    const caption = wrapper.find("table caption").text()
    expect(caption).toContain("Median total household wealth by generation")
    expect(caption).toContain("are estimates or projections. The Basis column marks them.")
    expect(caption).toContain("not confirmed")
    expect(caption).toContain("Resolution Foundation / ONS Wealth and Assets Survey")
  })

  it("carries the WAS accreditation-loss caveat wired via aria-describedby (so the /embed shell shows it)", () => {
    // WAS-derived charts MUST flag the June-2025 accreditation loss inline, not
    // only in article prose — the chrome-free /embed shell renders the component
    // alone (research/methodology/was-caveats.md; region CLAUDE.md).
    const wrapper = mount(GenerationalWealthChart)
    expect(wrapper.text()).toContain(
      "had its accredited official statistics status suspended in June 2025",
    )
    // The figures are not confirmed as survey figures, so their status is not claimed either.
    expect(wrapper.text()).toContain("cited for these figures but not confirmed as their source")
    expect(wrapper.text()).not.toContain("no longer accredited National Statistics")

    const describedById = wrapper.find('[role="img"]').attributes("aria-describedby")
    expect(describedById).toBeTruthy()
    const caveat = wrapper.find(`#${describedById}`)
    expect(caveat.exists()).toBe(true)
    expect(caveat.text()).toContain("accredited official statistics status")
  })
})
