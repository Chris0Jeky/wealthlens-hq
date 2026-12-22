import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { axe } from "vitest-axe"
import "vitest-axe/extend-expect"
import { createMemoryHistory, createRouter } from "vue-router"
import HundredHouseholdsView from "../HundredHouseholdsView.vue"
import { BEATS, SOURCES } from "@/story/beats"
import { HOUSEHOLD_COINS, ROW_COINS } from "@/story/storyData"
import { PRERENDER_FLAG } from "@/utils/observatory"

// jsdom has no WebGL: this stands for a browser where the scene cannot start.
vi.mock("@/story/scene", () => ({
  StoryScene: class {
    constructor() {
      throw new Error("no WebGL")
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
    expect(wrapper.find(".ask-out").text()).toContain("£1.2 million")
    expect(wrapper.find(".ask-out").text()).toContain("About 90 in every 100")

    const typed = wrapper.find('.ask-type input[type="text"]')
    await typed.setValue("£16,500")
    expect(wrapper.find(".ask-out").text()).toContain("About 10 in every 100")
    expect((slider.element as HTMLInputElement).value).toBe("10")
    expect(wrapper.text()).toContain("And this one is you.")

    await typed.setValue("-2000")
    expect(wrapper.find(".ask-out").text()).toContain("the front of the line")
    await typed.setValue("9,000,000")
    expect(wrapper.find(".ask-out").text()).toContain("wealthiest 1 in 100")

    // Nonsense changes nothing.
    await typed.setValue("abc")
    expect(wrapper.find(".ask-out").text()).toContain("wealthiest 1 in 100")
    wrapper.unmount()
  })

  it("puts every coin in the table", async () => {
    const wrapper = await mountStory()
    const cells = wrapper.findAll("tbody td:last-child").map((c) => Number(c.text()))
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
