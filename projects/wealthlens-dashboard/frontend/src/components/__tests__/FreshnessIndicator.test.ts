import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import FreshnessIndicator from "@/components/FreshnessIndicator.vue"
import type { DatasetFreshnessEntry } from "@/types/api"

/**
 * The indicator is cadence-aware (docs/product/freshness-grammar.md): it
 * grades last_updated against the dataset's provenance cadence and ignores
 * the wall-clock `status` field (kept for API shape parity).
 */
const NOW = new Date("2026-07-11T00:00:00Z")

function daysBefore(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString()
}

function factory(dataset: string, freshness: DatasetFreshnessEntry) {
  return mount(FreshnessIndicator, { props: { dataset, freshness } })
}

describe("FreshnessIndicator", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe("cadence-aware states (F3)", () => {
    it("annual data months old is Current with a green dot — never Expired", () => {
      const wrapper = factory("wealth-shares", {
        last_updated: daysBefore(100),
        age_hours: 100 * 24,
        status: "expired", // the vestigial wall-clock field must be ignored
      })
      expect(wrapper.find('[data-testid="freshness-dot"]').classes()).toContain("bg-green-500")
      expect(wrapper.find('[data-testid="freshness-label"]').text()).toBe("Current")
      expect(wrapper.text()).not.toContain("Expired")
    })

    it("data older than its cadence shows Update due with an amber dot", () => {
      const wrapper = factory("boe-rates", {
        last_updated: daysBefore(90),
        age_hours: 90 * 24,
        status: "expired",
      })
      expect(wrapper.find('[data-testid="freshness-dot"]').classes()).toContain("bg-yellow-500")
      expect(wrapper.find('[data-testid="freshness-label"]').text()).toBe("Update due")
    })

    it("a suspended source says its accreditation is suspended, with a grey dot — the WAS case", () => {
      const wrapper = factory("wealth-by-decile", {
        last_updated: daysBefore(800),
        age_hours: 800 * 24,
        status: "expired",
      })
      expect(wrapper.find('[data-testid="freshness-dot"]').classes()).toContain("bg-gray-400")
      expect(wrapper.find('[data-testid="freshness-label"]').text()).toBe("Accreditation suspended")
    })

    it("shows Unknown for a missing date", () => {
      const wrapper = factory("wealth-shares", {
        last_updated: null,
        age_hours: null,
        status: "unknown",
      })
      expect(wrapper.find('[data-testid="freshness-dot"]').classes()).toContain("bg-gray-400")
      expect(wrapper.find('[data-testid="freshness-label"]').text()).toBe("Unknown")
    })
  })

  describe("tooltip text", () => {
    it("combines relative age with the cadence explanation", () => {
      const wrapper = factory("wealth-shares", {
        last_updated: daysBefore(2),
        age_hours: 48,
        status: "fresh",
      })
      const tooltip = wrapper.find('[data-testid="freshness-tooltip"]')
      expect(tooltip.text()).toContain("Last updated: 2 days ago")
      expect(tooltip.text()).toContain("no newer release is expected")
    })

    it("shows hours when age is under a day", () => {
      const wrapper = factory("boe-rates", {
        last_updated: daysBefore(0.2),
        age_hours: 5,
        status: "fresh",
      })
      expect(wrapper.find('[data-testid="freshness-tooltip"]').text()).toContain(
        "Last updated: 5 hours ago",
      )
    })

    it("explains a missing date without fabricating one", () => {
      const wrapper = factory("wealth-shares", {
        last_updated: null,
        age_hours: null,
        status: "unknown",
      })
      expect(wrapper.find('[data-testid="freshness-tooltip"]').text()).toContain(
        "No update date recorded",
      )
    })
  })

  describe("accessibility", () => {
    it("has an aria-label combining label and tooltip", () => {
      const wrapper = factory("wealth-shares", {
        last_updated: daysBefore(2),
        age_hours: 48,
        status: "fresh",
      })
      const aria = wrapper.find(".freshness-indicator").attributes("aria-label")
      expect(aria).toContain("Current:")
      expect(aria).toContain("Last updated: 2 days ago")
    })

    it("includes sr-only text for screen readers", () => {
      const wrapper = factory("wealth-shares", {
        last_updated: daysBefore(2),
        age_hours: 48,
        status: "fresh",
      })
      expect(wrapper.find(".sr-only").text()).toContain("Last updated: 2 days ago")
    })

    it("is focusable via tabindex and hides the dot from AT", () => {
      const wrapper = factory("wealth-shares", {
        last_updated: daysBefore(1),
        age_hours: 24,
        status: "fresh",
      })
      expect(wrapper.find(".freshness-indicator").attributes("tabindex")).toBe("0")
      expect(wrapper.find('[data-testid="freshness-dot"]').attributes("aria-hidden")).toBe("true")
    })
  })
})

describe("FreshnessIndicator tooltip behaviour", () => {
  const fresh = { last_updated: "2026-07-09T00:00:00Z", age_hours: 48, status: "fresh" as const }

  function mountAt(left: number, width: number, viewport: number) {
    Object.defineProperty(document.documentElement, "clientWidth", {
      configurable: true,
      value: viewport,
    })
    const wrapper = mount(FreshnessIndicator, {
      attachTo: document.body,
      props: { dataset: "wealth-shares", freshness: fresh },
    })
    const rect = (l: number, w: number) =>
      ({ left: l, right: l + w, width: w, top: 0, bottom: 20, height: 20 }) as DOMRect
    vi.spyOn(wrapper.find(".freshness-indicator").element, "getBoundingClientRect").mockReturnValue(
      rect(left, 80),
    )
    vi.spyOn(
      wrapper.find('[data-testid="freshness-tooltip"]').element,
      "getBoundingClientRect",
    ).mockReturnValue(rect(0, width))
    return wrapper
  }

  const left = (w: ReturnType<typeof mountAt>) =>
    parseFloat((w.find('[data-testid="freshness-tooltip"]').element as HTMLElement).style.left)

  afterEach(() => {
    document.body.innerHTML = ""
  })

  it.each([390, 320])("stays inside a %ipx viewport for a badge on the right edge", async (vw) => {
    const wrapper = mountAt(vw - 90, 280, vw)
    await wrapper.find(".freshness-indicator").trigger("mouseenter")
    await nextTick()
    await nextTick()
    const shift = left(wrapper)
    const tooltipLeft = vw - 90 + shift
    expect(tooltipLeft).toBeGreaterThanOrEqual(8)
    expect(tooltipLeft + 280).toBeLessThanOrEqual(vw - 8)
    wrapper.unmount()
  })

  it("opens on focus and on tap, and closes on Escape", async () => {
    const wrapper = mountAt(20, 200, 390)
    const root = wrapper.find(".freshness-indicator")
    await root.trigger("focusin")
    expect(root.attributes("data-hover")).toBe("true")
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await nextTick()
    expect(root.attributes("data-hover")).toBe("false")
    await root.trigger("click")
    expect(root.attributes("data-hover")).toBe("true")
    wrapper.unmount()
  })

  it("stays open while the pointer is on the tooltip, which sits inside the badge", async () => {
    const wrapper = mountAt(20, 200, 390)
    const root = wrapper.find(".freshness-indicator")
    await root.trigger("mouseenter")
    expect(root.element.contains(wrapper.find('[data-testid="freshness-tooltip"]').element)).toBe(
      true,
    )
    expect(root.attributes("data-hover")).toBe("true")
    wrapper.unmount()
  })

  it("moves back inside when the window narrows, and stays for a focused badge", async () => {
    const wrapper = mountAt(300, 280, 700)
    const root = wrapper.find<HTMLElement>(".freshness-indicator")
    root.element.focus()
    await nextTick()
    await nextTick()
    expect(left(wrapper)).toBe(0)
    Object.defineProperty(document.documentElement, "clientWidth", {
      configurable: true,
      value: 390,
    })
    window.dispatchEvent(new Event("resize"))
    await nextTick()
    expect(300 + left(wrapper) + 280).toBeLessThanOrEqual(382)
    await root.trigger("mouseenter")
    await root.trigger("mouseleave")
    expect(root.attributes("data-hover")).toBe("true")
    wrapper.unmount()
  })

  it("closes when the pointer leaves and when a tap lands elsewhere", async () => {
    const wrapper = mountAt(20, 200, 390)
    const root = wrapper.find(".freshness-indicator")
    await root.trigger("mouseenter")
    await root.trigger("mouseleave")
    expect(root.attributes("data-hover")).toBe("false")
    await root.trigger("click")
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }))
    await nextTick()
    expect(root.attributes("data-hover")).toBe("false")
    wrapper.unmount()
  })
})
