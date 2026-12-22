/**
 * Moving coins between two pictures with as little travel as possible.
 *
 * A picture says how many coins each household holds (and, in the household
 * survey, what each coin is made of). These functions decide which coin goes
 * where, so a coin that can stay under its household does stay.
 */
import type { Slot } from "./storyData"

/** One entry per coin: the household it is under, its height, and its make-up. */
export interface Placement {
  household: Int16Array
  level: Int16Array
}

export function placementOf(slots: readonly Slot[]): Placement {
  return {
    household: Int16Array.from(slots, (s) => s.household),
    level: Int16Array.from(slots, (s) => s.level),
  }
}

/**
 * Send every coin of `from` to a slot of `to` made of the same thing.
 * Coins already under the right household stay; the rest are paired in order.
 */
export function matchSlots(from: readonly Slot[], to: readonly Slot[]): Placement {
  const out: Placement = {
    household: new Int16Array(from.length),
    level: new Int16Array(from.length),
  }
  const open = new Map<string, number[]>()
  to.forEach((slot, i) => {
    const key = `${slot.component}:${slot.household}`
    const list = open.get(key)
    if (list) list.push(i)
    else open.set(key, [i])
  })
  const place = (coin: number, slot: number) => {
    out.household[coin] = to[slot].household
    out.level[coin] = to[slot].level
  }
  const homeless: number[] = []
  from.forEach((slot, coin) => {
    const stay = open.get(`${slot.component}:${slot.household}`)?.shift()
    if (stay === undefined) homeless.push(coin)
    else place(coin, stay)
  })
  const free: number[][] = []
  for (const [key, list] of open) {
    const component = Number(key.split(":")[0])
    ;(free[component] ??= []).push(...list)
  }
  free.forEach((list) => list.sort((a, b) => a - b))
  for (const coin of homeless) {
    const slot = free[from[coin].component]?.shift()
    if (slot === undefined) throw new Error("the two pictures hold different coins")
    place(coin, slot)
  }
  return out
}

/**
 * The placement after the stacks change to `counts`. Coins above a stack's new
 * height leave from the top and land on the stacks that grew, in household order.
 */
export function restack(from: Placement, counts: readonly number[]): Placement {
  const out: Placement = {
    household: Int16Array.from(from.household),
    level: Int16Array.from(from.level),
  }
  const height = new Array<number>(counts.length).fill(0)
  const loose: number[] = []
  // Lowest coins first, so the ones that stay keep their order.
  const order = Array.from(from.household, (_, coin) => coin).sort(
    (a, b) => from.level[a] - from.level[b],
  )
  for (const coin of order) {
    const home = from.household[coin]
    if (height[home] < counts[home]) out.level[coin] = height[home]++
    else loose.push(coin)
  }
  let next = 0
  for (const coin of loose) {
    while (next < counts.length && height[next] >= counts[next]) next++
    if (next === counts.length) throw new Error("fewer places than coins")
    out.household[coin] = next
    out.level[coin] = height[next]++
  }
  return out
}
