import { afterEach, describe, expect, it, vi } from "vitest"
import { keepTyped } from "../keepTyped"

const page = (fields: string) => (document.body.innerHTML = `<div id="app">${fields}</div>`)
const field = (id: string) => document.getElementById(id) as HTMLInputElement

afterEach(() => (document.body.innerHTML = ""))

describe("keepTyped", () => {
  it("puts typed text and the focus back into the fields that replace the baked ones", () => {
    const fields = '<input type="text" id="a"><input type="text" id="b" value="baked">'
    page(fields)
    field("a").value = "150,"
    field("a").focus()
    const restore = keepTyped()
    page(fields)
    const heard: string[] = []
    const app = document.getElementById("app")!
    app.addEventListener("focusin", (e) => heard.push(`focus ${(e.target as HTMLElement).id}`))
    app.addEventListener("input", (e) =>
      heard.push(`input ${(e.target as HTMLInputElement).value}`),
    )
    restore()
    expect(field("a").value).toBe("150,")
    expect(field("b").value).toBe("baked")
    expect(document.activeElement).toBe(field("a"))
    expect(heard).toEqual(["focus a", "input 150,"])
  })

  it("does nothing when nothing was typed, or when the field is gone", () => {
    page('<input type="text" id="a">')
    const untouched = keepTyped()
    const focus = vi.spyOn(HTMLElement.prototype, "focus")
    untouched()
    expect(focus).not.toHaveBeenCalled()
    field("a").value = "5"
    const restore = keepTyped()
    page('<select id="a"></select>')
    expect(restore).not.toThrow()
    focus.mockRestore()
  })
})
