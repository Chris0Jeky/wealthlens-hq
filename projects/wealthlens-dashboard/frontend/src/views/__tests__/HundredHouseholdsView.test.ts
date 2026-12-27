import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { axe } from "vitest-axe"
import "vitest-axe/extend-expect"
import { createMemoryHistory, createRouter } from "vue-router"
import HundredHouseholdsView from "../HundredHouseholdsView.vue"
import { BEATS, SOURCES } from "@/story/beats"
import { HOUSEHOLD_COINS, ROW_COINS } from "@/story/storyData"
import { PRERENDER_FLAG } from "@/utils/observatory"

// jsdom has no WebGL. By default this stands for a browser where the scene cannot
// start; a test that sets `gpu.works` gets a scene that starts and records its calls.
const gpu = vi.hoisted(() => ({ works: false, calls: [] as string[] }))
vi.mock("@/story/scene", () => ({
  StoryScene: class {
    constructor() {
      if (!gpu.works) throw new Error("no WebGL")
      return new Proxy(this, {
        get: (_, name) =>
          name === "then"
            ? undefined
            : name === "project"
              ? () => null
              : () => gpu.calls.push(String(name)),
        set: () => true,
      })
    }
  },
}))

async function mountStory() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:rest(.*)*", component: { template: "<div />" } }],
  })
  const wrapper = mount(HundredHouseholdsView, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

const win = window as unknown as Record<string, unknown>

describe("HundredHouseholdsView", () => {
  beforeEach(() => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  })
  afterEach(() => {
    delete win[PRERENDER_FLAG]
    Object.assign(gpu, { works: false, calls: [] })
    document.body.innerHTML = ""
  })

  it("gives every step a source, its period, who it counts and what it leaves out", async () => {
    const wrapper = await mountStory()
    const cards = wrapper.findAll(".card")
    expect(cards).toHaveLength(BEATS.length)
    cards.forEach((card, i) => {
      const source = SOURCES[BEATS[i].source]
      for (const text of [source.name, source.period, source.who, source.accessed]) {
        expect(card.text()).toContain(text)
      }
      expect(card.text()).toContain(BEATS[i].leavesOut)
      expect(card.find("a").attributes("href")).toBe(source.url)
    })
    wrapper.unmount()
  })

  it("draws a hundred plain bars when the scene cannot run", async () => {
    const wrapper = await mountStory()
    expect(wrapper.findAll(".bars i")).toHaveLength(100)
    expect(wrapper.find("canvas").isVisible()).toBe(false)
    wrapper.unmount()
  })

  it("places the reader from the slider and from a typed amount", async () => {
    const wrapper = await mountStory()
    const slider = wrapper.find('input[type="range"]')
    await slider.setValue("90")
    expect(wrapper.find(".ask-out").text()).toContain("£1,200,500")
    expect(wrapper.find(".ask-out").text()).toContain("About 90 in every 100")

    const typed = wrapper.find('.ask-type input[type="text"]')
    await typed.setValue("£16,500")
    expect(wrapper.find(".ask-out").text()).toContain("About 10 in every 100")
    expect(wrapper.find(".ask-out").text()).toContain("£16,500")
    expect((slider.element as HTMLInputElement).value).toBe("10")
    expect(wrapper.text()).toContain("And this one is you.")

    await typed.setValue("-2000")
    expect(wrapper.find(".ask-out").text()).toContain("the front of the line")
    await typed.setValue("9,000,000")
    expect(wrapper.find(".ask-out").text()).toContain("wealthiest 1 in 100")

    // What cannot be read changes nothing and says so.
    await typed.setValue("abc")
    expect(wrapper.find(".ask-out").text()).toContain("wealthiest 1 in 100")
    expect(wrapper.find("#ask-unread").text()).toContain("not an amount")
    expect(typed.attributes("aria-invalid")).toBe("true")
    await typed.setValue("£")
    expect(wrapper.find("#ask-unread").text()).toBe("")
    expect(wrapper.find(".ask-out").text()).toContain("wealthiest 1 in 100")
    await typed.setValue("300k")
    expect(wrapper.find(".ask-out").text()).toContain("£300,000")
    await typed.setValue("1.5m")
    expect(wrapper.find(".ask-out").text()).toContain("£1,500,000")
    wrapper.unmount()
  })

  it.each([
    ["£50,000.50", "£50,001"],
    ["£-2,000", "-£2,000"],
    ["1 250 000", "£1,250,000"],
    ["1.125m", "£1,125,000"],
    ["1,250 K", "£1,250,000"],
  ])("reads %s as %s", async (text, shown) => {
    const wrapper = await mountStory()
    await wrapper.find('.ask-type input[type="text"]').setValue(text)
    expect(wrapper.find(".ask-out strong").text()).toBe(shown)
    expect(wrapper.find("#ask-unread").text()).toBe("")
    wrapper.unmount()
  })

  it.each(["£50.000,00", "50.000", "1,5m", "1.5.5m", "£50£000", "1e5"])(
    "does not turn %s into another amount",
    async (text) => {
      const wrapper = await mountStory()
      const typed = wrapper.find('.ask-type input[type="text"]')
      await typed.setValue("300k")
      await typed.setValue(text)
      expect(wrapper.find(".ask-out strong").text()).toBe("£300,000")
      expect(wrapper.find("#ask-unread").text()).toContain("not an amount")
      wrapper.unmount()
    },
  )

  it.each(["£50.000,00", "1,5m", "1.5bn"])(
    "leaves the reader where they stood when %s is typed key by key",
    async (text) => {
      const wrapper = await mountStory()
      const typed = wrapper.find<HTMLInputElement>('.ask-type input[type="text"]')
      const slider = wrapper.find<HTMLInputElement>('input[type="range"]')
      await slider.setValue("90")
      const before = wrapper.find(".ask-out").text()
      for (let end = 1; end <= text.length; end++) {
        typed.element.value = text.slice(0, end)
        await typed.trigger("input")
      }
      expect(wrapper.find("#ask-unread").text()).toContain("not an amount")
      expect(wrapper.find(".ask-out").text()).toBe(before)
      expect(slider.element.value).toBe("90")
      wrapper.unmount()
    },
  )

  it.each(["9000000", "123456", "20"])(
    "keeps %s exactly when the next edit is wrong or rubbed out",
    async (text) => {
      const wrapper = await mountStory()
      const typed = wrapper.find<HTMLInputElement>('.ask-type input[type="text"]')
      const slider = wrapper.find<HTMLInputElement>('input[type="range"]')
      await typed.setValue(text)
      const before = [wrapper.find(".ask-out").text(), slider.element.value]
      expect(before[0]).toContain(`£${Number(text).toLocaleString("en-GB")}`)
      await typed.setValue(`${text},5`)
      expect(wrapper.find("#ask-unread").text()).toContain("not an amount")
      expect([wrapper.find(".ask-out").text(), slider.element.value]).toEqual(before)
      for (let end = text.length; end >= 0; end--) {
        typed.element.value = text.slice(0, end)
        await typed.trigger("input")
      }
      expect([wrapper.find(".ask-out").text(), slider.element.value]).toEqual(before)
      wrapper.unmount()
    },
  )

  it("does not call 50,000 a mistake on the way there", async () => {
    const wrapper = await mountStory()
    const typed = wrapper.find<HTMLInputElement>('.ask-type input[type="text"]')
    // setValue() also sends "change", which a browser sends only when the reader leaves the box.
    const type = (text: string) => {
      typed.element.value = text
      return typed.trigger("input")
    }
    for (const text of ["5", "50", "50,", "50,0", "50,00", "50,000"]) {
      await type(text)
      expect(wrapper.find("#ask-unread").text(), text).toBe("")
    }
    expect(wrapper.find(".ask-out strong").text()).toBe("£50,000")

    // Leaving it half typed is one.
    await type("50,00")
    expect(wrapper.find("#ask-unread").text()).toBe("")
    await typed.trigger("blur")
    expect(wrapper.find("#ask-unread").text()).toContain("not an amount")
    wrapper.unmount()
  })

  it("never says a place the pegs do not show, just below and at the top 1%", async () => {
    const wrapper = await mountStory()
    const typed = wrapper.find('.ask-type input[type="text"]')
    await typed.setValue("3,100,000")
    expect(wrapper.find(".ask-out").text()).toContain("About 98 in every 100")
    expect((wrapper.find('input[type="range"]').element as HTMLInputElement).value).toBe("98.5")
    await typed.setValue("3,121,500")
    expect(wrapper.find(".ask-out").text()).toContain("wealthiest 1 in 100")
    await wrapper.find('input[type="range"]').setValue("99")
    expect(wrapper.find(".ask-out").text()).toContain("£3,121,500 or more")
    wrapper.unmount()
  })

  describe("moving through the steps", () => {
    const STEP = 1000 // height given to every step, so 0.0064 of the years is 6.4 pixels
    const YEARS = BEATS.findIndex((b) => b.id === "years")
    let at = 0
    /** Lay the steps out one under another and let the test scroll them. */
    function layOut(wrapper: Awaited<ReturnType<typeof mountStory>>) {
      const half = 400
      Object.defineProperty(wrapper.find(".stage").element, "clientHeight", { value: 800 })
      wrapper.findAll(".track > div").forEach((el, i) => {
        el.element.getBoundingClientRect = () =>
          ({
            top: half + i * STEP - at,
            bottom: half + (i + 1) * STEP - at,
            height: STEP,
          }) as DOMRect
      })
      vi.spyOn(window, "scrollY", "get").mockImplementation(() => at)
    }
    const goTo = async (y: number) => {
      at = y
      window.dispatchEvent(new Event("scroll"))
      await flushPromises()
    }
    const pressed = () => {
      const calls = vi.mocked(window.scrollTo).mock.calls as unknown as [{ top: number }][]
      return Math.round(calls[calls.length - 1][0].top)
    }
    const yearAt = (y: number) => Math.round(YEARS * STEP + (0.1 + ((y - 1900) / 125) * 0.8) * STEP)
    beforeEach(() => {
      at = 0
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it("stops at every named year, forwards and back", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      const [back, next] = wrapper.findAll(".controls button")
      await goTo(yearAt(1949))
      await next.trigger("click")
      expect(pressed()).toBe(yearAt(1950))
      await goTo(yearAt(1950))
      await next.trigger("click")
      expect(pressed()).toBe(yearAt(1984))
      await goTo(yearAt(1984))
      await goTo(yearAt(1930))
      await back.trigger("click")
      expect(pressed()).toBe(yearAt(1900))
      wrapper.unmount()
    })

    it("counts from where the page is once it moves away from a button's target", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      const next = wrapper.findAll(".controls button")[1]
      await goTo(4 * STEP + 24)
      await next.trigger("click")
      expect(pressed()).toBe(5 * STEP + 24)
      await goTo(4 * STEP + 300) // on its way, then the Home key
      await goTo(0)
      await next.trigger("click")
      expect(pressed()).toBe(STEP + 24)
      wrapper.unmount()
    })

    it("forgets a button's target when the scroll bar is let go short of it", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      const next = wrapper.findAll(".controls button")[1]
      await goTo(yearAt(1950))
      await next.trigger("click")
      await goTo(yearAt(1970))
      window.dispatchEvent(new Event("scrollend"))
      await new Promise((done) => setTimeout(done, 150))
      await next.trigger("click")
      expect(pressed()).toBe(yearAt(1984))
      wrapper.unmount()
    })

    it("stays on the same year when a phone's address bar slides away", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      await goTo(yearAt(1949))
      const height = window.innerHeight
      window.innerHeight = height + 80
      window.dispatchEvent(new Event("resize"))
      await flushPromises()
      expect(wrapper.find(".year").text()).toBe("1949")
      window.innerHeight = height
      wrapper.unmount()
    })

    it("keeps the step when a phone is turned", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      await goTo(3 * STEP + 200)
      const width = window.innerWidth
      window.innerWidth = width + 400
      window.dispatchEvent(new Event("resize"))
      await goTo(6 * STEP) // the browser keeps the old offset, now inside another step
      expect(wrapper.find(".card.on h2").text()).toBe("Which one is yours?")
      await vi.waitFor(() => expect(pressed()).toBe(3 * STEP + 200))
      window.innerWidth = width
      wrapper.unmount()
    })

    it("follows a button pressed while a turned phone settles", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      await goTo(3 * STEP + 24)
      const width = window.innerWidth
      window.innerWidth = width + 400
      window.dispatchEvent(new Event("resize"))
      await wrapper.findAll(".controls button")[1].trigger("click")
      const asked = vi.mocked(window.scrollTo).mock.calls.length
      await vi.waitFor(() =>
        expect(vi.mocked(window.scrollTo).mock.calls.length).toBeGreaterThan(asked),
      )
      expect(pressed()).toBe(4 * STEP + 24)
      // A second press counts from the first, even with motion off and its target forgotten.
      await new Promise((done) => setTimeout(done, 20))
      window.dispatchEvent(new Event("scrollend"))
      await new Promise((done) => setTimeout(done, 130))
      await wrapper.findAll(".controls button")[1].trigger("click")
      expect(pressed()).toBe(5 * STEP + 24)
      window.innerWidth = width
      wrapper.unmount()
    })

    it("never goes back past the first step", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      await goTo(STEP + 24)
      const width = window.innerWidth
      window.innerWidth = width + 400
      window.dispatchEvent(new Event("resize"))
      const back = wrapper.findAll(".controls button")[0]
      await back.trigger("click")
      await back.trigger("click")
      expect(pressed()).toBe(0)
      expect(document.activeElement?.id).not.toBe("after-title")
      window.innerWidth = width
      wrapper.unmount()
    })

    it("takes the keyboard out of a card that leaves, and on to what follows", async () => {
      const wrapper = await mountStory()
      layOut(wrapper)
      window.HTMLElement.prototype.scrollIntoView = vi.fn()
      await goTo(3 * STEP + 24)
      wrapper.find<HTMLInputElement>('.ask-type input[type="text"]').element.focus()
      await goTo(4 * STEP + 24)
      const next = wrapper.findAll(".controls button")[1]
      expect(document.activeElement).toBe(next.element)
      await goTo((BEATS.length - 1) * STEP + 24)
      await next.trigger("click")
      expect(document.activeElement?.id).toBe("after-title")
      wrapper.unmount()
    })
  })

  it("keeps controls in hidden cards out of the tab order", async () => {
    const wrapper = await mountStory()
    const open = wrapper.findAll(".card summary").filter((s) => s.attributes("tabindex") !== "-1")
    expect(open).toHaveLength(1)
    expect(wrapper.find('input[type="range"]').attributes("tabindex")).toBe("-1")
    wrapper.unmount()
  })

  it("lets go of the graphics when they are lost and when the reader leaves", async () => {
    gpu.works = true
    const disconnect = vi.fn()
    const Observer = class {
      observe() {}
      disconnect = disconnect
    }
    vi.stubGlobal("ResizeObserver", Observer)
    vi.stubGlobal("IntersectionObserver", Observer)
    const wrapper = await mountStory()
    expect(wrapper.find(".bars").exists()).toBe(false)
    wrapper.find("canvas").element.dispatchEvent(new Event("webglcontextlost"))
    await flushPromises()
    expect(gpu.calls.filter((c) => c === "dispose")).toHaveLength(1)
    expect(wrapper.findAll(".bars i")).toHaveLength(100)
    expect(wrapper.find(".labels").exists()).toBe(false)
    wrapper.unmount()

    gpu.calls = []
    disconnect.mockClear()
    const again = await mountStory()
    again.unmount()
    expect(gpu.calls).toContain("dispose")
    expect(disconnect).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })

  it("measures the header again when the Beta bar above it grows or goes", async () => {
    const watched: { el: Element; tell: () => void }[] = []
    const stopped = vi.fn()
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private tell: () => void) {}
        observe(el: Element) {
          watched.push({ el, tell: this.tell })
        }
        disconnect = stopped
      },
    )
    const bar = document.createElement("div")
    bar.setAttribute("data-pulseboard-bar", "")
    document.body.append(bar)
    const wrapper = await mountStory()
    const story = wrapper.find(".story").element as HTMLElement
    const measured = () => story.style.getPropertyValue("--story-top")
    expect(measured()).toBe("0px")
    for (const top of [168, 106]) {
      story.getBoundingClientRect = () => ({ top }) as DOMRect
      watched.find((w) => w.el === bar)!.tell()
      expect(measured()).toBe(`${top}px`)
    }
    wrapper.unmount()
    expect(stopped).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it("fades cards only once the live page is in place, so they never show in a heap", async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f))
    const wrapper = await mountStory()
    const story = wrapper.find(".story")
    expect(story.classes()).toContain("is-live")
    expect(story.classes()).not.toContain("is-ready")
    while (frames.length) frames.shift()!(0)
    await wrapper.vm.$nextTick()
    expect(story.classes()).toContain("is-ready")
    wrapper.unmount()
    vi.unstubAllGlobals()
  })

  it("puts every coin in the table", async () => {
    const wrapper = await mountStory()
    const rows = wrapper.findAll("table")[0].findAll("tbody td:last-child")
    const cells = rows.map((c) => Number(c.text()))
    expect(cells).toEqual([...ROW_COINS])
    expect(cells.reduce((a, b) => a + b, 0)).toBe(1000)
    expect(HOUSEHOLD_COINS.reduce((a, b) => a + b, 0)).toBe(1000)
    wrapper.unmount()
  })

  it("stays a plain page, every card in order, while the site is prerendered", async () => {
    win[PRERENDER_FLAG] = true
    const wrapper = await mountStory()
    expect(wrapper.find(".is-live").exists()).toBe(false)
    expect(wrapper.find(".controls").exists()).toBe(false)
    expect(wrapper.findAll(".card h2")[0].text()).toBe("This is all of it.")
    wrapper.unmount()
  })

  it("has no serious accessibility problems", async () => {
    const wrapper = await mountStory()
    const results = await axe(wrapper.element, {
      rules: { "color-contrast": { enabled: false } },
    })
    const serious = results.violations.filter((v) =>
      ["critical", "serious"].includes(v.impact ?? ""),
    )
    expect(serious.map((v) => v.id)).toEqual([])
    wrapper.unmount()
  })
})
