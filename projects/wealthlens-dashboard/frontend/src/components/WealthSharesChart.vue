<script setup lang="ts">
/**
 * WealthSharesChart — Interactive line chart showing top 1% and top 10%
 * wealth share in the UK over time.
 *
 * Data source: World Inequality Database (wid.world)
 * Columns: year, percentile, value
 * Percentile filters: p99p100 (top 1%), p90p100 (top 10%)
 *
 * Units: WID stores wealth shares as fractions of 1 (e.g. 0.57 = 57%). The
 * chart axis, tooltip, aria-label and data table all present percent, so the
 * fraction is converted to percent at the display boundary (seriesFor). The
 * stored value remains the raw fraction (single source of truth).
 *
 * Accessibility: WCAG AA high-contrast colors, aria-label, keyboard tooltip,
 * and an AccessibleDataTable fallback (WCAG 1.1.1 non-text content).
 */
import { computed, ref } from "vue"
import { use } from "echarts/core"
import { CanvasRenderer } from "echarts/renderers"
import { LineChart } from "echarts/charts"
import {
  GridComponent,
  TooltipComponent,
  TitleComponent,
  LegendComponent,
} from "echarts/components"
import VChart from "vue-echarts"
import { useResponsiveChartOption } from "@/composables/useResponsiveChartOption"
import { useChartTheme } from "@/composables/useChartTheme"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"
import { useChartData } from "@/composables/useChartData"
import { LOAD_ERROR_HINT } from "@/constants/loadErrorHint"
import type { DatasetRow } from "@/stores/data"
import type { EChartsExportable } from "@/composables/useChartExport"
import {
  calendarYears,
  escapeHtml,
  gapAwareSeries,
  safeMinMax,
  toNumberOrNaN,
  warnIfSignificantDataLoss,
} from "@/utils/chart"
import { COLOR_TOP_10, COLOR_TOP_1 } from "@/config/chartColors"

const responsive = useResponsiveChartOption()
const { colors, axisStyle, markColor } = useChartTheme()

// Register only the ECharts modules we need (tree-shaking)
use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, TitleComponent, LegendComponent])

const props = withDefaults(defineProps<{ range?: string }>(), { range: "All" })
const { rows, loading, error } = useChartData("wealth-shares", () => props.range)
const chart = ref<EChartsExportable | null>(null)

defineExpose({ chart })

/**
 * Respect prefers-reduced-motion (WCAG 2.3.3).
 * Disables ECharts smooth lines and animations when the user has
 * requested reduced motion in their OS settings.
 */
const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Extract sorted year+value pairs for a given percentile key. */
function seriesFor(percentile: string): { years: number[]; values: number[] } {
  const matched = rows.value.filter((r) => r.percentile === percentile)
  const mapped = matched.map((r) => ({
    year: toNumberOrNaN(r.year),
    // WID shares are fractions of 1 (0.57); convert to percent for display so
    // the axis/tooltip/aria-label/table all read e.g. 57%, not 0.57%.
    value: toNumberOrNaN(r.value) * 100,
  }))
  const filtered = mapped
    .filter((r) => !isNaN(r.year) && !isNaN(r.value))
    .sort((a, b) => a.year - b.year)

  warnIfSignificantDataLoss(`wealth-shares[${percentile}]`, mapped.length, filtered.length)

  return {
    years: filtered.map((r) => r.year),
    values: filtered.map((r) => r.value),
  }
}

// Series colours come from the shared single source of truth so the toolbar
// legend (chartArticles.ts) and the guard test cannot drift from these lines.
// COLOR_TOP_10 = #1a56db (blue, top 10%), COLOR_TOP_1 = #dc2626 (red, top 1%).

/** Pre-computed series data for top 1% and top 10%. */
const top1Data = computed(() => seriesFor("p99p100"))
const top10Data = computed(() => seriesFor("p90p100"))

/** True when the API returned actual data to display. */
const hasData = computed(() => top1Data.value.years.length > 0 || top10Data.value.years.length > 0)

/** Year range across all series, with empty-array guards. */
const yearRange = computed(() => {
  const years = [...top1Data.value.years, ...top10Data.value.years]
  return safeMinMax(years)
})

/** Safe min/max for top 10% series values. */
const top10Range = computed(() => safeMinMax(top10Data.value.values))

/** Safe min/max for top 1% series values. */
const top1Range = computed(() => safeMinMax(top1Data.value.values))

/** Column headers for the accessible data-table fallback. */
const tableColumns = ["Year", "Top 1% share", "Top 10% share"]

/**
 * One row per year for the AccessibleDataTable fallback (WCAG 1.1.1).
 * Mirrors exactly what the chart plots: percent shares (already converted in
 * seriesFor), formatted to one decimal place. A year present in only one
 * series leaves the other cell null, which the table renders as a dash placeholder.
 */
const tableRows = computed<DatasetRow[]>(() => {
  const byYear = new Map<number, DatasetRow>()
  const fmt = (v: number): string => `${v.toFixed(1)}%`
  const add = (
    series: { years: number[]; values: number[] },
    key: "Top 1% share" | "Top 10% share",
  ): void => {
    series.years.forEach((year, i) => {
      const row = byYear.get(year) ?? {
        Year: year,
        "Top 1% share": null,
        "Top 10% share": null,
      }
      row[key] = fmt(series.values[i])
      byYear.set(year, row)
    })
  }
  add(top1Data.value, "Top 1% share")
  add(top10Data.value, "Top 10% share")
  return [...byYear.values()].sort((a, b) => (a.Year as number) - (b.Year as number))
})

const option = computed(() => {
  const top1 = top1Data.value
  const top10 = top10Data.value

  // Put every calendar year from the first to the last on the axis, with null for
  // a year that has no data. ECharts category series read their data BY INDEX, so
  // a year missing from one series must not shift every later point, and a gap
  // (1915-1918, 1942-1945) must read as a gap, not as a line between neighbours.
  // The first points (1820, 1850, 1880) are thirty years apart and now look it.
  const years = calendarYears([...top10.years, ...top1.years])
  const top10Values = gapAwareSeries(
    years,
    new Map(top10.years.map((y, i) => [y, top10.values[i]])),
  )
  const top1Values = gapAwareSeries(years, new Map(top1.years.map((y, i) => [y, top1.values[i]])))

  return {
    animation: !prefersReducedMotion,
    textStyle: { color: colors.value.text },
    title: {
      text: "UK Wealth Concentration Over Time",
      left: "center",
      textStyle: {
        fontSize: 16,
        fontWeight: "bold",
        color: colors.value.heading,
      },
    },
    tooltip: {
      trigger: "axis" as const,
      axisPointer: { type: "cross" as const },
      formatter: (
        params: Array<{ seriesName: string; value: number | null; axisValue: string }>,
      ) => {
        if (!Array.isArray(params) || params.length === 0) return ""
        let html = `<strong>${escapeHtml(String(params[0].axisValue))}</strong><br/>`
        let any = false
        for (const p of params) {
          // A year with no data has a null value (or a dot item holding the value).
          const raw = p.value
          const value = typeof raw === "number" ? raw : null
          if (value === null) continue
          any = true
          html += `${escapeHtml(String(p.seriesName))}: ${escapeHtml(value.toFixed(1))}%<br/>`
        }
        return any ? html : `${html}No data for this year<br/>`
      },
    },
    legend: {
      inactiveColor: colors.value.muted,
      bottom: 0,
      data: ["Top 10%", "Top 1%"],
      textStyle: { color: colors.value.text },
    },
    grid: {
      left: "3%",
      right: "4%",
      bottom: "12%",
      top: "15%",
      containLabel: true,
    },
    xAxis: {
      ...axisStyle.value,
      type: "category" as const,
      data: years,
      name: "Year",
      nameLocation: "middle" as const,
      nameGap: 30,
      axisLabel: {
        color: colors.value.text,
        rotate: years.length > 30 ? 45 : 0,
      },
    },
    yAxis: {
      ...axisStyle.value,
      type: "value" as const,
      name: "Share of wealth (%)",
      nameLocation: "middle" as const,
      nameGap: 50,
      axisLabel: {
        color: colors.value.text,
        formatter: "{value}%",
      },
    },
    series: [
      {
        name: "Top 10%",
        type: "line" as const,
        data: top10Values,
        smooth: false,
        connectNulls: false,
        lineStyle: { width: 2.5, color: markColor(COLOR_TOP_10) },
        itemStyle: { color: markColor(COLOR_TOP_10) },
        // Dots only for points with no neighbour (see gapAwareSeries). Without the second line
        // ECharts leaves out dots whose year has no label: 1850 and 1880 were missing.
        symbol: "none",
        showAllSymbol: true,
      },
      {
        name: "Top 1%",
        type: "line" as const,
        data: top1Values,
        smooth: false,
        connectNulls: false,
        lineStyle: { width: 2.5, color: markColor(COLOR_TOP_1) },
        itemStyle: { color: markColor(COLOR_TOP_1) },
        symbol: "none",
        showAllSymbol: true,
      },
    ],
  }
})
</script>

<template>
  <!-- Loading state -->
  <div
    v-if="loading"
    class="flex items-center justify-center py-20"
    role="status"
    aria-live="polite"
  >
    <p class="text-[var(--wl-ink-muted)] text-lg">Loading chart data...</p>
  </div>

  <!-- Error state -->
  <div v-else-if="error" class="py-10 text-center" role="alert">
    <p class="text-[var(--wl-red)] font-medium">{{ error }}</p>
    <p class="text-[var(--wl-ink-muted)] text-sm mt-2">
      {{ LOAD_ERROR_HINT }}
    </p>
  </div>

  <!-- No data state -->
  <div v-else-if="!hasData" class="py-10 text-center" role="status">
    <p class="text-[var(--wl-ink-muted)] text-lg">No data available for this chart.</p>
  </div>

  <!-- Chart -->
  <div v-else>
    <div
      role="img"
      :aria-label="`Line chart showing UK wealth concentration from ${yearRange.min} to ${yearRange.max}. The top 10 percent held between ${Math.round(top10Range.min)}% and ${Math.round(top10Range.max)}% of total wealth. The top 1 percent held between ${Math.round(top1Range.min)}% and ${Math.round(top1Range.max)}% of total wealth.`"
      class="w-full"
    >
      <VChart
        ref="chart"
        class="w-full"
        style="height: 480px"
        :option="responsive(option)"
        autoresize
      />
    </div>

    <!-- Source citation — visible text, not just tooltip (WCAG AA) -->
    <p class="text-sm text-[var(--wl-ink-muted)] mt-4 text-center">
      Source:
      <a
        href="https://wid.world"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        World Inequality Database (wid.world)<span class="sr-only"> (opens in new tab)</span></a
      >, accessed 2026-12-22
    </p>

    <!-- Accessible data-table fallback (WCAG 1.1.1 non-text content). -->
    <AccessibleDataTable
      :rows="tableRows"
      :columns="tableColumns"
      caption="UK net personal wealth shares by year: top 1% and top 10% (equal-split adults). Source: World Inequality Database (wid.world), CC-BY 4.0."
    />
  </div>
</template>
