/**
 * Household total wealth in each region and nation of Great Britain, April 2020 to
 * March 2022, for the "household in the middle" question.
 *
 * - Quartiles and interview counts: ONS, Total Wealth in Great Britain, Table 2.8.
 *   https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain
 * - 95% margins of the median: ONS, Wealth in Great Britain, quality indicators, Table 1.1.
 *   https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/wealthingreatbritainwave5qualityindicators
 *
 * Both accessed 2026-12-22. Licence: Open Government Licence v3.0. The survey does not
 * cover Northern Ireland. ONS publishes nothing smaller than a region.
 */
export const REGIONAL_WEALTH_SOURCES = {
  quartilesUrl:
    "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain",
  marginsUrl:
    "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/wealthingreatbritainwave5qualityindicators",
  bulletinUrl:
    "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/april2020tomarch2022",
  accessed: "2026-12-22",
} as const

export interface PlaceWealth {
  /** Name as a label. */
  name: string
  /** Name inside a sentence, after "in". */
  inText: string
  /** 25th percentile, median and 75th percentile, GBP. */
  p25: number
  median: number
  p75: number
  /** 95% margin of the median, GBP. */
  low: number
  high: number
  /** Households interviewed. */
  interviewed: number
}

type Row = [string, string, number, number, number, number, number, number]

const ROWS: readonly Row[] = [
  ["Scotland", "Scotland", 57_500, 239_500, 546_100, 210_700, 276_000, 1229],
  ["North East", "the North East", 38_100, 179_900, 429_600, 143_400, 217_600, 785],
  ["North West", "the North West", 68_500, 222_400, 522_400, 189_100, 247_100, 1633],
  [
    "Yorkshire and the Humber",
    "Yorkshire and the Humber",
    58_300,
    245_600,
    518_700,
    205_400,
    274_100,
    1476,
  ],
  ["Wales", "Wales", 72_900, 266_900, 585_100, 237_600, 308_600, 820],
  ["West Midlands", "the West Midlands", 72_300, 260_800, 587_100, 196_100, 301_000, 1326],
  ["East Midlands", "the East Midlands", 71_700, 261_000, 586_100, 231_100, 310_300, 1234],
  ["South West", "the South West", 103_100, 347_700, 724_100, 314_500, 399_100, 1586],
  ["London", "London", 30_500, 244_800, 791_400, 206_700, 323_300, 1214],
  ["East of England", "the East of England", 121_600, 400_700, 820_500, 346_500, 451_900, 1617],
  ["South East", "the South East", 127_300, 489_800, 935_700, 454_400, 526_700, 2210],
]

function toPlace([name, inText, p25, median, p75, low, high, interviewed]: Row): PlaceWealth {
  return { name, inText, p25, median, p75, low, high, interviewed }
}

export const PLACES: readonly PlaceWealth[] = ROWS.map(toPlace)

export const GREAT_BRITAIN: PlaceWealth = toPlace([
  "Great Britain",
  "Great Britain",
  70_500,
  293_700,
  662_100,
  283_800,
  301_600,
  15_130,
])

/** Where a region's median stands against Great Britain's, when the margins allow it. */
export type Verdict = "more" | "less" | "unclear"

/**
 * "more" or "less" only when the two 95% margins do not overlap. Overlap does not prove
 * the two are alike, so "unclear" means these figures do not settle it, nothing more.
 */
export function comparedWithBritain(place: PlaceWealth): Verdict {
  if (place.low > GREAT_BRITAIN.high) return "more"
  if (place.high < GREAT_BRITAIN.low) return "less"
  return "unclear"
}
