import { computed, ref, type Ref } from "vue"
import { isUnfinishedPounds, parsePounds } from "@/utils/parsePounds"

/**
 * One typed pound amount: its value, and whether to call it a mistake yet.
 *
 * On the way to "50,000" a reader types "50,", "50,0" and "50,00". None of them has a value, but
 * an error (which a screen reader speaks at once) would interrupt every amount typed with a comma.
 * So an amount that only lacks its last digits becomes an error when the reader leaves the field
 * or presses Enter. Anything more typing cannot repair is an error at once.
 */
export function usePoundField(
  text: Ref<string>,
  accepts: (amount: number) => boolean = () => true,
) {
  const editing = ref(false)

  const amount = computed(() => {
    const value = parsePounds(text.value)
    return value !== null && accepts(value) ? value : null
  })

  const invalid = computed(
    () =>
      text.value.length > 0 &&
      amount.value === null &&
      !(editing.value && isUnfinishedPounds(text.value)),
  )

  return {
    amount,
    invalid,
    /** For the field's focus event. An error already shown stays until the amount is repaired. */
    startEditing: () => {
      if (!invalid.value) editing.value = true
    },
    /** For the field's blur event, and for Enter. */
    stopEditing: () => {
      editing.value = false
    },
  }
}
