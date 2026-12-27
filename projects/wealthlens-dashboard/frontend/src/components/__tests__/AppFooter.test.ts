import { describe, it, expect, vi, afterEach } from "vitest"
import { mount } from "@vue/test-utils"
import { defineComponent, h } from "vue"
import NewsletterSignup from "@/components/NewsletterSignup.vue"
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

  describe("newsletter form", () => {
    afterEach(() => vi.unstubAllEnvs())

    it.each([undefined, "", "  "])("asks for no address while the list is %j", (list) => {
      vi.stubEnv("VITE_BUTTONDOWN_NEWSLETTER_ID", list)
      const wrapper = mountFooter()
      expect(wrapper.find("form, input, .foot-newsletter").exists()).toBe(false)
      expect(wrapper.text()).not.toMatch(/stay informed|subscribe|email/i)
    })

    it("shows the form once a list is configured, and hands it that list", () => {
      vi.stubEnv("VITE_BUTTONDOWN_NEWSLETTER_ID", "a-real-list")
      const wrapper = mountFooter()
      expect(wrapper.find('input[type="email"]').exists()).toBe(true)
      expect(wrapper.findComponent(NewsletterSignup).props("listId")).toBe("a-real-list")
    })
  })
})
