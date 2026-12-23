import { describe, it, expect, vi, beforeEach } from "vitest"
import { mount } from "@vue/test-utils"
import WealthScaleScroller from "@/components/WealthScaleScroller.vue"

/**
 * Mock ResizeObserver — not available in jsdom.
 * Must be a real class so `new ResizeObserver(...)` works.
 */
const mockObserve = vi.fn()
const mockDisconnect = vi.fn()

class MockResizeObserver {
  constructor() {
    // no-op
  }
  observe = mockObserve
  disconnect = mockDisconnect
  unobserve = vi.fn()
}

vi.stubGlobal("ResizeObserver", MockResizeObserver)

describe("WealthScaleScroller", () => {
  beforeEach(() => {
    mockObserve.mockClear()
    mockDisconnect.mockClear()
  })

  it("renders the component with region role", () => {
    const wrapper = mount(WealthScaleScroller)
    const region = wrapper.find('[role="region"]')
    expect(region.exists()).toBe(true)
    expect(region.attributes("aria-label")).toBe("Wealth scale visualisation")
  })

  it("renders the scale label", () => {
    const wrapper = mount(WealthScaleScroller)
    const label = wrapper.find(".wealth-scroller__scale-label")
    expect(label.exists()).toBe(true)
    expect(label.text()).toContain("1 pixel = £1,000")
  })

  it("renders all wealth markers", () => {
    const wrapper = mount(WealthScaleScroller)
    const markers = wrapper.findAll(".wealth-scroller__marker")
    // 7 markers defined in the component
    expect(markers.length).toBe(7)
  })

  it("places the median marker at the correct position (293.7px)", () => {
    const wrapper = mount(WealthScaleScroller)
    const medianMarker = wrapper.find("#marker-median")
    expect(medianMarker.exists()).toBe(true)
    expect(medianMarker.attributes("style")).toContain("left: 293.7px")
  })

  it("places the top 1% marker at 3121.5px", () => {
    const wrapper = mount(WealthScaleScroller)
    const top1Marker = wrapper.find("#marker-p99")
    expect(top1Marker.exists()).toBe(true)
    expect(top1Marker.attributes("style")).toContain("left: 3121.5px")
  })

  it("has no top 0.1% marker, because ONS publishes nothing above the 99th percentile", () => {
    const wrapper = mount(WealthScaleScroller)
    expect(wrapper.find("#marker-p999").exists()).toBe(false)
    expect(wrapper.text()).not.toContain("Top 0.1%")
  })

  it("marks the middle household", () => {
    const wrapper = mount(WealthScaleScroller)
    const youMarker = wrapper.find(".wealth-scroller__you-marker")
    expect(youMarker.exists()).toBe(true)
    expect(youMarker.attributes("style")).toContain("left: 293.7px")
    expect(youMarker.text()).toBe("The middle household")
  })

  it("renders four colored segments", () => {
    const wrapper = mount(WealthScaleScroller)
    const segments = wrapper.findAll(".wealth-scroller__segment")
    expect(segments.length).toBe(4)
  })

  it("renders the segment legend with all bands", () => {
    const wrapper = mount(WealthScaleScroller)
    const keys = wrapper.findAll(".wealth-scroller__segment-key")
    expect(keys.length).toBe(4)
    const names = keys.map((k) => k.find(".wealth-scroller__segment-name").text())
    expect(names).toContain("Bottom 50%")
    expect(names).toContain("Top 1%")
  })

  it("has a scrollable region with keyboard accessibility", () => {
    const wrapper = mount(WealthScaleScroller)
    const container = wrapper.find(".wealth-scroller__container")
    expect(container.exists()).toBe(true)
    expect(container.attributes("tabindex")).toBe("0")
    expect(container.attributes("role")).toBe("region")
    expect(container.attributes("aria-labelledby")).toBe("wealth-scale-scroll-heading")
    expect(container.attributes("aria-describedby")).toContain("wealth-scale-scroll-instructions")
    expect(container.attributes("aria-describedby")).toContain("wealth-scale-current-position")
  })

  it("does not expose the rich marker track as a slider", () => {
    const wrapper = mount(WealthScaleScroller)
    expect(wrapper.find('[role="slider"]').exists()).toBe(false)
    const container = wrapper.find(".wealth-scroller__container")
    expect(container.attributes("aria-valuenow")).toBeUndefined()
    expect(container.attributes("aria-valuemin")).toBeUndefined()
    expect(container.attributes("aria-valuemax")).toBeUndefined()
  })

  it("keeps marker labels and values exposed inside the scrollable region", () => {
    const wrapper = mount(WealthScaleScroller)
    const container = wrapper.find(".wealth-scroller__container")
    expect(container.text()).toContain("Median (50%)")
    expect(container.text()).toContain("£294k")
    expect(container.text()).toContain("Top 1%")
  })

  it("renders the end indicator naming the richest family", () => {
    const wrapper = mount(WealthScaleScroller)
    const endIndicator = wrapper.find(".wealth-scroller__end-indicator")
    expect(endIndicator.exists()).toBe(true)
    expect(endIndicator.text()).toContain("38,000,000px")
  })

  it("renders a progress bar", () => {
    const wrapper = mount(WealthScaleScroller)
    const progressBar = wrapper.find(".wealth-scroller__progress-bar")
    expect(progressBar.exists()).toBe(true)
  })

  it("jumps to the top 10%, the top 1% and the end, which are many swipes away", async () => {
    const wrapper = mount(WealthScaleScroller)
    const scrollTo = vi.fn()
    wrapper.find(".wealth-scroller__container").element.scrollTo = scrollTo
    const jumps = wrapper.findAll(".wealth-scroller__jump")
    expect(jumps.map((jump) => jump.text())).toEqual(["Start", "Top 10%", "Top 1%", "End"])
    for (const jump of jumps) await jump.trigger("click")
    // No layout in jsdom, so the container is 0 wide and each place is its own position.
    expect(scrollTo.mock.calls.map(([to]) => to.left)).toEqual([0, 1200.5, 3121.5, 20_000])
  })

  it("has a screen reader live region for current position", () => {
    const wrapper = mount(WealthScaleScroller)
    const srOnly = wrapper.find('[aria-live="polite"]')
    expect(srOnly.exists()).toBe(true)
    expect(srOnly.text()).toContain("wealth scale")
  })

  // jsdom does no layout, so the actual scrollLeft mutation is unobservable.
  // Assert the meaningful, deterministic contract instead: the handler claims
  // each arrow/Home/End key by calling event.preventDefault() (so the page does
  // not also scroll), and leaves unrelated keys alone. Dispatch a real,
  // cancelable KeyboardEvent and read event.defaultPrevented.
  it.each(["ArrowRight", "ArrowLeft", "Home", "End"])(
    "calls preventDefault for the handled key %s",
    (key) => {
      const wrapper = mount(WealthScaleScroller)
      const el = wrapper.find(".wealth-scroller__container").element
      const event = new KeyboardEvent("keydown", {
        key,
        cancelable: true,
        bubbles: true,
      })
      el.dispatchEvent(event)
      expect(event.defaultPrevented, `${key} should be handled`).toBe(true)
    },
  )

  it("does NOT preventDefault for an unrelated key (e.g. Tab)", () => {
    const wrapper = mount(WealthScaleScroller)
    const el = wrapper.find(".wealth-scroller__container").element
    const event = new KeyboardEvent("keydown", {
      key: "Tab",
      cancelable: true,
      bubbles: true,
    })
    el.dispatchEvent(event)
    // Tab must remain available for keyboard navigation — the handler ignores it.
    expect(event.defaultPrevented).toBe(false)
  })

  it("renders marker aria-labels with full description", () => {
    const wrapper = mount(WealthScaleScroller)
    const medianMarker = wrapper.find("#marker-median")
    const ariaLabel = medianMarker.attributes("aria-label")
    expect(ariaLabel).toContain("Median (50%)")
    expect(ariaLabel).toContain("£293,700")
  })

  it("sets total track width to 20000px", () => {
    const wrapper = mount(WealthScaleScroller)
    const track = wrapper.find(".wealth-scroller__track")
    expect(track.attributes("style")).toContain("width: 20000px")
  })

  it("cleans up ResizeObserver on unmount", () => {
    const wrapper = mount(WealthScaleScroller)
    wrapper.unmount()
    expect(mockDisconnect).toHaveBeenCalled()
  })

  it("markers carry the published Round 8 figures and no Round 7 ones", () => {
    const html = mount(WealthScaleScroller).html()
    // Precise figures in the aria-labels:
    expect(html).toContain("£16,500")
    expect(html).toContain("£70,500")
    expect(html).toContain("£293,700")
    expect(html).toContain("£502,700")
    expect(html).toContain("£662,100")
    expect(html).toContain("£1,200,500")
    expect(html).toContain("£3,121,500")
    // Rounded visible chips:
    expect(html).toContain("£503k")
    expect(html).toContain("£662k")
    expect(html).toContain("£1.2m")
    expect(html).toContain("£3.12m")
    // Round 7 and invented figures must not reappear.
    for (const old of ["£302,500", "£82,400", "£829,950", "£1.48m", "£564,300", "£15m", "28,700"]) {
      expect(html).not.toContain(old)
    }
  })

  it("keeps label rows and sides so labels cannot overlap at 390px", () => {
    const wrapper = mount(WealthScaleScroller)
    const markers = wrapper.findAll(".wealth-scroller__marker")
    // Any two markers closer than 120px (the widest label) must sit on different rows.
    for (let i = 0; i < markers.length; i++) {
      for (let j = i + 1; j < markers.length; j++) {
        const px = (el: (typeof markers)[number]) =>
          Number(/left: ([\d.]+)px/.exec(el.attributes("style") ?? "")![1])
        const row = (el: (typeof markers)[number]) => el.classes().find((c) => c.includes("--tier"))
        if (Math.abs(px(markers[i]) - px(markers[j])) < 120) {
          expect(row(markers[i])).not.toBe(row(markers[j]))
        }
      }
    }
  })

  it("states what the survey covers, that ONS stops at the 99th percentile, and the pension change", () => {
    const text = mount(WealthScaleScroller).text()
    expect(text).toContain("households in Great Britain")
    expect(text).toContain("99th percentile")
    expect(text).toContain("changed how pensions are valued")
    expect(text).toContain("from the start")
  })
})

describe("WealthScaleScroller: WAS accreditation caveat", () => {
  // The decile and median markers are WAS Round 8 figures, so the scale MUST flag
  // the June-2025 accreditation loss, visibly and wired via aria-describedby
  // (research/methodology/was-caveats.md; region CLAUDE.md).
  it("renders the caveat and references it from the scroll region", () => {
    const wrapper = mount(WealthScaleScroller)
    expect(wrapper.text()).toContain(
      "had its accredited official statistics status suspended in June 2025",
    )

    const ids = (
      wrapper.find(".wealth-scroller__container").attributes("aria-describedby") ?? ""
    ).split(/\s+/)
    const caveat = ids
      .map((id) => wrapper.find(`[id="${id}"]`))
      .find((el) => el.exists() && el.text().includes("accredited official statistics status"))
    expect(caveat).toBeDefined()
    expect(caveat!.text()).toContain("Wealth and Assets Survey")
  })
})
