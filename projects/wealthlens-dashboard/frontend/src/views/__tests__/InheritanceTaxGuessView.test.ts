import { mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import InheritanceTaxGuessView from "../InheritanceTaxGuessView.vue"

const mountView = () =>
  mount(InheritanceTaxGuessView, {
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
  await vi.waitFor(() => expect(wrapper.find(".iht-answer").exists()).toBe(true))
  return wrapper
}

describe("InheritanceTaxGuessView", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    window.scrollTo = vi.fn()
  })

  it("asks the question and draws 100 alike envelopes", () => {
    const wrapper = mountView()
    expect(wrapper.find("h1").text()).toBe(
      "Of 100 people who die in the UK, how many leave an estate that pays inheritance tax?",
    )
    expect(wrapper.findAll(".iht-envelope")).toHaveLength(100)
    expect(wrapper.findAll(".iht-envelope.is-none")).toHaveLength(100)
    expect(wrapper.find("output").text()).toBe("?")
    expect(wrapper.find("input").attributes("aria-valuetext")).toBe("No guess yet")
  })

  it("gives no answer figure in the text, the html or an aria-label before the reveal", () => {
    const wrapper = mountView()
    for (const answer of ["4.72", "5.9", "89.38", "13%", "5.96", "2.65", "40%", "10,500"]) {
      expect(wrapper.html(), answer).not.toContain(answer)
    }
    // The only numbers a visitor reads before guessing are the 100 and the slider's ends.
    expect(wrapper.text().match(/\d+/g)).toEqual(["100", "100"])
    const labels = wrapper.findAll("[aria-label]").map((el) => el.attributes("aria-label"))
    expect(labels.join(" ").match(/\d+/g)).toEqual(["100"])
  })

  it("marks as many envelopes as the slider says, and takes a tap where it rests", async () => {
    const wrapper = mountView()
    await wrapper.find("input[type=range]").setValue(7)
    expect(wrapper.findAll(".iht-envelope.is-picked")).toHaveLength(7)
    const fresh = mountView()
    await fresh.find("input[type=range]").trigger("click")
    expect(fresh.find("output").text()).toBe("50")
  })

  it("takes a tap on an envelope as a guess, and a second tap takes it back", async () => {
    const wrapper = mountView()
    const field = wrapper.find(".iht-field")
    vi.spyOn(field.element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 100))
    await field.trigger("click", { clientX: 25, clientY: 15 })
    expect(wrapper.find("output").text()).toBe("13")
    await field.trigger("click", { clientX: 25, clientY: 15 })
    expect(wrapper.find("output").text()).toBe("12")
  })

  it("shows the answer and scores the guess", async () => {
    const wrapper = await answerFor(30)
    expect(wrapper.find(".iht-number").text()).toBe("5")
    expect(wrapper.find("h1").text()).toContain(
      "of 100 deaths in the UK led to an inheritance tax charge",
    )
    expect(wrapper.text()).toContain(
      "HMRC's figure is 4.72%, for deaths from 6 April 2023 to 5 April 2024.",
    )
    expect(wrapper.text()).toContain("You guessed 30, which is 25 too many.")
    expect((await answerFor(5)).text()).toContain(
      "You guessed 5. That is right to the nearest whole number.",
    )
    expect((await answerFor()).text()).toContain("You did not guess.")
  })

  it("sorts the envelopes into 5 sealed, 6 opened and 89 plain, and says so to a screen reader", async () => {
    const wrapper = await answerFor(2)
    expect(wrapper.findAll(".iht-envelope")).toHaveLength(100)
    expect(wrapper.findAll(".iht-envelope.is-paid")).toHaveLength(5)
    expect(wrapper.findAll(".iht-envelope.is-sent")).toHaveLength(6)
    expect(wrapper.findAll(".iht-envelope.is-plain")).toHaveLength(89)
    expect(wrapper.find('[role="img"].iht-field').attributes("aria-label")).toContain(
      "Paid tax: 5. Sent to HMRC, no tax due: 6. Not reported to HMRC: 89.",
    )
    // The groups are named in words, not only in colour.
    expect(wrapper.findAll(".iht-group").map((group) => group.text())).toEqual([
      "Paid tax5",
      "Sent to HMRC, no tax due6",
      "Not reported to HMRC89",
    ])
  })

  it("draws one bar a year with the highest, lowest and last marked, and describes them", async () => {
    const wrapper = await answerFor()
    expect(wrapper.findAll(".iht-year")).toHaveLength(23)
    expect(wrapper.find(".iht-year.is-high").exists()).toBe(true)
    expect(wrapper.findAll(".iht-year.is-low")).toHaveLength(1)
    expect(wrapper.findAll(".iht-year.is-last")).toHaveLength(1)
    const bars = wrapper
      .findAll(".iht-bar")
      .map((bar) => parseFloat(bar.attributes("style")!.split(":")[1]))
    expect(Math.max(...bars)).toBeCloseTo((5.96 / 6) * 100, 1)
    expect(wrapper.find(".iht-years").attributes("aria-label")).toContain(
      "Highest 5.96% in 2006-07, lowest 2.65% in 2009-10, 4.72% in 2023-24, the highest since 2006-07.",
    )
  })

  it("sets 13% beside the 40% everyone knows, and HMRC's six bands in its order", async () => {
    const wrapper = await answerFor()
    const rows = wrapper.findAll(".iht-rates li").map((row) => row.text())
    expect(rows).toEqual([
      "The headline rate40%",
      "Average for every estate that paid13%",
      "£300,000 to £400,0004%",
      "£1 million to £1.5 million12%",
      "£1.5 million to £2 million19%",
      "£2 million to £7.5 million25%",
      "£7.5 million to £10 million23%",
      "Above £10 million18%",
    ])
    // The bars are drawn against the 40%, so 13% is a third of the full width.
    const widths = wrapper
      .findAll(".iht-rate-bar")
      .map((bar) => Number(parseFloat(bar.attributes("style")!.split(":")[1]).toFixed(1)))
    expect(widths).toEqual([100, 32.5, 10, 30, 47.5, 62.5, 57.5, 45])
    expect(wrapper.text()).toContain("such as business property relief")
    expect(wrapper.text()).not.toMatch(/loophole|only the rich/i)
  })

  it("lists the cautions, with the changes since and where they come from", async () => {
    const wrapper = await answerFor()
    const care = wrapper.find(".iht-care").text()
    expect(wrapper.find(".iht-verdict").text()).toBe(
      "This counts deaths, not families. Married couples and civil partners can normally leave everything to each other with no tax (GOV.UK). The estates of widowed people paid 59% of the tax.",
    )
    expect(care).toContain(
      "So the 6 and the 89 cannot be compared with years before 2022-23. The 5 can be.",
    )
    expect(care).toContain(
      "full relief for farms and businesses stops at £2.5 million a person, plus any part a late husband, wife or civil partner did not use, with half relief above that",
    )
    expect(care).toContain(
      "The government estimates that up to 10,500 more estates will pay in 2027-28",
    )
    expect(care).toContain("up to about 38,500 will pay more")
    expect(care).toContain("It says to treat both numbers as a maximum.")
    expect(care).toContain("Most estates will continue to have no Inheritance Tax liability")
    expect(care).toContain("scheduled for July 2027")
    const links = wrapper.findAll(".iht-care a").map((a) => a.attributes("href"))
    expect(links).toEqual([
      "https://www.gov.uk/guidance/agricultural-relief-on-inheritance-tax",
      "https://www.gov.uk/government/publications/inheritance-tax-unused-pension-funds-and-death-benefits/inheritance-tax-unused-pension-funds-and-death-benefits",
    ])
    expect(wrapper.find(".iht-sources").text()).toContain("accessed 2026-12-23")
  })

  it("copies the figures with their source, and says if the browser refuses", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error())
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    const wrapper = await answerFor()
    await press(wrapper, "Copy the figures with their source")
    await vi.waitFor(() => expect(wrapper.find(".iht-copied").text()).toBe("Copied"))
    expect(writeText.mock.calls[0][0]).toContain("5 led to an inheritance tax charge")
    const copied = writeText.mock.calls[0][0]
    expect(copied).toContain(
      "For the estates that paid, the average share of the estate paid in tax",
    )
    // Each figure's own source, with its address: the 13% is not in Table 12.1.
    for (const part of [
      "Table 12.1",
      "commentary, Figure 3",
      "liabilities-statistics;",
      "-commentary;",
    ]) {
      expect(copied).toContain(part)
    }
    await press(wrapper, "Copy the figures with their source")
    await vi.waitFor(() => expect(wrapper.find(".iht-copied").text()).toContain("blocked"))
    vi.unstubAllGlobals()
  })

  it("moves focus to each new step, and asks again without the old guess", async () => {
    const wrapper = await answerFor(5)
    expect(document.activeElement?.className).toBe("iht-answer")
    await press(wrapper, "Ask me again")
    await vi.waitFor(() => expect(document.activeElement?.className).toBe("iht-question"))
    expect(wrapper.find("output").text()).toBe("?")
  })
})
