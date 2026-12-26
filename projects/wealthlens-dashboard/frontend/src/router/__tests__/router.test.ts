import { describe, it, expect } from "vitest"
import router from "@/router/index"

describe("Router configuration", () => {
  it('resolves / to the "home" route', () => {
    const resolved = router.resolve("/")
    expect(resolved.name).toBe("home")
  })

  it('resolves /charts/wealth-shares to the "chart" route with correct param', () => {
    const resolved = router.resolve("/charts/wealth-shares")
    expect(resolved.name).toBe("chart")
    expect(resolved.params.name).toBe("wealth-shares")
  })

  it('resolves /charts/housing-affordability to the "chart" route with correct param', () => {
    const resolved = router.resolve("/charts/housing-affordability")
    expect(resolved.name).toBe("chart")
    expect(resolved.params.name).toBe("housing-affordability")
  })

  it('resolves an unknown path to the "not-found" catch-all route', () => {
    const resolved = router.resolve("/nonexistent")
    expect(resolved.name).toBe("not-found")
  })

  it("has the expected number of route definitions", () => {
    // home, dataset-detail, chart, methodology, data-sources, about,
    // contribute, tools, wealth-calculator, middle-household, hundred-children, year-you-turned-18, inheritance-tax-guess, pay-since-2008, capital-gains-guess, night-map, wealth-scale, faq,
    // wealth-tax-simulator, tax-calculator, simulator, embed (chrome-free
    // iframe shell, RFC-001f), story, not-found catch-all.
    expect(router.getRoutes()).toHaveLength(24)
  })

  it('resolves /embed/wealth-shares to the chrome-free "embed" route', () => {
    const resolved = router.resolve("/embed/wealth-shares")
    expect(resolved.name).toBe("embed")
    expect(resolved.meta.embed).toBe(true)
  })

  it('resolves /simulator to the "simulator" route', () => {
    // Always registered now: dev reads /api/simulator, the static deploy reads
    // the JSON published by scripts/generate_static_api.py.
    const resolved = router.resolve("/simulator")
    expect(resolved.name).toBe("simulator")
  })

  it('resolves /tools/wealth-tax-simulator to the "wealth-tax-simulator" route', () => {
    const resolved = router.resolve("/tools/wealth-tax-simulator")
    expect(resolved.name).toBe("wealth-tax-simulator")
  })

  it("resolves /tools to the tools index route", () => {
    const resolved = router.resolve("/tools")
    expect(resolved.name).toBe("tools")
  })

  it('resolves /data-sources to the "data-sources" route', () => {
    const resolved = router.resolve("/data-sources")
    expect(resolved.name).toBe("data-sources")
  })

  it('resolves /tools/wealth-scale to the "wealth-scale" route', () => {
    const resolved = router.resolve("/tools/wealth-scale")
    expect(resolved.name).toBe("wealth-scale")
  })

  it('resolves /faq to the "faq" route', () => {
    const resolved = router.resolve("/faq")
    expect(resolved.name).toBe("faq")
  })

  it('resolves /tools/tax-calculator to the "tax-calculator" route', () => {
    const resolved = router.resolve("/tools/tax-calculator")
    expect(resolved.name).toBe("tax-calculator")
  })

  it('the "chart" route has a dynamic :name param', () => {
    const chartRoute = router.getRoutes().find((r) => r.name === "chart")
    expect(chartRoute).toBeDefined()
    expect(chartRoute!.path).toBe("/charts/:name")
  })
})

describe("Route-level code splitting", () => {
  it("all route components use lazy loading (function components)", () => {
    const routes = router.getRoutes()
    for (const route of routes) {
      const components = route.components ?? {}
      for (const [, comp] of Object.entries(components)) {
        expect(typeof comp).toBe("function")
      }
    }
  })
})

// Keep last: navigating swaps each lazy loader for the loaded component.
describe("Withdrawn charts", () => {
  it("lets old links reach the chart and embed pages", async () => {
    await router.push("/charts/generational-wealth")
    expect(router.currentRoute.value.name).toBe("chart")
    await router.push("/embed/generational-wealth")
    expect(router.currentRoute.value.name).toBe("embed")
    await router.push("/datasets/generational-wealth")
    expect(router.currentRoute.value.path).toBe("/charts/generational-wealth")
    await router.push("/datasets/wealth-shares")
    expect(router.currentRoute.value.name).toBe("dataset-detail")
    // Changing only :name reuses the same route record.
    await router.push("/datasets/generational-wealth")
    expect(router.currentRoute.value.path).toBe("/charts/generational-wealth")
    await router.push("/charts/never-existed")
    expect(router.currentRoute.value.name).toBe("not-found")
    await router.push("/embed/boe-rates")
    await router.push("/embed/never-existed")
    expect(router.currentRoute.value.name).toBe("not-found")
    // Each step loads a real page, which is slow when the whole suite runs.
  }, 30_000)
})
