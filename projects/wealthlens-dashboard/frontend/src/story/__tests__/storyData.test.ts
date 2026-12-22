import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  adultCoins,
  COIN_VALUE,
  COINS,
  COMPONENT_COINS,
  DECILES,
  EQUAL_SLOTS,
  HOUSEHOLD_COINS,
  householdForPercentile,
  REAL_SLOTS,
  ROW_COINS,
  shareOut,
  sharesFor,
  topOneRange,
  YEAR_SHARES,
  LAST_YEAR,
} from "../storyData"

const data = (name: string) =>
  JSON.parse(readFileSync(resolve(__dirname, "../../../public/data", name), "utf-8")).data

const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0)

describe("figures match the data the site serves", () => {
  it("decile totals equal wealth-by-decile.json", () => {
    const served = data("wealth-by-decile.json") as { total_wealth_bn: number }[]
    expect(DECILES.map((d) => Math.round(d.total / 100) / 10)).toEqual(
      served.map((r) => r.total_wealth_bn),
    )
  })

  it("each decile's parts add up to its total, within ONS rounding", () => {
    for (const d of DECILES) expect(Math.abs(sum(d.parts) - d.total)).toBeLessThanOrEqual(3)
  })

  it("every year equals wealth-shares.json", () => {
    const served = data("wealth-shares.json") as {
      year: number
      value: number
      percentile: string
    }[]
    const find = (year: number, p: string) =>
      served.find((r) => r.year === year && r.percentile === p)!.value * 100
    for (const row of YEAR_SHARES) {
      expect(row.top10).toBeCloseTo(find(row.year, "p90p100"), 2)
      expect(row.top1).toBeCloseTo(find(row.year, "p99p100"), 2)
    }
    const years = new Set(served.filter((r) => r.year >= 1900).map((r) => r.year))
    expect(YEAR_SHARES.length).toBe(years.size)
  })
})

describe("coins", () => {
  it("always add up to 1,000", () => {
    expect(sum(ROW_COINS)).toBe(COINS)
    expect(sum(HOUSEHOLD_COINS)).toBe(COINS)
    expect(sum(COMPONENT_COINS)).toBe(COINS)
    expect(REAL_SLOTS).toHaveLength(COINS)
    expect(EQUAL_SLOTS).toHaveLength(COINS)
    for (const row of YEAR_SHARES) expect(sum(adultCoins(row))).toBe(COINS)
  })

  it("hold the numbers the story says out loud", () => {
    expect(ROW_COINS).toEqual([1, 6, 14, 29, 48, 70, 98, 133, 194, 407])
    expect(sum(ROW_COINS.slice(0, 5))).toBe(98)
    expect(HOUSEHOLD_COINS[99]).toBe(100)
    expect(Math.round(COIN_VALUE / 1e8) / 10).toBe(13.6)
    expect(adultCoins(sharesFor(LAST_YEAR))[99]).toBe(212)
    expect(adultCoins(sharesFor(1984))[99]).toBe(183)
    expect(adultCoins(sharesFor(1900))[99]).toBe(716)
    expect(topOneRange(1984)).toEqual({ low: 180, high: 227 })
  })

  it("never give a poorer household more coins than a richer one", () => {
    for (let i = 1; i < HOUSEHOLD_COINS.length; i++) {
      // Row totals are exact, so whole coins can leave the last seat of one row a
      // coin ahead of the first seat of the next. Never more than that.
      const slack = i % 10 === 0 ? 1 : 0
      expect(HOUSEHOLD_COINS[i] + slack).toBeGreaterThanOrEqual(HOUSEHOLD_COINS[i - 1])
    }
  })

  it("fill each stack from the bottom without gaps", () => {
    for (const slots of [REAL_SLOTS, EQUAL_SLOTS]) {
      const seen = new Map<number, number>()
      for (const s of slots) {
        expect(s.level).toBe(seen.get(s.household) ?? 0)
        seen.set(s.household, s.level + 1)
      }
    }
  })
})

describe("helpers", () => {
  it("shareOut keeps the total and ignores negatives", () => {
    expect(shareOut([1, 1, 1], 10)).toHaveLength(3)
    expect(sum(shareOut([1, 1, 1], 10))).toBe(10)
    expect(shareOut([-5, 1], 3)).toEqual([0, 3])
    expect(shareOut([0, 0], 3)).toEqual([0, 0])
  })

  it("uses the last published year inside a gap", () => {
    expect(sharesFor(1916).year).toBe(1914)
    expect(sharesFor(1943).year).toBe(1941)
    expect(sharesFor(1890).year).toBe(1900)
    expect(sharesFor(2030).year).toBe(LAST_YEAR)
    expect(LAST_YEAR).toBe(2025)
  })

  it("maps a percentile to one of the hundred", () => {
    expect(householdForPercentile(0)).toBe(0)
    expect(householdForPercentile(50)).toBe(50)
    expect(householdForPercentile(99)).toBe(99)
    expect(householdForPercentile(100)).toBe(99)
  })
})
