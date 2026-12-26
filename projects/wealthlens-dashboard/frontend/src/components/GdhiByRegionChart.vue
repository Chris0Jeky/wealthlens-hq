<script setup lang="ts">
/**
 * GdhiByRegionChart — Horizontal bar chart showing Gross Disposable
 * Household Income per head by UK region.
 *
 * Data source: ONS Regional GDHI
 * Columns: region, gdhi_per_head, year
 *
 * Accessibility: WCAG AA high-contrast colors, aria-label, keyboard tooltip.
 */
import { computed, ref } from "vue"
import { use } from "echarts/core"
import { CanvasRenderer } from "echarts/renderers"
import { BarChart } from "echarts/charts"
import {
  GridComponent,
  TooltipComponent,
  TitleComponent,
  LegendComponent,
  MarkLineComponent,
} from "echarts/components"
import VChart from "vue-echarts"
import { useResponsiveChartOption } from "@/composables/useResponsiveChartOption"
import { useChartTheme } from "@/composables/useChartTheme"
import { useChartData } from "@/composables/useChartData"
import { LOAD_ERROR_HINT } from "@/constants/loadErrorHint"
import type { EChartsExportable } from "@/composables/useChartExport"
import { escapeHtml, safeMinMax, toNumberOrNaN, warnIfSignificantDataLoss } from "@/utils/chart"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"

const responsive = useResponsiveChartOption()
const { colors, axisStyle, markColor } = useChartTheme()

// Register only the ECharts modules we need (tree-shaking)
use([
  CanvasRenderer,
  BarChart,
  GridComponent,
  TooltipComponent,
  TitleComponent,
  LegendComponent,
  MarkLineComponent,
])

const { rows, loading, error } = useChartData("gdhi-by-region")
const chart = ref<EChartsExportable | null>(null)

defineExpose({ chart })

/**
 * Respect prefers-reduced-motion (WCAG 2.3.3).
 */
const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

// WCAG AA high-contrast colors
const COLOR_BAR = "#1a56db" // Blue — ~7.2:1
const COLOR_UK_AVG = "#b91c1c" // Red-700 — ~5.7:1

/** Sorted data extracted from rows (sorted by GDHI descending). */
const chartData = computed(() => {
  const mapped = rows.value.map((r) => ({
    region: String(r.region ?? ""),
    gdhi: toNumberOrNaN(r.gdhi_per_head),
    year: String(r.year ?? ""),
  }))
  const sorted = mapped
    .filter((r) => r.region && !isNaN(r.gdhi) && r.region !== "United Kingdom")
    .sort((a, b) => b.gdhi - a.gdhi)

  warnIfSignificantDataLoss("gdhi-by-region", mapped.length, sorted.length)

  // Extract the UK average for reference line. Use the null-safe helper (NOT bare
  // Number(), which coerces a missing/blank cell to 0 — a fabricated "£0 average").
  // A non-finite ukAvg means "no usable UK reference"; consumers guard on it.
  const ukRow = rows.value.find((r) => String(r.region) === "United Kingdom")
  const ukAvg = ukRow ? toNumberOrNaN(ukRow.gdhi_per_head) : NaN

  return {
    // The sorted/filtered objects themselves — the data-table maps over these
    // directly, avoiding a separate parallel `years` array re-zipped by index.
    sorted,
    regions: sorted.map((r) => r.region),
    values: sorted.map((r) => r.gdhi),
    ukAvg,
  }
})

/** True when the API returned actual data to display. */
const hasData = computed(() => chartData.value.regions.length > 0)

/** GDHI range for aria-label. */
const gdhiRange = computed(() => safeMinMax(chartData.value.values))

/**
 * Accessible data-table fallback (WCAG 1.1.1). Mirrors the plotted series — one
 * row per region, highest GDHI first, with the United Kingdom aggregate excluded
 * exactly as the chart bars are — reusing the same already-loaded, verbatim
 * figures the chart draws (no re-fetch, no recompute).
 */
const tableColumns = ["Region", "GDHI per head (£)", "Year"]
const tableNumericColumns = ["GDHI per head (£)"]
const tableRows = computed(() =>
  chartData.value.sorted.map((r) => ({
    Region: r.region,
    "GDHI per head (£)": r.gdhi,
    Year: r.year,
  })),
)

/**
 * Table caption — cites the same ONS Regional GDHI source the chart shows. These
 * are official published ONS figures (no projection/illustrative caveat needed).
 */
const tableCaption =
  "Gross Disposable Household Income per head (£) by UK region, highest first, from ONS Regional GDHI. Excludes the United Kingdom aggregate, which the chart shows as a reference line."

const option = computed(() => {
  const data = chartData.value

  return {
    animation: !prefersReducedMotion,
    textStyle: { color: colors.value.text },
    title: {
      text: `Gross Disposable Household Income by Area (${data.sorted[0]?.year ?? ""})`,
      left: "center",
      textStyle: {
        fontSize: 16,
        fontWeight: "bold",
        color: colors.value.heading,
      },
    },
    tooltip: {
      trigger: "axis" as const,
      axisPointer: { type: "shadow" as const },
      formatter: (params: Array<{ seriesName: string; value: number; name: string }>) => {
        if (!Array.isArray(params) || params.length === 0) return ""
        const p = params[0]
        const val = typeof p.value === "number" ? `£${p.value.toLocaleString()}` : String(p.value)
        return `<strong>${escapeHtml(String(p.name))}</strong><br/>GDHI per head: ${escapeHtml(val)}`
      },
    },
    grid: {
      left: "3%",
      right: "8%",
      bottom: "5%",
      top: "15%",
      containLabel: true,
    },
    xAxis: {
      ...axisStyle.value,
      type: "value" as const,
      name: "GDHI per head (£)",
      nameLocation: "middle" as const,
      nameGap: 30,
      axisLabel: {
        color: colors.value.text,
        formatter: (value: number) => `£${(value / 1000).toFixed(0)}k`,
      },
    },
    yAxis: {
      ...axisStyle.value,
      type: "category" as const,
      data: [...data.regions].reverse(),
      axisLabel: {
        color: colors.value.text,
        fontSize: 11,
      },
    },
    series: [
      {
        name: "GDHI per head",
        type: "bar" as const,
        data: [...data.values].reverse().map((val, i) => ({
          value: val,
          itemStyle: {
            // Highlight above-average only when there IS a finite UK average;
            // otherwise show every bar in the default colour (never falsely grey
            // them against a fabricated £0 reference).
            color: markColor(
              !Number.isFinite(data.ukAvg) || data.values[data.regions.length - 1 - i] >= data.ukAvg
                ? COLOR_BAR
                : "#6b7280",
            ),
          },
        })),
        barMaxWidth: 24,
        markLine: Number.isFinite(data.ukAvg)
          ? {
              silent: true,
              symbol: "none",
              lineStyle: { color: markColor(COLOR_UK_AVG), type: "dashed" as const, width: 2 },
              data: [
                { xAxis: data.ukAvg, label: { formatter: "UK avg", position: "end" as const } },
              ],
            }
          : undefined,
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
      :aria-label="`Bar chart showing Gross Disposable Household Income per head across ${chartData.regions.length} UK areas in ${chartData.sorted[0]?.year}. Values range from £${gdhiRange.min.toLocaleString()} to £${gdhiRange.max.toLocaleString()} per head.${Number.isFinite(chartData.ukAvg) ? ` UK average is £${chartData.ukAvg.toLocaleString()}.` : ''}`"
      class="w-full"
    >
      <VChart
        ref="chart"
        class="w-full"
        style="height: 600px"
        :option="responsive(option)"
        autoresize
      />
    </div>

    <!-- Accessible data-table fallback (WCAG 1.1.1 non-text content). -->
    <AccessibleDataTable
      :rows="tableRows"
      :columns="tableColumns"
      :numeric-columns="tableNumericColumns"
      :caption="tableCaption"
    />

    <!-- Source citation -->
    <p class="text-sm text-[var(--wl-ink-muted)] mt-4 text-center">
      Source:
      <a
        href="https://www.ons.gov.uk/economy/regionalaccounts/grossdisposablehouseholdincome"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        ONS Regional GDHI<span class="sr-only"> (opens in new tab)</span></a
      >, accessed 2026-12-22
    </p>
  </div>
</template>
