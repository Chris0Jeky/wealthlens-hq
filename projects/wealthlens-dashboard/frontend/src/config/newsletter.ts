/**
 * The Buttondown list that newsletter sign-ups go to, or null when there is none.
 *
 * Off by default. The site shows no sign-up form and asks for no address until
 * VITE_BUTTONDOWN_NEWSLETTER_ID names a list that exists. There is no fallback
 * name on purpose: the form used to fall back to a list nobody had created, so
 * every address typed into it was refused and lost (tasks/ACTION-REQUIRED.md, item 11).
 */
export function newsletterListId(): string | null {
  return import.meta.env.VITE_BUTTONDOWN_NEWSLETTER_ID?.trim() || null
}
