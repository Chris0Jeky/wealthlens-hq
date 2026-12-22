<script setup lang="ts">
/**
 * WageStagChart — Line chart of UK median weekly pay in 2024 prices since 2000.
 *
 * Displays:
 * - Solid line: ONS ASHE median gross weekly pay, all employees, UK, converted
 *   to 2024 prices with ONS CPI D7BT (the conversion is ours, not an ONS series)
 * - Dashed line: an ASSUMED path of 1.5% a year growth from 2008, drawn only as
 *   a labelled illustration (not a forecast, not an ONS figure)
 * - Shaded area between the assumed path and actual pay
 * - Mark point: 2008
 * - Annotation: the 2024-prices gap to the assumed path, in pounds per week
 *
 * Data source: ONS Annual Survey of Hours and Earnings (ASHE), Table 1.1a, and CPI D7BT
 * Accessibility: WCAG AA high-contrast colors, aria-label, keyboard tooltip.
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
  MarkPointComponent,
  MarkLineComponent,
} from "echarts/components"
import VChart from "vue-echarts"
import { useResponsiveChartOption } from "@/composables/useResponsiveChartOption"
import { useChartTheme } from "@/composables/useChartTheme"
import { useChartData } from "@/composables/useChartData"
import { escapeHtml, toNumberOrNaN } from "@/utils/chart"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"
import type { EChartsExportable } from "@/composables/useChartExport"

const responsive = useResponsiveChartOption()
const { colors, axisStyle, markColor } = useChartTheme()

// Template ref exposed so the Export button (ChartView) can reach the ECharts instance.
const chart = ref<EChartsExportable | null>(null)
defineExpose({ chart })

// Register only the ECharts modules we need (tree-shaking)
use([
  CanvasRenderer,
  LineChart,
  GridComponent,
  TooltipComponent,
  TitleComponent,
  LegendComponent,
  MarkPointComponent,
  MarkLineComponent,
])

const { rows, loading, error } = useChartData("wage-stagnation")

/**
 * Respect prefers-reduced-motion (WCAG 2.3.3).
 * Disables ECharts smooth lines and animations when the user has
 * requested reduced motion in their OS settings.
 */
const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

// WCAG AA high-contrast colors against white background
// #1a56db (blue) contrast ratio ~6.2:1 — actual earnings line
// #dc2626 (red)  contrast ratio ~4.8:1 — counterfactual line
// rgba(220,38,38,0.08) — shaded area below counterfactual line (subtle)
const COLOR_ACTUAL = "#1a56db"
const COLOR_COUNTERFACTUAL = "#dc2626"
const COLOR_GAP_FILL = "rgba(220, 38, 38, 0.08)"

/** Start year of the assumed-growth illustration. */
const PEAK_YEAR = 2008
const ANNUAL_GROWTH = 0.015

/** Sorted actual data from the store. */
const actualData = computed(() => {
  // toNumberOrNaN: treat nullish/blank/non-finite cells as NaN. Number(null),
  // Number(undefined), Number("") and Number("   ") all coerce to 0, which would
  // slip past an isNaN guard and fabricate a £0 wage for a missing data point.
  // Mapping those cases to NaN first means the downstream isNaN filter drops the
  // row instead. A genuine 0 (or "0") still parses to 0 and is kept.
  return rows.value
    .map((r) => ({
      year: toNumberOrNaN(r.year),
      value: toNumberOrNaN(r.real_weekly),
      nominal: toNumberOrNaN(r.nominal_weekly),
    }))
    .filter((r) => !isNaN(r.year) && !isNaN(r.value))
    .sort((a, b) => a.year - b.year)
})

/** Whether valid data is available. */
const hasData = computed(() => actualData.value.length > 0)

/** All years for the x-axis. */
const years = computed(() => actualData.value.map((d) => d.year))

/** The 2008 value the assumed 1.5% path starts from (0 when 2008 is absent). */
const peakValue = computed(() => actualData.value.find((d) => d.year === PEAK_YEAR)?.value ?? 0)

/** Actual values aligned with years. */
const actualValues = computed(() => actualData.value.map((d) => d.value))

/**
 * Counterfactual series: 1.5% annual growth (observed 2000-2008 real wage CAGR) from the 2008 peak.
 * Null for years before 2008 (so ECharts doesn't draw a line there).
 */
const counterfactualValues = computed(() => {
  return years.value.map((year) => {
    if (year < PEAK_YEAR) return null
    const elapsed = year - PEAK_YEAR
    return Math.round(peakValue.value * Math.pow(1 + ANNUAL_GROWTH, elapsed))
  })
})

/** Difference between counterfactual and actual, used to shade only the gap. */
const gapValues = computed(() => {
  return counterfactualValues.value.map((counterfactual, index) => {
    if (counterfactual == null) return null
    return Math.max(0, counterfactual - actualValues.value[index])
  })
})

/** The gap in pounds per week between the assumed path and actual pay in the latest year. */
const weeklyGap = computed(() => {
  const data = actualData.value
  if (data.length === 0) return 0
  const latest = data[data.length - 1]
  const assumedLatest = Math.round(
    peakValue.value * Math.pow(1 + ANNUAL_GROWTH, latest.year - PEAK_YEAR),
  )
  return Math.round(assumedLatest - latest.value)
})

/** Latest actual value for aria-label. */
const latestValue = computed(() => {
  const data = actualData.value
  return data.length > 0 ? data[data.length - 1].value : 0
})

/** Latest year. */
const latestYear = computed(() => {
  const data = actualData.value
  return data.length > 0 ? data[data.length - 1].year : 2024
})

/**
 * Accessible data-table fallback (WCAG 1.1.1). Mirrors the solid
 * "actual earnings" series the chart plots (2024 prices) using the same
 * already-loaded, filtered, year-sorted figures (`actualData`), plus the ONS
 * nominal median it was converted from. The assumed-path and gap series are
 * illustration, not source data, so the table leaves them out.
 */
const tableColumns = [
  "Year",
  "Median weekly pay, 2024 prices (£)",
  "Median weekly pay, nominal (£)",
]
const tableNumericColumns = ["Median weekly pay, 2024 prices (£)", "Median weekly pay, nominal (£)"]
// `actualData` already coerces blank/nullish cells to NaN and drops them (see
// `toNumberOrNaN` + the isNaN filter), so every `d.value` here is a finite, verbatim
// ONS figure — a missing pay value is dropped, not rendered as a fabricated £0.
// Let TypeScript infer the exact `{ Year: number; "Real weekly pay (£)": number }`
// row shape (assignable to AccessibleDataTable's DatasetRow[]) rather than
// widening to Record<string, string | number>[].
const tableRows = computed(() =>
  actualData.value.map((d) => ({
    Year: d.year,
    "Median weekly pay, 2024 prices (£)": d.value,
    "Median weekly pay, nominal (£)": isNaN(d.nominal) ? "not available" : d.nominal,
  })),
)

const option = computed(() => {
  return {
    animation: !prefersReducedMotion,
    textStyle: { color: colors.value.text },
    title: {
      text: "UK median weekly pay since 2000",
      subtext: "ONS ASHE, all employees, 2024 prices (WealthLens CPI conversion)",
      left: "center",
      textStyle: {
        fontSize: 16,
        fontWeight: "bold",
        color: colors.value.heading,
      },
      subtextStyle: {
        fontSize: 12,
        color: colors.value.muted,
      },
    },
    tooltip: {
      trigger: "axis" as const,
      axisPointer: { type: "cross" as const },
      formatter: (
        params: Array<{
          seriesName: string
          value: number | null
          axisValue: string
        }>,
      ) => {
        if (!Array.isArray(params) || params.length === 0) return ""
        let html = `<strong>${escapeHtml(String(params[0].axisValue))}</strong><br/>`
        for (const p of params) {
          if (p.value == null) continue
          const val = `£${p.value}`
          html += `${escapeHtml(String(p.seriesName))}: ${escapeHtml(val)}/week<br/>`
        }
        return html
      },
    },
    legend: {
      inactiveColor: colors.value.muted,
      bottom: 0,
      data: ["Actual earnings", "Assumed 1.5% a year from 2008"],
      textStyle: { color: colors.value.text },
    },
    grid: {
      left: "3%",
      right: "4%",
      bottom: "12%",
      top: "18%",
      containLabel: true,
    },
    xAxis: {
      ...axisStyle.value,
      type: "category" as const,
      data: years.value,
      name: "Year",
      nameLocation: "middle" as const,
      nameGap: 30,
      axisLabel: {
        color: colors.value.text,
      },
    },
    yAxis: {
      ...axisStyle.value,
      type: "value" as const,
      name: "£ per week",
      nameLocation: "middle" as const,
      nameGap: 50,
      min: 440,
      axisLabel: {
        color: colors.value.text,
        formatter: "£{value}",
      },
    },
    series: [
      {
        name: "Actual earnings",
        type: "line" as const,
        stack: "lost-wage-gap",
        data: actualValues.value,
        smooth: !prefersReducedMotion,
        lineStyle: { width: 3, color: markColor(COLOR_ACTUAL) },
        itemStyle: { color: markColor(COLOR_ACTUAL) },
        symbol: "circle",
        symbolSize: 4,
        markPoint: {
          data: [
            {
              name: "2008",
              coord: [years.value.indexOf(PEAK_YEAR), peakValue.value],
              symbol: "circle",
              symbolSize: 10,
              itemStyle: { color: markColor(COLOR_ACTUAL) },
              label: {
                show: true,
                formatter: "2008",
                position: "top",
                distance: 6,
                color: colors.value.text,
                fontSize: 11,
              },
            },
          ],
        },
        areaStyle: undefined,
      },
      {
        name: "Gap to assumed path",
        type: "line" as const,
        stack: "lost-wage-gap",
        data: gapValues.value,
        smooth: !prefersReducedMotion,
        lineStyle: { opacity: 0 },
        itemStyle: { opacity: 0 },
        symbol: "none",
        areaStyle: {
          color: COLOR_GAP_FILL,
        },
        silent: true,
        tooltip: { show: false },
        z: -1,
      },
      {
        name: "Assumed 1.5% a year from 2008",
        type: "line" as const,
        data: counterfactualValues.value,
        smooth: !prefersReducedMotion,
        lineStyle: {
          width: 2,
          color: markColor(COLOR_COUNTERFACTUAL),
          type: "dashed" as const,
        },
        itemStyle: { color: markColor(COLOR_COUNTERFACTUAL) },
        symbol: "none",
        z: 1,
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
      Make sure the backend API is running on port 8000.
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
      :aria-label="`Line chart showing UK median gross weekly pay in 2024 prices from 2000 to ${latestYear}. In 2008 it was £${peakValue} a week. In ${latestYear} it was £${latestValue} a week. A dashed line shows an assumed 1.5% a year growth path from 2008, which is an illustration and not a forecast; ${latestYear} pay was £${weeklyGap} a week below that path.`"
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

    <!-- Accessible data-table fallback (WCAG 1.1.1 non-text content). -->
    <AccessibleDataTable
      :rows="tableRows"
      :columns="tableColumns"
      :numeric-columns="tableNumericColumns"
      caption="UK median gross weekly pay, all employees, by year (£), nominal and in 2024 prices. The 2024-prices column is a WealthLens conversion using ONS CPI D7BT. Source: ONS Annual Survey of Hours and Earnings (ASHE), Table 1.1a."
    />

    <!-- Gap annotation -->
    <p class="text-center text-lg font-semibold text-[var(--wl-red)] mt-4" aria-hidden="true">
      £{{ weeklyGap }} a week below an assumed 1.5% a year growth path (assumption, not a forecast)
    </p>

    <!-- Disclaimer -->
    <p class="text-xs text-[var(--wl-ink-muted)] mt-2 text-center italic">
      Median gross weekly pay, all employees, UK. The 2024-prices values are converted by WealthLens
      with ONS CPI index D7BT; ONS does not publish this real series. The dashed line is an
      assumption added for illustration. Annual ASHE releases are joined, with method changes at
      2006, 2011 and 2021, furloughed employees included in 2020 and 2021, and ONS noting that 2023
      onwards may not be directly comparable with earlier years.
    </p>

    <!-- Source citation — visible text, not just tooltip (WCAG AA) -->
    <p class="text-sm text-[var(--wl-ink-muted)] mt-4 text-center">
      Source:
      <a
        href="https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/allemployeesashetable1"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        ONS ASHE Table 1.1a<span class="sr-only"> (opens in new tab)</span></a
      >, accessed 2026-12-22
    </p>
  </div>
</template>
