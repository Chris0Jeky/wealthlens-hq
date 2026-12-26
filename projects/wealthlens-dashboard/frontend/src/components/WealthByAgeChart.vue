<script setup lang="ts">
/**
 * WealthByAgeChart : paired horizontal bars of median household wealth by the
 * age of the household head, July 2006 to June 2008 against April 2018 to
 * March 2020, both in April 2018 to March 2020 prices.
 *
 * Data source: ONS Wealth and Assets Survey, ad hoc 006054 and 14240, with the
 * CPIH deflators of Total wealth Table 2.15.
 * Columns: age_band, median_2006_08_gbp, median_2006_08_in_2018_20_prices_gbp,
 * median_2018_20_gbp, households_2006_08, households_2018_20, then_is_upper_limit
 *
 * Where then_is_upper_limit is set (65 and over), the earlier figure is not a
 * median. It is only ever shown with "at most" in front of it.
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
import { useResponsiveChartOption, useViewportWidth } from "@/composables/useResponsiveChartOption"
import { useChartTheme } from "@/composables/useChartTheme"
import { useChartData } from "@/composables/useChartData"
import { LOAD_ERROR_HINT } from "@/constants/loadErrorHint"
import type { EChartsExportable } from "@/composables/useChartExport"
import { escapeHtml, toNumberOrNaN, warnIfSignificantDataLoss } from "@/utils/chart"
import { NARROW_MAX_WIDTH } from "@/utils/chartNarrow"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"

use([
  CanvasRenderer,
  BarChart,
  GridComponent,
  TooltipComponent,
  TitleComponent,
  LegendComponent,
  MarkLineComponent,
])

const THEN = "July 2006 to June 2008"
const NOW = "April 2018 to March 2020"

const responsive = useResponsiveChartOption()
const width = useViewportWidth()
const { colors, axisStyle } = useChartTheme()

const { rows, loading, error } = useChartData("wealth-by-age")
const chart = ref<EChartsExportable | null>(null)

defineExpose({ chart })

const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

interface Band {
  age: string
  thenPublished: number
  then: number
  now: number
  thenHouseholds: number
  nowHouseholds: number
  upperLimit: boolean
}

/** Rows in the order the dataset gives them: youngest first, "All ages" last. */
const bands = computed<Band[]>(() => {
  const mapped = rows.value.map((r) => ({
    age: String(r.age_band ?? ""),
    thenPublished: toNumberOrNaN(r.median_2006_08_gbp),
    then: toNumberOrNaN(r.median_2006_08_in_2018_20_prices_gbp),
    now: toNumberOrNaN(r.median_2018_20_gbp),
    thenHouseholds: toNumberOrNaN(r.households_2006_08),
    nowHouseholds: toNumberOrNaN(r.households_2018_20),
    upperLimit: String(r.then_is_upper_limit).toLowerCase() === "true",
  }))
  const usable = mapped.filter((b) => b.age && Number.isFinite(b.then) && Number.isFinite(b.now))
  warnIfSignificantDataLoss("wealth-by-age", mapped.length, usable.length)
  return usable
})

const hasData = computed(() => bands.value.length > 0)

/** Chart rows: a blank row sets "All ages" apart from the age bands. */
const slots = computed<(Band | null)[]>(() =>
  bands.value.flatMap((b) => (b.age === "All ages" ? [null, b] : [b])),
)

function pounds(value: number): string {
  return `£${value.toLocaleString("en-GB")}`
}

/** The earlier figure in words; an upper limit never appears without "at most". */
function thenWords(b: Band, format: (value: number) => string = pounds): string {
  return b.upperLimit ? `at most ${format(b.then)}` : format(b.then)
}

/** One sentence per age, used by the chart's accessible name. */
const summary = computed(
  () =>
    "Paired bar chart of median household wealth by the age of the household head, Great " +
    `Britain, ${THEN} against ${NOW}, in April 2018 to March 2020 prices. ` +
    bands.value
      .map((b) => `${b.age}: ${thenWords(b)} in 2006 to 2008, ${pounds(b.now)} in 2018 to 2020.`)
      .join(" "),
)

const tableColumns = [
  "Age of household head",
  "2006 to 2008, as published",
  "2006 to 2008, in 2018 to 2020 prices",
  "2018 to 2020",
  "Households surveyed, 2006 to 2008",
  "Households surveyed, 2018 to 2020",
]
const tableNumericColumns = tableColumns.slice(4)
const tableRows = computed(() =>
  bands.value.map((b) => ({
    "Age of household head": b.age,
    "2006 to 2008, as published": b.upperLimit
      ? `No usable median (at most ${pounds(b.thenPublished)})`
      : pounds(b.thenPublished),
    "2006 to 2008, in 2018 to 2020 prices": thenWords(b),
    "2018 to 2020": pounds(b.now),
    "Households surveyed, 2006 to 2008": b.thenHouseholds,
    "Households surveyed, 2018 to 2020": b.nowHouseholds,
  })),
)

const option = computed(() => {
  const list = slots.value
  const narrow = width.value <= NARROW_MAX_WIDTH
  // Bar-end labels are shortened on a phone; the table has the exact values.
  const short = (value: number) => (narrow ? `£${Math.round(value / 1000)}k` : pounds(value))
  const largest = Math.max(0, ...bands.value.flatMap((b) => [b.then, b.now]))
  // Leave room after the longest bar for its label.
  const axisMax = Math.ceil((largest * 1.25) / 100_000) * 100_000 || undefined
  const label = (text: (b: Band) => string) => ({
    show: true,
    position: "right" as const,
    color: colors.value.text,
    fontSize: 12,
    formatter: (p: { dataIndex: number }) => {
      const b = list[p.dataIndex]
      return b ? text(b) : ""
    },
  })

  return {
    animation: !prefersReducedMotion,
    textStyle: { color: colors.value.text },
    // In the canvas so a downloaded image says what it shows. Phones hide it
    // (the narrow layout) and show the same words above the chart instead.
    title: {
      text: "Median household wealth by age of the household head",
      subtext: "Great Britain. Both periods in April 2018 to March 2020 prices.",
      left: "center",
      textStyle: { fontSize: 16, fontWeight: "bold", color: colors.value.heading },
      subtextStyle: { fontSize: 12, color: colors.value.text },
    },
    tooltip: {
      trigger: "axis" as const,
      axisPointer: { type: "shadow" as const },
      formatter: (params: Array<{ dataIndex: number }>) => {
        const b = Array.isArray(params) && params.length > 0 ? list[params[0].dataIndex] : null
        if (!b) return ""
        return (
          `<strong>${escapeHtml(b.age)}</strong><br/>` +
          `${THEN}: ${thenWords(b)}<br/>` +
          `${NOW}: ${pounds(b.now)}`
        )
      },
    },
    legend: {
      bottom: 0,
      textStyle: { color: colors.value.text },
      inactiveColor: colors.value.muted,
    },
    grid: { left: 8, right: 24, top: 64, bottom: 56, containLabel: true },
    xAxis: {
      ...axisStyle.value,
      type: "value" as const,
      max: axisMax,
      splitNumber: narrow ? 3 : 6,
      axisLabel: {
        color: colors.value.text,
        hideOverlap: true,
        formatter: (value: number) => `£${Math.round(value / 1000)}k`,
      },
      splitLine: { lineStyle: { color: colors.value.muted, opacity: 0.25 } },
    },
    yAxis: {
      ...axisStyle.value,
      type: "category" as const,
      inverse: true,
      data: list.map((b) => b?.age ?? ""),
      axisTick: { show: false },
      axisLabel: { color: colors.value.text, fontSize: 12, interval: 0 },
    },
    series: [
      {
        name: THEN,
        type: "bar" as const,
        barGap: "15%",
        barCategoryGap: "28%",
        itemStyle: { color: colors.value.muted, opacity: 0.75 },
        label: label((b) => thenWords(b, short)),
        data: list.map((b) => {
          if (!b) return null
          if (!b.upperLimit) return { value: b.then }
          // Hatched and dashed: this bar is a ceiling, not a published figure.
          return {
            value: b.then,
            itemStyle: {
              decal: {
                symbol: "rect",
                dashArrayX: [1, 0],
                dashArrayY: [3, 4],
                rotation: Math.PI / 4,
                color: colors.value.card,
              },
              borderColor: colors.value.heading,
              borderWidth: 1.5,
              borderType: "dashed" as const,
              opacity: 1,
            },
          }
        }),
      },
      {
        name: NOW,
        type: "bar" as const,
        itemStyle: { color: colors.value.red },
        label: label((b) => short(b.now)),
        data: list.map((b) => (b ? { value: b.now } : null)),
        markLine: list.includes(null)
          ? {
              silent: true,
              symbol: "none",
              label: { show: false },
              lineStyle: { color: colors.value.muted, type: "solid" as const, width: 1 },
              data: [{ yAxis: list.indexOf(null) }],
            }
          : undefined,
      },
    ],
  }
})
</script>

<template>
  <div
    v-if="loading"
    class="flex items-center justify-center py-20"
    role="status"
    aria-live="polite"
  >
    <p class="text-[var(--wl-ink-muted)] text-lg">Loading chart data...</p>
  </div>

  <div v-else-if="error" class="py-10 text-center" role="alert">
    <p class="text-[var(--wl-red)] font-medium">{{ error }}</p>
    <p class="text-[var(--wl-ink-muted)] text-sm mt-2">
      {{ LOAD_ERROR_HINT }}
    </p>
  </div>

  <div v-else-if="!hasData" class="py-10 text-center" role="status">
    <p class="text-[var(--wl-ink-muted)] text-lg">No data available for this chart.</p>
  </div>

  <div v-else>
    <p class="text-sm text-[var(--wl-ink-body)] mb-2 sm:hidden">
      Median household wealth by age of the household head. Great Britain. Both periods in April
      2018 to March 2020 prices.
    </p>

    <div role="img" :aria-label="summary" aria-describedby="wealth-by-age-notes" class="w-full">
      <VChart
        ref="chart"
        class="w-full"
        style="height: 580px"
        :option="responsive(option)"
        autoresize
      />
    </div>

    <AccessibleDataTable
      :rows="tableRows"
      :columns="tableColumns"
      :numeric-columns="tableNumericColumns"
      caption="Median total household wealth by the age of the household head, Great Britain. Source: ONS Wealth and Assets Survey."
    />

    <div id="wealth-by-age-notes" role="note" class="text-sm text-[var(--wl-ink-muted)] mt-4">
      <p>
        At 65 and over, the 2006 to 2008 bar is the most the median could have been. The figure in
        the ONS file, £702,300, is the medians of three older groups added together, so it is not a
        median. ONS gives no margin of error with these tables, so small gaps may be chance. Putting
        2006 to 2008 into later prices is WealthLens arithmetic on ONS figures.
      </p>
      <p class="mt-2">
        ONS did not value pensions the same way in both periods, so part of a difference may come
        from the method. It is preparing one consistent series back to 2006.
      </p>
      <p class="mt-2">
        Source: ONS Wealth and Assets Survey. The survey's accredited official statistics status was
        suspended in June 2025, for April 2020 to March 2022 and later; both periods here are
        earlier. The survey also misses much of the wealth of the very richest households. ONS said
        on 3 December 2026 that errors in some pensions affect April 2018 to March 2022 and that it
        will publish corrected tables, so the 2018 to 2020 figures may change.
      </p>
    </div>
  </div>
</template>
