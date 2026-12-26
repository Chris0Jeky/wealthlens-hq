// @vitest-environment node
import { describe, it, expect } from "vitest"
import {
  getDecile,
  getPercentile,
  getContext,
  formatGBP,
  DECILE_BOUNDARIES,
  DECILE_DATA,
  COMPARISON_STATS,
  WEALTH_SHARES,
  DECILE_BOUNDARY_PUBLISHED,
  formatPercentile,
  describePercentileGap,
  isBelowLowestPublished,
  LOWEST_PUBLISHED_PERCENT,
  INTERPOLATION_NOTE,
  PENSION_VALUATION_NOTE,
} from "@/utils/wealthPosition"

describe("DECILE_BOUNDARIES", () => {
  it("holds the published ONS points and rounds the interpolated ones to £1,000", () => {
    expect([...DECILE_BOUNDARIES]).toEqual([
      16_500, 46_000, 104_000, 192_000, 293_700, 420_000, 567_000, 799_000, 1_200_500,
    ])
  })
})

describe("getDecile", () => {
  it("returns 1 for negative and zero wealth", () => {
    expect(getDecile(-5000)).toBe(1)
    expect(getDecile(0)).toBe(1)
  })

  it("puts the published 10th percentile at the start of decile 2", () => {
    expect(getDecile(16_499)).toBe(1)
    expect(getDecile(16_500)).toBe(2)
  })

  it("puts the published median at the start of decile 6", () => {
    expect(getDecile(293_699)).toBe(5)
    expect(getDecile(293_700)).toBe(6)
  })

  it("puts the published 90th percentile at the start of the top 10%", () => {
    expect(getDecile(1_200_499)).toBe(9)
    expect(getDecile(1_200_500)).toBe(10)
  })

  it("classifies from the unrounded curve: £104,100 is below the 30th percentile (£104,307)", () => {
    expect(getDecile(104_100)).toBe(3)
    expect(getDecile(104_306)).toBe(3)
    expect(getDecile(104_307)).toBe(4)
  })

  it("returns null for NaN and infinite input instead of throwing or a decile", () => {
    expect(getDecile(Number.NaN)).toBeNull()
    expect(getDecile(Number.POSITIVE_INFINITY)).toBeNull()
    expect(getDecile(Number.NEGATIVE_INFINITY)).toBeNull()
  })

  it("returns 10 for very large wealth", () => {
    expect(getDecile(100_000_000)).toBe(10)
  })

  it("puts every published edge in the upper decile and the pound below it in the lower", () => {
    DECILE_BOUNDARIES.forEach((boundary, i) => {
      if (!DECILE_BOUNDARY_PUBLISHED[i]) return
      expect(getDecile(boundary - 1)).toBe(i + 1)
      expect(getDecile(boundary)).toBe(i + 2)
    })
  })
})

describe("getPercentile", () => {
  it("returns 0 for zero and negative wealth", () => {
    expect(getPercentile(-50_000)).toBe(0)
    expect(getPercentile(0)).toBe(0)
  })

  it("returns the published percentiles at the published points", () => {
    expect(getPercentile(16_500)).toBe(10)
    expect(getPercentile(70_500)).toBe(25)
    expect(getPercentile(293_700)).toBe(50)
    expect(getPercentile(662_100)).toBe(75)
    expect(getPercentile(1_200_500)).toBe(90)
    expect(getPercentile(3_121_500)).toBe(99)
    expect(getPercentile(3_121_499)).toBe(98)
  })

  it("never claims more than the 99th percentile", () => {
    expect(getPercentile(999_999_999)).toBe(99)
  })

  it("increases monotonically with wealth", () => {
    const values = [-5000, 0, 5000, 50_000, 200_000, 500_000, 1_000_000, 2_000_000, 9_000_000]
    for (let i = 1; i < values.length; i++) {
      expect(getPercentile(values[i])!).toBeGreaterThanOrEqual(getPercentile(values[i - 1])!)
    }
  })
})

describe("getPercentile: top and bottom of the line", () => {
  it("says 99 only from the published 99th percentile point", () => {
    expect(getPercentile(3_000_000)).toBe(98)
    expect(formatPercentile(3_000_000, getPercentile(3_000_000)!)).toBe("98")
    expect(formatPercentile(3_121_500, getPercentile(3_121_500)!)).toBe("at least 99")
  })

  it("returns null for NaN and infinite input", () => {
    expect(getPercentile(Number.NaN)).toBeNull()
    expect(getPercentile(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it("flags wealth below the lowest published point and words it as the lowest 3%", () => {
    for (const w of [-5_000, 0, 1_000, 3_499]) {
      expect(isBelowLowestPublished(w)).toBe(true)
      expect(formatPercentile(w, getPercentile(w)!)).toBe("under 3")
    }
    expect(isBelowLowestPublished(3_500)).toBe(false)
    expect(LOWEST_PUBLISHED_PERCENT).toBe(3)
  })
})

describe("describePercentileGap", () => {
  it("gives a number of points when both are measured", () => {
    expect(describePercentileGap(70_500, 293_700)).toBe("25 points")
  })

  it("does not say 0 points for £3,121,500 against £50 million", () => {
    const text = describePercentileGap(3_121_500, 50_000_000)
    expect(text).toContain("unknown")
    expect(text).not.toMatch(/\b0 points/)
  })

  it("gives a lower bound when only one is in the top 1%", () => {
    expect(describePercentileGap(293_700, 5_000_000)).toMatch(/^at least 49 points/)
    expect(describePercentileGap(5_000_000, 293_700)).toMatch(/^at least 49 points/)
  })

  it("never overstates the bound just under the top 1%", () => {
    expect(describePercentileGap(3_121_500, 3_000_000)).toMatch(/^unknown/)
    expect(describePercentileGap(-1_000, 5_000_000)).toMatch(/^at least 96 points/)
  })

  it("gives a range when one amount is below the lowest published point", () => {
    expect(describePercentileGap(0, 293_700)).toBe("between 47 and 50 points")
    expect(describePercentileGap(0, 3_500)).toBe("up to 3 points")
  })

  it("does not invent a gap between two amounts below the lowest published point", () => {
    expect(describePercentileGap(-1_000, 2_000)).toMatch(/^under 3 points/)
  })

  it("returns null for NaN", () => {
    expect(describePercentileGap(Number.NaN, 1)).toBeNull()
  })
})

describe("getContext", () => {
  it("returns a non-empty string for every decile 1-10", () => {
    for (let d = 1; d <= 10; d++) {
      expect(getContext(d).length).toBeGreaterThan(0)
    }
  })

  it("names the bottom 10% and the Great Britain scope for decile 1", () => {
    const msg = getContext(1)
    expect(msg).toContain("bottom 10%")
    expect(msg).toContain("Great Britain")
    expect(msg).toContain("£16,500")
  })

  it("does not say the median household is above the median", () => {
    expect(getContext(6)).toContain("at or above the median of £293,700")
  })

  it("quotes the published median for decile 5", () => {
    expect(getContext(5)).toContain("£293,700")
  })

  it("gives the top-10% and bottom-half shares and stops at the 99th percentile for decile 10", () => {
    const msg = getContext(10)
    expect(msg).toContain("wealthiest 10%")
    expect(msg).toContain("41%")
    expect(msg).toContain("10%")
    expect(msg).toContain("£3,121,500")
  })

  it("never uses the Round 7 figures or says UK households", () => {
    for (let d = 1; d <= 10; d++) {
      const msg = getContext(d)
      expect(msg).not.toMatch(/302,500|1\.48|43%/)
      expect(msg).not.toContain("UK households")
    }
  })
})

describe("formatGBP", () => {
  it("formats positive numbers with pound sign", () => {
    expect(formatGBP(5000)).toBe("£5,000")
  })

  it("formats zero", () => {
    expect(formatGBP(0)).toBe("£0")
  })

  it("formats negative numbers with minus sign before pound", () => {
    expect(formatGBP(-900)).toBe("-£900")
  })

  it("formats large numbers with comma separators", () => {
    expect(formatGBP(1_200_500)).toBe("£1,200,500")
  })

  it("rounds to whole numbers", () => {
    expect(formatGBP(5000.75)).toBe("£5,001")
  })
})

describe("DECILE_DATA", () => {
  it("has exactly 10 entries", () => {
    expect(DECILE_DATA).toHaveLength(10)
  })

  it("has decile numbers 1 through 10", () => {
    DECILE_DATA.forEach((d, i) => {
      expect(d.decile).toBe(i + 1)
    })
  })

  it("decile 1 has null lower bound", () => {
    expect(DECILE_DATA[0].lowerBound).toBeNull()
  })

  it("decile 10 has null upper bound", () => {
    expect(DECILE_DATA[9].upperBound).toBeNull()
  })

  it("has continuous boundaries (upper of n = lower of n+1)", () => {
    for (let i = 0; i < DECILE_DATA.length - 1; i++) {
      expect(DECILE_DATA[i].upperBound).toBe(DECILE_DATA[i + 1].lowerBound)
    }
  })
})

describe("COMPARISON_STATS", () => {
  it("holds the published Round 8 figures", () => {
    expect(COMPARISON_STATS.medianGB).toBe(293_700)
    expect(COMPARISON_STATS.top10Threshold).toBe(1_200_500)
    expect(COMPARISON_STATS.top1Threshold).toBe(3_121_500)
    expect(COMPARISON_STATS.medianBottom50).toBe(70_500)
    expect(COMPARISON_STATS.meanGB).toBe(502_700)
  })

  it("cites ONS Round 8, April 2020 to March 2022", () => {
    expect(COMPARISON_STATS.source).toContain("ONS")
    expect(COMPARISON_STATS.source).toContain("April 2020 to March 2022")
    expect(COMPARISON_STATS.sourceUrl).toContain("april2020tomarch2022")
  })

  it("bottom-50% median is the 25th percentile and sits in decile 3", () => {
    expect(COMPARISON_STATS.medianBottom50).toBeGreaterThan(DECILE_BOUNDARIES[0])
    expect(getDecile(COMPARISON_STATS.medianBottom50)).toBe(3)
    expect(COMPARISON_STATS.medianBottom50).toBe(DECILE_DATA[2].median)
  })

  it("top-10% and bottom-half wealth shares come from the decile series", () => {
    expect(WEALTH_SHARES.top10Percent).toBe(41)
    expect(WEALTH_SHARES.bottom50Percent).toBe(10)
  })

  it("says what is interpolated and that pensions are valued differently", () => {
    expect(INTERPOLATION_NOTE).toContain("interpolated")
    expect(PENSION_VALUATION_NOTE).toContain("pensions")
    expect(PENSION_VALUATION_NOTE).toContain("not comparable")
  })
})

describe("DECILE_DATA medians", () => {
  it("marks only the published medians (deciles 3 and 8)", () => {
    expect(DECILE_DATA.filter((d) => d.medianPublished).map((d) => d.decile)).toEqual([3, 8])
    expect(DECILE_DATA[7].median).toBe(662_100)
  })

  it("puts each decile median inside its own decile", () => {
    for (const d of DECILE_DATA) expect(getDecile(d.median)).toBe(d.decile)
  })

  it("marks interpolated edges with ~ and leaves published edges bare", () => {
    expect(DECILE_DATA[0].rangeLabel).toBe("under £16,500")
    expect(DECILE_DATA[1].rangeLabel).toBe("£16,500 – ~£46,000")
    expect(DECILE_DATA[9].rangeLabel).toBe("£1,200,500+")
  })
})
