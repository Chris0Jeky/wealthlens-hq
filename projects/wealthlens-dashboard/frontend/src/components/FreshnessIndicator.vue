<script setup lang="ts">
/**
 * FreshnessIndicator — shows dataset freshness as a coloured dot + text label.
 *
 * Grading is cadence-aware (docs/product/freshness-grammar.md): a dataset is
 * judged against its OWN source's release rhythm, not a wall-clock ladder —
 * fully-current annual statistics no longer badge "Expired" (F3). There is
 * deliberately no red state.
 *
 * Accessibility: Uses both colour AND a visible text label so colour is
 * never the sole means of conveying information (WCAG 1.4.1). Provides
 * a tooltip with the "last updated" detail plus what the state means for
 * this series. Includes a screen-reader-only description.
 */
import { computed, nextTick, onBeforeUnmount, ref } from "vue"
import type { DatasetFreshnessEntry } from "@/types/api"
import { assessFreshness } from "@/utils/freshnessCadence"

const props = defineProps<{
  /** Dataset slug — keys the provenance cadence. */
  dataset: string
  /** Freshness data for this dataset. */
  freshness: DatasetFreshnessEntry
}>()

const root = ref<HTMLElement | null>(null)
const tip = ref<HTMLElement | null>(null)
const open = ref(false)
/** Horizontal shift (px) that keeps the tooltip inside the viewport. */
const offset = ref(0)
const VIEWPORT_MARGIN = 8

function place() {
  const badge = root.value
  const box = tip.value
  if (!badge || !box) return
  const vw = document.documentElement.clientWidth
  const left = badge.getBoundingClientRect().left
  const width = box.getBoundingClientRect().width
  // Start at the badge's left edge, then pull left if it would pass the right
  // edge, then push right if that put it past the left edge.
  const shift = Math.min(0, vw - VIEWPORT_MARGIN - width - left)
  offset.value = Math.max(shift, VIEWPORT_MARGIN - left)
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") hide()
}

function onDocumentPointerdown(event: Event) {
  if (root.value && !root.value.contains(event.target as Node)) hide()
}

/** Open on hover, focus or tap; close on Escape, leaving, or a tap elsewhere. */
function show() {
  if (open.value) return
  open.value = true
  offset.value = 0
  document.addEventListener("keydown", onDocumentKeydown)
  document.addEventListener("pointerdown", onDocumentPointerdown, true)
  window.addEventListener("resize", place)
  nextTick(place)
}

function hide() {
  open.value = false
  document.removeEventListener("keydown", onDocumentKeydown)
  document.removeEventListener("pointerdown", onDocumentPointerdown, true)
  window.removeEventListener("resize", place)
}

/** The pointer left: stay open while the keyboard is still on the badge. */
function onMouseleave() {
  if (!root.value?.contains(document.activeElement)) hide()
}

function onFocusout(event: FocusEvent) {
  if (!root.value?.contains(event.relatedTarget as Node | null)) hide()
}

onBeforeUnmount(hide)

const assessment = computed(() => assessFreshness(props.dataset, props.freshness.last_updated))

/** Map cadence state to dot colour class. No red — see the grammar note. */
const dotColorClass = computed(() => {
  const map: Record<string, string> = {
    current: "bg-green-500",
    due: "bg-yellow-500",
    suspended: "bg-gray-400",
    unknown: "bg-gray-400",
  }
  return map[assessment.value.state] ?? "bg-gray-400"
})

const label = computed(() => assessment.value.label)

/** Tooltip text: relative age + what the state means for this series. */
const tooltipText = computed(() => {
  const parts: string[] = []
  if (props.freshness.age_hours == null) {
    parts.push("No update date recorded")
  } else {
    const hours = props.freshness.age_hours
    if (hours < 24) {
      parts.push(`Last updated: ${Math.max(1, Math.round(hours))} hours ago`)
    } else {
      const days = Math.round(hours / 24)
      parts.push(`Last updated: ${days} ${days === 1 ? "day" : "days"} ago`)
    }
  }
  parts.push(assessment.value.detail)
  return parts.join(" — ")
})
</script>

<template>
  <span
    ref="root"
    class="freshness-indicator relative inline-flex items-center gap-1.5"
    :data-hover="open ? 'true' : 'false'"
    tabindex="0"
    :aria-label="`${label}: ${tooltipText}`"
    @mouseenter="show"
    @mouseleave="onMouseleave"
    @focusin="show"
    @focusout="onFocusout"
    @click="show"
  >
    <span
      class="inline-block h-2 w-2 rounded-full"
      :class="dotColorClass"
      aria-hidden="true"
      data-testid="freshness-dot"
    />
    <span class="text-xs text-[var(--wl-ink-muted)]" data-testid="freshness-label">
      {{ label }}
    </span>
    <!-- The wrapper's bottom padding bridges the gap to the badge, so the pointer can
         travel onto the tooltip without it closing. -->
    <span
      ref="tip"
      role="tooltip"
      class="freshness-tooltip absolute bottom-full z-40 pb-2"
      :style="{ left: `${offset}px` }"
      data-testid="freshness-tooltip"
    >
      <span
        class="block rounded bg-gray-900 dark:bg-gray-100 px-2.5 py-1.5 text-xs font-medium text-white dark:text-gray-900 shadow-lg"
      >
        {{ tooltipText }}
      </span>
    </span>
    <span class="sr-only">{{ tooltipText }}</span>
  </span>
</template>

<style scoped>
.freshness-indicator[data-hover="true"] .freshness-tooltip {
  display: block;
}

.freshness-tooltip {
  width: max-content;
  /* Never wider than the screen, and display:none while hidden (even
     visibility:hidden or opacity:0 still count as scrollable overflow): a
     hidden 280px tooltip near the right edge made the home page scroll sideways. */
  max-width: min(280px, calc(100vw - 16px));
  white-space: normal;
  display: none;
}
</style>
