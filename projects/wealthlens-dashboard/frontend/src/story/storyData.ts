/**
 * The figures behind the hundred-households story, and how they become coins.
 *
 * One picture, two sources, never mixed in the same moment:
 *
 * 1. Households, Great Britain, April 2020 to March 2022: ONS Wealth and Assets
 *    Survey, "Total wealth: Wealth in Great Britain" workbook, Tables 2.1 and 2.2,
 *    and the bulletin of the same release. The decile totals here are the ones the
 *    site already serves in public/data/wealth-by-decile.json (a test compares them).
 * 2. Adults, 1900 to 2025: World Inequality Database, share of net personal wealth
 *    held by the top 10% and top 1%. Same series as public/data/wealth-shares.json
 *    (a test compares every year).
 *
 * The rule for turning figures into coins: 1,000 coins stand for all the wealth in
 * the source, so one coin is a thousandth of it. Coins are whole, so a stack is the
 * figure rounded to the nearest thousandth of the total.
 */
import { wealthAtPercentile, WAS_ROUND_8 } from "@/utils/wealthDistribution"

export const COINS = 1000
export const HOUSEHOLDS = 100
export const PER_ROW = 10

/** What a coin is made of. The order is also the order in a stack, bottom first. */
export const COMPONENTS = ["property", "pension", "savings", "belongings"] as const
export type Component = (typeof COMPONENTS)[number]

interface DecileWealth {
  /** Total net wealth of the decile, GBP million. */
  total: number
  /** Property net of mortgages, private pensions, net savings and investments, belongings. */
  parts: readonly [number, number, number, number]
}

/**
 * ONS Table 2.2, April 2020 to March 2022 column, GBP million, lowest decile first.
 * The lowest decile's property and savings are negative: debts exceed them.
 */
export const DECILES: readonly DecileWealth[] = [
  { total: 13_897, parts: [-656, 5_584, -14_581, 23_550] },
  { total: 78_424, parts: [687, 21_469, 3_305, 52_963] },
  { total: 195_622, parts: [23_424, 83_155, 11_285, 77_760] },
  { total: 392_482, parts: [133_869, 141_849, 22_298, 94_466] },
  { total: 651_950, parts: [257_335, 237_604, 46_184, 110_828] },
  { total: 955_204, parts: [429_085, 312_733, 80_146, 133_240] },
  { total: 1_322_966, parts: [608_763, 427_018, 132_778, 154_405] },
  { total: 1_805_596, parts: [800_565, 608_578, 211_840, 184_613] },
  { total: 2_628_545, parts: [1_093_601, 959_485, 354_387, 221_072] },
  { total: 5_523_204, parts: [2_114_152, 2_010_229, 1_067_140, 331_683] },
]

/**
 * The wealthiest 1% of households held 10% of all household wealth, the same as the
 * least wealthy half together (ONS bulletin, April 2020 to March 2022).
 */
export const TOP_1_COINS = 100

/** ONS bulletin: median wealth where the household head is 65 to 74 is 33 times that at 16 to 24. */
export const AGE_MULTIPLE = 33

/** Round to whole numbers that still add up to `total` (largest remainder). */
export function shareOut(weights: readonly number[], total: number): number[] {
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0)
  if (sum <= 0 || total <= 0) return weights.map(() => 0)
  const exact = weights.map((w) => (Math.max(0, w) / sum) * total)
  const out = exact.map(Math.floor)
  let left = total - out.reduce((s, n) => s + n, 0)
  const byRemainder = exact
    .map((x, i) => ({ i, r: x - Math.floor(x) }))
    .sort((a, b) => b.r - a.r || b.i - a.i)
  for (const { i } of byRemainder) {
    if (left <= 0) break
    out[i]++
    left--
  }
  return out
}

/** Coins held by each row of ten households, poorest row first. Adds up to 1,000. */
export const ROW_COINS: readonly number[] = shareOut(
  DECILES.map((d) => d.total),
  COINS,
)

/**
 * Coins under each of the 100 households, poorest first.
 *
 * Each row's coins come from Table 2.2. Inside a row they are split in proportion to
 * wealth at that point of the distribution (see wealthDistribution.ts). The last
 * household is pinned to the published top 1% share.
 */
export const HOUSEHOLD_COINS: readonly number[] = ROW_COINS.flatMap((coins, row) => {
  const isTop = row === PER_ROW - 1
  const seats = isTop ? PER_ROW - 1 : PER_ROW
  const weights = Array.from({ length: seats }, (_, i) =>
    wealthAtPercentile(row * PER_ROW + i + 0.5),
  )
  const split = shareOut(weights, isTop ? coins - TOP_1_COINS : coins).sort((a, b) => a - b)
  return isTop ? [...split, TOP_1_COINS] : split
})

/** A place for a coin: which household, how high in the stack, and what it is made of. */
export interface Slot {
  household: number
  level: number
  component: number
}

/** Where every coin sits in the real split, with its make-up taken from its row. */
export const REAL_SLOTS: readonly Slot[] = ROW_COINS.flatMap((coins, row) => {
  const pool = shareOut(DECILES[row].parts, coins)
  const slots: Slot[] = []
  let left = coins
  for (let i = 0; i < PER_ROW; i++) {
    const household = row * PER_ROW + i
    const n = HOUSEHOLD_COINS[household]
    // Each household takes the same mix as what is left in its row.
    const mix = left > 0 ? shareOut(pool, n) : [0, 0, 0, 0]
    left -= n
    let level = 0
    mix.forEach((count, component) => {
      pool[component] -= count
      for (let k = 0; k < count; k++) slots.push({ household, level: level++, component })
    })
  }
  return slots
})

/**
 * What all household wealth is made of, in %, from the national totals of the four
 * parts in Table 2.2. The colours drawn are within half a point of these: a stack of
 * whole coins cannot show a part that is below zero, as savings are in the front row.
 */
export const COMPONENT_PERCENT: readonly number[] = COMPONENTS.map((_, c) => {
  const part = DECILES.reduce((sum, d) => sum + d.parts[c], 0)
  const all = DECILES.reduce((sum, d) => sum + d.parts.reduce((a, b) => a + b, 0), 0)
  return Math.round((100 * part) / all)
})

/** Coins of each make-up across all households, as drawn. */
export const COMPONENT_COINS: readonly number[] = COMPONENTS.map(
  (_, c) => REAL_SLOTS.filter((s) => s.component === c).length,
)

/**
 * The same coins shared equally, ten under each household. Coins of one kind sit
 * together, so the block doubles as a picture of what wealth is made of.
 */
export const EQUAL_SLOTS: readonly Slot[] = COMPONENT_COINS.flatMap((n, component) =>
  Array.from({ length: n }, () => component),
).map((component, i) => ({ household: Math.floor(i / 10), level: i % 10, component }))

/** Share of net personal wealth held by the top 10% and the top 1% of adults, in %. */
export interface YearShare {
  year: number
  top10: number
  top1: number
}

/** World Inequality Database, GB, shweal p90p100 and p99p100 (992 j), from 1900. */
// prettier-ignore
const WID: readonly (readonly [number, number, number])[] = [
  [1900, 96.39, 71.56], [1901, 92.57, 70.88], [1902, 96.47, 71.75], [1903, 95.92, 71.03],
  [1904, 97.05, 71.83], [1905, 96.41, 72.51], [1906, 93.52, 70.41], [1907, 92.21, 69.94],
  [1908, 96.01, 69.64], [1909, 92.16, 70.25], [1910, 94.47, 68.47], [1911, 97.1, 68.89],
  [1912, 96.83, 69.43], [1913, 97.2, 67.63], [1914, 98.82, 69.83], [1919, 91.82, 62.38],
  [1920, 94.08, 59.33], [1921, 92.02, 60.8], [1922, 92.5, 61.85], [1923, 91.33, 59.62],
  [1924, 91.84, 59.71], [1925, 90.66, 59.16], [1926, 92.13, 57.95], [1927, 92.4, 59.77],
  [1928, 91.78, 57.7], [1929, 92.7, 58.04], [1930, 90.51, 57.58], [1931, 92.37, 55.58],
  [1932, 90.86, 55.5], [1933, 90.81, 56.5], [1934, 92.25, 55.88], [1935, 92.0, 56.09],
  [1936, 92.79, 56.96], [1937, 92.14, 55.75], [1938, 90.27, 55.4], [1939, 90.84, 53.6],
  [1940, 90.48, 53.54], [1941, 89.62, 52.5], [1946, 91.65, 49.74], [1947, 90.85, 48.26],
  [1948, 91.05, 47.69], [1949, 89.77, 46.79], [1950, 86.49, 45.11], [1951, 85.13, 44.24],
  [1952, 84.59, 41.29], [1953, 85.1, 42.45], [1954, 84.99, 44.95], [1955, 82.97, 41.05],
  [1956, 81.68, 41.28], [1957, 79.16, 39.08], [1958, 79.05, 37.96], [1959, 79.13, 39.33],
  [1960, 78.34, 38.62], [1961, 77.11, 37.59], [1962, 74.99, 36.3], [1963, 76.32, 36.56],
  [1964, 76.9, 36.19], [1965, 76.58, 35.02], [1966, 74.35, 33.03], [1967, 74.86, 33.75],
  [1968, 75.28, 34.15], [1969, 72.5, 31.23], [1970, 72.1, 30.73], [1971, 71.41, 30.49],
  [1972, 72.94, 30.97], [1973, 69.25, 28.33], [1974, 68.42, 26.78], [1975, 66.05, 25.38],
  [1976, 68.22, 26.04], [1977, 65.01, 23.77], [1978, 66.23, 24.32], [1979, 60.38, 20.85],
  [1980, 58.4, 21.41], [1981, 60.34, 20.73], [1982, 57.92, 20.26], [1983, 57.31, 20.56],
  [1984, 53.14, 18.3], [1985, 55.47, 19.06], [1986, 55.19, 19.16], [1987, 56.88, 19.54],
  [1988, 54.59, 18.03], [1989, 54.68, 19.26], [1990, 51.64, 18.75], [1991, 51.64, 18.36],
  [1992, 54.03, 19.62], [1993, 55.44, 20.31], [1994, 55.69, 20.25], [1995, 52.56, 18.57],
  [1996, 54.06, 19.0], [1997, 56.53, 20.76], [1998, 56.68, 21.19], [1999, 54.89, 20.47],
  [2000, 55.79, 20.38], [2001, 55.12, 20.45], [2002, 55.46, 20.0], [2003, 54.49, 18.75],
  [2004, 54.04, 19.34], [2005, 54.17, 20.26], [2006, 54.46, 20.54], [2007, 54.41, 20.59],
  [2008, 53.84, 20.28], [2009, 54.43, 20.12], [2010, 54.64, 20.08], [2011, 55.86, 20.3],
  [2012, 55.7, 20.77], [2013, 56.79, 22.67], [2014, 57.84, 22.63], [2015, 56.63, 21.42],
  [2016, 57.16, 21.32], [2017, 57.56, 21.26], [2018, 57.15, 21.36], [2019, 57.12, 21.24],
  [2020, 57.0, 21.03], [2021, 57.33, 21.42], [2022, 57.3, 21.36], [2023, 57.1, 21.27],
  [2024, 57.17, 21.39], [2025, 57.06, 21.18],
]

export const YEAR_SHARES: readonly YearShare[] = WID.map(([year, top10, top1]) => ({
  year,
  top10,
  top1,
}))

export const FIRST_YEAR = YEAR_SHARES[0].year
export const LAST_YEAR = YEAR_SHARES[YEAR_SHARES.length - 1].year

/** The latest year with data at or before `year`: the series skips the war years. */
export function sharesFor(year: number): YearShare {
  let found = YEAR_SHARES[0]
  for (const row of YEAR_SHARES) {
    if (row.year > year) break
    found = row
  }
  return found
}

/**
 * Coins under each of 100 adults in one year of the long series. The source gives the
 * share of the top one and of the top ten. Inside the other two groups it gives no
 * split here, so their coins are drawn level, as evenly as whole coins allow.
 */
export function adultCoins(share: YearShare): number[] {
  const top1 = Math.round(share.top1 * 10)
  const top10 = Math.round(share.top10 * 10)
  const level = (coins: number, seats: number) =>
    Array.from(
      { length: seats },
      (_, i) => Math.floor(((i + 1) * coins) / seats) - Math.floor((i * coins) / seats),
    )
  return [...level(COINS - top10, 90), ...level(top10 - top1, 9), top1]
}

/** Highest and lowest top 1% share from `since` to the latest year, in coins. */
export function topOneRange(since: number): { low: number; high: number } {
  const values = YEAR_SHARES.filter((r) => r.year >= since).map((r) => Math.round(r.top1 * 10))
  return { low: Math.min(...values), high: Math.max(...values) }
}

/** One coin in pounds: a thousandth of all household wealth. */
export const COIN_VALUE = WAS_ROUND_8.totalWealth / COINS

/** Real households behind each of the hundred. */
export const HOUSEHOLDS_EACH = WAS_ROUND_8.households / HOUSEHOLDS

/**
 * Which of the hundred households a percentile lands on (0 to 99).
 * "x% have less" puts you on household x + 1, and never past the hundredth.
 */
export function householdForPercentile(percentile: number): number {
  return Math.min(HOUSEHOLDS - 1, Math.max(0, Math.floor(percentile)))
}
