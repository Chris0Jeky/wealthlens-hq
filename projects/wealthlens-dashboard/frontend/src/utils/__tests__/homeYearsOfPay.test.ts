// @vitest-environment node
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  ALL_REGIONS,
  buildAnswer,
  councilPlaces,
  ENGLAND,
  figureAt,
  findCouncils,
  highestFigure,
  isCouncilCode,
  parseAddress,
  plainName,
  scaleStep,
  scaleTop,
  spokenGuess,
  tenths,
  YEARS,
  type CouncilFile,
  type Place,
} from "../homeYearsOfPay"

const DATA = resolve(__dirname, "../../../public/data")
const read = (name: string) => JSON.parse(readFileSync(resolve(DATA, name), "utf-8"))
const councilFile = read("home-years-of-pay-councils.json") as CouncilFile
const councils = councilPlaces(councilFile)
const region = (name: string) => ALL_REGIONS.find((place) => place.name === name) as Place
const council = (name: string) => councils.find((place) => place.name === name) as Place
const at = (place: Place, year: number) => place.ratio[year - 1997]

/**
 * The figures below were typed a second time from the ONS workbook (Tables 1a to 1c and 5c,
 * released 26 March 2026), not read from the data file, so a wrong parse cannot agree with itself.
 */
describe("figures against the ONS workbook", () => {
  it("England: the published ratio, price and pay", () => {
    expect(at(ENGLAND, 1997)).toBe(3.54)
    expect(at(ENGLAND, 2021)).toBe(9.06)
    expect(at(ENGLAND, 2025)).toBe(7.63)
    expect(figureAt(ENGLAND, 1997)).toEqual({ year: 1997, ratio: 3.54, price: 59995, pay: 16958 })
    expect(figureAt(ENGLAND, 2025)).toEqual({ year: 2025, ratio: 7.63, price: 300000, pay: 39298 })
  })

  it("London, the North East and Hartlepool", () => {
    expect(at(region("London"), 1997)).toBe(4.0)
    expect(at(region("London"), 2025)).toBe(10.61)
    expect(at(region("North East"), 1997)).toBe(2.98)
    expect(at(region("North East"), 2025)).toBe(5.0)
    expect(at(council("Hartlepool"), 1997)).toBe(2.64)
    expect(at(council("Hartlepool"), 2025)).toBe(4.8)
  })

  it("covers 12 places and 318 councils, 29 years each, with source and licence", () => {
    expect(ALL_REGIONS).toHaveLength(12)
    expect(councils).toHaveLength(318)
    expect(YEARS).toHaveLength(29)
    for (const place of [...ALL_REGIONS, ...councils]) {
      expect(place.ratio, place.name).toHaveLength(29)
      expect(place.price, place.name).toHaveLength(29)
      expect(place.pay, place.name).toHaveLength(29)
    }
    const source = read("home-years-of-pay.json").source
    expect(source.released).toBe("2026-03-26")
    expect(source.licence).toBe("Open Government Licence v3.0")
  })

  it("agrees with the housing-affordability chart data for every region and year", () => {
    const chart = read("housing-affordability.json").data as {
      region: string
      year: number
      ratio: number
    }[]
    expect(chart).toHaveLength(12 * 29)
    for (const row of chart) {
      const place = ALL_REGIONS.find((candidate) => candidate.name === row.region)
      expect(place, row.region).toBeDefined()
      expect(at(place as Place, row.year), `${row.region} ${row.year}`).toBe(row.ratio)
    }
  })

  it("leaves a missing year missing: never zero, never filled", () => {
    const withGaps = councils.filter((place) => place.ratio.includes(null))
    expect(withGaps).toHaveLength(30)
    for (const place of councils) {
      expect(place.ratio, place.name).not.toContain(0)
      // A gap in the ratio is a gap in pay: nothing was worked out from a missing figure.
      place.ratio.forEach((ratio, index) => {
        if (ratio === null) expect(place.pay[index], `${place.name} ${YEARS[index]}`).toBeNull()
      })
    }
    expect(at(council("Gateshead"), 1997)).toBeNull()
    expect(at(council("Gateshead"), 2003)).toBe(4.2)
    expect(at(council("Isles of Scilly"), 2025)).toBeNull()
  })

  it("keeps the largest and smallest places the page has to fit", () => {
    expect(highestFigure(council("Kensington and Chelsea"))).toMatchObject({
      year: 2018,
      ratio: 43.97,
    })
    expect(highestFigure(region("London"))).toMatchObject({ year: 2021, ratio: 12.86 })
    expect(highestFigure(ENGLAND)).toMatchObject({ year: 2021, ratio: 9.06 })
    expect(highestFigure(region("Wales"))).toMatchObject({ year: 2007, ratio: 6.59 })
  })
})

describe("the scale", () => {
  it("fits the highest year of the place with room to guess higher, in steps of two", () => {
    expect(scaleTop(ENGLAND)).toBe(10)
    expect(scaleTop(region("London"))).toBe(14)
    expect(scaleTop(region("Wales"))).toBe(8)
    expect(scaleTop(council("Kensington and Chelsea"))).toBe(46)
    for (const place of [...ALL_REGIONS, ...councils]) {
      expect(scaleTop(place), place.name).toBeGreaterThan(highestFigure(place)?.ratio ?? 0)
    }
  })

  it("labels every year on a short scale and every fifth on a tall one", () => {
    expect([scaleStep(10), scaleStep(14), scaleStep(46)]).toEqual([1, 2, 5])
  })
})

describe("words", () => {
  it("says a rise, a fall and almost no change in the same neutral shape", () => {
    const up = buildAnswer(ENGLAND, 1997)
    expect(up?.headline).toBe(
      "In 2025 a typical home in England cost 7.6 years of typical pay. In 1997 it was 3.5.",
    )
    expect(up?.movement).toBe("up")
    expect(up?.change).toBe("Between 1997 and 2025 it went up by 4.1 years of pay.")
    expect(up?.peak).toBe(
      "The highest year ONS has for England is 2021, at 9.1 years of pay. It has come down since.",
    )

    const down = buildAnswer(ENGLAND, 2021)
    expect(down?.headline).toContain("In 2021 it was 9.1.")
    expect(down?.movement).toBe("down")
    expect(down?.change).toBe("Between 2021 and 2025 it came down by 1.5 years of pay.")
    // The headline has 9.1 and 7.6 already: the box does not say them again.
    expect(down?.peak).toBe("2021 is the highest year ONS has for England.")

    const flat = buildAnswer(region("Wales"), 2010)
    expect(flat?.movement).toBe("flat")
    // Barely moved: the headline already says both numbers, so there is no second sentence.
    expect(flat?.change).toBe("")
    expect(flat?.headline).toBe(
      "In 2025 a typical home in Wales cost 6.0 years of typical pay. In 2010 it was 5.8.",
    )
    expect(flat?.peak).toBe("The highest year ONS has for Wales is 2007, at 6.6 years of pay.")

    for (const answer of [up, down, flat]) {
      expect(JSON.stringify(answer)).not.toMatch(/better|worse|blame|should/i)
    }
  })

  it("compares 2025 with itself without inventing a change", () => {
    const answer = buildAnswer(ENGLAND, 2025)
    expect(answer?.movement).toBe("same-year")
    expect(answer?.change).toBe("")
    expect(answer?.peak).toBe("The highest year ONS has for England is 2021, at 9.1 years of pay.")
  })

  it("says a missing year, with the nearest year ONS has", () => {
    expect(buildAnswer(council("Gateshead"), 1997)?.missing).toBe(
      "ONS has no figure for Gateshead in 1997. The first is 2003, at 4.2 years of pay.",
    )
    expect(buildAnswer(council("Gateshead"), 1997)?.then).toBeNull()
    const westDevon = buildAnswer(council("West Devon"), 2003)?.missing
    expect(westDevon).toMatch(
      /^ONS has no figure for West Devon in 2003\. The nearest are 2002, at /,
    )
  })

  it("uses the latest year it has for a place with no figure for 2025", () => {
    const scilly = buildAnswer(council("Isles of Scilly"), 1998)
    expect(scilly?.now.year).toBe(2019)
    expect(scilly?.cautions.join(" ")).toContain("ONS has no figure for Isles of Scilly in 2025")
    expect(scilly?.headline).toContain("In 2019 a typical home in Isles of Scilly")
  })

  it("never says the same year is both the headline and the box", () => {
    expect(buildAnswer(region("London"), 2025)?.peak).toBe(
      "The highest year ONS has for London is 2021, at 12.9 years of pay.",
    )
    // 2025 is the highest year for a place that peaks in 2025: said without the figure again.
    const risen = councils.find((place) => highestFigure(place)?.year === 2025) as Place
    expect(buildAnswer(risen, 2010)?.peak).toBe(
      `2025 is the highest year ONS has for ${plainName(risen.name)}.`,
    )
  })

  it("flags the years ONS worked out from weekly pay, and leaves provisional pay to the page", () => {
    const answer = buildAnswer(ENGLAND, 1997)
    expect(answer?.cautions).toContain(
      "ONS worked out pay for 1997 from weekly pay, so take that year with care.",
    )
    expect(answer?.cautions.join(" ")).not.toContain("provisional")
    expect(buildAnswer(ENGLAND, 2003)?.cautions.join(" ")).not.toContain("weekly")
  })

  it("rounds half up and speaks the guess in halves", () => {
    expect(tenths(7.55)).toBe("7.6")
    expect(tenths(3.54)).toBe("3.5")
    expect(spokenGuess(7.5)).toBe("7 and a half years of pay")
    expect(spokenGuess(7)).toBe("7 years of pay")
    expect(spokenGuess(1)).toBe("1 year of pay")
    expect(spokenGuess(0.5)).toBe("half a year of pay")
  })

  it("drops City of and County of from a name in a sentence", () => {
    expect(plainName("Bristol, City of")).toBe("Bristol")
    expect(plainName("Herefordshire, County of")).toBe("Herefordshire")
    expect(plainName("Bournemouth, Christchurch and Poole")).toBe(
      "Bournemouth, Christchurch and Poole",
    )
    expect(plainName("Yorkshire and The Humber")).toBe("Yorkshire and the Humber")
  })
})

describe("the address", () => {
  it("takes a place and a year ONS covers", () => {
    expect(parseAddress({ place: "E12000007", year: "2003" })).toEqual({
      placeCode: "E12000007",
      year: 2003,
    })
    expect(parseAddress({ place: "E06000001", year: "2025" })).toEqual({
      placeCode: "E06000001",
      year: 2025,
    })
  })

  it("ignores anything else, each part on its own", () => {
    expect(parseAddress({ place: "banana", year: "1850" })).toEqual({ placeCode: null, year: null })
    expect(parseAddress({ place: "<script>", year: "2003.5" })).toEqual({
      placeCode: null,
      year: null,
    })
    expect(parseAddress({ place: "E12000007", year: "1996" })).toEqual({
      placeCode: "E12000007",
      year: null,
    })
    expect(parseAddress({ place: "S12000033", year: "2003" })).toEqual({
      placeCode: null,
      year: 2003,
    })
    expect(parseAddress({ place: ["E12000007", "x"], year: ["2003"] })).toEqual({
      placeCode: "E12000007",
      year: 2003,
    })
    expect(parseAddress({})).toEqual({ placeCode: null, year: null })
  })

  it("knows a council code from a region code", () => {
    expect(isCouncilCode("E06000001")).toBe(true)
    expect(isCouncilCode("W06000024")).toBe(true)
    expect(isCouncilCode("E12000007")).toBe(false)
  })
})

describe("council search", () => {
  it("finds by the start of the name, then by any word, ignoring case and punctuation", () => {
    expect(findCouncils(councils, "hartle")[0].name).toBe("Hartlepool")
    expect(findCouncils(councils, "BRISTOL").map((place) => place.name)).toContain(
      "Bristol, City of",
    )
    expect(findCouncils(councils, "city of london").map((place) => place.name)).toContain(
      "City of London",
    )
    const names = findCouncils(councils, "upon").map((place) => place.name)
    expect(names.length).toBeGreaterThan(3)
    expect(findCouncils(councils, "kensington")[0].name).toBe("Kensington and Chelsea")
  })

  it("returns nothing for nothing, and never more than asked", () => {
    expect(findCouncils(councils, "   ")).toEqual([])
    expect(findCouncils(councils, "zzzz")).toEqual([])
    expect(findCouncils(councils, "a", 5)).toHaveLength(5)
  })
})
