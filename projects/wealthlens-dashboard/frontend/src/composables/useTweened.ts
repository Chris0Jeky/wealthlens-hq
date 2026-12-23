import { onScopeDispose, ref, watch, type Ref } from "vue"

/**
 * A number that glides to its target instead of jumping, for a drawing that grows.
 *
 * The target is read through `target`; `instant` is read every time it changes, so a user
 * who asks for reduced motion (or a drag that must follow the finger) sees the final value
 * at once. The glide always ends exactly on the target, within `duration` milliseconds.
 */
export function useTweened(
  target: () => number,
  instant: () => boolean,
  duration = 900,
): Readonly<Ref<number>> {
  const shown = ref(target())
  let frame = 0

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }

  watch(target, (to) => {
    stop()
    const from = shown.value
    if (instant() || from === to || typeof requestAnimationFrame !== "function") {
      shown.value = to
      return
    }
    // Time runs from the first frame, so only the frames' own clock is ever compared.
    let began = -1
    const step = (now: number) => {
      if (began < 0) began = now
      const done = Math.min(1, (now - began) / duration)
      // Ease out: fast at first, settling onto the figure.
      shown.value = from + (to - from) * (1 - (1 - done) ** 3)
      frame = done < 1 ? requestAnimationFrame(step) : 0
    }
    frame = requestAnimationFrame(step)
  })

  onScopeDispose(stop)
  return shown
}
