import { describe, it, expect, vi, beforeEach } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { ref, shallowRef } from "vue"

let mockRows: ReturnType<typeof shallowRef>
vi.mock("@/composables/useChartData", () => ({
  useChartData: () => ({ rows: mockRows, loading: ref(false), error: ref(null) }),
}))
vi.mock("@/stores/data", () => ({
  useDataStore: () => ({ fetchMetadata: vi.fn().mockResolvedValue({}) }),
}))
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

import WealthSharesChart from "@/components/WealthSharesChart.vue"

type Point = number | null | { value: number; symbol: string; symbolSize: number }
interface Opt {
  xAxis: { data: number[] }
  series: Array<{
    name: string
    data: Point[]
    smooth: boolean
    connectNulls: boolean
    symbol: string
  }>
  tooltip: { formatter: (p: unknown) => string }
}

function row(year: number, percentile: string, value: number) {
  return { year, percentile, variable: `shweal_${percentile}_992_j`, value }
}

function optionOf(rows: unknown[]): Opt {
  mockRows = shallowRef(rows)
  const wrapper = mount(WealthSharesChart)
  return wrapper.findComponent({ name: "VChart" }).props("option") as unknown as Opt
}

describe("WealthSharesChart calendar axis", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    )
  })

  // 1820 and 1830 are decennial, 1914 to 1919 is continuous but 1915-1918 is missing
  // for the top 10% only, and 1850 stands alone.
  const rows = [
    row(1820, "p90p100", 0.9),
    row(1830, "p90p100", 0.91),
    row(1850, "p90p100", 0.92),
    row(1914, "p90p100", 0.88),
    row(1919, "p90p100", 0.85),
    row(1920, "p90p100", 0.84),
    row(1820, "p99p100", 0.6),
    row(1850, "p99p100", 0.62),
  ]

  it("puts every calendar year on the axis, so a decade is ten years wide", () => {
    const o = optionOf(rows)
    expect(o.xAxis.data[0]).toBe(1820)
    expect(o.xAxis.data.at(-1)).toBe(1920)
    expect(o.xAxis.data).toHaveLength(101)
    expect(o.xAxis.data.indexOf(1830) - o.xAxis.data.indexOf(1820)).toBe(10)
  })

  it("uses null for years without data and never connects across a gap", () => {
    const o = optionOf(rows)
    const top10 = o.series.find((s) => s.name === "Top 10%")!
    const at = (y: number) => top10.data[o.xAxis.data.indexOf(y)]
    expect(at(1916)).toBeNull()
    expect(at(1850)).toMatchObject({ value: 92 })
    expect(top10.connectNulls).toBe(false)
    expect(top10.smooth).toBe(false)
  })

  it("draws a dot for a point with no neighbour and none for points on a line", () => {
    const o = optionOf(rows)
    const top10 = o.series.find((s) => s.name === "Top 10%")!
    const at = (y: number) => top10.data[o.xAxis.data.indexOf(y)]
    expect(at(1820)).toMatchObject({ symbol: "circle" })
    expect(at(1850)).toMatchObject({ symbol: "circle" })
    expect(at(1914)).toMatchObject({ symbol: "circle" }) // 1913 and 1915 are empty
    expect(at(1919)).toBe(85) // 1919 and 1920 are neighbours: plain line point
    expect(top10.symbol).toBe("none")
  })

  it("keeps the data table to years that have data", () => {
    mockRows = shallowRef(rows)
    const wrapper = mount(WealthSharesChart)
    // 1820, 1830, 1850, 1914, 1919, 1920
    expect(wrapper.findAll("tbody tr")).toHaveLength(6)
  })

  it("narrows with the range filter: the axis starts at the first year in range", () => {
    const o = optionOf(rows.filter((r) => r.year >= 1914))
    expect(o.xAxis.data[0]).toBe(1914)
    expect(o.xAxis.data).toHaveLength(7)
  })

  it("tooltip skips series without a value that year instead of printing null", () => {
    const o = optionOf(rows)
    const html = o.tooltip.formatter([
      { seriesName: "Top 10%", value: 88, axisValue: "1914" },
      { seriesName: "Top 1%", value: null, axisValue: "1914" },
    ])
    expect(html).toContain("Top 10%: 88.0%")
    expect(html).not.toContain("null")
    expect(html).not.toContain("Top 1%")
    expect(
      o.tooltip.formatter([{ seriesName: "Top 1%", value: null, axisValue: "1916" }]),
    ).toContain("No data for this year")
  })
})
