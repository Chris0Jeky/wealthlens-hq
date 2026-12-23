/**
 * Bring a calculator's answer to the reader. On a phone it appears below the screen, so pressing
 * "Calculate" seemed to do nothing.
 *
 * The function it returns moves focus to the answer, so a screen reader starts there and a phone's keyboard
 * closes, and scrolls to it unless its first lines are already in view.
 */
import { nextTick, type Ref } from "vue"
import { useReducedMotion } from "@/composables/useReducedMotion"

/** How much of the answer has to be in view to leave the page where it is. */
const ENOUGH = 200

/** @param result the answer's element, which needs tabindex="-1" */
export function useShowResult(result: Ref<HTMLElement | null>) {
  const { prefersReducedMotion } = useReducedMotion()

  return async function show() {
    await nextTick()
    const element = result.value
    if (!element) return
    element.focus({ preventScroll: true })
    const { top } = element.getBoundingClientRect()
    if (top >= 0 && top + ENOUGH <= window.innerHeight) return
    element.scrollIntoView({
      block: "start",
      behavior: prefersReducedMotion.value ? "auto" : "smooth",
    })
  }
}
