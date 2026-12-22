import { mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { comparedWithBritain, GREAT_BRITAIN, PLACES } from "@/utils/regionalWealth"
import { WAS_ROUND_8 } from "@/utils/wealthDistribution"
import MiddleHouseholdView from "../MiddleHouseholdView.vue"

const mountView = () =>
  mount(MiddleHouseholdView, {
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } },
  })

const press = (wrapper: VueWrapper, text: string) =>
  wrapper
    .findAll("button")
    .find((button) => button.text() === text)!
    .trigger("click")

async function answerFor(place: string, guess?: number) {
  const wrapper = mountView()
  await press(wrapper, place)
  if (guess !== undefined) await wrapper.find("input[type=range]").setValue(guess)
  await press(wrapper, guess === undefined ? "Show me without a guess" : "Show me")
  await vi.waitFor(() => expect(wrapper.find("#mh-answer").exists()).toBe(true))
  return wrapper
}

describe("regional wealth figures", () => {
  it("covers the eleven places ONS publishes and agrees with the site's Great Britain figures", () => {
    expect(PLACES).toHaveLength(11)
    expect(GREAT_BRITAIN).toMatchObject({
      p25: WAS_ROUND_8.p25,
      median: WAS_ROUND_8.median,
      p75: WAS_ROUND_8.p75,
    })
    const interviewed = PLACES.reduce((sum, place) => sum + place.interviewed, 0)
    expect(interviewed).toBe(GREAT_BRITAIN.interviewed)
  })

  it("keeps every median between its quartiles and inside its own margin", () => {
    for (const place of [...PLACES, GREAT_BRITAIN]) {
      expect(place.p25, place.name).toBeLessThan(place.median)
      expect(place.median, place.name).toBeLessThan(place.p75)
      expect(place.low, place.name).toBeLessThan(place.median)
      expect(place.median, place.name).toBeLessThan(place.high)
    }
  })

  it("claims a difference from Great Britain only where the margins do not overlap", () => {
    const named = (verdict: string) =>
      PLACES.filter((place) => comparedWithBritain(place) === verdict).map((place) => place.name)
    expect(named("more")).toEqual(["South West", "East of England", "South East"])
    expect(named("less")).toEqual([
      "Scotland",
      "North East",
      "North West",
      "Yorkshire and the Humber",
    ])
    expect(named("unclear")).toEqual(["Wales", "West Midlands", "East Midlands", "London"])
  })
})

describe("MiddleHouseholdView", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    window.scrollTo = vi.fn()
  })

  it("offers every place, and each leads somewhere", async () => {
    const names = mountView()
      .findAll(".mh-tile")
      .map((tile) => tile.text())
    expect([...names].sort()).toEqual(
      [...PLACES.map((place) => place.name), "Northern Ireland"].sort(),
    )
    for (const place of PLACES) {
      const wrapper = await answerFor(place.name)
      expect(wrapper.find("#mh-answer").text()).toBe(`£${place.median.toLocaleString("en-GB")}`)
      wrapper.unmount()
    }
  })

  it("suggests no number before the visitor guesses", async () => {
    const wrapper = mountView()
    await press(wrapper, "Wales")
    expect(wrapper.find("output").text()).toBe("£ ?")
    expect(wrapper.find("input").attributes("aria-valuetext")).toBe("No guess yet")
    expect(wrapper.text()).not.toContain("266,900")
  })

  it("takes a tap on the resting handle as a guess of the number under it", async () => {
    const wrapper = mountView()
    await press(wrapper, "Wales")
    await wrapper.find("input[type=range]").trigger("click")
    expect(wrapper.find("output").text()).toBe("£500,000")
  })

  it("scores a guess against the margin, not only the exact figure", async () => {
    expect((await answerFor("Wales", 300_000)).text()).toContain(
      "You guessed £300,000. That is inside the survey's margin.",
    )
    expect((await answerFor("Wales", 400_000)).text()).toContain("That is £133,100 too high.")
    expect((await answerFor("Wales", 0)).text()).toContain("That is £266,900 too low.")
    expect((await answerFor("Wales")).text()).toContain("You did not guess.")
  })

  it("says when the survey cannot separate a place from Great Britain", async () => {
    const london = (await answerFor("London")).text()
    expect(london).toContain(
      "The two margins overlap, so these figures do not show whether the middle household in London has",
    )
    expect(london).toContain("ONS advises caution when comparing London")
    const northEast = (await answerFor("North East")).text()
    expect(northEast).toContain(
      "The survey puts the middle household in the North East £113,800 below Great Britain's.",
    )
    expect(northEast).not.toContain("advises caution")
  })

  it("carries the survey caveat and both sources beside the figure", async () => {
    const wrapper = await answerFor("Scotland")
    expect(wrapper.find('[role="img"]').attributes("aria-describedby")).toContain("mh-caveat")
    expect(wrapper.find("#mh-caveat").text()).toContain("suspended in June 2025")
    expect(wrapper.text()).toContain("Table 2.8")
    expect(wrapper.text()).toContain("quality indicators, Table 1.1")
  })

  it("copies the figure with its margin and source, and says if the browser refuses", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error())
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    const wrapper = await answerFor("Wales")
    await press(wrapper, "Copy this figure with its source")
    await vi.waitFor(() => expect(wrapper.find('[role="status"]').text()).toBe("Copied"))
    expect(writeText.mock.calls[0][0]).toContain(
      "in Wales has £266,900 of wealth (95% margin £237,600 to £308,600). Great Britain: £293,700. ONS",
    )
    await press(wrapper, "Copy this figure with its source")
    await vi.waitFor(() => expect(wrapper.find('[role="status"]').text()).toContain("blocked"))
    vi.unstubAllGlobals()
  })

  it("shows no wealth figure for Northern Ireland, which the survey leaves out", async () => {
    const wrapper = mountView()
    await press(wrapper, "Northern Ireland")
    expect(wrapper.find("h1").text()).toBe("This survey does not cover Northern Ireland")
    expect(wrapper.find('[role="img"]').exists()).toBe(false)
    expect(wrapper.text()).toMatch(/Northern Ireland: £[\d,]+ for each person in \d{4}/)
  })

  it("moves focus to each new step and starts the next place without the old guess", async () => {
    const wrapper = await answerFor("London", 500_000)
    expect(document.activeElement?.id).toBe("mh-answer")
    await press(wrapper, "Try another place")
    await vi.waitFor(() => expect(document.activeElement?.id).toBe("mh-title"))
    await press(wrapper, "Scotland")
    expect(wrapper.find("output").text()).toBe("£ ?")
  })
})
