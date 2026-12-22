<script setup lang="ts">
/**
 * GenerationalWealthChart — Grouped bar chart showing median wealth
 * at key age milestones by generation (Baby Boomers, Gen X, Millennials).
 *
 * Source recorded with the data: Resolution Foundation / ONS Wealth and Assets Survey.
 * The figures could not be matched to a published table, and the page says so.
 * Columns: generation, birth_years, age_milestone, median_wealth_gbp,
 *          year_measured, projected
 *
 * Accessibility: WCAG AA high-contrast colors, aria-label, keyboard tooltip.
 */
import { computed, ref, useId } from "vue"
import { use } from "echarts/core"
import { CanvasRenderer } from "echarts/renderers"
import { BarChart } from "echarts/charts"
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
import type { EChartsExportable } from "@/composables/useChartExport"
import { escapeHtml, safeMinMax, toNumberOrNaN, warnIfSignificantDataLoss } from "@/utils/chart"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"

const responsive = useResponsiveChartOption()
const { colors, axisStyle, markColor } = useChartTheme()

// Register only the ECharts modules we need (tree-shaking)
use([CanvasRenderer, BarChart, GridComponent, TooltipComponent, TitleComponent, LegendComponent])

const { rows, loading, error } = useChartData("generational-wealth")
const chart = ref<EChartsExportable | null>(null)

defineExpose({ chart })

/**
 * Respect prefers-reduced-motion (WCAG 2.3.3).
 */
const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

// WCAG AA high-contrast colors for each generation
const COLOR_BOOMERS = "#1a56db" // Blue — ~7.2:1
const COLOR_GEN_X = "#047857" // Green — ~5.5:1
const COLOR_MILLENNIALS = "#dc2626" // Red — ~4.6:1

/**
 * A single plotted data point for one generation at one age milestone.
 * Carries birthYears and yearMeasured alongside the values the chart draws so
 * the accessible data table can mirror the same rows verbatim (see tableRows).
 */
interface GenEntry {
  age: number
  wealth: number
  projected: boolean
  birthYears: string
  yearMeasured: number
}

/** The survey began in July 2006 and its latest wave ended in March 2022. */
const FIRST_SURVEY_YEAR = 2006
const LAST_SURVEY_YEAR = 2021

/**
 * What kind of figure this is. Nothing here is called measured: even the values dated
 * within the survey's years could not be matched to a published table.
 */
function basis(entry: { projected: boolean; yearMeasured: number }): string {
  if (entry.projected) return "Projection"
  if (isNaN(entry.yearMeasured)) return "Not known"
  return entry.yearMeasured < FIRST_SURVEY_YEAR || entry.yearMeasured > LAST_SURVEY_YEAR
    ? "Estimate"
    : "Survey years, not confirmed"
}

/** Structured data by generation and age milestone. */
const chartData = computed(() => {
  // Group by generation
  const generations = new Map<string, GenEntry[]>()
  const generationOrder: string[] = []
  let skippedRows = 0

  for (const row of rows.value) {
    const gen = String(row.generation ?? "")
    // toNumberOrNaN: a missing age/wealth must NOT coerce to 0 (Number(null) === 0)
    // and slip past the isNaN guard below as a phantom age-0 / £0 bar.
    const age = toNumberOrNaN(row.age_milestone)
    const wealth = toNumberOrNaN(row.median_wealth_gbp)
    const projected = Boolean(row.projected)

    if (!gen || isNaN(age) || isNaN(wealth)) {
      skippedRows++
      continue
    }

    if (!generations.has(gen)) {
      generations.set(gen, [])
      generationOrder.push(gen)
    }
    generations.get(gen)!.push({
      age,
      wealth,
      projected,
      birthYears: String(row.birth_years ?? ""),
      // toNumberOrNaN keeps a missing year as NaN so the table renders "—"
      // (not the misleading literal year "0") via AccessibleDataTable.
      yearMeasured: toNumberOrNaN(row.year_measured),
    })
  }

  warnIfSignificantDataLoss(
    "generational-wealth",
    rows.value.length,
    rows.value.length - skippedRows,
  )

  // Sort each generation by age
  for (const data of generations.values()) {
    data.sort((a, b) => a.age - b.age)
  }

  // Get all unique ages across all generations
  const allAges = new Set<number>()
  for (const data of generations.values()) {
    for (const d of data) allAges.add(d.age)
  }
  const ages = Array.from(allAges).sort((a, b) => a - b)

  return { generations, generationOrder, ages }
})

/** True when the API returned actual data to display. */
const hasData = computed(() => chartData.value.generationOrder.length > 0)

// Stable id linking the chart's role="img" to its WAS accreditation caveat via
// aria-describedby (region CLAUDE.md + research/methodology/was-caveats.md). It
// also renders visibly, so the chrome-free /embed shell carries the caveat too.
const caveatId = useId()

/** Wealth range for aria-label. */
const wealthRange = computed(() => {
  const allWealth: number[] = []
  for (const data of chartData.value.generations.values()) {
    for (const d of data) allWealth.push(d.wealth)
  }
  return safeMinMax(allWealth)
})

/** Map generation to color. */
function genColor(gen: string): string {
  if (gen.includes("Boomer")) return COLOR_BOOMERS
  if (gen.includes("X")) return COLOR_GEN_X
  return COLOR_MILLENNIALS
}

/**
 * Accessible data-table fallback (WCAG 1.1.1). Mirrors the plotted bars — one
 * row per generation per age milestone — using the same already-loaded,
 * verbatim figures and the same generation/age ordering the chart draws.
 *
 * Data honesty: each row carries a "Basis" cell from the same rule the chart uses to
 * fade and dash a bar, so an estimate or projection is never shown as a survey figure.
 *
 * "Median wealth (£)" is locale-formatted (en-GB thousands separators) via
 * tableNumericColumns. "Year" is intentionally LEFT OUT of the numeric
 * set: a calendar year must render as "1994", not "1,994".
 */
const tableColumns = ["Generation", "Birth years", "Age", "Median wealth (£)", "Year", "Basis"]
const tableNumericColumns = ["Median wealth (£)"]
const tableRows = computed(() => {
  const { generations, generationOrder } = chartData.value
  // Iterate in the chart's generation order; entries are already age-sorted
  // inside chartData, so this reproduces the chart's plotting order exactly.
  return generationOrder.flatMap((gen) => {
    const entries = generations.get(gen) ?? []
    return entries.map((e) => ({
      Generation: gen,
      "Birth years": e.birthYears,
      Age: e.age,
      "Median wealth (£)": e.wealth,
      Year: e.yearMeasured,
      Basis: basis(e),
    }))
  })
})

/**
 * Table caption — cites the same source the chart shows and states the
 * estimated and projected values caveat, so the accessible fallback carries the same
 * provenance and honesty as the visual chart.
 */
const tableCaption =
  "Median total household wealth by generation at key age milestones (2022 real-term £). " +
  "The figures could not be matched to a published table; values before 2006 and after March 2022 are estimates or projections. " +
  "The Basis column marks them. " +
  "Source recorded with the data, not confirmed: Resolution Foundation / ONS Wealth and Assets Survey."

const option = computed(() => {
  const { generations, generationOrder, ages } = chartData.value

  // Build series for each generation
  const series = generationOrder.map((gen) => {
    const genData = generations.get(gen) ?? []
    const dataMap = new Map<number, GenEntry>()
    for (const d of genData) dataMap.set(d.age, d)

    const color = markColor(genColor(gen))
    const data = ages.map((age) => {
      const entry = dataMap.get(age)
      if (!entry) return null
      return {
        value: entry.wealth,
        itemStyle: ["Projection", "Estimate"].includes(basis(entry))
          ? {
              color,
              opacity: 0.75,
              borderWidth: 2,
              borderColor: color,
              borderType: "dashed" as const,
            }
          : { color },
      }
    })

    return {
      name: gen,
      type: "bar" as const,
      itemStyle: { color },
      data,
      barMaxWidth: 40,
    }
  })

  return {
    animation: !prefersReducedMotion,
    textStyle: { color: colors.value.text },
    title: {
      text: "Median Wealth by Generation at Key Ages",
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
      formatter: (
        params: Array<{ seriesName: string; value: number | null; axisValue: string }>,
      ) => {
        if (!Array.isArray(params) || params.length === 0) return ""
        let html = `<strong>Age ${escapeHtml(String(params[0].axisValue))}</strong><br/>`
        for (const p of params) {
          if (p.value == null) continue
          const val = typeof p.value === "number" ? `£${p.value.toLocaleString()}` : String(p.value)
          html += `${escapeHtml(String(p.seriesName))}: ${escapeHtml(val)}<br/>`
        }
        return html
      },
    },
    legend: {
      inactiveColor: colors.value.muted,
      bottom: 0,
      data: generationOrder,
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
      data: ages.map((a) => String(a)),
      name: "Age",
      nameLocation: "middle" as const,
      nameGap: 30,
      axisLabel: {
        color: colors.value.text,
      },
    },
    yAxis: {
      ...axisStyle.value,
      type: "value" as const,
      name: "Median wealth (£)",
      nameLocation: "middle" as const,
      nameGap: 60,
      axisLabel: {
        color: colors.value.text,
        formatter: (value: number) => `£${(value / 1000).toFixed(0)}k`,
      },
    },
    series,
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
      :aria-label="`Grouped bar chart showing median wealth by generation at key age milestones. Compares ${chartData.generationOrder.join(', ')} across ages ${chartData.ages.join(', ')}. Wealth values range from £${wealthRange.min.toLocaleString()} to £${wealthRange.max.toLocaleString()}. Faded bars are estimates or projections.`"
      :aria-describedby="caveatId"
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

    <!-- Note about projected data -->
    <p class="text-sm text-[var(--wl-ink-muted)] mt-2 text-center italic">
      The figures on this chart could not be matched to a published table. Years before 2006 are
      estimates, and years after March 2022 (the end of the latest Wealth and Assets Survey wave,
      April 2020 to March 2022) are estimates or projections. Faded bars mark both.
    </p>

    <!-- Accessible data-table fallback (WCAG 1.1.1 non-text content). -->
    <AccessibleDataTable
      :rows="tableRows"
      :columns="tableColumns"
      :numeric-columns="tableNumericColumns"
      :caption="tableCaption"
    />

    <!-- Source citation -->
    <p class="text-sm text-[var(--wl-ink-muted)] mt-4 text-center">
      Source recorded with the data, not confirmed:
      <a
        href="https://www.resolutionfoundation.org/publications/"
        target="_blank"
        rel="noopener"
        class="underline hover:text-[var(--wl-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wl-red)] rounded"
      >
        Resolution Foundation / ONS Wealth and Assets Survey<span class="sr-only">
          (opens in new tab)</span
        ></a
      >, accessed 2026-05-16
    </p>

    <!-- Provenance caveat mandated by research/methodology/was-caveats.md: any
         WAS-sourced chart MUST flag that the survey lost accredited official
         statistics status (June 2025, OSR Report 396, on a response-rate fall).
         Rendered inline (not article-only prose) so the chrome-free /embed shell,
         which strips the article, still carries the disclosure. -->
    <p :id="caveatId" class="text-xs text-[var(--wl-ink-muted)] mt-2 text-center max-w-2xl mx-auto">
      Note: the Wealth and Assets Survey lost accredited official statistics status in June 2025
      (declining response rates, OSR Report 396), so these figures are no longer accredited National
      Statistics; pre-2006 cohort wealth is estimated, and household surveys under-record wealth at
      the very top.
    </p>
  </div>
</template>
