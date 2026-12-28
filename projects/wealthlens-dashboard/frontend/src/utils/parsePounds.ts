/**
 * Normalize £-50 to -£50, then take off at most one sign and one symbol. A true minus sign (U+2212)
 * or an en dash in front counts as a hyphen: web pages, spreadsheets and phones write them for "-".
 */
function withoutSign(input: string): { text: string; amount: string } {
  const text = input
    .trim()
    .replace(/^(£?\s*)[\u2212\u2013]/, "$1-")
    .replace(/^£\s*([+-])/, "$1£")
  return { text, amount: text.replace(/^[+-]\s*/, "").replace(/^£\s*/, "") }
}

/**
 * Parse a pound amount without silently changing the user's separators into a different value.
 * Only ungrouped digits or groups of three (commas or spaces) can precede the decimal point.
 * Accept the usual -£ and £- spellings for net debt. Whether negatives are allowed is the
 * caller's decision; salary and household net wealth have different rules.
 *
 * `decimals` is how many digits may follow the point: two for pounds, more for "1.125" million.
 */
export function parsePounds(input: string, decimals = 2): number | null {
  const { text, amount } = withoutSign(input)
  const [whole, pence, ...extra] = amount.split(".")
  if (extra.length || (pence !== undefined && (pence.length > decimals || /\D/.test(pence))))
    return null
  // A leading decimal (".50") is valid, but a bare sign, currency symbol or "." is not.
  if (whole === "" && !pence) return null
  const validWhole = /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)$/
  if (whole !== "" && !validWhole.test(whole)) return null

  const value = Number(amount.replace(/[, \u00a0\u202f]/g, ""))
  if (!Number.isFinite(value)) return null
  return text.startsWith("-") ? -value : value
}

/**
 * True for an amount that has no value yet only because its last group of three is short, such as
 * "50,", "50,0" or "1 234 5". Typing "50,000" passes through these.
 */
export function isUnfinishedPounds(input: string): boolean {
  return /^(?:\d{1,3}(?:,\d{3})*,\d{0,2}|\d{1,3}(?:[ \u00a0\u202f]\d{3})*[ \u00a0\u202f]\d{1,2})$/.test(
    withoutSign(input).amount,
  )
}
