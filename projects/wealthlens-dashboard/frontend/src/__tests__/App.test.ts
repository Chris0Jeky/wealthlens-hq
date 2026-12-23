import { describe, it, expect } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { h } from "vue"
import { createRouter, createMemoryHistory, useRoute } from "vue-router"
import App from "@/App.vue"

function createMockRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", name: "home", component: { template: "<div>Home</div>" } }],
  })
}

async function mountApp() {
  const router = createMockRouter()
  router.push("/")
  await router.isReady()

  return mount(App, {
    global: {
      plugins: [router],
      stubs: {
        ErrorBoundary: { template: "<div><slot /></div>" },
        AppHeader: {
          template:
            '<header><nav aria-label="Main navigation"><a href="https://github.com/Chris0Jeky/wealthlens-hq" target="_blank">GitHub</a></nav><span>WealthLens UK</span></header>',
        },
        AppFooter: {
          template: '<footer role="contentinfo">Open source</footer>',
        },
      },
    },
  })
}

describe("App", () => {
  it("renders the skip-to-content link", async () => {
    const wrapper = await mountApp()
    const skipLink = wrapper.find('a[href="#main-content"]')
    expect(skipLink.exists()).toBe(true)
    expect(skipLink.text()).toContain("Skip to main content")
  })

  it("renders the header with brand name", async () => {
    const wrapper = await mountApp()
    expect(wrapper.find("header").exists()).toBe(true)
    expect(wrapper.text()).toContain("WealthLens")
  })

  it("renders the main content area with correct id", async () => {
    const wrapper = await mountApp()
    const main = wrapper.find("main#main-content")
    expect(main.exists()).toBe(true)
  })

  it("renders the footer with contentinfo role", async () => {
    const wrapper = await mountApp()
    const footer = wrapper.find('footer[role="contentinfo"]')
    expect(footer.exists()).toBe(true)
    expect(footer.text()).toContain("Open source")
  })

  it("includes GitHub link in navigation", async () => {
    const wrapper = await mountApp()
    const nav = wrapper.find('nav[aria-label="Main navigation"]')
    expect(nav.exists()).toBe(true)
    const ghLink = nav.find('a[href="https://github.com/Chris0Jeky/wealthlens-hq"]')
    expect(ghLink.exists()).toBe(true)
    expect(ghLink.attributes("target")).toBe("_blank")
  })

  it("mounts a new embed when the address moves to another chart, but keeps ordinary pages", async () => {
    // The embed chooses its chart in setup, so reusing it would keep the first chart's loader.
    const page = {
      setup() {
        const first = useRoute().params.name as string
        return () => h("p", { class: "first" }, first)
      },
    }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/embed/:name", component: page, meta: { embed: true } },
        { path: "/charts/:name", component: page },
      ],
    })
    await router.push("/embed/one")
    const wrapper = mount(App, {
      global: {
        plugins: [router],
        stubs: {
          AppHeader: true,
          AppFooter: true,
          ErrorBoundary: { template: "<div><slot /></div>" },
        },
      },
    })
    await flushPromises()
    expect(wrapper.get(".first").text()).toBe("one")

    await router.push("/embed/two")
    await flushPromises()
    expect(wrapper.get(".first").text()).toBe("two")

    await router.push("/charts/three")
    await router.push("/charts/four")
    await flushPromises()
    expect(wrapper.get(".first").text()).toBe("three")
  })
})
