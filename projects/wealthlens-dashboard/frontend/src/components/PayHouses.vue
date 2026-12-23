<script setup lang="ts">
/**
 * PayHouses: two small terraced houses on one scale, for "The year you turned 18".
 *
 * Each storey is one year of a typical full-time wage before tax, so a house three storeys
 * and a bit over half of another is 3.54 years of pay. The left house is the year the
 * visitor turned 18, the right one is today's. Before the reveal the visitor drags the
 * right one's roof to guess its height; a real range input sits underneath for the
 * keyboard and screen readers, in steps of half a year.
 *
 * The parent owns every number and every word. This component only draws and reports
 * the guess.
 */
import { computed, ref, useTemplateRef } from "vue"
import { useReducedMotion } from "@/composables/useReducedMotion"
import { useTweened } from "@/composables/useTweened"
import { clampGuess, GUESS_STEP, scaleStep, spokenGuess } from "@/utils/homeYearsOfPay"

const props = defineProps<{
  /** Top of the shared scale, in years of pay. */
  top: number
  /** Height of the left house, or null when ONS has no figure for that year. */
  then: number | null
  /** Said in place of the left house when `then` is null. */
  thenNote: string
  /** Height of the right house when it is not being guessed: today's real figure. */
  now: number
  /** The visitor's guess, or null before one is made. */
  guess: number | null
  /** True once the answer is showing: the right house grows to `now`. */
  revealed: boolean
  /** Text for the picture, read out in place of the drawing. */
  label: string
  /** Names of the two houses for the guess slider. */
  guessName: string
}>()

const emit = defineEmits<{ "update:guess": [value: number] }>()

/* --- Geometry, in the units of the viewBox ------------------------------------------- */

const VB_W = 360
const VB_H = 300
const GROUND = 274
const ROOF = 26
const TOP_PAD = 14
const HOUSE_W = 104
const X_THEN = 44
const X_NOW = 176
const AXIS_X = 30

const unit = computed(() => (GROUND - TOP_PAD - ROOF) / props.top)
const yOf = (value: number) => GROUND - value * unit.value

/** Where the right house starts before a guess: the middle of the scale, so it suggests nothing. */
const ghostValue = computed(() => Math.round(props.top / 2))
const guessed = computed(() => props.guess !== null)
const sliderValue = computed(() => props.guess ?? ghostValue.value)

const { prefersReducedMotion } = useReducedMotion()
const instant = () => prefersReducedMotion.value
const shownThen = useTweened(() => props.then ?? ghostValue.value, instant, 700)
// The right house follows the finger exactly while guessing, and glides once revealed.
const shownNow = useTweened(
  () => (props.revealed ? props.now : sliderValue.value),
  () => !props.revealed || prefersReducedMotion.value,
  900,
)

const ticks = computed(() => {
  const step = scaleStep(props.top)
  const marks: number[] = []
  for (let value = 0; value <= props.top; value += step) marks.push(value)
  return marks
})

interface House {
  key: "then" | "now"
  x: number
  value: number
  ghost: boolean
}

const houses = computed<House[]>(() => [
  { key: "then", x: X_THEN, value: shownThen.value, ghost: props.then === null },
  { key: "now", x: X_NOW, value: shownNow.value, ghost: !props.revealed && !guessed.value },
])

/** Everything one house is made of, from its height in years. */
function build(house: House) {
  const u = unit.value
  const wallTop = yOf(house.value)
  const storeys = Math.ceil(house.value - 1e-9)
  const floors: number[] = []
  const windows: { x: number; y: number; w: number; h: number }[] = []
  const WIN_W = 18
  const winH = Math.min(24, Math.max(8, u * 0.46))
  const doorH = Math.min(36, Math.max(8, u * 0.78))
  for (let i = 0; i < storeys; i++) {
    const bottom = GROUND - i * u
    const visible = Math.min(u, bottom - wallTop)
    // On a tall scale a line for every storey is only noise: keep every fifth.
    if (i > 0 && (u >= 9 || i % 5 === 0)) floors.push(bottom)
    if (house.ghost || u < 17 || visible < u * 0.62) continue
    const mid = bottom - visible / 2
    const centres = i === 0 ? [0.27] : [0.27, 0.73]
    for (const c of centres) {
      windows.push({ x: house.x + HOUSE_W * c - WIN_W / 2, y: mid - winH / 2, w: WIN_W, h: winH })
    }
  }
  return {
    wallTop,
    height: GROUND - wallTop,
    floors,
    windows,
    winH,
    door: { x: house.x + HOUSE_W * 0.66 - 10, w: 20, h: doorH, y: GROUND - doorH },
    chimneyX: house.x + HOUSE_W * 0.7,
    roofPoints: `${house.x - 6},${wallTop} ${house.x + HOUSE_W + 6},${wallTop} ${house.x + HOUSE_W / 2},${wallTop - ROOF}`,
    apexX: house.x + HOUSE_W / 2,
    apexY: wallTop - ROOF,
  }
}

const drawn = computed(() => houses.value.map((house) => ({ house, ...build(house) })))
const handle = computed(() => drawn.value[1])

/* --- Guessing ------------------------------------------------------------------------ */

const svg = useTemplateRef<SVGSVGElement>("svg")
const dragging = ref(false)
const focused = ref(false)

function setGuess(value: number) {
  emit("update:guess", clampGuess(value, props.top))
}

/** The roof follows the pointer: its ridge, not its eaves, is what sits under the finger. */
function guessFromPointer(event: PointerEvent) {
  const box = svg.value?.getBoundingClientRect()
  if (!box || !box.height) return
  const y = ((event.clientY - box.top) / box.height) * VB_H
  setGuess((GROUND - y - ROOF) / unit.value)
}

function down(event: PointerEvent) {
  if (props.revealed) return
  dragging.value = true
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  guessFromPointer(event)
}

function move(event: PointerEvent) {
  if (dragging.value) guessFromPointer(event)
}

function up() {
  dragging.value = false
}

/** On click as well as input: tapping the roof where it rests is a guess too. */
function takeGuess(event: Event) {
  setGuess(Number((event.target as HTMLInputElement).value))
}

function onFocus(event: FocusEvent) {
  try {
    focused.value = (event.target as HTMLElement).matches(":focus-visible")
  } catch {
    focused.value = true
  }
}

const slider = useTemplateRef<HTMLInputElement>("slider")
/** For the page: put the keyboard on the roof, once there is one to move. */
defineExpose({ focusGuess: () => slider.value?.focus() })

const guessLineY = computed(() => (props.guess === null ? 0 : yOf(props.guess)))
const hitStyle = {
  left: `${((X_NOW - 14) / VB_W) * 100}%`,
  width: `${((HOUSE_W + 28) / VB_W) * 100}%`,
}
</script>

<template>
  <div class="ph" :class="{ 'is-guessing': !revealed, 'is-dragging': dragging }">
    <svg
      ref="svg"
      class="ph-svg"
      :viewBox="`0 0 ${VB_W} ${VB_H}`"
      role="img"
      :aria-label="label"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <pattern
          v-for="tone in ['then', 'now']"
          :id="`ph-brick-${tone}`"
          :key="tone"
          width="16"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <rect width="16" height="12" :class="`ph-brick ph-brick-${tone}`" />
          <path :class="`ph-joint ph-joint-${tone}`" d="M0 0H16M0 6H16M0 0V6M8 6V12" fill="none" />
        </pattern>
      </defs>

      <!-- The scale: one storey is one year of pay. -->
      <g class="ph-scale" aria-hidden="true">
        <text :x="0" :y="10" class="ph-unit">years of pay</text>
        <g v-for="tick in ticks" :key="tick">
          <line :x1="AXIS_X + 4" :x2="VB_W - 4" :y1="yOf(tick)" :y2="yOf(tick)" class="ph-rule" />
          <text :x="AXIS_X" :y="yOf(tick) + 4" class="ph-tick">{{ tick }}</text>
        </g>
      </g>
      <line :x1="AXIS_X + 4" :x2="VB_W - 4" :y1="GROUND" :y2="GROUND" class="ph-ground" />

      <g
        v-for="item in drawn"
        :key="item.house.key"
        class="ph-house"
        :class="[`is-${item.house.key}`, { 'is-ghost': item.house.ghost }]"
        aria-hidden="true"
      >
        <!-- Chimney first, so the roof sits in front of it. -->
        <rect
          class="ph-chimney"
          :x="item.chimneyX"
          :y="item.apexY - 6"
          width="12"
          :height="ROOF * 0.8 + 6"
        />
        <rect
          class="ph-wall"
          :x="item.house.x"
          :y="item.wallTop"
          :width="HOUSE_W"
          :height="item.height"
          :fill="item.house.ghost ? 'none' : `url(#ph-brick-${item.house.key})`"
        />
        <line
          v-for="floor in item.house.ghost ? [] : item.floors"
          :key="floor"
          class="ph-floor"
          :x1="item.house.x"
          :x2="item.house.x + HOUSE_W"
          :y1="floor"
          :y2="floor"
        />
        <g v-if="!item.house.ghost">
          <g v-for="(win, n) in item.windows" :key="n">
            <rect class="ph-window" :x="win.x" :y="win.y" :width="win.w" :height="win.h" />
            <path
              class="ph-sash"
              :d="`M${win.x + win.w / 2} ${win.y}V${win.y + win.h}M${win.x} ${win.y + win.h / 2}H${win.x + win.w}`"
            />
          </g>
          <rect
            class="ph-door"
            :x="item.door.x"
            :y="item.door.y"
            :width="item.door.w"
            :height="item.door.h"
          />
          <circle
            class="ph-knob"
            :cx="item.door.x + item.door.w - 4"
            :cy="item.door.y + item.door.h * 0.55"
            r="1.8"
          />
        </g>
        <polygon class="ph-roof" :points="item.roofPoints" />
      </g>

      <text
        v-if="then === null"
        class="ph-nodata"
        :x="X_THEN + HOUSE_W / 2"
        :y="GROUND - 20"
        text-anchor="middle"
      >
        {{ thenNote }}
      </text>

      <!-- The guess, kept beside the real height once the answer is showing. -->
      <g v-if="revealed && guess !== null" class="ph-guess" aria-hidden="true">
        <line :x1="AXIS_X + 4" :x2="VB_W - 4" :y1="guessLineY" :y2="guessLineY" />
        <text :x="X_NOW + HOUSE_W + 10" :y="guessLineY - 6">Your guess</text>
        <text :x="X_NOW + HOUSE_W + 10" :y="guessLineY + 15">{{ guess.toFixed(1) }}</text>
      </g>

      <!-- The grip on the roof of the right-hand house. -->
      <g
        v-if="!revealed"
        class="ph-grip"
        :class="{ 'is-focused': focused, 'is-set': guessed }"
        aria-hidden="true"
        :transform="`translate(${handle.apexX} ${handle.apexY})`"
      >
        <circle r="16" class="ph-grip-ring" />
        <circle r="12" class="ph-grip-dot" />
        <path d="M-5 -2.5L0 -7.5L5 -2.5M-5 2.5L0 7.5L5 2.5" />
      </g>
    </svg>

    <div
      v-if="!revealed"
      class="ph-hit"
      :style="hitStyle"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
    />

    <input
      v-if="!revealed"
      ref="slider"
      class="sr-only"
      type="range"
      min="0.5"
      :max="top"
      :step="GUESS_STEP"
      :value="sliderValue"
      :aria-label="`Your guess for ${guessName}, in years of pay`"
      :aria-valuetext="guess === null ? 'No guess yet' : spokenGuess(guess)"
      @input="takeGuess"
      @click="takeGuess"
      @focus="onFocus"
      @blur="focused = false"
    />
  </div>
</template>

<style scoped>
.ph {
  position: relative;
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
  user-select: none;
  -webkit-user-select: none;
}
.ph-svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}
/* The range input is hidden, but focusing it scrolls to it: keep it over the right-hand house. */
.ph > input {
  top: 45%;
  left: 60%;
}
.ph-hit {
  position: absolute;
  top: 0;
  bottom: 0;
  cursor: ns-resize;
  touch-action: none;
}

/* --- Scale --- */
.ph-unit,
.ph-tick,
.ph-guess text,
.ph-nodata {
  font-family: var(--wl-sans);
  font-size: 12px;
}
.ph-unit,
.ph-tick {
  fill: var(--wl-ink-muted);
}
.ph-tick {
  text-anchor: end;
}
.ph-rule {
  stroke: var(--wl-rule);
  stroke-width: 1;
  stroke-dasharray: 2 4;
}
.ph-ground {
  stroke: var(--wl-ink);
  stroke-width: 2;
}

/* --- Brick: ink for the year you turned 18, red for today --- */
.ph-brick-then {
  fill: var(--wl-paper-deep);
}
.ph-brick-now {
  fill: var(--wl-red-soft);
}
.ph-joint {
  stroke-width: 0.9;
}
.ph-joint-then {
  stroke: var(--wl-ink-muted);
  stroke-opacity: 0.55;
}
.ph-joint-now {
  stroke: var(--wl-red);
  stroke-opacity: 0.5;
}
.ph-wall {
  stroke: var(--wl-ink);
  stroke-width: 2;
}
.ph-floor {
  stroke: var(--wl-ink);
  stroke-width: 1.6;
}
.ph-window {
  fill: var(--wl-paper);
  stroke: var(--wl-teal);
  stroke-width: 2;
}
.ph-sash {
  stroke: var(--wl-teal);
  stroke-width: 1;
  fill: none;
}
.ph-door {
  fill: var(--wl-red-deep);
  stroke: var(--wl-ink);
  stroke-width: 1.4;
}
.ph-knob {
  fill: var(--wl-gold);
}
.ph-chimney {
  fill: var(--wl-ink-muted);
  stroke: var(--wl-ink);
  stroke-width: 1.4;
}
.ph-roof {
  fill: var(--wl-ink-muted);
  stroke: var(--wl-ink);
  stroke-width: 2;
  stroke-linejoin: round;
}
.is-ghost .ph-wall,
.is-ghost .ph-roof,
.is-ghost .ph-chimney {
  fill: none;
  stroke: var(--wl-ink-muted);
  stroke-dasharray: 6 5;
  stroke-width: 1.6;
}
.ph-nodata {
  fill: var(--wl-ink-muted);
}

/* --- The guess --- */
.ph-guess line {
  stroke: var(--wl-ink);
  stroke-width: 2;
  stroke-dasharray: 7 5;
}
.ph-guess text {
  fill: var(--wl-ink);
  font-weight: 600;
}
.ph-grip-ring {
  fill: var(--wl-paper);
  stroke: var(--wl-red);
  stroke-width: 2;
}
.ph-grip-dot {
  fill: var(--wl-red);
}
.ph-grip path {
  fill: none;
  stroke: var(--wl-paper);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ph-grip.is-focused .ph-grip-ring {
  stroke: var(--wl-ink);
  stroke-width: 4;
}

@media (prefers-reduced-motion: no-preference) {
  .ph-grip:not(.is-set) .ph-grip-ring {
    animation: ph-nudge 1s ease-out 1;
    transform-box: fill-box;
    transform-origin: center;
  }
}
@keyframes ph-nudge {
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.25);
  }
  100% {
    transform: scale(1);
  }
}
</style>
