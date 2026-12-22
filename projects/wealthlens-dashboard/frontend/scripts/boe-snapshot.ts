/**
 * Build-time facts about the Bank Rate series, read from the files the site is built with.
 *
 * The deploy fetches the series again before it builds, so a new month can arrive without
 * a code change. The chart page quotes the latest month, the coverage and the access date
 * from here, so its words cannot fall behind its own chart. Injected as `__WL_BOE_SNAPSHOT__`
 * by vite.config.ts and vitest.config.ts.
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "data")

export interface BoeSnapshot {
  /** First and last months plotted, as YYYY-MM-DD. */
  first: string
  last: string
  /** The last month in words, such as "October 2026". */
  lastMonth: string
  /** Average Bank Rate in the last month, percent, to two decimal places at most. */
  latestRate: string
  /** Day the series was fetched, as YYYY-MM-DD. */
  accessed: string
}

/** Fails the build when the files are missing or empty: the page cannot be right without them. */
export function readBoeSnapshot(dataDir: string = DATA_DIR): BoeSnapshot {
  const read = (file: string) => JSON.parse(readFileSync(join(dataDir, file), "utf-8"))
  const rows: { date: string; bank_rate: number }[] = read("boe-rates.json").data
  const first = rows[0]
  const last = rows[rows.length - 1]
  if (!first || !last) throw new Error("boe-rates.json has no rows")
  return {
    first: first.date,
    last: last.date,
    lastMonth: new Date(last.date).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
    latestRate: String(Number(last.bank_rate.toFixed(2))),
    accessed: read("boe-rates-metadata.json").access_date,
  }
}
