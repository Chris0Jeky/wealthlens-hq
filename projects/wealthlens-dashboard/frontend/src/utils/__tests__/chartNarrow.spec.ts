import { describe, expect, it } from "vitest"
import { init, use } from "echarts/core"
import { SVGRenderer } from "echarts/renderers"
import { LineChart } from "echarts/charts"
import { GridComponent, LegendComponent, TitleComponent } from "echarts/components"
import {
  NARROW_MIN_FONT,
  narrowChartOption,
  wideChartOption,
  wrapAxisName,
} from "@/utils/chartNarrow"

const base = () => ({
  title: { text: "A very long chart title that does not fit a phone", left: "center" },
  tooltip: { trigger: "axis", formatter: () => "x" },
  legend: { bottom: 0, data: ["Bank Rate", "CPI Inflation"], textStyle: { fontSize: 10 } },
  grid: { left: "3%", right: "4%", bottom: "12%", top: "15%", containLabel: true },
  xAxis: { type: "category", data: ["2000", "2001"], name: "Year", nameGap: 30 },
  yAxis: { type: "value", name: "Rate (%)", nameLocation: "middle", nameGap: 40 },
  series: [{ type: "line", name: "Bank Rate", data: [1, 2] }],
})

describe("narrowChartOption", () => {
  it("hides the in-canvas title by default", () => {
    const out = narrowChartOption(base(), { width: 390 })
    expect((out.title as { show?: boolean }).show).toBe(false)
  })

  it("keeps and wraps the title when asked", () => {
    const out = narrowChartOption(base(), { width: 390, keepTitle: true })
    const t = out.title as unknown as {
      show?: boolean
      textStyle: { width: number; overflow: string }
    }
    expect(t.show).toBeUndefined()
    expect(t.textStyle.overflow).toBe("break")
    expect(t.textStyle.width).toBeLessThanOrEqual(390)
  })

  it("drops category-axis names and moves the value-axis name to the top", () => {
    const out = narrowChartOption(base(), { width: 390 }) as unknown as {
      xAxis: Record<string, unknown>
      yAxis: { nameLocation: string; nameTextStyle: { align: string } }
    }
    expect(out.xAxis.name).toBeUndefined()
    expect(out.yAxis.nameLocation).toBe("end")
    expect(out.yAxis.nameTextStyle.align).toBe("left")
  })

  it("keeps a value x-axis name under the plot and reserves room for it", () => {
    const o = base() as Record<string, unknown>
    o.xAxis = { type: "value", name: "Rate (%)" }
    o.yAxis = { type: "category", data: ["A"] }
    const out = narrowChartOption(o, { width: 390 }) as unknown as {
      xAxis: { name: string; nameLocation: string }
      grid: { bottom: number }
    }
    expect(out.xAxis.name).toBe("Rate (%)")
    expect(out.xAxis.nameLocation).toBe("middle")
    expect(out.grid.bottom).toBeGreaterThan(60)
  })

  it("staggers the second value-axis name so two names do not collide", () => {
    const o = base() as Record<string, unknown>
    o.yAxis = [
      { type: "value", name: "Share of total gains (%)" },
      { type: "value", name: "Cumulative from top (%)", position: "right" },
    ]
    const out = narrowChartOption(o, { width: 390 }) as unknown as {
      yAxis: { nameTextStyle: { align: string; padding?: number[] } }[]
    }
    expect(out.yAxis[0].nameTextStyle.padding).toBeUndefined()
    expect(out.yAxis[1].nameTextStyle.align).toBe("right")
    expect(out.yAxis[1].nameTextStyle.padding).toEqual([0, 0, 20, 0])
  })

  it("truncates long category labels on the vertical axis", () => {
    const o = base() as Record<string, unknown>
    o.xAxis = { type: "value" }
    o.yAxis = { type: "category", data: ["Kensington and Chelsea"] }
    const out = narrowChartOption(o, { width: 390 }) as unknown as {
      yAxis: { axisLabel: { width: number; overflow: string } }
    }
    expect(out.yAxis.axisLabel.overflow).toBe("truncate")
    expect(out.yAxis.axisLabel.width).toBeLessThan(150)
  })

  it("replaces desktop percentages with pixel margins and room for a reference label", () => {
    const o = base() as Record<string, unknown>
    o.series = [{ type: "bar", data: [1], markLine: { data: [] } }]
    const out = narrowChartOption(o, { width: 390 }) as unknown as {
      grid: { left: number; right: number; top: number; bottom: number; containLabel: boolean }
    }
    expect(out.grid.left).toBeLessThan(10)
    expect(out.grid.containLabel).toBe(true)
    expect(out.grid.top).toBeGreaterThanOrEqual(58)
    expect(out.grid.bottom).toBeGreaterThanOrEqual(36)
  })

  it("raises small fonts to the floor and leaves larger ones alone", () => {
    const o = base() as Record<string, unknown>
    ;(o.xAxis as Record<string, unknown>).axisLabel = { fontSize: 11 }
    ;(o.yAxis as Record<string, unknown>).axisLabel = { fontSize: 14 }
    const out = narrowChartOption(o, { width: 390 }) as unknown as {
      xAxis: { axisLabel: { fontSize: number } }
      yAxis: { axisLabel: { fontSize: number } }
      legend: { textStyle: { fontSize: number } }
    }
    expect(out.xAxis.axisLabel.fontSize).toBe(NARROW_MIN_FONT)
    expect(out.yAxis.axisLabel.fontSize).toBe(14)
    expect(out.legend.textStyle.fontSize).toBe(NARROW_MIN_FONT)
  })

  it("confines the tooltip and keeps its formatter", () => {
    const o = base()
    const out = narrowChartOption(o, { width: 390 }) as unknown as {
      tooltip: { confine: boolean; formatter: unknown; extraCssText: string }
    }
    expect(out.tooltip.confine).toBe(true)
    expect(out.tooltip.formatter).toBe(o.tooltip.formatter)
    expect(out.tooltip.extraCssText).toContain("max-width:358px")
  })

  it("never alters series data and does not mutate the input", () => {
    const o = base()
    const before = JSON.stringify(o)
    const out = narrowChartOption(o, { width: 390 })
    expect(out.series[0].data).toBe(o.series[0].data)
    expect(JSON.stringify(o)).toBe(before)
  })
})

describe("wideChartOption", () => {
  it("only moves axis names: title, grid and fonts stay as built", () => {
    const o = base()
    const out = wideChartOption(o) as unknown as {
      title: unknown
      grid: unknown
      legend: unknown
      xAxis: Record<string, unknown>
      yAxis: { nameLocation: string }
    }
    expect(out.title).toBe(o.title)
    expect(out.grid).toBe(o.grid)
    expect((out.legend as { bottom: number; data: string[] }).data).toBe(o.legend.data)
    expect((out.legend as { bottom: number }).bottom).toBe(0)
    expect(out.xAxis.name).toBeUndefined()
    expect(out.yAxis.nameLocation).toBe("end")
  })

  it("leaves a value x-axis name where it is", () => {
    const o = base() as Record<string, unknown>
    o.xAxis = { type: "value", name: "Rate (%)", nameGap: 30 }
    const out = wideChartOption(o) as unknown as { xAxis: unknown }
    expect(out.xAxis).toBe(o.xAxis)
  })
})

describe("legend across the breakpoint", () => {
  const legendOption = () => ({
    legend: { bottom: 0, data: ["Top 10%", "Top 1%"] },
    xAxis: { type: "category", data: ["a", "b"] },
    yAxis: { type: "value" },
    series: [
      { type: "line", name: "Top 10%", data: [1, 2] },
      { type: "line", name: "Top 1%", data: [2, 3] },
    ],
  })

  it("narrow and wide layouts carry the same legend keys, so vue-echarts merges instead of replacing", () => {
    const narrow = narrowChartOption(legendOption(), { width: 390 }).legend
    const wide = wideChartOption(legendOption()).legend
    expect(Object.keys(wide).sort()).toEqual(Object.keys(narrow).sort())
  })

  it("keeps a hidden series hidden when the layout switches (real ECharts instance)", () => {
    use([SVGRenderer, LineChart, GridComponent, LegendComponent, TitleComponent])
    const chart = init(null, null, { renderer: "svg", ssr: true, width: 390, height: 480 })
    chart.setOption(narrowChartOption(legendOption(), { width: 390 }))
    chart.dispatchAction({ type: "legendUnSelect", name: "Top 1%" })
    // Same merge vue-echarts plans when the keys line up.
    chart.setOption(wideChartOption(legendOption()), { notMerge: false })
    const legend = (chart.getOption().legend as Array<{ selected: Record<string, boolean> }>)[0]
    expect(legend.selected["Top 1%"]).toBe(false)
    expect(legend.selected["Top 10%"]).not.toBe(false)
    chart.dispose()
  })
})

describe("wrapAxisName", () => {
  const name = "Child poverty rate after housing costs (%)"
  it("leaves a name that fits on one line", () => {
    expect(wrapAxisName(name, 390)).toBe(name)
  })

  it("breaks a long name at spaces on a 320px phone and loses no words", () => {
    const wrapped = wrapAxisName(name, 320)
    expect(wrapped).toContain("\n")
    expect(wrapped.replace(/\n/g, " ")).toBe(name)
    for (const line of wrapped.split("\n")) expect(line.length).toBeLessThanOrEqual(32)
  })

  it("reserves a bottom margin for each extra line and a right margin for the end tick", () => {
    const o = {
      xAxis: { type: "value", name },
      yAxis: { type: "category", data: ["A"] },
      grid: { left: "3%" },
      series: [],
    }
    const at390 = narrowChartOption(o, { width: 390 }) as unknown as {
      grid: { bottom: number; right: number }
    }
    const at320 = narrowChartOption(o, { width: 320 }) as unknown as {
      grid: { bottom: number; right: number }
    }
    expect(at320.grid.bottom).toBeGreaterThan(at390.grid.bottom)
    expect(at390.grid.right).toBeGreaterThanOrEqual(24)
  })
})
