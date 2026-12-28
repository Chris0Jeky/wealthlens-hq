import { describe, it, expect } from "vitest"
import { mount } from "@vue/test-utils"
import WealthTaxSimulator from "@/components/WealthTaxSimulator.vue"

/**
 * Stub router-link to avoid needing a full router in tests.
 * The component itself does not use router-link, but its parent view does.
 */
const globalStubs = {
  "router-link": { template: "<a><slot /></a>" },
}

describe("WealthTaxSimulator", () => {
  it("renders with initial state showing results", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    // Title is present
    expect(wrapper.find("h1").text()).toContain("Wealth Tax")
    expect(wrapper.find("h1").text()).toContain("Revenue Simulator")
  })

  it("displays the three preset buttons", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    const presetButtons = wrapper.findAll("[aria-label='Preset scenario buttons'] button")
    expect(presetButtons.length).toBe(3)
    expect(presetButtons[0].text()).toContain("Above £5m")
    expect(presetButtons[1].text()).toContain("Above £2m")
    expect(presetButtons[2].text()).toContain("Above £1m")
  })

  it("displays simulation results on initial render", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    // Results section should be visible (always computed reactively)
    const results = wrapper.find("[aria-label='Simulation results']")
    expect(results.exists()).toBe(true)
    // Revenue headline should contain a pound sign
    const revenue = wrapper.find(".sim__revenue")
    expect(revenue.exists()).toBe(true)
    expect(revenue.text()).toContain("£")
  })

  it("labels the GDP year and displays the corrected default percentage", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    const gdpStat = wrapper
      .findAll(".sim__stat")
      .find((stat) => stat.find(".sim__stat-label").text() === "Revenue as % of 2023 GDP")
    expect(gdpStat).toBeDefined()
    expect(gdpStat!.find(".sim__stat-value").text()).toBe("0.63%")
  })

  it("preset buttons populate sliders and update results", async () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })

    // Click the "Above £1m" preset (3 bands)
    const presetButtons = wrapper.findAll("[aria-label='Preset scenario buttons'] button")
    await presetButtons[2].trigger("click")

    // Should now have 3 bands
    const bands = wrapper.findAll(".sim__band")
    expect(bands.length).toBe(3)

    // The the "Above £1m" button should be marked as active/pressed
    expect(presetButtons[2].attributes("aria-pressed")).toBe("true")
  })

  it("add band button creates a new band", async () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })

    // Initially 1 band
    let bands = wrapper.findAll(".sim__band")
    expect(bands.length).toBe(1)

    // Click add band
    const addBtn = wrapper.find(".sim__add-band")
    expect(addBtn.exists()).toBe(true)
    await addBtn.trigger("click")

    // Now 2 bands
    bands = wrapper.findAll(".sim__band")
    expect(bands.length).toBe(2)
  })

  it("remove band button removes a band", async () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })

    // Add a band first
    const addBtn = wrapper.find(".sim__add-band")
    await addBtn.trigger("click")
    expect(wrapper.findAll(".sim__band").length).toBe(2)

    // Remove the second band
    const removeBtn = wrapper.find("[aria-label='Remove band 2']")
    expect(removeBtn.exists()).toBe(true)
    await removeBtn.trigger("click")

    expect(wrapper.findAll(".sim__band").length).toBe(1)
  })

  it("gives a new band a start of its own when the highest one is taken", async () => {
    const wrapper = mount(WealthTaxSimulator, { global: { stubs: globalStubs } })
    await wrapper.find("#threshold-0").setValue(8) // £10m
    await wrapper.find(".sim__add-band").trigger("click")
    await wrapper.find(".sim__add-band").trigger("click")
    const starts = [0, 1, 2].map((i) =>
      wrapper.find(`#threshold-${i}`).attributes("aria-valuetext"),
    )
    expect(starts).toEqual(["£10m", "£7.5m", "£5m"])
    const rates = [0, 1, 2].map((i) => wrapper.find(`#rate-${i}`).attributes("aria-valuetext"))
    expect(rates).toEqual(["1%", "0.50%", "0.25%"])
    expect(wrapper.find(".sim__summary-list").text()).not.toContain("not counted")
  })

  it("says which band is not counted when two start at the same wealth", async () => {
    const wrapper = mount(WealthTaxSimulator, { global: { stubs: globalStubs } })
    await wrapper.find(".sim__add-band").trigger("click")
    await wrapper.find("#threshold-1").setValue(4) // £2m, like band 1
    await wrapper.find("#rate-1").setValue(5) // 2%
    const items = wrapper.findAll(".sim__summary-item").map((li) => li.text().replace(/\s+/g, " "))
    expect(items).toEqual([
      "1% on wealth above £2m (not counted, because band 2 starts at the same wealth)",
      "2% on wealth above £2m",
    ])
    // £10bn / 0.57% is the wealth above £2m; only the 2% is charged on it.
    expect(wrapper.find(".sim__revenue").text()).toBe("£35.1 billion")
  })

  it("cannot add more than 3 bands", async () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })

    // Add to max
    let addBtn = wrapper.find(".sim__add-band")
    await addBtn.trigger("click") // 2 bands
    addBtn = wrapper.find(".sim__add-band")
    await addBtn.trigger("click") // 3 bands

    // Add band button should no longer exist
    addBtn = wrapper.find(".sim__add-band")
    expect(addBtn.exists()).toBe(false)
  })

  it("has accessible slider labels", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    // Threshold slider has a label
    const thresholdLabel = wrapper.find("label[for='threshold-0']")
    expect(thresholdLabel.exists()).toBe(true)
    expect(thresholdLabel.text()).toContain("Threshold")

    // Rate slider has a label
    const rateLabel = wrapper.find("label[for='rate-0']")
    expect(rateLabel.exists()).toBe(true)
    expect(rateLabel.text()).toContain("Rate")
  })

  it("sliders have aria-valuetext attributes", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    const thresholdSlider = wrapper.find("#threshold-0")
    expect(thresholdSlider.attributes("aria-valuetext")).toBeTruthy()

    const rateSlider = wrapper.find("#rate-0")
    expect(rateSlider.attributes("aria-valuetext")).toBeTruthy()
  })

  it("results update reactively when slider changes", async () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })

    // Get initial revenue text
    const initialRevenue = wrapper.find(".sim__revenue").text()

    // Click the "Above £1m" which adds more bands at higher rates
    const presetButtons = wrapper.findAll("[aria-label='Preset scenario buttons'] button")
    await presetButtons[2].trigger("click")

    // Revenue should be different (higher)
    const newRevenue = wrapper.find(".sim__revenue").text()
    expect(newRevenue).not.toBe(initialRevenue)
  })

  it("warns only when the result is higher than the source's £10 billion estimates", async () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    const warning = () => wrapper.find("[data-testid='beyond-source']")
    expect(warning().text()).toContain("above the £10 billion") // default: 1% above £2m
    const rate = wrapper.findAll("input[type='range']")[1]
    await rate.setValue("2") // third step: 0.5%
    expect(wrapper.find(".sim__revenue").text()).toBe("£8.8 billion")
    expect(warning().exists()).toBe(false)
  })

  it("says low avoidance is already counted and never calls the figure an upper bound", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    expect(wrapper.text()).toContain("allowed for a low level of avoidance")
    expect(wrapper.text()).not.toContain("upper bound")
  })

  it("displays the disclaimer text", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    const disclaimer = wrapper.find(".sim__disclaimer-text")
    expect(disclaimer.exists()).toBe(true)
    expect(disclaimer.text()).toContain("simplified model")
  })

  it("displays source citations with links", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    const links = wrapper.findAll(".sim__source-detail a")
    expect(links.length).toBeGreaterThanOrEqual(3)
    // The modelling paper comes first: every estimate is scaled from its Table 1
    expect(links[0].attributes("href")).toContain("doi.org/10.1111/1475-5890.12280")
    expect(links[1].attributes("href")).toContain("ukwealth.tax")
    expect(wrapper.text()).toContain("NHS England 2023/24 business plan")
    const gdpSource = wrapper.find(
      '.sim__source-item:has(a[href="https://www.ons.gov.uk/economy/grossdomesticproductgdp/timeseries/ybha/qna"])',
    )
    expect(gdpSource.exists()).toBe(true)
    expect(gdpSource.text()).toContain("ONS GDP at current market prices, 2023")
    expect(gdpSource.text()).toContain("YBHA, QNA")
    expect(gdpSource.text()).toContain("release 2026-09-30")
    expect(gdpSource.text()).toContain("Accessed 2026-10-22")
  })

  it("has aria-live on results section for screen reader updates", () => {
    const wrapper = mount(WealthTaxSimulator, {
      global: { stubs: globalStubs },
    })
    const results = wrapper.find("[aria-live='polite']")
    expect(results.exists()).toBe(true)
  })
})

describe("WealthTaxSimulator: WAS accreditation caveat", () => {
  // The simulator's taxpayer and wealth-above-threshold anchors come from the
  // Wealth Tax Commission modelling built on WAS microdata, so the results MUST
  // flag the June-2025 accreditation loss, visibly and wired via
  // aria-describedby (research/methodology/was-caveats.md; region CLAUDE.md).
  it("renders the caveat and references it from the results region", () => {
    const wrapper = mount(WealthTaxSimulator, { global: { stubs: globalStubs } })
    expect(wrapper.text()).toContain(
      "had its accredited official statistics status suspended in June 2025",
    )

    const describedById = wrapper
      .find('[aria-label="Simulation results"]')
      .attributes("aria-describedby")
    expect(describedById).toBeTruthy()
    const caveat = wrapper.find(`[id="${describedById}"]`)
    expect(caveat.exists()).toBe(true)
    expect(caveat.text()).toContain("Wealth and Assets Survey")
    expect(caveat.text()).toContain("accredited official statistics status")
  })
})
