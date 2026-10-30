"use client"

import { animate, stagger, svg, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { CalendarSolidIcon, ChevronDownIcon } from "@/components/ui/chart-icons"
import { ChartMenu, ChartMenuContent, ChartMenuRadioGroup, ChartMenuRadioItem, ChartMenuTrigger } from "@/components/ui/chart-menu"
import { ChartSwatch } from "@/components/ui/chart-swatch"
import { ChartTrend } from "@/components/ui/chart-trend"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatDay, formatPercent } from "@/lib/chart-format"
import { fittedDash, niceTicks, smoothCurveAt, smoothPath } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type GlobalFinanceMarketPoint = {
  /** The day, as an ISO date ("2026-07-07"). */
  date: string
  value: number
}

type GlobalFinanceMarketScenario = {
  /** The scenario's name in the tooltip and for screen readers ("Bull case"). */
  label: string
  /** Its values, oldest first, drawn as a smooth line. */
  values: GlobalFinanceMarketPoint[]
  /** What it projects for the forecast year (the year after its latest value): the forecast stat. Not drawn. */
  forecast?: number
}

/** An option of the period menu: the axis runs from `years` before the forecast year to the forecast year. */
type GlobalFinanceMarketForecastPeriod = { value: string; label: string; years: number }

type GlobalFinanceMarketForecastChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title; the axis' first and last year ("2020-2027") by default. */
  description?: string
  scenarios?: GlobalFinanceMarketScenario[]
  /** The scenario drawn in colour, which the band, the badges and the stats read (an index into `scenarios`). */
  highlighted?: number
  defaultHighlighted?: number
  onHighlightedChange?: (index: number, scenario: GlobalFinanceMarketScenario) => void
  /** The selected day (an ISO date of the highlighted scenario): the cursor, and the day the stats read. The latest by default. */
  selected?: string
  defaultSelected?: string
  onSelectedChange?: (date: string) => void
  periods?: GlobalFinanceMarketForecastPeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The first stat's label, followed by the selected year ("Global AUM’26"). */
  aumLabel?: string
  growthLabel?: string
  /** The last stat's label, after the forecast year ("2027 Forecast"). */
  forecastLabel?: string
  /** The badges' words: the change ("12% YoY Growth") and the amounts ("$70.0M AUM’26"). */
  yoyLabel?: string
  amountLabel?: string
  locale?: string
  currency?: string
}

type Point = { x: number; y: number }
type Line = (Point & { time: number; value: number })[]

// Figma geometry ("Global Finance Market Forecast Chart" 1473:86480)
const PLOT_WIDTH = 594
const PLOT_HEIGHT = 320
const GRID_TOP = 8 // Figma's 1px grid lines cover [y - 1, y]: the top one ends at 8 (the highest tick)…
const BASE = PLOT_HEIGHT // …the axis at 320 (the lowest), and the lines' values sit on those edges
const SPAN = BASE - GRID_TOP
const TICK_COUNT = 5 // labelled, with a dashed line between each two
const YEAR_INSET = 2 // the year columns stop 2px short of the plot's right edge (eight 74px years in 594px)
const LINE_WIDTH = 4
const MARKER = 12 // the cursor's dots: 12px with a 2px orange-500 ring outside
const CURSOR_WIDTH = 4
const CURSOR_GAP = 1 // between the cursor's segments and its dots
const CURSOR_END = 319 // the cursor runs from the plot's top to 1px above its bottom
const SNAP = 12 // a click this close to a line highlights it
const TIP_GAP = 14 // between the cursor's dots and the tooltip
const TIP_ROW = 30 // the tooltip's first amount starts level with the highest dot (8px padding, the 14px date, an 8px gap)
const TIP_PADDING_X = 24 // the tooltip's 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange, like its cursor
const DRAW_AT = 450
const DRAW_DURATION = 1500
const RIDE = 450
const MORPH = 800

const M = 1_000_000

const timeOf = (date: string) => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date)
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10)
const yearOf = (time: number) => new Date(time).getUTCFullYear()

/** The year as a number in which every calendar year is one unit long (2026-07-07 → 2026.512), so years are as wide on the axis. */
function yearPosition(time: number) {
  const year = yearOf(time)
  const start = Date.UTC(year, 0, 1)
  return year + (time - start) / (Date.UTC(year + 1, 0, 1) - start)
}

/** The same day `years` earlier (29 February falls back to the 28th). */
function yearsBefore(time: number, years: number) {
  const d = new Date(time)
  const day = Math.min(d.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear() - years, d.getUTCMonth() + 1, 0)).getUTCDate())
  return Date.UTC(d.getUTCFullYear() - years, d.getUTCMonth(), day)
}

/** The first of each month from `start` to `end` (ISO dates), and `end` itself. */
function monthly(start: string, end: string) {
  const days: string[] = []
  const last = timeOf(end)
  for (let d = new Date(timeOf(start)); d.getTime() < last; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) days.push(isoDay(d.getTime()))
  days.push(end)
  return days
}

const SAMPLE_DAYS = monthly("2020-01-01", "2026-07-12")
const scenario = (label: string, millions: number[], forecast: number): GlobalFinanceMarketScenario => ({
  label,
  values: millions.map((value, i) => ({ date: SAMPLE_DAYS[i], value: Math.round(value * M) })),
  forecast: forecast * M,
})

// The Figma card: three scenarios for the market's assets under management, a value on the first of every month from
// January 2020 and the latest on 12 July 2026, read off the drawn curves on the $0–$80M axis. Drawn as monotone
// curves they stay within 0.04px of Figma's. The forecasts for 2027 are sample data (not drawn).
const sampleGlobalFinanceMarketScenarios: GlobalFinanceMarketScenario[] = [
  scenario(
    "Bull case",
    [
      10.57, 10.39, 10.26, 10.15, 10.08, 10.02, 10, 10.01, 10.04, 10.1, 10.2, 10.32, 10.49, 10.69, 10.91, 11.2, 11.52, 11.91, 12.34, 12.86, 13.45, 14.1,
      14.89, 15.76, 16.83, 18.17, 19.63, 21.49, 23.49, 25.74, 28.06, 30.57, 33.16, 35.73, 38.4, 41, 43.65, 46.26, 48.56, 51.02, 53.31, 55.56, 57.61,
      59.59, 61.42, 63.04, 64.55, 65.84, 67, 67.97, 68.71, 69.32, 69.72, 69.95, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70,
      70, 70, 70, 70, 70, 70, 70, 70,
    ],
    74.774,
  ),
  scenario(
    "Base case",
    [
      10.35, 10.24, 10.16, 10.09, 10.05, 10.02, 10, 10, 10.03, 10.06, 10.12, 10.2, 10.31, 10.43, 10.57, 10.75, 10.95, 11.19, 11.46, 11.78, 12.15, 12.56,
      13.05, 13.6, 14.26, 15.1, 16.01, 17.17, 18.42, 19.82, 21.27, 22.83, 24.45, 26.05, 27.72, 29.34, 31, 32.62, 34.06, 35.59, 37.02, 38.42, 39.71,
      40.94, 42.08, 43.09, 44.03, 44.84, 45.56, 46.17, 46.63, 47.01, 47.26, 47.41, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44,
      47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44, 47.44,
    ],
    49.43,
  ),
  scenario(
    "Bear case",
    [
      10.21, 10.14, 10.1, 10.06, 10.03, 10.01, 10, 10, 10.02, 10.04, 10.07, 10.12, 10.18, 10.25, 10.34, 10.44, 10.56, 10.7, 10.86, 11.05, 11.27, 11.51,
      11.8, 12.12, 12.51, 13, 13.54, 14.22, 14.96, 15.78, 16.64, 17.56, 18.51, 19.46, 20.44, 21.39, 22.37, 23.33, 24.17, 25.08, 25.92, 26.74, 27.5,
      28.23, 28.9, 29.49, 30.05, 30.52, 30.95, 31.3, 31.58, 31.8, 31.95, 32.03, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05,
      32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05, 32.05,
    ],
    32.68,
  ),
]

const defaultPeriods: GlobalFinanceMarketForecastPeriod[] = [
  { value: "3y", label: "3 Years", years: 3 },
  { value: "5y", label: "5 Years", years: 5 },
  { value: "7y", label: "7 Years", years: 7 },
]

/** A scenario's value at a time: linear between its values, undefined outside them. */
function valueOn(values: { time: number; value: number }[], time: number) {
  if (!values.length || time < values[0].time || time > values[values.length - 1].time) return undefined
  for (let i = 1; i < values.length; i++) {
    const a = values[i - 1]
    const b = values[i]
    if (time <= b.time) return b.time === a.time ? b.value : a.value + ((b.value - a.value) * (time - a.time)) / (b.time - a.time)
  }
  return values[values.length - 1].value
}

/**
 * Where everything sits at a plot width. The axis runs from 1 January `years` before the forecast year (the year
 * after the latest value) to the end of the forecast year, every year an equal column; the columns stop YEAR_INSET
 * short of the plot's right edge. The values are placed on round ticks from zero: the lowest on the axis' bottom edge,
 * the highest 312px up. Every scenario keeps all its points (the ones before the axis start are clipped), so a new
 * period moves them instead of redrawing them.
 */
function layoutChart(scenarios: GlobalFinanceMarketScenario[], years: number, width: number) {
  const series = scenarios.map((s) => s.values.map((p) => ({ time: timeOf(p.date), value: p.value })).filter((p) => Number.isFinite(p.time)).sort((a, b) => a.time - b.time))
  const latest = Math.max(0, ...series.flat().map((p) => p.time))
  const lastYear = latest ? yearOf(latest) + 1 : new Date().getUTCFullYear()
  const firstYear = lastYear - Math.max(1, Math.round(years))
  const columns = lastYear - firstYear + 1
  const column = Math.max(0, width - YEAR_INSET) / columns
  const start = Date.UTC(firstYear, 0, 1)
  const x = (time: number) => (yearPosition(time) - firstYear) * column
  const shown = series.flat().filter((p) => p.time >= start)
  const max = Math.max(0, ...shown.map((p) => p.value))
  const ticks = niceTicks(0, max > 0 ? max : 1, TICK_COUNT)
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const y = (value: number) => (hi > lo ? BASE - ((value - lo) / (hi - lo)) * SPAN : BASE)
  const lines: Line[] = series.map((points) => points.map((p) => ({ time: p.time, value: p.value, x: x(p.time), y: y(p.value) })))
  // a solid line at each tick (the lowest one the axis) and a dashed one halfway between each two
  const grid = ticks.flatMap((tick, i) => {
    const line = { key: `t${tick}`, y: y(tick) - 0.5, kind: i === 0 ? "axis" : "tick" }
    return i < ticks.length - 1 ? [line, { key: `m${tick}`, y: y((tick + ticks[i + 1]) / 2) - 0.5, kind: "half" }] : [line]
  })
  const yearsShown = Array.from({ length: columns }, (_, i) => ({ year: firstYear + i, x: i * column, center: (i + 0.5) * column }))
  return { series, lines, start, firstYear, lastYear, column, ticks, y, grid, years: yearsShown }
}

/** Where the cursor's dots and segments sit at x: a dot on each line, segments between them, fading at both ends. */
function cursorAt(lines: Line[], x: number) {
  const dots = lines.map((line) => (line.length && x >= line[0].x - 0.01 && x <= line[line.length - 1].x + 0.01 ? smoothCurveAt(line)(x) : undefined))
  const sorted = dots.filter((d): d is number => d !== undefined).sort((a, b) => a - b)
  const edges = [-Infinity, ...sorted, Infinity]
  const segments = edges.slice(0, -1).map((top, i) => {
    const from = top === -Infinity ? 0 : top + MARKER / 2 + CURSOR_GAP
    const to = edges[i + 1] === Infinity ? CURSOR_END : edges[i + 1] - MARKER / 2 - CURSOR_GAP
    return { top: from, height: Math.max(0, to - from) }
  })
  return { dots, segments }
}

type TooltipText = { date: string; rows: { label: string; value: string; highlighted: boolean }[] }

/** The tooltip's lines. Rendered twice: visible (its amounts count) and as an invisible copy that is measured. */
function TooltipLines({ text, valueRefs }: { text: TooltipText; valueRefs?: React.RefObject<(HTMLSpanElement | null)[]> }) {
  return (
    <>
      <span className="typo-label-02-regular hug-w text-fg-soft">{text.date}</span>
      {text.rows.map((row, i) => (
        <span key={row.label} className="flex items-center gap-1.5">
          <ChartSwatch className={cn("h-5 w-1 transition-colors duration-300", row.highlighted ? "bg-primary-orange-500" : "bg-surface-subdued")} />
          <span
            ref={(node) => {
              if (valueRefs) valueRefs.current[i] = node
            }}
            className="typo-label-03-medium hug-w text-fg-loud"
          >
            {row.value}
          </span>
          <span className="typo-label-02-regular hug-w text-fg-soft">{row.label}</span>
        </span>
      ))}
    </>
  )
}

/** A stat on Background/Disable: its label, the number (counting to new values) and its change. */
function Stat({
  label,
  value,
  change,
  kind,
  format,
  locale,
}: {
  label: string
  value: number | undefined
  change: number | undefined
  /** How the entrance counts the number up. */
  kind: "money" | "percent"
  format: (value: number) => string
  locale: string
}) {
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  useCountUp(valueRef, value ?? 0, format, { enabled: value !== undefined, duration: 900 })
  return (
    <div data-slot="global-finance-market-forecast-chart-stat" className="flex min-w-0 flex-1 flex-col items-start gap-3 overflow-hidden rounded-2xl bg-surface-disable p-4">
      <p className="typo-label-02-medium hug-w -my-0.5 max-w-full truncate py-0.5 text-fg-soft">{label}</p>
      {/* the Figma text box is 30px tall for the 24px style, which centres the glyphs 3px lower */}
      <p
        ref={valueRef}
        data-slot="global-finance-market-forecast-chart-stat-value"
        data-value={value}
        data-format={kind}
        className="typo-heading-02-semibold hug-w leading-[30px] whitespace-nowrap text-fg-loud"
      >
        {value !== undefined ? format(value) : "–"}
      </p>
      {change !== undefined ? <ChartTrend value={change} fractionDigits={2} locale={locale} /> : <span aria-hidden className="h-3.5" />}
    </div>
  )
}

const badgeTones = {
  green: "border-primary-green-100 bg-primary-green-50 text-primary-green-500",
  red: "border-error-100 bg-error-50 text-error-500",
  blue: "border-primary-blue-100 bg-primary-blue-50 text-primary-blue-500",
  purple: "border-primary-purple-100 bg-primary-purple-50 text-primary-purple-500",
}

/**
 * "Global Finance Market Forecast Chart" from the Keitoto library: a market's assets under management from the first
 * year of the period to the forecast year, in three scenarios. The highlighted one is drawn in a green-to-orange
 * gradient, the others in grey; an orange cursor stands on the selected day (the latest, in Figma) with a ringed dot on
 * every line, and a band runs from the axis to the highlighted line's dot. Badges and stats read the highlighted
 * scenario on that day: its amount and growth over the year before, its compound annual growth since the axis' first
 * year and its forecast. Hover (or drag on touch) moves the cursor and shows a tooltip, a click or the arrow keys select
 * a day, a click on a line highlights its scenario, and the period menu shows 3, 5 or 7 years. Animated with anime.js:
 * the header and the stats come in counting up, the grid draws, the lines draw themselves, the band sweeps in behind
 * them and the cursor grows out of the highlighted line's dot; the cursor rides along the lines to a new day, a new
 * highlight cross-fades the lines while the numbers count, and a new period stretches the lines to the new axis.
 */
function GlobalFinanceMarketForecastChart({
  title = "Global finance market overview",
  description,
  scenarios = sampleGlobalFinanceMarketScenarios,
  highlighted: highlightedProp,
  defaultHighlighted = 0,
  onHighlightedChange,
  selected: selectedProp,
  defaultSelected,
  onSelectedChange,
  periods = defaultPeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  aumLabel = "Global AUM",
  growthLabel = "Market growth",
  forecastLabel = "Forecast",
  yoyLabel = "YoY Growth",
  amountLabel = "AUM",
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: GlobalFinanceMarketForecastChartProps) {
  const [periodValue, setPeriod] = useControllableState({
    value: periodProp,
    defaultValue: defaultPeriod ?? periods[periods.length - 1]?.value ?? "",
    onChange: onPeriodChange,
  })
  const period = periods.find((option) => option.value === periodValue) ?? periods[periods.length - 1] ?? { value: "", label: "", years: 7 }
  const [highlightValue, setHighlighted] = useControllableState({
    value: highlightedProp,
    defaultValue: defaultHighlighted,
    onChange: (index: number) => {
      if (scenarios[index]) onHighlightedChange?.(index, scenarios[index])
    },
  })
  const highlighted = scenarios.length ? Math.min(Math.max(Math.round(highlightValue), 0), scenarios.length - 1) : -1

  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const layout = React.useMemo(() => layoutChart(scenarios, period.years, width), [scenarios, period.years, width])
  const { series, lines, start, firstYear, lastYear, ticks, grid, years } = layout
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const dataKey = scenarios.map((s) => s.values.map((p) => `${p.date}=${p.value}`).join(",")).join("|")
  const ticksKey = ticks.join(";")
  const yearsKey = `${firstYear}-${lastYear}`

  // The cursor stops on the highlighted scenario's days inside the axis.
  const stops = React.useMemo(() => (lines[highlighted] ?? []).filter((p) => p.time >= start), [lines, highlighted, start])
  const n = stops.length
  const [selectedValue, setSelectedValue] = useControllableState<string | undefined>({ value: selectedProp, defaultValue: defaultSelected, onChange: (date) => date && onSelectedChange?.(date) })
  const nearestStop = React.useCallback(
    (time: number) => stops.reduce((best, p, i) => (Math.abs(p.time - time) < Math.abs(stops[best].time - time) ? i : best), 0),
    [stops],
  )
  const selected = n ? (selectedValue ? nearestStop(timeOf(selectedValue)) : n - 1) : -1
  const [hovered, setHovered] = React.useState<number | null>(null)
  const active = hovered !== null && hovered < n ? hovered : selected
  const tipVisible = hovered !== null
  const stop = stops[active]
  const cursorX = stop?.x ?? 0
  const cursor = React.useMemo(() => cursorAt(lines, cursorX), [lines, cursorX])
  const bandBottom = cursor.dots[highlighted]

  // What the badges and the stats read: the highlighted scenario on the selected day.
  const chosen = stops[selected]
  const values = series[highlighted] ?? []
  const amount = chosen?.value
  const yearAgo = chosen ? valueOn(values, yearsBefore(chosen.time, 1)) : undefined
  const yoy = amount !== undefined && yearAgo ? (amount / yearAgo - 1) * 100 : undefined
  const first = valueOn(values, start) ?? values.find((p) => p.time >= start)?.value
  // compound annual growth since the axis' first day (plain growth for less than a year, which annualising would blow up)
  const cagrAt = (time: number, value: number | undefined) => {
    const years = yearPosition(time) - firstYear
    if (value === undefined || !first || years <= 0) return undefined
    return ((value / first) ** (1 / Math.max(1, years)) - 1) * 100
  }
  const growth = chosen ? cagrAt(chosen.time, amount) : undefined
  const growthBefore = chosen ? cagrAt(yearsBefore(chosen.time, 1), yearAgo) : undefined
  const growthChange = growth !== undefined && growthBefore !== undefined ? growth - growthBefore : undefined
  const forecast = scenarios[highlighted]?.forecast
  const latestValue = values[values.length - 1]?.value
  const forecastChange = forecast !== undefined && latestValue ? (forecast / latestValue - 1) * 100 : undefined
  const yy = (year: number) => String(year).slice(-2)
  const selectedYear = chosen ? yearOf(chosen.time) : lastYear - 1

  const money = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency, minimumFractionDigits: 1 }), [locale, currency])
  const percent = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])
  const fullDate = (time: number) => formatDay(isoDay(time), { month: "short", day: "numeric", year: "numeric" }, locale)

  const tooltip: TooltipText | undefined = stop
    ? {
        date: fullDate(stop.time),
        rows: scenarios.map((s, i) => {
          const value = valueOn(series[i] ?? [], stop.time)
          return { label: s.label, value: value !== undefined ? money(value) : "–", highlighted: i === highlighted }
        }),
      }
    : undefined
  const tipValues = scenarios.map((_, i) => (stop ? (valueOn(series[i] ?? [], stop.time) ?? 0) : 0))

  // The tooltip sits right of the cursor (left of it near the right edge), its first value row level with the highest
  // dot. Its size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 150, height: 96 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const flipped = cursorX + MARKER / 2 + TIP_GAP + tipWidth > width
  const tipLeft = Math.round(flipped ? cursorX - MARKER / 2 - TIP_GAP - tipWidth : cursorX + MARKER / 2 + TIP_GAP)
  const highest = Math.min(...cursor.dots.filter((d): d is number => d !== undefined), PLOT_HEIGHT / 2)
  const tipTop = Math.round(Math.min(Math.max(highest - TIP_ROW, 0), Math.max(0, PLOT_HEIGHT - tipHeight)))

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const svgRef = React.useRef<SVGSVGElement>(null)
  const bandRef = React.useRef<SVGRectElement>(null)
  const cursorRef = React.useRef<HTMLDivElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRefs = React.useRef<(HTMLSpanElement | null)[]>([])
  const ids = React.useId().replace(/[^\w-]/g, "")
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const linePaths = () => Array.from(root.current?.querySelectorAll<SVGPathElement>('[data-slot="global-finance-market-forecast-chart-line"]') ?? [])

  // Each of the tooltip's amounts counts to its new value.
  const tipFormat = React.useCallback((value: number) => money(value), [money])
  const tipCounters = React.useRef<JSAnimation[]>([])
  const lastTip = React.useRef(tipValues)
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = tipValues
    if (reduced) return
    tipValues.forEach((value, i) => {
      const el = tipValueRefs.current[i]
      const from = before[i]
      if (!el || from === undefined || from === value) return
      tipCounters.current[i]?.cancel()
      const counter = { n: from }
      tipCounters.current[i] = animate(counter, { n: value, duration: 400, ease: "outExpo", onUpdate: () => (el.textContent = tipFormat(counter.n)), onComplete: () => (el.textContent = tipFormat(value)) })
    })
  })

  // Paints the cursor, its dots and the band at x (the entrance and the rides draw in between React's renders).
  const latestLayout = React.useRef({ lines, highlighted, cursorX })
  useIsomorphicLayoutEffect(() => {
    latestLayout.current = { lines, highlighted, cursorX }
  })
  const paintCursor = React.useCallback((x: number) => {
    const { lines, highlighted, cursorX } = latestLayout.current
    const el = cursorRef.current
    const band = bandRef.current
    const geometry = cursorAt(lines, x)
    if (el) {
      el.style.transform = `translateX(${x - cursorX}px)`
      el.querySelectorAll<HTMLElement>('[data-slot="global-finance-market-forecast-chart-segment"]').forEach((segment, i) => {
        const part = geometry.segments[i]
        segment.style.top = `${part?.top ?? 0}px`
        segment.style.height = `${part?.height ?? 0}px`
      })
      el.querySelectorAll<HTMLElement>('[data-slot="global-finance-market-forecast-chart-dot"]').forEach((dot, i) => {
        const y = geometry.dots[i]
        dot.style.top = `${(y ?? 0) - MARKER / 2}px`
        dot.style.visibility = y === undefined ? "hidden" : ""
      })
    }
    const bottom = geometry.dots[highlighted]
    if (band) {
      band.setAttribute("width", String(Math.max(0, x)))
      band.setAttribute("height", String(Math.max(0, (bottom ?? GRID_TOP) - GRID_TOP)))
    }
  }, [])
  /** Puts everything back where React renders it (the positions it renders are the final ones). */
  const settleCursor = React.useCallback(() => {
    paintCursor(latestLayout.current.cursorX)
    cursorRef.current?.style.removeProperty("transform")
  }, [paintCursor])

  // The numbers in the badges and the stats, and what the entrance counts them from.
  const aumText = amount !== undefined ? money(amount) : "–"
  const counted = { amount: amount ?? 0, forecast: forecast ?? 0, growth: growth ?? 0, yoy: yoy ?? 0 }
  const counts = React.useRef(counted)
  useIsomorphicLayoutEffect(() => {
    counts.current = counted
  })
  const yoyRef = React.useRef<HTMLSpanElement>(null)
  const aumRef = React.useRef<HTMLSpanElement>(null)
  const forecastBadgeRef = React.useRef<HTMLSpanElement>(null)
  useCountUp(yoyRef, yoy ?? 0, percent, { enabled: yoy !== undefined, duration: 900 })
  useCountUp(aumRef, amount ?? 0, money, { enabled: amount !== undefined, duration: 900 })
  useCountUp(forecastBadgeRef, forecast ?? 0, money, { enabled: forecast !== undefined, duration: 900 })

  // Entrance, once the card is in view: the title, the period button and the badges come in, the stats rise and count
  // up, the grid draws (the rows across, the year lines up) and the labels follow, the lines draw themselves left to
  // right with the band sweeping in under the highlighted one, the cursor grows out of the highlighted line's dot as its
  // tip gets there and the other dots pop.
  useChartEntrance(root, (timeline) => {
    const paths = linePaths()
    const band = bandRef.current
    const cursorEl = cursorRef.current
    const { lines, highlighted, cursorX } = latestLayout.current
    const line = lines[highlighted] ?? []
    const total = line.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) : 0), 0)
    let reach = 0
    for (let i = 1; i < line.length && line[i].x <= cursorX + 0.01; i++) reach += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y)
    // inOutSine reaches `reach` of the length after acos(1 - 2·reach) / π of its duration
    const arrive = DRAW_AT + (total ? Math.acos(1 - 2 * Math.min(1, reach / total)) / Math.PI : 1) * DRAW_DURATION
    const counter = { t: 0 }
    const texts = [yoyRef.current, aumRef.current, forecastBadgeRef.current]
    const count = () => {
      const now = counts.current
      if (texts[0]) texts[0].textContent = percent(now.yoy * counter.t)
      if (texts[1]) texts[1].textContent = money(now.amount * counter.t)
      if (texts[2]) texts[2].textContent = money(now.forecast * counter.t)
      all('[data-slot="global-finance-market-forecast-chart-stat-value"]').forEach((el) => {
        const value = Number(el.dataset.value)
        if (Number.isFinite(value)) el.textContent = el.dataset.format === "percent" ? percent(value * counter.t) : money(value * counter.t)
      })
    }
    count()
    timeline
      .add(all('[data-slot="global-finance-market-forecast-chart-heading"] > *, [data-slot="global-finance-market-forecast-chart-header"] > button'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 700, ease: "outExpo", delay: stagger(80) }, 0)
      .add(all('[data-slot="global-finance-market-forecast-chart-badge"]'), { opacity: { from: 0 }, scale: { from: 0.85 }, duration: 600, ease: "outBack(1.7)", delay: stagger(80) }, 160)
      .add(all('[data-slot="global-finance-market-forecast-chart-stat"]'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 700, ease: "outExpo", delay: stagger(90) }, 220)
      .add(counter, { t: [0, 1], duration: 1500, ease: "outExpo", onUpdate: count }, 260)
      .add(all('[data-slot="global-finance-market-forecast-chart-row"]'), { x2: { from: 0 }, duration: 900, ease: "outQuad", delay: stagger(35) }, 250)
      .add(all('[data-slot="global-finance-market-forecast-chart-column"]'), { y1: { from: PLOT_HEIGHT }, duration: 800, ease: "outQuad", delay: stagger(40) }, 300)
      .add(all('[data-slot="global-finance-market-forecast-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 350)
      .add(all('[data-slot="global-finance-market-forecast-chart-year"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 400)
    for (const path of paths) timeline.add(svg.createDrawable(path), { draw: ["0 0", "0 1"], duration: DRAW_DURATION, ease: "inOutSine" }, DRAW_AT)
    if (band) timeline.add(band, { scaleX: { from: 0 }, duration: arrive - DRAW_AT, ease: "inOutSine" }, DRAW_AT)
    if (cursorEl) {
      timeline
        .add(cursorEl.querySelectorAll('[data-slot="global-finance-market-forecast-chart-segment"] > span'), { scaleY: { from: 0 }, duration: 700, ease: "outExpo" }, arrive - 100)
        .add(cursorEl.querySelectorAll('[data-slot="global-finance-market-forecast-chart-dot"] > span'), { scale: { from: 0 }, duration: 500, ease: "outBack(2.2)", delay: stagger(70) }, arrive - 200)
    }
    return () => {
      // createDrawable leaves its dash attributes (revert sets them to "hidden"): give the plain lines back
      for (const path of paths) for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) path.removeAttribute(attribute)
      const now = counts.current
      if (texts[0]) texts[0].textContent = percent(now.yoy)
      if (texts[1]) texts[1].textContent = money(now.amount)
      if (texts[2]) texts[2].textContent = money(now.forecast)
      all('[data-slot="global-finance-market-forecast-chart-stat-value"]').forEach((el) => {
        const value = Number(el.dataset.value)
        if (Number.isFinite(value)) el.textContent = el.dataset.format === "percent" ? percent(value) : money(value)
      })
    }
  })

  // A new day sends the cursor riding along the lines (its dots follow the curves, the band stretches after it) and
  // slides the tooltip over; when the tooltip changes sides it pops in again. A new highlight moves the band's edge to
  // the newly highlighted line.
  const drawnX = React.useRef(cursorX)
  const ride = React.useRef<JSAnimation | null>(null)
  const lastSelection = React.useRef({ cursorX, width, dataKey, yearsKey, highlighted, bandBottom, tipLeft, tipTop, flipped })
  useIsomorphicLayoutEffect(() => {
    const before = lastSelection.current
    lastSelection.current = { cursorX, width, dataKey, yearsKey, highlighted, bandBottom, tipLeft, tipTop, flipped }
    const tip = tipRef.current
    const band = bandRef.current
    if (reduced || before.width !== width) {
      ride.current?.cancel()
      drawnX.current = cursorX
      settleCursor()
      return
    }
    // new data or a new period: the morph below moves the cursor with the lines
    if (before.dataKey !== dataKey || before.yearsKey !== yearsKey) return
    if (tip && tipVisible && (before.tipLeft !== tipLeft || before.tipTop !== tipTop || before.flipped !== flipped)) {
      if (before.flipped !== flipped) animate(tip, { opacity: [0, 1], scale: [0.94, 1], duration: 300, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      else animate(tip, { translateX: [before.tipLeft - tipLeft, 0], translateY: [before.tipTop - tipTop, 0], duration: RIDE, ease: "outExpo", onComplete: releaseStyles("transform") })
    }
    const from = drawnX.current
    if (from === cursorX) {
      if (band && before.highlighted !== highlighted && before.bandBottom !== undefined && bandBottom !== undefined)
        animate(band, { height: [Math.max(0, before.bandBottom - GRID_TOP), Math.max(0, bandBottom - GRID_TOP)], duration: 600, ease: "outExpo" })
      return
    }
    const state = { x: from }
    ride.current?.cancel()
    paintCursor(from)
    ride.current = animate(state, {
      x: cursorX,
      duration: RIDE,
      ease: "outExpo",
      onUpdate: () => {
        drawnX.current = state.x
        paintCursor(state.x)
      },
      onComplete: () => {
        drawnX.current = cursorX
        settleCursor()
      },
    })
  }, [cursorX, width, dataKey, yearsKey, highlighted, bandBottom, tipLeft, tipTop, flipped, reduced])

  // A new period stretches every line to the new axis (each point slides to its new place; the clip hides the ones
  // before the axis start) while the cursor rides with them; new data morphs from the lines on screen.
  const shown = React.useRef<{ lines: Line[]; key: string; years: string }>({ lines, key: dataKey, years: yearsKey })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = shown.current
    shown.current = { lines, key: dataKey, years: yearsKey }
    if (before.key === dataKey && before.years === yearsKey) return
    const paths = linePaths()
    morph.current?.cancel()
    morph.current = null
    if (reduced) return
    const sameData = before.key === dataKey
    const pairs = lines.map((line, i) => {
      const old = before.lines[i] ?? []
      if (sameData && old.length === line.length) return { from: old, to: line }
      // other data: start from the old line read at the new points' x (or flat on the axis)
      const at = old.length ? smoothCurveAt(old) : () => BASE
      return { from: line.map((p) => ({ ...p, y: at(p.x) })), to: line }
    })
    const startX = drawnX.current
    const state = { t: 0 }
    const frame = (t: number) => {
      const current = pairs.map(({ from, to }) => to.map((p, k) => ({ ...p, x: from[k].x + (p.x - from[k].x) * t, y: from[k].y + (p.y - from[k].y) * t })))
      paths.forEach((path) => {
        const i = Number(path.dataset.index)
        if (current[i]) path.setAttribute("d", smoothPath(current[i]))
      })
      latestLayout.current = { ...latestLayout.current, lines: current }
      const x = startX + (cursorX - startX) * t
      drawnX.current = x
      paintCursor(x)
    }
    ride.current?.cancel()
    frame(0)
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => frame(state.t),
      onComplete: () => {
        morph.current = null
        paths.forEach((path) => {
          const i = Number(path.dataset.index)
          if (lines[i]) path.setAttribute("d", smoothPath(lines[i]))
        })
        latestLayout.current = { lines, highlighted, cursorX }
        drawnX.current = cursorX
        settleCursor()
      },
    })
  }, [dataKey, yearsKey, width, reduced])
  React.useEffect(
    () => () => {
      ride.current?.cancel()
      morph.current?.cancel()
      tipCounters.current.forEach((counter) => counter.cancel())
    },
    [],
  )

  // New ticks or a new axis fade their labels in again.
  const lastLabels = React.useRef({ ticksKey, yearsKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = { ticksKey, yearsKey }
    if (reduced) return
    if (before.ticksKey !== ticksKey)
      animate(all('[data-slot="global-finance-market-forecast-chart-tick"]'), { opacity: [0, 1], translateX: [-4, 0], duration: 450, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (before.yearsKey !== yearsKey) {
      animate(all('[data-slot="global-finance-market-forecast-chart-year"] > span'), { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(30), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      animate(all('[data-slot="global-finance-market-forecast-chart-column"]'), { opacity: [0, 1], duration: 500, ease: "outQuad", onComplete: releaseStyles("opacity") })
    }
  }, [ticksKey, yearsKey, reduced])

  // The tooltip pops in when the pointer comes over the plot and fades out when it leaves.
  const lastVisible = React.useRef(tipVisible)
  useIsomorphicLayoutEffect(() => {
    const before = lastVisible.current
    lastVisible.current = tipVisible
    const tip = tipRef.current
    if (!tip || reduced || before === tipVisible) return
    if (tipVisible) animate(tip, { opacity: [0, 1], scale: [0.94, 1], translateY: [6, 0], duration: 350, ease: "outBack(1.6)", onComplete: releaseStyles("opacity", "transform") })
    else animate(tip, { opacity: [1, 0], duration: 200, ease: "outQuad", onComplete: releaseStyles("opacity") })
  }, [tipVisible, reduced])

  const select = (index: number) => {
    const target = stops[Math.min(Math.max(index, 0), n - 1)]
    if (target) setSelectedValue(isoDay(target.time))
  }
  const highlight = (index: number) => {
    if (index >= 0 && index < scenarios.length && index !== highlighted) setHighlighted(index)
  }
  // Pointer positions in the plot's own pixels (the live demo may scale the card with CSS zoom).
  const pointAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    return { x: (event.clientX - box.left) / zoom, y: (event.clientY - box.top) / zoom }
  }
  const stopAt = (x: number) => (n ? stops.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(stops[best].x - x) ? i : best), 0) : null)
  /** The line within SNAP of the point, the nearest first. */
  const lineAt = (x: number, y: number) => {
    let best = -1
    let distance = SNAP
    lines.forEach((line, i) => {
      if (!line.length || x < line[0].x - SNAP || x > line[line.length - 1].x + SNAP) return
      const d = Math.abs(smoothCurveAt(line)(Math.min(Math.max(x, line[0].x), line[line.length - 1].x)) - y)
      if (d <= distance) {
        best = i
        distance = d
      }
    })
    return best
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setHovered(null)
      return
    }
    const page = 12
    const next = { ArrowRight: selected + 1, ArrowLeft: selected - 1, PageUp: selected + page, PageDown: selected - page, Home: 0, End: n - 1 }[event.key]
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      // up and down step through the scenarios, from the highest line to the lowest
      event.preventDefault()
      const order = scenarios.map((_, i) => i).sort((a, b) => (cursor.dots[a] ?? Infinity) - (cursor.dots[b] ?? Infinity))
      const at = order.indexOf(highlighted)
      highlight(order[Math.min(Math.max(at + (event.key === "ArrowDown" ? 1 : -1), 0), order.length - 1)])
      return
    }
    if (next === undefined || !n) return
    event.preventDefault()
    setHovered(null)
    select(next)
  }

  const periodLabel = period.label
  const valueText = chosen ? `${fullDate(chosen.time)}: ${scenarios.map((s, i) => `${s.label}${i === highlighted ? " (highlighted)" : ""} ${money(valueOn(series[i] ?? [], chosen.time) ?? 0)}`).join(", ")}` : undefined
  const gridDash = fittedDash(width, 5, 5)
  const highlightedLine = lines[highlighted] ?? []
  const gradientFrom = highlightedLine[0]?.x ?? 0
  const gradientTo = highlightedLine[highlightedLine.length - 1]?.x ?? width

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-0 p-0", className)} {...props}>
      {/* Figma "Card Header": 20px padding and a 1px Border/Soft line inside along the bottom */}
      <div className="flex flex-col gap-3 border-b border-border-soft px-5 pt-5 pb-[19px]">
        <div data-slot="global-finance-market-forecast-chart-header" className="flex items-center justify-between gap-4">
          <div data-slot="global-finance-market-forecast-chart-heading" className="flex min-w-0 flex-1 flex-col items-start gap-2">
            {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
            <p className="typo-heading-01-semibold -my-0.5 w-full truncate py-0.5 text-fg-loud">{title}</p>
            <p className="typo-label-02-medium hug-w -my-0.5 max-w-full truncate py-0.5 text-fg-soft">{description ?? `${firstYear}-${lastYear}`}</p>
          </div>
          <ChartMenu>
            <ChartMenuTrigger {...{ asChild: true }}>
              <ChartButton corner="rounded" aria-label={`Period: ${periodLabel}`} className={cn("group/trigger text-fg-normal", RING)}>
                <CalendarSolidIcon />
                {periodLabel}
                <ChevronDownIcon className="transition-transform duration-200 group-data-[state=open]/trigger:rotate-180" />
              </ChartButton>
            </ChartMenuTrigger>
            <ChartMenuContent>
              <ChartMenuRadioGroup
                value={period.value}
                onValueChange={(next) => {
                  setHovered(null)
                  setPeriod(next)
                }}
              >
                {periods.map((option) => (
                  <ChartMenuRadioItem key={option.value} value={option.value}>
                    {option.label}
                  </ChartMenuRadioItem>
                ))}
              </ChartMenuRadioGroup>
            </ChartMenuContent>
          </ChartMenu>
        </div>
        {/* Figma "Change Badge"s: pills with a 1px inside stroke, Label/01 Medium */}
        <div className="flex flex-wrap items-start gap-3">
          <Badge tone={yoy !== undefined && yoy < 0 ? "red" : "green"}>
            <span ref={yoyRef}>{yoy !== undefined ? percent(yoy) : "–"}</span> {yoyLabel}
          </Badge>
          <Badge tone="blue">
            <span ref={aumRef}>{aumText}</span> {amountLabel}’{yy(selectedYear)}
          </Badge>
          {forecast !== undefined && (
            <Badge tone="purple">
              <span ref={forecastBadgeRef}>{money(forecast)}</span> {amountLabel}’{yy(lastYear)}
            </Badge>
          )}
        </div>
      </div>

      {/* Figma "Stats": three equal tiles 12px apart; they wrap when the card gets too narrow for the amounts */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 p-5">
        <Stat label={`${aumLabel}’${yy(selectedYear)}`} value={amount} change={yoy} kind="money" format={money} locale={locale} />
        <Stat label={growthLabel} value={growth} change={growthChange} kind="percent" format={percent} locale={locale} />
        <Stat label={`${lastYear} ${forecastLabel}`} value={forecast} change={forecastChange} kind="money" format={money} locale={locale} />
      </div>

      <div className="flex items-start gap-2 p-5">
        {/* Figma "Y Axis Labels": 38px wide, spread over the plot's height, left-aligned */}
        <div aria-hidden className="hug-w flex min-w-[38px] shrink-0 flex-col justify-between" style={{ height: PLOT_HEIGHT }}>
          {[...ticks].reverse().map((tick) => (
            <span key={tick} data-slot="global-finance-market-forecast-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
              {formatCompactCurrency(tick, { locale, currency })}
            </span>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div
              ref={plotRef}
              data-slot="global-finance-market-forecast-chart-plot"
              className="relative"
              style={{ height: PLOT_HEIGHT }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") setHovered(null)
              }}
            >
              <svg ref={svgRef} aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <defs>
                  {/* Figma: green-400 on the left, yellow-400 a quarter of the way, orange-400 at the line's end */}
                  <linearGradient id={`${ids}-line`} gradientUnits="userSpaceOnUse" x1={gradientFrom} x2={gradientTo} y1="0" y2="0">
                    <stop offset="0" style={{ stopColor: "var(--primary-green-400)" }} />
                    <stop offset="0.2692" style={{ stopColor: "var(--primary-yellow-400)" }} />
                    <stop offset="1" style={{ stopColor: "var(--primary-orange-400)" }} />
                  </linearGradient>
                  {/* Figma "Rectangle": orange-500 at 12% on the right, fading to 40% of that on the left */}
                  <linearGradient id={`${ids}-band`} x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0" style={{ stopColor: "var(--primary-orange-500)", stopOpacity: 0.048 }} />
                    <stop offset="1" style={{ stopColor: "var(--primary-orange-500)", stopOpacity: 0.12 }} />
                  </linearGradient>
                  {/* the lines are clipped to the plot (with room for their round caps), so a shorter period hides the years before it */}
                  <clipPath id={`${ids}-clip`}>
                    <rect x={-LINE_WIDTH / 2} y={-LINE_WIDTH} width={width + LINE_WIDTH} height={PLOT_HEIGHT + 2 * LINE_WIDTH} />
                  </clipPath>
                </defs>
                {/* Figma "Grid Lines": 1px over [y - 1, y]; Border/Soft at each tick, dashed 5/5 between them, the axis Border/Sub */}
                {grid.map((line) => (
                  <line
                    key={line.key}
                    data-slot="global-finance-market-forecast-chart-row"
                    x1={0}
                    x2={width}
                    y1={line.y}
                    y2={line.y}
                    className={line.kind === "axis" ? "stroke-border-sub" : "stroke-border-soft"}
                    {...(line.kind === "half" ? gridDash : {})}
                  />
                ))}
                {/* a 1px line over [x, x + 1] at the start of every year, the first one the axis (Border/Sub) */}
                {years.map((column, i) => (
                  <line
                    key={column.year}
                    data-slot="global-finance-market-forecast-chart-column"
                    x1={column.x + 0.5}
                    x2={column.x + 0.5}
                    y1={0}
                    y2={PLOT_HEIGHT}
                    className={i === 0 ? "stroke-border-sub" : "stroke-border-soft"}
                  />
                ))}
                {stop && bandBottom !== undefined && (
                  <rect
                    ref={bandRef}
                    data-slot="global-finance-market-forecast-chart-band"
                    x={0}
                    y={GRID_TOP}
                    width={Math.max(0, cursorX)}
                    height={Math.max(0, bandBottom - GRID_TOP)}
                    fill={`url(#${ids}-band)`}
                    className="origin-left [transform-box:fill-box]"
                  />
                )}
                <g clipPath={`url(#${ids}-clip)`}>
                  {/* Figma "Chart Line": 4px, round caps; Background/Subdued, the highlighted scenario's gradient over it */}
                  {lines.map((line, i) => (
                    <path
                      key={`grey-${i}`}
                      data-slot="global-finance-market-forecast-chart-line"
                      data-index={i}
                      d={smoothPath(line)}
                      fill="none"
                      strokeWidth={LINE_WIDTH}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="stroke-surface-subdued"
                    />
                  ))}
                  {lines.map((line, i) => (
                    <path
                      key={`colour-${i}`}
                      data-slot="global-finance-market-forecast-chart-line"
                      data-index={i}
                      d={smoothPath(line)}
                      fill="none"
                      stroke={`url(#${ids}-line)`}
                      strokeWidth={LINE_WIDTH}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={cn("transition-opacity duration-500", i === highlighted ? "opacity-100" : "opacity-0")}
                    />
                  ))}
                </g>
              </svg>

              {stop && (
                // Figma "Stacked Bar": 4px segments in orange-500 between the dots (the top one fading in from orange-50,
                // the bottom one out to it), each dot white inside a 2px orange-100 and a 2px orange-500 ring
                <div
                  ref={cursorRef}
                  aria-hidden
                  data-slot="global-finance-market-forecast-chart-cursor"
                  className="pointer-events-none absolute top-0"
                  style={{ left: Math.floor(cursorX) - MARKER / 2, width: MARKER, height: CURSOR_END }}
                >
                  <div className="absolute inset-0" style={{ transform: `translateX(${cursorX - Math.floor(cursorX)}px)` }}>
                    {cursor.segments.map((segment, i) => (
                      <span
                        key={`segment-${i}`}
                        data-slot="global-finance-market-forecast-chart-segment"
                        className="absolute"
                        style={{ left: (MARKER - CURSOR_WIDTH) / 2, width: CURSOR_WIDTH, top: segment.top, height: segment.height }}
                      >
                        <span
                          className={cn(
                            "block size-full",
                            // Figma paints later effects on top; CSS paints the first shadow on top
                            "shadow-[0_2px_3.6px_rgb(0_0_0/0.06),0_4px_14.4px_rgb(0_0_0/0.08)]",
                            i === 0
                              ? "origin-bottom bg-linear-to-b from-primary-orange-50 to-primary-orange-500"
                              : i === cursor.segments.length - 1
                                ? "origin-top bg-linear-to-b from-primary-orange-500 to-primary-orange-50"
                                : "bg-primary-orange-500",
                          )}
                        />
                      </span>
                    ))}
                    {cursor.dots.map((y, i) => (
                      <span
                        key={`dot-${i}`}
                        data-slot="global-finance-market-forecast-chart-dot"
                        className="absolute left-0 size-3"
                        style={{ top: (y ?? 0) - MARKER / 2, visibility: y === undefined ? "hidden" : undefined }}
                      >
                        <span
                          className={cn(
                            "block size-full rounded-full bg-surface-white",
                            // Figma paints later effects on top; CSS paints the first shadow on top
                            "shadow-[inset_0_0_0_2px_var(--primary-orange-100),0_0_0_2px_var(--primary-orange-500),0_4px_7.2px_rgb(0_0_0/0.06),0_8px_28.8px_rgb(0_0_0/0.08)]",
                          )}
                        />
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div
                role="slider"
                tabIndex={n ? 0 : -1}
                aria-label={`${title}: day`}
                aria-orientation="horizontal"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, n - 1)}
                aria-valuenow={Math.max(0, selected)}
                aria-valuetext={valueText}
                aria-keyshortcuts="ArrowUp ArrowDown"
                data-slot="global-finance-market-forecast-chart-scrubber"
                onPointerMove={(event) => setHovered(stopAt(pointAt(event).x))}
                onPointerDown={(event) => {
                  if (event.pointerType !== "mouse") setHovered(stopAt(pointAt(event).x))
                }}
                onPointerUp={(event) => {
                  if (event.button !== 0) return
                  const point = pointAt(event)
                  const index = stopAt(point.x)
                  if (index !== null) select(index)
                  const line = lineAt(point.x, point.y)
                  if (line >= 0) highlight(line)
                }}
                onKeyDown={onKeyDown}
                onBlur={() => setHovered(null)}
                className={cn("absolute inset-0 cursor-pointer touch-pan-y rounded-lg outline-none focus-visible:ring-2", RING)}
              />

              {tooltip && (
                <div
                  ref={tipRef}
                  aria-hidden
                  data-slot="global-finance-market-forecast-chart-tooltip"
                  className={cn(
                    "pointer-events-none absolute flex flex-col items-start gap-2 overflow-hidden rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap",
                    // Figma paints later effects on top; CSS paints the first shadow on top
                    "shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                    !tipVisible && "opacity-0",
                  )}
                  style={{ left: tipLeft, top: tipTop }}
                >
                  <TooltipLines text={tooltip} valueRefs={tipValueRefs} />
                </div>
              )}
              {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
              {tooltip && (
                <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                  <TooltipLines text={tooltip} />
                </span>
              )}
            </div>

          {/* each year's label centred under its column */}
          <div aria-hidden className="relative h-3.5">
            {years.map((column) => (
              <span key={column.year} data-slot="global-finance-market-forecast-chart-year" className="absolute top-0" style={{ left: column.center }}>
                <span className="typo-label-02-regular block -translate-x-1/2 whitespace-nowrap text-fg-soft">{column.year}</span>
              </span>
            ))}
          </div>
        </div>

        {/* the scenarios for keyboards and screen readers (a click on a line does the same) */}
        <div role="radiogroup" aria-label={`${title}: scenario`} className="sr-only">
          {scenarios.map((s, i) => (
            <button key={s.label} type="button" role="radio" aria-checked={i === highlighted} tabIndex={i === highlighted ? 0 : -1} onClick={() => highlight(i)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

/** Figma "Change Badge": a pill on the tone's 50 step inside a 1px 100-step stroke, the text in its 500 step. */
function Badge({ tone, children }: { tone: keyof typeof badgeTones; children: React.ReactNode }) {
  return (
    <span
      data-slot="global-finance-market-forecast-chart-badge"
      className={cn("inline-flex items-center rounded-full border px-[7px] py-[5px] typo-label-01-medium whitespace-nowrap transition-colors duration-300", badgeTones[tone])}
    >
      {/* hug-w: whole-pixel widths, like Figma's text boxes */}
      <span className="hug-w">{children}</span>
    </span>
  )
}

export {
  GlobalFinanceMarketForecastChart,
  sampleGlobalFinanceMarketScenarios,
  type GlobalFinanceMarketForecastChartProps,
  type GlobalFinanceMarketForecastPeriod,
  type GlobalFinanceMarketPoint,
  type GlobalFinanceMarketScenario,
}
