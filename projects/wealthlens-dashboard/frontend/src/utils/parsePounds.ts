/**
 * Parse a pound amount without silently changing the user's separators into a different value.
 * Only ungrouped digits or groups of three (commas or spaces) can precede the decimal point.
 * Accept the usual -£ and £- spellings for net debt. Whether negatives are allowed is the
 * caller's decision; salary and household net wealth have different rules.
 */
export function parsePounds(input: string): number | null {
  // Normalize £-50 to -£50 before removing at most one sign and one symbol.
  const text = input.trim().replace(/^£\s*([+-])/, "$1£")
  const amount = text.replace(/^[+-]\s*/, "").replace(/^£\s*/, "")
  const [whole, pence, ...extra] = amount.split(".")
  if (extra.length || (pence !== undefined && !/^\d{0,2}$/.test(pence))) return null
  // A leading decimal (".50") is valid, but a bare sign, currency symbol or "." is not.
  if (whole === "" && !pence) return null
  const validWhole = /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)$/
  if (whole !== "" && !validWhole.test(whole)) return null

  const value = Number(amount.replace(/[, \u00a0\u202f]/g, ""))
  if (!Number.isFinite(value)) return null
  return text.startsWith("-") ? -value : value
}
