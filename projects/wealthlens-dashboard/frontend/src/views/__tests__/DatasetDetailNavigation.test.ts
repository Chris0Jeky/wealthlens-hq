import { createPinia } from "pinia"
import { flushPromises, mount } from "@vue/test-utils"
import { describe, expect, it, vi } from "vitest"
import App from "@/App.vue"
import router from "@/router"
import { useDataStore, type DatasetMetadata, type PaginatedResponse } from "@/stores/data"

function metadata(name: string): DatasetMetadata {
  return {
    name,
    description: name,
    source: name + " source",
    source_url: "https://example.org/" + name,
    access_date: "2026-01-01",
    row_count: 1,
    columns: ["observation"],
  }
}

function preview(slug: string): PaginatedResponse {
  return { data: [{ observation: slug + " row" }], total: 1, page: 1, limit: 10, total_pages: 1 }
}

describe("dataset detail navigation", () => {
  it.each(["resolves", "rejects"] as const)(
    "keeps the current series and attribution when a previous request %s late",
    async (outcome) => {
      vi.spyOn(window, "scrollTo").mockImplementation(() => {})
      const pinia = createPinia()
      const store = useDataStore(pinia)
      vi.spyOn(store, "fetchMetadata").mockImplementation(async (slug) => metadata(slug))
      let finishOld!: () => void
      vi.spyOn(store, "fetchDataset").mockImplementation(async (slug) => {
        if (slug !== "wealth-by-age") return preview(slug)
        return new Promise<PaginatedResponse>((resolve, reject) => {
          finishOld = () =>
            outcome === "resolves" ? resolve(preview(slug)) : reject(new Error("old error"))
        })
      })
      await router.push("/datasets/wealth-shares")
      const wrapper = mount(App, {
        global: {
          plugins: [router, pinia],
          stubs: { AppHeader: true, AppFooter: true, SkipLink: true },
        },
      })
      try {
        await flushPromises()
        expect(wrapper.get("td").text()).toBe("wealth-shares row")
        await router.push("/datasets/wealth-by-age")
        await flushPromises()
        expect(wrapper.text()).toContain("Loading dataset")
        expect(wrapper.find("table").exists()).toBe(false)
        await router.push("/datasets/boe-rates")
        await flushPromises()
        finishOld()
        await flushPromises()
        expect(wrapper.get("td").text()).toBe("boe-rates row")
        expect(wrapper.get('[aria-labelledby="source-heading"]').text()).toContain(
          "boe-rates source",
        )
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
      } finally {
        wrapper.unmount()
        vi.restoreAllMocks()
      }
    },
  )
})
