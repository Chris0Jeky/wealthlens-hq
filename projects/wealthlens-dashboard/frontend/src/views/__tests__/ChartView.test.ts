import { describe, it, expect, vi, beforeEach } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createTestingPinia } from "@pinia/testing"
import { createRouter, createMemoryHistory } from "vue-router"
import { CHART_INTROS } from "@/config/chartIntros"
import ChartView from "../ChartView.vue"

vi.mock("@/composables/useAnalytics", () => ({
  useAnalytics: () => ({
    init: vi.fn(),
    trackEvent: vi.fn(),
    isEnabled: false,
  }),
}))

async function createWrapper(chartName: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/charts/:name", name: "chart", component: ChartView },
      { path: "/", component: { template: "<div />" } },
    ],
  })

  router.push(`/charts/${chartName}`)
  await router.isReady()

  return mount(ChartView, {
    global: {
      plugins: [router, createTestingPinia({ createSpy: vi.fn })],
      stubs: {
        WealthSharesChart: { template: '<div data-testid="wealth-shares-chart" />' },
        HousingAffordabilityChart: { template: '<div data-testid="housing-chart" />' },
        CgtConcentrationChart: { template: '<div data-testid="cgt-chart" />' },
        WealthByDecileChart: { template: '<div data-testid="decile-chart" />' },
        WageStagChart: true,
        InheritanceTaxChart: true,
        StatStrip: true,
        ChartToolbar: true,
        ShareBar: true,
        RelatedCharts: true,
      },
    },
  })
}

describe("ChartView", () => {
  beforeEach(() => {
    document.head.querySelectorAll("[data-wl-meta]").forEach((el) => el.remove())
  })

  it("renders back link to home", async () => {
    const wrapper = await createWrapper("wealth-shares")
    const link = wrapper.find('a[href="/"]')
    expect(link.exists()).toBe(true)
    expect(link.text()).toContain("Home")
  })

  it("shows the chart before the figures and the facts that go below it", async () => {
    const wrapper = await createWrapper("wealth-shares")
    const order = [".facts-beside", ".chart-stage", ".stats-below", ".facts-below"].map(
      (part) => wrapper.find(part).element,
    )
    for (const [i, part] of order.slice(1).entries())
      expect(order[i].compareDocumentPosition(part)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(wrapper.find(".facts-below").text()).toBe(wrapper.find(".facts-beside").text())
  })

  it("renders chart title for known dataset", async () => {
    const wrapper = await createWrapper("wealth-shares")
    expect(wrapper.find("h1").text()).toContain("Who owns wealth in the UK?")
  })

  it("renders housing affordability title", async () => {
    const wrapper = await createWrapper("housing-affordability")
    expect(wrapper.find("h1").text()).toBe(CHART_INTROS["housing-affordability"]!.headline)
  })

  it.each(Object.entries(CHART_INTROS))(
    "opens %s with its words before the chart, and describes it by them",
    async (name, intro) => {
      const wrapper = await createWrapper(name)
      expect(wrapper.find("h1").text()).toBe(intro.headline)
      const lede = wrapper.find(".simple-layout__lede")
      expect(lede.findAll("p").map((p) => p.text())).toEqual(intro.lede)
      expect(lede.element.compareDocumentPosition(wrapper.find(".chart-stage").element)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(document.title).toContain(intro.headline)
      expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
        intro.lede[0],
      )
    },
  )

  it("shows not-found message for unknown chart name", async () => {
    const wrapper = await createWrapper("nonexistent")
    expect(wrapper.text()).toContain("Chart not found")
  })

  it("shows the invalid chart name in the error", async () => {
    const wrapper = await createWrapper("nonexistent")
    expect(wrapper.text()).toContain("nonexistent")
  })

  it("shows return link when chart not found", async () => {
    const wrapper = await createWrapper("nonexistent")
    const links = wrapper.findAll("a")
    const returnLink = links.find((l) => l.text().includes("Return to dashboard"))
    expect(returnLink).toBeDefined()
  })

  it("says a withdrawn chart was taken down, with no figures and noindex", async () => {
    const wrapper = await createWrapper("generational-wealth")
    expect(wrapper.find("h1").text()).toBe("This chart has been taken down")
    expect(wrapper.find(".not-found__text").text()).toBe(
      "We took down the chart of wealth by generation on 23 December 2026. We could not match its figures to a published table, so please do not use them. It will come back only if a published source gives the figures.",
    )
    expect(wrapper.text()).not.toContain("Chart not found")
    expect(wrapper.text()).not.toMatch(/[£%]/)
    expect(wrapper.find('a.wl-btn[href="/"]').exists()).toBe(true)
    const head = document.head
    expect(head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex")
    expect(head.querySelector('link[rel="canonical"]')).toBeNull()
    expect(head.innerHTML).not.toContain("generational-wealth.png")
    wrapper.unmount()
  })

  it("points a withdrawn chart to the one built from published tables", async () => {
    const wrapper = await createWrapper("generational-wealth")
    expect(wrapper.text()).toMatch(
      /There is now a chart from published ONS tables:\s+The same age, twelve years on/,
    )
    expect(wrapper.find(".not-found__link").attributes("href")).toBe("/charts/wealth-by-age")
    wrapper.unmount()
  })

  it("puts the whole headline in the page title and share text, not its first half", async () => {
    const wrapper = await createWrapper("wealth-by-age")
    expect(document.title).toContain("The same age, twelve years on")
    expect(
      document.head.querySelector('meta[property="og:title"]')?.getAttribute("content"),
    ).toContain("The same age, twelve years on")
    wrapper.unmount()
  })

  it("shows the methodology as a list with working links, not as one block of text", async () => {
    const wrapper = await createWrapper("wealth-by-age")
    const method = wrapper.find(".method__body")
    expect(method.findAll("li").length).toBeGreaterThan(1)
    const links = method.findAll("a").map((link) => link.attributes("href"))
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) expect(link).toMatch(/^https:\/\/www\.ons\.gov\.uk\//)
    expect(wrapper.text()).not.toMatch(/<\/?(p|li|strong|em)>/)
    wrapper.unmount()
  })

  it("shows emphasis in the article's paragraphs, not its tags", async () => {
    const wrapper = await createWrapper("wealth-shares")
    expect(wrapper.findAll(".article-body > p em").length).toBeGreaterThan(0)
    expect(wrapper.text()).not.toMatch(/<\/?(p|li|strong|em)>/)
    wrapper.unmount()
  })

  it.each([
    ["wealth-shares", "/tools/hundred-children"],
    ["housing-affordability", "/tools/middle-household"],
  ])("leads from %s to a one-minute question", async (chart, question) => {
    const wrapper = await createWrapper(chart)
    expect(wrapper.findAll(".chart-question a").map((link) => link.attributes("href"))).toEqual([
      question,
    ])
    wrapper.unmount()
  })

  it("asks no question on a chart that was taken down", async () => {
    const wrapper = await createWrapper("generational-wealth")
    expect(wrapper.find(".chart-question").exists()).toBe(false)
    wrapper.unmount()
  })

  it("drops noindex again on the next published chart", async () => {
    const wrapper = await createWrapper("generational-wealth")
    await wrapper.vm.$router.push("/charts/wealth-shares")
    await flushPromises()
    expect(wrapper.find("h1").text()).toContain("Who owns wealth in the UK?")
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
    wrapper.unmount()
  })
})
