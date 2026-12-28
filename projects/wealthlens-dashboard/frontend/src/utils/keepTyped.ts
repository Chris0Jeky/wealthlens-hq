/**
 * Keep what a visitor typed into the baked page (ADR 0001) while the app was still loading.
 *
 * The baked page has the real text fields, and on a slow phone they stand for seconds before the
 * app replaces them with its own. Without this, an amount typed in that time vanished and the
 * keyboard closed.
 *
 * Call it just before mounting, and call what it returns just after. Only fields with an id are
 * matched, and nothing is stored.
 */
export function keepTyped(root: ParentNode = document): () => void {
  const fields = Array.from(root.querySelectorAll<HTMLInputElement>('#app input[type="text"][id]'))
  // A baked field starts with the value in its markup, so anything else was typed.
  const typed = fields.filter((field) => field.value !== field.defaultValue)
  const active = fields.find((field) => field === field.ownerDocument.activeElement)
  return () => {
    const live = (field: HTMLInputElement) => {
      const found = field.ownerDocument.getElementById(field.id)
      return found instanceof HTMLInputElement ? found : null
    }
    // Focus first, as a visitor would: the field then knows that the amount may be unfinished.
    if (active) live(active)?.focus({ preventScroll: true })
    for (const field of typed) {
      const input = live(field)
      if (!input) continue
      input.value = field.value
      input.dispatchEvent(new Event("input", { bubbles: true }))
    }
  }
}
