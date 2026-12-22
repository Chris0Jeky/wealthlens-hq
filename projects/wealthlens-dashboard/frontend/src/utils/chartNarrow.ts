/**
 * Narrow-screen layout for ECharts options.
 *
 * Charts are drawn on a canvas, so CSS cannot fix a title that is wider than the
 * phone or an axis name that sits on top of the tick labels. `narrowChartOption`
 * takes the option a chart built for desktop and returns a copy laid out for a
 * small viewport. It never touches data, series values, captions or formatters:
 * only title, grid, legend, axis names/labels, tooltip and font sizes.
 */

/** Viewports at or below this width (CSS px) get the narrow layout. */
export const NARROW_MAX_WIDTH = 640
/** Smallest text drawn inside a chart on a narrow screen. */
export const NARROW_MIN_FONT = 12

type Obj = Record<string, unknown>

export interface NarrowOptions {
  /** Viewport width in CSS px, used to size wrapped text. */
  width: number
  /** Keep (and wrap) the in-canvas title. Use it when one page shows several charts. */
  keepTitle?: boolean
}

function isPlainObject(v: unknown): v is Obj {
  return v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype
}

/** Copy `v`, raising every numeric fontSize below the floor. Data arrays are shared, not copied. */
function clampFonts(v: unknown): unknown {
  if (Array.isArray(v)) {
    const first = v[0]
    if (v.length > 0 && (first === null || typeof first !== "object" || Array.isArray(first))) {
      return v
    }
    return v.map(clampFonts)
  }
  if (!isPlainObject(v)) return v
  const out: Obj = {}
  for (const [k, val] of Object.entries(v)) {
    out[k] =
      k === "fontSize" && typeof val === "number" ? Math.max(val, NARROW_MIN_FONT) : clampFonts(val)
  }
  return out
}

/** Canvas width available inside page gutters and card padding. */
const canvasWidth = (viewport: number) => Math.max(160, viewport - 58)

/** Break a long axis name at spaces so each line fits the canvas (12px text is about 6.6px a character). */
export function wrapAxisName(name: string, viewport: number): string {
  const maxChars = Math.max(12, Math.floor((canvasWidth(viewport) - 50) / 6.6))
  const lines: string[] = []
  let line = ""
  for (const word of name.split(" ")) {
    if (line && (line + " " + word).length > maxChars) {
      lines.push(line)
      line = word
    } else {
      line = line ? line + " " + word : word
    }
  }
  if (line) lines.push(line)
  return lines.join("\n")
}

function asList(v: unknown): Obj[] {
  if (Array.isArray(v)) return v.filter(isPlainObject)
  return isPlainObject(v) ? [v] : []
}

function mapAxes(v: unknown, fn: (axis: Obj) => Obj): unknown {
  if (Array.isArray(v)) return v.map((a) => (isPlainObject(a) ? fn(a) : a))
  return isPlainObject(v) ? fn(v) : v
}

/** Estimate how many rows a wrapping bottom legend needs. */
function legendRows(legend: Obj, option: Obj, width: number): number {
  if (legend.type === "scroll") return 1
  let names: string[] = []
  if (Array.isArray(legend.data)) {
    names = legend.data.map((d) => (typeof d === "string" ? d : String((d as Obj)?.name ?? "")))
  } else if (Array.isArray(option.series)) {
    names = (option.series as Obj[]).map((s) => String(s?.name ?? "")).filter(Boolean)
  }
  const perItem = names.map((n) => n.length * 7 + 48)
  const usable = Math.max(120, width - 40)
  let rows = 1
  let used = 0
  for (const w of perItem) {
    if (used > 0 && used + w > usable) {
      rows += 1
      used = 0
    }
    used += w
  }
  return rows
}

/** Number of value-axis names that move to the top (a second one is staggered one row up). */
function valueYNames(yAxis: unknown): number {
  return asList(yAxis).filter((a) => a.name && a.type !== "category").length
}

/** True when any series draws a reference line whose label sits above the plot. */
function hasMarkLine(series: unknown): boolean {
  return asList(series).some((s) => s.markLine !== undefined)
}

interface AxisContext {
  narrow: boolean
  width: number
  textWidth: number
}

/**
 * Move axis names out of the way of tick labels. ECharts places a name a fixed
 * gap from the axis line and ignores how wide the tick labels are, so the
 * default middle-of-axis name sits on top of them at any width.
 */
function applyAxisNames(out: Obj, src: Obj, ctx: AxisContext): void {
  if (src.xAxis !== undefined) {
    out.xAxis = mapAxes(out.xAxis, (a) => {
      if (!a.name) return a
      if (a.type === "value" || a.type === "log") {
        if (!ctx.narrow) return a
        return {
          ...a,
          name: wrapAxisName(String(a.name), ctx.width),
          nameLocation: "middle",
          nameGap: 28,
          nameTextStyle: {
            ...(isPlainObject(a.nameTextStyle) ? a.nameTextStyle : {}),
            // The name centres on the plot, which sits right of the tick labels,
            // so a long name would run off the canvas: pull it left.
            padding: [0, 40, 0, 0],
          },
        }
      }
      // Category/time axes: the ticks (years, dates, bands) say what they are,
      // and the accessible data table names the column.
      const { name: _name, nameGap: _gap, nameLocation: _loc, ...rest } = a
      void _name
      void _gap
      void _loc
      return rest
    })
  }
  if (src.yAxis !== undefined) {
    out.yAxis = mapAxes(out.yAxis, (a) => {
      if (!a.name) return a
      if (a.type === "category") {
        const { name: _name, nameGap: _gap, nameLocation: _loc, ...rest } = a
        void _name
        void _gap
        void _loc
        return rest
      }
      const right = a.position === "right"
      return {
        ...a,
        nameLocation: "end",
        nameGap: 12,
        nameRotate: 0,
        nameTextStyle: {
          ...(isPlainObject(a.nameTextStyle) ? a.nameTextStyle : {}),
          align: right ? "right" : "left",
          // With two value axes both names would share one row: lift the right one.
          ...(ctx.narrow && right && valueYNames(src.yAxis) > 1 ? { padding: [0, 0, 20, 0] } : {}),
        },
      }
    })
    // Long category labels (regions) must not squeeze the plot to nothing.
    if (ctx.narrow)
      out.yAxis = mapAxes(out.yAxis, (a) =>
        a.type === "category"
          ? {
              ...a,
              axisLabel: {
                ...(isPlainObject(a.axisLabel) ? a.axisLabel : {}),
                width: Math.round(ctx.width * 0.3),
                overflow: "truncate",
              },
            }
          : a,
      )
  }
}

/**
 * Desktop counterpart of `narrowChartOption`: only the axis-name fix, nothing else
 * moves. Returns a copy.
 */
export function wideChartOption<T extends object>(option: T): T {
  const out: Obj = { ...(option as Obj) }
  applyAxisNames(out, option as Obj, { narrow: false, width: 1024, textWidth: 960 })
  // Same legend keys as the narrow layout, so a breakpoint change is a plain merge
  // for vue-echarts (a key that disappears makes it replace the legend, which
  // forgets which series the visitor hid).
  if (asList((option as Obj).legend).length > 0) {
    out.legend = mapAxes(out.legend, (l) => ({
      ...l,
      itemGap: l.itemGap ?? 10,
      itemWidth: l.itemWidth ?? 25,
      ...(l.type === "scroll" ? {} : { width: l.width ?? "auto" }),
    }))
  }
  return out as T
}

export function narrowChartOption<T extends object>(option: T, opts: NarrowOptions): T {
  const src = option as Obj
  const out: Obj = { ...(clampFonts(src) as Obj) }
  // Page gutters plus card padding leave roughly the viewport minus 58 px for the canvas.
  const textWidth = Math.max(160, opts.width - 64)

  // Title: the page already has a heading, so drop it unless told to keep it.
  const titleList = asList(src.title)
  const hadTitle = titleList.some((t) => t.text || t.subtext)
  let keptTitle = false
  if (hadTitle) {
    if (opts.keepTitle) {
      keptTitle = true
      out.title = mapAxes(out.title, (t) => ({
        ...t,
        left: "center",
        textStyle: {
          ...(isPlainObject(t.textStyle) ? t.textStyle : {}),
          fontSize: 14,
          width: textWidth,
          overflow: "break",
        },
        subtextStyle: {
          ...(isPlainObject(t.subtextStyle) ? t.subtextStyle : {}),
          fontSize: NARROW_MIN_FONT,
          width: textWidth,
          overflow: "break",
        },
      }))
    } else {
      out.title = mapAxes(out.title, (t) => ({ ...t, show: false }))
    }
  }

  applyAxisNames(out, src, { narrow: true, width: opts.width, textWidth })

  // Grid: derive margins from what is drawn instead of desktop percentages.
  if (isPlainObject(src.grid)) {
    const legend = asList(src.legend)[0]
    const legendAtBottom = legend && legend.show !== false && legend.top === undefined
    const xValue = asList(src.xAxis).filter((a) => a.type === "value" || a.type === "log")
    const xValueName = xValue.some((a) => a.name)
    const xNameLines = Math.max(
      1,
      ...xValue
        .filter((a) => a.name)
        .map((a) => wrapAxisName(String(a.name), opts.width).split("\n").length),
    )
    const names = valueYNames(src.yAxis)
    const top =
      (keptTitle ? 70 : 16) +
      (names > 0 ? 26 + (names > 1 ? 20 : 0) : 0) +
      (hasMarkLine(src.series) ? 16 : 0)
    const bottom =
      (legendAtBottom ? 12 + legendRows(legend, src, opts.width) * 24 : 12) +
      (xValueName ? 36 + xNameLines * 16 : 0)
    out.grid = {
      ...(out.grid as Obj),
      left: 4,
      right: xValue.length > 0 ? 24 : 12,
      top,
      bottom,
      containLabel: true,
    }
  }

  // Legend: keep every entry on screen.
  if (asList(src.legend).length > 0) {
    out.legend = mapAxes(out.legend, (l) => ({
      ...l,
      itemGap: 10,
      itemWidth: 18,
      ...(l.type === "scroll" ? {} : { width: Math.max(120, canvasWidth(opts.width) - 12) }),
    }))
  }

  // Tooltip: stay inside the canvas and wrap long lines.
  if (isPlainObject(src.tooltip)) {
    const t = out.tooltip as Obj
    out.tooltip = {
      ...t,
      confine: true,
      extraCssText: `${typeof t.extraCssText === "string" ? t.extraCssText + ";" : ""}max-width:${Math.max(
        200,
        opts.width - 32,
      )}px;white-space:normal;`,
    }
  }

  return out as T
}
