import { describe, it, expect } from "vitest"
import { csvDownloadUrl, hasCsvDownload, CSV_DOWNLOAD_EXCLUDED } from "../downloads"
import { VALID_CHART_NAMES } from "@/constants/charts"

describe("downloads", () => {
  it("builds base-path-aware CSV URLs", () => {
    expect(csvDownloadUrl("wealth-shares")).toBe("/data/wealth-shares.csv")
  })

  it("offers a CSV for every published chart", () => {
    expect([...CSV_DOWNLOAD_EXCLUDED]).toEqual([])
    for (const slug of VALID_CHART_NAMES) {
      expect(hasCsvDownload(slug), slug).toBe(true)
    }
  })

  it("offers none for a slug in CSV_DOWNLOAD_EXCLUDED", () => {
    const excluded = CSV_DOWNLOAD_EXCLUDED as Set<string>
    excluded.add("restricted-set")
    try {
      expect(hasCsvDownload("restricted-set")).toBe(false)
    } finally {
      excluded.delete("restricted-set")
    }
  })
})
