/**
 * The headline and opening paragraph of a chart page that has no full article
 * (config/chartArticles.ts). Without one the page is a chart under a label, and the
 * reader is left to work out what it shows.
 *
 * Write for someone who has never met the measure: what the figures say first, then how
 * to read the picture. __tests__/chartIntros.test.ts checks every figure against the
 * committed data file. The deploy fetches the house price file again without running the
 * tests, so each figure also names its year: a newer year on the chart leaves it true.
 *
 * The front page keeps the neutral titles from simpleChartTitles, because the
 * guess-first questions beside its chart list would otherwise be answered there.
 */
export interface ChartIntro {
  /** Page heading, browser title and share title. */
  headline: string
  /** Opening paragraphs, plain text. The first is also the search and share description. */
  lede: string[]
}

export const CHART_INTROS: Readonly<Record<string, ChartIntro>> = {
  "housing-affordability": {
    headline: "In 2025 a home cost 10.6 years' pay in London and 5.0 in the North East",
    lede: [
      "In 2025 the middle-priced home sold in London cost 10.6 times what the middle full-time employee working there earned in a year before tax. In the North East it cost 5.0 times. In 1997 the two figures were 4.0 and 3.0.",
      "Each line is one region of England, or Wales. The higher the line, the more years of pay a home costs there. In every English region the figure was highest in 2021, and in Wales in 2007. Pay for 2025 is provisional.",
    ],
  },
  "cgt-concentration": {
    headline: "A few very large gains make up most of the capital gains taxed",
    lede: [
      "In 2024-25, 551,000 people had UK capital gains tax to pay. About 8,000 of them had gains of £2 million or more, and they made 54.5% of the gains of the whole group. HMRC's figures for that year are provisional.",
      "A capital gain is the profit from selling something that has gone up in value, such as shares or a second home. Gains made by trusts are not included.",
      "In the first view, By gain band, each bar covers gains from the amount under it up to the next amount. Read its line from right to left: it adds the bars together, starting from the largest gains, and reaches the 54.5% at £2 million.",
    ],
  },
  "wage-stagnation": {
    headline: "The middle weekly wage buys about as much as it did in 2008",
    lede: [
      "After allowing for rising prices, median weekly pay fell by about 9% from 2008 to 2014. In 2025 it was about 1% above its 2008 level.",
      "The median is the wage in the middle: half of employees earn more and half earn less. It counts part-time as well as full-time jobs. ONS has changed how it runs the survey since 2008, so a difference as small as 1% means little.",
    ],
  },
  "inheritance-tax": {
    headline: "Fewer than 1 in 20 deaths lead to an inheritance tax charge",
    lede: [
      "Of the people in the UK who died in the 2023-24 tax year, 4.72% left an estate that was charged inheritance tax. Since 2001-02 the share has been as low as 2.65%, in 2009-10, and as high as 5.96%, in 2006-07.",
      "In the first view, Trend, the ring counts every death in the latest year and the bars show the taxed share for each year. Not reporting means that no return was sent to HMRC. Most estates that owe no tax do not need to send one.",
    ],
  },
}
