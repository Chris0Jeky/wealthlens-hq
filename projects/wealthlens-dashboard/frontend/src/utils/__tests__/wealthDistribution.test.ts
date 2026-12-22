import { describe, expect, it } from "vitest"
import {
  MEAN_HOUSEHOLD_WEALTH,
  percentileOfWealth,
  QUANTILE_POINTS,
  WAS_ROUND_8,
  wealthAtPercentile,
  WEALTH_BANDS,
} from "../wealthDistribution"

describe("wealthDistribution", () => {
  it("rises at every published point", () => {
    for (let i = 1; i < QUANTILE_POINTS.length; i++) {
      expect(QUANTILE_POINTS[i].percentile).toBeGreaterThan(QUANTILE_POINTS[i - 1].percentile)
      expect(QUANTILE_POINTS[i].wealth).toBeGreaterThan(QUANTILE_POINTS[i - 1].wealth)
    }
  })

  it("returns the points ONS publishes", () => {
    expect(wealthAtPercentile(10)).toBe(16_500)
    expect(wealthAtPercentile(25)).toBe(70_500)
    expect(wealthAtPercentile(50)).toBe(293_700)
    expect(wealthAtPercentile(75)).toBe(662_100)
    expect(wealthAtPercentile(90)).toBe(1_200_500)
    expect(wealthAtPercentile(99)).toBe(3_121_500)
    expect(percentileOfWealth(293_700)).toBeCloseTo(50, 6)
  })

  it("band counts add up to the survey's households within rounding", () => {
    const sum = WEALTH_BANDS.reduce((s, b) => s + b.households, 0) * 1000
    expect(Math.abs(sum - WAS_ROUND_8.households)).toBeLessThanOrEqual(2000)
  })

  it("the banded table alone lands within 4% of the published percentiles", () => {
    // Independent check on the method: drop the six directly published points
    // and see whether Table 2.5 on its own finds them.
    const published = [10, 25, 50, 75, 90]
    const banded = QUANTILE_POINTS.filter((p) => ![...published, 99].includes(p.percentile))
    for (const target of published) {
      const i = banded.findIndex((p) => p.percentile >= target)
      const [a, b] = [banded[i - 1], banded[i]]
      const guess =
        a.wealth + ((target - a.percentile) / (b.percentile - a.percentile)) * (b.wealth - a.wealth)
      expect(Math.abs(guess / wealthAtPercentile(target) - 1)).toBeLessThan(0.04)
    }
  })

  it("puts the average household about two thirds of the way up the line", () => {
    expect(Math.round(MEAN_HOUSEHOLD_WEALTH / 1000)).toBe(503)
    expect(Math.round(percentileOfWealth(MEAN_HOUSEHOLD_WEALTH))).toBe(66)
  })

  it("clamps at both ends and round-trips in between", () => {
    expect(percentileOfWealth(-5_000)).toBe(0)
    expect(percentileOfWealth(0)).toBe(0)
    expect(percentileOfWealth(Number.NaN)).toBeNaN()
    expect(wealthAtPercentile(Number.NaN)).toBeNaN()
    expect(percentileOfWealth(50_000_000)).toBe(99)
    expect(wealthAtPercentile(100)).toBe(3_121_500)
    for (const p of [1, 7, 22, 48, 61, 83, 95]) {
      expect(percentileOfWealth(wealthAtPercentile(p))).toBeCloseTo(p, 6)
    }
  })
})
