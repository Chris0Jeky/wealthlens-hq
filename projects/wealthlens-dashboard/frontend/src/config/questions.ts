/**
 * The one-minute questions: pages where the visitor guesses one figure, then sees it.
 *
 * The front page asks them, and each one's share picture (scripts/generate-og-images.ts) prints
 * the same words beside the same drawing. The drawings are in src/assets/questions/, named after
 * the page's address, and never give an answer away. Each answer ends with the next question.
 */
import { SITE_URL } from "../constants/site"

export interface MinuteQuestion {
  /** Last part of the address, and the name of the drawing and of the share picture. */
  slug: string
  /** The question as the page asks it, short enough for a card. */
  question: string
  /** What the visitor does there, printed under the question on the share picture. */
  task: string
  /** What the drawing shows, for the share picture's description. */
  drawing: string
}

export const MINUTE_QUESTIONS: readonly MinuteQuestion[] = [
  {
    slug: "middle-household",
    question: "What does the household in the middle have where you live?",
    task: "Guess, then see the ONS figure.",
    drawing: "Eleven houses in a line, the middle one red under a pound sign and a question mark.",
  },
  {
    slug: "hundred-children",
    question: "Of 100 children, how many live in a household with £1\u00a0million or more?",
    task: "Guess, then see the ONS figure.",
    drawing: "A hundred small figures of children, all alike.",
  },
  {
    slug: "year-you-turned-18",
    question: "The year you turned 18, how many years' pay was a home?",
    task: "See that year's home, then guess today's.",
    drawing: "A brick house beside the dashed outline of another, with a question mark inside.",
  },
  {
    slug: "inheritance-tax-guess",
    question:
      "Of 100 people who die in the UK, how many leave an estate that pays inheritance tax?",
    task: "Guess, then see the HMRC figure.",
    drawing: "A closed envelope with a question mark on its red seal.",
  },
  {
    slug: "pay-since-2008",
    question: "Average pay was rising before 2008. Where did it go next?",
    task: "Draw the line, then see the ONS figures.",
    drawing: "A line that climbs, then splits into three dashed paths around a question mark.",
  },
  {
    slug: "capital-gains-guess",
    question:
      "Of every £100 gained by people who paid capital gains tax, how much went to the 1\u00a0in\u00a0200 who gained most?",
    task: "Guess, then see the HMRC figure.",
    drawing: "A pile of pound coins under a question mark, between one red figure and a crowd.",
  },
]

export const questionPath = (slug: string) => `/tools/${slug}`

/** The question after this one, going round: the last leads to the first. */
export function nextQuestion(slug: string): string {
  const at = MINUTE_QUESTIONS.findIndex((entry) => entry.slug === slug)
  return MINUTE_QUESTIONS[(at + 1) % MINUTE_QUESTIONS.length].slug
}

/**
 * The question each chart page leads to, by chart. Never one that the chart itself answers: the
 * inheritance tax chart, for example, shows the share of deaths that the envelopes ask for. The
 * page's text and its cards for other charts count too.
 */
export const CHART_QUESTIONS: Readonly<Record<string, string>> = {
  "wealth-shares": "hundred-children",
  "wealth-by-decile": "pay-since-2008",
  "wealth-by-age": "hundred-children",
  "child-poverty": "hundred-children",
  "housing-affordability": "middle-household",
  "gdhi-by-region": "middle-household",
  "inheritance-tax": "capital-gains-guess",
  "cgt-concentration": "inheritance-tax-guess",
  "tax-composition": "inheritance-tax-guess",
  "boe-rates": "middle-household",
  "wage-stagnation": "year-you-turned-18",
  "productivity-pay": "year-you-turned-18",
}

/** Share picture and its description, for the page's meta tags. */
export function questionShare(slug: string) {
  const found = MINUTE_QUESTIONS.find((entry) => entry.slug === slug)
  return {
    image: `${SITE_URL}/og/${slug}.png`,
    imageAlt: found && `${found.question} ${found.drawing}`,
  }
}
