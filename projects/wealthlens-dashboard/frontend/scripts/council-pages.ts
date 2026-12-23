/**
 * One small page and one share picture for each council on the night map, so that its link shows
 * the place and its figures in a messenger. Runs at the end of the prerender (prerender.ts).
 *
 * The pages are the live night map with one council chosen, so their meta cannot differ from what
 * the app sets. The drawing itself is left out: 318 copies of it would be most of the site. The
 * app draws it when it starts. Rendering each page from scratch would also take minutes.
 *
 * The pages stay out of the sitemap: they are one map opened on different places.
 */
import type { Page } from "@playwright/test"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { councilMeta, COUNCILS, slugOf } from "../src/utils/nightMap"
import { SITE_URL } from "../src/constants/site"
import { councilPicture } from "./council-picture"
import { containsPreviewOrigin } from "./prerender-assets"

export const NIGHT_MAP_PATH = "/tools/night-map"

/** Runs in the page: choose a council as a visitor would, and serialise the page without the map. */
async function chooseAndSerialise(code: string): Promise<string> {
  const chooser = document.querySelector<HTMLSelectElement>("#night-council")!
  chooser.value = code
  chooser.dispatchEvent(new Event("change"))
  await new Promise((resolve) => setTimeout(resolve)) // Vue updates the page and its meta first.
  const copy = document.documentElement.cloneNode(true) as HTMLElement
  copy.querySelector(".night-map")!.replaceChildren()
  for (const option of copy.querySelectorAll<HTMLOptionElement>("#night-council option"))
    if (option.value === code) option.setAttribute("selected", "")
    else option.remove()
  for (const group of copy.querySelectorAll("#night-council optgroup"))
    if (!group.childElementCount) group.remove()
  return `<!DOCTYPE html>${copy.outerHTML}`
}

/** @param page the live night map, already open, with its asset paths made portable */
export async function writeCouncilPages(page: Page, origin: string, dist: string) {
  const started = Date.now()
  const pagesDir = join(dist, NIGHT_MAP_PATH)
  const picturesDir = join(dist, "og", "night-map")
  mkdirSync(pagesDir, { recursive: true })
  mkdirSync(picturesDir, { recursive: true })

  let bytes = 0
  for (const council of COUNCILS) {
    const slug = slugOf(council)
    const html = await page.evaluate(chooseAndSerialise, council.code)
    for (const wanted of [
      `property="og:title" data-wl-meta="" content="${councilMeta(council).title}"`,
      `property="og:url" data-wl-meta="" content="${SITE_URL}${NIGHT_MAP_PATH}/${slug}"`,
      `property="og:image" data-wl-meta="" content="${SITE_URL}/og/night-map/${slug}.png"`,
    ])
      if (html.split(wanted).length !== 2) throw new Error(`${slug}: the page lacks ${wanted}`)
    if (containsPreviewOrigin(html, origin))
      throw new Error(`${slug}: the page still contains the preview origin ${origin}.`)
    const picture = await councilPicture(council)
    writeFileSync(join(pagesDir, `${slug}.html`), html, "utf-8")
    writeFileSync(join(picturesDir, `${slug}.png`), picture)
    bytes += Buffer.byteLength(html) + picture.length
  }
  return {
    pages: COUNCILS.length,
    megabytes: bytes / 1024 / 1024,
    seconds: (Date.now() - started) / 1000,
  }
}
