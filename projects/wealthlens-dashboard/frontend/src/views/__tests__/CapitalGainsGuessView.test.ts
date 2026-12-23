import { mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  ALL_GAINS,
  ALL_PEOPLE,
  ANSWER,
  copyText,
  GROUPS,
  percent,
  scoreLine,
  TAX_POUNDS,
  TOP_GAINS,
  TOP_PEOPLE,
  topShare,
  WITH_TRUSTS,
  YEARLY,
} from "@/utils/capitalGainsGuess"
import CapitalGainsGuessView from "../CapitalGainsGuessView.vue"

const mountView = () =>
  mount(CapitalGainsGuessView, {
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } },
  })

const press = (wrapper: VueWrapper, text: string) =>
  wrapper
    .findAll("button")
    .find((button) => button.text() === text)!
    .trigger("click")

async function answerFor(guess?: number) {
  const wrapper = mountView()
  if (guess !== undefined) await wrapper.find("input[type=range]").setValue(guess)
  await press(wrapper, guess === undefined ? "Show me without a guess" : "Show me")
  await vi.waitFor(() => expect(wrapper.find(".cgg-answer").exists()).toBe(true))
  return wrapper
}

const words = (wrapper: VueWrapper) => wrapper.text().replace(/\s+/g, " ")

describe("HMRC Table 2, individuals", () => {
  it("matches the totals and the top band HMRC published for 2024-25", () => {
    expect([ALL_PEOPLE, ALL_GAINS]).toEqual([551, 119_258])
    expect([TOP_PEOPLE, TOP_GAINS]).toEqual([3, 48_474])
  })

  it("supports every sum the page prints", () => {
    // 3, 292 and 256 of 551 thousand people; £48,474m, £67,988m and £2,796m of £119,258m.
    expect(GROUPS.map(({ people, pounds }) => [people, pounds])).toEqual([
      [1, 41],
      [106, 57],
      [93, 2],
    ])
    expect(TAX_POUNDS).toBe(44) // 9,939 / 22,503
    expect(WITH_TRUSTS).toBe(41) // 52,740 / 127,315
    expect(YEARLY.map((row) => percent(topShare(row)))).toEqual(["40.4", "37.3", "35.5", "40.6"])
  })

  it("scores a guess", () => {
    expect(scoreLine(null)).toBe("You did not guess.")
    expect(scoreLine(ANSWER)).toBe("You guessed £41. That is right to the nearest pound.")
    expect(scoreLine(20)).toBe("You guessed £20, which is £21 too low.")
    expect(scoreLine(90)).toBe("You guessed £90, which is £49 too high.")
  })
})

describe("CapitalGainsGuessView", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    window.scrollTo = vi.fn()
  })

  it("gives nothing away before the reveal", () => {
    const wrapper = mountView()
    for (const answer of ["£41", "£57", "£44", "40.6", "48.5", "106", "£5 million"]) {
      expect(wrapper.html(), answer).not.toContain(answer)
    }
    expect(wrapper.find("output").text()).toBe("?")
    expect(wrapper.find("input").attributes("aria-valuetext")).toBe("No guess yet")
    expect(wrapper.findAll(".cgg-coin.is-none")).toHaveLength(100)
  })

  it("moves one coin for each pound, and takes a tap where the slider rests", async () => {
    const wrapper = mountView()
    const slider = wrapper.find("input[type=range]")
    await slider.trigger("click")
    expect(wrapper.find("output").text()).toBe("£50")
    const places = () => wrapper.findAll(".cgg-coin").map((coin) => coin.attributes("style"))
    const before = places()
    await slider.setValue(51)
    expect(places().filter((place, at) => place !== before[at])).toHaveLength(1)
    expect(wrapper.findAll(".cgg-coin.is-top")).toHaveLength(51)
    expect(wrapper.findAll(".cgg-coin.is-rest")).toHaveLength(49)
    expect(wrapper.findAll(".cgg-pounds").map((label) => label.text())).toEqual(["£51", "£49"])
  })

  it.each([0, 100])("keeps all the coins at £%i", async (guess) => {
    const wrapper = mountView()
    await wrapper.find("input[type=range]").setValue(guess)
    expect(wrapper.findAll(".cgg-coin")).toHaveLength(100)
    expect(wrapper.findAll(".cgg-coin.is-top")).toHaveLength(guess)
    expect(wrapper.find("output").text()).toBe(`£${guess}`)
  })

  it("shows three piles, the score and what the figures leave out", async () => {
    const wrapper = await answerFor(20)
    expect(wrapper.find(".cgg-number").text()).toBe("£41")
    expect(document.activeElement).toBe(wrapper.find("h1").element)
    const text = words(wrapper)
    expect(text).toContain("You guessed £20, which is £21 too low.")
    expect(text).toContain("551,000 people paid capital gains tax. About 3,000 of them")
    expect(text).toContain("£48.5 billion of the £119.3 billion")
    expect(text).toContain("What this leaves out")
    expect(text).toContain("32,000 of them separately, with £8.1 billion of gains") // People come in thousands, so 3 stands for 2.5 to 3.5.
    const oneIn = (thousands: number) => Math.round(ALL_PEOPLE / thousands / 10) * 10
    expect(text).toContain(
      `between about 1 in ${oneIn(TOP_PEOPLE + 0.5)} and 1 in ${oneIn(TOP_PEOPLE - 0.5)}.`,
    )
    const piles = (tone: string) => wrapper.findAll(`.cgg-coin.is-${tone}`).length
    expect(["top", "middle", "small"].map(piles)).toEqual([41, 57, 2])
    // Each crowd is one path, with one move for the head and one for the shoulders.
    const people = wrapper
      .findAll(".cgg-crowd")
      .map((path) => path.attributes("d")!.match(/M/g)!.length / 2)
    expect(people).toEqual([1, 106, 93])
    expect(wrapper.find("svg").attributes("aria-label")).toBe(
      "£100 of capital gains shared between 200 people who paid the tax. " +
        "1 person with gains of £5m or more: £41. 106 people with gains of £25,000 to £5m: £57. " +
        "93 people with gains of under £25,000: £2.",
    )
  })

  it("starts again clean", async () => {
    const wrapper = await answerFor(20)
    await press(wrapper, "Ask me again")
    await vi.waitFor(() => expect(wrapper.find(".cgg-question").exists()).toBe(true))
    expect(wrapper.find("output").text()).toBe("?")
    expect(wrapper.findAll(".cgg-coin.is-none")).toHaveLength(100)
    await press(wrapper, "Show me without a guess")
    await vi.waitFor(() => expect(wrapper.text()).toContain("You did not guess."))
  })

  it("copies the figures with their source", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    const wrapper = await answerFor(50)
    await press(wrapper, "Copy the figures with their source")
    await vi.waitFor(() => expect(wrapper.find("[role=status]").text()).toBe("Copied"))
    const text = writeText.mock.calls[0][0]
    expect(text).toBe(
      copyText("https://chris0jeky.github.io/wealthlens-hq/tools/capital-gains-guess"),
    )
    for (const part of ["2024-25", "40.6%", "44.2%", "Table 2", "sheet 2.1a", "2026-12-23"]) {
      expect(text).toContain(part)
    }
    vi.unstubAllGlobals()
  })

  it("names the source and its date before and after, and uses no em or en dash", async () => {
    const source = "https://www.gov.uk/government/statistics/capital-gains-tax-statistics"
    const before = mountView().find("footer")
    expect(before.find("a").attributes("href")).toBe(source)
    expect(before.text()).toContain("published 27 August 2026")
    const wrapper = await answerFor(50)
    expect(wrapper.findAll("footer a").map((link) => link.attributes("href"))).toEqual([
      source,
      `${source}/capital-gains-tax-commentary--2`,
      "https://www.gov.uk/capital-gains-tax/what-you-pay-it-on",
      "https://www.gov.uk/tax-sell-home",
    ])
    expect(wrapper.text()).not.toMatch(/[–—]/)
  })
})
