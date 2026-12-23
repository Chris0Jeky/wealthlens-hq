import { flushPromises, mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Component } from "vue"
import { MINUTE_QUESTIONS, questionPath } from "@/config/questions"
import CapitalGainsGuessView from "@/views/CapitalGainsGuessView.vue"
import HundredChildrenView from "@/views/HundredChildrenView.vue"
import InheritanceTaxGuessView from "@/views/InheritanceTaxGuessView.vue"
import MiddleHouseholdView from "@/views/MiddleHouseholdView.vue"
import PayDrawingView from "@/views/PayDrawingView.vue"
import YearYouTurned18View from "@/views/YearYouTurned18View.vue"

const VIEWS: Record<string, Component> = {
  "middle-household": MiddleHouseholdView,
  "hundred-children": HundredChildrenView,
  "year-you-turned-18": YearYouTurned18View,
  "inheritance-tax-guess": InheritanceTaxGuessView,
  "pay-since-2008": PayDrawingView,
  "capital-gains-guess": CapitalGainsGuessView,
}

const press = (wrapper: VueWrapper, text: string) =>
  wrapper
    .findAll("button")
    .find((button) => button.text() === text)!
    .trigger("click")

describe("NextQuestion", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    window.scrollTo = vi.fn()
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))
  })

  it.each(MINUTE_QUESTIONS.map(({ slug }, at) => [slug, at] as const))(
    "%s leads to the question after it, once its own is answered",
    async (slug, at) => {
      const wrapper = mount(VIEWS[slug], {
        attachTo: document.body,
        global: { stubs: { RouterLink: RouterLinkStub } },
      })
      if (slug === "middle-household") await press(wrapper, "Wales")
      expect(wrapper.find(".next-question").exists()).toBe(false)
      await press(wrapper, "Show me without a guess")
      await flushPromises()
      await vi.waitFor(() => expect(wrapper.find(".next-question").exists()).toBe(true))

      const next = MINUTE_QUESTIONS[(at + 1) % MINUTE_QUESTIONS.length]
      const card = wrapper.find(".next-question").findComponent(RouterLinkStub)
      expect(card.props("to")).toBe(questionPath(next.slug))
      expect(card.text()).toBe(next.question)
      expect(card.find("img").attributes("src")).toBeTruthy()
      wrapper.unmount()
    },
  )
})
