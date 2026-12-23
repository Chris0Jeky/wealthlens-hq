<script setup lang="ts">
/**
 * NightMapView: England and Wales by night, 1997 to 2025.
 *
 * A council is lit while a typical home there costs less than five years of typical pay. The
 * visitor presses play, or moves the year, and watches the lights change. Tapping a council, or
 * choosing it from the list, shows its own years, and puts it in the address. The build writes a
 * page and a share picture for each council (scripts/council-pages.ts), so its link shows the
 * place in a messenger. Every figure and its source is in src/utils/nightMap.ts.
 *
 * Route: /tools/night-map (with #play the years start at once) and /tools/night-map/<council>; older links end in #<council>
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import {
  ACCESSED,
  BOUNDARY_SOURCE,
  BY_REGION,
  copyText,
  costIn,
  councilMeta,
  COUNCILS,
  countIn,
  COUNTS,
  DARKEST,
  FIRST,
  FULL_FROM,
  LAST,
  lightOf,
  LINE,
  LINE_SOURCE,
  LIT_NOW,
  LONDON,
  MAP,
  MAP_CREDIT,
  placeText,
  RATIO_SOURCE,
  share,
  slugOf,
  story,
  YEARS,
} from "@/utils/nightMap"

const PAGE_URL = `${SITE_URL}/tools/night-map`

const chosenCode = ref("")
const chosen = computed(() => COUNCILS.find((council) => council.code === chosenCode.value))

const MAP_META = {
  title: "The night map: where a home cost under five years' pay",
  description:
    "Every light is a council in England and Wales where a typical home cost less than five years of typical pay. Press play and watch 1997 become 2025. ONS figures.",
  imageAlt:
    "Two maps of England and Wales by night: 1997 with most councils lit and some hatched for want of a figure, 2025 with few lit.",
}
const meta = computed(() => (chosen.value ? councilMeta(chosen.value) : MAP_META))
/** "/leeds", or nothing for the whole map: the end of the page's address and of its picture's. */
const place = computed(() => (chosen.value ? `/${slugOf(chosen.value)}` : ""))

usePageMeta({
  title: computed(() => meta.value.title),
  description: computed(() => meta.value.description),
  url: computed(() => PAGE_URL + place.value),
  image: computed(() => `${SITE_URL}/og/night-map${place.value}.png`),
  imageAlt: computed(() => meta.value.imageAlt),
})

const first = countIn(FIRST)
const last = countIn(LAST)

/* --- The year -------------------------------------------------------------- */

/** Milliseconds a year stays on the screen: the whole run takes about twelve seconds. */
const STEP = 420

const year = ref(FIRST)
const playing = ref(false)
/** Set when a run reaches the last year, to say its count to a screen reader once. */
const ended = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

function stop() {
  clearInterval(timer)
  playing.value = false
}

function play() {
  if (playing.value) return stop()
  ended.value = false
  if (year.value === LAST) year.value = FIRST
  playing.value = true
  timer = setInterval(() => {
    year.value += 1
    if (year.value < LAST) return
    stop()
    ended.value = true
  }, STEP)
}

function setYear(event: Event) {
  stop()
  ended.value = false
  year.value = Number((event.target as HTMLInputElement).value)
}

onBeforeUnmount(stop)

const now = computed(() => countIn(year.value))
const playLabel = computed(() =>
  playing.value ? "Pause" : year.value === LAST ? "Play again" : "Play",
)

/* --- One council ----------------------------------------------------------- */

const copied = ref<{ what: "" | "place" | "figures"; says: string }>({ what: "", says: "" })
async function copy(what: "place" | "figures", text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = { what, says: "Copied" }
  } catch {
    copied.value = { what, says: "Copying was blocked by the browser" }
  }
}

function tapMap(event: MouseEvent) {
  const code = (event.target as Element).getAttribute("data-code")
  if (code) chosenCode.value = code === chosenCode.value ? "" : code
}

onMounted(() => {
  openFromAddress()
  // The front page's "Play" ends here, so the years run at once. Only once: the # goes, so that
  // coming back to the page or loading it again does not start them behind the reader's back.
  if (window.location.hash === "#play") {
    play()
    writeAddress()
  }
  window.addEventListener("hashchange", openFromAddress)
  window.addEventListener("popstate", openFromAddress)
})
onBeforeUnmount(() => {
  window.removeEventListener("hashchange", openFromAddress)
  window.removeEventListener("popstate", openFromAddress)
})

/** Open the council in the path, or in an older link's #. A # like the skip link's is no council. */
function openFromAddress() {
  const { hash, pathname } = window.location
  const inPath = pathname.match(/\/night-map(?:\/([^/]*))?/)
  if (!inPath) return // Back to another page: this one is about to go.
  const named = (slug = "") => COUNCILS.find((council) => slugOf(council) === slug.toLowerCase())
  chosenCode.value = (named(hash.slice(1)) ?? named(inPath[1]))?.code ?? ""
  if (inPath[1] && !chosenCode.value) writeAddress()
}

/** Put the council in the address without adding a step to the back button. */
function writeAddress() {
  const { pathname, search } = window.location
  const move = (path: string) => path.replace(/\/night-map[^?#]*/, `/night-map${place.value}`)
  // The router writes `current` back when the visitor leaves, so it has to say the same.
  const state = window.history.state
  const current = state?.current && move(state.current).replace(/#.*/, "")
  window.history.replaceState(current ? { ...state, current } : state, "", move(pathname) + search)
}

watch(place, () => {
  copied.value = { what: "", says: "" }
  writeAddress()
})

/* --- The drawing ----------------------------------------------------------- */

/** Where London is on the map, and where the larger drawing of it goes: the empty North Sea. */
const LONDON_AT = { x: 1672, y: 1826, width: 233, height: 181 } as const
const ZOOM = 3
const INSET = { x: 1555, y: 60 } as const
const insetMove = `translate(${INSET.x} ${INSET.y}) scale(${ZOOM}) translate(${-LONDON_AT.x} ${-LONDON_AT.y})`

const mapLabel = computed(
  () =>
    `Map of England and Wales in ${year.value}. ${now.value.lit} of ${now.value.known} council ` +
    `areas are lit: a typical home there cost less than ${LINE} years' pay.`,
)
</script>

<template>
  <div class="night">
    <header class="night-head">
      <h1 class="night-title">
        Every light is a place where a typical home cost less than five years' pay
      </h1>
      <p class="night-body">
        England and Wales, council by council. Press play to go from {{ FIRST }} to {{ LAST }}.
      </p>
    </header>

    <div id="play" class="night-stage">
      <div class="night-controls">
        <button type="button" class="night-play" @click="play">{{ playLabel }}</button>
        <div class="night-time">
          <div class="night-bars" aria-hidden="true">
            <span
              v-for="row in COUNTS"
              :key="row.year"
              :class="{ 'is-past': row.year <= year }"
              :style="{ height: `${share(row)}%` }"
            ></span>
          </div>
          <input
            class="night-slider"
            type="range"
            :min="FIRST"
            :max="LAST"
            step="1"
            :value="year"
            aria-label="Year"
            :aria-valuetext="`${year}: ${now.lit} of ${now.known} councils lit`"
            @input="setYear"
          />
          <p class="night-ends" aria-hidden="true">
            <span>{{ FIRST }}</span
            ><span>{{ LAST }}</span>
          </p>
        </div>
      </div>

      <div class="night-sky">
        <div class="night-now">
          <span class="night-year">{{ year }}</span>
          <span class="night-count"
            ><b>{{ now.lit }}</b> of {{ now.known }} lit</span
          >
          <span v-if="chosen" class="night-here"
            ><b>{{ chosen.name }}</b> {{ costIn(chosen, year) }}</span
          >
        </div>

        <svg
          class="night-map"
          :viewBox="`-20 -20 ${MAP.width + 40} ${MAP.height + 40}`"
          role="img"
          :aria-label="mapLabel"
          @click="tapMap"
        >
          <defs>
            <pattern
              id="night-hatch"
              width="26"
              height="26"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <path class="night-hatch-line" d="M0 0V26" />
            </pattern>
          </defs>
          <g class="night-land">
            <path
              v-for="council in COUNCILS"
              :key="council.code"
              :d="council.path"
              :data-code="council.code"
              :class="`is-${lightOf(council, year)}`"
            />
          </g>
          <g v-if="chosen" class="night-chosen">
            <path class="night-casing" :d="chosen.path" />
            <path :d="chosen.path" />
          </g>

          <text
            class="night-inset-name"
            :x="INSET.x + (LONDON_AT.width * ZOOM) / 2"
            :y="INSET.y + LONDON_AT.height * ZOOM + 92"
            text-anchor="middle"
          >
            London, larger
          </text>
          <g class="night-land is-inset" :transform="insetMove">
            <path
              v-for="council in LONDON"
              :key="council.code"
              :d="council.path"
              :data-code="council.code"
              :class="`is-${lightOf(council, year)}`"
            />
            <g v-if="chosen?.code.startsWith('E09')" class="night-chosen">
              <path class="night-casing" :d="chosen.path" />
              <path :d="chosen.path" />
            </g>
          </g>
        </svg>
      </div>

      <p class="sr-only" role="status">
        {{ ended ? `${LAST}: ${last.lit} of ${last.known} councils are lit.` : "" }}
      </p>

      <ul class="night-key">
        <li class="is-lit">Less than {{ LINE }} years' pay</li>
        <li class="is-dark">{{ LINE }} years or more</li>
        <li class="is-none">No figure that year</li>
      </ul>
    </div>

    <section id="find" class="night-find" aria-labelledby="night-find-label">
      <label id="night-find-label" for="night-council" class="night-label"
        >Find a council, or tap one on the map</label
      >
      <select id="night-council" v-model="chosenCode" class="night-select">
        <option value="">Choose a council</option>
        <optgroup v-for="group in BY_REGION" :key="group.region" :label="group.region">
          <option v-for="council in group.councils" :key="council.code" :value="council.code">
            {{ council.name }}
          </option>
        </optgroup>
      </select>
      <div aria-live="polite">
        <div v-if="chosen" class="night-place">
          <h2>{{ chosen.name }}</h2>
          <p>{{ story(chosen) }}</p>
          <div class="night-strip" aria-hidden="true">
            <span v-for="at in YEARS" :key="at" :class="`is-${lightOf(chosen, at)}`"></span>
          </div>
          <p class="night-ends" aria-hidden="true">
            <span>{{ FIRST }}</span
            ><span>{{ LAST }}</span>
          </p>
        </div>
      </div>
      <div v-if="chosen" class="night-actions">
        <button
          type="button"
          class="night-link"
          @click="copy('place', placeText(chosen, PAGE_URL))"
        >
          Copy this with its link
        </button>
        <span class="night-copied" role="status">{{
          copied.what === "place" ? copied.says : ""
        }}</span>
      </div>
    </section>

    <section aria-label="About these figures">
      <p class="night-verdict">
        In {{ FIRST }}, {{ first.lit }} of {{ first.known }} councils were lit. In {{ LAST }},
        {{ last.lit }} of {{ last.known }} were.
      </p>
      <p class="night-body">
        The darkest year was {{ DARKEST.year }}, with {{ DARKEST.lit }} lights. These are the
        {{ last.lit }} lit in {{ LAST }}, some of them after dark years:
      </p>
      <p class="night-lit">{{ LIT_NOW.map((council) => council.name).join(", ") }}.</p>

      <h2 class="night-h2">What a light means</h2>
      <ul class="night-care">
        <li>
          Take the middle price of the homes sold in a council area in the year to September. Divide
          it by the middle full-time pay, before tax, for jobs there, which is not the pay of the
          people who live there. Below
          {{ LINE }}, the light is on. The ONS uses that line as "a broad indicator of
          affordability" <a :href="LINE_SOURCE.url">(ONS)</a>. It is not a rule that lenders follow.
        </li>
        <li>
          A dark council can still have cheaper homes, and a lit one dear ones. The light is about
          the home in the middle.
        </li>
        <li>
          Mortgage rates, deposits and rents are not in it, so it does not show what a home cost
          each month.
        </li>
        <li>
          The map shows land, not people. A large rural council takes more room than a city where
          many more people live.
        </li>
        <li>
          Before {{ FULL_FROM }} the ONS has no figure for some councils, which are hatched. So the
          counts are out of the councils with a figure: {{ first.known }} in {{ FIRST }},
          {{ last.known }} in {{ LAST }}.
        </li>
        <li>
          The ONS worked out the pay of 1997 and 1998 from weekly pay, so be careful with those two
          years. Pay for {{ LAST }} is provisional.
        </li>
        <li>
          Pay comes from a survey, so a council close to the line can go on and off from one year to
          the next.
        </li>
      </ul>

      <div class="night-actions">
        <button type="button" class="night-link" @click="copy('figures', copyText(PAGE_URL))">
          Copy the figures with their source
        </button>
        <span class="night-copied" role="status">{{
          copied.what === "figures" ? copied.says : ""
        }}</span>
      </div>
      <p class="night-body">
        Now guess for one place:
        <router-link to="/tools/year-you-turned-18"
          >the year you turned 18, how many years' pay was a home?</router-link
        >
      </p>
    </section>

    <footer class="night-sources">
      <p>
        Years of pay: <a :href="RATIO_SOURCE.url">{{ RATIO_SOURCE.name }}</a
        >. Accessed {{ ACCESSED }}.
      </p>
      <p>
        The line of {{ LINE }}: <a :href="LINE_SOURCE.url">{{ LINE_SOURCE.name }}</a
        >. Accessed {{ ACCESSED }}.
      </p>
      <p>
        Outlines: <a :href="BOUNDARY_SOURCE.url">{{ BOUNDARY_SOURCE.name }}</a
        >. Accessed {{ ACCESSED }}.
      </p>
      <p>
        Source: Office for National Statistics licensed under the Open Government Licence v3.0.
        {{ MAP_CREDIT }}.
      </p>
    </footer>
  </div>
</template>

<style scoped>
.night {
  --night-sky: #0e0d0b;
  --night-off: #675f52;
  --night-light: #ffcb52;
  --night-text: #f4efe6;
  --night-soft: #b9b1a4;

  max-width: 760px;
  margin: 0 auto;
  padding: 28px 16px 64px;
  color: var(--wl-ink-body);
}
.night :focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.night-stage :focus-visible {
  outline-color: var(--night-text);
}
.night-body a,
.night-care a,
.night-sources a {
  color: var(--wl-red);
  text-decoration: underline;
}
.night-title,
.night-h2,
.night-place h2 {
  font-family: var(--wl-serif);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.12;
  color: var(--wl-ink);
}
.night-title {
  margin: 0 0 12px;
  font-size: clamp(26px, 7vw, 40px);
}
.night-body {
  margin: 0 0 14px;
  font-size: 17px;
  line-height: 1.55;
}

/* --- The stage: always night, in both themes --- */
.night-stage {
  margin: 0 -16px;
  padding: 16px;
  background: var(--night-sky);
  color: var(--night-text);
}
.night-sky {
  position: relative;
}
.night-now {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  pointer-events: none;
}
.night-year {
  font-family: var(--wl-serif);
  font-size: clamp(52px, 15vw, 104px);
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 0.95;
  font-variant-numeric: tabular-nums;
}
.night-count {
  font-size: clamp(16px, 4.4vw, 24px);
  color: var(--night-soft);
}
.night-count b {
  color: var(--night-light);
}
.night-here {
  /* Narrow enough to stay in the Irish Sea, left of the land. */
  width: min(30vw, 200px);
  margin-top: 12px;
  font-size: clamp(14px, 3.7vw, 18px);
  line-height: 1.3;
  color: var(--night-soft);
}
.night-here b {
  display: block;
  color: var(--night-text);
}
.night-map {
  display: block;
  width: 100%;
  margin: 0 auto;
}
.night-land > path {
  stroke: var(--night-sky);
  stroke-width: 4;
  cursor: pointer;
  transition: fill 0.5s;
}
.night-land.is-inset > path {
  stroke-width: 1.6;
}
.night-land .is-lit {
  fill: var(--night-light);
}
.night-land .is-dark {
  fill: var(--night-off);
}
.night-land .is-none {
  fill: url("#night-hatch");
}
.night-hatch-line {
  stroke: #857c6e;
  stroke-width: 9;
}
/* White on a dark casing, so that it shows among lit councils too. */
.night-chosen path {
  fill: none;
  stroke: #fff;
  stroke-width: 3px;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.night-chosen .night-casing {
  stroke: var(--night-sky);
  stroke-width: 7px;
}
.night-inset-name {
  font-size: 80px;
  fill: var(--night-soft);
}

.night-controls {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 16px;
}
.night-play {
  flex: none;
  min-width: 104px;
  min-height: 52px;
  margin-bottom: 14px;
  border: 0;
  border-radius: 3px;
  background: var(--night-light);
  color: #111;
  font-size: 17px;
  font-weight: 600;
  cursor: pointer;
}
.night-time {
  flex: 1;
  min-width: 0;
}
/* Inset by half the slider's handle, so that each bar stands over its year. */
.night-bars {
  display: grid;
  grid-template-columns: repeat(29, 1fr);
  gap: 1px;
  align-items: end;
  height: 44px;
  padding: 0 2px;
}
.night-bars span {
  background: var(--night-off);
}
.night-bars .is-past {
  background: var(--night-light);
}
.night-slider {
  display: block;
  width: 100%;
  height: 32px;
  margin: 0;
  accent-color: var(--night-light);
  cursor: pointer;
}
.night-ends {
  display: flex;
  justify-content: space-between;
  margin: 0;
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.night-stage .night-ends {
  color: var(--night-soft);
}
.night-key {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 18px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
  font-size: 14px;
  line-height: 1.7;
}
.night-key li::before {
  display: inline-block;
  width: 13px;
  height: 13px;
  margin-right: 7px;
  border: 1px solid #857c6e;
  vertical-align: -1px;
  content: "";
}
.night-key .is-lit::before {
  border-color: var(--night-light);
  background: var(--night-light);
}
.night-key .is-dark::before {
  background: var(--night-off);
}
.night-key .is-none::before,
.night-strip .is-none {
  background: repeating-linear-gradient(135deg, #857c6e 0 1.5px, transparent 1.5px 4px);
}

/* --- One council --- */
.night-find {
  margin: 24px 0 28px;
}
.night-label {
  display: block;
  margin-bottom: 6px;
  font-size: 15px;
  font-weight: 600;
  color: var(--wl-ink);
}
.night-select {
  width: 100%;
  min-height: 48px;
  padding: 0 12px;
  border: 1px solid var(--wl-ink);
  border-radius: 3px;
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 16px;
}
.night-place {
  margin-top: 14px;
  padding: 14px 16px;
  border: 1px solid var(--wl-ink);
  background: var(--wl-card);
}
.night-place h2 {
  margin: 0 0 6px;
  font-size: 24px;
}
.night-place p {
  margin: 0 0 10px;
  font-size: 16px;
  line-height: 1.5;
}
.night-place .night-ends {
  margin: 4px 0 0;
  font-size: 13px;
}
.night-strip {
  display: grid;
  grid-template-columns: repeat(29, 1fr);
  gap: 2px;
  padding: 6px;
  background: var(--night-sky);
}
.night-strip span {
  height: 22px;
}
.night-strip .is-lit {
  background: var(--night-light);
}
.night-strip .is-dark {
  background: var(--night-off);
}

/* --- Words --- */
.night-verdict {
  margin: 0 0 20px;
  padding: 14px 16px;
  border-left: 4px solid var(--wl-ink);
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 19px;
  line-height: 1.45;
}
.night-lit {
  margin: 0 0 12px;
  font-size: 16px;
  line-height: 1.55;
  color: var(--wl-ink);
}
.night-h2 {
  margin: 32px 0 10px;
  padding-top: 12px;
  border-top: 2px solid var(--wl-ink);
  font-size: 24px;
}
.night-care {
  margin: 0 0 16px;
  padding-left: 20px;
  list-style: disc;
  font-size: 16px;
  line-height: 1.55;
}
.night-care li {
  margin-bottom: 10px;
}
.night-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 20px;
  margin: 8px 0 12px;
}
.night-link {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wl-red);
  font-size: 15px;
  text-decoration: underline;
  cursor: pointer;
}
.night-copied {
  font-size: 14px;
  color: var(--wl-ink-muted);
}
.night-sources {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--wl-rule);
  font-size: 13px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
  overflow-wrap: anywhere;
}
.night-sources p {
  margin: 0 0 6px;
}

@media (min-width: 800px) {
  /* The whole map and its controls on one screen. */
  .night-map {
    height: max(460px, calc(100vh - 290px));
  }
  .night-stage {
    margin: 0;
    padding: 24px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .night-land > path {
    transition: none;
  }
}
</style>
