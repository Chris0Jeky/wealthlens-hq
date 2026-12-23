import { describe, it, expect, vi, beforeEach } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { ref, shallowRef } from "vue"
import data from "../../../public/data/wealth-by-age.json"

/**
 * WealthByAgeChart: drawn from the committed dataset. The guard that matters is
 * the 65 and over row: its 2006 to 2008 figure is an upper limit and must never
 * appear without "at most", in any label, tooltip, table cell or accessible name.
 */

let mockRows: ReturnType<typeof shallowRef>

vi.mock("@/composables/useChartData", () => ({
  useChartData: () => ({ rows: mockRows, loading: ref(false), error: ref(null) }),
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
vi.mock("echarts/charts", () => ({ BarChart: {} }))
vi.mock("echarts/components", () => ({
  GridComponent: {},
  TooltipComponent: {},
  TitleComponent: {},
  LegendComponent: {},
  MarkLineComponent: {},
}))

import WealthByAgeChart from "@/components/WealthByAgeChart.vue"

interface Series {
  name: string
  data: ({ value: number; itemStyle?: { borderType?: string; decal?: object } } | null)[]
  label: { formatter: (p: { dataIndex: number }) => string }
}

interface Option {
  yAxis: { data: string[]; inverse: boolean }
  series: Series[]
  tooltip: { formatter: (p: { dataIndex: number }[]) => string }
}

async function mountAt(width: number) {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true })
  const wrapper = mount(WealthByAgeChart)
  await flushPromises()
  const option = wrapper.findComponent({ name: "VChart" }).props("option") as Option
  return { wrapper, option }
}

/** Every mention of the limit figure in `text` is worded as a limit. */
function expectAlwaysAtMost(text: string) {
  expect(text.match(/386(,000|k)/g)!.length).toBe(text.match(/at most £386(,000|k)/g)!.length)
}

describe("WealthByAgeChart", () => {
  beforeEach(() => {
    mockRows = shallowRef(data.data)
    // jsdom has no matchMedia; the chart asks it about reduced motion.
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    })
  })

  it("lists ages youngest at the top, with All ages last and set apart", async () => {
    const { option } = await mountAt(1280)
    expect(option.yAxis.inverse).toBe(true)
    expect(option.yAxis.data).toEqual([
      "16 to 24",
      "25 to 34",
      "35 to 44",
      "45 to 54",
      "55 to 64",
      "65 and over",
      "",
      "All ages",
    ])
    expect(option.series.map((s) => s.name)).toEqual([
      "July 2006 to June 2008",
      "April 2018 to March 2020",
    ])
    expect(option.series[0].data.map((d) => d?.value ?? null)).toEqual([
      16700,
      78300,
      208200,
      354000,
      506600,
      386000,
      null,
      252900,
    ])
    expect(option.series[1].data.map((d) => d?.value ?? null)).toEqual([
      22300,
      76800,
      198100,
      366600,
      556100,
      467700,
      null,
      302500,
    ])
  })

  it("hatches only the 65 and over earlier bar and words it as a limit", async () => {
    const { option } = await mountAt(1280)
    const [then, now] = option.series
    expect(then.data.map((d) => Boolean(d?.itemStyle?.decal))).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      false,
      false,
    ])
    expect(then.data[5]!.itemStyle!.borderType).toBe("dashed")
    expect(then.label.formatter({ dataIndex: 5 })).toBe("at most £386,000")
    expect(then.label.formatter({ dataIndex: 1 })).toBe("£78,300")
    expect(now.label.formatter({ dataIndex: 1 })).toBe("£76,800")
    expect(option.tooltip.formatter([{ dataIndex: 5 }])).toContain(
      "July 2006 to June 2008: at most £386,000<br/>April 2018 to March 2020: £467,700",
    )
    expect(option.tooltip.formatter([{ dataIndex: 6 }])).toBe("")
  })

  it("shortens the bar labels on a phone and keeps the limit worded", async () => {
    const { option } = await mountAt(390)
    expect(option.series[0].label.formatter({ dataIndex: 5 })).toBe("at most £386k")
    expect(option.series[1].label.formatter({ dataIndex: 1 })).toBe("£77k")
  })

  it("never shows the limit figure bare in the accessible name or the table", async () => {
    const { wrapper } = await mountAt(1280)
    const label = wrapper.find('[role="img"]').attributes("aria-label")!
    expect(label).toContain(
      "65 and over: at most £386,000 in 2006 to 2008, £467,700 in 2018 to 2020.",
    )
    expectAlwaysAtMost(label)
    const table = wrapper.find("table").text()
    expect(table).toContain("No usable median (at most £300,200)")
    expectAlwaysAtMost(table)
    expect(table).not.toContain("702,300")
  })

  it("carries the accreditation and pension correction notes", async () => {
    const { wrapper } = await mountAt(1280)
    expect(wrapper.find('[role="img"]').attributes("aria-describedby")).toBe("wealth-by-age-notes")
    const notes = wrapper.find("#wealth-by-age-notes").text().replace(/\s+/g, " ")
    expect(notes).toContain("suspended in June 2025, for April 2020 to March 2022 and later")
    expect(notes).toContain("3 December 2026")
  })
})
