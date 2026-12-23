import { mount, type VueWrapper } from "@vue/test-utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import TaxCalculator from "../TaxCalculator.vue"
import WealthCalculator from "../WealthCalculator.vue"

/** On a phone the answer appears below the screen, so the page has to go to it. */
describe("a calculator's answer", () => {
  const scrollIntoView = vi.fn()
  let top = 0
  let wrapper: VueWrapper

  beforeEach(() => {
    scrollIntoView.mockClear()
    Element.prototype.scrollIntoView = scrollIntoView
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ top }) as DOMRect,
    )
  })
  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  const press = async (selector: string) => {
    await wrapper.find(selector).trigger("click")
    await nextTick()
  }

  it.each([
    ["tax", TaxCalculator, "#salary-input", "Tax calculation results"],
    ["wealth", WealthCalculator, "#wealth-input", "Your wealth position"],
  ])("comes into view and takes the focus (%s)", async (_, calculator, input, label) => {
    top = window.innerHeight - 40
    wrapper = mount(calculator, { attachTo: document.body })
    await wrapper.find(input).setValue("38000")
    await press(".calc__btn")
    expect(document.activeElement?.getAttribute("aria-label")).toBe(label)
    expect(scrollIntoView.mock.contexts).toEqual([document.activeElement])
  })

  it("leaves the page where it is when the answer is already in view", async () => {
    top = 300
    wrapper = mount(TaxCalculator, { attachTo: document.body })
    await wrapper.find("#salary-input").setValue("38000")
    await press(".calc__btn")
    expect(document.activeElement?.className).toBe("calc__results")
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it("comes at once from a salary, and another salary starts in the box", async () => {
    top = window.innerHeight + 500
    wrapper = mount(TaxCalculator, { attachTo: document.body })
    await press(".calc__presets button")
    expect(wrapper.find(".calc__rate-value").text()).toMatch(/^\d+\.\d%$/)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    await press(".calc__reset")
    expect(wrapper.find(".calc__results").exists()).toBe(false)
    expect(document.activeElement?.id).toBe("salary-input")
  })

  it("comes at once from a quick estimate, also when comparing two", async () => {
    top = window.innerHeight + 500
    wrapper = mount(WealthCalculator, { attachTo: document.body })
    await press("#panel-single .calc__presets button")
    expect(wrapper.find("#panel-single .calc__results").exists()).toBe(true)
    await wrapper.find("#tab-compare").trigger("click")
    await press("#panel-compare .calc__presets button")
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Comparison results")
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })
})
