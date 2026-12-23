/**
 * Figures and words for "The night map" (/tools/night-map).
 *
 * A council is lit in a year when a typical home there cost less than five years of typical pay.
 * The ratio is the one ONS publishes for every council (Table 5c), read from
 * public/data/home-years-of-pay-councils.json. The line of five is ONS's own "affordability
 * threshold". The only sums done here are counts and percentages. A year without a figure is
 * counted neither as lit nor as dark.
 *
 * The outlines are ONS boundaries, drawn by automation/data-pipelines/build_council_map.py.
 */
import councilData from "../../public/data/home-years-of-pay-councils.json"
import drawing from "../assets/maps/councils.json"
import { plainName, regionNameOf, SOURCE, type CouncilFile } from "./homeYearsOfPay"

const file = councilData as unknown as CouncilFile

/** ONS: "less than five times full-time workers' earnings". */
export const LINE = 5

export const YEARS: readonly number[] = file.years
export const FIRST = YEARS[0]
export const LAST = YEARS[YEARS.length - 1]

export type Light = "lit" | "dark" | "none"

export interface Council {
  code: string
  /** "Bristol", for a sentence. */
  name: string
  region: string
  path: string
  /** Years of pay, in the order of `YEARS`; null where ONS has no figure. */
  ratio: readonly (number | null)[]
}

const PATHS = drawing.paths as Record<string, string>
export const MAP = { width: drawing.width, height: drawing.height } as const

export const COUNCILS: readonly Council[] = file.councils.map((council) => ({
  code: council.code,
  name: plainName(council.name),
  region: regionNameOf(council.region) ?? "Wales",
  path: PATHS[council.code],
  ratio: council.ratio,
}))

/** London is small and has 33 councils, so it is drawn a second time, larger. */
export const LONDON = COUNCILS.filter((council) => council.code.startsWith("E09"))

export function lightOf(council: Council, year: number): Light {
  const ratio = council.ratio[year - FIRST]
  if (ratio === null || ratio === undefined) return "none"
  return ratio < LINE ? "lit" : "dark"
}

export interface YearCount {
  year: number
  lit: number
  /** Councils ONS has a figure for. */
  known: number
}

export const COUNTS: readonly YearCount[] = YEARS.map((year) => {
  const lights = COUNCILS.map((council) => lightOf(council, year))
  return {
    year,
    lit: lights.filter((light) => light === "lit").length,
    known: lights.filter((light) => light !== "none").length,
  }
})

export const countIn = (year: number) => COUNTS[year - FIRST]
export const share = ({ lit, known }: YearCount) => (lit / known) * 100

/** The year with the smallest share lit; the first one if two tie. */
export const DARKEST = COUNTS.reduce((low, row) => (share(row) < share(low) ? row : low))
/** From this year on at most two councils have no figure; before it, more than twenty. */
export const FULL_FROM = COUNTS.find((row) => row.known >= COUNCILS.length - 2)!.year

/** Councils lit in the latest year, by name. Not all of them were lit all along. */
export const LIT_NOW = COUNCILS.filter((council) => lightOf(council, LAST) === "lit").sort((a, b) =>
  a.name.localeCompare(b.name, "en-GB"),
)

/** Councils by region, both in alphabetical order, for the chooser. */
export const BY_REGION: readonly { region: string; councils: readonly Council[] }[] = [
  ...new Set(COUNCILS.map((council) => council.region)),
]
  .sort((a, b) => a.localeCompare(b, "en-GB"))
  .map((region) => ({
    region,
    councils: COUNCILS.filter((council) => council.region === region).sort((a, b) =>
      a.name.localeCompare(b.name, "en-GB"),
    ),
  }))

/** "1997 to 2003 and 2009": runs of years in words. */
export function yearRuns(years: readonly number[]): string {
  const runs: [number, number][] = []
  for (const year of years) {
    const run = runs[runs.length - 1]
    if (run && run[1] === year - 1) run[1] = year
    else runs.push([year, year])
  }
  const words = runs.map(([from, to]) => (from === to ? `${from}` : `${from} to ${to}`))
  return words.length > 1
    ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`
    : words.join("")
}

/** The part of a link that opens the map on one council: "Stoke-on-Trent" is "stoke-on-trent". */
export const slugOf = (council: Council) =>
  council.name
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z]+/g, "-")

const knownYears = (council: Council) => YEARS.filter((year) => lightOf(council, year) !== "none")

/** The first and the latest year ONS has a figure for, with the figure. */
export function spanOf(council: Council): { year: number; ratio: number }[] {
  const known = knownYears(council)
  return [known[0], known[known.length - 1]].map((year) => ({
    year,
    ratio: council.ratio[year - FIRST]!,
  }))
}

/** The first and the latest figure for one council, in a sentence. */
export function costs(council: Council): string {
  const [from, to] = spanOf(council)
  return `A typical home cost ${from.ratio} years' pay in ${from.year} and ${to.ratio} in ${to.year}.`
}

/** What one council's figure is in one year, for the line under the year. */
export function costIn(council: Council, year: number): string {
  const ratio = council.ratio[year - FIRST]
  return lightOf(council, year) === "none" ? "no figure" : `${ratio} years' pay`
}

/** One council's years in words: everything its strip of colours shows. */
export function story(council: Council): string {
  const known = knownYears(council)
  const lit = known.filter((year) => lightOf(council, year) === "lit")
  const gap = known.length < YEARS.length ? ` The ONS has figures for ${yearRuns(known)}.` : ""
  const lights = lit.length ? `Lit in ${yearRuns(lit)}.` : "Not lit in any year with a figure."
  return `${costs(council)} ${lights}${gap}`
}

export interface Source {
  name: string
  url: string
}

export const RATIO_SOURCE: Source = {
  name: `${SOURCE.name}, Table 5c (released 26 March 2026)`,
  url: SOURCE.url,
}
export const LINE_SOURCE: Source = {
  name: "ONS, Housing affordability in England and Wales: 2025 (26 March 2026)",
  url: "https://www.ons.gov.uk/peoplepopulationandcommunity/housing/bulletins/housingaffordabilityinenglandandwales/2025",
}
export const BOUNDARY_SOURCE: Source = {
  name: "ONS, Local Authority Districts (December 2025) Boundaries UK BUC",
  url: "https://www.arcgis.com/home/item.html?id=837dd9c41a7b458c974caf6e4ca56e7b",
}
export { MAP_CREDIT } from "../config/mapCredit"
export const ACCESSED = "2026-12-23"

/** What a reader has to know about the pay in the two years quoted for a council. */
function cautions(council: Council): string {
  const [from, to] = spanOf(council)
  return (
    (from.year < 1999 ? `Pay in ${from.year} was worked out from weekly pay. ` : "") +
    (to.year === LAST ? `Pay in ${LAST} is provisional. ` : "")
  )
}

/** What a messenger shows when somebody sends the link of one council. */
export function councilMeta(council: Council) {
  const { name } = council
  const cost = costs(council)
  return {
    title: `${name}: ${cost[0].toLowerCase()}${cost.slice(1, -1)}`,
    description:
      `ONS figures. ${cautions(council)}The middle price of homes sold there, divided by the middle ` +
      `full-time pay for jobs there. Press play and watch the map from ${FIRST} to ${LAST}.`,
    imageAlt: `${name}. ${cost} Source: ONS. A map of England and Wales shows where it is.`,
  }
}

/** What the copy button of one council puts on the clipboard, with the cautions of its own years. */
export function placeText(council: Council, page: string): string {
  return (
    `${council.name}, ${council.region}. ${costs(council)} ` +
    `See it on the map: ${page}/${slugOf(council)} ` +
    cautions(council) +
    `${RATIO_SOURCE.name}, ${RATIO_SOURCE.url}, accessed ${ACCESSED}.`
  )
}

export const copyText = (page: string) => {
  const first = countIn(FIRST)
  const last = countIn(LAST)
  return (
    `In ${FIRST} a typical home cost less than ${LINE} years of typical full-time pay in ${first.lit} of the ` +
    `${first.known} council areas of England and Wales with a figure. In ${LAST} it did in ${last.lit} of ${last.known}. ` +
    `Pay in ${FIRST} was worked out from weekly pay, and in ${LAST} is provisional. ` +
    `${RATIO_SOURCE.name}, ${RATIO_SOURCE.url}, accessed ${ACCESSED}. ${page}`
  )
}
