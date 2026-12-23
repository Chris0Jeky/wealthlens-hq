import { enableAutoUnmount, mount, RouterLinkStub } from "@vue/test-utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { ACCESSED, COUNCILS, RATIO_SOURCE } from "@/utils/nightMap"
import NightMapView from "../NightMapView.vue"

const mountView = () => mount(NightMapView, { global: { stubs: { RouterLink: RouterLinkStub } } })
const code = (name: string) => COUNCILS.find((council) => council.name === name)!.code

enableAutoUnmount(afterEach)

describe("NightMapView", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    window.history.replaceState(null, "", "/tools/night-map")
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("starts in 1997 and stands still until play is pressed", async () => {
    const wrapper = mountView()
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.find(".night-year").text()).toBe("1997")
    expect(wrapper.find(".night-count").text()).toBe("255 of 289 lit")
    const main = wrapper.find(".night-land")
    expect(main.findAll(".is-lit")).toHaveLength(255)
    expect(main.findAll(".is-none")).toHaveLength(29)
    expect(wrapper.find(".night-map").attributes("aria-label")).toContain(
      "255 of 289 council areas are lit",
    )
  })

  it("plays to 2025, stops there, and plays again from 1997", async () => {
    const wrapper = mountView()
    const button = wrapper.find(".night-play")
    await button.trigger("click")
    expect(button.text()).toBe("Pause")
    await vi.advanceTimersByTimeAsync(20_000)
    expect(wrapper.find(".night-year").text()).toBe("2025")
    expect(wrapper.find(".night-land").findAll(".is-lit")).toHaveLength(23)
    expect(button.text()).toBe("Play again")
    expect(wrapper.find(".night-stage [role=status]").text()).toBe(
      "2025: 23 of 317 councils are lit.",
    )
    await wrapper.find(".night-slider").setValue(2000)
    expect(wrapper.find(".night-stage [role=status]").text()).toBe("")
    await wrapper.find(".night-slider").setValue(2025)
    await button.trigger("click")
    expect(wrapper.find(".night-year").text()).toBe("1997")
  })

  it("runs at once for a visitor who pressed play on the front page", async () => {
    window.history.replaceState(
      { current: "/tools/night-map#play", position: 3 },
      "",
      "/tools/night-map#play",
    )
    const wrapper = mountView()
    await nextTick()
    expect(wrapper.find(".night-play").text()).toBe("Pause")
    expect(wrapper.find("#play .night-map").exists()).toBe(true)
    // The front page's other link ends at the list.
    expect(wrapper.find("#find select").exists()).toBe(true)
    // Coming back to the page must not start it again.
    expect(window.location.href).toMatch(/\/tools\/night-map$/)
    expect(window.history.state).toEqual({ current: "/tools/night-map", position: 3 })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(wrapper.find(".night-year").text()).toBe("2025")
  })

  it("stops the run when the visitor leaves", async () => {
    const wrapper = mountView()
    await wrapper.find(".night-play").trigger("click")
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it("pauses, and moving the year stops the run", async () => {
    const wrapper = mountView()
    const button = wrapper.find(".night-play")
    await button.trigger("click")
    await vi.advanceTimersByTimeAsync(1000)
    await button.trigger("click")
    const paused = wrapper.find(".night-year").text()
    await vi.advanceTimersByTimeAsync(3000)
    expect(wrapper.find(".night-year").text()).toBe(paused)
    await button.trigger("click")
    await wrapper.find(".night-slider").setValue(2010)
    await vi.advanceTimersByTimeAsync(3000)
    expect(wrapper.find(".night-year").text()).toBe("2010")
    expect(wrapper.find(".night-slider").attributes("aria-valuetext")).toMatch(/^2010: \d+ of 317/)
  })

  it("shows a council from the list or a tap, and closes it with a second tap", async () => {
    const wrapper = mountView()
    await wrapper.find("select").setValue(code("Leeds"))
    expect(wrapper.find(".night-place").text()).toContain("Lit in 1997 to 2003.")
    const camden = wrapper.find(`.is-inset [data-code="${code("Camden")}"]`)
    await camden.trigger("click")
    expect(wrapper.find(".night-place h2").text()).toBe("Camden")
    // Outlined on the map and on the larger London.
    expect(wrapper.findAll(".night-chosen")).toHaveLength(2)
    await camden.trigger("click")
    expect(wrapper.find(".night-place").exists()).toBe(false)
  })

  it("opens on the council in an old # link, and follows the choice in the address", async () => {
    window.history.replaceState(
      { position: 3, current: "/tools/night-map#stoke-on-trent" },
      "",
      "/tools/night-map#stoke-on-trent",
    )
    const wrapper = mountView()
    await nextTick()
    expect(wrapper.find(".night-place h2").text()).toBe("Stoke-on-Trent")
    expect(wrapper.find(".night-here").text()).toMatch(/^Stoke-on-Trent \d\.\d+ years' pay$/)
    await wrapper.find("select").setValue(code("Cornwall"))
    expect(window.location.pathname + window.location.hash).toBe("/tools/night-map/cornwall")
    expect(window.history.state).toEqual({
      position: 3,
      current: "/tools/night-map/cornwall",
    })
    expect(wrapper.find(".night-here").text()).toBe("Cornwall no figure")
    await wrapper.find("select").setValue("")
    expect(window.location.href).toMatch(/\/tools\/night-map$/)
    expect(wrapper.find(".night-here").exists()).toBe(false)
  })

  it("opens on the council's own page and gives it its own title and picture", async () => {
    window.history.replaceState(null, "", "/wealthlens-hq/tools/night-map/leeds?from=x")
    const wrapper = mountView()
    await nextTick()
    const meta = (name: string) =>
      document.head.querySelector(`meta[property="${name}"]`)?.getAttribute("content")
    const page = "https://chris0jeky.github.io/wealthlens-hq"
    expect(wrapper.find(".night-place h2").text()).toBe("Leeds")
    expect(meta("og:title")).toBe(
      "Leeds: a typical home cost 3.36 years' pay in 1997 and 6.48 in 2025",
    )
    expect(meta("og:url")).toBe(`${page}/tools/night-map/leeds`)
    expect(meta("og:image")).toBe(`${page}/og/night-map/leeds.png`)
    expect(window.location.search).toBe("?from=x")
    await wrapper.find("select").setValue("")
    expect(window.location.pathname).toBe("/wealthlens-hq/tools/night-map")
    expect(meta("og:url")).toBe(`${page}/tools/night-map`)
    expect(meta("og:image")).toBe(`${page}/og/night-map.png`)
    wrapper.unmount()
  })

  it("follows a new link in the same tab, but not the skip link", async () => {
    const wrapper = mountView()
    const go = async (hash: string) => {
      window.history.replaceState(null, "", `/tools/night-map${hash}`)
      window.dispatchEvent(new Event("hashchange"))
      await nextTick()
    }
    await go("#cornwall")
    expect(wrapper.find(".night-place h2").text()).toBe("Cornwall")
    await go("/cornwall#main-content")
    expect(wrapper.find(".night-place h2").text()).toBe("Cornwall")
    await go("")
    expect(wrapper.find(".night-place").exists()).toBe(false)
    wrapper.unmount()
    await go("#cornwall")
    expect(wrapper.find(".night-place").exists()).toBe(false)
  })

  it("keeps the council in the path when the # is only the skip link's", async () => {
    window.history.replaceState(null, "", "/tools/night-map/Leeds/#main-content")
    const wrapper = mountView()
    await nextTick()
    expect(wrapper.find(".night-place h2").text()).toBe("Leeds")
    expect(window.location.pathname).toBe("/tools/night-map/leeds")
    // Back to an address without a #, which is no hashchange.
    window.history.replaceState(null, "", "/tools/night-map/cornwall")
    window.dispatchEvent(new PopStateEvent("popstate"))
    await nextTick()
    expect(wrapper.find(".night-place h2").text()).toBe("Cornwall")
    // Back to another page leaves that page's address alone.
    window.history.replaceState(null, "", "/tools")
    window.dispatchEvent(new PopStateEvent("popstate"))
    await nextTick()
    expect(window.location.pathname).toBe("/tools")
  })

  it.each(["#atlantis", "/atlantis"])("opens the whole map for an unknown %s", async (end) => {
    window.history.replaceState(null, "", `/tools/night-map${end}`)
    const wrapper = mountView()
    await nextTick()
    expect(wrapper.find(".night-place").exists()).toBe(false)
    expect(window.location.pathname).toBe("/tools/night-map")
  })

  it("copies one council's figures with its link, and says so beside that button only", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    const wrapper = mountView()
    await wrapper.find("select").setValue(code("Leeds"))
    const row = wrapper.find(".night-find .night-actions")
    await row.find("button").trigger("click")
    await nextTick()
    expect(writeText.mock.calls[0][0]).toBe(
      "Leeds, Yorkshire and the Humber. A typical home cost 3.36 years' pay in 1997 and 6.48 in 2025. " +
        "See it on the map: https://chris0jeky.github.io/wealthlens-hq/tools/night-map/leeds " +
        "Pay in 1997 was worked out from weekly pay. Pay in 2025 is provisional. " +
        `${RATIO_SOURCE.name}, ${RATIO_SOURCE.url}, accessed ${ACCESSED}.`,
    )
    expect(wrapper.findAll(".night-copied").map((said) => said.text())).toEqual(["Copied", ""])
    await wrapper.find("select").setValue(code("Camden"))
    expect(wrapper.find(".night-copied").text()).toBe("")
  })

  it("names its sources and uses no em or en dash", () => {
    const wrapper = mountView()
    const links = wrapper.findAll("footer a").map((link) => link.attributes("href"))
    expect(links).toHaveLength(3)
    expect(wrapper.find("footer").text()).toContain("Contains OS data © Crown copyright")
    expect(wrapper.text()).not.toMatch(/[–—]/)
  })
})
