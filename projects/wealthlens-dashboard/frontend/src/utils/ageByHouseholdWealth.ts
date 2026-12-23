/**
 * Of every 100 people of an age, how many live in a household of each total wealth
 * band. Great Britain, April 2020 to March 2022.
 *
 * Source: ONS, Total Wealth: Wealth in Great Britain, Table 2.11 "Individuals by age,
 * by household total wealth", published 24 January 2025, accessed 2026-12-23.
 * Licence: Open Government Licence v3.0.
 *
 * The wealth is the whole household's, not the person's: property, private pensions,
 * financial wealth and belongings, less debts. ONS leaves out the state pension and
 * business assets (Wealth and Assets Survey, quality and methodology information). ONS publishes whole
 * percentages, so a row can add up to 99 or 101. They are kept as published.
 */
export const AGE_WEALTH_SOURCE = {
  name: "ONS, Total wealth in Great Britain, Table 2.11",
  url: "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain",
  accessed: "2026-12-23",
} as const

/** Household total wealth bands, least first, as ONS cuts them. */
export const WEALTH_BANDS = [
  "Less than £20,000",
  "£20,000 to £85,000",
  "£85,000 to £200,000",
  "£200,000 to £300,000",
  "£300,000 to £500,000",
  "£500,000 to £1 million",
  "£1 million or more",
] as const

export interface AgeGroup {
  /** Short label for a button. */
  label: string
  /** The hundred, in a sentence. */
  hundred: string
  /** Percentage in each of WEALTH_BANDS, least wealth first. */
  shares: readonly number[]
  /** People in the survey (unweighted). */
  surveyed: number
}

export const AGE_GROUPS: readonly AgeGroup[] = [
  {
    label: "Under 16",
    hundred: "100 children under 16",
    shares: [16, 18, 16, 10, 15, 17, 8],
    surveyed: 4292,
  },
  {
    label: "16 to 24",
    hundred: "100 people aged 16 to 24",
    shares: [14, 18, 11, 8, 11, 21, 16],
    surveyed: 2417,
  },
  {
    label: "25 to 34",
    hundred: "100 people aged 25 to 34",
    shares: [14, 23, 22, 10, 13, 11, 6],
    surveyed: 2241,
  },
  {
    label: "35 to 44",
    hundred: "100 people aged 35 to 44",
    shares: [10, 17, 17, 14, 18, 18, 6],
    surveyed: 3090,
  },
  {
    label: "45 to 54",
    hundred: "100 people aged 45 to 54",
    shares: [10, 14, 10, 10, 15, 25, 17],
    surveyed: 4095,
  },
  {
    label: "55 to 64",
    hundred: "100 people aged 55 to 64",
    shares: [8, 9, 8, 6, 13, 27, 29],
    surveyed: 5374,
  },
  {
    label: "65 and over",
    hundred: "100 people aged 65 and over",
    shares: [5, 10, 9, 9, 17, 27, 22],
    surveyed: 10784,
  },
]

/** The group the page asks about. */
export const CHILDREN = AGE_GROUPS[0]

export const shareWithLeast = (group: AgeGroup) => group.shares[0]
export const shareWithMost = (group: AgeGroup) => group.shares[group.shares.length - 1]
