import { describe, it, expect, vi, beforeEach } from "vitest"
import { mount, flushPromises } from "@vue/test-utils"
import { defineComponent, h } from "vue"
import { createPinia, setActivePinia } from "pinia"

const mockRoute = { params: { name: "wealth-shares" } }

const mockMetadata = {
  name: "wealth-shares",
  description: "Top 1%/10% wealth shares in the UK",
  source: "World Inequality Database",
  source_url: "https://wid.world/",
  access_date: "2026-05-14",
  row_count: 150,
  columns: ["year", "percentile", "value"],
}

const mockRows = [
  { year: 2020, percentile: "p99p100", value: 21.3 },
  { year: 2020, percentile: "p90p100", value: 52.1 },
]

const RouterLinkStub = defineComponent({
  name: "RouterLink",
  props: { to: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h("a", { href: props.to }, slots.default?.())
  },
})

vi.mock("vue-router", () => ({
  useRoute: () => mockRoute,
}))

/**
 * Mock the data store. The view loads both metadata and rows through the
 * store (static-deploy aware), so we mock useDataStore directly and never
 * touch global fetch.
 */
const mockFetchDataset = vi.fn()
const mockFetchMetadata = vi.fn()

vi.mock("@/stores/data", () => ({
  useDataStore: () => ({
    fetchDataset: mockFetchDataset,
    fetchMetadata: mockFetchMetadata,
  }),
}))

import DatasetDetailView from "@/views/DatasetDetailView.vue"

function mountView() {
  return mount(DatasetDetailView, {
    global: {
      stubs: { RouterLink: RouterLinkStub },
      plugins: [createPinia()],
    },
  })
}

/**
 * Helper: stub the store's metadata + rows calls for tests that need
 * successful data loading.
 */
function stubSuccessfulFetches() {
  mockFetchMetadata.mockResolvedValue(mockMetadata)
  mockFetchDataset.mockResolvedValue({
    data: mockRows,
    page: 1,
    limit: 100,
    total: mockRows.length,
    total_pages: 1,
  })
}

describe("DatasetDetailView", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
    mockFetchDataset.mockReset()
    mockFetchMetadata.mockReset()
  })

  it("shows loading state initially", () => {
    mockFetchMetadata.mockReturnValue(new Promise(() => {}))
    mockFetchDataset.mockReturnValue(new Promise(() => {}))
    const wrapper = mountView()
    expect(wrapper.text()).toContain("Loading dataset...")
  })

  it("shows error state when fetch fails", async () => {
    mockFetchMetadata.mockRejectedValue(new Error("Network error"))
    mockFetchDataset.mockRejectedValue(new Error("Network error"))
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.text()).toContain("Network error")
  })

  it("renders metadata after successful fetch", async () => {
    stubSuccessfulFetches()

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find("h1").text()).toBe("Wealth Shares — Top 1% and Top 10%")
    expect(wrapper.text()).toContain("World Inequality Database")
    expect(wrapper.text()).toContain("2026-05-14")
  })

  it("warns above the table that ONS will correct the wealth-by-tenth figures", async () => {
    mockRoute.params.name = "wealth-by-decile"
    try {
      stubSuccessfulFetches()
      const wrapper = mountView()
      await flushPromises()
      const note = wrapper.get("#survey-note").text()
      expect(note).toContain("April 2020 to March 2022")
      expect(note).toContain("suspended in June 2025")
      expect(note).toContain("will publish corrected tables")
      expect(wrapper.get("table").attributes("aria-describedby")).toBe("survey-note")
    } finally {
      mockRoute.params.name = "wealth-shares"
    }
  })

  it("shows no survey note for a dataset the ONS notice does not cover", async () => {
    stubSuccessfulFetches()
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.find("#survey-note").exists()).toBe(false)
    expect(wrapper.get("table").attributes("aria-describedby")).toBeUndefined()
  })

  it("links every published input of a joined series, not just its primary source", async () => {
    stubSuccessfulFetches()
    mockFetchMetadata.mockResolvedValue({
      ...mockMetadata,
      sources: [
        { name: "Primary series", url: mockMetadata.source_url },
        {
          name: "Price deflator",
          url: "https://example.org/deflator",
          publication: "Price index",
          access_date: "2026-04-01",
        },
      ],
    })
    const wrapper = mountView()
    await flushPromises()
    const links = wrapper.get('[aria-labelledby="source-heading"]').findAll("a")
    expect(links.map((link) => link.attributes("href"))).toEqual([
      mockMetadata.source_url,
      "https://example.org/deflator",
    ])
    expect(links[1].text()).toContain("Price deflator")
    expect(links[1].element.parentElement?.textContent).toContain("Price index")
    expect(links[1].element.parentElement?.textContent).toContain("2026-04-01")
  })

  it("renders a data preview table with column headers", async () => {
    stubSuccessfulFetches()

    const wrapper = mountView()
    await flushPromises()

    const headers = wrapper.findAll("th")
    const headerTexts = headers.map((h) => h.text())
    expect(headerTexts).toContain("year")
    expect(headerTexts).toContain("percentile")
    expect(headerTexts).toContain("value")
  })

  it("shows a View Chart link for supported datasets", async () => {
    stubSuccessfulFetches()

    const wrapper = mountView()
    await flushPromises()

    const chartLink = wrapper.find('a[href="/charts/wealth-shares"]')
    expect(chartLink.exists()).toBe(true)
  })

  it("has a back link to the dashboard", () => {
    mockFetchMetadata.mockReturnValue(new Promise(() => {}))
    mockFetchDataset.mockReturnValue(new Promise(() => {}))
    const wrapper = mountView()
    const backLink = wrapper.find('a[href="/#datasets"]')
    expect(backLink.exists()).toBe(true)
    expect(backLink.text()).toContain("Back to datasets")
  })

  it("uses semantic sections with aria-labelledby", async () => {
    stubSuccessfulFetches()

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('[aria-labelledby="source-heading"]').exists()).toBe(true)
    expect(wrapper.find('[aria-labelledby="preview-heading"]').exists()).toBe(true)
  })
})
