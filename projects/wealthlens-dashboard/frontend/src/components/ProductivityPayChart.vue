<script setup lang="ts">
/**
 * ProductivityPayChart — Line chart of UK output per hour (ONS LZVB) against
 * real average weekly earnings (ONS KAB9 deflated by CPIH L522) since 2000,
 * both indexed to 100 in 2000.
 *
 * Data source: ONS series LZVB, KAB9 and L522 (the pay deflation is ours)
 * Columns: year, productivity_index, pay_index, gap_pct
 *
 * Accessibility: WCAG AA high-contrast colors, aria-label, keyboard tooltip.
 */
import { computed, onMounted, ref } from "vue"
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
import { useChartData } from "@/composables/useChartData"
import { LOAD_ERROR_HINT } from "@/constants/loadErrorHint"
import type { EChartsExportable } from "@/composables/useChartExport"
import { useDataStore } from "@/stores/data"
import { escapeHtml, safeMinMax, toNumberOrNaN, warnIfSignificantDataLoss } from "@/utils/chart"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"

const responsive = useResponsiveChartOption()
const { colors, axisStyle, markColor } = useChartTheme()

// Register only the ECharts modules we need (tree-shaking)
use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, TitleComponent, LegendComponent])

const props = withDefaults(defineProps<{ range?: string }>(), { range: "All" })
const { rows, loading, error } = useChartData("productivity-pay", () => props.range)
const chart = ref<EChartsExportable | null>(null)

defineExpose({ chart })

// Unknown provenance must not imply official data, including during metadata loading.
const dataType = ref<string | null | undefined>(null)
const caveat = computed(() => {
  if (dataType.value === "illustrative_fallback") {
    return "Illustrative. Derived from ONS bulletins, not exact time-series values."
  }
  if (dataType.value === "live_ons" || dataType.value === "static_published") return ""
  return "Unverified provenance. These figures have not been verified as official statistics."
})
const dataStore = useDataStore()

onMounted(async () => {
  try {
    const meta = await dataStore.fetchMetadata("productivity-pay")
    dataType.value = meta.data_type
  } catch {
    // Keep the unverified caveat when metadata cannot be loaded.
  }
})

/**
 * Respect prefers-reduced-motion (WCAG 2.3.3).
 */
const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

// WCAG AA high-contrast colors
const COLOR_PRODUCTIVITY = "#1a56db" // Blue — ~7.2:1
const COLOR_PAY = "#dc2626" // Red — ~4.6:1

/** Sorted data extracted from rows. */
const chartData = computed(() => {
  // toNumberOrNaN (shared, utils/chart) maps nullish/blank cells to NaN instead
  // of the 0 that bare Number() would fabricate, so a missing source cell drops
  // from the chart and renders "—" in the accessible table — never a phantom 0.
  // Applied to the plotted columns (year/productivity/pay, which gate the filter
  // below) AND the table-only gap column.
  const mapped = rows.value.map((r) => ({
    year: toNumberOrNaN(r.year),
    productivity: toNumberOrNaN(r.productivity_index),
    pay: toNumberOrNaN(r.pay_index),
    gap: toNumberOrNaN(r.gap_pct),
  }))
  const sorted = mapped
    .filter((r) => !isNaN(r.year) && !isNaN(r.productivity) && !isNaN(r.pay))
    .sort((a, b) => a.year - b.year)

  warnIfSignificantDataLoss("productivity-pay", mapped.length, sorted.length)

  return {
    years: sorted.map((r) => r.year),
    productivity: sorted.map((r) => r.productivity),
    pay: sorted.map((r) => r.pay),
    gap: sorted.map((r) => r.gap),
  }
})

/** True when the API returned actual data to display. */
const hasData = computed(() => chartData.value.years.length > 0)

/** Year range for aria-label. */
const yearRange = computed(() => safeMinMax(chartData.value.years))

/** Productivity range for aria-label. */
const productivityRange = computed(() => safeMinMax(chartData.value.productivity))

/** Pay range for aria-label. */
const payRange = computed(() => safeMinMax(chartData.value.pay))

/**
 * Accessible data-table fallback (WCAG 1.1.1). Mirrors the plotted series — the
 * productivity and pay index per year — using the same already-loaded, verbatim,
 * filtered-and-sorted figures the chart draws, plus the gap-vs-pay percentage
 * carried alongside (see chartData). One row per plotted year, in chart order.
 */
const tableColumns = ["Year", "Output per hour index", "Real earnings index", "Gap (%)"]
const tableNumericColumns = ["Output per hour index", "Real earnings index", "Gap (%)"]
const tableRows = computed<Record<string, string | number>[]>(() => {
  const d = chartData.value
  return d.years.map((year, i) => ({
    // Year is a calendar year, deliberately kept OUT of tableNumericColumns so
    // it renders "1997", not "1,997".
    Year: year,
    "Output per hour index": d.productivity[i],
    "Real earnings index": d.pay[i],
    "Gap (%)": d.gap[i],
  }))
})

/** Keep the accessible table's provenance consistent with the visible caveat. */
const tableCaption = computed(
  () =>
    "UK output-per-hour index vs real average weekly earnings index by year (2000 = 100). Gap (%) is the output-per-hour index divided by the earnings index, minus 1." +
    (dataType.value === "illustrative_fallback"
      ? " Illustrative figures derived from ONS bulletins, not exact time-series values."
      : caveat.value
        ? ` ${caveat.value}`
        : ""),
)

const option = computed(() => {
  const data = chartData.value

  return {
    animation: !prefersReducedMotion,
    textStyle: { color: colors.value.text },
    title: {
      text: "Output per hour vs real average weekly earnings",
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
      formatter: (params: Array<{ seriesName: string; value: number; axisValue: string }>) => {
        if (!Array.isArray(params) || params.length === 0) return ""
        let html = `<strong>${escapeHtml(String(params[0].axisValue))}</strong><br/>`
        for (const p of params) {
          const val = typeof p.value === "number" ? p.value.toFixed(1) : String(p.value)
          html += `${escapeHtml(String(p.seriesName))}: ${escapeHtml(val)}<br/>`
        }
        return html
      },
    },
    legend: {
      inactiveColor: colors.value.muted,
      bottom: 0,
      data: ["Output per hour (index)", "Real earnings (index)"],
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
      data: data.years,
      name: "Year",
      nameLocation: "middle" as const,
      nameGap: 30,
      axisLabel: {
        color: colors.value.text,
        rotate: data.years.length > 30 ? 45 : 0,
      },
    },
    yAxis: {
      ...axisStyle.value,
      type: "value" as const,
      name: "Index (2000 = 100)",
      nameLocation: "middle" as const,
      nameGap: 50,
      axisLabel: {
        color: colors.value.text,
      },
    },
    series: [
      {
        name: "Output per hour (index)",
        type: "line" as const,
        data: data.productivity,
        lineStyle: { width: 2.5, color: markColor(COLOR_PRODUCTIVITY) },
        itemStyle: { color: markColor(COLOR_PRODUCTIVITY) },
        symbol: "circle",
        symbolSize: 4,
      },
      {
        name: "Real earnings (index)",
        type: "line" as const,
        data: data.pay,
        lineStyle: { width: 2.5, color: markColor(COLOR_PAY) },
        itemStyle: { color: markColor(COLOR_PAY) },
        symbol: "circle",
        symbolSize: 4,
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
      :aria-label="`Line chart of the UK output-per-hour index and the real average weekly earnings index from ${yearRange.min} to ${yearRange.max}, both 2000 = 100. Output per hour ranges from ${productivityRange.min.toFixed(0)} to ${productivityRange.max.toFixed(0)}. Real earnings range from ${payRange.min.toFixed(0)} to ${payRange.max.toFixed(0)}. ${caveat}`"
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
      :caption="tableCaption"
    />

    <p class="text-xs text-[var(--wl-ink-muted)] mt-2 text-center">
      Output per hour: ONS LZVB. Real earnings: ONS average weekly earnings (KAB9) divided by the
      CPIH index (L522). The deflation and the 2000 = 100 rebasing are WealthLens calculations, not
      ONS series. Average weekly earnings count employees in Great Britain only; output per hour
      covers the UK.
    </p>

    <p v-if="caveat" role="note" class="text-xs text-[var(--wl-ink-muted)] mt-2 text-center italic">
      {{ caveat }}
    </p>

    <!-- Source citation -->
    <p class="text-sm text-[var(--wl-ink-muted)] mt-4 text-center">
      Source:
      <a
        href="https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/labourproductivity/timeseries/lzvb/prdy"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        ONS output per hour (LZVB)<span class="sr-only"> (opens in new tab)</span></a
      >,
      <a
        href="https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/timeseries/kab9/emp"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        average weekly earnings (KAB9)<span class="sr-only"> (opens in new tab)</span></a
      >
      and
      <a
        href="https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/l522/mm23"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        CPIH (L522)<span class="sr-only"> (opens in new tab)</span></a
      >, accessed 2026-12-22
    </p>
  </div>
</template>
