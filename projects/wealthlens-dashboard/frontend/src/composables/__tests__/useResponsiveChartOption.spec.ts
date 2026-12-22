import { describe, expect, it, afterEach } from "vitest"
import { defineComponent, h, nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { useResponsiveChartOption } from "@/composables/useResponsiveChartOption"

const original = window.innerWidth

function setWidth(w: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: w })
  window.dispatchEvent(new Event("resize"))
}

afterEach(() => setWidth(original))

function mountWith(option: object) {
  setWidth(390)
  const Comp = defineComponent({
    setup() {
      const responsive = useResponsiveChartOption()
      return () => h("pre", JSON.stringify(responsive(option)))
    },
  })
  return mount(Comp)
}

const option = { title: { text: "T" }, grid: { top: "15%" }, series: [] }

describe("useResponsiveChartOption", () => {
  it("returns the narrow layout on a phone and leaves title and grid alone on desktop", async () => {
    const w = mountWith(option)
    expect(JSON.parse(w.text()).title.show).toBe(false)
    setWidth(1280)
    await nextTick()
    expect(JSON.parse(w.text()).title).toEqual({ text: "T" })
    w.unmount()
  })

  it("reacts when the width changes, as on rotation", async () => {
    const w = mountWith(option)
    expect(JSON.parse(w.text()).grid.containLabel).toBe(true)
    setWidth(1024)
    await nextTick()
    expect(JSON.parse(w.text()).grid).toEqual({ top: "15%" })
    setWidth(360)
    await nextTick()
    expect(JSON.parse(w.text()).grid.containLabel).toBe(true)
    w.unmount()
  })
})
