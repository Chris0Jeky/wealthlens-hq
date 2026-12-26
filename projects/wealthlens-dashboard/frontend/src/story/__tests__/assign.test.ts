// @vitest-environment node
import { describe, expect, it } from "vitest"
import { matchSlots, placementOf, restack, type Placement } from "../assign"
import {
  adultCoins,
  COINS,
  EQUAL_SLOTS,
  HOUSEHOLD_COINS,
  REAL_SLOTS,
  sharesFor,
  YEAR_SHARES,
} from "../storyData"

/** Every household holds the right number of coins, stacked without gaps. */
function expectStacks(p: Placement, counts: readonly number[]) {
  const levels = new Map<number, number[]>()
  p.household.forEach((h, coin) => levels.set(h, [...(levels.get(h) ?? []), p.level[coin]]))
  counts.forEach((n, h) => {
    expect((levels.get(h) ?? []).sort((a, b) => a - b)).toEqual([...Array(n).keys()])
  })
}

describe("matchSlots", () => {
  const real = matchSlots(EQUAL_SLOTS, REAL_SLOTS)

  it("fills the real split exactly, coin for coin", () => {
    expect(real.household).toHaveLength(COINS)
    expectStacks(real, HOUSEHOLD_COINS)
  })

  it("never changes what a coin is made of", () => {
    const made = new Map(REAL_SLOTS.map((s) => [`${s.household}:${s.level}`, s.component]))
    EQUAL_SLOTS.forEach((s, coin) => {
      expect(made.get(`${real.household[coin]}:${real.level[coin]}`)).toBe(s.component)
    })
  })
})

describe("restack", () => {
  it("reaches every year of the long series from the one after it", () => {
    let at = restack(placementOf(REAL_SLOTS), adultCoins(sharesFor(2024)))
    for (const share of [...YEAR_SHARES].reverse()) {
      const counts = adultCoins(share)
      at = restack(at, counts)
      expectStacks(at, counts)
    }
  })

  it("leaves coins alone when nothing changes", () => {
    const start = placementOf(REAL_SLOTS)
    const same = restack(start, HOUSEHOLD_COINS)
    expect([...same.household]).toEqual([...start.household])
    expect([...same.level]).toEqual([...start.level])
  })
})
