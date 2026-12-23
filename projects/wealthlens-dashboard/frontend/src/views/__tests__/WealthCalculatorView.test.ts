import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createMemoryHistory, createRouter } from "vue-router"
import router from "@/router"
import { TENTHS, tenthMeans, tenthName } from "@/utils/wealthResult"
import WealthCalculatorView from "../WealthCalculatorView.vue"

const PAGE = "https://chris0jeky.github.io/wealthlens-hq/tools/wealth-calculator"
const meta = (name: string) =>
  document.head.querySelector(`meta[property="${name}"]`)?.getAttribute("content")

async function open(path: string) {
  const memory = createRouter({ history: createMemoryHistory(), routes: router.options.routes })
  await memory.push(path)
  return { memory, wrapper: mount(WealthCalculatorView, { global: { plugins: [memory] } }) }
}

describe("WealthCalculatorView", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("starts with the shared place, and gives the link its own title and picture", async () => {
    const { wrapper } = await open("/tools/wealth-calculator/7")
    expect(wrapper.find(".shared").text()).toContain("a household in the 7th tenth by wealth")
    expect(wrapper.find(".shared").text()).toContain("than about 6 in 10 households")
    expect(meta("og:url")).toBe(`${PAGE}/7`)
    expect(meta("og:title")).toContain("the 7th tenth by wealth. And yours?")
    // The picture is seen without the page, so the description repeats the caveat.
    expect(meta("og:description")).toContain("status suspended in June 2025")
    expect(meta("og:image")).toBe(
      "https://chris0jeky.github.io/wealthlens-hq/og/wealth-calculator/7.png",
    )
    wrapper.unmount()
  })

  it("is the plain calculator without a tenth, and knows no eleventh", async () => {
    const { wrapper, memory } = await open("/tools/wealth-calculator")
    expect(wrapper.find(".shared").exists()).toBe(false)
    expect(meta("og:url")).toBe(PAGE)
    expect(meta("og:image")).toContain("og-default.png")
    wrapper.unmount()
    for (const wrong of ["0", "11", "250000"])
      expect(memory.resolve(`/tools/wealth-calculator/${wrong}`).name).toBe("not-found")
    expect(memory.resolve("/tools/wealth-calculator/10").params.tenth).toBe("10")
  })

  it("copies the tenth and never the amount, and leaves the address alone", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    const { wrapper, memory } = await open("/tools/wealth-calculator")
    await wrapper.find("#wealth-input").setValue("612,345")
    await wrapper.find(".calc__btn").trigger("click")
    expect(memory.currentRoute.value.fullPath).toBe("/tools/wealth-calculator")
    await wrapper.find(".calc__share button").trigger("click")
    await flushPromises()
    const [text] = writeText.mock.calls[0]
    expect(text).toBe(
      "My household is in the 8th tenth by wealth. More wealth than about 7 in 10 households in " +
        `Great Britain. And yours? ${PAGE}/8 (ONS Wealth and Assets Survey, April 2020 to March 2022)`,
    )
    expect(text).not.toMatch(/612|345|£/)
    expect(wrapper.find(".calc__share").text()).toContain("Copied")
    expect(wrapper.find(".calc__share").text()).toMatch(
      /says "the 8th tenth" \(~£[\d,]+ – ~£[\d,]+\)/,
    )
    expect(memory.currentRoute.value.fullPath).toBe("/tools/wealth-calculator")
    wrapper.unmount()
  })

  it("names the ends of the line", () => {
    expect(TENTHS.map(tenthName).slice(0, 3)).toEqual([
      "the bottom tenth",
      "the 2nd tenth",
      "the 3rd tenth",
    ])
    expect(tenthName(10)).toBe("the top tenth")
    expect(tenthMeans(1)).toBe("About 9 in 10 households in Great Britain have more wealth")
    expect(tenthMeans(10)).toBe("More wealth than about 9 in 10 households in Great Britain")
  })
})
