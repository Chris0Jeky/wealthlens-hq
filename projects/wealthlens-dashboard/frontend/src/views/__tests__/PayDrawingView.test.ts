import { mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import wages from "../../../public/data/wage-stagnation.json"
import {
  ANSWER,
  copyText,
  GAIN_AFTER,
  GAIN_BEFORE,
  LOWEST_YEAR,
  PACE_2025,
  PASSED_YEAR,
  PAYSLIP_RISE,
  PRICE_RISE,
  REAL_PAY,
  REAL_RISE,
  REAL_RISE_CPI,
  scoreLine,
  YEARS,
} from "@/utils/payDrawing"
import PayDrawingView from "../PayDrawingView.vue"

const mountView = () =>
  mount(PayDrawingView, {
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
  await vi.waitFor(() => expect(wrapper.find(".pay-answer").exists()).toBe(true))
  return wrapper
}

describe("ONS series A3WX and KAB9", () => {
  it("matches the published years, one by one", () => {
    expect(YEARS.map((year) => REAL_PAY[year])).toEqual([
      427, 442, 449, 457, 471, 482, 493, 505, 505, 495, 494, 487, 481, 475, 473, 483, 490, 489, 492,
      500, 504, 520, 512, 514, 524, 528,
    ])
    expect([YEARS[0], YEARS.at(-1)]).toEqual([2000, 2025])
  })

  it("supports every sum the page prints", () => {
    expect([GAIN_BEFORE, GAIN_AFTER]).toEqual([505 - 427, 528 - 505])
    expect(PACE_2025).toBe(671) // 505 + 17 × 9.75
    expect([PAYSLIP_RISE, REAL_RISE]).toEqual([68, 5]) // 728 / 434 and 528 / 505
    expect(PRICE_RISE).toBe(60) // CPIH 138.0 / 86.2
    expect(REAL_RISE_CPI).toBe(3) // (728 / 434) / (138.4 / 84.7)
    expect([LOWEST_YEAR, PASSED_YEAR]).toEqual([2014, 2021])
    // "Pay bought less each year until 2014", and has not been below 2008 since 2021.
    for (let year = 2009; year <= 2014; year++) {
      expect(REAL_PAY[year], String(year)).toBeLessThan(REAL_PAY[year - 1])
    }
    for (let year = 2021; year <= 2025; year++) {
      expect(REAL_PAY[year], String(year)).toBeGreaterThan(REAL_PAY[2008])
    }
  })

  it("quotes the middle employee's gain from our own chart's data", () => {
    const rows = (Array.isArray(wages) ? wages : (wages as { data: unknown[] }).data) as {
      year: number
      real_weekly: number
    }[]
    const pay = (year: number) => rows.find((row) => row.year === year)!.real_weekly
    expect(Math.round((pay(2025) / pay(2008) - 1) * 100)).toBe(1)
  })

  it("scores a guess", () => {
    expect(scoreLine(null)).toBe("You did not draw a line.")
    expect(scoreLine(ANSWER)).toBe("You drew £528. That is exactly right.")
    expect(scoreLine(533)).toBe("You drew £533. That is within £5.")
    expect(scoreLine(534)).toBe("You drew £534, which is £6 a week too high.")
    expect(scoreLine(505)).toBe("You drew £505, which is £23 a week too low.")
  })
})

describe("PayDrawingView", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    window.scrollTo = vi.fn()
  })

  it("gives nothing after 2008 away before the reveal", () => {
    const wrapper = mountView()
    for (const answer of ["528", "671", "£23", "473", "728", "68%", "60%"]) {
      expect(wrapper.html(), answer).not.toContain(answer)
    }
    expect(wrapper.find(".pay-real").exists()).toBe(false)
    expect(wrapper.find(".pay-guess-line").exists()).toBe(false)
    expect(wrapper.find("output").text()).toBe("?")
    expect(wrapper.find("input").attributes("aria-valuetext")).toBe("No guess yet")
  })

  it("moves the line with the slider, and takes a tap where it rests", async () => {
    const wrapper = mountView()
    await wrapper.find("input[type=range]").trigger("click")
    expect(wrapper.find("output").text()).toBe("£600")
    const resting = wrapper.find(".pay-guess-line").attributes("d")
    await wrapper.find("input[type=range]").setValue(450)
    expect(wrapper.find("output").text()).toBe("£450")
    expect(wrapper.find(".pay-guess-line").attributes("d")).not.toBe(resting)
  })

  it("draws to the height of the pointer, only while dragging, and stays on the chart", async () => {
    const wrapper = mountView()
    vi.spyOn(wrapper.find("svg").element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 360, 300),
    )
    const handle = wrapper.find(".pay-handle")
    // jsdom has no PointerEvent: a mouse event with the same name carries the position.
    const send = async (type: string, clientY: number) => {
      handle.element.dispatchEvent(new MouseEvent(type, { bubbles: true, clientY }))
      await wrapper.vm.$nextTick()
    }
    await send("pointermove", 100)
    expect(wrapper.find("output").text()).toBe("?")
    await send("pointerdown", 140)
    await send("pointermove", 78) // a quarter of the way down from £800 to £400
    expect(wrapper.find("output").text()).toBe("£700")
    await send("pointermove", -50)
    expect(wrapper.find("output").text()).toBe("£800")
    await send("pointermove", 400)
    expect(wrapper.find("output").text()).toBe("£400")
    await send("pointerup", 400)
    await send("pointermove", 78)
    expect(wrapper.find("output").text()).toBe("£400")
  })

  it("takes a tap on the chart as a guess, but not once the answer is shown", async () => {
    const wrapper = mountView()
    const tap = async (clientY: number) => {
      const chart = wrapper.find(".pay-chart")
      vi.spyOn(chart.element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 360, 300))
      await chart.trigger("click", { clientY })
    }
    await tap(78)
    expect(wrapper.find("output").text()).toBe("£700")
    await press(wrapper, "Show me")
    await vi.waitFor(() => expect(wrapper.find(".pay-answer").exists()).toBe(true))
    await tap(200)
    expect(wrapper.text()).toContain("You drew £700")
  })

  it("keeps the £528 label clear of a guess on either side", async () => {
    const labelY = async (guess: number) =>
      Number((await answerFor(guess)).find(".pay-real-label").attributes("y"))
    const line = 264 - ((528 - 400) / 400) * 248
    expect(await labelY(480)).toBeLessThan(line)
    expect(await labelY(600)).toBeGreaterThan(line)
  })

  it("shows the answer, the guess and the old pace", async () => {
    const wrapper = await answerFor(600)
    expect(wrapper.find(".pay-number").text()).toBe("£528")
    expect(document.activeElement).toBe(wrapper.find("h1").element)
    expect(wrapper.text()).toContain("You drew £600, which is £72 a week too high.")
    expect(wrapper.text()).toMatch(
      /gained £78 a week in the 8 years to 2008,\s+and £23 in the 17 years after/,
    )
    expect(wrapper.find("svg").attributes("aria-label")).toContain(
      "a low since then of £473 in 2014",
    )
    expect(wrapper.text()).toMatch(/yearly gain as 2000 to 2008: £671\s+\(our sum\)/)
    expect(wrapper.findAll(".pay-key li")).toHaveLength(3)
    expect(wrapper.find(".pay-guess-line").exists()).toBe(true)
  })

  it("draws no guess for a visitor who made none, and starts again clean", async () => {
    const wrapper = await answerFor()
    expect(wrapper.find(".pay-guess-line").exists()).toBe(false)
    expect(wrapper.findAll(".pay-key li")).toHaveLength(2)
    await press(wrapper, "Ask me again")
    await vi.waitFor(() => expect(wrapper.find(".pay-question").exists()).toBe(true))
    expect(wrapper.find("output").text()).toBe("?")
  })

  it("copies the figures with their source", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    const wrapper = await answerFor(500)
    await press(wrapper, "Copy the figures with their source")
    await vi.waitFor(() => expect(wrapper.find("[role=status]").text()).toBe("Copied"))
    const text = writeText.mock.calls[0][0]
    expect(text).toBe(copyText("https://chris0jeky.github.io/wealthlens-hq/tools/pay-since-2008"))
    for (const part of ["£427 to £505", "to £528", "2015 prices", "A3WX", "2026-12-23"]) {
      expect(text).toContain(part)
    }
    vi.unstubAllGlobals()
  })

  it("names the source before and after, and uses no em or en dash", async () => {
    expect(mountView().find("footer a").attributes("href")).toContain("/timeseries/a3wx/lms")
    const wrapper = await answerFor(500)
    expect(wrapper.findAll("footer a").map((link) => link.attributes("href"))).toEqual([
      expect.stringContaining("/timeseries/a3wx/lms"),
      expect.stringContaining("/timeseries/kab9/lms"),
      expect.stringContaining("/timeseries/l522/mm23"),
      expect.stringContaining("/timeseries/d7bt/mm23"),
    ])
    expect(wrapper.text()).not.toMatch(/[–—]/)
  })
})
