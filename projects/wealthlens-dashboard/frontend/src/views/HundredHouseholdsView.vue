<script setup lang="ts">
/**
 * /story: a hundred households, a thousand coins.
 *
 * One 3D scene fills the screen and stays there while the reader scrolls (or taps
 * Next). Each step of src/story/beats.ts moves the coins and the camera and swaps
 * the card of text. All the text is ordinary HTML in reading order, so the story
 * reads in full without the picture, without WebGL and without scripts.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { useReducedMotion } from "@/composables/useReducedMotion"
import { SITE_URL } from "@/constants/site"
import { WAS_ACCREDITATION_LOSS, WAS_PENSION_CORRECTION } from "@/constants/wasCaveat"
import { matchSlots, placementOf, restack, type Placement } from "@/story/assign"
import { BEATS, haveLess, pounds, SOURCES, type Reader } from "@/story/beats"
import type { Rect, StoryScene } from "@/story/scene"
import {
  adultCoins,
  COMPONENTS,
  COMPONENT_PERCENT,
  EQUAL_SLOTS,
  FIRST_YEAR,
  HOUSEHOLD_COINS,
  householdForPercentile,
  LAST_YEAR,
  REAL_SLOTS,
  ROW_COINS,
  sharesFor,
  YEAR_SHARES,
} from "@/story/storyData"
import { isPrerendering } from "@/utils/observatory"
import { isUnfinishedPounds, parsePounds } from "@/utils/parsePounds"
import { percentileOfWealth, WAS_ROUND_8, wealthAtPercentile } from "@/utils/wealthDistribution"

usePageMeta({
  title: "A hundred households, a thousand coins",
  description:
    "All the household wealth in Great Britain as 1,000 coins under 100 households, one of them yours. A two-minute interactive story from ONS and World Inequality Database figures.",
  url: `${SITE_URL}/story`,
  image: `${SITE_URL}/og/story.png`,
  imageAlt: "A hundred pegs on stacks of coins, low at the front and towering at the back.",
  twitterCard: "summary_large_image",
})

const PART_NAMES: Record<(typeof COMPONENTS)[number], string> = {
  property: "Property",
  pension: "Private pensions",
  savings: "Savings and investments",
  belongings: "Belongings",
}

const { prefersReducedMotion } = useReducedMotion()

const story = useTemplateRef<HTMLElement>("story")
const stage = useTemplateRef<HTMLElement>("stage")
const canvas = useTemplateRef<HTMLCanvasElement>("canvas")
const cardList = useTemplateRef<HTMLElement>("cardList")
const opening = useTemplateRef<HTMLElement>("opening")
const track = useTemplateRef<HTMLElement>("track")
// Refs inside v-for come back in no fixed order, so read the lists from their parents.
const cardAt = (i: number) => cardList.value?.children[i] as HTMLElement | undefined
const marks = () => Array.from(track.value?.children ?? []) as HTMLElement[]

/** The live, one-card-at-a-time layout. Off until mounted, so plain HTML still reads. */
const live = ref(false)
const failed = ref(false)
const scene = shallowRef<StoryScene | null>(null)
const active = ref(0)
/** 0 to 1 through the active step. */
const progress = ref(0)

const beat = computed(() => BEATS[active.value])

// ------------------------------------------------------------------ the reader

const MIDDLE = 50
const reader = reactive<Reader>({
  household: MIDDLE,
  wealth: WAS_ROUND_8.median,
  chosen: false,
})
/** Slider position, 0 to 100: the percentile. */
const place = ref(MIDDLE)
const typed = ref("")
/** An amount the reader typed is exact; the slider's amounts are estimates. */
const exact = ref(false)

function stand(percentile: number, wealth: number) {
  reader.household = householdForPercentile(percentile)
  reader.wealth = wealth
  reader.chosen = true
}

function onSlide() {
  const p = Number(place.value)
  const wealth = wealthAtPercentile(p)
  typed.value = ""
  unread.value = false
  exact.value = false
  stand(p, wealth)
  remember()
}

/** Where the reader last stood on purpose: the slider, or an amount they finished typing. */
let settled = { ...reader, place: MIDDLE, exact: false }
function remember() {
  settled = { ...reader, place: place.value, exact: exact.value }
}
/** "50.000,00" passes through "50.00", and must not leave them standing at £50. */
function restore() {
  const { place: at, exact: wasExact, ...before } = settled
  Object.assign(reader, before)
  place.value = at
  exact.value = wasExact
}

/**
 * £294,000, 294k and 1.5m all read. Anything else gives null, "50.000,00" and "1,5m" included:
 * dropping their commas would turn them into £50 and £15m.
 */
function readAmount(text: string): number | null {
  const [, number = text, unit] = /^(.*\d)\s*([km])$/i.exec(text.trim()) ?? []
  const zeros = { k: 3, m: 6 }[unit?.toLowerCase() ?? ""] ?? 0
  const amount = parsePounds(number, zeros || 2)
  return amount === null ? null : Math.round(amount * 10 ** zeros)
}
const unread = ref(false)
/** An empty box is not a mistake, and neither is a sign on its own. */
const isMisread = () => readAmount(typed.value) === null && !/^[-+£\s]*$/.test(typed.value)

function onType() {
  const wealth = readAmount(typed.value)
  // "50,0" is on its way to "50,000", so it only counts as a mistake once the reader is done.
  unread.value = isMisread() && !isUnfinishedPounds(typed.value)
  if (wealth === null) {
    // Wrong or rubbed out; "50,0" keeps the £50 it has reached so far.
    if (unread.value || !isMisread()) restore()
    return
  }
  const p = percentileOfWealth(wealth)
  // The slider moves in half steps; round down so it never shows a place not yet reached.
  place.value = Math.floor(p * 2 + 1e-6) / 2
  exact.value = true
  stand(p, wealth)
}

function onLeave() {
  unread.value = isMisread()
  if (unread.value) restore()
  else if (readAmount(typed.value) !== null) remember()
}

const readerLine = computed(() => {
  if (reader.wealth <= 0) return "Nothing, or more owed than owned: the front of the line."
  if (reader.household >= 99) return "Among the wealthiest 1 in 100 households."
  return `About ${haveLess(reader)} in every 100 households have less.`
})
const readerAmount = computed(() => {
  if (exact.value)
    return `${reader.wealth < 0 ? "-" : ""}£${Math.abs(Math.round(reader.wealth)).toLocaleString("en-GB")}`
  return reader.household >= 99 ? `${pounds(WAS_ROUND_8.p99)} or more` : pounds(reader.wealth)
})

// -------------------------------------------------------------------- pictures

const equal = placementOf(EQUAL_SLOTS)
const real = matchSlots(EQUAL_SLOTS, REAL_SLOTS)
/** Every year's stacks, worked back from the latest so scrubbing is repeatable. */
const byYear = new Map<number, Placement>()
{
  let at = real
  for (const share of [...YEAR_SHARES].reverse()) {
    at = restack(at, adultCoins(share))
    byYear.set(share.year, at)
  }
}

/** Share of the years step spent standing still at each end. */
const HOLD = 0.1
const year = computed(() => {
  if (beat.value.id !== "years") return LAST_YEAR
  // Hold on 1900 for a moment, and on today at the end.
  const t = Math.min(1, Math.max(0, (progress.value - HOLD) / (1 - 2 * HOLD)))
  return sharesFor(Math.round(FIRST_YEAR + t * (LAST_YEAR - FIRST_YEAR))).year
})
const yearShare = computed(() => sharesFor(year.value))
const yearCoins = computed(() => adultCoins(yearShare.value))

/** Heights for the plain bars shown when the scene cannot run. */
const fallbackBars = computed(() => {
  const kind = beat.value.coins
  const counts =
    kind === "real" ? HOUSEHOLD_COINS : kind === "years" ? yearCoins.value : Array(100).fill(10)
  const max = Math.max(...counts)
  return counts.map((n: number) => (n / max) * 100)
})

// ----------------------------------------------------------------------- scene

let shownCoins = ""
let started = false

/** Text beside the picture (desktop, and a phone on its side) or under it. Same rule as the styles. */
const isBeside = () =>
  window.matchMedia?.("(min-width: 900px), (min-width: 600px) and (max-height: 500px)").matches ??
  false

const headHeight = () => document.querySelector<HTMLElement>(".masthead")?.offsetHeight ?? 0
/** The header's lower edge before any scrolling: lower than its height while the Beta bar shows. */
let storyTop = 0

function freeArea(): Rect {
  const w = stage.value!.clientWidth
  const h = stage.value!.clientHeight
  const top = active.value === 0 ? Math.max(headHeight(), storyTop) : headHeight()
  if (isBeside()) {
    // The card column, then room to breathe.
    const list = cardList.value
    const left = (list?.offsetLeft ?? 48) + (list?.offsetWidth ?? 416) + 40
    return { left, top: top + 30, width: w - left - 24, height: h - top - 54 }
  }
  const card = cardAt(active.value)
  const bottom = card ? card.offsetHeight + 80 : h * 0.4
  // Leave room for the title on the first step and for labels above the tallest peg.
  const from = top + (active.value === 0 ? (opening.value?.offsetHeight ?? 0) + 6 : 26)
  return { left: 0, top: from, width: w, height: Math.max(120, h - from - bottom) }
}

function show(first = false) {
  const s = scene.value
  if (!s || !live.value) return
  const b = beat.value
  s.setColours(Boolean(b.byPart))
  s.setPegs(Boolean(b.pegs))
  s.setYou(b.you ? reader.household : null)
  s.setFocus(b.focus ?? null)
  const key = b.coins === "years" ? `y${year.value}` : b.coins
  if (key !== shownCoins) {
    const next = b.coins === "real" ? real : b.coins === "years" ? byYear.get(year.value)! : equal
    s.setCoins(next, started ? "move" : "rain")
    started = true
    shownCoins = key
  }
  const free = freeArea()
  s.setShot(b.shot(reader), free, first ? 0 : 1.7)
  yearBottom.value = `${stage.value!.clientHeight - free.top - free.height + 6}px`
}

const yearBottom = ref("40%")
const labels = computed(() => beat.value.labels?.(reader) ?? [])
const labelBox = useTemplateRef<HTMLElement>("labelBox")
const yearTag = useTemplateRef<HTMLElement>("yearTag")

function placeLabels() {
  const s = scene.value
  if (!s || !stage.value || !live.value) return
  const w = stage.value.clientWidth
  labels.value.forEach((label, i) => {
    const el = labelBox.value?.children[i] as HTMLElement | undefined
    if (!el) return
    const at = s.project(label.household, label.coins)
    if (!at) {
      el.style.visibility = "hidden"
      return
    }
    const half = el.offsetWidth / 2 + 8
    const x = Math.min(w - half, Math.max(half, at.x))
    const y = Math.max(headHeight() + el.offsetHeight + 14, at.y)
    el.style.visibility = "visible"
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
    el.style.setProperty("--tail", `${at.x - x}px`)
  })
  drawTrail(s)
}

/**
 * The tower's own history: a line whose height at each year is the height the
 * tower had, measured in the same scene, ending at the tower itself.
 */
const trail = ref("")
const trailEnd = reactive({ x: 0, y: 0, tower: 0 })
const TRAIL_LEFT = 20
function drawTrail(s: StoryScene) {
  if (beat.value.id !== "years") {
    trail.value = ""
    return
  }
  const top = s.project(99)
  if (!top) return
  if (yearTag.value) {
    yearTag.value.style.visibility = "visible"
    yearTag.value.style.transform = `translate(${top.x}px, ${top.y}px) translate(-50%, -100%)`
  }
  const right = top.x - 26
  const left = isBeside() ? freeArea().left + 10 : TRAIL_LEFT
  const points = YEAR_SHARES.filter((r) => r.year <= year.value).map((r) => {
    const x = left + ((r.year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * (right - left)
    const y = s.project(99, Math.round(r.top1 * 10))?.y ?? 0
    return [x, y, r.year] as const
  })
  // The line breaks where the source has no data (1915 to 1918, 1942 to 1945).
  trail.value = points
    .map(([x, y, at], i) => {
      const joined = i > 0 && at - points[i - 1][2] === 1
      return `${joined ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join("")
  const [x, y] = points[points.length - 1]
  Object.assign(trailEnd, { x, y, tower: top.x })
}

// --------------------------------------------------------------------- scrolling

/** The reading line, half-way down the picture. An address bar that comes and goes does not move it. */
const halfway = () => (stage.value?.clientHeight || window.innerHeight) * 0.5

function onScroll() {
  if (kept) return
  if (!live.value) return onPlainScroll()
  const steps = marks()
  if (!steps.length) return
  checkHeading()
  const line = halfway()
  let index = 0
  steps.forEach((el, i) => {
    if (el.getBoundingClientRect().top <= line) index = i
  })
  const box = steps[index].getBoundingClientRect()
  passed = index === steps.length - 1 && box.bottom < line
  active.value = index
  progress.value = Math.min(1, Math.max(0, (line - box.top) / box.height))
}

/** On the plain page, remember which card is being read, for when the picture comes back. */
function onPlainScroll() {
  const line = headHeight() + 60
  const cards = Array.from(cardList.value?.children ?? [])
  let index = 0
  cards.forEach((el, i) => {
    if (el.getBoundingClientRect().top <= line) index = i
  })
  passed = (cards[cards.length - 1]?.getBoundingClientRect().bottom ?? line) < line
  if (index === active.value) return
  active.value = index
  progress.value = 0
}

/** True once the reader has scrolled on to what follows the story. */
let passed = false

const motion = (): ScrollBehavior => (prefersReducedMotion.value ? "auto" : "smooth")

/** Where Next and Back stop: every step once, and the long one at four of its years. */
const STOPS: readonly { beat: number; at: number; year?: number }[] = BEATS.flatMap(
  (b, beatIndex) =>
    b.id === "years"
      ? [FIRST_YEAR, 1950, 1984, LAST_YEAR].map((y) => ({
          beat: beatIndex,
          at: HOLD + ((y - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * (1 - 2 * HOLD),
          year: y,
        }))
      : [{ beat: beatIndex, at: 0 }],
)
const firstStop = (index: number) => STOPS.findIndex((s) => s.beat === index)

/** The stop a button is on its way to, so a quick second press counts from there. */
let heading: number | null = null
let headingUntil = 0
/** Pixels still to go, to notice when the page moves some other way (Home key, scroll bar). */
let gap = Infinity
/** Read out after a button press; scrolling by hand stays quiet. */
const said = ref("")

const onTheWay = () => heading !== null && performance.now() < headingUntil

/** How close counts as standing on a stop. One year is 0.0064 of the long step. */
const AT_STOP = 0.002

/** Where the reader is, or is being held while the layout settles. */
const reading = () => kept ?? { beat: active.value, at: progress.value }

function currentStop(): number {
  if (heading !== null && onTheWay()) return heading
  const now = reading()
  let found = 0
  STOPS.forEach((s, i) => {
    const here = s.beat === now.beat && s.at <= now.at + AT_STOP
    if (s.beat < now.beat || here || i === firstStop(now.beat)) found = i
  })
  return found
}

/** Where the page has to be scrolled for a point `at` (0 to 1) of a step. */
function scrollFor(beatIndex: number, at: number): number | null {
  const el = marks()[beatIndex]
  if (!el) return null
  if (beatIndex === 0 && at === 0) return 0
  const box = el.getBoundingClientRect()
  return box.top + window.scrollY - halfway() + Math.max(24, at * box.height)
}

const afterTitle = useTemplateRef<HTMLElement>("afterTitle")
function goToStop(index: number) {
  const stop = STOPS[index]
  const top = stop ? scrollFor(stop.beat, stop.at) : null
  if (top === null) {
    takeOver()
    afterTitle.value?.focus({ preventScroll: true })
    document.getElementById("after-story")?.scrollIntoView({ behavior: motion() })
    return
  }
  heading = index
  headingUntil = performance.now() + (prefersReducedMotion.value ? 100 : 1200)
  gap = Infinity
  // Pressed while a turned phone settles: hold the new stop, not the old place.
  if (kept) kept = { beat: stop.beat, at: stop.at }
  window.scrollTo({ top, behavior: motion() })
}

/** Forget the button's target once the page arrives, or moves away from it. */
function checkHeading() {
  const stop = heading === null ? undefined : STOPS[heading]
  const top = stop ? scrollFor(stop.beat, stop.at) : null
  if (top === null) return
  const left = Math.abs(top - window.scrollY)
  if (left < 2 || left > gap + 40) letGo()
  gap = Math.min(gap, left)
}

const nextButton = useTemplateRef<HTMLButtonElement>("nextButton")
function press(by: 1 | -1) {
  const from = currentStop()
  const here = STOPS[from]
  // Part-way through the years, Back first returns to the last year it stopped at.
  const past = !onTheWay() && here.year !== undefined && reading().at > here.at + AT_STOP
  const index = Math.max(0, by === -1 && past ? from : from + by)
  goToStop(index)
  const stop = STOPS[index]
  if (!stop) return
  const title = BEATS[stop.beat].title(reader)
  said.value = stop.year
    ? `${title} ${stop.year}: ${adultCoins(sharesFor(stop.year))[99]} coins`
    : title
  // Back disappears on the first step: do not leave the keyboard on a hidden button.
  if (index === 0) nextButton.value?.focus()
}
/** Forget where a button was heading. */
function letGo() {
  heading = null
}
/** The reader is scrolling: forget the button's target, and any place being held. */
function takeOver() {
  letGo()
  kept = null
}
const SCROLL_KEYS = ["Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown"]
function onKey(event: KeyboardEvent) {
  if (SCROLL_KEYS.includes(event.key)) takeOver()
}
/** The page came to rest short of the button's target (a dragged scroll bar): start from here. */
function onScrollEnd() {
  const at = window.scrollY
  // A second press replaces the first scroll and can end it too, so look again in a moment.
  window.setTimeout(() => {
    if (window.scrollY === at) letGo()
  }, 100)
}

/** Links and inputs in cards that are not showing leave the tab order. */
const tab = (index: number) => (live.value && index !== active.value ? -1 : undefined)

/** Too short for a picture and a card together (a small phone on its side, high zoom): plain page. */
const roomy = () =>
  window.matchMedia?.("(min-height: 440px), (min-width: 600px) and (min-height: 300px)").matches ??
  true
let size = { width: 0, height: 0 }
/** The place to return to while the page is being laid out for a new size. */
let kept: { beat: number; at: number } | null = null
let frame = 0
async function onResize() {
  const before = size
  size = { width: window.innerWidth, height: window.innerHeight }
  // A phone's address bar sliding away also counts as a resize: leave the scroll alone then.
  const turned = size.width !== before.width || Math.abs(size.height - before.height) > 120
  const relaid = live.value !== roomy()
  if (turned || relaid) {
    // Past the story, or above its first step, the browser keeps the place well enough.
    if (!kept && !passed && (active.value > 0 || progress.value > 0)) {
      const stop = heading !== null && onTheWay() ? STOPS[heading] : null
      kept = stop ?? { beat: active.value, at: progress.value }
    }
    letGo()
    // The steps take their new height a few frames after this event, so hold for a moment.
    cancelAnimationFrame(frame)
    const until = performance.now() + 400
    const hold = () => {
      goBack()
      if (kept && performance.now() < until) frame = requestAnimationFrame(hold)
      else arrive()
    }
    frame = requestAnimationFrame(hold)
  }
  if (relaid) {
    live.value = roomy()
    document.documentElement.classList.toggle("story-open", live.value)
    await nextTick()
  }
  settle()
  onScroll()
}
function goBack() {
  if (!kept) return
  if (!live.value) return cardAt(kept.beat)?.scrollIntoView({ behavior: "instant" })
  const top = scrollFor(kept.beat, kept.at)
  if (top !== null && Math.abs(top - window.scrollY) > 1)
    window.scrollTo({ top, behavior: "instant" })
}
function arrive() {
  kept = null
  onScroll()
  freeKeyboard()
}

/** Measure what sits above the story, so the scene can start at the top of the screen. */
function settle() {
  const el = story.value
  if (!el) return
  storyTop = el.getBoundingClientRect().top + window.scrollY
  el.style.setProperty("--story-top", `${storyTop}px`)
  el.style.setProperty("--story-head", `${headHeight()}px`)
}

/** The Beta bar above the header arrives late, wraps on a phone and leaves once answered. */
let barWatcher: ResizeObserver | null = null
function watchBar() {
  const bar = document.querySelector("[data-pulseboard-bar]")
  if (!bar || typeof ResizeObserver === "undefined") return
  barWatcher = new ResizeObserver(() => {
    settle()
    show(true)
  })
  barWatcher.observe(bar)
}

/**
 * False while the plain page turns into the live one. The cards jump to their places then;
 * faded, all thirteen would show on top of each other for a moment.
 */
const ready = ref(false)

let resizer: ResizeObserver | null = null
let watcher: IntersectionObserver | null = null
let themes: MutationObserver | null = null

function readTheme() {
  const paper = getComputedStyle(document.body).backgroundColor
  const [r, g, b] = (paper.match(/[\d.]+/g) ?? ["244", "239", "230"]).map(Number)
  scene.value?.setTheme({ paper, dark: r * 0.3 + g * 0.6 + b * 0.1 < 110 })
}

onMounted(async () => {
  // The prerendered page keeps every card in reading order (see scripts/prerender.ts).
  if (isPrerendering()) return
  live.value = roomy()
  size = { width: window.innerWidth, height: window.innerHeight }
  document.documentElement.classList.toggle("story-open", live.value)
  settle()
  watchBar()
  window.addEventListener("resize", onResize)
  window.addEventListener("wheel", takeOver, { passive: true })
  window.addEventListener("touchmove", takeOver, { passive: true })
  window.addEventListener("keydown", onKey)
  window.addEventListener("scrollend", onScrollEnd)
  window.addEventListener("scroll", onScroll, { passive: true })
  await nextTick()
  onScroll()
  requestAnimationFrame(() => requestAnimationFrame(() => (ready.value = true)))
  try {
    const { StoryScene: Scene } = await import("@/story/scene")
    if (!canvas.value || !stage.value) return
    const s = new Scene(
      canvas.value,
      EQUAL_SLOTS.map((slot) => slot.component),
    )
    scene.value = s
    s.still = prefersReducedMotion.value
    readTheme()
    s.onFrame = placeLabels
    canvas.value.addEventListener("webglcontextlost", dropScene, { once: true })
    const fit = () => {
      if (!live.value || !scene.value) return
      settle()
      s.resize(
        stage.value!.clientWidth,
        stage.value!.clientHeight,
        freeArea(),
        window.devicePixelRatio,
      )
    }
    fit()
    show(true)
    resizer = new ResizeObserver(() => {
      fit()
      show(true)
    })
    resizer.observe(stage.value)
    watcher = new IntersectionObserver(([entry]) => s.setPaused(!entry.isIntersecting))
    watcher.observe(stage.value)
    themes = new MutationObserver(readTheme)
    themes.observe(document.documentElement, { attributeFilter: ["class", "data-theme"] })
  } catch {
    // No WebGL, or the scene could not load: the bars and the text carry the story.
    failed.value = true
  }
})

function stopScene() {
  resizer?.disconnect()
  watcher?.disconnect()
  themes?.disconnect()
  scene.value?.dispose()
  scene.value = null
}
/** The browser took the graphics away: carry on with the bars. */
function dropScene() {
  stopScene()
  failed.value = true
}

onBeforeUnmount(() => {
  document.documentElement.classList.remove("story-open")
  window.removeEventListener("scroll", onScroll)
  window.removeEventListener("resize", onResize)
  window.removeEventListener("wheel", takeOver)
  window.removeEventListener("touchmove", takeOver)
  window.removeEventListener("keydown", onKey)
  window.removeEventListener("scrollend", onScrollEnd)
  cancelAnimationFrame(frame)
  barWatcher?.disconnect()
  stopScene()
})

watch([active, year, () => reader.household, () => reader.chosen], async () => {
  await nextTick()
  show()
  placeLabels()
})
// A card that leaves must not keep the keyboard: typing would still change the reader's place.
function freeKeyboard() {
  const held = document.activeElement
  if (!live.value || !held || !cardList.value?.contains(held)) return
  if (!cardAt(active.value)?.contains(held)) nextButton.value?.focus({ preventScroll: true })
}
watch(active, freeKeyboard, { flush: "post" })
watch(prefersReducedMotion, (still) => {
  if (scene.value) scene.value.still = still
})

const rows = ROW_COINS.map((n, i) => ({
  row: i + 1,
  coins: n,
  from: i === 0 ? null : wealthAtPercentile(i * 10),
}))
const yearRows = [1900, 1925, 1950, 1975, 1984, 2000, LAST_YEAR].map((y) => {
  const coins = adultCoins(sharesFor(y))
  const top = Math.round(sharesFor(y).top10 * 10)
  return { year: y, one: coins[99], nine: top - coins[99], ninety: 1000 - top }
})
</script>

<template>
  <div ref="story" class="story" :class="{ 'is-live': live, 'is-ready': ready }">
    <section class="story-run" aria-labelledby="story-title">
      <div ref="stage" class="stage">
        <canvas v-show="!failed" ref="canvas" class="scene" aria-hidden="true"></canvas>
        <div v-if="live && failed" class="bars" aria-hidden="true">
          <i
            v-for="(h, i) in fallbackBars"
            :key="i"
            :class="{ mine: beat.you && i === reader.household }"
            :style="{ height: `${Math.max(0.6, h)}%` }"
          ></i>
        </div>

        <div v-if="live && scene" ref="labelBox" class="labels" aria-hidden="true">
          <span
            v-for="label in labels"
            :key="label.text"
            class="label"
            :class="{ 'label--you': label.tone === 'you' }"
            >{{ label.text }}</span
          >
          <span v-if="beat.id === 'years'" ref="yearTag" class="label"
            >{{ yearCoins[99] }} coins</span
          >
        </div>

        <template v-if="live && beat.id === 'years'">
          <svg v-if="scene" class="trail" aria-hidden="true">
            <path :d="trail" />
            <line :x1="trailEnd.x" :x2="trailEnd.tower" :y1="trailEnd.y" :y2="trailEnd.y" />
            <circle :cx="trailEnd.x" :cy="trailEnd.y" r="4" />
          </svg>
          <p
            class="year"
            :class="{ 'year--bars': !scene }"
            aria-hidden="true"
            :style="scene ? { bottom: yearBottom } : undefined"
          >
            {{ year }}
          </p>
        </template>

        <header ref="opening" class="opening" :class="{ away: active > 0 || progress > 0.72 }">
          <p class="kicker">Two minutes, two sources</p>
          <h1 id="story-title">A hundred households, a thousand coins</h1>
        </header>

        <ol ref="cardList" class="cards">
          <li v-for="(b, i) in BEATS" :key="b.id" class="card" :class="{ on: i === active }">
            <h2>{{ b.title(reader) }}</h2>
            <p class="body">{{ b.body(reader) }}</p>

            <ul v-if="b.id === 'made-of'" class="parts" role="list">
              <li v-for="(c, k) in COMPONENTS" :key="c" :class="`part part--${c}`">
                {{ PART_NAMES[c] }} <b>{{ COMPONENT_PERCENT[k] }}%</b>
              </li>
            </ul>

            <div v-if="b.id === 'you'" class="ask">
              <p class="ask-out" aria-live="polite">
                <strong>{{ readerAmount }}</strong>
                <span>{{ readerLine }}</span>
              </p>
              <label class="ask-slide">
                <span class="sr-only">Your household's total wealth, by place in the line</span>
                <input
                  v-model.number="place"
                  type="range"
                  min="0"
                  max="100"
                  step="0.5"
                  :tabindex="tab(i)"
                  :aria-valuetext="`${readerAmount}. ${readerLine}`"
                  @input="onSlide"
                />
              </label>
              <label class="ask-type">
                <span>Or type it</span>
                <span class="money"
                  >£<input
                    v-model="typed"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    placeholder="150,000"
                    :tabindex="tab(i)"
                    :aria-invalid="unread"
                    aria-describedby="ask-unread"
                    @input="onType"
                    @change="onLeave"
                    @blur="onLeave"
                /></span>
              </label>
              <p id="ask-unread" class="ask-unread" role="status">
                {{ unread ? "That is not an amount this can read. Try 150,000 or 1.5m." : "" }}
              </p>
            </div>

            <details class="source" @toggle="show()">
              <summary :tabindex="tab(i)">
                <span class="source-name">{{ SOURCES[b.source].name }}</span>
                <span>{{ SOURCES[b.source].period }}, {{ SOURCES[b.source].who }}</span>
              </summary>
              <p>
                {{ b.leavesOut }}
                <a :href="SOURCES[b.source].url" target="_blank" rel="noopener" :tabindex="tab(i)"
                  >Open the source</a
                >
                (accessed {{ SOURCES[b.source].accessed }}).
              </p>
            </details>
          </li>
        </ol>

        <div v-if="live" class="controls">
          <button type="button" class="step" :disabled="active === 0" @click="press(-1)">
            Back
          </button>
          <span class="dots" aria-hidden="true"
            ><i v-for="(b, i) in BEATS" :key="b.id" :class="{ on: i <= active }"></i
          ></span>
          <button ref="nextButton" type="button" class="step step--next" @click="press(1)">
            {{ active === BEATS.length - 1 ? "Read on" : active === 0 ? "Start" : "Next" }}
          </button>
        </div>
        <p class="sr-only" aria-live="polite">{{ said }}</p>
      </div>

      <div v-if="live" ref="track" class="track" aria-hidden="true">
        <div v-for="b in BEATS" :key="b.id" :style="{ height: `${b.length * 100}svh` }"></div>
      </div>
    </section>

    <section id="after-story" class="after" aria-labelledby="after-title">
      <h2 id="after-title" ref="afterTitle" tabindex="-1">What these numbers do not say</h2>
      <ul class="limits">
        <li>
          <b>How anyone came by it.</b> The coins count what households have. They do not say
          whether it was earned, saved, inherited or came from rising prices.
        </li>
        <li>
          <b>Where people are in life.</b> Wealth usually builds with age. Median wealth peaks where
          the head of the household is 65 to 74.
        </li>
        <li>
          <b>How well people live.</b> Income, rent, health, state pensions and public services are
          not in the coins.
        </li>
        <li>
          <b>Everything at the top.</b> The ONS says the wealthiest households can be
          under-represented in its survey, and the survey {{ WAS_ACCREDITATION_LOSS }}.
        </li>
        <li><b>The corrected household figures.</b> {{ WAS_PENSION_CORRECTION }}</li>
        <li><b>What should happen.</b> The numbers describe. What to make of them is up to you.</li>
      </ul>

      <h2>The coins in tables</h2>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Coins by row of households">
        <table>
          <caption>
            Household wealth in Great Britain, April 2020 to March 2022, as 1,000 coins. Rows 2, 6
            and 10 start at ONS figures; the other starts are estimates between published points.
          </caption>
          <thead>
            <tr>
              <th scope="col">Ten households</th>
              <th scope="col">Row starts at</th>
              <th scope="col">Coins</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.row">
              <th scope="row">
                {{ r.row === 1 ? "1 (front)" : r.row === 10 ? "10 (back)" : r.row }}
              </th>
              <td>{{ r.from === null ? "Not published" : pounds(r.from) }}</td>
              <td>{{ r.coins }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        class="table-wrap"
        tabindex="0"
        role="region"
        aria-label="Coins of the top one in a hundred adults by year"
      >
        <table>
          <caption>
            Personal wealth of adults in the UK,
            {{
              FIRST_YEAR
            }}
            to
            {{
              LAST_YEAR
            }}, as 1,000 coins. Seven of the
            {{
              YEAR_SHARES.length
            }}
            years; the chart below has them all.
          </caption>
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Last one</th>
              <th scope="col">Nine before</th>
              <th scope="col">First ninety</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in yearRows" :key="r.year">
              <th scope="row">{{ r.year }}</th>
              <td>{{ r.one }}</td>
              <td>{{ r.nine }}</td>
              <td>{{ r.ninety }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Go further</h2>
      <ul class="onward">
        <li>
          <RouterLink to="/tools/wealth-calculator">Work out your place in detail</RouterLink>
        </li>
        <li><RouterLink to="/charts/wealth-shares">The long history as a chart</RouterLink></li>
        <li><RouterLink to="/charts/wealth-by-decile">Household wealth by tenth</RouterLink></li>
        <li><RouterLink to="/methodology">How WealthLens works with sources</RouterLink></li>
      </ul>

      <p class="credits">
        Sources:
        <a :href="SOURCES.ons.url" target="_blank" rel="noopener"
          >ONS, Household total wealth in Great Britain, April 2020 to March 2022</a
        >
        and its
        <a :href="WAS_ROUND_8.datasetUrl" target="_blank" rel="noopener">data tables 2.1 to 2.5</a>
        (Open Government Licence v3.0, accessed {{ SOURCES.ons.accessed }});
        <a :href="SOURCES.wid.url" target="_blank" rel="noopener">World Inequality Database</a>
        (CC-BY 4.0, accessed {{ SOURCES.wid.accessed }}). Coins are whole, so every stack is rounded
        to a thousandth of the total.
      </p>
    </section>
  </div>
</template>

<style scoped>
.story {
  --ink: var(--wl-ink);
  /* Keeps the negative margin of .story-run inside, so its place can be measured. */
  display: flow-root;
  color: var(--wl-ink-body);
}
.story h1,
.story h2 {
  font-family: var(--wl-serif);
  font-weight: 600;
  color: var(--ink);
  letter-spacing: -0.015em;
  text-wrap: balance;
}

/* ---------- plain page: every card in order (before scripts, or without) ---------- */
.cards {
  list-style: none;
  margin: 0;
  padding: 0 20px;
}
.card {
  scroll-margin-top: calc(var(--story-head, 86px) + 12px);
  max-width: 34rem;
  margin: 0 auto 2.5rem;
}
.opening {
  max-width: 34rem;
  margin: 0 auto;
  padding: 2.5rem 20px 1rem;
}
.kicker {
  font-family: var(--wl-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--wl-ink-muted);
  margin: 0 0 0.5rem;
}
.opening h1 {
  font-size: clamp(2rem, 8.4vw, 4.4rem);
  line-height: 1;
  margin: 0;
}
.scene {
  display: none;
}

/* ---------- live scene ---------- */
.is-live .story-run {
  position: relative;
  /* Slide under the site header, so the first screen is whole. */
  margin-top: calc(-1 * var(--story-top, 0px));
}
.is-live .stage {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  background: var(--wl-bg);
}
.is-live .scene {
  display: block;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.is-live .track {
  /* The stage already takes one screen; the last step scrolls away with it. */
  margin-top: -50svh;
}
.is-live .opening {
  position: absolute;
  z-index: 2;
  /* Clear of the header wherever it is: under the Beta bar at first, at the top after. */
  top: calc(max(var(--story-head, 86px), var(--story-top, 0px)) + 14px);
  left: 0;
  right: 0;
  max-width: none;
  margin: 0;
  padding: 0 20px;
  pointer-events: none;
}
.is-ready.is-live .opening {
  transition: opacity 0.5s;
}
.is-live .opening.away {
  opacity: 0;
}

.is-live .cards {
  position: absolute;
  z-index: 3;
  left: 0;
  right: 0;
  bottom: 66px;
  padding: 0;
}
.is-live .card {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 0;
  max-width: none;
  margin: 0;
  padding: 14px 16px 10px;
  background: var(--wl-card);
  border: 1px solid var(--ink);
  border-radius: 2px;
  opacity: 0;
  transform: translateY(14px);
  pointer-events: none;
  /* A long card on a short screen scrolls inside itself and leaves the scene in view. */
  max-height: calc(100svh - var(--story-head, 86px) - 66px - 84px);
  overflow-y: auto;
}
.is-ready.is-live .card {
  transition:
    opacity 0.3s,
    transform 0.4s;
}
.is-live .card.on {
  opacity: 1;
  transform: none;
  pointer-events: auto;
}
.is-ready.is-live .card.on {
  transition-delay: 0.12s;
}
.card h2 {
  font-size: 1.55rem;
  line-height: 1.1;
  margin: 0 0 0.35rem;
}
.card .body {
  margin: 0;
  font-size: 1rem;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}

/* ---------- source line on every card ---------- */
.source {
  margin-top: 0.6rem;
  border-top: 1px solid var(--wl-rule);
  font-size: 0.8rem;
  line-height: 1.4;
  color: var(--wl-ink-muted);
}
.source summary {
  cursor: pointer;
  padding: 0.5rem 0 0.35rem;
  min-height: 44px;
  display: grid;
  grid-template-columns: 1fr auto;
  column-gap: 12px;
  align-items: center;
  list-style: none;
}
.source summary::-webkit-details-marker {
  display: none;
}
.source summary span {
  grid-column: 1;
}
.source summary::after {
  content: "What it leaves out";
  grid-column: 2;
  grid-row: 1 / span 2;
  text-decoration: underline;
  text-underline-offset: 3px;
  color: var(--ink);
}
.source[open] summary::after {
  content: "Close";
}
.source-name {
  color: var(--ink);
  font-weight: 600;
}
.source p {
  margin: 0 0 0.4rem;
  color: var(--wl-ink-body);
}
.source a,
.after a {
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* ---------- what coins are made of ---------- */
.parts {
  list-style: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px 16px;
  margin: 0.6rem 0 0;
  padding: 0;
  font-size: 0.9rem;
}
.part {
  display: flex;
  align-items: center;
  gap: 8px;
}
.part b {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}
.part::before {
  content: "";
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--c);
  border: 1px solid var(--ink);
}
.part--property {
  --c: #2f7467;
}
.part--pension {
  --c: #3b5f8a;
}
.part--savings {
  --c: #d9a63a;
}
.part--belongings {
  --c: #a3978a;
}

/* ---------- where do you stand ---------- */
.ask {
  margin-top: 0.5rem;
}
.ask-out {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 10px;
}
.ask-out strong {
  font-family: var(--wl-serif);
  font-size: 1.7rem;
  line-height: 1.1;
  color: var(--wl-red);
  font-variant-numeric: tabular-nums;
}
.ask-out span {
  font-size: 0.9rem;
}
.ask-slide input {
  display: block;
  width: 100%;
  height: 44px;
  margin: 0;
  appearance: none;
  background: none;
  cursor: grab;
}
.ask-slide input::-webkit-slider-runnable-track {
  height: 4px;
  background: var(--ink);
}
.ask-slide input::-moz-range-track {
  height: 4px;
  background: var(--ink);
}
.ask-slide input::-webkit-slider-thumb {
  appearance: none;
  width: 30px;
  height: 30px;
  margin-top: -13px;
  border-radius: 50%;
  background: var(--wl-red);
  border: 3px solid var(--wl-card);
  box-shadow: 0 0 0 1px var(--ink);
}
.ask-slide input::-moz-range-thumb {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--wl-red);
  border: 3px solid var(--wl-card);
  box-shadow: 0 0 0 1px var(--ink);
}
.ask-type {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.9rem;
}
.ask-unread {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--ink);
}
.money {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border-bottom: 1px solid var(--ink);
}
.money input {
  width: 9.5rem;
  height: 40px;
  border: 0;
  background: none;
  color: var(--ink);
  font: inherit;
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
}

/* ---------- labels in the scene ---------- */
.labels {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}
.label {
  position: absolute;
  top: 0;
  left: 0;
  visibility: hidden;
  padding: 3px 8px;
  margin-top: -8px;
  background: var(--ink);
  color: var(--wl-paper);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  border-radius: 2px;
}
.label::after {
  content: "";
  position: absolute;
  left: calc(50% + var(--tail, 0px));
  top: 100%;
  border: 5px solid transparent;
  border-top-color: var(--ink);
  transform: translateX(-50%);
}
.label--you {
  z-index: 1;
  background: var(--wl-red-deep);
  color: #fff;
}
.label--you::after {
  border-top-color: var(--wl-red-deep);
}
.trail {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.trail path {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2;
  stroke-linejoin: round;
}
.trail line {
  stroke: var(--ink);
  stroke-width: 1;
  stroke-dasharray: 2 4;
}
.trail circle {
  fill: var(--ink);
}
.year {
  position: absolute;
  z-index: 1;
  left: 18px;
  margin: 0;
  font-family: var(--wl-serif);
  font-weight: 600;
  font-size: clamp(4rem, 20vw, 10rem);
  line-height: 0.9;
  letter-spacing: -0.03em;
  color: var(--ink);
  font-variant-numeric: tabular-nums lining-nums;
}

.year--bars {
  bottom: 67%;
}

/* ---------- controls ---------- */
.controls {
  position: absolute;
  z-index: 4;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 10px 12px;
  background: var(--wl-bg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.step {
  min-height: 46px;
  min-width: 76px;
  padding: 0 16px;
  border: 1px solid var(--ink);
  border-radius: 2px;
  background: var(--wl-card);
  color: var(--ink);
  font-weight: 600;
  cursor: pointer;
}
.step:disabled {
  visibility: hidden;
}
.step--next {
  background: var(--ink);
  color: var(--wl-paper);
}
.step:focus-visible,
.source summary:focus-visible,
.story a:focus-visible,
.story input:focus-visible {
  outline: 3px solid var(--wl-red);
  outline-offset: 2px;
}
.dots {
  display: flex;
  gap: 5px;
}
.dots i {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  border: 1px solid var(--ink);
}
.dots i.on {
  background: var(--ink);
}

/* ---------- bars when the scene cannot run ---------- */
.is-live .bars {
  position: absolute;
  left: 12px;
  right: 12px;
  top: 34%;
  height: 22%;
  display: flex;
  align-items: flex-end;
  gap: 1px;
}
.bars i {
  flex: 1;
  background: var(--ink);
}
.bars i.mine {
  background: var(--wl-red);
}

/* ---------- after the story ---------- */
.after {
  scroll-margin-top: calc(var(--story-head, 100px) - 2rem);
  max-width: 44rem;
  margin: 0 auto;
  padding: 4rem 20px 5rem;
}
.after h2 {
  font-size: clamp(1.7rem, 5vw, 2.3rem);
  line-height: 1.1;
  margin: 2.8rem 0 1rem;
}
.after h2:first-child {
  margin-top: 0;
}
.limits {
  margin: 0;
  padding: 0;
  list-style: none;
}
.limits li {
  padding: 0.8rem 0;
  border-top: 1px solid var(--wl-rule);
}
.limits b {
  color: var(--ink);
}
.table-wrap {
  overflow-x: auto;
}
.table-wrap + .table-wrap {
  margin-top: 2.2rem;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
caption {
  text-align: left;
  font-size: 0.85rem;
  color: var(--wl-ink-muted);
  padding-bottom: 0.6rem;
}
th,
td {
  text-align: right;
  padding: 0.5rem 0.4rem;
  border-bottom: 1px solid var(--wl-rule);
  font-weight: 400;
}
thead th {
  font-weight: 600;
  border-bottom-color: var(--ink);
}
th:first-child {
  text-align: left;
}
.onward {
  margin: 0;
  padding: 0;
  list-style: none;
}
.onward a {
  display: flex;
  align-items: center;
  min-height: 48px;
  font-family: var(--wl-serif);
  font-size: 1.2rem;
}
.credits {
  margin-top: 2.5rem;
  font-size: 0.85rem;
  color: var(--wl-ink-muted);
}

@media (max-width: 359px), (max-height: 640px) {
  .dots {
    gap: 3px;
  }
  .dots i {
    width: 5px;
    height: 5px;
  }
  .card h2 {
    font-size: 1.25rem;
  }
  .card .body {
    font-size: 0.92rem;
    line-height: 1.4;
  }
  .is-live .card {
    padding: 10px 12px 4px;
  }
  .is-live .opening h1 {
    font-size: 1.6rem;
  }
  .is-live .kicker {
    display: none;
  }
}
@media (min-width: 900px), (min-width: 600px) and (max-height: 500px) {
  /* The block fades into the paper before it reaches the text column. */
  .is-live .scene {
    -webkit-mask-image: linear-gradient(to right, transparent 28rem, #000 35rem);
    mask-image: linear-gradient(to right, transparent 28rem, #000 35rem);
  }
  .is-live .opening {
    left: 48px;
    right: auto;
    width: 27rem;
    padding: 0;
    top: calc(max(var(--story-head, 100px), var(--story-top, 0px)) + 36px);
  }
  .is-live .opening h1 {
    font-size: min(3.4rem, 7.4svh);
  }
  .is-live .cards {
    left: 48px;
    right: auto;
    width: 26rem;
    bottom: 96px;
  }
  .is-live .card {
    left: 0;
    right: 0;
    padding: 20px 22px 12px;
    max-height: calc(100svh - var(--story-head, 100px) - 112px);
  }
  .card h2 {
    font-size: 2.1rem;
  }
  .card .body {
    font-size: 1.1rem;
  }
  .controls {
    left: 48px;
    right: auto;
    width: 26rem;
    bottom: 32px;
    padding: 0;
    background: none;
  }
  .year {
    left: 35rem;
  }
  .is-live .bars {
    left: 34rem;
    right: 48px;
    top: 36%;
    height: 50%;
  }
  .year--bars {
    bottom: 65%;
  }
}
/* A phone on its side: the same two columns, drawn smaller. */
@media (min-width: 600px) and (max-height: 500px) {
  .is-live .scene {
    -webkit-mask-image: linear-gradient(to right, transparent 18rem, #000 22rem);
    mask-image: linear-gradient(to right, transparent 18rem, #000 22rem);
  }
  /* No room for the title: keep it for screen readers. */
  .is-live .opening {
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  .is-live .cards,
  .controls {
    left: 12px;
    width: 19rem;
  }
  .is-live .bars {
    left: 22rem;
    right: 12px;
    top: calc(var(--story-head, 86px) + 16px);
    bottom: 12px;
    height: auto;
    gap: 0;
  }
  .year--bars {
    top: calc(var(--story-head, 86px) + 12px);
    bottom: auto;
  }
  .is-live .cards {
    bottom: 62px;
  }
  .controls {
    bottom: 8px;
  }
  .is-live .card {
    padding: 10px 12px 4px;
    max-height: calc(100svh - var(--story-head, 86px) - 70px);
  }
  .card h2 {
    font-size: 1.25rem;
  }
  .card .body {
    font-size: 0.92rem;
  }
  .year {
    left: 22rem;
    font-size: 4rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .is-ready.is-live .card,
  .is-ready.is-live .opening {
    transition: none;
  }
}
</style>

<style>
/* The scene slides up under the site's top bars; keep those above it. */
.story-open [data-pulseboard-bar] {
  position: relative;
  z-index: 51;
}
</style>
