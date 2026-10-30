"use client"

import { animate, eases, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { DotsHorizontalIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatCurrencyParts, formatDay, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

type GlobalDefiPoint = {
  /** The day, as an ISO date ("2025-06-01"). */
  date: string
  /** The market's size that day, in the card's currency. */
  value: number
}

/** The figures of the sentence over the grid, ready to place: bold, and counting up as the card comes in. */
type GlobalDefiDescriptionParts = {
  /** The current size in words ("$13.92 BILLION"). */
  value: React.ReactNode
  /** The compound annual growth ("CAGR OF 46%"). */
  growth: React.ReactNode
  /** The years the data covers ("2023-2030"). */
  period: React.ReactNode
  /** The numbers behind them: the first point's value, the growth in percent a year, the first and the last year. */
  current: number
  cagr: number
  from: number
  to: number
}

type GlobalDefiChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /**
   * The market's size over time (sorted by date for you): the first point is its current size, the last one the
   * forecast's end. The grid runs over whole years, from January of the first point's year to December of the last
   * one's. A column holding a point lights its top cell; the columns between two points follow the straight line from
   * one to the next, and the columns before the first point or after the last one show that point.
   */
  data?: GlobalDefiPoint[]
  /** The sentence over the grid, built from the figures (Figma's by default). */
  description?: (parts: GlobalDefiDescriptionParts) => React.ReactNode
  /** The grid's rows (30 in Figma). The columns fill the width: 12px cells, 3px apart. */
  rows?: number
  /** The amount one cell stands for; by default the largest value fills all but the top two rows. */
  cellValue?: number
  /** The selected column, as a date in it (ISO), or null for none. */
  selected?: string | null
  defaultSelected?: string | null
  onSelectedChange?: (date: string | null, value: number | null) => void
  /** A column's date in the tooltip ("Apr 2023" by default). */
  formatDate?: (date: string) => string
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

/** A point of the data with its time and its place on the year axis (every calendar year one unit long). */
type Point = GlobalDefiPoint & { time: number; position: number }

type Column = {
  /** The left edge of its cells. */
  x: number
  /** How many cells it lights, from the bottom. */
  cells: number
  value: number
  /**
   * The point it shows (an index into the sorted points): the one in its slice of the axis (nearest the middle), or the
   * first or last point for a column before or after the data. Null between two points, where it reads the line.
   */
  point: number | null
  /** Whether that point falls in the column's slice: its top cell is the point's. */
  holds: boolean
  /** The date it is selected by: the point it holds, or the middle of its slice. */
  date: string
}

type Grid = {
  columns: Column[]
  /** The x where the year axis starts (half a gap left of the first cell) and its width. */
  start: number
  span: number
  firstYear: number
  years: number
  /** The amount one cell stands for. */
  step: number
}

// Figma geometry ("Global DeFi Chart" 1473:84930)
const CELL = 12
const GAP = 3
const PITCH = CELL + GAP
const RADIUS = 3
const ROWS = 30
const HEADROOM = 2 // the tallest column stops two cells under the top
const PLOT_WIDTH = 660 // 44 columns; the cells start 1.5px in
const LABEL_WIDTH = 32 // about how wide a year label is…
const LABEL_SPACE = 8 // …and the least space between two of them
const TIP_GAP = 8 // between the active column's top cell and the tooltip
const TIP_PADDING_X = 24 // the tooltip's 8px left and 16px right padding
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const LIGHT_AT = 350
const LIGHT = 280
const COLUMN_STAGGER = 24
const CELL_STAGGER = 14
const MORPH_STAGGER = 14
const POP_UP = 160 // an estimate's cell swells to 145% as it lights…
const POP_DOWN = 420 // …and settles back with a little overshoot
const RING = "focus-visible:ring-primary-yellow-500/40" // the card's focus rings are yellow, like its cells
// Figma: Background/Disable with a 2px padding, 16px corners, a 1px #ebebeb ring and a soft drop shadow (the same
// card as Cumulative Assets and Liabilities and Asset Allocation)
const CARD = "gap-0 rounded-2xl bg-surface-disable p-0.5 shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_var(--border-soft)]"

// The cells' colours by state; the active column's lit cells deepen and its empty ones turn into a cursor.
const FILLS = {
  empty: "fill-surface-disable",
  cursor: "fill-surface-soft",
  lit: "fill-primary-yellow-100",
  activeLit: "fill-primary-yellow-300",
  top: "fill-primary-yellow-500",
} as const
const VARIABLES: Record<keyof typeof FILLS, string> = {
  empty: "--surface-disable",
  cursor: "--surface-soft",
  lit: "--primary-yellow-100",
  activeLit: "--primary-yellow-300",
  top: "--primary-yellow-500",
}

const DAY = 86_400_000
const YEAR = 365.25 * DAY

const timeOf = (date: string) => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date)
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10)
const yearOf = (time: number) => new Date(time).getUTCFullYear()
const round = (n: number) => Math.round(n * 1000) / 1000

/** The year as a number in which every calendar year is one unit long (2026-07-07 → 2026.512), so years are as wide on the axis. */
function yearPosition(time: number) {
  const year = yearOf(time)
  const start = Date.UTC(year, 0, 1)
  return year + (time - start) / (Date.UTC(year + 1, 0, 1) - start)
}

/** The time at a place on the year axis (the inverse of yearPosition). */
function timeAtPosition(position: number) {
  const year = Math.floor(position)
  const start = Date.UTC(year, 0, 1)
  return start + (position - year) * (Date.UTC(year + 1, 0, 1) - start)
}

// The Figma grid: eleven estimates of the market's size from April 2023 to December 2030 ($13.92 billion growing 46% a
// year), each lighting the top cell of its column, read off the drawn columns: with the largest value filling 28 of the
// 30 rows ($9.05 billion a cell), they light every column as tall as drawn.
const B = 1_000_000_000
const sampleGlobalDefiData: GlobalDefiPoint[] = [
  { date: "2023-04-01", value: 13.92 * B },
  { date: "2024-03-01", value: 23.4 * B },
  { date: "2024-12-01", value: 32.6 * B },
  { date: "2025-06-01", value: 41.7 * B },
  { date: "2025-10-01", value: 50.8 * B },
  { date: "2027-04-01", value: 86.5 * B },
  { date: "2028-05-01", value: 123.4 * B },
  { date: "2029-04-01", value: 168.2 * B },
  { date: "2030-03-01", value: 213.9 * B },
  { date: "2030-05-01", value: 222.4 * B },
  { date: "2030-12-01", value: 253.52 * B },
]

function sortPoints(data: GlobalDefiPoint[]): Point[] {
  return data
    .map((point) => ({ ...point, time: timeOf(point.date) }))
    .filter((point) => Number.isFinite(point.time) && Number.isFinite(point.value))
    .sort((a, b) => a.time - b.time)
    .map((point) => ({ ...point, position: yearPosition(point.time) }))
}

/**
 * The grid at a width: as many 12px columns as fit (3px apart, centred), each an equal slice of the years from the
 * first point's to the last one's, and how many cells each one lights.
 */
function layoutGrid(points: Point[], width: number, rows: number, cellValue: number | undefined): Grid {
  const n = Math.max(1, Math.floor((width + GAP) / PITCH))
  const start = (width - n * PITCH) / 2
  const span = n * PITCH
  const firstYear = points.length ? yearOf(points[0].time) : new Date().getUTCFullYear()
  const years = points.length ? yearOf(points[points.length - 1].time) - firstYear + 1 : 1
  const largest = Math.max(0, ...points.map((p) => p.value))
  const step = cellValue && cellValue > 0 ? cellValue : largest > 0 ? largest / Math.max(1, rows - HEADROOM) : 1
  const slice = years / n
  const columns = Array.from({ length: n }, (_, j): Column => {
    const from = firstYear + j * slice
    const to = from + slice
    const middle = from + slice / 2
    const x = round(start + GAP / 2 + j * PITCH)
    if (!points.length) return { x, cells: 0, value: 0, point: null, holds: false, date: isoDay(timeAtPosition(middle)) }
    let point: number | null = null
    points.forEach((p, i) => {
      if (p.position < from || (p.position >= to && j < n - 1)) return
      if (point === null || Math.abs(p.position - middle) <= Math.abs(points[point].position - middle)) point = i
    })
    let value: number
    let holds = point !== null
    if (point !== null) value = points[point].value
    else if (middle <= points[0].position) {
      point = 0
      value = points[0].value
    } else if (middle >= points[points.length - 1].position) {
      point = points.length - 1
      value = points[point].value
    } else {
      const next = points.findIndex((p) => p.position > middle)
      const a = points[next - 1]
      const b = points[next]
      value = a.value + ((b.value - a.value) * (middle - a.position)) / (b.position - a.position || 1)
      holds = false
    }
    const cells = value > 0 ? Math.min(rows, Math.max(1, Math.round(value / step))) : 0
    const held = point as number | null
    return { x, cells, value, point: held, holds, date: holds && held !== null ? points[held].date : isoDay(timeAtPosition(middle)) }
  })
  return { columns, start, span, firstYear, years, step }
}

/** The column whose slice holds a date. */
function columnAt(grid: Grid, date: string) {
  const time = timeOf(date)
  if (!Number.isFinite(time) || !grid.columns.length) return null
  const n = grid.columns.length
  const exact = grid.columns.findIndex((column) => column.holds && column.date === date)
  if (exact >= 0) return exact
  return Math.min(n - 1, Math.max(0, Math.floor(((yearPosition(time) - grid.firstYear) / grid.years) * n)))
}

/** The compound annual growth in percent from the first point to the last, over the time between them. */
function growthRate(points: Point[]) {
  if (points.length < 2) return 0
  const first = points[0]
  const last = points[points.length - 1]
  const years = (last.time - first.time) / YEAR
  if (!(years > 0) || !(first.value > 0) || !(last.value > 0)) return 0
  return ((last.value / first.value) ** (1 / years) - 1) * 100
}

const NUMERIC = new Set(["integer", "group", "decimal", "fraction", "minusSign"])
const wordFormats = new Map<string, { long: Intl.NumberFormat; fixed: Intl.NumberFormat }>()

/**
 * "$13.92 BILLION": `value` in words, in the unit of `unit` (the figure it counts towards, so a count keeps its word),
 * with two decimals and in capitals, like the sentence around it.
 */
function amountInWords(value: number, unit: number, locale: string, currency: string) {
  let formats = wordFormats.get(locale)
  if (!formats) {
    formats = {
      long: new Intl.NumberFormat(locale, { notation: "compact", compactDisplay: "long", minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      fixed: new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    }
    wordFormats.set(locale, formats)
  }
  const parts = formats.long.formatToParts(unit)
  const shown = Number(
    parts
      .filter((part) => NUMERIC.has(part.type))
      .map((part) => (part.type === "decimal" ? "." : part.type === "group" ? "" : part.type === "minusSign" ? "-" : part.value))
      .join(""),
  )
  const scale = shown && unit ? 10 ** Math.round(Math.log10(Math.abs(unit / shown))) : 1
  let placed = false
  const text = parts.map((part) => (NUMERIC.has(part.type) ? (placed ? "" : ((placed = true), formats.fixed.format(value / scale))) : part.value)).join("")
  const { symbol, symbolFirst } = formatCurrencyParts(0, { locale, currency })
  return (symbolFirst ? `${symbol}${text}` : `${text} ${symbol}`).toLocaleUpperCase(locale)
}

const defaultDescription = ({ value, growth, period }: GlobalDefiDescriptionParts) => (
  <>
    THE GLOBAL DeFi MARKET IS CURRENTLY VALUED AT {value}, AND IS EXPECTED TO GROW AT A {growth} BETWEEN {period}.
  </>
)

/**
 * A figure in the sentence, Description/02 Semibold in Text/Loud. It keeps at least the width of its final text (measured
 * on an invisible copy), so the line doesn't rewrap while the figure counts.
 */
function Figure({ text, countRef }: { text: string; countRef?: React.Ref<HTMLSpanElement> }) {
  const [sizerRef, size] = useChartSize<HTMLSpanElement>({ width: 0, height: 0 })
  return (
    <strong className="typo-description-02-semibold relative inline-block leading-5 whitespace-nowrap text-fg-loud" style={size.width ? { minWidth: Math.ceil(size.width) } : undefined}>
      <span ref={countRef}>{text}</span>
      <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0">
        {text}
      </span>
    </strong>
  )
}

/**
 * "Global DeFi Chart" from the Keitoto library: the market's size over the years as a grid of 12px cells. A sentence
 * gives its current size, its compound annual growth and the years covered; under it, each column lights as many
 * yellow cells as the market is large at its date, the estimates the data holds lit at the top of their columns.
 * Hover, drag or the arrow keys scrub the columns (a click keeps one): the column deepens, the cells over it turn into a
 * cursor and a dark tooltip gives its date and size. Animated with anime.js: the grid fades in, the cells light up
 * column after column from the bottom while the figures count, the estimates pop and the years rise in; new data
 * relights the cells that change.
 */
function GlobalDefiChart({
  title = "Global DeFi",
  data = sampleGlobalDefiData,
  description = defaultDescription,
  rows: rowsProp = ROWS,
  cellValue,
  selected: selectedProp,
  defaultSelected = null,
  onSelectedChange,
  formatDate,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: GlobalDefiChartProps) {
  const rows = Math.max(1, Math.round(rowsProp))
  const plotHeight = rows * PITCH - GAP
  const points = React.useMemo(() => sortPoints(data), [data])
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: plotHeight })
  const width = plot.width || PLOT_WIDTH
  const grid = React.useMemo(() => layoutGrid(points, width, rows, cellValue), [points, width, rows, cellValue])
  const { columns } = grid
  const n = columns.length
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const gridKey = columns.map((column) => `${column.cells}${column.holds ? "*" : ""}`).join(",")

  const [selectedValue, setSelectedValue] = useControllableState<string | null>({ value: selectedProp, defaultValue: defaultSelected, onChange: undefined })
  const [hovered, setHovered] = React.useState<number | null>(null)
  const [focused, setFocused] = React.useState(false)
  const selected = selectedValue !== null ? columnAt(grid, selectedValue) : null
  // focusing the grid with nothing selected shows the latest column
  const active = hovered ?? selected ?? (focused && n ? n - 1 : null)
  const activeColumn = active !== null ? columns[active] : undefined

  const select = (index: number | null) => {
    const column = index !== null ? columns[index] : undefined
    const date = column ? column.date : null
    setSelectedValue(date)
    onSelectedChange?.(date, column ? column.value : null)
  }

  const current = points[0]?.value ?? 0
  const cagr = growthRate(points)
  const from = points.length ? yearOf(points[0].time) : grid.firstYear
  const to = points.length ? yearOf(points[points.length - 1].time) : grid.firstYear
  const words = React.useCallback((value: number) => amountInWords(value, current, locale, currency), [current, locale, currency])
  const percent = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])
  const money = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale, currency])
  const dateText = (date: string) => (formatDate ? formatDate(date) : formatDay(date, { month: "short", year: "numeric" }, locale))
  const columnDate = (column: Column) => (column.point !== null && points[column.point] ? points[column.point].date : column.date)

  const valueRef = React.useRef<HTMLSpanElement>(null)
  const cagrRef = React.useRef<HTMLSpanElement>(null)
  const parts: GlobalDefiDescriptionParts = {
    value: <Figure text={words(current)} countRef={valueRef} />,
    growth: (
      <strong className="typo-description-02-semibold leading-5 text-fg-loud">
        CAGR OF <Figure text={percent(cagr)} countRef={cagrRef} />
      </strong>
    ),
    period: <Figure text={from === to ? `${from}` : `${from}-${to}`} />,
    current,
    cagr,
    from,
    to,
  }

  const tooltip = activeColumn ? { date: dateText(columnDate(activeColumn)), value: money(activeColumn.value) } : undefined

  // The tooltip is centred over the active column, its bottom 8px above the column's top cell; a column too tall for
  // that has it beside its top cell. Its size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 60, height: 36 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const topY = activeColumn ? (rows - activeColumn.cells) * PITCH : plotHeight
  const centre = activeColumn ? activeColumn.x + CELL / 2 : 0
  const above = topY - TIP_GAP - tipHeight >= 0
  const besideLeft = centre > width / 2
  const tipLeft = Math.round(
    above
      ? Math.min(Math.max(centre - tipWidth / 2, 0), Math.max(0, width - tipWidth))
      : besideLeft
        ? centre - CELL / 2 - TIP_GAP - tipWidth
        : centre + CELL / 2 + TIP_GAP,
  )
  const tipTop = Math.round(above ? topY - TIP_GAP - tipHeight : Math.min(Math.max(topY + CELL / 2 - tipHeight / 2, 0), Math.max(0, plotHeight - tipHeight)))

  // The year labels, centred under their years; with years narrower than a label, every second (third…) one.
  const yearWidth = grid.span / grid.years
  const every = Math.max(1, Math.ceil((LABEL_WIDTH + LABEL_SPACE) / Math.max(1, yearWidth)))
  const labels = Array.from({ length: grid.years }, (_, k) => ({ year: grid.firstYear + k, x: round(grid.start + (k + 0.5) * yearWidth) })).filter((_, k) => k % every === 0)

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const gridRef = React.useRef<SVGSVGElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  // what the entrance's callbacks need at play time (the data may change before the card scrolls into view)
  const latest = React.useRef({ current, cagr, words, percent })
  useIsomorphicLayoutEffect(() => {
    latest.current = { current, cagr, words, percent }
  })

  // New figures count from the previous ones.
  useCountUp(valueRef, current, words, { duration: 900 })
  useCountUp(cagrRef, cagr, percent, { duration: 900 })
  useCountUp(tipValueRef, activeColumn?.value ?? 0, money, { duration: 400 })

  // Entrance, once the card is in view: the title and the sentence come in while its figures count up, the grid fades in
  // and its cells light up column after column from the bottom, each estimate's cell popping as it lights, and the
  // years rise in under it. The cells are painted from the entrance's progress on every frame (and again when the grid
  // changes, e.g. the card's first measured width), so cells that join or leave the grid meanwhile light up in step.
  const repaint = React.useRef<(() => void) | null>(null)
  useChartEntrance(root, (timeline) => {
    const svg = gridRef.current
    // no hover transitions while the cells light up: a transition would trail every frame
    svg?.removeAttribute("data-entered")
    const colors = { empty: parseColor(color(root.current, "empty")), lit: parseColor(color(root.current, "lit")), top: parseColor(color(root.current, "top")) }
    const counter = { t: 0 }
    const count = () => {
      const { current: value, cagr: rate, words: toWords, percent: toPercent } = latest.current
      if (valueRef.current) valueRef.current.textContent = toWords(value * counter.t)
      if (cagrRef.current) cagrRef.current.textContent = toPercent(rate * counter.t)
    }
    count()
    const light = { t: 0 }
    const delay = (cell: SVGElement) => Number(cell.dataset.col) * COLUMN_STAGGER + Number(cell.dataset.level) * CELL_STAGGER
    const paint = () => {
      for (const cell of Array.from(gridRef.current?.querySelectorAll<SVGRectElement>("rect") ?? [])) {
        const lit = cell.hasAttribute("data-lit")
        const point = cell.hasAttribute("data-point")
        const at = light.t - (lit ? delay(cell) : 0)
        const p = Math.min(1, Math.max(0, at / LIGHT))
        if (!lit || p >= 1) cell.style.removeProperty("fill")
        else cell.style.fill = mixColors(colors.empty, point ? colors.top : colors.lit, eases.outQuad(p))
        // an estimate's cell swells as it lights and settles back
        const pop = at - LIGHT / 2
        const scale = !point || pop <= 0 || pop >= POP_UP + POP_DOWN ? 1 : pop < POP_UP ? 1 + 0.45 * eases.outQuad(pop / POP_UP) : 1.45 - 0.45 * popDown((pop - POP_UP) / POP_DOWN)
        if (scale === 1) cell.style.removeProperty("transform")
        else cell.style.transform = `scale(${round(scale)})`
      }
    }
    paint()
    repaint.current = paint
    const lastLit = (n - 1) * COLUMN_STAGGER + (rows - 1) * CELL_STAGGER + LIGHT / 2 + POP_UP + POP_DOWN
    timeline
      .add(all('[data-slot="global-defi-chart-title"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad" }, 0)
      .add(all('[data-slot="global-defi-chart-more"]'), { opacity: { from: 0 }, scale: { from: 0.8 }, duration: 500, ease: "outBack(1.8)", onComplete: releaseStyles("opacity", "transform") }, 80)
      .add(all('[data-slot="global-defi-chart-description"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 700, ease: "outQuad" }, 120)
      .add(counter, { t: [0, 1], duration: 1600, ease: "outExpo", onUpdate: count }, 250)
      .add(all('[data-slot="global-defi-chart-year"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(60) }, 300)
      .add(
        light,
        {
          t: [0, lastLit],
          duration: lastLit,
          ease: "linear",
          onUpdate: paint,
          onComplete: () => {
            repaint.current = null
            light.t = Infinity
            paint()
            // the cells take their hover transitions once they are lit
            gridRef.current?.setAttribute("data-entered", "")
          },
        },
        LIGHT_AT,
      )
    if (svg) timeline.add(svg, { opacity: { from: 0 }, duration: 500, ease: "outQuad" }, 150)
    return () => {
      repaint.current = null
      light.t = Infinity
      paint()
      const { current: value, cagr: rate, words: toWords, percent: toPercent } = latest.current
      if (valueRef.current) valueRef.current.textContent = toWords(value)
      if (cagrRef.current) cagrRef.current.textContent = toPercent(rate)
      gridRef.current?.setAttribute("data-entered", "")
    }
  })
  useIsomorphicLayoutEffect(() => {
    repaint.current?.()
  }, [gridKey])

  // New data relights the cells that change, column after column: cells joining a column light up, cells leaving it go
  // out, and a top cell gaining or losing its estimate changes colour. A new width just redraws.
  const lastGrid = React.useRef({ key: gridKey, n, columns })
  const morph = React.useRef<{ animation: JSAnimation; settle: () => void } | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastGrid.current
    lastGrid.current = { key: gridKey, n, columns }
    if (before.key === gridKey) return
    // a morph still running hands its cells back to their classes first
    morph.current?.animation.cancel()
    morph.current?.settle()
    morph.current = null
    const svg = gridRef.current
    if (!svg || before.n !== n || reduced) return
    const state = (column: Column | undefined, level: number): keyof typeof FILLS =>
      !column || level >= column.cells ? "empty" : level === column.cells - 1 && column.holds ? "top" : "lit"
    const changed: { cell: SVGRectElement; from: string; to: string; col: number }[] = []
    columns.forEach((column, j) => {
      const old = before.columns[j]
      for (let level = 0; level < rows; level++) {
        const was = state(old, level)
        const now = state(column, level)
        if (was === now) continue
        const cell = svg.querySelector<SVGRectElement>(`[data-col="${j}"][data-level="${level}"]`)
        if (cell) changed.push({ cell, from: color(root.current, was), to: color(root.current, now), col: j })
      }
    })
    if (!changed.length) return
    const startCol = Math.min(...changed.map((c) => c.col))
    // no hover transitions meanwhile: they would trail every frame
    const entered = svg.hasAttribute("data-entered")
    svg.removeAttribute("data-entered")
    const settle = () => {
      for (const { cell } of changed) cell.style.removeProperty("fill")
      if (entered) svg.setAttribute("data-entered", "")
    }
    for (const { cell, from: fill } of changed) cell.style.fill = fill
    const animation = animate(
      changed.map((c) => c.cell),
      {
        fill: (_: unknown, i?: number) => [changed[i ?? 0].from, changed[i ?? 0].to],
        duration: LIGHT,
        ease: "outQuad",
        delay: (_: unknown, i?: number) => (changed[i ?? 0].col - startCol) * MORPH_STAGGER,
        onComplete: () => {
          settle()
          morph.current = null
        },
      },
    )
    morph.current = { animation, settle }
  }, [gridKey, n, reduced])
  React.useEffect(
    () => () => {
      morph.current?.animation.cancel()
    },
    [],
  )

  // Another column slides the tooltip over (from where it is, if it is still sliding); one appearing pops in, and a
  // tooltip changing sides pops in again.
  const lastTip = React.useRef({ active, tipLeft, tipTop, above })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { active, tipLeft, tipTop, above }
    const el = tipRef.current
    if (!el || reduced || active === null || (before.active === active && before.tipLeft === tipLeft && before.tipTop === tipTop)) return
    if (before.active === null || before.above !== above) {
      animate(el, { opacity: [0, 1], scale: [0.94, 1], translateY: [above ? 6 : 0, 0], duration: 320, ease: "outBack(1.6)", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    animate(el, {
      translateX: [before.tipLeft - tipLeft + utils.get(el, "translateX", false), 0],
      translateY: [before.tipTop - tipTop + utils.get(el, "translateY", false), 0],
      duration: 450,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [active, tipLeft, tipTop, above, reduced])

  // Pointer positions in the plot's own pixels (the live demo may scale the card with CSS zoom; the scrubber reaches a
  // little past the plot, so the plot is measured).
  const columnAtPointer = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget.parentElement ?? event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return n ? Math.min(n - 1, Math.max(0, Math.floor((x - grid.start) / PITCH))) : null
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!n) return
    if (event.key === "Escape") {
      setHovered(null)
      select(null)
      return
    }
    const at = selected ?? n - 1
    const year = Math.max(1, Math.round(n / grid.years))
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + year, PageDown: at - year, Home: 0, End: n - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setHovered(null)
    select(Math.min(Math.max(next, 0), n - 1))
  }

  const valueText = activeColumn ? `${dateText(columnDate(activeColumn))}: ${money(activeColumn.value)}${activeColumn.point === null ? ", between estimates" : ""}` : undefined

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", CARD, className)} {...props}>
      <div className="flex items-center justify-between gap-4 p-3">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p data-slot="global-defi-chart-title" className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">
          {title}
        </p>
        <ChartButton data-slot="global-defi-chart-more" size="icon" corner="rounded" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      <div className="flex flex-col gap-6 overflow-hidden rounded-[14px] bg-surface-white p-4 shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_var(--border-soft)]">
        {/* Figma's text box is 569px wide: the sentence wraps there */}
        <p data-slot="global-defi-chart-description" className="typo-description-02-medium max-w-[569px] leading-5 text-fg-normal">
          {description(parts)}
        </p>

        <div className="flex flex-col gap-2.5 px-3">
          <div ref={plotRef} data-slot="global-defi-chart-plot" className="relative" style={{ height: plotHeight }}>
            <svg ref={gridRef} aria-hidden data-slot="global-defi-chart-grid" className="group/grid pointer-events-none absolute inset-0 size-full overflow-visible">
              {columns.map((column, j) => {
                const isActive = j === active
                return (
                  <g key={j} data-slot="global-defi-chart-column">
                    {Array.from({ length: rows }, (_, row) => {
                      const level = rows - 1 - row // 0 at the bottom
                      const lit = level < column.cells
                      const top = lit && level === column.cells - 1
                      const point = top && column.holds
                      const fill = !lit ? (isActive ? FILLS.cursor : FILLS.empty) : point || (isActive && top) ? FILLS.top : isActive ? FILLS.activeLit : FILLS.lit
                      return (
                        <rect
                          key={row}
                          data-col={j}
                          data-level={level}
                          data-lit={lit ? "" : undefined}
                          data-point={point ? "" : undefined}
                          x={column.x}
                          y={row * PITCH}
                          width={CELL}
                          height={CELL}
                          rx={RADIUS}
                          className={cn(
                            fill,
                            "group-data-[entered]/grid:transition-[fill] group-data-[entered]/grid:duration-200 motion-reduce:transition-none",
                            point && "origin-center [transform-box:fill-box]",
                          )}
                        />
                      )
                    })}
                  </g>
                )
              })}
            </svg>

            <div
              role="slider"
              tabIndex={n ? 0 : -1}
              aria-label={title}
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, n - 1)}
              aria-valuenow={active ?? Math.max(0, n - 1)}
              aria-valuetext={valueText}
              data-slot="global-defi-chart-scrubber"
              onPointerMove={(event) => setHovered(columnAtPointer(event))}
              onPointerLeave={() => setHovered(null)}
              onPointerUp={(event) => {
                if (event.button !== 0) return
                const index = columnAtPointer(event)
                if (event.pointerType !== "mouse") setHovered(null)
                select(index === selected ? null : index)
              }}
              // the keyboard's focus shows the latest column (a click's focus shows the clicked one)
              onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible"))}
              onBlur={() => setFocused(false)}
              onKeyDown={onKeyDown}
              className={cn("absolute -inset-1.5 cursor-pointer touch-pan-y rounded-lg outline-none focus-visible:ring-2", RING)}
            />

            {tooltip && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="global-defi-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                )}
                style={{ left: tipLeft, top: tipTop }}
              >
                <ChartTooltipLines label={tooltip.date} value={tooltip.value} valueRef={tipValueRef} />
              </div>
            )}
            {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
            {tooltip && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <ChartTooltipLines label={tooltip.date} value={tooltip.value} />
              </span>
            )}
          </div>

          {/* each year centred under its columns */}
          <div aria-hidden className="relative h-3.5">
            {labels.map((label) => (
              <span key={label.year} data-slot="global-defi-chart-year" className="absolute top-0" style={{ left: label.x }}>
                <span className="typo-label-02-regular block -translate-x-1/2 whitespace-nowrap text-fg-soft">{label.year}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </ChartCard>
  )
}

const popDown = eases.outBack(2.4)

/** "#fdebc3" or "rgb(253, 235, 195)" → [253, 235, 195]. */
function parseColor(value: string): [number, number, number] {
  const hex = value.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1]
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number]
  }
  const channels = value.match(/[\d.]+/g)?.map(Number) ?? []
  return [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0]
}

/** The colour `t` of the way from `a` to `b` (in sRGB, like a fill tween). */
function mixColors(a: [number, number, number], b: [number, number, number], t: number) {
  const [r, g, bl] = a.map((channel, i) => Math.round(channel + (b[i] - channel) * t))
  return `rgb(${r}, ${g}, ${bl})`
}

/** A cell state's colour, read from the card's theme variables (for tweening from it). */
function color(root: HTMLElement | null, state: keyof typeof FILLS) {
  return (root ? getComputedStyle(root).getPropertyValue(VARIABLES[state]).trim() : "") || "#f7f7f7"
}

export { GlobalDefiChart, sampleGlobalDefiData, type GlobalDefiChartProps, type GlobalDefiDescriptionParts, type GlobalDefiPoint }
