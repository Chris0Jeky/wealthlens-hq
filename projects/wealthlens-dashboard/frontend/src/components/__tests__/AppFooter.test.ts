import { describe, it, expect } from "vitest"
import { mount } from "@vue/test-utils"
import { defineComponent, h } from "vue"
import AppFooter from "@/components/AppFooter.vue"
import i18n from "@/i18n"

const RouterLinkStub = defineComponent({
  name: "RouterLink",
  props: { to: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h("a", { href: props.to }, slots.default?.())
  },
})

function mountFooter() {
  return mount(AppFooter, {
    global: {
      plugins: [i18n],
      stubs: { RouterLink: RouterLinkStub },
    },
  })
}

describe("AppFooter", () => {
  it("renders copyright with the current year", () => {
    const wrapper = mountFooter()
    const year = new Date().getFullYear().toString()
    expect(wrapper.text()).toContain(`© ${year} WealthLens UK`)
  })

  it("renders the GPLv3 licence text", () => {
    const wrapper = mountFooter()
    expect(wrapper.text()).toContain("GPLv3 licensed")
  })

  it("renders GitHub link with correct href", () => {
    const wrapper = mountFooter()
    const ghLink = wrapper.find('a[href="https://github.com/Chris0Jeky/wealthlens-hq"]')
    expect(ghLink.exists()).toBe(true)
    expect(ghLink.attributes("target")).toBe("_blank")
    expect(ghLink.attributes("rel")).toBe("noopener")
  })

  it("links to no profile that does not exist (wealthlens.uk is not registered)", () => {
    const wrapper = mountFooter()
    expect(wrapper.html()).not.toMatch(/bsky\.app|mastodon|wealthlens\.uk/i)
  })

  it('has role="contentinfo" on footer element', () => {
    const wrapper = mountFooter()
    const footer = wrapper.find('footer[role="contentinfo"]')
    expect(footer.exists()).toBe(true)
  })

  it("sends each topic to a chart on that topic", () => {
    const links = mountFooter().findAll(".foot-col a")
    const to = (text: string) => links.find((l) => l.text() === text)?.attributes("href")
    expect(to("Wealth")).toBe("/charts/wealth-shares")
    expect(to("Housing")).toBe("/charts/housing-affordability")
    expect(to("Tax")).toBe("/charts/cgt-concentration")
    expect(to("Income & opportunity")).toBe("/charts/gdhi-by-region")
  })

  it("renders navigation sections (Explore, Project, Follow)", () => {
    const wrapper = mountFooter()
    expect(wrapper.text()).toContain("Explore")
    expect(wrapper.text()).toContain("Project")
    expect(wrapper.text()).toContain("Follow")
  })
})
