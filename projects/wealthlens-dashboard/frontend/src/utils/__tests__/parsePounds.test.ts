import { describe, expect, it } from "vitest"
import { parsePounds } from "../parsePounds"

describe("parsePounds", () => {
  it.each([
    ["0", 0],
    ["£50,000.00", 50000],
    ["1234.56", 1234.56],
    ["  £ 1,234.50  ", 1234.5],
    ["-£1,234.50", -1234.5],
    ["£-1,234.50", -1234.5],
    ["+25", 25],
    [".25", 0.25],
    ["£1 234 567.89", 1234567.89],
    ["1\u202f234.50", 1234.5],
    ["100.", 100],
  ] as const)("reads %s as %s", (text, amount) => {
    expect(parsePounds(text)).toBe(amount)
  })
  it.each([
    "",
    "-",
    "£",
    ".",
    "1,00",
    "1 2",
    "£50.000,00",
    "5.001",
    "£1£000",
    "1,234 567",
    "-£-1",
    "10e4",
    "0x10",
    "Infinity",
    "1e309",
    "9".repeat(310),
  ])("does not guess at malformed or non-finite input: %s", (text) =>
    expect(parsePounds(text)).toBeNull(),
  )
})
