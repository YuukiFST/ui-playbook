"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartCard } from "@/components/ui/chart-card"
import { BarChartIcon, CurrencyDollarCircleIcon, ShoppingBagIcon } from "@/components/ui/chart-icons"
import { ChartSegmentedControl } from "@/components/ui/chart-segmented-control"
import { ChartTrend } from "@/components/ui/chart-trend"
import { releaseStyles, useChartEntrance, useCountUp, useInView, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatNumber } from "@/lib/chart-format"
import { seededRandom } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type FinanceOverviewDivergingBarColor = "blue" | "orange" | "green" | "purple" | "yellow"

/** A row of the comparison table: the previous and the current period side by side, and the change between them. */
type FinanceOverviewDivergingBarMetric = {
  key: string
  label: string
  /** The 20px glyph in the round tile. */
  icon?: React.ReactNode
  color?: FinanceOverviewDivergingBarColor
  previous: number
  current: number
  /** "currency": whole amounts ($2,747); "price": with cents ($33.10); "number": a count (83). */
  format?: "currency" | "price" | "number"
}

/** One segment of the Day / Week / Month control: the two periods it compares and the bars that split them. */
type FinanceOverviewDivergingBarPeriod = {
  value: string
  /** The segment's label. */
  label: string
  /** The current period's name ("Today") and the previous one's ("Yesterday"). */
  currentLabel: string
  previousLabel: string
  /** One per bar, oldest first: its name in the tooltip and for screen readers ("12 PM"). */
  buckets: string[]
  /** The current period's amount per bucket: the bars above the line. */
  current: number[]
  /** The previous period's amount per bucket: the bars below it. */
  previous: number[]
  /** The total of the period before the previous one: the previous total's change is measured against it. */
  earlier?: number
  /** The range card's label. */
  rangeLabel?: string
  /** The comparison table's rows. */
  metrics?: FinanceOverviewDivergingBarMetric[]
  /** The bar highlighted when the period opens; the last one by default. */
  defaultIndex?: number
}

type FinanceOverviewDivergingBarChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title. */
  description?: string
  periods?: FinanceOverviewDivergingBarPeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The highlighted bar (an index into the period's buckets). Uncontrolled, it starts at the period's `defaultIndex`. */
  index?: number
  onIndexChange?: (index: number, period: FinanceOverviewDivergingBarPeriod) => void
  locale?: string
  currency?: string
}

type Bar = { x: number; up: number; down: number }

// Figma geometry ("Finance Overview Diverging Bar Chart" 1473:88498)
const BARS_LEFT = 106 // the bars start 106px into the content (further when the totals beside them are wider)…
const BARS_RIGHT = 12 // …and end 12px before its right edge
const BARS_TOP = 5
const BARS_WIDTH = 522
const HALF = 90 // the longest bar of either period, above or below the line
const AXIS_GAP = 4 // between the bars above the line and the bars below it
const BAR_WIDTH = 16 // at most; narrower when the buckets don't fit
const BAR_GAP = 6 // the least space between two bars
const STATS_GAP = 27 // between the totals and the bars
const STATS_WIDTH = 79 // Figma's widest total ("$2,246")
const DIVIDER_TOP = 102 // under the current total (82px) and 20px of space
// The lit bar's light: Figma "Marker", a 12 × 47 orange-500 ellipse blurred 24 (CSS blur(10.8px)) and added with
// plus-lighter, 2px in. It reaches 10px past the bottom of the bar above the line and starts 24px above the top of the
// bar below it (the bar clips it).
const GLOW_UP = -10
const GLOW_DOWN = -24
const TRACK = 608 // the range card's track at Figma's width
const TRACK_GAP = 2 // between the track's parts and the marker
const MIN_FILL = 2 // a narrower fill is left out
const TIP_GAP = 8 // between the lit pair and the tooltip
const TIP_PADDING_X = 24 // the tooltip's 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const BARS_AT = 220
const BAR_STAGGER = 25
const GROW = 900
const RIDE = 550
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange, like its bars

const tiles: Record<FinanceOverviewDivergingBarColor, string> = {
  blue: "bg-primary-blue-50 text-primary-blue-500 shadow-[0_0_0_1px_var(--primary-blue-100)]",
  orange: "bg-primary-orange-50 text-primary-orange-500 shadow-[0_0_0_1px_var(--primary-orange-100)]",
  green: "bg-primary-green-50 text-primary-green-500 shadow-[0_0_0_1px_var(--primary-green-100)]",
  purple: "bg-primary-purple-50 text-primary-purple-500 shadow-[0_0_0_1px_var(--primary-purple-100)]",
  yellow: "bg-primary-yellow-50 text-primary-yellow-500 shadow-[0_0_0_1px_var(--primary-yellow-100)]",
}
const PALETTE: FinanceOverviewDivergingBarColor[] = ["blue", "orange", "green", "purple", "yellow"]

const NONE: number[] = []
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const cents = (n: number) => Math.round(n * 100) / 100

/** `count` daily amounts around `mean`: a weekly rhythm (busier towards the weekend) and some noise. */
function dailyAmounts(seed: number, count: number, mean: number) {
  const random = seededRandom(seed)
  return Array.from({ length: count }, (_, i) => cents(mean * (1 + 0.2 * Math.sin(((i + 2) / 7) * 2 * Math.PI) + 0.42 * (random() - 0.5))))
}

/** The table of the sample: revenue (the bars' totals), the average order value and the orders behind it. */
function sampleMetrics(current: number[], previous: number[], orders: [number, number]): FinanceOverviewDivergingBarMetric[] {
  const revenue = [cents(sum(previous)), cents(sum(current))]
  return [
    { key: "revenue", label: "Total Revenue", icon: <CurrencyDollarCircleIcon />, color: "blue", previous: revenue[0], current: revenue[1], format: "currency" },
    { key: "order-value", label: "Avg. order value", icon: <BarChartIcon />, color: "orange", previous: revenue[0] / orders[0], current: revenue[1] / orders[1], format: "price" },
    { key: "transactions", label: "Transactions", icon: <ShoppingBagIcon />, color: "green", previous: orders[0], current: orders[1], format: "number" },
  ]
}

const HOURS = Array.from({ length: 24 }, (_, hour) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`)
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

// The Figma card: today's and yesterday's revenue per hour, each bar as long as Figma draws it (the longest, 90px, is
// $165.81) on a scale that keeps Figma's $2,747 for today. Yesterday adds up to $2,470.61, and the day before
// yesterday's $2,411.99 keeps Figma's +2.43% under it. 12 PM is lit, as drawn; the orders are Figma's 83 and 73.
const DAY_TODAY = [
  93.96, 145.55, 71.85, 110.54, 123.44, 145.55, 81.07, 97.65, 116.07, 90.28, 130.81, 145.55, 116.07, 165.81, 81.07, 145.54, 116.07, 152.92,
  57.11, 97.65, 116.07, 158.45, 116.07, 71.85,
]
const DAY_YESTERDAY = [
  71.85, 110.54, 130.81, 77.38, 152.92, 77.38, 93.96, 25.79, 165.81, 57.11, 86.59, 136.34, 93.96, 57.11, 110.54, 130.81, 121.6, 140.02,
  110.54, 57.11, 127.12, 143.71, 81.07, 110.54,
]
const WEEK_THIS = [2486.4, 2712.85, 2398.1, 2905.65, 3164.2, 3488.75, 3021.05]
const WEEK_LAST = [2310.25, 2544.6, 2471.3, 2688.15, 2932.4, 3205.9, 2847.4]
const MONTH_THIS = dailyAmounts(3, 30, 2690)
const MONTH_LAST = dailyAmounts(8, 30, 2575)

// Day is the Figma card; Week and Month are sample data (Month generated, seeded, so it is the same on every render).
const sampleFinanceOverviewDivergingBarPeriods: FinanceOverviewDivergingBarPeriod[] = [
  {
    value: "day",
    label: "Day",
    currentLabel: "Today",
    previousLabel: "Yesterday",
    buckets: HOURS,
    current: DAY_TODAY,
    previous: DAY_YESTERDAY,
    earlier: 2411.99,
    rangeLabel: "DAY’S RANGE",
    metrics: sampleMetrics(DAY_TODAY, DAY_YESTERDAY, [73, 83]),
    defaultIndex: 12,
  },
  {
    value: "week",
    label: "Week",
    currentLabel: "This week",
    previousLabel: "Last week",
    buckets: WEEKDAYS,
    current: WEEK_THIS,
    previous: WEEK_LAST,
    earlier: 18240,
    rangeLabel: "WEEK’S RANGE",
    metrics: sampleMetrics(WEEK_THIS, WEEK_LAST, [552, 571]),
  },
  {
    value: "month",
    label: "Month",
    currentLabel: "This month",
    previousLabel: "Last month",
    buckets: Array.from({ length: 30 }, (_, i) => `Day ${i + 1}`),
    current: MONTH_THIS,
    previous: MONTH_LAST,
    earlier: 74980,
    rangeLabel: "MONTH’S RANGE",
    metrics: sampleMetrics(MONTH_THIS, MONTH_LAST, [2236, 2318]),
  },
]

/**
 * Where the bars sit in a bar area `width` wide: 16px wide and spread from edge to edge (22px apart at Figma's width,
 * narrower when they don't fit with 6px between them), each as long as its amount over the longest amount of either
 * period, which reaches 90px.
 */
function layoutBars(current: number[], previous: number[], width: number) {
  const n = current.length
  const max = Math.max(0, ...current, ...previous)
  const barWidth = Math.max(1, n > 0 ? Math.min(BAR_WIDTH, (width - (n - 1) * BAR_GAP) / n) : BAR_WIDTH)
  const spacing = n > 1 ? (width - barWidth) / (n - 1) : 0
  const length = (value: number) => (max > 0 ? (Math.max(0, value) / max) * HALF : 0)
  const bars: Bar[] = current.map((value, i) => ({
    x: Math.round((n > 1 ? i * spacing : (width - barWidth) / 2) * 1000) / 1000,
    up: length(value),
    down: length(previous[i] ?? 0),
  }))
  return { bars, barWidth, spacing }
}

/**
 * The range card's track: the current period's lowest and highest amount at its ends, the marker at the active
 * bucket's current amount and an orange fill from its previous amount to the marker. Whole pixels, like Figma's.
 */
function layoutRange(current: number[], previous: number[], active: number, width: number) {
  const low = current.length ? Math.min(...current) : 0
  const high = current.length ? Math.max(...current) : 0
  const at = (value: number) => Math.round(high > low ? (Math.min(Math.max(value, low), high) - low) / (high - low) * width : width / 2)
  return { low, high, marker: at(current[active] ?? low), from: at(previous[active] ?? low) }
}

type RangeParts = { left: number; fill: [number, number] | null; right: number; flipped: boolean }

/** The track's parts for a marker at `marker` and a fill from `from`: grey up to the fill, the fill, the marker, grey after it. */
function rangeParts(marker: number, from: number, width: number): RangeParts {
  const flipped = from > marker // the previous amount was higher: the fill runs right of the marker
  const fill: [number, number] | null =
    Math.abs(from - marker) - TRACK_GAP >= MIN_FILL ? (flipped ? [marker + TRACK_GAP, from] : [from, marker - TRACK_GAP]) : null
  const left = Math.max(0, (fill ? (flipped ? marker : fill[0]) : marker) - TRACK_GAP)
  const right = Math.min(width, (fill ? (flipped ? fill[1] : marker) : marker) + TRACK_GAP)
  return { left, fill, right, flipped }
}

/** A total with its label and its change (green and up, or red and down). */
function Total({ label, value, change, format, locale }: { label: string; value: number; change?: number; format: (value: number) => string; locale: string }) {
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  useCountUp(valueRef, value, format, { duration: 900 })
  return (
    <div data-slot="finance-overview-diverging-bar-chart-total" className="flex flex-col items-start gap-3">
      <p className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">{label}</p>
      {/* Figma's text box is 30px tall for the 24px style, which sets the glyphs a little lower */}
      <p ref={valueRef} data-slot="finance-overview-diverging-bar-chart-total-value" data-value={value} className="typo-heading-02-semibold hug-w leading-[30px] whitespace-nowrap text-fg-loud">
        {format(value)}
      </p>
      {change !== undefined ? <ChartTrend value={change} locale={locale} /> : <span aria-hidden className="h-3.5" />}
    </div>
  )
}

/** A row of the comparison table: the tile, the label and the change, then the previous and the current value. */
function MetricRow({ metric, color, format, locale }: { metric: FinanceOverviewDivergingBarMetric; color: FinanceOverviewDivergingBarColor; format: (value: number) => string; locale: string }) {
  const kind = metric.format ?? "currency"
  const previousRef = React.useRef<HTMLParagraphElement>(null)
  const currentRef = React.useRef<HTMLParagraphElement>(null)
  useCountUp(previousRef, metric.previous, format, { duration: 900 })
  useCountUp(currentRef, metric.current, format, { duration: 900 })
  const change = metric.previous ? ((metric.current - metric.previous) / Math.abs(metric.previous)) * 100 : undefined
  return (
    // Figma "Header Cell": Background/Disable with a 1px Border/Soft stroke inside the 72px row (12 + 1 and 15 + 1)
    <div data-slot="finance-overview-diverging-bar-chart-metric" className="grid grid-cols-3 items-center rounded-2xl border border-border-soft bg-surface-disable px-3 py-[15px]">
      <div className="flex min-w-0 items-center gap-3">
        <span data-slot="finance-overview-diverging-bar-chart-metric-icon" className={cn("flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5", tiles[color])}>
          {metric.icon}
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <p className="typo-label-02-medium -my-0.5 max-w-full truncate py-0.5 text-fg-loud">{metric.label}</p>
          {change !== undefined && <ChartTrend value={change} locale={locale} />}
        </div>
      </div>
      <p ref={previousRef} data-slot="finance-overview-diverging-bar-chart-metric-value" data-value={metric.previous} data-format={kind} className="typo-label-04-medium min-w-0 text-center whitespace-nowrap text-fg-loud">
        {format(metric.previous)}
      </p>
      <p ref={currentRef} data-slot="finance-overview-diverging-bar-chart-metric-value" data-value={metric.current} data-format={kind} className="typo-label-04-medium min-w-0 text-center whitespace-nowrap text-fg-loud">
        {format(metric.current)}
      </p>
    </div>
  )
}

/** The tooltip's lines. Rendered twice: visible and as an invisible copy that is measured. */
function TooltipContent({ bucket, rows }: { bucket: string; rows: { label: string; value: string }[] }) {
  return (
    <>
      <span className="typo-label-02-regular hug-w text-fg-soft">{bucket}</span>
      {rows.map((row) => (
        <span key={row.label} className="flex w-full items-center justify-between gap-4">
          <span className="typo-label-02-regular hug-w text-fg-normal">{row.label}</span>
          <span className="typo-label-03-medium hug-w text-fg-loud">{row.value}</span>
        </span>
      ))}
    </>
  )
}

/**
 * "Finance Overview Diverging Bar Chart" from the Keitoto library: today against yesterday (or this week against last
 * week, this month against last month). The totals sit on the left with their changes, and a bar per hour (day) runs
 * up for the current period and down for the previous one, the lit pair in glossy orange. The range card places the
 * lit bucket between the current period's lowest and highest amount, with an orange fill from where the previous period
 * was; the table compares revenue, the average order value and the orders. Hover previews a bucket with a tooltip,
 * click or the arrow keys light one. Animated with anime.js: the totals count up, the bars grow out of the line one
 * after another and the lit pair glows (and then breathes), the range's fill sweeps to its marker and the table's
 * numbers count; a new bucket cross-fades the light and slides the marker, a new period regrows the bars while every
 * number counts.
 */
function FinanceOverviewDivergingBarChart({
  title = "Finance Overview",
  description = "Track your Finance",
  periods = sampleFinanceOverviewDivergingBarPeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  index: indexProp,
  onIndexChange,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: FinanceOverviewDivergingBarChartProps) {
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod ?? periods[0]?.value ?? "", onChange: onPeriodChange })
  const period = periods.find((option) => option.value === periodValue) ?? periods[0]
  const current = period?.current ?? NONE
  const previous = period?.previous ?? NONE
  const n = current.length

  // The lit bucket: controlled, or kept per period (a new period starts at its default)
  const [picked, setPicked] = React.useState<{ period: string; index: number } | null>(null)
  const fallback = period?.defaultIndex ?? n - 1
  const selectedRaw = indexProp ?? (picked && picked.period === period?.value ? picked.index : fallback)
  const selected = n ? Math.min(Math.max(Math.round(selectedRaw), 0), n - 1) : -1
  const [hovered, setHovered] = React.useState<number | null>(null)
  const [focused, setFocused] = React.useState(false)
  const active = hovered !== null && hovered < n ? hovered : selected

  const [statsRef, stats] = useChartSize<HTMLDivElement>({ width: STATS_WIDTH, height: 206 })
  const barsLeft = Math.max(BARS_LEFT, Math.ceil(stats.width) + STATS_GAP)
  const [areaRef, area] = useChartSize<HTMLDivElement>({ width: BARS_WIDTH, height: 2 * HALF + AXIS_GAP })
  const width = area.width || BARS_WIDTH
  const { bars, barWidth, spacing } = React.useMemo(() => layoutBars(current, previous, width), [current, previous, width])
  const [trackRef, track] = useChartSize<HTMLDivElement>({ width: TRACK, height: 24 })
  const trackWidth = track.width || TRACK
  const range = layoutRange(current, previous, active, trackWidth)
  const parts = rangeParts(range.marker, range.from, trackWidth)
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const dataKey = `${period?.value}|${current.join(",")}|${previous.join(",")}`

  const totalCurrent = sum(current)
  const totalPrevious = sum(previous)
  const change = totalPrevious ? ((totalCurrent - totalPrevious) / Math.abs(totalPrevious)) * 100 : undefined
  const previousChange = period?.earlier ? ((totalPrevious - period.earlier) / Math.abs(period.earlier)) * 100 : undefined

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: 0 }), [locale, currency])
  const price = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const count = React.useCallback((value: number) => formatNumber(value, { locale }), [locale])
  const formatOf = (metric: FinanceOverviewDivergingBarMetric) => (metric.format === "price" ? price : metric.format === "number" ? count : money)

  // The tooltip shows the hovered bucket (or the lit one while the bars have keyboard focus), right of its pair and
  // centred on the line, or left of it near the right edge. Its size is measured on an invisible copy.
  const tipIndex = hovered !== null && hovered < n ? hovered : focused ? selected : null
  const tipRows =
    tipIndex !== null && period
      ? [
          { label: period.currentLabel, value: price(current[tipIndex] ?? 0) },
          { label: period.previousLabel, value: price(previous[tipIndex] ?? 0) },
        ]
      : []
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 132, height: 54 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipBar = tipIndex !== null ? bars[tipIndex] : undefined
  const tipFlipped = tipBar ? tipBar.x + barWidth + TIP_GAP + tipWidth > width + BARS_RIGHT : false
  const tipLeft = tipBar ? Math.round(tipFlipped ? tipBar.x - TIP_GAP - tipWidth : tipBar.x + barWidth + TIP_GAP) : 0
  const tipTop = Math.round(HALF + AXIS_GAP / 2 - tipHeight / 2)

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const inView = useInView(root)
  // the lit pair starts to breathe once the entrance is over (never with reduced motion)
  const [lit, setLit] = React.useState(false)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const lowRef = React.useRef<HTMLParagraphElement>(null)
  const highRef = React.useRef<HTMLParagraphElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const pair = (i: number) => all(`[data-slot="finance-overview-diverging-bar-chart-bar"][data-index="${i}"]`)

  useCountUp(lowRef, range.low, price, { duration: 900 })
  useCountUp(highRef, range.high, price, { duration: 900 })

  // The range card's parts, drawn by hand while the marker rides (React renders where they end up).
  const drawn = React.useRef({ marker: range.marker, from: range.from })
  const drawRange = (marker: number, from: number) => {
    drawn.current = { marker, from }
    const p = rangeParts(marker, from, trackWidth)
    const [left, fill, right, markerEl] = ["left", "fill", "right", "marker"].map(
      (part) => root.current?.querySelector<HTMLElement>(`[data-slot="finance-overview-diverging-bar-chart-range-${part}"]`) ?? null,
    )
    if (left) left.style.width = `${p.left}px`
    if (right) {
      right.style.left = `${p.right}px`
      right.style.width = `${Math.max(0, trackWidth - p.right)}px`
    }
    if (fill) {
      fill.style.visibility = p.fill ? "" : "hidden"
      if (p.fill) {
        fill.style.left = `${p.fill[0]}px`
        fill.style.width = `${p.fill[1] - p.fill[0]}px`
      }
    }
    if (markerEl) markerEl.style.left = `${marker}px`
  }

  // Entrance, once the card is in view: the header and the control come in, the totals count up, the line draws
  // across, the bars grow out of it one after another (up for the current period, down for the previous one), the lit
  // pair glows up, the range card slides up with its fill sweeping to the marker as the marker drops in, and the table
  // rises row by row while its numbers count.
  useChartEntrance(root, (timeline) => {
    const totals = all('[data-slot="finance-overview-diverging-bar-chart-total-value"]')
    const values = all('[data-slot="finance-overview-diverging-bar-chart-metric-value"]')
    const formatFor = (el: HTMLElement) => (el.dataset.format === "price" ? price : el.dataset.format === "number" ? count : money)
    const counters = { totals: 0, range: 0, table: 0 }
    const low = lowRef.current
    const high = highRef.current
    const { low: lowValue, high: highValue } = range
    const paint = () => {
      totals.forEach((el) => (el.textContent = money(Number(el.dataset.value) * counters.totals)))
      if (low) low.textContent = price(lowValue * counters.range)
      if (high) high.textContent = price(highValue * counters.range)
      // each table value counts in its own format (whole amounts, cents or counts)
      values.forEach((el) => (el.textContent = formatFor(el)(Number(el.dataset.value) * counters.table)))
    }
    paint()
    const ups = all('[data-slot="finance-overview-diverging-bar-chart-bar"][data-side="up"]')
    const downs = all('[data-slot="finance-overview-diverging-bar-chart-bar"][data-side="down"]')
    const litAt = BARS_AT + Math.max(0, active) * BAR_STAGGER + GROW * 0.45
    const rangeAt = BARS_AT + 300
    timeline
      .add(all('[data-slot="finance-overview-diverging-bar-chart-header"] > div > *'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 700, ease: "outExpo", delay: stagger(90) }, 0)
      .add(all('[data-slot="chart-segmented-control"]'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 700, ease: "outExpo" }, 120)
      .add(all('[data-slot="finance-overview-diverging-bar-chart-total"] > *'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 700, ease: "outExpo", delay: stagger(70) }, 80)
      .add(counters, { totals: [0, 1], duration: 1400, ease: "outExpo", onUpdate: paint }, 120)
      .add(all('[data-slot="finance-overview-diverging-bar-chart-divider"]'), { scaleX: { from: 0 }, duration: 900, ease: "outExpo" }, 150)
    if (ups.length) timeline.add(ups, { height: { from: 0 }, duration: GROW, ease: "outExpo", delay: stagger(BAR_STAGGER) }, BARS_AT)
    if (downs.length) timeline.add(downs, { height: { from: 0 }, duration: GROW, ease: "outExpo", delay: stagger(BAR_STAGGER) }, BARS_AT + 60)
    // the lit pair grows orange-100 like the others and lights up once it is up
    const inPair = (slot: string) =>
      pair(active)
        .map((bar) => bar.querySelector<HTMLElement>(`[data-slot="finance-overview-diverging-bar-chart-${slot}"]`))
        .filter((el): el is HTMLElement => !!el)
    const glosses = inPair("gloss")
    const glows = inPair("glow")
    if (glosses.length) timeline.add(glosses, { opacity: { from: 0 }, duration: 500, ease: "outQuad", delay: stagger(60) }, litAt)
    if (glows.length) timeline.add(glows, { opacity: { from: 0 }, scaleY: { from: 0.3 }, duration: 1100, ease: "outExpo", delay: stagger(60) }, litAt + 80)
    timeline
      .add(all('[data-slot="finance-overview-diverging-bar-chart-range"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 800, ease: "outExpo" }, rangeAt)
      .add(counters, { range: [0, 1], duration: 1200, ease: "outExpo", onUpdate: paint }, rangeAt + 50)
      .add(all('[data-slot="finance-overview-diverging-bar-chart-range-fill"]'), { scaleX: { from: 0 }, duration: 1000, ease: "outExpo" }, rangeAt + 200)
      .add(all('[data-slot="finance-overview-diverging-bar-chart-range-marker"]'), { opacity: { from: 0 }, translateY: { from: -8 }, duration: 600, ease: "outBack(1.8)" }, rangeAt + 450)
      .add(all('[data-slot="finance-overview-diverging-bar-chart-columns"] > *'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(60) }, rangeAt + 150)
      .add(all('[data-slot="finance-overview-diverging-bar-chart-metric"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 800, ease: "outExpo", delay: stagger(90) }, rangeAt + 200)
      .add(all('[data-slot="finance-overview-diverging-bar-chart-metric-icon"]'), { scale: { from: 0.6 }, duration: 700, ease: "outBack(1.8)", delay: stagger(90) }, rangeAt + 260)
      .add(counters, { table: [0, 1], duration: 1300, ease: "outExpo", onUpdate: paint }, rangeAt + 250)
    timeline.call(() => setLit(true))
    return () => {
      counters.totals = counters.range = counters.table = 1
      totals.forEach((el) => (el.textContent = money(Number(el.dataset.value))))
      if (low) low.textContent = price(lowValue)
      if (high) high.textContent = price(highValue)
      values.forEach((el) => (el.textContent = formatFor(el)(Number(el.dataset.value))))
    }
  })

  // A new lit bucket cross-fades the light (a quick hover back and forth reverses instead of jumping) and swells the
  // new pair's glow.
  const lastActive = React.useRef({ active, dataKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastActive.current
    lastActive.current = { active, dataKey }
    if (reduced || before.active === active || before.dataKey !== dataKey) return
    const layer = (i: number) => pair(i).map((bar) => bar.querySelector<HTMLElement>('[data-slot="finance-overview-diverging-bar-chart-gloss"]')).filter((el): el is HTMLElement => !!el)
    // React already applied the new classes: start from the inline opacity of a fade still running, else the other end
    for (const [elements, to] of [[layer(active), 1], [layer(before.active), 0]] as const) {
      for (const el of elements) {
        const from = el.style.opacity === "" ? 1 - to : Number(el.style.opacity)
        animate(el, { opacity: [from, to], duration: 260, ease: "outQuad", onComplete: releaseStyles("opacity") })
      }
    }
    const glows = pair(active).map((bar) => bar.querySelector<HTMLElement>('[data-slot="finance-overview-diverging-bar-chart-glow"]')).filter((el): el is HTMLElement => !!el)
    if (glows.length) animate(glows, { scaleY: [0.5, 1], opacity: [0.5, 1], duration: 700, ease: "outExpo", onComplete: releaseStyles("transform", "opacity") })
  }, [active, dataKey, reduced])

  // While the card is on screen the lit pair's light breathes (down to 65% and back every 2.4s), and rests while
  // another bucket is lit or the card is off screen.
  React.useEffect(() => {
    if (reduced || !lit || !inView || active < 0) return
    const layers = all(`[data-slot="finance-overview-diverging-bar-chart-bar"][data-index="${active}"] [data-slot="finance-overview-diverging-bar-chart-glow-layer"]`)
    if (!layers.length) return
    const breath = animate(layers, { opacity: [1, 0.65], duration: 2400, delay: 600, ease: "inOutSine", loop: true, alternate: true })
    return () => {
      breath.revert()
    }
  }, [active, lit, inView, reduced, dataKey])

  // The marker rides to the new bucket's amount and the fill stretches after it (also for a new period); a resize
  // redraws at once.
  const ride = React.useRef<JSAnimation | null>(null)
  const lastRange = React.useRef({ marker: range.marker, from: range.from, trackWidth })
  useIsomorphicLayoutEffect(() => {
    const before = lastRange.current
    lastRange.current = { marker: range.marker, from: range.from, trackWidth }
    if (before.marker === range.marker && before.from === range.from && before.trackWidth === trackWidth) return
    ride.current?.cancel()
    ride.current = null
    if (reduced || before.trackWidth !== trackWidth) {
      drawRange(range.marker, range.from)
      return
    }
    const start = drawn.current
    const state = { marker: start.marker, from: start.from }
    drawRange(state.marker, state.from)
    ride.current = animate(state, {
      marker: range.marker,
      from: range.from,
      duration: RIDE,
      ease: "outExpo",
      onUpdate: () => drawRange(Math.round(state.marker), Math.round(state.from)),
      onComplete: () => {
        ride.current = null
        drawRange(range.marker, range.from)
      },
    })
  }, [range.marker, range.from, trackWidth, reduced])

  // A new period regrows the bars out of the line one after another; with the same number of buckets every bar grows
  // or shrinks from where it was instead.
  const lastData = React.useRef({ dataKey, bars, n })
  useIsomorphicLayoutEffect(() => {
    const before = lastData.current
    lastData.current = { dataKey, bars, n }
    if (before.dataKey === dataKey || reduced) return
    const same = before.n === n
    for (const bar of all('[data-slot="finance-overview-diverging-bar-chart-bar"]')) {
      const i = Number(bar.dataset.index)
      const up = bar.dataset.side === "up"
      const to = up ? bars[i]?.up ?? 0 : bars[i]?.down ?? 0
      const from = same ? (up ? before.bars[i]?.up ?? 0 : before.bars[i]?.down ?? 0) : 0
      if (from !== to) animate(bar, { height: [from, to], duration: same ? 700 : GROW, delay: same ? i * 12 : i * Math.min(BAR_STAGGER, 600 / Math.max(1, n)) + (up ? 0 : 50), ease: "outExpo" })
    }
  }, [dataKey, reduced])

  // The tooltip slides to the new bucket; it pops in when it appears or changes sides.
  const lastTip = React.useRef({ tipIndex, tipLeft, tipFlipped, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { tipIndex, tipLeft, tipFlipped, width }
    const tip = tipRef.current
    if (!tip || reduced || tipIndex === null || before.width !== width) return
    if (before.tipIndex === null || before.tipFlipped !== tipFlipped) {
      animate(tip, { opacity: [0, 1], scale: [0.94, 1], duration: 300, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    if (before.tipLeft === tipLeft) return
    animate(tip, { translateX: [before.tipLeft - tipLeft + utils.get(tip, "translateX", false), 0], duration: 450, ease: "outExpo", onComplete: releaseStyles("transform") })
  }, [tipIndex, tipLeft, tipFlipped, width, reduced])

  // New labels (a new period) fade in again.
  const labelsKey = `${period?.currentLabel}|${period?.previousLabel}|${period?.rangeLabel}`
  const lastLabels = React.useRef(labelsKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = labelsKey
    if (before === labelsKey || reduced) return
    animate(all("[data-period-label]"), { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(40), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [labelsKey, reduced])

  React.useEffect(
    () => () => {
      ride.current?.cancel()
    },
    [],
  )

  const select = (next: number) => {
    if (!n || !period) return
    const index = Math.min(Math.max(next, 0), n - 1)
    setPicked({ period: period.value, index })
    onIndexChange?.(index, period)
  }
  const changePeriod = (next: string) => {
    setHovered(null)
    setPeriod(next)
  }
  // Pointer positions in the bar area's own pixels (the live demo may scale the card with CSS zoom).
  const bucketAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return n > 1 ? Math.min(n - 1, Math.max(0, Math.round((x - barWidth / 2) / (spacing || 1)))) : 0
  }
  const onBucketKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const next = { ArrowRight: selected + 1, ArrowUp: selected + 1, ArrowLeft: selected - 1, ArrowDown: selected - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), n - 1)
    setHovered(null)
    select(index)
    root.current?.querySelectorAll<HTMLButtonElement>('[data-slot="finance-overview-diverging-bar-chart-bucket"]')[index]?.focus()
  }

  const metrics = period?.metrics ?? []
  const fillGradient = `${ids}-fill`

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-10", className)} {...props}>
      <div data-slot="finance-overview-diverging-bar-chart-header" className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-heading-01-semibold -my-0.5 max-w-full truncate py-0.5 text-fg-loud">{title}</p>
          {description && <p className="typo-label-02-medium -my-0.5 max-w-full truncate py-0.5 text-fg-soft">{description}</p>}
        </div>
        {periods.length > 1 && (
          <ChartSegmentedControl
            aria-label="Period"
            variant="rounded"
            size="fit"
            value={period?.value}
            onValueChange={changePeriod}
            items={periods.map((option) => ({ value: option.value, label: option.label }))}
            className="shrink-0"
          />
        )}
      </div>

      <div className="flex flex-col gap-6">
        <div className="relative">
          {/* Figma "Divider": 2px Primary/Orange/orange-50 across the card between the totals, behind the bars below the line */}
          <span aria-hidden data-slot="finance-overview-diverging-bar-chart-divider" className="absolute inset-x-0 h-0.5 origin-left bg-primary-orange-50" style={{ top: DIVIDER_TOP }} />
          <div ref={statsRef} className="relative flex w-fit min-w-[79px] flex-col gap-5">
            <Total label={period?.currentLabel ?? ""} value={totalCurrent} change={change} format={money} locale={locale} />
            <span aria-hidden className="h-0.5" />
            <Total label={period?.previousLabel ?? ""} value={totalPrevious} change={previousChange} format={money} locale={locale} />
          </div>

          <div
            ref={areaRef}
            data-slot="finance-overview-diverging-bar-chart-bars"
            className="absolute"
            style={{ top: BARS_TOP, left: barsLeft, right: BARS_RIGHT, height: 2 * HALF + AXIS_GAP }}
            onPointerMove={(event) => {
              if (event.pointerType === "mouse") setHovered(bucketAt(event))
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") setHovered(null)
            }}
          >
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {bars.map((bar, i) => {
                const left = Math.floor(bar.x)
                const fraction = Math.round((bar.x - left) * 1000) / 1000
                const on = i === active
                return (["up", "down"] as const).map((side) => (
                  <span
                    key={`${i}-${side}`}
                    data-slot="finance-overview-diverging-bar-chart-bar"
                    data-index={i}
                    data-side={side}
                    className={cn("absolute bg-primary-orange-100", side === "up" ? "rounded-t-[4px]" : "rounded-b-[4px]")}
                    // a whole-pixel left plus the fraction as a translate: Chrome anti-aliases the edges like Figma
                    style={{
                      left,
                      translate: fraction ? `${fraction}px 0` : undefined,
                      width: barWidth,
                      height: side === "up" ? bar.up : bar.down,
                      ...(side === "up" ? { bottom: HALF + AXIS_GAP } : { top: HALF + AXIS_GAP }),
                    }}
                  >
                    {/* lit: orange-500 with a 1px ring of itself and a soft drop shadow (Figma paints the shadow over the
                        ring), the plus-lighter glow and a white inside stroke fading out downward */}
                    <span
                      data-slot="finance-overview-diverging-bar-chart-gloss"
                      className={cn(
                        "absolute inset-0 isolate overflow-hidden rounded-[inherit] bg-primary-orange-500",
                        "shadow-[0_6.171px_11.1px_-3.085px_rgb(38_45_58/0.2),0_0_0_1px_var(--primary-orange-500)]",
                        on ? "opacity-100" : "opacity-0",
                      )}
                    >
                      <span data-slot="finance-overview-diverging-bar-chart-glow-layer" className="absolute inset-0 mix-blend-plus-lighter">
                        <span
                          data-slot="finance-overview-diverging-bar-chart-glow"
                          className="absolute left-0.5 h-[47px] w-3 rounded-[50%] bg-primary-orange-500 blur-[10.8px]"
                          style={side === "up" ? { bottom: GLOW_UP } : { top: GLOW_DOWN }}
                        />
                      </span>
                      <span className="absolute inset-0 rounded-[inherit] border border-transparent [background:linear-gradient(rgb(255_255_255/0.24),rgb(255_255_255/0))_border-box] [mask:linear-gradient(#000_0_0)_padding-box_exclude,linear-gradient(#000_0_0)]" />
                    </span>
                  </span>
                ))
              })}
            </div>

            <div role="group" aria-label={`${period?.currentLabel ?? ""} and ${period?.previousLabel ?? ""} by ${period?.value === "day" ? "hour" : "day"}`}>
              {bars.map((bar, i) => {
                const centre = bar.x + barWidth / 2
                const left = n > 1 ? Math.max(0, centre - spacing / 2) : 0
                const right = n > 1 ? Math.min(width, centre + spacing / 2) : width
                return (
                  <button
                    key={i}
                    type="button"
                    data-slot="finance-overview-diverging-bar-chart-bucket"
                    aria-label={`${period?.buckets[i] ?? i + 1}: ${period?.currentLabel} ${price(current[i] ?? 0)}, ${period?.previousLabel} ${price(previous[i] ?? 0)}`}
                    aria-pressed={i === selected}
                    tabIndex={i === selected ? 0 : -1}
                    onPointerDown={(event) => {
                      // a tap reads a bucket on touch screens: the tooltip stays until the bars lose focus
                      if (event.pointerType !== "mouse") setHovered(i)
                    }}
                    onClick={() => select(i)}
                    onKeyDown={onBucketKeyDown}
                    onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible"))}
                    onBlur={() => {
                      setFocused(false)
                      setHovered(null)
                    }}
                    className={cn("absolute inset-y-0 cursor-pointer rounded-md outline-none focus-visible:ring-2", RING)}
                    style={{ left, width: Math.max(0, right - left) }}
                  />
                )
              })}
            </div>

            {tipIndex !== null && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="finance-overview-diverging-bar-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 flex flex-col items-start gap-2 rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                )}
                style={{ left: tipLeft, top: tipTop, width: tipWidth }}
              >
                <TooltipContent bucket={period?.buckets[tipIndex] ?? ""} rows={tipRows} />
              </div>
            )}
            {/* the same lines, measured to place the tooltip */}
            {tipIndex !== null && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <TooltipContent bucket={period?.buckets[tipIndex] ?? ""} rows={tipRows} />
              </span>
            )}
          </div>
        </div>

        {/* Figma "Value Group": a white card with the #ececec ring and a soft shadow */}
        <div
          data-slot="finance-overview-diverging-bar-chart-range"
          className="flex flex-col gap-2 rounded-2xl bg-surface-white p-4 shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_#ececec]"
        >
          <div className="flex items-center justify-between gap-3">
            <p ref={lowRef} className="typo-label-02-medium hug-w whitespace-nowrap text-fg-loud">
              {price(range.low)}
            </p>
            <p data-period-label="" className="typo-label-02-medium -my-0.5 min-w-0 truncate py-0.5 text-fg-soft">
              {period?.rangeLabel}
            </p>
            <p ref={highRef} className="typo-label-02-medium hug-w whitespace-nowrap text-fg-loud">
              {price(range.high)}
            </p>
          </div>
          <div ref={trackRef} aria-hidden data-slot="finance-overview-diverging-bar-chart-track" className="relative h-6">
            {/* Background/Disable up to the fill (round outer corners, 2px inner ones) and after the marker */}
            <span
              data-slot="finance-overview-diverging-bar-chart-range-left"
              className="absolute top-1 left-0 h-4 rounded-r-[2px] rounded-l-[4px] bg-surface-disable"
              style={{ width: parts.left }}
            />
            <span
              data-slot="finance-overview-diverging-bar-chart-range-right"
              className="absolute top-1 h-4 rounded-r-[4px] rounded-l-[2px] bg-surface-disable"
              style={{ left: parts.right, width: Math.max(0, trackWidth - parts.right) }}
            />
            {/* the fill: #ebebeb at 24% to orange-500 at the marker (an SVG gradient, which Chrome blends unpremultiplied like
                Figma), a white inner glow and a 2 × 12 white tick 2px from the marker end */}
            <span
              data-slot="finance-overview-diverging-bar-chart-range-fill"
              className={cn("absolute top-1 h-4 overflow-hidden rounded-[4px]", parts.flipped ? "origin-right" : "origin-left")}
              style={{ left: parts.fill?.[0] ?? 0, width: parts.fill ? parts.fill[1] - parts.fill[0] : 0, visibility: parts.fill ? undefined : "hidden" }}
            >
              <svg className="absolute inset-0 size-full" preserveAspectRatio="none">
                <defs>
                  <linearGradient id={fillGradient} x1={parts.flipped ? 0 : 1} y1="0" x2={parts.flipped ? 1 : 0} y2="0">
                    <stop offset="0" style={{ stopColor: "var(--primary-orange-500)" }} />
                    <stop offset="1" stopColor="#ebebeb" stopOpacity={0.24} />
                  </linearGradient>
                </defs>
                <rect width="100%" height="100%" fill={`url(#${fillGradient})`} />
              </svg>
              <span className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_2.7px_1px_rgb(255_255_255/0.32)]" />
              {/* Figma's 0.5px inside stroke, white at 16% fading to 8% (an SVG stroke, so the half pixel anti-aliases like Figma's) */}
              <svg className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <defs>
                  <linearGradient id={`${fillGradient}-stroke`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fff" stopOpacity={0.16} />
                    <stop offset="1" stopColor="#fff" stopOpacity={0.08} />
                  </linearGradient>
                </defs>
                <rect
                  x="0.25"
                  y="0.25"
                  rx="3.75"
                  fill="none"
                  stroke={`url(#${fillGradient}-stroke)`}
                  strokeWidth={0.5}
                  style={{ width: "calc(100% - 0.5px)", height: "calc(100% - 0.5px)" }}
                />
              </svg>
              <span className={cn("absolute top-0.5 h-3 w-0.5 bg-surface-white", parts.flipped ? "left-0.5 rounded-l-[2px]" : "right-0.5 rounded-r-[2px]")} />
            </span>
            {/* Figma "Marker Line": 1px Icon/Loud across the track with a filled triangle at each end */}
            <span data-slot="finance-overview-diverging-bar-chart-range-marker" className="absolute top-0 h-6 w-0" style={{ left: range.marker }}>
              <svg width="8" height="24" viewBox="-4 0 8 24" className="absolute top-0 -left-1 fill-icon-loud">
                <path d="M-0.5 0H0.5V24H-0.5Z M-2.85 0H2.85L0 6Z M-2.85 24L0 18L2.85 24Z" />
              </svg>
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {/* the period names, centred over their columns */}
          <div data-slot="finance-overview-diverging-bar-chart-columns" aria-hidden className="grid grid-cols-3 px-[13px]">
            <span />
            <p data-period-label="" className="typo-label-02-medium -my-0.5 truncate py-0.5 text-center text-fg-soft">
              {period?.previousLabel}
            </p>
            <p data-period-label="" className="typo-label-02-medium -my-0.5 truncate py-0.5 text-center text-fg-soft">
              {period?.currentLabel}
            </p>
          </div>
          {metrics.map((metric, k) => (
            <MetricRow key={metric.key} metric={metric} color={metric.color ?? PALETTE[k % PALETTE.length]} format={formatOf(metric)} locale={locale} />
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

export {
  FinanceOverviewDivergingBarChart,
  sampleFinanceOverviewDivergingBarPeriods,
  type FinanceOverviewDivergingBarChartProps,
  type FinanceOverviewDivergingBarColor,
  type FinanceOverviewDivergingBarMetric,
  type FinanceOverviewDivergingBarPeriod,
}
