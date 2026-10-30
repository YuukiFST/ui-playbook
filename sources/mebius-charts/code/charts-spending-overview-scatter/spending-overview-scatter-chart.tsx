"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ArrowUpRightIcon } from "@/components/ui/chart-icons"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatTime } from "@/lib/chart-format"
import { fittedDash, niceTicks, smoothPath } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

/** The three blues of the Figma card: Primary/Blue 100, 300 and 600. */
type SpendingScatterTone = "light" | "medium" | "dark"

/** One kind of money move: its dots on the grid, its row in the tooltip and its stat under the chart. */
type SpendingScatterSeries = {
  key: string
  label: string
  tone?: SpendingScatterTone
}

/** One money move: a dot in the cell of its date and amount. */
type SpendingScatterPoint = {
  /** The `key` of its series. */
  series: string
  /** The day, as an ISO date ("2026-03-19"). */
  date: string
  amount: number
}

type SpendingOverviewScatterChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title. */
  description?: string
  series?: SpendingScatterSeries[]
  /** The money moves, in any order. Each lights the cell of its date (column) and amount (row). */
  points?: SpendingScatterPoint[]
  /** The first month on the x axis ("2026-01"); the earliest point's month by default. */
  start?: string
  /** How many months the x axis runs; up to the latest point's month by default. */
  months?: number
  /** The selected month (an index into the months), or null for none: the stats then show the whole period. */
  index?: number | null
  defaultIndex?: number | null
  onIndexChange?: (index: number | null) => void
  /** Keys of the series taken off the chart; each stat toggles its own. */
  hiddenSeries?: string[]
  defaultHiddenSeries?: string[]
  onHiddenSeriesChange?: (hidden: string[]) => void
  /** Text for a month (its first day, ms UTC) under the axis ("Mar") and over the tooltip ("March, 2026"). */
  formatDate?: (month: number, context: "axis" | "tooltip") => string
  /** Called by the ↗ button; its accessible name is `detailsLabel`. */
  onDetailsClick?: () => void
  detailsLabel?: string
  locale?: string
  currency?: string
}

// Figma geometry ("Spending Overview Scatter Chart" 1473:80676)
const GRID_WIDTH = 507
const GRID_HEIGHT = 297
const ROWS = 20
const CELL = 12
const PITCH = 15 // a 12px cell and the 3px gap after it
const CELL_RADIUS = 3
const LABEL_GAP = 15 // the month labels' cells are 15px apart: each month is a cell and a gap wide, the gap split around it
const BAND = 2 * PITCH + 3 // the active month's column: the two cells nearest its middle and a 3px margin each side
const BAND_HEIGHT = GRID_HEIGHT + 1
const TIP_GAP = 6 // the tooltip sits 6px right of the column (left of it near the edge)…
const TIP_TOP = 28 // …28px from the grid's top
const TICK_COUNT = 5
const TREND_SAMPLES = 64
const COLUMN_STAGGER = 14
const DOTS_AT = 280
const DOT_STAGGER = 28
const TREND_AT = 520
const TREND_DRAW = 1300
const MORPH = 650
const RIDE = 450
const DAY = 86_400_000
const RING = "focus-visible:ring-primary-blue-500/40" // the card's focus rings are blue
const DOT = '[data-slot="spending-overview-scatter-chart-point"]'

/** Each tone's cells and swatch (Figma's legend dots ring in the next step). */
const colors: Record<SpendingScatterTone, { cell: string; dot: string; dotRing: string }> = {
  light: { cell: "fill-primary-blue-100", dot: "bg-primary-blue-100", dotRing: "var(--primary-blue-200)" },
  medium: { cell: "fill-primary-blue-300", dot: "bg-primary-blue-300", dotRing: "var(--primary-blue-400)" },
  dark: { cell: "fill-primary-blue-600", dot: "bg-primary-blue-600", dotRing: "var(--primary-blue-700)" },
}
const TONES: SpendingScatterTone[] = ["light", "medium", "dark"]

const sampleSpendingScatterSeries: SpendingScatterSeries[] = [
  { key: "income", label: "Income", tone: "light" },
  { key: "expenses", label: "Expenses", tone: "medium" },
  { key: "investment", label: "Investment", tone: "dark" },
]

// The Figma card: January to July 2026 on 34 columns (about six days each) and 20 rows ($200 each on the $0–$4,000
// axis). Each dot is a money move in its Figma cell; the dates and amounts fall inside the cells (seeded), and March's
// investments keep Figma's $880.95.
const sampleSpendingScatterPoints: SpendingScatterPoint[] = (
  [
    ["investment", "2026-01-12", 65.53],
    ["income", "2026-01-19", 268.29],
    ["expenses", "2026-01-31", 50.18],
    ["expenses", "2026-01-31", 722.94],
    ["investment", "2026-02-06", 556.9],
    ["income", "2026-02-11", 637.15],
    ["investment", "2026-02-17", 842.53],
    ["income", "2026-02-23", 1127.17],
    ["income", "2026-02-23", 223.04],
    ["expenses", "2026-02-28", 780.59],
    ["investment", "2026-03-06", 68.55],
    ["expenses", "2026-03-13", 1113.88],
    ["income", "2026-03-19", 506.46],
    ["investment", "2026-03-19", 812.4],
    ["income", "2026-03-31", 1275.82],
    ["investment", "2026-04-06", 1677.03],
    ["expenses", "2026-04-19", 1881.4],
    ["expenses", "2026-04-19", 785.73],
    ["income", "2026-04-19", 1220.44],
    ["income", "2026-05-01", 2101.34],
    ["expenses", "2026-05-07", 1018.38],
    ["investment", "2026-05-13", 2308.59],
    ["investment", "2026-05-19", 1021.3],
    ["income", "2026-05-26", 2216.75],
    ["income", "2026-05-26", 1488.06],
    ["expenses", "2026-06-07", 2764.52],
    ["expenses", "2026-06-13", 1462.13],
    ["income", "2026-06-13", 3022.57],
    ["investment", "2026-06-13", 1820.73],
    ["expenses", "2026-06-25", 3435.97],
    ["income", "2026-06-25", 2026.33],
    ["expenses", "2026-07-01", 2431.2],
    ["investment", "2026-07-01", 3047.07],
    ["income", "2026-07-07", 3686.41],
    ["income", "2026-07-13", 3158.83],
    ["investment", "2026-07-20", 3732.47],
    ["income", "2026-07-26", 3432.28],
  ] as const
).map(([series, date, amount]) => ({ series, date, amount }))

const dayOf = (date: string) => Date.parse(`${date}T00:00:00Z`)
const monthStart = (time: number) => {
  const d = new Date(time)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}
const addMonths = (time: number, count: number) => {
  const d = new Date(time)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + count, 1)
}
const monthsBetween = (from: number, to: number) => {
  const a = new Date(from)
  const b = new Date(to)
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth()
}

/**
 * The least-squares exponential trend a·e^(b·t) of the points (t from 0 to 1 over the period): b by a scan and a
 * golden-section search, a in closed form for each b. Flat at the mean for fewer than two points.
 */
function exponentialTrend(points: { t: number; v: number }[]) {
  const n = points.length
  if (!n) return { a: 0, b: 0 }
  if (n < 2) return { a: points[0].v, b: 0 }
  const fit = (b: number) => {
    let fv = 0
    let ff = 0
    for (const p of points) {
      const f = Math.exp(b * p.t)
      fv += f * p.v
      ff += f * f
    }
    const a = ff > 0 ? fv / ff : 0
    let error = 0
    for (const p of points) error += (a * Math.exp(b * p.t) - p.v) ** 2
    return { a, b, error }
  }
  let best = fit(0)
  for (let b = -8; b <= 8; b += 0.25) {
    const candidate = fit(b)
    if (candidate.error < best.error) best = candidate
  }
  let lo = best.b - 0.25
  let hi = best.b + 0.25
  const ratio = (Math.sqrt(5) - 1) / 2
  for (let i = 0; i < 40; i++) {
    const m1 = hi - ratio * (hi - lo)
    const m2 = lo + ratio * (hi - lo)
    if (fit(m1).error < fit(m2).error) hi = m2
    else lo = m1
  }
  const refined = fit((lo + hi) / 2)
  return refined.error < best.error ? refined : best
}

type Layout = ReturnType<typeof layoutChart>

/**
 * Where everything sits at a grid width: as many 12px cells 3px apart as fit (34 at Figma's 507px), 20 rows high. The
 * months share the width like their labels (each a label cell and a 15px gap), a dot lights the column its date falls
 * in and the row its amount falls in (rows of a twentieth of the top tick), and the trend runs across the grid.
 */
function layoutChart(points: SpendingScatterPoint[], series: SpendingScatterSeries[], hidden: string[], start: number, count: number, width: number) {
  const columns = Math.max(2, Math.floor((width + PITCH - CELL) / PITCH))
  const gridWidth = columns * PITCH - (PITCH - CELL)
  const left = Math.max(0, Math.floor((width - gridWidth) / 2))
  const band = (width + LABEL_GAP) / count
  const end = addMonths(start, count)
  /** x of a time: through its month, each month a band of the axis' width. */
  const xOf = (time: number) => {
    const k = monthsBetween(start, time)
    const from = addMonths(start, k)
    const to = addMonths(start, k + 1)
    return -LABEL_GAP / 2 + (k + (time - from) / (to - from)) * band
  }
  const max = Math.max(0, ...points.map((p) => p.amount))
  const ticks = niceTicks(0, max > 0 ? max : 1, TICK_COUNT)
  const top = ticks[ticks.length - 1]
  const rowValue = top / ROWS
  const order = new Map(series.map((s, i) => [s.key, i]))
  const dots = points
    .filter((p) => order.has(p.series))
    .map((p, i) => {
      const time = dayOf(p.date) + DAY / 2
      const column = Math.min(columns - 1, Math.max(0, Math.round((xOf(time) - left - CELL / 2) / PITCH)))
      const row = ROWS - 1 - Math.min(ROWS - 1, Math.max(0, Math.floor(Math.max(0, p.amount) / rowValue)))
      return { key: `${p.series}-${p.date}-${i}`, point: p, time, column, row, x: left + column * PITCH, y: row * PITCH, order: order.get(p.series) ?? 0 }
    })
    // later series on top where two share a cell, earlier dates first in the entrance
    .sort((a, b) => a.order - b.order || a.time - b.time)
  const y = (value: number) => GRID_HEIGHT * (1 - value / top)
  // the trend of the dots shown, across the grid
  const shown = dots.filter((d) => !hidden.includes(d.point.series))
  const span = end - start
  const trend = exponentialTrend(shown.map((d) => ({ t: (d.time - start) / span, v: d.point.amount })))
  const trendPoints = Array.from({ length: TREND_SAMPLES + 1 }, (_, i) => {
    const x = (i / TREND_SAMPLES) * width
    const t = (x + LABEL_GAP / 2) / (width + LABEL_GAP)
    return { x, y: y(trend.a * Math.exp(trend.b * t)) }
  })
  const months = Array.from({ length: count }, (_, k) => {
    const center = (k + 0.5) * band - LABEL_GAP / 2
    const first = Math.min(columns - 2, Math.max(0, Math.floor((center - left - CELL / 2) / PITCH)))
    return { start: addMonths(start, k), end: addMonths(start, k + 1), center, bandX: left + first * PITCH - (PITCH - CELL), from: k * band - LABEL_GAP / 2, to: (k + 1) * band - LABEL_GAP / 2 }
  })
  return { columns, left, ticks, dots, trendPoints, trend, months, shownCount: shown.length }
}

/** The trend's path and its length (for Figma's fitted dashes). */
function trendPath(points: { x: number; y: number }[]) {
  let length = 0
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
  return { d: smoothPath(points), length }
}

/** The background cells of one column: Background/Disable squares with 3px corners. */
function columnPath(x: number) {
  const r = CELL_RADIUS
  let d = ""
  for (let row = 0; row < ROWS; row++) {
    const y = row * PITCH
    d += `M ${x + r} ${y} H ${x + CELL - r} A ${r} ${r} 0 0 1 ${x + CELL} ${y + r} V ${y + CELL - r} A ${r} ${r} 0 0 1 ${x + CELL - r} ${y + CELL} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + CELL - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z `
  }
  return d
}

/** The 10px legend swatch (Keitoto's 14px one at 10px): the tone with a ring in the next step, a soft shadow and a white rim. */
function Dot({ color }: { color: SpendingScatterTone }) {
  const gradient = `spending-overview-scatter-dot-${React.useId().replace(/[^\w-]/g, "")}`
  return (
    <span
      aria-hidden
      data-slot="spending-overview-scatter-chart-dot"
      className={cn("relative size-2.5 shrink-0 rounded-full", colors[color].dot)}
      // Figma paints later effects on top; CSS paints the first shadow on top
      style={{ boxShadow: `0 5.142px 10.284px -2.571px rgb(38 45 58 / 0.2), 0 0 0 0.714px ${colors[color].dotRing}, inset 0 -2.571px 5.142px -2.571px rgb(0 0 0 / 0.05)` }}
    >
      {/* Figma: a 0.71px inside stroke, white at 24% fading out toward the bottom */}
      <svg className="pointer-events-none absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity={0.24} />
            <stop offset="1" stopColor="#fff" stopOpacity={0} />
          </linearGradient>
        </defs>
        <circle cx="5" cy="5" r="4.643" fill="none" stroke={`url(#${gradient})`} strokeWidth={0.714} />
      </svg>
    </span>
  )
}

/** A tooltip row: the series' swatch, its name in an 80px column and the month's amount (counting when it changes). */
function TooltipRow({ series, value, format, counting, dim }: { series: SpendingScatterSeries; value: number; format: (value: number) => string; counting?: boolean; dim: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  useCountUp(ref, value, format, { duration: 450, enabled: !!counting })
  return (
    <span className={cn("flex items-center gap-1.5 py-0.5 transition-opacity duration-200", dim && "opacity-40")}>
      <Dot color={series.tone ?? "light"} />
      <span className="typo-label-02-regular w-20 truncate py-0.5 -my-0.5 text-fg-soft">{series.label}</span>
      <span ref={ref} className="typo-label-03-medium hug-w whitespace-nowrap text-fg-white">
        {format(value)}
      </span>
    </span>
  )
}

/** The tooltip: the month over its rows. Rendered twice: visible (its amounts count) and as an invisible copy that is measured. */
function TooltipContent({
  month,
  series,
  values,
  hidden,
  format,
  counting,
}: {
  month: string
  series: SpendingScatterSeries[]
  values: number[]
  hidden: string[]
  format: (value: number) => string
  counting?: boolean
}) {
  return (
    <>
      {/* Figma "Tooltip": Background/Popup with a 1px Border/normal line under it */}
      <span className="flex bg-surface-popup px-3 py-2 shadow-[inset_0_-1px_0_var(--border-normal)]">
        <span className="typo-label-02-regular hug-w whitespace-nowrap text-fg-disable">{month}</span>
      </span>
      <span className="flex flex-col gap-2 bg-surface-popup px-3 py-2">
        {series.map((s, k) => (
          <TooltipRow key={s.key} series={s} value={values[k] ?? 0} format={format} counting={counting} dim={hidden.includes(s.key)} />
        ))}
      </span>
    </>
  )
}

/** A series' stat: its swatch and name over its amount; pressing it shows or hides the series. */
function Stat({
  series,
  value,
  hidden,
  format,
  onToggle,
  onHover,
}: {
  series: SpendingScatterSeries
  value: number
  hidden: boolean
  format: (value: number) => string
  onToggle: () => void
  onHover: (key: string | null) => void
}) {
  const ref = React.useRef<HTMLParagraphElement>(null)
  useCountUp(ref, value, format, { duration: 900 })
  return (
    <button
      type="button"
      data-slot="spending-overview-scatter-chart-stat"
      aria-pressed={!hidden}
      aria-label={`${series.label}: ${format(value)}${hidden ? ", hidden" : ""}`}
      onClick={onToggle}
      onPointerEnter={() => onHover(series.key)}
      onPointerLeave={() => onHover(null)}
      onFocus={() => onHover(series.key)}
      onBlur={() => onHover(null)}
      className={cn(
        // Figma: Background/Disable with a 1px Border/Soft inside stroke, 16px corners and padding
        "flex min-w-0 cursor-pointer flex-col items-start justify-between gap-2.5 rounded-2xl bg-surface-disable p-4 text-left shadow-[inset_0_0_0_1px_var(--border-soft)] outline-none",
        "transition-[opacity,background-color] duration-200 hover:bg-surface-soft/60 focus-visible:ring-2",
        RING,
        hidden && "opacity-40",
      )}
    >
      <span className="flex flex-col items-start gap-3">
        <span className="flex items-center gap-1.5">
          <Dot color={series.tone ?? "light"} />
          <span className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">{series.label}</span>
        </span>
        <span ref={ref} data-slot="spending-overview-scatter-chart-stat-value" className="typo-heading-01-semibold hug-w whitespace-nowrap text-fg-loud">
          {format(value)}
        </span>
      </span>
    </button>
  )
}

/**
 * "Spending Overview Scatter Chart" from the Keitoto library: money moves as dots on a grid of small squares (a column
 * per few days, a row per twentieth of the axis), in three blues for income, expenses and investment, with their
 * exponential trend as a dashed orange curve and a stat per series under the chart. Hover, a tap or the arrow keys pick
 * a month: a soft orange column rises behind its cells, its label turns blue and a dark tooltip gives the month's total
 * per series; a click keeps it and the stats show that month (the whole period without one). Pressing a stat hides or
 * shows its series and the trend refits. Animated with anime.js: the grid comes in column by column, the dots pop in
 * date order, the trend draws itself across and the stats count up; the column and the tooltip ride from month to
 * month while the amounts count, a hidden series' dots shrink away and the trend bends to the dots that are left.
 */
function SpendingOverviewScatterChart({
  title = "Spending Overview",
  description = "Track your spending pattern and stay in control",
  series = sampleSpendingScatterSeries,
  points = sampleSpendingScatterPoints,
  start: startProp,
  months: monthsProp,
  index: indexProp,
  defaultIndex = null,
  onIndexChange,
  hiddenSeries: hiddenProp,
  defaultHiddenSeries = [],
  onHiddenSeriesChange,
  formatDate,
  onDetailsClick,
  detailsLabel = "View details",
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: SpendingOverviewScatterChartProps) {
  const [hidden, setHidden] = useControllableState({ value: hiddenProp, defaultValue: defaultHiddenSeries, onChange: onHiddenSeriesChange })
  const times = points.map((p) => dayOf(p.date)).filter((t) => !Number.isNaN(t))
  const first = startProp ? Date.parse(`${startProp.slice(0, 7)}-01T00:00:00Z`) : monthStart(times.length ? Math.min(...times) : Date.UTC(2026, 0, 1))
  const count = Math.max(1, monthsProp ?? (times.length ? monthsBetween(first, Math.max(...times)) + 1 : 1))
  const [indexValue, setIndex] = useControllableState<number | null>({ value: indexProp, defaultValue: defaultIndex, onChange: onIndexChange })
  const [gridRef, grid] = useChartSize<HTMLDivElement>({ width: GRID_WIDTH, height: GRID_HEIGHT })
  const width = grid.width || GRID_WIDTH
  const layout: Layout = React.useMemo(() => layoutChart(points, series, hidden, first, count, width), [points, series, hidden, first, count, width])
  const { dots, months, ticks, trendPoints, columns, left } = layout

  const [hovered, setHovered] = React.useState<number | null>(null)
  const [held, setHeld] = React.useState(0)
  const [emphasis, setEmphasis] = React.useState<string | null>(null)
  const selected = indexValue !== null && indexValue >= 0 && indexValue < count ? Math.round(indexValue) : null
  const active = hovered !== null && hovered < count ? hovered : selected
  const visible = active !== null
  const at = Math.max(0, Math.min(active ?? held, count - 1))
  const month = months[at]
  const hover = (i: number | null) => {
    setHovered(i)
    if (i !== null) setHeld(i)
  }
  const select = (i: number | null) => {
    setIndex(i)
    if (i !== null) setHeld(i)
  }

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  // Figma's axis writes whole amounts without grouping ("$4000")
  const dateText = (time: number, context: "axis" | "tooltip") =>
    formatDate ? formatDate(time, context) : context === "axis" ? formatTime(time, { month: "short" }, locale) : `${formatTime(time, { month: "long" }, locale)}, ${formatTime(time, { year: "numeric" }, locale)}`
  const totalsIn = (from: number, to: number) =>
    series.map((s) => points.filter((p) => p.series === s.key && dayOf(p.date) >= from && dayOf(p.date) < to).reduce((sum, p) => sum + p.amount, 0))
  const monthTotals = month ? totalsIn(month.start, month.end) : series.map(() => 0)
  const statMonth = selected !== null ? months[selected] : null
  const statTotals = statMonth ? totalsIn(statMonth.start, statMonth.end) : totalsIn(first, addMonths(first, count))

  // The tooltip sits 6px right of the month's column (left of it near the grid's right edge), 28px from the top. Its
  // size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 201, height: 124 })
  const tipWidth = sizer.width
  const flipped = month ? month.bandX + BAND + TIP_GAP + tipWidth > width : false
  const tipLeft = month ? Math.round(flipped ? Math.max(0, month.bandX - TIP_GAP - tipWidth) : month.bandX + BAND + TIP_GAP) : 0

  const reduced = useReducedMotion()
  // useId() may contain characters that don't belong in a url(#…) reference
  const ids = React.useId().replace(/[^\w-]/g, "")
  const root = React.useRef<HTMLDivElement>(null)
  const bandRef = React.useRef<SVGRectElement>(null)
  const trendRef = React.useRef<SVGPathElement>(null)
  const revealRef = React.useRef<SVGRectElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const all = <T extends Element = HTMLElement>(selector: string) => Array.from(root.current?.querySelectorAll<T>(selector) ?? [])
  const { d: trendD, length: trendLength } = trendPath(trendPoints)
  const trendDash = fittedDash(trendLength, 6, 6)
  // what the entrance's callbacks need at play time (the card may be resized or changed before it scrolls into view)
  const latest = React.useRef({ width, statTotals })
  useIsomorphicLayoutEffect(() => {
    latest.current = { width, statTotals }
  })

  // Entrance, once the card is in view: the grid comes in column by column, the month's column rises behind it, the
  // dots pop in date order, the trend draws itself across, the labels come in and the stats count up.
  useChartEntrance(root, (timeline) => {
    const statEls = all('[data-slot="spending-overview-scatter-chart-stat-value"]')
    const finals = statEls.map((el) => el.textContent ?? "")
    const counter = { t: 0 }
    const countUp = () => statEls.forEach((el, k) => (el.textContent = money((latest.current.statTotals[k] ?? 0) * counter.t)))
    countUp()
    const reveal = revealRef.current
    const dotEls = all<SVGRectElement>(DOT).sort((a, b) => Number(a.dataset.time) - Number(b.dataset.time))
    timeline
      .add(all('[data-slot="spending-overview-scatter-chart-column"]'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 520, ease: "outQuad", delay: stagger(COLUMN_STAGGER) }, 0)
      .add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: countUp }, 0)
      .add(all('[data-slot="spending-overview-scatter-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 150)
      .add(all('[data-slot="spending-overview-scatter-chart-month"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(40) }, 250)
    if (bandRef.current) timeline.add(bandRef.current, { opacity: { from: 0 }, scaleY: { from: 0.6 }, duration: 700, ease: "outExpo" }, 380)
    if (dotEls.length) timeline.add(dotEls, { scale: { from: 0 }, opacity: { from: 0 }, duration: 520, ease: "outBack(2)", delay: stagger(DOT_STAGGER) }, DOTS_AT)
    if (reveal) timeline.add(reveal, { width: { from: 0 }, duration: TREND_DRAW, ease: "inOutSine" }, TREND_AT)
    const tip = tipRef.current
    if (tip && visible) timeline.add(tip, { opacity: { from: 0 }, scale: { from: 0.94 }, translateY: { from: 6 }, duration: 380, ease: "outBack(1.6)" }, 900)
    return () => {
      statEls.forEach((el, k) => (el.textContent = finals[k]))
      reveal?.setAttribute("width", String(latest.current.width + 8))
    }
  })

  // The column slides to a new month from where it is on screen.
  const lastBand = React.useRef(month?.bandX ?? 0)
  useIsomorphicLayoutEffect(() => {
    const from = lastBand.current
    const to = month?.bandX ?? 0
    lastBand.current = to
    const el = bandRef.current
    if (!el || reduced || from === to) return
    animate(el, { translateX: [from - to + utils.get(el, "translateX", false), 0], duration: RIDE, ease: "outExpo", onComplete: releaseStyles("transform") })
  }, [month?.bandX, reduced])

  // The tooltip pops in and fades out; moving to another month rides it over (when it changes sides it pops in again).
  const lastTip = React.useRef({ visible, tipLeft, flipped, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { visible, tipLeft, flipped, width }
    const tip = tipRef.current
    if (!tip || reduced) return
    if (before.visible !== visible) {
      if (visible) animate(tip, { opacity: [0, 1], scale: [0.94, 1], translateY: [6, 0], duration: 350, ease: "outBack(1.6)", onComplete: releaseStyles("opacity", "transform") })
      else animate(tip, { opacity: [1, 0], duration: 200, ease: "outQuad", onComplete: releaseStyles("opacity") })
      return
    }
    if (!visible || before.width !== width) return
    if (before.flipped !== flipped) {
      animate(tip, { opacity: [0, 1], scale: [0.94, 1], duration: 300, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    if (before.tipLeft === tipLeft) return
    animate(tip, { translateX: [before.tipLeft - tipLeft + utils.get(tip, "translateX", false), 0], duration: RIDE, ease: "outExpo", onComplete: releaseStyles("transform") })
  }, [visible, tipLeft, flipped, width, reduced])

  // Hiding a series shrinks its dots away (showing it pops them back), one after another in date order.
  const hiddenKey = hidden.join(";")
  const lastHidden = React.useRef(hidden)
  useIsomorphicLayoutEffect(() => {
    const before = lastHidden.current
    lastHidden.current = hidden
    if (reduced) return
    const changed = series.map((s) => s.key).filter((key) => before.includes(key) !== hidden.includes(key))
    for (const key of changed) {
      const els = all<SVGRectElement>(`${DOT}[data-series="${key}"]`).sort((a, b) => Number(a.dataset.time) - Number(b.dataset.time))
      if (!els.length) continue
      const hiding = hidden.includes(key)
      animate(els, {
        opacity: hiding ? [1, 0] : [0, 1],
        scale: hiding ? [1, 0.3] : [0.3, 1],
        duration: hiding ? 360 : 480,
        ease: hiding ? "inBack(1.6)" : "outBack(2)",
        delay: stagger(18),
        onComplete: releaseStyles("opacity", "transform"),
      })
    }
  }, [hiddenKey, reduced])

  // A new trend (series shown or hidden, new points) bends the curve from the one on screen.
  const trendKey = trendPoints.map((p) => Math.round(p.y * 100)).join(",")
  const drawnTrend = React.useRef(trendPoints)
  const lastTrend = React.useRef({ key: trendKey, width })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastTrend.current
    lastTrend.current = { key: trendKey, width }
    const from = drawnTrend.current
    const to = trendPoints
    drawnTrend.current = to
    if (before.key === trendKey) return
    morph.current?.cancel()
    const path = trendRef.current
    if (!path || reduced || before.width !== width || from.length !== to.length) return
    const state = { t: 0 }
    const frame = () => {
      const points = to.map((p, i) => ({ x: p.x, y: from[i].y + (p.y - from[i].y) * state.t }))
      drawnTrend.current = points
      const next = trendPath(points)
      path.setAttribute("d", next.d)
      const dash = fittedDash(next.length, 6, 6)
      path.setAttribute("stroke-dasharray", dash.strokeDasharray)
      path.setAttribute("stroke-dashoffset", String(dash.strokeDashoffset))
    }
    frame()
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: frame,
      onComplete: () => {
        morph.current = null
        drawnTrend.current = to
      },
    })
  }, [trendKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  const toggle = (key: string) => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key])
  const onMonthKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (event.key === "Escape") {
      if (selected === null) return
      event.preventDefault()
      select(null)
      return
    }
    const from = selected ?? i
    const next = { ArrowRight: from + 1, ArrowDown: from + 1, ArrowLeft: from - 1, ArrowUp: from - 1, Home: 0, End: count - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), count - 1)
    hover(null)
    select(index)
    root.current?.querySelectorAll<HTMLButtonElement>('[data-slot="spending-overview-scatter-chart-month-hit"]')[index]?.focus()
  }

  const monthTotalsText = (k: number) => {
    const m = months[k]
    if (!m) return ""
    const totals = totalsIn(m.start, m.end)
    return series.map((s, j) => `${s.label} ${money(totals[j])}`).join(", ")
  }
  const columnXs = Array.from({ length: columns }, (_, c) => left + c * PITCH)

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-heading-01-semibold -my-0.5 truncate py-0.5 text-fg-loud">{title}</p>
          {description && <p className="typo-label-02-medium -my-0.5 truncate py-0.5 text-fg-soft">{description}</p>}
        </div>
        <ChartButton size="icon" corner="rounded" aria-label={detailsLabel} onClick={onDetailsClick} className={RING}>
          <ArrowUpRightIcon />
        </ChartButton>
      </div>

      <div className="flex items-center gap-2.5">
        {/* Figma "Y Axis Labels": a 43px column, the labels centred and spread from the top to 20px above the bottom */}
        <div aria-hidden className="flex min-w-[43px] shrink-0 flex-col items-center justify-between pb-5" style={{ height: GRID_HEIGHT + 24 }}>
          {[...ticks].reverse().map((tick) => (
            <span key={tick} data-slot="spending-overview-scatter-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
              {formatCurrency(tick, { locale, currency, maximumFractionDigits: 0, useGrouping: false })}
            </span>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div ref={gridRef} data-slot="spending-overview-scatter-chart-grid" className="relative" style={{ height: GRID_HEIGHT }} onPointerLeave={() => hover(null)}>
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
              <defs>
                {/* Figma's column: orange-300 at 4% to orange-200 and back (unbound #fca165 / #fdbf95), the whole at 22%; an
                    SVG gradient, since Figma doesn't premultiply */}
                <linearGradient id={`${ids}-band`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: "var(--primary-orange-300)", stopOpacity: 0.04 * 0.22 }} />
                  <stop offset="0.3028" style={{ stopColor: "var(--primary-orange-200)", stopOpacity: 0.22 }} />
                  <stop offset="0.6456" style={{ stopColor: "var(--primary-orange-200)", stopOpacity: 0.22 }} />
                  <stop offset="1" style={{ stopColor: "var(--primary-orange-300)", stopOpacity: 0.04 * 0.22 }} />
                </linearGradient>
                <clipPath id={`${ids}-trend`}>
                  <rect ref={revealRef} x={-4} y={-4} width={width + 8} height={GRID_HEIGHT + 8} />
                </clipPath>
              </defs>
              {/* the active month's column, behind the cells (it shows between them) */}
              {month && (
                <g className={cn("transition-opacity duration-300", !visible && "opacity-0")}>
                  <rect
                    ref={bandRef}
                    data-slot="spending-overview-scatter-chart-band"
                    x={month.bandX}
                    y={0}
                    width={BAND}
                    height={BAND_HEIGHT}
                    fill={`url(#${ids}-band)`}
                    className="origin-bottom [transform-box:fill-box]"
                  />
                </g>
              )}
              {/* Figma "Bar Segment": Background/Disable cells, 12px with 3px corners, 3px apart */}
              {columnXs.map((x) => (
                <path key={x} data-slot="spending-overview-scatter-chart-column" d={columnPath(x)} className="fill-surface-disable" />
              ))}
              {/* a group per series, in order (a later series on top where two share a cell); hovering a stat fades the others */}
              {series.map((s, k) => {
                const tone = s.tone ?? TONES[k % TONES.length]
                return (
                  <g key={s.key} className={cn("transition-opacity duration-200", emphasis !== null && emphasis !== s.key && "opacity-30")}>
                    {dots
                      .filter((dot) => dot.point.series === s.key)
                      .map((dot) => (
                        <rect
                          key={dot.key}
                          data-slot="spending-overview-scatter-chart-point"
                          data-series={s.key}
                          data-time={dot.time}
                          x={dot.x}
                          y={dot.y}
                          width={CELL}
                          height={CELL}
                          rx={CELL_RADIUS}
                          className={cn(colors[tone].cell, "origin-center [transform-box:fill-box]", hidden.includes(s.key) && "opacity-0")}
                        />
                      ))}
                  </g>
                )
              })}
              {/* the dots' trend: Primary/Orange/orange-500, 2px, dashed 6/6 */}
              <g clipPath={`url(#${ids}-trend)`}>
                <path
                  ref={trendRef}
                  data-slot="spending-overview-scatter-chart-trend"
                  d={trendD}
                  fill="none"
                  strokeWidth={2}
                  className={cn("stroke-primary-orange-500 transition-opacity duration-300", layout.shownCount < 2 && "opacity-0")}
                  {...trendDash}
                />
              </g>
            </svg>

            <div role="group" aria-label="Months">
              {months.map((m, k) => {
                const from = Math.max(0, m.from)
                const to = Math.min(width, m.to)
                return (
                  <button
                    key={m.start}
                    type="button"
                    data-slot="spending-overview-scatter-chart-month-hit"
                    aria-label={`${dateText(m.start, "tooltip")}: ${monthTotalsText(k)}`}
                    aria-pressed={k === selected}
                    tabIndex={k === (selected ?? 0) ? 0 : -1}
                    onPointerEnter={() => hover(k)}
                    onClick={() => select(k === selected ? null : k)}
                    onKeyDown={(event) => onMonthKeyDown(event, k)}
                    className={cn("absolute inset-y-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2", RING)}
                    style={{ left: from, width: to - from }}
                  />
                )
              })}
            </div>

            {month && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="spending-overview-scatter-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 flex flex-col gap-0.5 overflow-hidden rounded-[10px] bg-surface-loud whitespace-nowrap",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[0_4px_4px_rgb(0_0_0/0.25),0_0_0_1px_#121212,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                  !visible && "opacity-0",
                )}
                style={{ left: tipLeft, top: TIP_TOP }}
              >
                <TooltipContent month={dateText(month.start, "tooltip")} series={series} values={monthTotals} hidden={hidden} format={money} counting />
                {/* Figma's 1px Border/normal inside stroke, drawn over the content */}
                <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_var(--border-normal)]" />
              </div>
            )}
            {/* the same content with its final text, measured to place the tooltip (the visible amounts change width while they count) */}
            {month && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col gap-0.5 whitespace-nowrap">
                <TooltipContent month={dateText(month.start, "tooltip")} series={series} values={monthTotals} hidden={hidden} format={money} />
              </span>
            )}
          </div>

          {/* Figma "X Axis Labels": a cell per month, 15px apart, each name centred in its cell; the active month in blue */}
          <div aria-hidden className="flex h-3.5 gap-[15px]">
            {months.map((m, k) => (
              <span key={m.start} data-slot="spending-overview-scatter-chart-month" className="flex min-w-0 flex-1 justify-center">
                <span className={cn("whitespace-nowrap transition-colors duration-200", k === active ? "typo-label-02-semibold text-primary-blue-500" : "typo-label-02-regular text-fg-soft")}>
                  {dateText(m.start, "axis")}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div role="group" aria-label={statMonth ? `${dateText(statMonth.start, "tooltip")} by series` : "Totals by series"} className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-1.5">
        {series.map((s, k) => (
          <Stat key={s.key} series={s} value={statTotals[k] ?? 0} hidden={hidden.includes(s.key)} format={money} onToggle={() => toggle(s.key)} onHover={setEmphasis} />
        ))}
      </div>
    </ChartCard>
  )
}

export {
  SpendingOverviewScatterChart,
  sampleSpendingScatterPoints,
  sampleSpendingScatterSeries,
  type SpendingOverviewScatterChartProps,
  type SpendingScatterPoint,
  type SpendingScatterSeries,
  type SpendingScatterTone,
}
