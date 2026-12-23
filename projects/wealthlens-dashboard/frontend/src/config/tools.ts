/**
 * Interactive tools and related help pages shown on the home page and /tools.
 * Keep the route, title, and short description together so navigation surfaces
 * cannot drift apart as the tool set changes.
 */
export interface ToolDefinition {
  to: string
  name: string
  blurb: string
}

/**
 * Whether the front page leads into /story. One switch, so the entry can be taken
 * down without touching the story or its address.
 */
export const STORY_ON_FRONT_PAGE = true

export const TOOLS: readonly ToolDefinition[] = [
  {
    to: "/story",
    name: "A hundred households",
    blurb: "All household wealth as 1,000 coins, and your place in it. Two minutes.",
  },
  {
    to: "/tools/middle-household",
    name: "The household in the middle",
    blurb: "Guess what it has where you live, then see the figure. One minute.",
  },
  {
    to: "/tools/hundred-children",
    name: "A hundred children",
    blurb:
      "How many live in a household with £1 million of wealth or more? Guess, then see. One minute.",
  },
  {
    to: "/tools/year-you-turned-18",
    name: "The year you turned 18",
    blurb: "How many years of pay did a home cost then, and now? Guess, then see. One minute.",
  },
  {
    to: "/tools/inheritance-tax-guess",
    name: "Who pays inheritance tax?",
    blurb: "How many of 100 deaths led to a charge? Guess, then see the HMRC figure. One minute.",
  },
  {
    to: "/tools/pay-since-2008",
    name: "Where did pay go after 2008?",
    blurb: "Draw average pay after rising prices, then see the ONS figures. One minute.",
  },
  {
    to: "/tools/capital-gains-guess",
    name: "Who makes the capital gains?",
    blurb: "Share £100 of gains between 200 people, then see the HMRC figure. One minute.",
  },
  {
    to: "/tools/night-map",
    name: "The night map",
    blurb:
      "Where a typical home cost less than five years' pay, council by council, 1997 to 2025. Press play.",
  },
  {
    to: "/tools/wealth-scale",
    name: "The wealth scale",
    blurb: "1 pixel = £1,000. Scroll household wealth in Great Britain, drawn to scale.",
  },
  {
    to: "/tools/wealth-calculator",
    name: "Where do you fit?",
    blurb: "Enter your household wealth, see your place in the distribution.",
  },
  {
    to: "/tools/tax-calculator",
    name: "Tax on your pay",
    blurb: "Income tax and National Insurance on a salary, 2026-27.",
  },
  {
    to: "/tools/wealth-tax-simulator",
    name: "Wealth tax simulator",
    blurb: "Set thresholds and rates; see what a wealth tax could raise.",
  },
  {
    to: "/faq",
    name: "FAQ & glossary",
    blurb: "The questions everyone asks, and the terms the charts use.",
  },
] as const
