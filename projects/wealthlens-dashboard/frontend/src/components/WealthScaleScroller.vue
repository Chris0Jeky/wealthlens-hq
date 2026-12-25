<script setup lang="ts">
/**
 * WealthScaleScroller — "1 pixel = £1,000" horizontal wealth visualisation.
 *
 * Renders a horizontally scrollable bar where each pixel represents £1,000
 * of household wealth. Users scroll (or swipe on mobile) to see how wealth
 * scales become incomprehensibly large at the top end.
 *
 * Data: ONS Wealth and Assets Survey, April 2020 to March 2022 (households in Great Britain)
 * URL: https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/april2020tomarch2022
 * Accessed: 2026-12-22
 */
import { ref, computed, onMounted, onBeforeUnmount, useId } from "vue"
import { useReducedMotion } from "@/composables/useReducedMotion"
import { WAS_ACCREDITATION_LOSS, WAS_PENSION_CORRECTION } from "@/constants/wasCaveat"
import { COMPARISON_STATS, PENSION_VALUATION_NOTE } from "@/utils/wealthPosition"

// --- Data constants (ONS WAS Round 8, April 2020 to March 2022) ---
// Every marker is a published ONS point (or, for the mean, ONS aggregate wealth
// divided by households), read from the SAME module the "Where do you fit?"
// calculator uses (utils/wealthPosition), so the two surfaces cannot contradict
// each other (locked by WealthScaleScroller.test.ts).

// Stable id linking the scrollable scale to its WAS accreditation caveat via
// aria-describedby (region CLAUDE.md + research/methodology/was-caveats.md).
const caveatId = useId()

/** Scale: 1 pixel = £1,000 */
const SCALE_FACTOR = 1_000

/** Exact pounds for annotations, e.g. £293,700 */
function formatGBP(value: number): string {
  return `£${value.toLocaleString("en-GB")}`
}

interface WealthMarker {
  /** Position in pixels (value / SCALE_FACTOR) */
  position: number
  /** Wealth value in GBP */
  value: number
  /** Human-readable label */
  label: string
  /** Short annotation shown below the marker */
  annotation: string
  /** CSS color for the marker */
  color: string
  /** Unique id for aria references */
  id: string
  /** Label row: 0 sits high, 1 sits lower, so neighbouring labels never overlap */
  tier: 0 | 1
  /** Which side of the line the label runs to; "left" keeps it inside a narrow screen */
  side: "left" | "right"
}

const MARKERS: WealthMarker[] = [
  {
    position: COMPARISON_STATS.bottom10Threshold / SCALE_FACTOR,
    value: COMPARISON_STATS.bottom10Threshold,
    label: "Bottom 10%",
    annotation: `${formatGBP(COMPARISON_STATS.bottom10Threshold)}, 1 in 10 households have less than this`,
    color: "var(--wl-red)",
    id: "marker-p10",
    tier: 0,
    side: "right",
  },
  {
    position: COMPARISON_STATS.medianBottom50 / SCALE_FACTOR,
    value: COMPARISON_STATS.medianBottom50,
    label: "25th percentile",
    annotation: `${formatGBP(COMPARISON_STATS.medianBottom50)}, a quarter of households have less than this`,
    color: "var(--wl-teal)",
    id: "marker-p25",
    tier: 1,
    side: "right",
  },
  {
    position: COMPARISON_STATS.medianGB / SCALE_FACTOR,
    value: COMPARISON_STATS.medianGB,
    label: "Median (50%)",
    annotation: `${formatGBP(COMPARISON_STATS.medianGB)}, the median household in Great Britain`,
    color: "var(--wl-ink)",
    id: "marker-median",
    tier: 0,
    side: "left",
  },
  {
    position: COMPARISON_STATS.meanGB / SCALE_FACTOR,
    value: COMPARISON_STATS.meanGB,
    label: "Mean",
    annotation: `${formatGBP(COMPARISON_STATS.meanGB)}, total household wealth divided by households, pulled up by the wealthiest`,
    color: "var(--wl-teal)",
    id: "marker-mean",
    tier: 1,
    side: "right",
  },
  {
    position: COMPARISON_STATS.medianTop50 / SCALE_FACTOR,
    value: COMPARISON_STATS.medianTop50,
    label: "75th percentile",
    annotation: `${formatGBP(COMPARISON_STATS.medianTop50)}, three quarters of households have less than this`,
    color: "var(--wl-teal)",
    id: "marker-p75",
    tier: 0,
    side: "right",
  },
  {
    position: COMPARISON_STATS.top10Threshold / SCALE_FACTOR,
    value: COMPARISON_STATS.top10Threshold,
    label: "Top 10%",
    annotation: `${formatGBP(COMPARISON_STATS.top10Threshold)}, the top 10% of households start here`,
    color: "var(--wl-red)",
    id: "marker-p90",
    tier: 1,
    side: "right",
  },
  {
    position: COMPARISON_STATS.top1Threshold / SCALE_FACTOR,
    value: COMPARISON_STATS.top1Threshold,
    label: "Top 1%",
    annotation: `${formatGBP(COMPARISON_STATS.top1Threshold)}, the top 1% of households start here`,
    color: "var(--wl-red)",
    id: "marker-p99",
    tier: 0,
    side: "right",
  },
]

/**
 * Total scrollable width. We cap at £20m (20,000px) to keep the scroller
 * physically usable while still conveying the exponential scale.
 * ONS publishes nothing above the 99th percentile, so past the top-1% marker
 * the scale only shows an "infinity arrow": wealth extends far beyond what
 * the survey reports.
 */
const TOTAL_WIDTH_PX = 20_000

/** Where the middle household is on the scale */
const MEDIAN_PX = COMPARISON_STATS.medianGB / SCALE_FACTOR

// --- Segment boundaries for background color bands ---
interface Segment {
  start: number
  end: number
  label: string
  color: string
}

const MEDIAN_BOUNDARY_PX = COMPARISON_STATS.medianGB / SCALE_FACTOR // 293.7
const TOP10_BOUNDARY_PX = COMPARISON_STATS.top10Threshold / SCALE_FACTOR // 1200.5
const TOP1_BOUNDARY_PX = COMPARISON_STATS.top1Threshold / SCALE_FACTOR // 3121.5

const SEGMENTS: Segment[] = [
  { start: 0, end: MEDIAN_BOUNDARY_PX, label: "Bottom 50%", color: "var(--seg-bottom50)" },
  {
    start: MEDIAN_BOUNDARY_PX,
    end: TOP10_BOUNDARY_PX,
    label: "50th–90th",
    color: "var(--seg-50-90)",
  },
  { start: TOP10_BOUNDARY_PX, end: TOP1_BOUNDARY_PX, label: "Top 10%", color: "var(--seg-top10)" },
  { start: TOP1_BOUNDARY_PX, end: TOTAL_WIDTH_PX, label: "Top 1%", color: "var(--seg-top1)" },
]

// --- Reactive state ---
const { prefersReducedMotion } = useReducedMotion()
const scrollContainer = ref<HTMLElement | null>(null)
const scrollLeft = ref(0)
const containerWidth = ref(0)

/** Progress through total scrollable width, as a percentage */
const scrollProgress = computed(() => {
  if (!containerWidth.value) return 0
  const maxScroll = TOTAL_WIDTH_PX - containerWidth.value
  if (maxScroll <= 0) return 100
  return Math.min(100, (scrollLeft.value / maxScroll) * 100)
})

/** Current approximate wealth position based on scroll */
const currentWealthPosition = computed(() => {
  return Math.round(scrollLeft.value * SCALE_FACTOR)
})

/** Format a number as GBP with appropriate shorthand */
function formatShortGBP(value: number): string {
  // Trim trailing zeros so the visible chip matches the precise marker value
  // (e.g. £1.2m for the £1,200,500 top-10% threshold).
  const trim = (n: number) => n.toFixed(2).replace(/\.?0+$/, "")
  if (value >= 1_000_000_000) return `£${trim(value / 1_000_000_000)}bn`
  if (value >= 1_000_000) return `£${trim(value / 1_000_000)}m`
  if (value >= 1_000) return `£${(value / 1_000).toFixed(0)}k`
  return `£${value.toLocaleString("en-GB")}`
}

// --- Scroll handling ---
function onScroll() {
  if (scrollContainer.value) {
    scrollLeft.value = scrollContainer.value.scrollLeft
  }
}

function updateContainerWidth() {
  if (scrollContainer.value) {
    containerWidth.value = scrollContainer.value.clientWidth
  }
}

/** Keyboard navigation: arrow keys scroll horizontally */
function onKeydown(event: KeyboardEvent) {
  if (!scrollContainer.value) return
  const step = event.shiftKey ? 500 : 100
  if (event.key === "ArrowRight") {
    event.preventDefault()
    scrollContainer.value.scrollLeft += step
  } else if (event.key === "ArrowLeft") {
    event.preventDefault()
    scrollContainer.value.scrollLeft -= step
  } else if (event.key === "Home") {
    event.preventDefault()
    scrollContainer.value.scrollLeft = 0
  } else if (event.key === "End") {
    event.preventDefault()
    scrollContainer.value.scrollLeft = TOTAL_WIDTH_PX
  }
}

/** Where the buttons go. By swiping, the end is some fifty swipes away on a phone. */
const JUMPS = [
  { to: 0, label: "Start" },
  { to: TOP10_BOUNDARY_PX, label: "Top 10%" },
  { to: TOP1_BOUNDARY_PX, label: "Top 1%" },
  { to: TOTAL_WIDTH_PX, label: "End" },
]

/** Put a point of the scale a third from the left, so what comes after it shows as well. */
function jumpTo(position: number) {
  scrollContainer.value?.scrollTo({
    left: Math.max(0, position - containerWidth.value / 3),
    behavior: prefersReducedMotion.value ? "auto" : "smooth",
  })
}

// --- Lifecycle ---
let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  updateContainerWidth()
  if (scrollContainer.value && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(updateContainerWidth)
    resizeObserver.observe(scrollContainer.value)
    return
  }

  window.addEventListener("resize", updateContainerWidth)
})

onBeforeUnmount(() => {
  if (resizeObserver) {
    resizeObserver.disconnect()
  }
  window.removeEventListener("resize", updateContainerWidth)
})
</script>

<template>
  <div class="wealth-scroller" role="region" aria-label="Wealth scale visualisation">
    <!-- Scale legend -->
    <div class="wealth-scroller__legend">
      <span class="wealth-scroller__scale-label" aria-hidden="true">
        &larr; 1 pixel = £1,000 &rarr;
      </span>
      <div class="wealth-scroller__jumps" role="group" aria-label="Jump along the scale">
        <button
          v-for="jump in JUMPS"
          :key="jump.label"
          class="wealth-scroller__jump"
          type="button"
          @click="jumpTo(jump.to)"
        >
          {{ jump.label }}
        </button>
      </div>
    </div>

    <!-- Progress indicator -->
    <div class="wealth-scroller__progress" aria-hidden="true">
      <div class="wealth-scroller__progress-bar" :style="{ width: `${scrollProgress}%` }" />
      <span class="wealth-scroller__progress-label">
        {{ formatShortGBP(currentWealthPosition) }} scrolled
      </span>
    </div>

    <!-- Main scrollable area -->
    <h3 id="wealth-scale-scroll-heading" class="sr-only">
      Scrollable household wealth distribution for Great Britain
    </h3>
    <p id="wealth-scale-scroll-instructions" class="sr-only">
      Use arrow keys, Home, End, or horizontal scrolling to explore the wealth scale. Marker labels
      remain visible as you move through the scale.
    </p>
    <div
      ref="scrollContainer"
      class="wealth-scroller__container"
      tabindex="0"
      role="region"
      aria-labelledby="wealth-scale-scroll-heading"
      :aria-describedby="`wealth-scale-scroll-instructions wealth-scale-current-position ${caveatId}`"
      @scroll.passive="onScroll"
      @keydown="onKeydown"
    >
      <!-- Inner track with full width -->
      <div class="wealth-scroller__track" :style="{ width: `${TOTAL_WIDTH_PX}px` }">
        <!-- Colored segments -->
        <div
          v-for="seg in SEGMENTS"
          :key="seg.label"
          class="wealth-scroller__segment"
          :style="{
            left: `${seg.start}px`,
            width: `${seg.end - seg.start}px`,
            backgroundColor: seg.color,
          }"
          :aria-label="`${seg.label} wealth band`"
        />

        <!-- The middle household -->
        <div
          class="wealth-scroller__you-marker"
          :style="{ left: `${MEDIAN_PX}px` }"
          aria-hidden="true"
        >
          <div class="wealth-scroller__you-pin" />
          <span class="wealth-scroller__you-label">The middle household</span>
        </div>

        <!-- Wealth markers -->
        <div
          v-for="marker in MARKERS"
          :key="marker.id"
          :id="marker.id"
          class="wealth-scroller__marker"
          :class="[
            `wealth-scroller__marker--tier${marker.tier}`,
            `wealth-scroller__marker--${marker.side}`,
          ]"
          :style="{ left: `${marker.position}px` }"
          role="mark"
          :aria-label="`${marker.label}: ${marker.annotation}`"
        >
          <div class="wealth-scroller__marker-line" :style="{ backgroundColor: marker.color }" />
          <div class="wealth-scroller__marker-content">
            <span class="wealth-scroller__marker-label" :style="{ color: marker.color }">
              {{ marker.label }}
            </span>
            <span class="wealth-scroller__marker-value">
              {{ formatShortGBP(marker.value) }}
            </span>
          </div>
        </div>

        <!-- End indicator: wealth extends beyond -->
        <div
          class="wealth-scroller__end-indicator"
          :style="{ left: `${TOTAL_WIDTH_PX - 200}px` }"
          aria-label="Wealth continues far beyond this point. The richest family in the 2026 Sunday Times Rich List, at an estimated £38 billion, would be 38 million pixels from the start of the scale."
        >
          <span class="wealth-scroller__end-text">
            &rarr; The richest family (£38bn) would be 38,000,000px from the start
          </span>
        </div>
      </div>
    </div>

    <!-- Segment legend below -->
    <div class="wealth-scroller__segment-legend" aria-label="Segment colour key">
      <div v-for="seg in SEGMENTS" :key="seg.label" class="wealth-scroller__segment-key">
        <span
          class="wealth-scroller__segment-swatch"
          :style="{ backgroundColor: seg.color }"
          aria-hidden="true"
        />
        <span class="wealth-scroller__segment-name">{{ seg.label }}</span>
      </div>
    </div>

    <!-- Provenance caveat mandated by research/methodology/was-caveats.md: the
         decile and median markers are WAS Round 8 figures, so the scale MUST flag
         the June-2025 accreditation loss (OSR Report 396) and the top-tail
         under-count. Referenced by the scroll region via aria-describedby. -->
    <p :id="caveatId" class="wealth-scroller__caveat">
      Note: the Wealth and Assets Survey {{ WAS_ACCREDITATION_LOSS }}, and household surveys
      under-record wealth at the very top, so the true spread at the top is likely wider than shown.
      The survey covers households in Great Britain, April 2020 to March 2022. ONS publishes no
      figure above the 99th percentile; the £38 billion family fortune is an estimate from the
      Sunday Times Rich List, May 2026. {{ PENSION_VALUATION_NOTE }}
      {{ WAS_PENSION_CORRECTION }}
    </p>

    <!-- Screen reader summary -->
    <div id="wealth-scale-current-position" class="sr-only" aria-live="polite" aria-atomic="true">
      Showing {{ formatShortGBP(currentWealthPosition) }} to
      {{ formatShortGBP(currentWealthPosition + containerWidth * SCALE_FACTOR) }} of the wealth
      scale.
    </div>
  </div>
</template>

<style scoped>
/* -- CSS custom properties for segment colors -- */
.wealth-scroller {
  --seg-bottom50: #e8f4f8;
  --seg-50-90: #b2dfdb;
  --seg-top10: #ffcc02;
  --seg-top1: #ff8a65;
}

/* Dark mode overrides */
:root[data-theme="dark"] .wealth-scroller,
.dark .wealth-scroller {
  --seg-bottom50: #1a3a4a;
  --seg-50-90: #1b4332;
  --seg-top10: #5c4b00;
  --seg-top1: #5c2a00;
}

.wealth-scroller {
  width: 100%;
  font-family: var(--wl-mono);
}

/* Legend bar */
.wealth-scroller__legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  margin-bottom: 8px;
}

.wealth-scroller__scale-label {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--wl-ink-muted);
}

.wealth-scroller__jumps {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.wealth-scroller__jump {
  font-family: var(--wl-mono);
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  min-height: 40px;
  padding: 4px 12px;
  border: 1px solid var(--wl-rule-strong);
  border-radius: 3px;
  background: transparent;
  color: var(--wl-ink);
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s;
}
.wealth-scroller__jump:hover {
  border-color: var(--wl-red);
  color: var(--wl-red);
}
.wealth-scroller__jump:focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}

/* Progress bar */
.wealth-scroller__progress {
  position: relative;
  height: 4px;
  background: var(--wl-rule);
  border-radius: 2px;
  margin-bottom: 12px;
  overflow: hidden;
}
.wealth-scroller__progress-bar {
  height: 100%;
  background: var(--wl-red);
  transition: width 0.1s linear;
  border-radius: 2px;
}
.wealth-scroller__progress-label {
  position: absolute;
  top: 8px;
  right: 0;
  font-size: 12px;
  color: var(--wl-ink-muted);
}

/* Scrollable container */
.wealth-scroller__container {
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  scroll-behavior: smooth;
  cursor: grab;
  border: 1px solid var(--wl-rule);
  border-radius: 4px;
  position: relative;
  height: 160px;
}
.wealth-scroller__container:active {
  cursor: grabbing;
}
.wealth-scroller__container:focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}

/* Inner track */
.wealth-scroller__track {
  position: relative;
  height: 100%;
}

/* Colored background segments */
.wealth-scroller__segment {
  position: absolute;
  top: 0;
  height: 100%;
  opacity: 0.6;
}

/* "You are here" median marker */
.wealth-scroller__you-marker {
  position: absolute;
  top: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  z-index: 10;
  pointer-events: none;
}
.wealth-scroller__you-pin {
  width: 3px;
  height: 100%;
  background: var(--wl-ink);
  opacity: 0.9;
}
.wealth-scroller__you-label {
  position: absolute;
  top: 6px;
  right: 8px;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 700;
  color: var(--wl-ink);
  background: var(--wl-paper);
  padding: 2px 6px;
  border-radius: 2px;
  border: 1px solid var(--wl-rule-strong);
}

/* Wealth markers: a zero-width anchor on the line, with the label to one side
   so it never straddles the line, and two label rows so neighbours cannot overlap. */
.wealth-scroller__marker {
  position: absolute;
  top: 0;
  height: 100%;
  width: 0;
  z-index: 5;
  --label-top: 30px;
  --line-top: 0px;
}
.wealth-scroller__marker--tier1 {
  --label-top: 74px;
  /* Start below the upper label row so this line never cuts through a neighbour's label. */
  --line-top: 62px;
}
.wealth-scroller__marker-line {
  position: absolute;
  top: var(--line-top);
  left: -1px;
  width: 2px;
  height: calc(var(--label-top) + 30px - var(--line-top));
  opacity: 0.7;
}
.wealth-scroller__marker-content {
  position: absolute;
  top: var(--label-top);
  display: flex;
  flex-direction: column;
  white-space: nowrap;
}
.wealth-scroller__marker--right .wealth-scroller__marker-content {
  left: 6px;
  align-items: flex-start;
}
.wealth-scroller__marker--left .wealth-scroller__marker-content {
  right: 6px;
  align-items: flex-end;
}
.wealth-scroller__marker-label {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.wealth-scroller__marker-value {
  font-size: 11px;
  color: var(--wl-ink-muted);
}

/* End indicator */
.wealth-scroller__end-indicator {
  position: absolute;
  top: 50%;
  width: 190px; /* Inside the scale's last 200 pixels, so a phone shows the whole sentence. */
  transform: translateY(-50%);
  z-index: 5;
}
.wealth-scroller__end-text {
  display: block;
  font-size: 13px;
  line-height: 1.4;
  color: var(--wl-ink);
}

/* Segment legend */
.wealth-scroller__segment-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
  padding: 8px 0;
}
.wealth-scroller__caveat {
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--wl-ink-muted);
  margin: 4px 0 0;
  max-width: 42rem;
}
.wealth-scroller__segment-key {
  display: flex;
  align-items: center;
  gap: 6px;
}
.wealth-scroller__segment-swatch {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 2px;
  border: 1px solid var(--wl-rule);
}
.wealth-scroller__segment-name {
  font-size: 11px;
  color: var(--wl-ink-muted);
}

/* Screen-reader-only utility */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border-width: 0;
}

/* Responsive adjustments */
@media (max-width: 768px) {
  .wealth-scroller__container {
    height: 140px;
  }
  .wealth-scroller__legend {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .wealth-scroller__segment-legend {
    gap: 8px;
  }
}
</style>
