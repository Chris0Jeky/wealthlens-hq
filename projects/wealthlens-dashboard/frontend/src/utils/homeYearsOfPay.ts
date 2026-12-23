/**
 * Years of pay a typical home cost, 1997 to 2025, for "The year you turned 18".
 *
 * Every figure comes from one ONS workbook, copied by
 * automation/data-pipelines/build_home_years_of_pay.py and never recomputed here:
 *
 * - Countries and regions (Tables 1a, 1b, 1c): bundled with the page.
 * - Every council (Tables 5a, 5b, 5c): a separate file, fetched only when a visitor
 *   opens the council search.
 *
 * A year ONS has no figure for is `null`. It is said out loud and never filled in.
 * ONS source: House price to workplace-based earnings ratio, Open Government Licence v3.0.
 */
import regionData from "../../public/data/home-years-of-pay.json"

export interface HomeSource {
  name: string
  url: string
  tables: string
  released: string
  accessed: string
  licence: string
}

export type PlaceKind = "combined" | "country" | "region" | "council"

/** One place: three figures a year, in the order of `YEARS`. */
export interface Place {
  code: string
  name: string
  kind: PlaceKind
  /** Median price of homes sold in the year to September, GBP. */
  price: (number | null)[]
  /** Median full-time pay before tax for jobs in the area, GBP. */
  pay: (number | null)[]
  /** The ratio ONS publishes: price divided by pay, in years of pay. */
  ratio: (number | null)[]
  /** Years ONS worked out from weekly pay, which is not quite the same measure. */
  weekly: number[]
  /** For a council: the region it lies in. */
  region?: string
}

export interface CouncilFile {
  years: number[]
  councils: (Omit<Place, "kind" | "region"> & { region: string })[]
}

export const SOURCE = regionData.source as HomeSource
export const YEARS = regionData.years as number[]
export const FIRST_YEAR = YEARS[0]
/** The year the question compares with: the latest ONS has. */
export const LAST_YEAR = YEARS[YEARS.length - 1]
export const DEFAULT_YEAR = FIRST_YEAR
export const DEFAULT_PLACE_CODE = "E92000001"
/** Address of the full chart this page draws on. */
export const CHART_PATH = "/charts/housing-affordability"

/** ONS order: England and Wales, England, Wales, then the nine English regions. */
const PLACES = regionData.places as unknown as Place[]

/** ONS writes "Yorkshire and The Humber"; the rest of the site does not capitalise "The". */
export const labelOf = (name: string) => name.replace("The Humber", "the Humber")

/** "Bristol, City of" is Bristol in a sentence; the full ONS name stays in lists. */
export const plainName = (name: string) => labelOf(name).replace(/, (City|County) of$/, "")

const NEEDS_THE = new Set([
  "North East",
  "North West",
  "East Midlands",
  "West Midlands",
  "East of England",
  "South East",
  "South West",
])

/** The place as it follows "in" or "for": "the North East", "London", "Hartlepool". */
export function inText(place: Place): string {
  const name = plainName(place.name)
  if (place.kind === "region" && NEEDS_THE.has(name)) return `the ${name}`
  return name
}

export const ENGLAND = PLACES.find((place) => place.code === DEFAULT_PLACE_CODE) as Place

/** Countries first, then regions: the order of the first chooser. */
export const COUNTRIES: Place[] = [
  ENGLAND,
  ...PLACES.filter((place) => place.kind === "combined" || place.code === "W92000004"),
]
export const REGIONS: Place[] = PLACES.filter((place) => place.kind === "region")
export const ALL_REGIONS: Place[] = [...COUNTRIES, ...REGIONS]

const regionNames = new Map(PLACES.map((place) => [place.code, labelOf(place.name)]))

/** Turn the council file into places, naming the region each lies in. */
export function councilPlaces(file: CouncilFile): Place[] {
  return file.councils.map((council) => ({ ...council, kind: "council" as const }))
}

export const regionNameOf = (code: string) => regionNames.get(code)

/* --- Figures --------------------------------------------------------------- */

const indexOf = (year: number) => year - FIRST_YEAR

export interface Figure {
  year: number
  ratio: number
  price: number | null
  pay: number | null
}

export function figureAt(place: Place, year: number): Figure | null {
  const at = indexOf(year)
  const ratio = place.ratio[at]
  if (ratio === null || ratio === undefined) return null
  return { year, ratio, price: place.price[at] ?? null, pay: place.pay[at] ?? null }
}

/** Every year with a figure, oldest first. */
export function figuresOf(place: Place): Figure[] {
  return YEARS.map((year) => figureAt(place, year)).filter((f): f is Figure => f !== null)
}

/** The latest year ONS has a figure for. */
export const latestFigure = (place: Place) => figuresOf(place).at(-1) ?? null

/** The highest year; the latest one if two years tie. */
export function highestFigure(place: Place): Figure | null {
  return figuresOf(place).reduce<Figure | null>(
    (best, figure) => (best === null || figure.ratio >= best.ratio ? figure : best),
    null,
  )
}

/** Round half up to one decimal place, so 7.55 reads 7.6 on every browser. */
export const roundTenth = (value: number) => Math.round((value + 1e-9) * 10) / 10
export const tenths = (value: number) => roundTenth(value).toFixed(1)

export const pounds = (value: number) =>
  `£${value.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`

/* --- The scale -------------------------------------------------------------- */

/** The default scale, used by England and most regions: the page says when a place needs more. */
export const BASE_SCALE = 10

/**
 * The top of the shared scale for a place, in years of pay: its highest year with room above
 * to guess higher, in steps of two. Both houses always use it, whatever year is chosen, so a
 * change of year never moves the scale.
 */
export function scaleTop(place: Place): number {
  const highest = highestFigure(place)?.ratio ?? 0
  return Math.max(6, Math.ceil((highest + 0.5) / 2) * 2)
}

/** Whole years between labelled marks on the scale. */
export function scaleStep(top: number): number {
  return top <= 12 ? 1 : top <= 24 ? 2 : 5
}

export const GUESS_STEP = 0.5

export const clampGuess = (value: number, top: number) =>
  Math.min(top, Math.max(GUESS_STEP, Math.round(value / GUESS_STEP) * GUESS_STEP))

/** "7 and a half years of pay": the spoken value of the guess slider. */
export function spokenGuess(value: number): string {
  const whole = Math.floor(value)
  const half = value - whole >= 0.5
  if (half) return whole === 0 ? "half a year of pay" : `${whole} and a half years of pay`
  return `${whole} ${whole === 1 ? "year" : "years"} of pay`
}

/* --- The answer ------------------------------------------------------------- */

export type Movement = "up" | "down" | "flat" | "same-year" | "no-then"

export interface Answer {
  place: Place
  year: number
  /** The year chosen, or null when ONS has no figure for it. */
  then: Figure | null
  /** The year compared with: 2025, or the latest ONS has for a place without 2025. */
  now: Figure
  highest: Figure
  movement: Movement
  headline: string
  /** What happened between the two years, in a sentence; empty when it barely moved. */
  change: string
  /** The highest year, and whether it has come down since. */
  peak: string
  /** Said when ONS has no figure for the year chosen; otherwise empty. */
  missing: string
  /** Things to be careful about for these two years. */
  cautions: string[]
}

const years = (value: number) => `${tenths(value)} years of pay`

/**
 * Words for the two houses. Never "better" or "worse": a number went up, came down or stayed.
 * `null` when ONS has no figure for the place in any year.
 */
export function buildAnswer(place: Place, year: number): Answer | null {
  const now = latestFigure(place)
  const highest = highestFigure(place)
  if (now === null || highest === null) return null
  const where = inText(place)
  const name = plainName(place.name)
  const then = figureAt(place, year)
  const cautions: string[] = []
  let missing = ""

  if (now.year !== LAST_YEAR) {
    cautions.push(
      `ONS has no figure for ${name} in ${LAST_YEAR}. The latest it has is ${now.year}, so that year is used.`,
    )
  }

  let movement: Movement
  let headline: string
  let change = ""
  if (then === null) {
    movement = "no-then"
    headline = `In ${now.year} a typical home in ${where} cost ${tenths(now.ratio)} years of typical pay.`
    missing = missingYear(place, year)
  } else if (then.year === now.year) {
    movement = "same-year"
    headline = `In ${now.year} a typical home in ${where} cost ${tenths(now.ratio)} years of typical pay. That is the latest year ONS has.`
  } else {
    const difference = roundTenth(roundTenth(now.ratio) - roundTenth(then.ratio))
    movement = difference > 0.2 ? "up" : difference < -0.2 ? "down" : "flat"
    headline =
      `In ${now.year} a typical home in ${where} cost ${tenths(now.ratio)} years of typical pay. ` +
      (tenths(now.ratio) === tenths(then.ratio)
        ? `In ${then.year} it was also ${tenths(then.ratio)}.`
        : `In ${then.year} it was ${tenths(then.ratio)}.`)
    // "Barely moved" needs no second sentence: the headline already gives both numbers.
    const span = `Between ${then.year} and ${now.year}`
    const size = Math.abs(difference).toFixed(1)
    change =
      movement === "up"
        ? `${span} it went up by ${size} years of pay.`
        : movement === "down"
          ? `${span} it came down by ${size} years of pay.`
          : ""
  }

  const peak = peakSentence(place, highest, now, then)
  if (then?.year !== undefined && place.weekly.includes(then.year)) {
    cautions.push(
      `ONS worked out pay for ${then.year} from weekly pay, so take that year with care.`,
    )
  }
  if (place.weekly.includes(now.year)) {
    cautions.push(
      `ONS worked out pay for ${now.year} from weekly pay, so take that year with care.`,
    )
  }

  return { place, year, then, now, highest, movement, headline, change, peak, missing, cautions }
}

/** The highest year, without repeating numbers the headline has already given. */
function peakSentence(place: Place, highest: Figure, now: Figure, then: Figure | null): string {
  const where = inText(place)
  if (highest.year === now.year || highest.year === then?.year) {
    return `${highest.year} is the highest year ONS has for ${where}.`
  }
  // Not said when both read the same on the page, as 6.84 and 6.80 do.
  const fell =
    highest.year > (then?.year ?? FIRST_YEAR) && tenths(highest.ratio) !== tenths(now.ratio)
  const since = fell ? " It has come down since." : ""
  return `The highest year ONS has for ${where} is ${highest.year}, at ${years(highest.ratio)}.${since}`
}

/**
 * "ONS has no figure for Gateshead in 1997. The first is 2003, at 4.2 years of pay."
 * `heldBack` is the year still to be guessed: it is named without its figure.
 */
export function missingYear(place: Place, year: number, heldBack?: number): string {
  const name = plainName(place.name)
  const have = figuresOf(place)
  const lead = `ONS has no figure for ${name} in ${year}.`
  const before = have.filter((f) => f.year < year).at(-1)
  const after = have.find((f) => f.year > year)
  const said = (f: Figure) =>
    f.year === heldBack ? `${f.year}` : `${f.year}, at ${years(f.ratio)}`
  if (!before && after) return `${lead} The first is ${said(after)}.`
  if (before && !after) return `${lead} The latest is ${said(before)}.`
  if (before && after) return `${lead} The nearest are ${said(before)}, and ${said(after)}.`
  return lead
}

/* --- Address and sharing ---------------------------------------------------- */

const PLACE_CODE = /^[EKW]\d{8}$/
const COUNCIL_CODE = /^(E0[6-9]|W06)\d{6}$/

export interface AddressChoice {
  /** A region or country code, or a council code once the council file has loaded. */
  placeCode: string | null
  year: number | null
}

/** Read ?place= and ?year=. Anything that is not a place code or a year ONS covers is ignored. */
export function parseAddress(query: Record<string, unknown>): AddressChoice {
  const one = (value: unknown) => (Array.isArray(value) ? value[0] : value)
  const rawPlace = one(query.place)
  const rawYear = one(query.year)
  const placeCode = typeof rawPlace === "string" && PLACE_CODE.test(rawPlace) ? rawPlace : null
  const year =
    typeof rawYear === "string" && /^\d{4}$/.test(rawYear) && YEARS.includes(Number(rawYear))
      ? Number(rawYear)
      : null
  return { placeCode, year }
}

export const isCouncilCode = (code: string) => COUNCIL_CODE.test(code)

export function addressFor(placeCode: string, year: number): string {
  return `?place=${placeCode}&year=${year}`
}

/** Lower case, no punctuation, one space: what a visitor types matches what ONS wrote. */
const squash = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** Councils whose name starts with what was typed first, then those with a word that does. */
export function findCouncils(councils: Place[], typed: string, limit = 8): Place[] {
  const wanted = squash(typed)
  if (!wanted) return []
  const words = wanted.split(" ")
  const starts: Place[] = []
  const contains: Place[] = []
  for (const council of councils) {
    const name = squash(council.name)
    if (name.startsWith(wanted)) starts.push(council)
    else if (words.every((word) => name.split(" ").some((part) => part.startsWith(word))))
      contains.push(council)
  }
  const byName = (a: Place, b: Place) => a.name.localeCompare(b.name, "en-GB")
  return [...starts.sort(byName), ...contains.sort(byName)].slice(0, limit)
}
