/**
 * The link to a result of the wealth calculator: /tools/wealth-calculator/7.
 *
 * It carries the tenth of households, 1 to 10, and nothing else. The amount a visitor types is
 * never in it, and the link is only made when they copy it: the calculator does not put it in the
 * page's address. The build writes a page and a share picture for each tenth, so the link shows
 * the result in a messenger (scripts/prerender-manifest.ts, scripts/tenth-picture.ts).
 *
 * The tax calculator has no such link. A tax rate, even in whole per cent, gives the salary away:
 * 18% can only be a salary of about £33,500 to £37,000 in 2026-27.
 */
import { WAS_ACCREDITATION_LOSS } from "../constants/wasCaveat"
import { WAS_ROUND_8 } from "./wealthDistribution"

export const CALCULATOR_PATH = "/tools/wealth-calculator"
export const TENTHS: readonly number[] = Array.from({ length: 10 }, (_, i) => i + 1)

const ORDINALS = ["", "", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"]

/** "the 7th tenth"; the ends of the line by name. */
export function tenthName(tenth: number): string {
  if (tenth === 1) return "the bottom tenth"
  if (tenth === 10) return "the top tenth"
  return `the ${ORDINALS[tenth]} tenth`
}

/** Where that is among all households. */
export function tenthMeans(tenth: number): string {
  return tenth === 1
    ? "About 9 in 10 households in Great Britain have more wealth"
    : `More wealth than about ${tenth - 1} in 10 households in Great Britain`
}

export function tenthMeta(tenth: number) {
  return {
    title: `This household is in ${tenthName(tenth)} by wealth. And yours?`,
    description: `${tenthMeans(tenth)}. Find your own place: the amount you type stays in your browser. ONS survey, April 2020 to March 2022, which ${WAS_ACCREDITATION_LOSS}.`,
    imageAlt: `Ten bars, the wealth of each tenth of households in Great Britain, with ${tenthName(tenth)} marked in red.`,
  }
}

/** @param page the calculator's full address */
export const tenthText = (tenth: number, page: string) =>
  `My household is in ${tenthName(tenth)} by wealth. ${tenthMeans(tenth)}. ` +
  `And yours? ${page}/${tenth} (${WAS_ROUND_8.source})`
