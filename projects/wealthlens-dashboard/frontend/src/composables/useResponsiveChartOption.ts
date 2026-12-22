import { onMounted, onUnmounted, ref } from "vue"
import { NARROW_MAX_WIDTH, narrowChartOption } from "@/utils/chartNarrow"

/**
 * Reactive viewport width, updated on resize and rotation. The initial value is
 * read synchronously so a phone gets the narrow layout on the first paint.
 */
export function useViewportWidth() {
  const width = ref(typeof window === "undefined" ? 1024 : window.innerWidth)
  function update() {
    width.value = window.innerWidth
  }
  onMounted(() => {
    update()
    window.addEventListener("resize", update)
    window.addEventListener("orientationchange", update)
  })
  onUnmounted(() => {
    window.removeEventListener("resize", update)
    window.removeEventListener("orientationchange", update)
  })
  return width
}

/**
 * Returns `responsive(option)`: the option itself on wide screens, a narrow-laid-out
 * copy at or below `NARROW_MAX_WIDTH`. Call it in the template
 * (`:option="responsive(option)"`) so the layout re-runs when the width changes.
 * Results are cached per option object and width, so a re-render does not hand
 * ECharts a fresh object for nothing.
 */
export function useResponsiveChartOption(defaults: { keepTitle?: boolean } = {}) {
  const width = useViewportWidth()
  const cache = new WeakMap<object, { width: number; result: object }>()

  return function responsive<T extends object>(option: T): T {
    const w = width.value
    if (w > NARROW_MAX_WIDTH) return option
    const hit = cache.get(option)
    if (hit && hit.width === w) return hit.result as T
    const result = narrowChartOption(option, { width: w, keepTitle: defaults.keepTitle })
    cache.set(option, { width: w, result })
    return result
  }
}
