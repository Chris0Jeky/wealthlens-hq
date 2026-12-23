import { mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  AGE_GROUPS,
  CHILDREN,
  shareWithLeast,
  shareWithMost,
  WEALTH_BANDS,
} from "@/utils/ageByHouseholdWealth"
import HundredChildrenView from "../HundredChildrenView.vue"

const mountView = () =>
  mount(HundredChildrenView, {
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
  await vi.waitFor(() => expect(wrapper.find(".hc-answer").exists()).toBe(true))
  return wrapper
}

describe("ONS Table 2.11 figures", () => {
  it("has seven bands for seven ages, each adding up to 100 give or take rounding", () => {
    expect(WEALTH_BANDS).toHaveLength(7)
    expect(AGE_GROUPS).toHaveLength(7)
    for (const { label, shares } of AGE_GROUPS) {
      expect(shares, label).toHaveLength(7)
      const total = shares.reduce((sum, share) => sum + share, 0)
      expect(Math.abs(total - 100), label).toBeLessThanOrEqual(1)
    }
  })

  it("matches the published table, cell by cell", () => {
    expect(AGE_GROUPS.map(({ label, shares, surveyed }) => [label, ...shares, surveyed])).toEqual([
      ["Under 16", 16, 18, 16, 10, 15, 17, 8, 4292],
      ["16 to 24", 14, 18, 11, 8, 11, 21, 16, 2417],
      ["25 to 34", 14, 23, 22, 10, 13, 11, 6, 2241],
      ["35 to 44", 10, 17, 17, 14, 18, 18, 6, 3090],
      ["45 to 54", 10, 14, 10, 10, 15, 25, 17, 4095],
      ["55 to 64", 8, 9, 8, 6, 13, 27, 29, 5374],
      ["65 and over", 5, 10, 9, 9, 17, 27, 22, 10784],
    ])
  })

  it("adds up to everyone the survey reached", () => {
    // Table 2.11, April 2020 to March 2022, all persons: 32,293.
    expect(AGE_GROUPS.reduce((sum, group) => sum + group.surveyed, 0)).toBe(32_293)
  })

  it("supports the sentence that two children are at the bottom for each one at the top", () => {
    expect(shareWithLeast(CHILDREN)).toBe(16)
    expect(shareWithMost(CHILDREN)).toBe(8)
  })
})

describe("HundredChildrenView", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    window.scrollTo = vi.fn()
  })

  it("draws 100 children and gives no number away before the guess", () => {
    const wrapper = mountView()
    expect(wrapper.findAll(".hc-child")).toHaveLength(100)
    expect(wrapper.findAll(".hc-child.is-most")).toHaveLength(0)
    expect(wrapper.find("output").text()).toBe("?")
    expect(wrapper.find("input").attributes("aria-valuetext")).toBe("No guess yet")
  })

  it("marks as many children as the slider says, and takes a tap where it rests", async () => {
    const wrapper = mountView()
    await wrapper.find("input[type=range]").setValue(3)
    expect(wrapper.findAll(".hc-child.is-most")).toHaveLength(3)
    const fresh = mountView()
    await fresh.find("input[type=range]").trigger("click")
    expect(fresh.find("output").text()).toBe("50")
  })

  it("takes a tap on a child as a guess, and a second tap takes that child back", async () => {
    const wrapper = mountView()
    const field = wrapper.find(".hc-field")
    vi.spyOn(field.element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 100))
    await field.trigger("click", { clientX: 25, clientY: 15 })
    expect(wrapper.find("output").text()).toBe("13")
    await field.trigger("click", { clientX: 25, clientY: 15 })
    expect(wrapper.find("output").text()).toBe("12")
  })

  it("scores the guess", async () => {
    expect((await answerFor(2)).text()).toContain("You guessed 2, which is 6 too few.")
    expect((await answerFor(30)).text()).toContain("You guessed 30, which is 22 too many.")
    expect((await answerFor(8)).text()).toContain("You guessed 8. That is the published figure.")
    expect((await answerFor()).text()).toContain("You did not guess.")
  })

  it("sorts the children into the published bands, and says so to a screen reader", async () => {
    const wrapper = await answerFor(2)
    expect(wrapper.findAll(".hc-child")).toHaveLength(100)
    expect(wrapper.findAll(".hc-child.is-most")).toHaveLength(8)
    expect(wrapper.findAll(".hc-child.is-least")).toHaveLength(16)
    const picture = wrapper.find('[role="img"]')
    expect(picture.attributes("aria-label")).toContain("Less than £20,000: 16")
    expect(picture.attributes("aria-describedby")).toBe("hc-caveat")
    expect(wrapper.find("#hc-caveat").text()).toContain("suspended in June 2025")
    expect(wrapper.find("#hc-caveat").text()).toContain("would publish corrected tables")
    expect(wrapper.text()).toContain("Table 2.11")
  })

  it("draws every age exactly as published, and says when rounding leaves 99 or 101", async () => {
    const wrapper = await answerFor()
    for (const group of AGE_GROUPS) {
      await press(wrapper, group.label)
      const total = group.shares.reduce((sum, share) => sum + share, 0)
      expect(wrapper.findAll(".hc-child"), group.label).toHaveLength(total)
      expect(wrapper.text().includes(`these add up to ${total}`), group.label).toBe(total !== 100)
      expect(wrapper.find('.hc-age[aria-pressed="true"]').text()).toBe(group.label)
    }
    expect(wrapper.find(".hc-summary").text()).toBe(
      "Of 100 people aged 65 and over, 22 live in a household with £1 million or more and 5 in one with less than £20,000.",
    )
    // The answer to the question stays about children.
    expect(wrapper.find(".hc-number").text()).toBe("8")
  })

  it("copies the children's figures with their source, and says if the browser refuses", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error())
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    const wrapper = await answerFor()
    await press(wrapper, "Copy the children's figures with their source")
    await vi.waitFor(() => expect(wrapper.find(".hc-copied").text()).toBe("Copied"))
    expect(writeText.mock.calls[0][0]).toContain("8 live in a household with £1 million or more")
    expect(writeText.mock.calls[0][0]).toContain("Table 2.11")
    await press(wrapper, "Copy the children's figures with their source")
    await vi.waitFor(() => expect(wrapper.find(".hc-copied").text()).toContain("blocked"))
    vi.unstubAllGlobals()
  })

  it("moves focus to each new step, and asks again without the old guess", async () => {
    const wrapper = await answerFor(5)
    expect(document.activeElement?.className).toBe("hc-answer")
    await press(wrapper, "Ask me again")
    await vi.waitFor(() => expect(document.activeElement?.className).toBe("hc-question"))
    expect(wrapper.find("output").text()).toBe("?")
  })
})
