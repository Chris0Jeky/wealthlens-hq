import { afterEach, describe, expect, it, vi } from "vitest"

async function hint(staticData: string | undefined) {
  vi.resetModules()
  vi.stubEnv("VITE_STATIC_DATA", staticData)
  return (await import("@/constants/loadErrorHint")).LOAD_ERROR_HINT
}

describe("LOAD_ERROR_HINT", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("tells a visitor to the published site what they can do", async () => {
    expect(await hint("true")).toBe("Check your connection, then reload the page.")
  })

  it("points a developer without the API at the API", async () => {
    expect(await hint(undefined)).toContain("port 8000")
  })
})
