"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ArrowCircleDownIcon, ArrowCircleUpIcon, DotsHorizontalIcon } from "@/components/ui/chart-icons"
import { ChartSwatch } from "@/components/ui/chart-swatch"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/chart-format"
import { fittedDash, niceTicks } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type FinanceOverviewStackedBarColor = "blue" | "purple" | "orange" | "green" | "yellow"

/** One budget category: its tile, its segment in every bar and its row in the tooltip. */
type FinanceOverviewStackedBarSeries = {
  /** The key of the category's amount in each day's `values`. */
  key: string
  label: string
  color?: FinanceOverviewStackedBarColor
  /** The category's total over the previous period ("last week"): the change compares the shown categories with it. */
  previous?: number
}

type FinanceOverviewStackedBarDay = {
  /** Under the bar ("Sun"). */
  label: string
  /** The day in the tooltip and for screen readers ("Sunday"); the label by default. */
  name?: string
  /** The day's amount per series key (a missing key counts as 0, amounts below zero too). */
  values: Record<string, number>
}

type FinanceOverviewStackedBarChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The label over the big number, the daily average of the shown categories. */
  averageLabel?: string
  /** The text after the change badge. */
  compareLabel?: string
  /** The label of the footer's total. */
  totalLabel?: string
  /** The soft text after the footer's total. */
  periodLabel?: string
  /** The categories, stacked bottom to top (and listed left to right in the tiles). */
  series?: FinanceOverviewStackedBarSeries[]
  /** One stacked bar per day, oldest first. */
  data?: FinanceOverviewStackedBarDay[]
  /** Keys of the categories taken off the chart; each tile toggles its own. */
  hiddenSeries?: string[]
  defaultHiddenSeries?: string[]
  onHiddenSeriesChange?: (hidden: string[]) => void
  /** The y-axis values, lowest first. Four round values from zero by default, fitted to the shown categories. */
  ticks?: number[]
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

type Segment = { top: number; bottom: number }
/** A day's stack: where its bar sits, its segments' visible extents (ring included) and the amounts they stack. */
type Stack = { x: number; center: number; top: number; segments: Segment[]; values: number[] }

// Figma geometry ("Finance Overview Stacked Bar Chart" 1473:82193)
const PLOT_WIDTH = 518
const PLOT_HEIGHT = 240
const BASE = 239 // the lowest tick sits on the axis line's top edge (Figma's 1px lines cover [y - 1, y]; the axis ends at 240)…
const SPAN = 232 // …and the highest on the top line's top edge, at 7
const TICK_COUNT = 4 // labelled ticks (solid lines); a dashed line runs halfway between two of them
const INSET = 16 // the bars run from 16px in on the left…
const BARS_END = 1 // …to 17px in on the right (Figma's bar row is 1px narrower than the plot)
const BAR_WIDTH = 40
const BAR_RATIO = 40 / 74.1667 // a bar takes 40 of every 74.17px, and narrows when the days come closer together
const SEGMENT_GAP = 1 // the white line between two segments (the 3px Figma gap minus the 1px rings around it)
const TIP_GAP = 8 // between the bar's top and the tooltip
const TIP_PADDING_X = 24 // the tooltip's 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const BARS_AT = 300
const BAR_STAGGER = 70
const STACK = 1000 // a bar's segments stack up one after another within this time
const STACK_DELAY = 0.2 // each segment starts this share of the time after the one under it
const MORPH = 750
const RING = "focus-visible:ring-primary-blue-500/40" // the card's focus rings are blue, like its footer

const colors: Record<FinanceOverviewStackedBarColor, { fill: string; swatch: string; tile: string; label: string; ring: string }> = {
  blue: {
    fill: "fill-primary-blue-500",
    swatch: "bg-primary-blue-500",
    tile: "bg-primary-blue-50",
    label: "text-primary-blue-500",
    ring: "focus-visible:ring-primary-blue-500/40",
  },
  purple: {
    fill: "fill-primary-purple-500",
    swatch: "bg-primary-purple-500",
    tile: "bg-primary-purple-50",
    label: "text-primary-purple-500",
    ring: "focus-visible:ring-primary-purple-500/40",
  },
  orange: {
    fill: "fill-primary-orange-500",
    swatch: "bg-primary-orange-500",
    tile: "bg-primary-orange-50",
    label: "text-primary-orange-500",
    ring: "focus-visible:ring-primary-orange-500/40",
  },
  green: {
    fill: "fill-primary-green-500",
    swatch: "bg-primary-green-500",
    tile: "bg-primary-green-50",
    label: "text-primary-green-500",
    ring: "focus-visible:ring-primary-green-500/40",
  },
  yellow: {
    fill: "fill-primary-yellow-500",
    swatch: "bg-primary-yellow-500",
    tile: "bg-primary-yellow-50",
    label: "text-primary-yellow-500",
    ring: "focus-visible:ring-primary-yellow-500/40",
  },
}
const PALETTE: FinanceOverviewStackedBarColor[] = ["blue", "purple", "orange", "green", "yellow"]

// Needs, wants and saving: the 50/30/20 buckets, stacked bottom to top. `previous` is last week's spending per
// category (sample data: together they put this week 8.34% higher).
const sampleFinanceOverviewStackedBarSeries: FinanceOverviewStackedBarSeries[] = [
  { key: "needs", label: "Needs", color: "blue", previous: 498.4 },
  { key: "wants", label: "Wants", color: "purple", previous: 418.6 },
  { key: "saving", label: "Saving", color: "orange", previous: 351.23 },
]

const DAYS = [
  ["Sun", "Sunday"],
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
]

// The Figma week, Sunday to Saturday: [needs, wants, saving] per day, each segment as tall as Figma draws it on the
// $0–$600 axis (232px for $600; a segment on top of another one counts the 1px white line under it). The amounts are
// rounded so that every category adds up to whole dollars ($533, $466 and $375: $1,374 for the week); no edge moves
// more than 0.05px.
const sampleFinanceOverviewStackedBarData: FinanceOverviewStackedBarDay[] = [
  [82.81, 85.42, 38.79],
  [54.36, 36.29, 64.66],
  [212.12, 100.94, 0],
  [0, 121.63, 64.66],
  [54.36, 0, 0],
  [129.35, 62.15, 124.13],
  [0, 59.57, 82.76],
].map(([needs, wants, saving], i) => ({ label: DAYS[i][0], name: DAYS[i][1], values: { needs, wants, saving } }))

const round = (n: number) => Math.round(n * 1000) / 1000
const outCubic = (t: number) => 1 - (1 - t) ** 3
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/**
 * A day's stack on a y scale: the amounts stack up from the axis (bottom series first). Each segment's extent is what
 * Figma shows, its 1px ring included; a segment on top of another one leaves the 1px white line under it, taken from
 * its own height. An empty segment sits where it would start, so it can grow out of the stack.
 */
function stackSegments(values: number[], y: (value: number) => number) {
  let total = 0
  const segments = values.map((value): Segment => {
    if (!(value > 0)) {
      const at = y(total)
      return { top: at, bottom: at }
    }
    const from = total
    total += value
    const top = y(total)
    return { top, bottom: Math.max(top, y(from) - (from > 0 ? SEGMENT_GAP : 0)) }
  })
  return { top: y(total), segments }
}

/**
 * Where everything sits at a plot width. The y scale runs from the lowest tick on the axis line's top edge to the
 * highest on the top line's, fitted to the shown categories (all of them when none is shown). The bars run from 16px
 * in on the left to 17px in on the right, 40px wide while there is room, and the vertical grid lines split the plot
 * into one column per day.
 */
function layoutChart(
  data: FinanceOverviewStackedBarDay[],
  series: FinanceOverviewStackedBarSeries[],
  hidden: string[],
  ticksProp: number[] | undefined,
  width: number,
) {
  const amounts = (day: FinanceOverviewStackedBarDay, all = false) =>
    series.map((s) => (all || !hidden.includes(s.key) ? Math.max(0, day.values[s.key] ?? 0) : 0))
  let max = Math.max(0, ...data.map((day) => sum(amounts(day))))
  if (!(max > 0)) max = Math.max(0, ...data.map((day) => sum(amounts(day, true))))
  const ticks = ticksProp?.length ? [...ticksProp].sort((a, b) => a - b) : niceTicks(0, max > 0 ? max : 1, TICK_COUNT)
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const y = (value: number) => (hi > lo ? BASE - ((Math.min(Math.max(value, lo), hi) - lo) / (hi - lo)) * SPAN : BASE)
  // a 1px line over [y, y + 1] under each tick (the lowest one, the axis, darker) and a dashed one halfway between two
  const grid = ticks.flatMap((tick, i) => {
    const line = { key: `${tick}`, y: y(tick) + 0.5, kind: i === 0 ? ("axis" as const) : ("tick" as const) }
    const next = ticks[i + 1]
    return next === undefined ? [line] : [line, { key: `${tick}-${next}`, y: y((tick + next) / 2) + 0.5, kind: "half" as const }]
  })
  const n = data.length
  const room = Math.max(0, width - BARS_END - 2 * INSET)
  const barWidth = round(n > 1 ? Math.min(BAR_WIDTH, (BAR_RATIO * room) / (n - 1 + BAR_RATIO)) : Math.min(BAR_WIDTH, room))
  const pitch = n > 1 ? (room - barWidth) / (n - 1) : 0
  const stacks: Stack[] = data.map((day, i) => {
    const x = round(INSET + (n > 1 ? i * pitch : (room - barWidth) / 2))
    const values = amounts(day)
    return { x, center: x + barWidth / 2, values, ...stackSegments(values, y) }
  })
  // n + 1 lines over [x, x + 1]: the first, on the plot's left edge, darker
  const columns = Array.from({ length: Math.max(1, n) + 1 }, (_, i) => round((i * width) / Math.max(1, n)))
  return { ticks, y, grid, barWidth, stacks, columns }
}

/** The 1px inside stroke of a segment's box (the extent minus its ring) as a filled ring, which anti-aliases like Figma's. */
function strokePath(x: number, top: number, width: number, height: number) {
  if (height <= 0.01 || width <= 0.01) return ""
  const [l, t, w, h] = [x, top, width, height].map(round)
  const outer = `M ${l} ${t} h ${w} v ${h} h ${-w} Z`
  if (w <= 2 || h <= 2) return outer
  return `${outer} M ${round(l + 1)} ${round(t + 1)} v ${round(h - 2)} h ${round(w - 2)} v ${round(2 - h)} Z`
}

/** Writes a stack's geometry to its segments: the coloured rectangle (box and ring) and the inside stroke. */
function drawStack(rects: SVGRectElement[], strokes: SVGPathElement[], stack: Stack, barWidth: number) {
  stack.segments.forEach((segment, k) => {
    const height = Math.max(0, segment.bottom - segment.top)
    const rect = rects[k]
    if (rect) {
      rect.setAttribute("x", String(round(stack.x - 1)))
      rect.setAttribute("y", String(round(segment.top)))
      rect.setAttribute("width", String(round(barWidth + 2)))
      rect.setAttribute("height", String(round(height)))
    }
    strokes[k]?.setAttribute("d", strokePath(stack.x, segment.top + 1, barWidth, height - 2))
  })
}

const lerpStack = (from: Stack, to: Stack, t: number): Stack => {
  const lerp = (a: number, b: number) => a + (b - a) * t
  return {
    ...to,
    x: lerp(from.x, to.x),
    center: lerp(from.center, to.center),
    top: lerp(from.top, to.top),
    segments: to.segments.map((segment, k) => ({
      top: lerp(from.segments[k]?.top ?? segment.top, segment.top),
      bottom: lerp(from.segments[k]?.bottom ?? segment.bottom, segment.bottom),
    })),
  }
}

type TooltipRowData = { key: string; label: string; color: FinanceOverviewStackedBarColor; value: number; hidden: boolean }

/** The tooltip: the day and its total, then a row per category (dimmed while it is hidden). Rendered twice: visible and as an invisible copy that is measured. */
function TooltipContent({ day, total, rows, money }: { day: string; total: string; rows: TooltipRowData[]; money: (value: number) => string }) {
  return (
    <>
      <span className="flex w-full items-center justify-between gap-6">
        <span className="typo-label-02-medium hug-w text-fg-soft">{day}</span>
        <span className="typo-label-03-semibold hug-w text-fg-loud">{total}</span>
      </span>
      {rows.map((row) => (
        <span key={row.key} className={cn("flex w-full items-center gap-2 transition-opacity duration-300", row.hidden && "opacity-40")}>
          <ChartSwatch className={colors[row.color].swatch} />
          <span className="typo-label-02-regular min-w-0 flex-1 text-fg-normal">{row.label}</span>
          <span className="typo-label-02-medium hug-w pl-4 text-fg-loud">{money(row.value)}</span>
        </span>
      ))}
    </>
  )
}

/** A category tile: its label in the series colour and its total; pressing it shows or hides the category. */
function SeriesTile({
  series,
  color,
  total,
  hidden,
  onToggle,
  format,
}: {
  series: FinanceOverviewStackedBarSeries
  color: FinanceOverviewStackedBarColor
  total: number
  hidden: boolean
  onToggle: () => void
  format: (value: number) => string
}) {
  const totalRef = React.useRef<HTMLSpanElement>(null)
  useCountUp(totalRef, total, format, { duration: 900 })
  return (
    <button
      type="button"
      aria-pressed={!hidden}
      data-slot="finance-overview-stacked-bar-chart-tile"
      onClick={onToggle}
      className={cn(
        "group/tile flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-3 overflow-hidden rounded-2xl p-4 text-left outline-none transition-[opacity,filter] duration-300 focus-visible:ring-2",
        colors[color].tile,
        colors[color].ring,
        hidden && "opacity-40 saturate-50",
      )}
    >
      <span className={cn("typo-label-02-medium -my-0.5 max-w-full truncate py-0.5", colors[color].label)}>{series.label}</span>
      <span ref={totalRef} data-slot="finance-overview-stacked-bar-chart-tile-total" className="typo-heading-01-semibold hug-w whitespace-nowrap text-fg-loud">
        {format(total)}
      </span>
    </button>
  )
}

/**
 * "Finance Overview Stacked Bar Chart" from the Keitoto library: the week's spending, split into needs, wants and
 * saving. The header gives the daily average with its change against last week, three tiles the categories' totals,
 * and a stacked bar per day sits on a $0–$600 grid with a column per day; the footer sums up the week. Hover (or tap,
 * or the arrow keys) shows a day's split in a tooltip; each tile shows or hides its category, which morphs the bars and
 * rescales the axis. Animated with anime.js: the header and the tiles come in while every number counts up, the grid
 * draws in, the bars stack up segment by segment one day after another, and the footer slides up.
 */
function FinanceOverviewStackedBarChart({
  title = "Finance Overview",
  averageLabel = "Daily spending",
  compareLabel = "vs last week",
  totalLabel = "Total Spending:",
  periodLabel = "/week",
  series = sampleFinanceOverviewStackedBarSeries,
  data = sampleFinanceOverviewStackedBarData,
  hiddenSeries,
  defaultHiddenSeries,
  onHiddenSeriesChange,
  ticks: ticksProp,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: FinanceOverviewStackedBarChartProps) {
  const n = data.length
  const [hidden, setHidden] = useControllableState<string[]>({ value: hiddenSeries, defaultValue: defaultHiddenSeries ?? [], onChange: onHiddenSeriesChange })
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const { ticks, y, grid, barWidth, stacks, columns } = React.useMemo(() => layoutChart(data, series, hidden, ticksProp, width), [data, series, hidden, ticksProp, width])
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const shapeKey = `${barWidth}|${stacks.map((stack) => `${stack.x}:${stack.segments.map((s) => `${s.top},${s.bottom}`).join(",")}`).join(";")}`
  const ticksKey = ticks.join(";")

  const colorOf = (s: FinanceOverviewStackedBarSeries, k: number) => s.color ?? PALETTE[k % PALETTE.length]
  const shown = series.filter((s) => !hidden.includes(s.key))
  const totals = series.map((s) => sum(data.map((day) => Math.max(0, day.values[s.key] ?? 0))))
  const total = sum(series.map((s, k) => (hidden.includes(s.key) ? 0 : totals[k])))
  const average = n ? total / n : 0
  // the change compares the shown categories with their previous totals (when every one of them has one)
  const previous = shown.length && shown.every((s) => s.previous !== undefined) ? sum(shown.map((s) => s.previous ?? 0)) : undefined
  const change = previous ? ((total - previous) / Math.abs(previous)) * 100 : undefined
  const down = (change ?? 0) < 0

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const wholeMoney = React.useCallback((value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: 0 }), [locale, currency])
  const percentText = React.useCallback((value: number) => formatPercent(Math.abs(value), { locale }), [locale])

  const [hovered, setHovered] = React.useState<number | null>(null)
  const active = hovered !== null && hovered < n ? hovered : null
  const activeDay = active !== null ? data[active] : undefined
  const activeStack = active !== null ? stacks[active] : undefined
  const rows: TooltipRowData[] = activeDay
    ? series.map((s, k) => ({ key: s.key, label: s.label, color: colorOf(s, k), value: Math.max(0, activeDay.values[s.key] ?? 0), hidden: hidden.includes(s.key) }))
    : []
  const dayTotal = sum(rows.filter((row) => !row.hidden).map((row) => row.value))
  const dayName = (day: FinanceOverviewStackedBarDay) => day.name ?? day.label

  // The tooltip is centred over the day's bar, 8px above its top (inside the plot); when there is no room above, it
  // sits beside the day's column at the top of the plot. Its size is measured on an invisible copy.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 150, height: 82 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const columnLeft = active !== null ? columns[active] ?? 0 : 0
  const columnRight = active !== null ? columns[active + 1] ?? width : width
  const above = activeStack ? activeStack.top - TIP_GAP - tipHeight >= 0 : true
  const besideRight = columnRight + TIP_GAP + tipWidth <= width
  const tipLeft = activeStack
    ? Math.round(
        above
          ? Math.min(Math.max(activeStack.center - tipWidth / 2, 0), Math.max(0, width - tipWidth))
          : besideRight
            ? columnRight + TIP_GAP
            : Math.max(0, columnLeft - TIP_GAP - tipWidth),
      )
    : 0
  const tipTop = activeStack ? Math.round(above ? activeStack.top - TIP_GAP - tipHeight : 0) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const averageRef = React.useRef<HTMLParagraphElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const arrowRef = React.useRef<HTMLSpanElement>(null)
  const columnRef = React.useRef<SVGRectElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  // what the entrance's callbacks need at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ stacks, y, barWidth, average, total, totals })
  useIsomorphicLayoutEffect(() => {
    latest.current = { stacks, y, barWidth, average, total, totals }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const shapes = () => {
    const bars = Array.from(root.current?.querySelectorAll<SVGGElement>('[data-slot="finance-overview-stacked-bar-chart-bar"]') ?? [])
    return {
      rects: bars.map((bar) => Array.from(bar.querySelectorAll<SVGRectElement>('[data-slot="finance-overview-stacked-bar-chart-segment"]'))),
      strokes: bars.map((bar) => Array.from(bar.querySelectorAll<SVGPathElement>('[data-slot="finance-overview-stacked-bar-chart-segment-stroke"]'))),
    }
  }

  // New values count from the previous ones.
  useCountUp(averageRef, average, money, { duration: 900 })
  useCountUp(totalRef, total, wholeMoney, { duration: 900 })
  useCountUp(changeRef, Math.abs(change ?? 0), percentText, { duration: 900, enabled: change !== undefined })

  // How far the entrance has grown each stack (null without one), so a redraw before it is done (the card resized as
  // its font loads, new data) keeps the stacks where the entrance has them.
  const growing = React.useRef<{ t: number }[] | null>(null)
  /** Draws stack i of the latest layout `t` of the way through its entrance: each segment grows after the one under it. */
  const growStack = (rects: SVGRectElement[], strokes: SVGPathElement[], i: number, t: number) => {
    const { stacks, y, barWidth } = latest.current
    const stack = stacks[i]
    if (!stack) return
    const window = 1 - STACK_DELAY * Math.max(0, stack.values.length - 1)
    const values = stack.values.map((value, k) => value * outCubic(Math.min(1, Math.max(0, (t - k * STACK_DELAY) / window))))
    drawStack(rects, strokes, { ...stack, ...stackSegments(values, y) }, barWidth)
  }

  // Entrance, once the card is in view: the header comes in, the average counts up and the badge pops, the tiles slide
  // up with their totals counting, the grid lines draw in (across, and up from the axis), the ticks and the days fade
  // in, every bar stacks up from the axis segment by segment (one day after another), and the footer slides up while
  // the week's total counts.
  useChartEntrance(root, (timeline) => {
    const { rects, strokes } = shapes()
    const growth = rects.map(() => ({ t: 0 }))
    growing.current = growth
    const grow = (i: number) => growStack(rects[i] ?? [], strokes[i] ?? [], i, growth[i].t)
    rects.forEach((_, i) => grow(i))
    const averageEl = averageRef.current
    const totalEl = totalRef.current
    const tileTotals = all('[data-slot="finance-overview-stacked-bar-chart-tile-total"]')
    const counters = { head: 0, tiles: 0, foot: 0 }
    const count = () => {
      const { average, total, totals } = latest.current
      if (averageEl) averageEl.textContent = money(average * counters.head)
      tileTotals.forEach((el, k) => (el.textContent = wholeMoney((totals[k] ?? 0) * counters.tiles)))
      if (totalEl) totalEl.textContent = wholeMoney(total * counters.foot)
    }
    count()
    const lastBar = BARS_AT + Math.max(0, n - 1) * BAR_STAGGER
    timeline
      .add(all('[data-slot="finance-overview-stacked-bar-chart-header"] > *'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 700, ease: "outExpo", delay: stagger(90) }, 0)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-average"] > *'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 700, ease: "outExpo", delay: stagger(80) }, 60)
      .add(counters, { head: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 100)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-badge"]'), { opacity: { from: 0 }, scale: { from: 0.6 }, duration: 600, ease: "outBack(1.8)" }, 350)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-compare"]'), { opacity: { from: 0 }, translateX: { from: -6 }, duration: 600, ease: "outQuad" }, 430)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-tile"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 700, ease: "outExpo", delay: stagger(80) }, 150)
      .add(counters, { tiles: [0, 1], duration: 1300, ease: "outExpo", onUpdate: count }, 200)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-grid-line"]'), { x2: { from: 0 }, duration: 900, ease: "outQuad", delay: stagger(40, { from: "last" }) }, 200)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-column-line"]'), { y1: { from: PLOT_HEIGHT }, duration: 800, ease: "outQuad", delay: stagger(40) }, 250)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45, { from: "last" }) }, 300)
      .add(all('[data-slot="finance-overview-stacked-bar-chart-axis-label"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(BAR_STAGGER) }, BARS_AT + 100)
    growth.forEach((state, i) => timeline.add(state, { t: [0, 1], duration: STACK, ease: "linear", onUpdate: () => grow(i) }, BARS_AT + i * BAR_STAGGER))
    timeline
      .add(all('[data-slot="finance-overview-stacked-bar-chart-footer"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 800, ease: "outExpo" }, lastBar)
      .add(counters, { foot: [0, 1], duration: 1200, ease: "outExpo", onUpdate: count }, lastBar + 50)
    return () => {
      if (growing.current === growth) growing.current = null
      const { stacks, barWidth } = latest.current
      stacks.forEach((stack, i) => drawStack(rects[i] ?? [], strokes[i] ?? [], stack, barWidth))
      counters.head = counters.tiles = counters.foot = 1
      count()
    }
  })

  // New data, a hidden or shown category or a new axis morphs every stack from the shape it has on screen (a hidden
  // category's segments fold away, the others close up). A resize redraws them at once, unless it comes during a morph.
  // While the entrance runs, the stacks are redrawn as far as it has grown them (it carries on with the new layout).
  const drawn = React.useRef({ stacks, barWidth })
  const lastShape = React.useRef({ key: shapeKey, width })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastShape.current
    lastShape.current = { key: shapeKey, width }
    if (before.key === shapeKey) return
    const { rects, strokes } = shapes()
    const morphing = !!morph.current
    morph.current?.cancel()
    morph.current = null
    const target = { stacks, barWidth }
    const entrance = growing.current
    if (entrance?.some((stack) => stack.t < 1)) {
      drawn.current = target
      rects.forEach((_, i) => growStack(rects[i] ?? [], strokes[i] ?? [], i, entrance[i]?.t ?? 1))
      return
    }
    const draw = (frame: typeof target) => {
      drawn.current = frame
      frame.stacks.forEach((stack, i) => drawStack(rects[i] ?? [], strokes[i] ?? [], stack, frame.barWidth))
    }
    if (reduced || (before.width !== width && !morphing)) {
      draw(target)
      return
    }
    const from = drawn.current
    const at = (t: number) => ({
      barWidth: from.barWidth + (barWidth - from.barWidth) * t,
      stacks: stacks.map((stack, i) =>
        lerpStack(from.stacks[i] ?? { ...stack, top: BASE, segments: stack.segments.map(() => ({ top: BASE, bottom: BASE })) }, stack, t),
      ),
    })
    const state = { t: 0 }
    draw(at(0))
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => draw(at(state.t)),
      onComplete: () => {
        morph.current = null
        draw(target)
      },
    })
  }, [shapeKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // A new day slides the column and the tooltip over; the tooltip pops in when it appears or changes sides.
  const lastHover = React.useRef({ active, width, columnLeft, tipLeft, tipTop, above })
  useIsomorphicLayoutEffect(() => {
    const before = lastHover.current
    lastHover.current = { active, width, columnLeft, tipLeft, tipTop, above }
    if (reduced || before.width !== width || active === null) return
    const column = columnRef.current
    const tip = tipRef.current
    const entering = before.active === null
    if (column) {
      if (entering) animate(column, { opacity: [0, 1], duration: 250, ease: "outQuad", onComplete: releaseStyles("opacity") })
      else if (before.columnLeft !== columnLeft)
        animate(column, { translateX: [before.columnLeft - columnLeft + utils.get(column, "translateX", false), 0], duration: 450, ease: "outExpo", onComplete: releaseStyles("transform") })
    }
    if (!tip) return
    if (entering || before.above !== above) animate(tip, { opacity: [0, 1], translateY: [6, 0], scale: [0.94, 1], duration: 350, ease: "outBack(1.6)", onComplete: releaseStyles("opacity", "transform") })
    else if (before.tipLeft !== tipLeft || before.tipTop !== tipTop)
      animate(tip, {
        translateX: [before.tipLeft - tipLeft + utils.get(tip, "translateX", false), 0],
        translateY: [before.tipTop - tipTop + utils.get(tip, "translateY", false), 0],
        duration: 450,
        ease: "outExpo",
        onComplete: releaseStyles("transform"),
      })
  }, [active, width, columnLeft, tipLeft, tipTop, above, reduced])

  // New ticks fade their labels in again.
  const lastTicks = React.useRef(ticksKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastTicks.current
    lastTicks.current = ticksKey
    if (before === ticksKey || reduced) return
    animate(all('[data-slot="finance-overview-stacked-bar-chart-tick"]'), { opacity: [0, 1], translateX: [-4, 0], duration: 450, delay: stagger(35, { from: "last" }), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [ticksKey, reduced])

  // The badge's arrow turns over when the change flips sign.
  const lastDown = React.useRef(down)
  useIsomorphicLayoutEffect(() => {
    const before = lastDown.current
    lastDown.current = down
    if (before === down || reduced || !arrowRef.current) return
    animate(arrowRef.current, { rotate: [180, 0], scale: [0.7, 1], duration: 600, ease: "outBack(1.8)", onComplete: releaseStyles("transform") })
  }, [down, reduced])

  const toggle = (key: string) => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key])
  // Pointer positions in the plot's own pixels (the live demo may scale the card with CSS zoom).
  const dayAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return Math.min(Math.max(n - 1, 0), Math.max(0, Math.floor((x / width) * n)))
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!n) return
    if (event.key === "Escape") {
      setHovered(null)
      return
    }
    const at = active ?? n - 1
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setHovered(Math.min(Math.max(next, 0), n - 1))
  }
  const describe = (i: number) => {
    const day = data[i]
    if (!day) return undefined
    const parts = shown.map((s) => `${s.label} ${money(Math.max(0, day.values[s.key] ?? 0))}`)
    return `${dayName(day)}: ${parts.join(", ")}; total ${money(sum(shown.map((s) => Math.max(0, day.values[s.key] ?? 0))))}`
  }

  const gridDash = fittedDash(width, 5, 5)

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div data-slot="finance-overview-stacked-bar-chart-header" className="flex items-center justify-between gap-4">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">{title}</p>
        <ChartButton corner="rounded" size="icon" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      <div className="flex items-end gap-2.5">
        <div data-slot="finance-overview-stacked-bar-chart-average" className="flex min-w-0 flex-1 flex-col items-start gap-2.5">
          <p className="typo-label-03-medium -my-0.5 max-w-full truncate py-0.5 text-fg-normal">{averageLabel}</p>
          <p ref={averageRef} className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
            {money(average)}
          </p>
        </div>
        {change !== undefined && (
          <div className="flex shrink-0 items-center gap-2">
            {/* Figma "Change Badge": green-50 with the arrow and the percentage in green-500; red (error-50 and error-500) for a fall */}
            <span
              data-slot="finance-overview-stacked-bar-chart-badge"
              className={cn(
                "flex items-center gap-1 rounded-full px-2.5 py-1.5 transition-colors duration-300",
                down ? "bg-error-50 text-error-500" : "bg-primary-green-50 text-primary-green-500",
              )}
            >
              <span ref={arrowRef} className="flex shrink-0">
                {down ? <ArrowCircleDownIcon /> : <ArrowCircleUpIcon />}
              </span>
              <span ref={changeRef} className="typo-label-01-medium hug-w whitespace-nowrap">
                {percentText(change)}
              </span>
            </span>
            <span data-slot="finance-overview-stacked-bar-chart-compare" className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">
              {compareLabel}
            </span>
          </div>
        )}
      </div>

      {/* Figma "Stats": three equal tiles 6px apart */}
      <div role="group" aria-label="Categories" className="flex items-start gap-1.5">
        {series.map((s, k) => (
          <SeriesTile key={s.key} series={s} color={colorOf(s, k)} total={totals[k]} hidden={hidden.includes(s.key)} onToggle={() => toggle(s.key)} format={wholeMoney} />
        ))}
      </div>

      <div className="flex items-start gap-2">
        {/* Figma "Y Axis Labels": 34px wide (wider labels widen it), spread over the plot's height, left-aligned */}
        <div aria-hidden className="hug-w flex min-w-[34px] shrink-0 flex-col justify-between" style={{ height: PLOT_HEIGHT }}>
          {[...ticks].reverse().map((tick) => (
            <span key={tick} data-slot="finance-overview-stacked-bar-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
              {formatCompactCurrency(tick, { locale, currency })}
            </span>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div ref={plotRef} data-slot="finance-overview-stacked-bar-chart-plot" className="relative" style={{ height: PLOT_HEIGHT }}>
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
              <defs>
                {/* Figma's 1px inside stroke of a segment: white at 24% at the top, fading out toward the bottom */}
                <linearGradient id={`${ids}-stroke`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff" stopOpacity={0.24} />
                  <stop offset="1" stopColor="#fff" stopOpacity={0} />
                </linearGradient>
              </defs>
              {active !== null && (
                // the hovered day's column, between its grid lines
                <rect
                  ref={columnRef}
                  data-slot="finance-overview-stacked-bar-chart-column"
                  x={columnLeft + 1}
                  y={0}
                  width={Math.max(0, columnRight - columnLeft - 1)}
                  height={BASE}
                  className="fill-surface-disable"
                />
              )}
              {/* Figma "Grid Line": 1px over [y, y + 1] under each tick, Border/Soft, the axis Border/Sub; dashed 5/5 halfway between */}
              {grid.map((line) => (
                <line
                  key={line.key}
                  data-slot="finance-overview-stacked-bar-chart-grid-line"
                  x1={0}
                  x2={width}
                  y1={line.y}
                  y2={line.y}
                  className={line.kind === "axis" ? "stroke-border-sub" : "stroke-border-soft"}
                  {...(line.kind === "half" ? gridDash : {})}
                />
              ))}
              {/* one column per day: 1px lines over [x, x + 1], the first one Border/Sub, the others Border/Soft */}
              {columns.map((x, i) => (
                <line
                  key={i}
                  data-slot="finance-overview-stacked-bar-chart-column-line"
                  x1={x + 0.5}
                  x2={x + 0.5}
                  y1={0}
                  y2={PLOT_HEIGHT}
                  className={i === 0 ? "stroke-border-sub" : "stroke-border-soft"}
                />
              ))}
              {stacks.map((stack, i) => (
                <g
                  key={i}
                  data-slot="finance-overview-stacked-bar-chart-bar"
                  className={cn("transition-opacity duration-300", active !== null && active !== i && "opacity-45")}
                >
                  {stack.segments.map((segment, k) => (
                    // a segment is its colour with a 1px ring in the same colour (Figma's drop shadow, spread 1) and a
                    // white inside stroke
                    <g key={series[k]?.key ?? k}>
                      <rect
                        data-slot="finance-overview-stacked-bar-chart-segment"
                        x={round(stack.x - 1)}
                        y={round(segment.top)}
                        width={round(barWidth + 2)}
                        height={round(Math.max(0, segment.bottom - segment.top))}
                        className={colors[colorOf(series[k], k)].fill}
                      />
                      <path
                        data-slot="finance-overview-stacked-bar-chart-segment-stroke"
                        d={strokePath(stack.x, segment.top + 1, barWidth, segment.bottom - segment.top - 2)}
                        fillRule="evenodd"
                        fill={`url(#${ids}-stroke)`}
                      />
                    </g>
                  ))}
                </g>
              ))}
            </svg>

            <div
              role="slider"
              tabIndex={n ? 0 : -1}
              aria-label={`${title}, by day`}
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, n - 1)}
              aria-valuenow={active ?? Math.max(0, n - 1)}
              aria-valuetext={describe(active ?? n - 1)}
              data-slot="finance-overview-stacked-bar-chart-scrubber"
              onPointerMove={(event) => {
                if (event.pointerType === "mouse") setHovered(dayAt(event))
              }}
              onPointerDown={(event) => {
                // a tap (or a drag) reads a day on touch screens; the tooltip stays until the plot loses focus
                setHovered(dayAt(event))
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") setHovered(null)
              }}
              onKeyDown={onKeyDown}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible")) setHovered((at) => at ?? n - 1)
              }}
              onBlur={() => setHovered(null)}
              className={cn("absolute inset-0 touch-pan-y rounded-lg outline-none focus-visible:ring-2", RING)}
            />

            {activeDay && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="finance-overview-stacked-bar-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute flex flex-col items-start gap-2 rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                )}
                style={{ left: tipLeft, top: tipTop, width: tipWidth }}
              >
                <TooltipContent day={dayName(activeDay)} total={money(dayTotal)} rows={rows} money={money} />
              </div>
            )}
            {/* the same content, measured to place the tooltip */}
            {activeDay && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <TooltipContent day={dayName(activeDay)} total={money(dayTotal)} rows={rows} money={money} />
              </span>
            )}
          </div>

          {/* each day's label centred under its bar */}
          <div aria-hidden className="relative h-3.5">
            {data.map((day, i) => (
              <span key={`${i}-${day.label}`} data-slot="finance-overview-stacked-bar-chart-axis-label" className="absolute top-0" style={{ left: stacks[i]?.center ?? 0 }}>
                <span className={cn("typo-label-02-regular block -translate-x-1/2 whitespace-nowrap transition-colors duration-200", active === i ? "text-fg-loud" : "text-fg-soft")}>
                  {day.label}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Figma "Header Cell": blue-50 with a 1px blue-400 stroke inside the 48px row, so 15px of padding plus the border */}
      <div
        data-slot="finance-overview-stacked-bar-chart-footer"
        className="flex items-center gap-1.5 rounded-2xl border border-primary-blue-400 bg-primary-blue-50 p-[15px]"
      >
        <p className="typo-label-01-semibold -my-0.5 min-w-0 flex-1 truncate py-0.5 text-fg-loud">{totalLabel}</p>
        <div className="flex shrink-0 items-end gap-1.5">
          <p ref={totalRef} className="typo-label-03-semibold hug-w whitespace-nowrap text-fg-loud">
            {wholeMoney(total)}
          </p>
          <p className="typo-label-01-medium hug-w whitespace-nowrap text-fg-soft">{periodLabel}</p>
        </div>
      </div>
    </ChartCard>
  )
}

export {
  FinanceOverviewStackedBarChart,
  sampleFinanceOverviewStackedBarData,
  sampleFinanceOverviewStackedBarSeries,
  type FinanceOverviewStackedBarChartProps,
  type FinanceOverviewStackedBarColor,
  type FinanceOverviewStackedBarDay,
  type FinanceOverviewStackedBarSeries,
}
