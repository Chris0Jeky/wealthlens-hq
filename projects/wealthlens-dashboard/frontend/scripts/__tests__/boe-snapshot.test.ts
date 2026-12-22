import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { readBoeSnapshot } from "../boe-snapshot"

describe("readBoeSnapshot", () => {
  let dir: string
  const write = (data: object[]) => {
    writeFileSync(join(dir, "boe-rates.json"), JSON.stringify({ data }))
    writeFileSync(join(dir, "boe-rates-metadata.json"), '{"access_date":"2026-12-22"}')
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "boe-"))
  })
  afterEach(() => rmSync(dir, { recursive: true }))

  it("quotes the last month in the file, so a new month needs no code change", () => {
    write([
      { date: "2000-01-01", bank_rate: 5.6625 },
      { date: "2026-10-01", bank_rate: 3.75 },
      { date: "2026-11-01", bank_rate: 3.9643 },
    ])
    expect(readBoeSnapshot(dir)).toEqual({
      first: "2000-01-01",
      last: "2026-11-01",
      lastMonth: "November 2026",
      latestRate: "3.96",
      accessed: "2026-12-22",
    })
  })

  it("stops the build when there is nothing to quote", () => {
    write([])
    expect(() => readBoeSnapshot(dir)).toThrow("no rows")
  })
})
