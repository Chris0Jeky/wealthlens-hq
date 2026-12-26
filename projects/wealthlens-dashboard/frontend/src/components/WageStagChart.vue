<script setup lang="ts">
/**
 * WageStagChart — Line chart of UK median weekly pay in 2024 prices since 2000.
 *
 * Displays:
 * - Solid line: ONS ASHE median gross weekly pay, all employees, UK, converted
 *   to 2024 prices with ONS CPI D7BT (the conversion is ours, not an ONS series)
 * - Mark point: 2008
 * - Annotation: weekly pay in 2008 and in the latest year, in 2024 prices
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
} from "echarts/components"
import VChart from "vue-echarts"
import { useResponsiveChartOption } from "@/composables/useResponsiveChartOption"
import { useChartTheme } from "@/composables/useChartTheme"
import { useChartData } from "@/composables/useChartData"
import { LOAD_ERROR_HINT } from "@/constants/loadErrorHint"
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
])

const { rows, loading, error } = useChartData("wage-stagnation")

/**
 * Respect prefers-reduced-motion (WCAG 2.3.3).
 * Disables ECharts animations when the user has requested reduced
 * motion in their OS settings.
 */
const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

// WCAG AA high-contrast colors against white background
// #1a56db (blue) contrast ratio ~6.2:1 — actual earnings line
const COLOR_ACTUAL = "#1a56db"

/** The year the page compares the latest figure with. */
const COMPARISON_YEAR = 2008

/** The pay axis starts here, not at zero; the note under the chart says so. */
const AXIS_START = 500

/** Pounds and pence, as ONS publishes weekly pay. */
const pounds = (value: number) => `£${value.toFixed(2)}`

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

/** Pay in 2008, or undefined when the data has no 2008 row. */
const comparisonValue = computed(
  () => actualData.value.find((d) => d.year === COMPARISON_YEAR)?.value,
)

/** Actual values aligned with years. */
const actualValues = computed(() => actualData.value.map((d) => d.value))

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

/** The two figures the chart is for, in words: pay in 2008 and in the latest year. */
const payStatement = computed(() => {
  const latest = `${pounds(latestValue.value)} in ${latestYear.value}`
  return comparisonValue.value === undefined
    ? `In 2024 prices, median weekly pay was ${latest}.`
    : `In 2024 prices, median weekly pay was ${pounds(comparisonValue.value)} in ${COMPARISON_YEAR} and ${latest}.`
})

/**
 * Accessible data-table fallback (WCAG 1.1.1). Mirrors the solid
 * series the chart plots (2024 prices) using the same
 * already-loaded, filtered, year-sorted figures (`actualData`), plus the ONS
 * nominal median it was converted from.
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
          const val = pounds(p.value)
          html += `${escapeHtml(String(p.seriesName))}: ${escapeHtml(val)}/week<br/>`
        }
        return html
      },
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
      min: AXIS_START,
      axisLabel: {
        color: colors.value.text,
        formatter: "£{value}",
      },
    },
    series: [
      {
        name: "Median weekly pay, 2024 prices",
        type: "line" as const,
        data: actualValues.value,
        lineStyle: { width: 3, color: markColor(COLOR_ACTUAL) },
        itemStyle: { color: markColor(COLOR_ACTUAL) },
        symbol: "circle",
        symbolSize: 4,
        markPoint: {
          data:
            comparisonValue.value === undefined
              ? []
              : [
                  {
                    name: "2008",
                    coord: [years.value.indexOf(COMPARISON_YEAR), comparisonValue.value],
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
      :aria-label="`Line chart showing UK median gross weekly pay in 2024 prices from ${years[0]} to ${latestYear}. ${payStatement}`"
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

    <!-- The comparison the chart is for, in words -->
    <p class="text-center text-base font-semibold text-[var(--wl-ink)] mt-4" aria-hidden="true">
      {{ payStatement }}
    </p>

    <!-- Disclaimer -->
    <p class="text-xs text-[var(--wl-ink-muted)] mt-2 text-center italic">
      Median gross weekly pay, all employees, UK. The 2024-prices values are converted by WealthLens
      with ONS CPI index D7BT; ONS does not publish this real series. The pay axis starts at £{{
        AXIS_START
      }}, not at zero. Annual ASHE releases are joined, with method changes at 2006, 2011 and 2021,
      furloughed employees included in 2020 and 2021, and ONS noting that 2023 onwards may not be
      directly comparable with earlier years.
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
      >
      and
      <a
        href="https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7bt/mm23"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        ONS CPI index D7BT<span class="sr-only"> (opens in new tab)</span></a
      >, accessed 2026-12-22
    </p>
  </div>
</template>
