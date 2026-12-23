import { flushPromises, mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import YearYouTurned18View from "../YearYouTurned18View.vue"

const COUNCILS = readFileSync(
  resolve(__dirname, "../../../public/data/home-years-of-pay-councils.json"),
  "utf-8",
)

/** Reduced motion on by default, so drawings reach their final size at once. */
function stubMotion(reduced: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduced && query.includes("reduce"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

function stubCouncils(ok = true) {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () =>
    ok
      ? ({ ok: true, status: 200, json: async () => JSON.parse(COUNCILS) } as Response)
      : Promise.reject(new TypeError("Failed to fetch")),
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

const mountView = (address = "") => {
  window.history.replaceState({}, "", `/wealthlens-hq/tools/year-you-turned-18${address}`)
  return mount(YearYouTurned18View, {
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
}

const press = (wrapper: VueWrapper, text: string) =>
  wrapper
    .findAll("button")
    .find((button) => button.text() === text)!
    .trigger("click")

const placeSelect = (wrapper: VueWrapper) => wrapper.find<HTMLSelectElement>("#hy-place")
const yearSelect = (wrapper: VueWrapper) => wrapper.find<HTMLSelectElement>("#hy-year")
const wallHeight = (wrapper: VueWrapper, which: "then" | "now") =>
  Number(wrapper.find(`.ph-house.is-${which} .ph-wall`).attributes("height"))
const live = (wrapper: VueWrapper) => wrapper.find("[aria-live]")

/** jsdom has no PointerEvent: a mouse event with the same name carries the position. */
function pointer(wrapper: { element: Element }, type: string, clientY = 0) {
  const event = new MouseEvent(type, { bubbles: true, clientY })
  Object.defineProperty(event, "pointerId", { value: 1 })
  wrapper.element.dispatchEvent(event)
  return nextTick()
}

async function guessAndReveal(wrapper: VueWrapper, guess?: number) {
  if (guess !== undefined) await wrapper.find("input[type=range]").setValue(guess)
  await press(wrapper, guess === undefined ? "Show me without a guess" : "Show me")
  await flushPromises()
}

describe("YearYouTurned18View", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    window.scrollTo = vi.fn()
    Element.prototype.scrollIntoView = vi.fn()
    stubMotion(true)
    stubCouncils()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it("works with no choice: England, 1997, and the home of that year", () => {
    const wrapper = mountView()
    expect(placeSelect(wrapper).element.value).toBe("E92000001")
    expect(yearSelect(wrapper).element.value).toBe("1997")
    expect(wrapper.find("h1").text()).toBe(
      "The year you turned 18, how many years' pay was a home?",
    )
    expect(wrapper.find(".hy-then").text()).toBe(
      "In 1997 a typical home in England cost 3.5 years of typical pay.",
    )
    expect(wrapper.find(".hy-ask").text()).toBe("And in 2025? Drag the second roof to guess.")
    // Both houses are on the page, the second one still a ghost, and no number is suggested.
    expect(wrapper.findAll(".ph-house")).toHaveLength(2)
    expect(wrapper.find(".ph-house.is-now").classes()).toContain("is-ghost")
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("?")
    expect(wrapper.find("input[type=range]").attributes("aria-valuetext")).toBe("No guess yet")
    expect(wrapper.text()).toContain("Show me without a guess")
  })

  it("draws England 1997 as three storeys and a bit over half of a fourth", () => {
    const wrapper = mountView()
    // Scale 10 over 234 units: 23.4 a storey. 3.54 years is 82.8 high.
    const unit = (274 - 14 - 26) / 10
    expect(wallHeight(wrapper, "then")).toBeCloseTo(3.54 * unit, 1)
    // Floor lines between storeys 1-2, 2-3 and 3-4: three of them, four storeys in all.
    expect(wrapper.findAll(".ph-house.is-then .ph-floor")).toHaveLength(3)
  })

  it("gives the guess slider half-year steps and speaks the value", async () => {
    const wrapper = mountView()
    const slider = wrapper.find("input[type=range]")
    expect(slider.attributes("step")).toBe("0.5")
    expect(slider.attributes("aria-label")).toBe(
      "Your guess for a typical home in England today, in years of pay",
    )
    await slider.setValue(7.5)
    expect(slider.attributes("aria-valuetext")).toBe("7 and a half years of pay")
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("7.5")
    expect(wrapper.find(".ph-house.is-now").classes()).not.toContain("is-ghost")
    await slider.setValue(3)
    expect(slider.attributes("aria-valuetext")).toBe("3 years of pay")
    expect(wallHeight(wrapper, "now")).toBeCloseTo(3 * 23.4, 1)
  })

  it("takes a tap on a slider where it rests as a guess", async () => {
    const wrapper = mountView()
    await wrapper.find("input[type=range]").trigger("click")
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("5.0")
  })

  it("follows a drag of the roof, and holds the guess to the scale in half years", async () => {
    const wrapper = mountView()
    vi.spyOn(wrapper.find("svg.ph-svg").element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 360, 300),
    )
    const hit = wrapper.find(".ph-hit")
    // Ridge at y=118 means eaves at 118 + 26 = 144: (274 - 144) / 23.4 = 5.56, held to 5.5.
    await pointer(hit, "pointerdown", 118)
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("5.5")
    await pointer(hit, "pointermove", 60)
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("8.0")
    await pointer(hit, "pointerup")
    await pointer(hit, "pointermove", 100)
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("8.0")
    // Dragged off the top of the picture: never past the scale.
    await pointer(hit, "pointerdown", -400)
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("10.0")
  })

  it("reveals the answer in a sentence, then the prices and pay behind both years", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper, 7.5)
    expect(wrapper.find(".hy-answer").text()).toBe(
      "In 2025 a typical home in England cost 7.6 years of typical pay. In 1997 it was 3.5.",
    )
    expect(wrapper.find(".hy-score").text()).toBe("You guessed 7.5, which is 0.1 too low.")
    const rows = wrapper
      .findAll(".hy-money li")
      .map((row) => [row.find(".hy-year").text(), ...row.findAll("b").map((b) => b.text())])
    expect(rows).toEqual([
      ["1997", "£59,995", "£16,958"],
      ["2025", "£300,000", "£39,298"],
    ])
    expect(wrapper.find(".hy-verdict").text()).toBe(
      "The highest year ONS has for England is 2021, at 9.1 years of pay. It has come down since.",
    )
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("7.6")
    // The real height, with the guess line kept beside it.
    expect(wallHeight(wrapper, "now")).toBeCloseTo(7.63 * 23.4, 1)
    expect(wrapper.find(".ph-guess").text()).toContain("7.5")
    expect(wrapper.find("input[type=range]").exists()).toBe(false)
  })

  it("scores a guess without one, and a guess that is right", async () => {
    expect(
      (
        await (async () => {
          const w = mountView()
          await guessAndReveal(w)
          return w
        })()
      ).text(),
    ).toContain("You did not guess.")
    document.body.innerHTML = ""
    // The North East in 2025 is 5.0 on the page.
    const right = mountView("?place=E12000001&year=1997")
    await guessAndReveal(right, 5)
    expect(right.find(".hy-score").text()).toBe("You guessed 5.0. That matches the figure shown.")
  })

  it("announces the answer once: one live region, empty until the reveal", async () => {
    const wrapper = mountView()
    expect(wrapper.findAll("[aria-live]")).toHaveLength(1)
    expect(live(wrapper).text()).toBe("")
    await guessAndReveal(wrapper, 6)
    expect(wrapper.findAll("[aria-live]")).toHaveLength(1)
    expect(live(wrapper).text()).toBe(
      "In 2025 a typical home in England cost 7.6 years of typical pay. In 1997 it was 3.5.",
    )
    expect(live(wrapper).attributes("aria-live")).toBe("polite")
    // The same sentence is not repeated elsewhere for a second announcement.
    expect(wrapper.text().split("In 2025 a typical home in England cost").length - 1).toBe(1)
  })

  it("updates both houses and the sentence at once when the year changes after the reveal", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper, 7)
    const before = wallHeight(wrapper, "then")
    await yearSelect(wrapper).setValue("2021")
    expect(wallHeight(wrapper, "then")).toBeGreaterThan(before)
    expect(wallHeight(wrapper, "then")).toBeCloseTo(9.06 * 23.4, 1)
    expect(wallHeight(wrapper, "now")).toBeCloseTo(7.63 * 23.4, 1)
    expect(live(wrapper).text()).toContain("In 2021 it was 9.1.")
    expect(wrapper.find(".hy-cap.is-then b").text()).toBe("9.1")
    expect(wrapper.find("svg.ph-svg").attributes("aria-label")).toContain(
      "Left: 2021, 9.1 years of pay",
    )
  })

  it("says it plainly when the figure has fallen since the chosen year", async () => {
    const wrapper = mountView("?place=E92000001&year=2021")
    await guessAndReveal(wrapper, 9)
    expect(wrapper.text()).toContain("Between 2021 and 2025 it came down by 1.5 years of pay.")
    // The headline has 9.1 and 7.6, so the box does not say them again.
    expect(wrapper.find(".hy-verdict").text()).toBe("2021 is the highest year ONS has for England.")
    const page = wrapper.find(".hy-live").text() + wrapper.find(".hy-verdict").text()
    expect(page.match(/9\.1/g)).toHaveLength(1)
    expect(wrapper.text()).not.toMatch(/better|worse|fault|blame/i)
  })

  it("says it plainly when the figure has barely moved", async () => {
    const wrapper = mountView("?place=W92000004&year=2010")
    await guessAndReveal(wrapper, 6)
    expect(live(wrapper).text()).toBe(
      "In 2025 a typical home in Wales cost 6.0 years of typical pay. In 2010 it was 5.8.",
    )
    // The headline said both numbers: no second sentence about a change.
    expect(wrapper.text()).not.toContain("barely moved")
    expect(wrapper.text()).not.toContain("Between 2010 and 2025")
    expect(wrapper.find(".hy-verdict").text()).toBe(
      "The highest year ONS has for Wales is 2007, at 6.6 years of pay.",
    )
  })

  it("changes both houses to a new place on one shared scale, and says the scale changed", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper, 7)
    expect(wrapper.find(".hy-scale").text()).toBe(
      "One storey is one year of pay. The scale goes up to 10.",
    )
    await placeSelect(wrapper).setValue("E12000007")
    expect(wrapper.find(".hy-scale").text()).toBe(
      "The scale has changed. It now goes up to 14 years of pay, so that the highest year for London fits.",
    )
    // 14 on the scale; both houses use the same unit: (274 - 14 - 26) / 14.
    const unit = (274 - 14 - 26) / 14
    expect(wallHeight(wrapper, "then")).toBeCloseTo(4.0 * unit, 1)
    expect(wallHeight(wrapper, "now")).toBeCloseTo(10.61 * unit, 1)
    expect(wrapper.find(".ph-scale").text()).toContain("14")
    expect(live(wrapper).text()).toContain("a typical home in London cost 10.6 years")
  })

  it("scores a guess from the two numbers on the page", async () => {
    // Wales 2025 is 6.0 on the page (published 5.95): 7.0 against 6.0 is 1.0, not 1.1.
    const wrapper = mountView("?place=W92000004&year=2010")
    await guessAndReveal(wrapper, 7)
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("6.0")
    expect(wrapper.find(".hy-score").text()).toBe("You guessed 7.0, which is 1.0 too high.")
  })

  it("lets go of the guess when the place changes, and says nothing about it", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper, 8)
    expect(wrapper.find(".hy-score").text()).toContain("You guessed 8.0")
    await placeSelect(wrapper).setValue("E12000007")
    expect(wrapper.find(".hy-score").exists()).toBe(false)
    expect(wrapper.text()).not.toContain("You did not guess")
    expect(wrapper.find(".ph-guess").exists()).toBe(false)
    expect(wrapper.find("svg.ph-svg").attributes("aria-label")).not.toContain("your guess")
    // A new year keeps a guess made for this place.
    await press(wrapper, "Guess again")
    await wrapper.find("input[type=range]").setValue(9)
    await press(wrapper, "Show me")
    await yearSelect(wrapper).setValue("2010")
    expect(wrapper.find(".hy-score").text()).toBe("You guessed 9.0, which is 1.6 too low.")
    // Before a reveal, a new place clears a guess that was only on the roof.
    await press(wrapper, "Guess again")
    await placeSelect(wrapper).setValue("E92000001")
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("?")
    expect(wrapper.find(".ph-house.is-now").classes()).toContain("is-ghost")
  })

  it("says 'You did not guess' only when the button was pressed without a guess here", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper)
    expect(wrapper.find(".hy-score").text()).toBe("You did not guess.")
    await placeSelect(wrapper).setValue("E12000001")
    expect(wrapper.find(".hy-score").exists()).toBe(false)
    await yearSelect(wrapper).setValue("2003")
    expect(wrapper.find(".hy-score").exists()).toBe(false)
  })

  it("keeps the every-year chart and table back until the answer is shown", async () => {
    const wrapper = mountView("?place=E92000001&year=2003")
    expect(wrapper.find(".hy-chart").exists()).toBe(false)
    expect(wrapper.findAll(".hy-bar")).toHaveLength(0)
    expect(wrapper.find("table").exists()).toBe(false)
    for (const given of [
      "Every year for",
      "7.63",
      "7.6",
      "300,000",
      "39,298",
      "View data as table",
    ]) {
      expect(wrapper.text(), given).not.toContain(given)
    }
    expect(wrapper.html()).not.toContain("7.63")
    await guessAndReveal(wrapper, 6)
    expect(wrapper.find(".hy-chart").exists()).toBe(true)
    expect(wrapper.text()).toContain("Every year for England")
    // Guess again takes it away again.
    await press(wrapper, "Guess again")
    expect(wrapper.find(".hy-chart").exists()).toBe(false)
  })

  it("draws every year as a bar, marks the chosen year and 2025, and has a table", async () => {
    const wrapper = mountView("?place=E92000001&year=2003")
    await guessAndReveal(wrapper, 6)
    expect(wrapper.findAll(".hy-bar")).toHaveLength(29)
    expect(wrapper.findAll(".hy-bar.is-chosen")).toHaveLength(1)
    expect(wrapper.findAll(".hy-bar.is-now")).toHaveLength(1)
    expect(wrapper.find(".hy-bar-label.is-chosen").text()).toBe("2003")
    expect(wrapper.find(".hy-bar-label.is-now").text()).toBe("2025")
    const rows = wrapper.findAll("tbody tr")
    expect(rows).toHaveLength(29)
    expect(rows[0].text()).toContain("1997*")
    expect(rows[0].text()).toContain("3.54")
    expect(rows[0].text()).toContain("59,995")
    expect(wrapper.find("summary").text()).toBe("View data as table")
  })

  it("reads a place and a year from the address", () => {
    const wrapper = mountView("?place=E12000007&year=2003")
    expect(placeSelect(wrapper).element.value).toBe("E12000007")
    expect(yearSelect(wrapper).element.value).toBe("2003")
    expect(wrapper.find(".hy-then").text()).toBe(
      "In 2003 a typical home in London cost 7.1 years of typical pay.",
    )
  })

  it("ignores a bad place, a bad year and a place from another country", () => {
    for (const address of [
      "?place=banana&year=1850",
      "?place=S12000033&year=2030",
      "?place=%3Cscript%3E&year=NaN",
      "?place=E12000007%00&year=19970",
    ]) {
      document.body.innerHTML = ""
      const wrapper = mountView(address)
      expect(placeSelect(wrapper).element.value, address).toBe("E92000001")
      expect(yearSelect(wrapper).element.value, address).toBe("1997")
    }
    document.body.innerHTML = ""
    // A good year survives a bad place.
    expect(yearSelect(mountView("?place=nope&year=2010")).element.value).toBe("2010")
  })

  it("puts the place and year in the address once chosen, and nothing else", async () => {
    const wrapper = mountView()
    expect(window.location.search).toBe("")
    await placeSelect(wrapper).setValue("E12000007")
    expect(window.location.search).toBe("?place=E12000007&year=1997")
    await yearSelect(wrapper).setValue("2010")
    expect(window.location.search).toBe("?place=E12000007&year=2010")
    await guessAndReveal(wrapper, 8.5)
    expect(window.location.search).toBe("?place=E12000007&year=2010")
    expect(wrapper.find(".hy-share a").attributes("href")).toBe(
      "https://chris0jeky.github.io/wealthlens-hq/tools/year-you-turned-18?place=E12000007&year=2010",
    )
  })

  it("does not fetch the councils until the search is opened", async () => {
    const fetchMock = stubCouncils()
    const wrapper = mountView()
    await flushPromises()
    expect(fetchMock).not.toHaveBeenCalled()
    await press(wrapper, "Find a council")
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/data\/home-years-of-pay-councils\.json$/)
    // Closing and opening again does not fetch twice.
    await press(wrapper, "Find a council")
    await press(wrapper, "Find a council")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("finds a council by typing, and shows its houses", async () => {
    const wrapper = mountView()
    await press(wrapper, "Find a council")
    await flushPromises()
    await wrapper.find("#hy-council-input").setValue("hartle")
    expect(wrapper.find('[role="status"]').text()).toBe("1 council matches.")
    await wrapper.find(".hy-result").trigger("click")
    expect(placeSelect(wrapper).element.selectedOptions[0].text.trim()).toBe("Hartlepool")
    expect(wrapper.find(".hy-then").text()).toBe(
      "In 1997 a typical home in Hartlepool cost 2.6 years of typical pay.",
    )
    expect(window.location.search).toBe("?place=E06000001&year=1997")
    await guessAndReveal(wrapper, 5)
    expect(live(wrapper).text()).toBe(
      "In 2025 a typical home in Hartlepool cost 4.8 years of typical pay. In 1997 it was 2.6.",
    )
  })

  it("opens a council from the address, once the file has loaded", async () => {
    const wrapper = mountView("?place=E06000001&year=2003")
    await flushPromises()
    expect(wrapper.find(".hy-then").text()).toContain("in Hartlepool")
    expect(yearSelect(wrapper).element.value).toBe("2003")
  })

  it("says a missing council year, and never draws or counts it as zero", async () => {
    const wrapper = mountView("?place=E08000037&year=1997")
    await flushPromises()
    expect(wrapper.find(".hy-then").text()).toBe(
      "ONS has no figure for Gateshead in 1997. The first is 2003, at 4.2 years of pay.",
    )
    expect(wrapper.find(".hy-cap.is-then b").text()).toBe("No figure")
    expect(wrapper.find(".ph-house.is-then").classes()).toContain("is-ghost")
    await guessAndReveal(wrapper, 5)
    expect(wrapper.find(".hy-answer").text()).toBe(
      "In 2025 a typical home in Gateshead cost 4.9 years of typical pay.",
    )
    expect(wrapper.text()).toContain("ONS has no figure for Gateshead in 1997.")
    expect(wrapper.findAll(".hy-bar")).toHaveLength(23)
    expect(wrapper.findAll(".hy-gap")).toHaveLength(6)
    expect(wrapper.findAll(".hy-money li")).toHaveLength(1)
    // ONS has the 1997 price and no 1997 pay, so only the pay and the ratio are dashes.
    const first = wrapper.findAll("tbody tr")[0].findAll("th, td")
    expect(first.map((cell) => cell.text())).toEqual(["1997", "—", "42,000", "—"])
  })

  it("holds the figure back when the year chosen is the year to guess", async () => {
    const wrapper = mountView("?place=E92000001&year=2025")
    expect(wrapper.find(".hy-then").text()).toBe("2025 is the latest year ONS has for England.")
    expect(wrapper.find(".hy-ask").text()).toBe(
      "How many years of typical pay did a typical home cost? Drag the second roof to guess.",
    )
    expect(wrapper.find(".hy-cap.is-then b").text()).toBe("?")
    expect(wrapper.find(".ph-house.is-then").classes()).toContain("is-ghost")
    const spoken = wrapper.find("svg.ph-svg").attributes("aria-label")
    expect(spoken).toContain("Left: 2025, the year to guess.")
    expect(wrapper.text() + spoken).not.toContain("7.6")
    await guessAndReveal(wrapper, 7)
    expect(wrapper.find(".hy-cap.is-then b").text()).toBe("7.6")
    expect(wrapper.findAll(".hy-bar-label")).toHaveLength(1)
    expect(wrapper.find(".hy-bars").attributes("aria-label")).toContain(
      "2025 is marked in red. The table",
    )
  })

  it("holds the figure back when a missing year sits next to the year to guess", async () => {
    // Isles of Scilly: ONS has 1998, 2009 and 2019 only, and 2019 is 17.0.
    for (const [year, line] of [
      ["2025", "ONS has no figure for Isles of Scilly in 2025. The latest is 2019."],
      ["2019", "2019 is the latest year ONS has for Isles of Scilly."],
    ]) {
      document.body.innerHTML = ""
      const wrapper = mountView(`?place=E06000053&year=${year}`)
      await flushPromises()
      expect(wrapper.find(".hy-then").text()).toBe(line)
      expect(wrapper.html()).not.toMatch(/17\.0|16\.96/)
    }
    document.body.innerHTML = ""
    const between = mountView("?place=E06000053&year=2012")
    await flushPromises()
    expect(between.find(".hy-then").text()).toMatch(
      /The nearest are 2009, at [\d.]+ .*, and 2019\.$/,
    )
    await guessAndReveal(between, 9)
    expect(between.text()).toContain("and 2019, at 17.0 years of pay.")
    // The label sits under its own bar, not at the end of the line.
    expect(Number(between.find(".hy-bar-label.is-now").attributes("x"))).toBe(223.5)
  })

  it("copies one plain sentence when the year chosen is the latest", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    const wrapper = mountView("?place=E92000001&year=2025")
    await guessAndReveal(wrapper, 7)
    await press(wrapper, "Copy a sentence with its source")
    expect(writeText.mock.calls[0][0]).toMatch(
      /^In 2025 a typical home in England cost 7\.6 years of typical pay\. ONS, /,
    )
  })

  describe("while a council from the address is still loading", () => {
    /** The council file arrives only when the test says so. */
    function slowCouncils() {
      let arrive!: (ok: boolean) => void
      vi.stubGlobal(
        "fetch",
        vi.fn(
          () =>
            new Promise((resolve, reject) => {
              arrive = (ok) =>
                ok
                  ? resolve({ ok: true, status: 200, json: async () => JSON.parse(COUNCILS) })
                  : reject(new TypeError("Failed to fetch"))
            }),
        ),
      )
      return async (ok = true) => {
        arrive(ok)
        await flushPromises()
      }
    }

    it("says so, and drops a guess that was about England", async () => {
      const arrive = slowCouncils()
      const wrapper = mountView("?place=E06000001&year=1997")
      expect(wrapper.text()).toContain("Loading the council in this link.")
      await guessAndReveal(wrapper, 8)
      expect(wrapper.find(".hy-score").text()).toContain("You guessed 8.0")
      await arrive()
      expect(wrapper.find(".hy-then").text()).toContain("in Hartlepool")
      expect(wrapper.find(".hy-cap.is-now b").text()).toBe("?")
      expect(wrapper.find(".hy-score").exists()).toBe(false)
      expect(wrapper.text()).not.toContain("Loading the council")
    })

    it("keeps the place the visitor picked meanwhile, whether or not the file arrives", async () => {
      for (const ok of [true, false]) {
        document.body.innerHTML = ""
        const arrive = slowCouncils()
        const wrapper = mountView("?place=E06000001&year=1997")
        await placeSelect(wrapper).setValue("E12000007")
        await arrive(ok)
        expect(placeSelect(wrapper).element.value).toBe("E12000007")
        expect(window.location.search).toBe("?place=E12000007&year=1997")
        expect(wrapper.text()).not.toContain("England is shown")
      }
    })
  })

  it("leaves the choice where the router looks for it, so Back returns to it", async () => {
    const wrapper = mountView()
    window.history.replaceState({ current: "/tools/year-you-turned-18", position: 3 }, "")
    await placeSelect(wrapper).setValue("E12000007")
    await yearSelect(wrapper).setValue("2010")
    expect(window.history.state).toEqual({
      current: "/tools/year-you-turned-18?place=E12000007&year=2010",
      position: 3,
    })
  })

  it("moves the keyboard to the answer, and back to the roof to guess again", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper, 6)
    expect(document.activeElement).toBe(wrapper.find(".hy-answer-block").element)
    await press(wrapper, "Guess again")
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.find("input[type=range]").element)
  })

  it("names the scale's place only when that place changed the scale", async () => {
    // A link that opens on London has changed nothing for the visitor.
    const wrapper = mountView("?place=E12000007&year=1997")
    await nextTick()
    expect(wrapper.find(".hy-scale").text()).toBe(
      "One storey is one year of pay. The scale goes up to 14.",
    )
    await placeSelect(wrapper).setValue("E12000008")
    expect(wrapper.find(".hy-scale").text()).toContain("the highest year for the South East fits")
    // The East of England uses the same scale: the note must not go on naming the South East.
    await placeSelect(wrapper).setValue("E12000006")
    expect(wrapper.find(".hy-scale").text()).toBe(
      "One storey is one year of pay. The scale goes up to 12.",
    )
  })

  it("does not say a figure has come down when both years read the same", async () => {
    // Dudley: 6.84 in 2023 and 6.80 in 2025 are both 6.8 on the page.
    const wrapper = mountView("?place=E08000027&year=1997")
    await flushPromises()
    await guessAndReveal(wrapper, 6)
    expect(wrapper.find(".hy-verdict").text()).toBe(
      "The highest year ONS has for Dudley is 2023, at 6.8 years of pay.",
    )
  })

  it("keeps the regions working and says so when the councils cannot be loaded", async () => {
    stubCouncils(false)
    const wrapper = mountView()
    await press(wrapper, "Find a council")
    await flushPromises()
    expect(wrapper.find("#hy-council-panel").text()).toContain(
      "Councils could not be loaded. The countries and regions still work.",
    )
    expect(wrapper.text()).toContain("Try again")
    await placeSelect(wrapper).setValue("E12000001")
    expect(wrapper.find(".hy-then").text()).toBe(
      "In 1997 a typical home in the North East cost 3.0 years of typical pay.",
    )
  })

  it("says so when a well-formed council code is not in the ONS table", async () => {
    const wrapper = mountView("?place=E06999999&year=2010")
    await flushPromises()
    expect(placeSelect(wrapper).element.value).toBe("E92000001")
    expect(wrapper.text()).toContain(
      "That council is not in the ONS table, so England is shown instead.",
    )
    expect(wrapper.text()).not.toContain("could not be loaded")
  })

  it("falls back to England when the address names a council that cannot load", async () => {
    stubCouncils(false)
    const wrapper = mountView("?place=E06000001&year=2010")
    await flushPromises()
    expect(placeSelect(wrapper).element.value).toBe("E92000001")
    expect(yearSelect(wrapper).element.value).toBe("2010")
    expect(wrapper.text()).toContain("Councils could not be loaded, so England is shown instead.")
  })

  it("glides to the real height when motion is allowed, and jumps when it is not", async () => {
    stubMotion(false)
    const wrapper = mountView()
    await guessAndReveal(wrapper, 3)
    const target = 7.63 * 23.4
    // Right after the reveal the house has not arrived.
    expect(wallHeight(wrapper, "now")).toBeLessThan(target - 5)
    await vi.waitFor(() => expect(wallHeight(wrapper, "now")).toBeCloseTo(target, 1), {
      timeout: 2500,
    })

    document.body.innerHTML = ""
    stubMotion(true)
    const calm = mountView()
    await guessAndReveal(calm, 3)
    expect(wallHeight(calm, "now")).toBeCloseTo(target, 1)
  })

  it("copies the link and a sentence with its source, and says when the browser refuses", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    const wrapper = mountView("?place=E12000007&year=2003")
    await guessAndReveal(wrapper, 8)
    await press(wrapper, "Copy the link")
    await vi.waitFor(() => expect(wrapper.find(".hy-copied").text()).toBe("Copied"))
    expect(writeText.mock.calls[0][0]).toBe(
      "https://chris0jeky.github.io/wealthlens-hq/tools/year-you-turned-18?place=E12000007&year=2003",
    )
    await press(wrapper, "Copy a sentence with its source")
    await flushPromises()
    const sentence = writeText.mock.calls[1][0] as string
    expect(sentence).toContain(
      "In 2003 a typical home in London cost 7.1 years of typical pay. In 2025 it cost 10.6.",
    )
    expect(sentence).toContain(
      "ONS, House price to workplace-based earnings ratio, released 26 March 2026.",
    )
    expect(sentence).toContain("?place=E12000007&year=2003")
    // Nothing about the guess goes into the link or the sentence.
    expect(sentence).not.toContain("guess")

    writeText.mockRejectedValueOnce(new Error("blocked"))
    await press(wrapper, "Copy the link")
    await vi.waitFor(() => expect(wrapper.find(".hy-copied").text()).toContain("blocked"))
  })

  it("guesses again with the old guess kept, and asks for no new fetch", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper, 6)
    await press(wrapper, "Guess again")
    expect(wrapper.find("input[type=range]").exists()).toBe(true)
    expect(wrapper.find(".hy-cap.is-now b").text()).toBe("6.0")
    expect(live(wrapper).text()).toBe("")
  })

  it("says everything the brief asks to be careful about, with its source", async () => {
    const text = mountView().find(".hy-read").text()
    for (const part of [
      "Typical means the median",
      "not the pay of people who live there",
      "year to September",
      "not the monthly cost",
      "a couple has two wages",
      "1997 and 1998 pay from weekly pay",
      "some council years",
      "England and Wales only",
      "Scotland and Northern Ireland",
      "Pay for 2025 is provisional",
      "Tables 1a, 1b, 1c, 5a, 5b, 5c",
      "released 26 March 2026",
      "Open Government Licence v3.0",
    ]) {
      expect(text, part).toContain(part)
    }
    // The source and the full chart are each named once, before and after the reveal.
    for (const revealedToo of [false, true]) {
      document.body.innerHTML = ""
      const wrapper = mountView()
      if (revealedToo) await guessAndReveal(wrapper, 5)
      const links = wrapper.findAllComponents(RouterLinkStub).map((link) => link.props("to"))
      expect(links.filter((to) => to === "/charts/housing-affordability")).toHaveLength(1)
      const source =
        wrapper.text().split("House price to workplace-based earnings ratio").length - 1
      expect(source).toBe(1)
      const citation = wrapper.find("footer")
      expect(citation.text()).toContain("Accessed 2026-12-23")
      expect(citation.find("a").attributes("href")).toContain("ons.gov.uk")
    }
  })

  it("uses no em or en dash in what it says", async () => {
    const wrapper = mountView()
    await guessAndReveal(wrapper, 4)
    expect(wrapper.text().replace(/—/g, "")).not.toMatch(/[–]/)
    // The em dash is the table's mark for a missing figure, and nothing else.
    expect(wrapper.find(".hy-answer").text()).not.toContain("—")
    expect(wrapper.find(".hy-read").text()).not.toMatch(/[—–]/)
  })
})
