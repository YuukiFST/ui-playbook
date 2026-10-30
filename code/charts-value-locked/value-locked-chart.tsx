"use client"

import { animate, stagger, svg, utils, type AnimationParams, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ChartChangeBadge } from "@/components/ui/chart-change-badge"
import { DotsHorizontalIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatNumber, formatPercent, formatTime } from "@/lib/chart-format"
import { alignPolylines, areaPath, bridgeWalk, linePath, reachAt, valueAt, xAtLength } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type ValueLockedPoint = {
  /** Position along the period, 0 (start) to 1 (end); the points are spread evenly when it is left out. */
  x?: number
  /** The value locked at that moment. */
  value: number
  /** The moment, shown in the tooltip ("Wed, Oct 21, 2 PM"). */
  label: string
}

/** One bar of the Transactions panel: a slot of the period (a day of a week, a month of a year). */
type ValueLockedBar = {
  /** The slot, shown in the bar's tooltip ("Thu, Oct 22"). */
  label: string
  /** Transactions in the slot. */
  value: number
}

/** One segment of the Week / Month / Year control and what the card shows for it. */
type ValueLockedPeriod = {
  value: string
  label: string
  /** The value locked over the period, oldest first. The last point is the current total. */
  points: ValueLockedPoint[]
  /** The point the cursor starts on (an index into `points`); the last one by default. */
  defaultIndex?: number
  /** Money that came in and went out over the period; the net flow is the difference. */
  inflow: number
  outflow: number
  /** Transactions over the period in equal slots, oldest first: one bar each. */
  transactions: ValueLockedBar[]
  /** Change of the transactions against the period before, in percent. */
  transactionsChange?: number
}

type ValueLockedChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The label over the total (the active period's last value). */
  totalLabel?: string
  /** Change of the total in percent ("8.34" → ↑ 8.34% in green, negative values in red), with its label. */
  change?: number
  changeLabel?: string
  periods?: ValueLockedPeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The selected point of the active period: the cursor rests on it. A new period selects its `defaultIndex`. */
  index?: number
  defaultIndex?: number
  onIndexChange?: (index: number, point: ValueLockedPoint) => void
  inflowLabel?: string
  outflowLabel?: string
  netFlowLabel?: string
  /** The label of the lower panel. */
  transactionsLabel?: string
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

type Point = { x: number; y: number }
type BarShape = { x: number; w: number; lit: number }
type Corner = "tl" | "tr" | "br" | "bl"

// Figma geometry ("Value Locked Chart" 1473:88712)
const PLOT_WIDTH = 560
const PLOT_HEIGHT = 242 // the Plot Area frame: the dots, the area and the line fill its top 240px, the cursor all of it
const AREA_BOTTOM = 240
const LINE_BOTTOM = 102 // the line is fitted to the plot: its highest value on the top edge, its lowest 102px down
const DOT_PITCH = 6 // Figma "Dot Grid": a 2px dot at the top-left of every 6px cell, an alpha mask over the area
const AREA_FADE = 1 / 1.013 // the area's gradient: blue-300 at its top to transparent blue-100 98.7% of the way down
const RING_HALF = 4 // the marker: a 4px white centre in a 1px blue-100 inner ring and a 1px blue-500 ring (8px in all)
const TIP_GAP = 8 // between the marker's ring and the tooltip
const TIP_PADDING_X = 24 // the dark tooltip's padding: 8px left, 16px right
const TIP_PADDING_Y = 16 // and 8px top and bottom
const BARS_WIDTH = 260 // Figma "Bars": seven 32px bars 6px apart, flush right
const BARS_HEIGHT = 54 // seven 6px segments 2px apart
const BAR_MAX = 32
const BAR_GAP = 6
const LEVELS = 7
const SEGMENT = 6
const SEGMENT_GAP = 2
const BAR_FADE = 0.207 // the bars' gradient: blue-50 over the bottom 20.7% of the box, then to blue-300 at its top
const BAR_TIP_GAP = 8 // between a bar's top and its tooltip
const RING = "focus-visible:ring-primary-blue-500/40" // the card's focus rings are blue, like its line
const DRAW_AT = 400
const DRAW_DURATION = 1400
const RIDE = 450
const MORPH = 900
const MARK_SHIFT = 5 // the corner marks lock in from 5px out

const NOW = Date.UTC(2026, 9, 28, 14) // the samples end on Wednesday 28 October 2026, 2 PM
const HOUR = 3_600_000
const DAY = 24 * HOUR
const M = 1_000_000

const moment = (time: number) => formatTime(time, { weekday: "short", month: "short", day: "numeric", hour: "numeric" })
const day = (time: number) => formatTime(time, { weekday: "short", month: "short", day: "numeric" })
const date = (time: number, year = false) => formatTime(time, year ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" })
/** "Oct 2 – 4", or "Sep 29 – Oct 1" across a month's end. */
const span = (from: number, to: number) =>
  new Date(from).getUTCMonth() === new Date(to).getUTCMonth() ? `${date(from)} – ${new Date(to).getUTCDate()}` : `${date(from)} – ${date(to)}`

// The Figma line: its vertices at their x on the 560px plot, valued on a scale that puts its rise (102px) at the week's
// net flow ($526.2M in − $264.8M out = $261.4M) and its end at the current total, $23,561.16M.
const WEEK: [number, number][] = [
  [0, 23299.76],
  [30.635, 23340.76],
  [105.383, 23402.27],
  [143.37, 23371.52],
  [181.357, 23340.76],
  [256.718, 23389.46],
  [294.705, 23369.59],
  [313.698, 23359.66],
  [332.691, 23349.73],
  [429.497, 23389.46],
  [484.639, 23511.19],
  [560, 23561.16],
]

// Week is the Figma card (the last seven days, Wednesday to Wednesday); Month (30 days, up 8.34%: the badge) and Year
// (53 weeks) are generated, seeded so they are the same on every render, and end at the same total. Every line rises
// by its period's net flow.
const sampleValueLockedPeriods: ValueLockedPeriod[] = [
  {
    value: "week",
    label: "Week",
    points: WEEK.map(([x, value]) => ({ x: x / 560, value: value * M, label: moment(NOW - 7 * DAY + Math.round((x / 560) * 168) * HOUR) })),
    defaultIndex: 4,
    inflow: 526.2 * M,
    outflow: 264.8 * M,
    transactions: [3.5, 5.62, 4.97, 1.83, 3.29, 2.51, 5.08].map((value, i) => ({ value: value * M, label: day(NOW - (6 - i) * DAY) })),
    transactionsChange: 8.34,
  },
  {
    value: "month",
    label: "Month",
    points: bridgeWalk(7, 30, 21747.42, 23561.16, 520).map((value, i) => ({ value: value * M, label: date(NOW - (29 - i) * DAY) })),
    defaultIndex: 20,
    inflow: 3128.55 * M,
    outflow: 1314.81 * M,
    transactions: [11.2, 12.9, 10.4, 13.6, 9.8, 12.1, 14.3, 11.6, 10.9, 10.8].map((value, i) => ({
      value: value * M,
      label: span(NOW - (29 - 3 * i) * DAY, NOW - (27 - 3 * i) * DAY),
    })),
    transactionsChange: 5.12,
  },
  {
    value: "year",
    label: "Year",
    points: bridgeWalk(31, 53, 15904.21, 23561.16, 2400).map((value, i) => ({ value: value * M, label: date(NOW - (52 - i) * 7 * DAY, true) })),
    defaultIndex: 40,
    inflow: 14212.38 * M,
    outflow: 6555.43 * M,
    transactions: [86.4, 91.2, 104.7, 98.3, 112.6, 108.9, 121.4, 117.2, 109.8, 126.5, 131.7, 118.3].map((value, i) => ({
      value: value * M,
      label: formatTime(Date.UTC(2025, 10 + i, 1), { month: "long", year: "numeric" }),
    })),
    transactionsChange: 21.6,
  },
]

/**
 * The line at a plot width: each point at its x (spread evenly without one), fitted between the plot's top edge (the
 * highest value) and LINE_BOTTOM (the lowest), as in Figma.
 */
function layoutLine(points: ValueLockedPoint[], width: number): Point[] {
  const n = points.length
  const values = points.map((point) => point.value)
  const max = n ? Math.max(...values) : 0
  const min = n ? Math.min(...values) : 0
  const y = (value: number) => (max > min ? ((max - value) / (max - min)) * LINE_BOTTOM : LINE_BOTTOM / 2)
  return points.map((point, i) => ({ x: (point.x ?? (n > 1 ? i / (n - 1) : 0.5)) * width, y: y(point.value) }))
}

/** The Transactions bars: as wide as fits (32px at most) and flush right, each lit to its share of the tallest. */
function layoutBars(bars: ValueLockedBar[]): BarShape[] {
  const n = bars.length
  const max = Math.max(0, ...bars.map((bar) => bar.value))
  const w = n ? Math.min(BAR_MAX, (BARS_WIDTH - (n - 1) * BAR_GAP) / n) : BAR_MAX
  const left = BARS_WIDTH - n * w - Math.max(0, n - 1) * BAR_GAP
  return bars.map((bar, i) => ({
    x: left + i * (w + BAR_GAP),
    w,
    lit: bar.value > 0 && max > 0 ? Math.min(LEVELS, Math.max(1, Math.round((bar.value / max) * LEVELS))) : 0,
  }))
}

/** The top of segment `row` (0 at the bottom). */
const segmentTop = (row: number) => BARS_HEIGHT - (row + 1) * SEGMENT - row * SEGMENT_GAP

/**
 * Figma "Corner Marks": a 1px Icon/Soft bracket at each corner of the parent (which must be positioned), `size` long
 * each way. `offset` moves the lines out from the parent's edges (Figma centres the panels' marks on the edges: 0; the
 * button's sit on its ring, half a pixel out; the tab's half a pixel in). Each mark is a small SVG on whole pixels
 * with the fraction in its path, so the half-pixel lines anti-alias like Figma's.
 */
function CornerMarks({ size, offset = 0, className }: { size: number; offset?: number; className?: string }) {
  const box = Math.ceil(size) + 4
  const near = 2 - offset
  const far = box - 2 + offset
  const marks: { corner: Corner; style: React.CSSProperties; d: string }[] = [
    { corner: "tl", style: { left: -2, top: -2 }, d: `M${near} ${near + size}V${near}H${near + size}` },
    { corner: "tr", style: { right: -2, top: -2 }, d: `M${far - size} ${near}H${far}V${near + size}` },
    { corner: "br", style: { right: -2, bottom: -2 }, d: `M${far} ${far - size}V${far}H${far - size}` },
    { corner: "bl", style: { left: -2, bottom: -2 }, d: `M${near + size} ${far}H${near}V${far - size}` },
  ]
  return (
    <>
      {marks.map((mark) => (
        <svg
          key={mark.corner}
          aria-hidden
          data-slot="value-locked-chart-corner-mark"
          data-corner={mark.corner}
          width={box}
          height={box}
          className={cn("pointer-events-none absolute overflow-visible", className)}
          style={mark.style}
        >
          <path d={mark.d} fill="none" strokeWidth={1} className="stroke-icon-soft" />
        </svg>
      ))}
    </>
  )
}

/**
 * "Value Locked Chart" from the Keitoto library: two white panels with corner marks on a grey card. The upper one has
 * the total value locked with its monthly change, a Week / Month / Year switch, the value line over a dot grid that
 * fades out downward, a cursor on the selected point (a blue line fading out both ways and a ringed square on the line)
 * and the period's inflow, outflow and net flow; the lower one the period's transactions, with their change, beside an
 * equaliser of segmented bars. Hover (or drag on touch) moves the cursor and shows the moment's value, a click or the
 * arrow keys select a point; the bars show their slot's count the same way. Animated with anime.js: the panels rise
 * and their corner marks lock in, the numbers count up, the line draws itself with the dots filling in behind its tip,
 * the cursor grows out of the marker as the line reaches it and the bars light up segment by segment; a new period
 * morphs the line (the cursor riding along) while the numbers count and the bars light up again.
 */
function ValueLockedChart({
  title = "Value Locked",
  totalLabel = "Total value locked",
  change = 8.34,
  changeLabel = "vs last month",
  periods = sampleValueLockedPeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  inflowLabel = "Inflow",
  outflowLabel = "Outflow",
  netFlowLabel = "Net flow",
  transactionsLabel = "Transactions",
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: ValueLockedChartProps) {
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod ?? periods[0]?.value ?? "", onChange: onPeriodChange })
  const period = periods.find((option) => option.value === periodValue) ?? periods[0]
  const points = React.useMemo(() => period?.points ?? [], [period])
  const n = points.length
  const startOf = (option: ValueLockedPeriod | undefined) => {
    const count = option?.points.length ?? 0
    return Math.min(Math.max(0, Math.round(option?.defaultIndex ?? count - 1)), Math.max(0, count - 1))
  }
  const [indexValue, setIndex] = useControllableState({ value: indexProp, defaultValue: defaultIndex ?? startOf(period) })
  const selected = n ? Math.min(Math.max(Math.round(indexValue), 0), n - 1) : -1
  const select = (next: number, list = points) => {
    if (!list.length) return
    const at = Math.min(Math.max(next, 0), list.length - 1)
    setIndex(at)
    onIndexChange?.(at, list[at])
  }

  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const line = React.useMemo(() => layoutLine(points, width), [points, width])
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const dataKey = `${period?.value}|${points.map((point) => `${point.x ?? ""}=${point.value}`).join(";")}`

  const [hovered, setHovered] = React.useState<number | null>(null)
  const [focused, setFocused] = React.useState(false)
  // the tooltip keeps showing the last point while it fades out
  const [tipIndex, setTipIndex] = React.useState<number | null>(null)
  const hover = (index: number | null) => {
    setHovered(index)
    if (index !== null) setTipIndex(index)
  }
  const active = hovered !== null && hovered < n ? hovered : selected
  const point = points[active]
  // The cursor stands on whole pixels, so its 2px line and the square stay sharp, as in Figma.
  const cursorX = line[active] ? Math.round(line[active].x) : Math.round(width / 2)
  const cursorY = line[active] ? Math.round(line[active].y) : Math.round(LINE_BOTTOM / 2)

  const money = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale, currency])
  const flow = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency, minimumFractionDigits: 1 }), [locale, currency])
  const signedFlow = React.useCallback(
    (value: number) => formatCompactCurrency(value, { locale, currency, minimumFractionDigits: 1, signDisplay: "exceptZero" }),
    [locale, currency],
  )
  const percent = React.useCallback((value: number) => formatPercent(Math.abs(value), { locale, minimumFractionDigits: 2 }), [locale])
  const count = React.useCallback(
    (value: number) => formatNumber(value, { locale, notation: "compact", signDisplay: "exceptZero", minimumFractionDigits: Math.abs(value) >= 1000 ? 1 : 0 }),
    [locale],
  )
  const barCount = React.useCallback((value: number) => formatNumber(value, { locale, notation: "compact", maximumFractionDigits: 2 }), [locale])

  const total = points.length ? points[points.length - 1].value : 0
  const inflow = period?.inflow ?? 0
  const outflow = period?.outflow ?? 0
  const net = inflow - outflow
  const bars = React.useMemo(() => period?.transactions ?? [], [period])
  const shapes = React.useMemo(() => layoutBars(bars), [bars])
  const transactions = bars.reduce((sum, bar) => sum + bar.value, 0)
  const transactionsChange = period?.transactionsChange
  const barsKey = `${period?.value}|${shapes.map((shape) => `${shape.x},${shape.w},${shape.lit}`).join(";")}`

  // The tooltip sits right of the marker, or left of it near the right edge, centred on it (inside the plot). Its size
  // is measured on an invisible copy that holds the final text.
  const tipOn = hovered !== null || focused
  const shown = tipIndex !== null && tipIndex < n ? tipIndex : active
  const tipPoint = points[shown]
  const tipX = line[shown] ? Math.round(line[shown].x) : 0
  const tipY = line[shown] ? Math.round(line[shown].y) : 0
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 112, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const flipped = tipX + RING_HALF + TIP_GAP + tipWidth > width
  const tipLeft = flipped ? tipX - RING_HALF - TIP_GAP - tipWidth : tipX + RING_HALF + TIP_GAP
  const tipTop = Math.round(Math.min(Math.max(tipY - tipHeight / 2, 0), Math.max(0, PLOT_HEIGHT - tipHeight)))

  // The Transactions bars' hover works the same way, its tooltip centred over the active bar.
  const [barHovered, setBarHovered] = React.useState<number | null>(null)
  const [barFocused, setBarFocused] = React.useState(false)
  const [barTipIndex, setBarTipIndex] = React.useState<number | null>(null)
  const hoverBar = (index: number | null) => {
    setBarHovered(index)
    if (index !== null) setBarTipIndex(index)
  }
  const slots = bars.length
  const barActive = barHovered !== null && barHovered < slots ? barHovered : barFocused && barTipIndex !== null && barTipIndex < slots ? barTipIndex : null
  const barTipOn = barActive !== null
  const barShown = barTipIndex !== null && barTipIndex < slots ? barTipIndex : null
  const [barSizerRef, barSizer] = useChartSize<HTMLSpanElement>({ width: 80, height: 38 })
  const barTipWidth = barSizer.width + TIP_PADDING_X
  const barTipHeight = barSizer.height + TIP_PADDING_Y
  const barTipShape = barShown !== null ? shapes[barShown] : undefined
  const barTipLeft = barTipShape ? Math.round(Math.min(Math.max(barTipShape.x + barTipShape.w / 2 - barTipWidth / 2, 0), Math.max(0, BARS_WIDTH - barTipWidth))) : 0
  const barTipTop = barTipShape ? Math.round((barTipShape.lit ? segmentTop(barTipShape.lit - 1) : BARS_HEIGHT) - BAR_TIP_GAP - barTipHeight) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const thumbRef = React.useRef<HTMLSpanElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const inflowRef = React.useRef<HTMLParagraphElement>(null)
  const outflowRef = React.useRef<HTMLParagraphElement>(null)
  const netRef = React.useRef<HTMLParagraphElement>(null)
  const transactionsRef = React.useRef<HTMLParagraphElement>(null)
  const transactionsChangeRef = React.useRef<HTMLSpanElement>(null)
  const lineRef = React.useRef<SVGPathElement>(null)
  const areaRef = React.useRef<SVGPathElement>(null)
  const wipeRef = React.useRef<SVGRectElement>(null)
  const cursorRef = React.useRef<SVGGElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const barTipRef = React.useRef<HTMLDivElement>(null)
  const barTipValueRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")

  const totalText = money(total)
  // what the entrance's callbacks and the redraws need (the card may be resized before it scrolls into view)
  const latest = React.useRef({ line, cursorX, cursorY, total, inflow, outflow, net, transactions, change, transactionsChange })
  useIsomorphicLayoutEffect(() => {
    latest.current = { line, cursorX, cursorY, total, inflow, outflow, net, transactions, change, transactionsChange }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])

  // New values count from the previous ones.
  useCountUp(totalRef, total, money, { duration: 900 })
  useCountUp(changeRef, change, percent, { duration: 900 })
  useCountUp(inflowRef, inflow, flow, { duration: 900 })
  useCountUp(outflowRef, outflow, flow, { duration: 900 })
  useCountUp(netRef, net, signedFlow, { duration: 900 })
  useCountUp(transactionsRef, transactions, count, { duration: 900 })
  useCountUp(transactionsChangeRef, transactionsChange ?? 0, percent, { enabled: transactionsChange !== undefined, duration: 900 })
  useCountUp(tipValueRef, tipPoint?.value ?? 0, money, { duration: 400 })
  useCountUp(barTipValueRef, barShown !== null ? (bars[barShown]?.value ?? 0) : 0, barCount, { duration: 400 })

  // What is on screen: the line (a morph moves it) and the cursor's x (a ride moves it), the cursor's y read off the
  // line. With nothing moving the cursor sits on the latest whole pixels.
  const scene = React.useRef({ line, x: cursorX })
  const tweens = React.useRef<{ morph: JSAnimation | null; ride: JSAnimation | null }>({ morph: null, ride: null })
  const paint = React.useCallback(() => {
    const idle = !tweens.current.morph && !tweens.current.ride
    const drawn = idle ? latest.current.line : scene.current.line
    const x = idle ? latest.current.cursorX : scene.current.x
    const y = idle ? latest.current.cursorY : valueAt(drawn, x)
    lineRef.current?.setAttribute("d", linePath(drawn))
    areaRef.current?.setAttribute("d", areaPath(drawn, AREA_BOTTOM))
    const cursor = cursorRef.current
    if (!cursor) return
    const [top, bottom] = Array.from(cursor.querySelectorAll<SVGRectElement>("[data-segment]"))
    top?.setAttribute("x", String(x - 1))
    top?.setAttribute("height", String(Math.max(0, y - RING_HALF)))
    bottom?.setAttribute("x", String(x - 1))
    bottom?.setAttribute("y", String(y + RING_HALF))
    bottom?.setAttribute("height", String(Math.max(0, PLOT_HEIGHT - y - RING_HALF)))
    cursor.querySelector('[data-slot="value-locked-chart-marker"]')?.setAttribute("transform", `translate(${x} ${y})`)
  }, [])

  // Entrance, once the card is in view: the panels rise and their corner marks lock in, the numbers count up and the
  // badges pop, the line draws itself left to right with the dots filling in behind its tip, the cursor grows out of
  // the marker as the line reaches it, and the Transactions bars light up from the bottom, one after another.
  useChartEntrance(root, (timeline) => {
    const add = (targets: Element[], params: AnimationParams, at: number) => {
      if (targets.length) timeline.add(targets, params, at)
    }
    const back = releaseStyles("opacity", "transform")
    const numbers = { total: totalRef.current, change: changeRef.current, inflow: inflowRef.current, outflow: outflowRef.current, net: netRef.current, transactions: transactionsRef.current, transactionsChange: transactionsChangeRef.current }
    const counter = { t: 0 }
    const countAll = () => {
      const now = latest.current
      if (numbers.total) numbers.total.textContent = money(now.total * counter.t)
      if (numbers.change) numbers.change.textContent = percent(now.change * counter.t)
      if (numbers.inflow) numbers.inflow.textContent = flow(now.inflow * counter.t)
      if (numbers.outflow) numbers.outflow.textContent = flow(now.outflow * counter.t)
      if (numbers.net) numbers.net.textContent = signedFlow(now.net * counter.t)
      if (numbers.transactions) numbers.transactions.textContent = count(now.transactions * counter.t)
      if (numbers.transactionsChange && now.transactionsChange !== undefined) numbers.transactionsChange.textContent = percent(now.transactionsChange * counter.t)
    }
    countAll()
    timeline.add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: countAll }, 150)

    add(all('[data-slot="value-locked-chart-panel"]'), { opacity: { from: 0 }, translateY: { from: 12 }, duration: 800, ease: "outExpo", delay: stagger(120), onComplete: back }, 0)
    for (const [k, mark] of all('[data-slot="value-locked-chart-corner-mark"]').entries()) {
      const corner = mark.dataset.corner as Corner
      const dx = corner === "tl" || corner === "bl" ? -MARK_SHIFT : MARK_SHIFT
      const dy = corner === "tl" || corner === "tr" ? -MARK_SHIFT : MARK_SHIFT
      timeline.add(mark, { opacity: { from: 0 }, translateX: { from: dx }, translateY: { from: dy }, duration: 650, ease: "outBack(1.8)", onComplete: back }, 180 + (k % 4) * 40 + Math.floor(k / 4) * 60)
    }
    add(all('[data-slot="chart-change-badge"]'), { opacity: { from: 0 }, scale: { from: 0.8 }, duration: 600, ease: "outBack(2)", delay: stagger(500), onComplete: back }, 350)
    add(all('[data-slot="value-locked-chart-stat"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 700, ease: "outExpo", delay: stagger(80), onComplete: back }, 500)

    const lineEl = lineRef.current
    const wipe = wipeRef.current
    const cursor = cursorRef.current
    if (lineEl) timeline.add(svg.createDrawable(lineEl), { draw: ["0 0", "0 1"], duration: DRAW_DURATION, ease: "inOutSine" }, DRAW_AT)
    if (wipe) {
      // the dotted area's clip follows the stroke's tip
      const drawn = { f: 0 }
      wipe.setAttribute("width", "0")
      timeline.add(
        drawn,
        {
          f: [0, 1],
          duration: DRAW_DURATION,
          ease: "inOutSine",
          onUpdate: () => {
            const now = latest.current.line
            wipe.setAttribute("width", String(xAtLength(now, drawn.f)))
          },
          onComplete: () => wipe.setAttribute("width", "100%"),
        },
        DRAW_AT,
      )
    }
    if (cursor) {
      const at = DRAW_AT + reachAt(line, cursorX) * DRAW_DURATION
      timeline
        .add(cursor.querySelectorAll('[data-slot="value-locked-chart-marker"] > g'), { scale: { from: 0 }, duration: 500, ease: "outBack(2.4)" }, at - 120)
        .add(cursor.querySelectorAll("[data-segment]"), { scaleY: { from: 0 }, duration: 700, ease: "outExpo" }, at)
    }
    // the bars light up segment by segment, a bar after the other
    for (const segment of all('[data-slot="value-locked-chart-segment"]')) {
      const bar = Number(segment.dataset.bar)
      const row = Number(segment.dataset.row)
      timeline.add(segment, { opacity: { from: 0 }, scaleY: { from: 0.3 }, duration: 380, ease: "outBack(2)", onComplete: back }, 700 + bar * 70 + row * 55)
    }
    return () => {
      // createDrawable leaves its dash attributes (revert sets them to "hidden"): give the plain line back
      for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) lineEl?.removeAttribute(attribute)
      wipe?.setAttribute("width", "100%")
      counter.t = 1
      countAll()
    }
  })

  // A new point sends the cursor riding along the line to it; new data morphs the line and its area (resampled on the
  // same x positions) while the cursor rides to its new point on the moving line. A resize redraws at once.
  const lastScene = React.useRef({ dataKey, width, cursorX })
  useIsomorphicLayoutEffect(() => {
    const before = lastScene.current
    lastScene.current = { dataKey, width, cursorX }
    const run = tweens.current
    if (reduced || before.width !== width) {
      run.morph?.cancel()
      run.ride?.cancel()
      run.morph = null
      run.ride = null
      scene.current = { line, x: cursorX }
      paint()
      return
    }
    const newData = before.dataKey !== dataKey
    if (newData) {
      run.morph?.cancel()
      const pair = scene.current.line.length && line.length ? alignPolylines(scene.current.line, line) : null
      const state = { t: 0 }
      const step = () => {
        scene.current.line = pair ? pair.xs.map((x, i) => ({ x, y: pair.from[i] + (pair.to[i] - pair.from[i]) * state.t })) : line
        paint()
      }
      run.morph = animate(state, {
        t: 1,
        duration: MORPH,
        ease: "outExpo",
        onUpdate: step,
        onComplete: () => {
          run.morph = null
          scene.current.line = line
          paint()
        },
      })
      step()
    }
    if (before.cursorX !== cursorX) {
      run.ride?.cancel()
      const state = { x: scene.current.x }
      const step = () => {
        scene.current.x = state.x
        paint()
      }
      run.ride = animate(state, {
        x: cursorX,
        duration: newData ? MORPH : RIDE,
        ease: "outExpo",
        onUpdate: step,
        onComplete: () => {
          run.ride = null
          scene.current.x = cursorX
          paint()
        },
      })
      step()
    } else if (!newData && !run.morph && !run.ride) paint()
  }, [dataKey, width, cursorX, cursorY, reduced, paint])
  React.useEffect(
    () => () => {
      tweens.current.morph?.cancel()
      tweens.current.ride?.cancel()
    },
    [],
  )

  // The thumb slides to a new period (with its corner marks).
  const periodIndex = Math.max(0, periods.findIndex((option) => option.value === period?.value))
  const lastPeriodIndex = React.useRef(periodIndex)
  useIsomorphicLayoutEffect(() => {
    const from = lastPeriodIndex.current
    lastPeriodIndex.current = periodIndex
    const thumb = thumbRef.current
    if (reduced || from === periodIndex || !thumb) return
    const inFlight = utils.get(thumb, "translateX", false) as number
    animate(thumb, { translateX: [(from - periodIndex) * thumb.offsetWidth + inFlight, 0], duration: 550, ease: "outExpo", onComplete: releaseStyles("transform") })
  }, [periodIndex, reduced])

  // Another period lights the Transactions bars up again (the entrance lights them the first time).
  const lastBars = React.useRef(barsKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastBars.current
    lastBars.current = barsKey
    if (before === barsKey || reduced) return
    for (const segment of all('[data-slot="value-locked-chart-segment"]')) {
      const bar = Number(segment.dataset.bar)
      const row = Number(segment.dataset.row)
      animate(segment, { opacity: [0, 1], scaleY: [0.3, 1], duration: 360, delay: bar * 28 + row * 40, ease: "outBack(2)", onComplete: releaseStyles("opacity", "transform") })
    }
  }, [barsKey, reduced])

  // The tooltips glide from point to point (and pop in again when they change sides).
  const lastTip = React.useRef({ tipLeft, tipTop, flipped, tipOn })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { tipLeft, tipTop, flipped, tipOn }
    const tip = tipRef.current
    if (!tip || reduced || !tipOn || !before.tipOn) return
    if (before.flipped !== flipped) {
      animate(tip, { scale: [0.94, 1], duration: 250, ease: "outQuad", onComplete: releaseStyles("transform") })
      return
    }
    if (before.tipLeft === tipLeft && before.tipTop === tipTop) return
    animate(tip, {
      translateX: [before.tipLeft - tipLeft + (utils.get(tip, "translateX", false) as number), 0],
      translateY: [before.tipTop - tipTop + (utils.get(tip, "translateY", false) as number), 0],
      duration: RIDE,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [tipLeft, tipTop, flipped, tipOn, reduced])
  const lastBarTip = React.useRef({ barTipLeft, barTipTop, barTipOn })
  useIsomorphicLayoutEffect(() => {
    const before = lastBarTip.current
    lastBarTip.current = { barTipLeft, barTipTop, barTipOn }
    const tip = barTipRef.current
    if (!tip || reduced || !barTipOn || !before.barTipOn || (before.barTipLeft === barTipLeft && before.barTipTop === barTipTop)) return
    animate(tip, {
      translateX: [before.barTipLeft - barTipLeft + (utils.get(tip, "translateX", false) as number), 0],
      translateY: [before.barTipTop - barTipTop + (utils.get(tip, "translateY", false) as number), 0],
      duration: 350,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [barTipLeft, barTipTop, barTipOn, reduced])

  const changePeriod = (next: string) => {
    const option = periods.find((candidate) => candidate.value === next)
    if (!option || option.value === period?.value) return
    setHovered(null)
    setBarHovered(null)
    setPeriod(option.value)
    select(startOf(option), option.points)
  }
  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = periods.length - 1
    const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: last }[event.key]
    if (next === undefined || last < 0) return
    event.preventDefault()
    const at = next > last ? 0 : next < 0 ? last : next
    changePeriod(periods[at].value)
    const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    tabs?.[at]?.focus()
  }

  // Pointer positions in the plot's own pixels (the live demo may scale the card with CSS zoom): the nearest point.
  const pointAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    let best = 0
    for (let i = 1; i < line.length; i++) if (Math.abs(line[i].x - x) < Math.abs(line[best].x - x)) best = i
    return best
  }
  const onPlotKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setFocused(false)
      setHovered(null)
      return
    }
    const page = Math.max(1, Math.round((n - 1) / 10))
    const next = { ArrowRight: selected + 1, ArrowUp: selected + 1, ArrowLeft: selected - 1, ArrowDown: selected - 1, PageUp: selected + page, PageDown: selected - page, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const at = Math.min(Math.max(next, 0), n - 1)
    setHovered(null)
    setFocused(true)
    setTipIndex(at)
    select(at)
  }
  const barAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    let best = 0
    for (let i = 1; i < shapes.length; i++) if (Math.abs(shapes[i].x + shapes[i].w / 2 - x) < Math.abs(shapes[best].x + shapes[best].w / 2 - x)) best = i
    return best
  }
  const onBarsKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const m = shapes.length
    if (!m) return
    if (event.key === "Escape") {
      setBarFocused(false)
      return
    }
    const at = barActive ?? m - 1
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: m - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setBarFocused(true)
    setBarTipIndex(Math.min(Math.max(next, 0), m - 1))
  }

  const selectedPoint = points[selected]
  const valueText = selectedPoint ? `${selectedPoint.label}: ${money(selectedPoint.value)}` : undefined
  const barSlider = barActive ?? Math.max(0, shapes.length - 1)
  const barText = bars[barSlider] ? `${bars[barSlider].label}: ${barCount(bars[barSlider].value)}` : undefined
  const thumbStyle = {
    left: `calc(2px + ${periodIndex} * (100% - 4px) / ${Math.max(periods.length, 1)})`,
    "--tab-count": Math.max(periods.length, 1),
  } as React.CSSProperties

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-3 bg-surface-disable", className)} {...props}>
      <section data-slot="value-locked-chart-panel" className="relative flex flex-col gap-6 bg-surface-white p-5">
        <CornerMarks size={9} />
        {/* Figma lays the header out space-between with an 80px gap; a 16px one keeps the title from truncating early */}
        <div className="flex items-center justify-between gap-4">
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-heading-01-semibold -my-0.5 min-w-0 flex-1 truncate py-0.5 text-fg-loud">{title}</p>
          <span className="relative flex shrink-0">
            <ChartButton size="icon" aria-label="More options" onClick={onMoreClick} className={cn("rounded-none", RING)}>
              <DotsHorizontalIcon />
            </ChartButton>
            <CornerMarks size={5.139} offset={0.5} />
          </span>
        </div>

        <div className="flex items-end gap-2.5">
          <div className="flex shrink-0 flex-col items-start gap-2.5">
            <p className="typo-label-03-medium hug-w whitespace-nowrap text-fg-normal">{totalLabel}</p>
            <p ref={totalRef} data-slot="value-locked-chart-total" className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
              {totalText}
            </p>
          </div>
          <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
            <ChartChangeBadge value={change} format={percent} valueRef={changeRef} valueClassName="whitespace-nowrap" />
            {changeLabel && <span className="typo-label-02-medium hug-w min-w-0 truncate text-fg-normal">{changeLabel}</span>}
          </div>
        </div>

        {periods.length > 1 && (
          <div role="radiogroup" aria-label="Period" className="relative flex bg-surface-base p-0.5">
            {/* a tab's width rounded up to whole pixels: Figma's marks are drawn for a 186px tab on its 185.33px one */}
            <span
              ref={thumbRef}
              aria-hidden
              data-slot="value-locked-chart-thumb"
              className={cn(
                "pointer-events-none absolute inset-y-0.5 bg-surface-white shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_#ececec]",
                // the rounded width wins where CSS round() is supported (important: the plain width comes later in the CSS)
                "w-[calc((100%_-_4px)/var(--tab-count))] [width:round(up,calc((100%_-_4px)/var(--tab-count)),1px)]!",
              )}
              style={thumbStyle}
            >
              <CornerMarks size={5} offset={-0.5} />
            </span>
            {periods.map((option, i) => {
              const on = option.value === period?.value
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  data-slot="value-locked-chart-tab"
                  onClick={() => changePeriod(option.value)}
                  onKeyDown={(event) => onTabKeyDown(event, i)}
                  className={cn(
                    "relative flex min-w-0 flex-1 cursor-pointer items-center justify-center px-5 py-[11px] whitespace-nowrap outline-none transition-colors duration-200",
                    "focus-visible:ring-2 focus-visible:ring-inset",
                    RING,
                    on ? "typo-label-02-semibold text-fg-loud" : "typo-label-02-medium text-fg-normal hover:text-fg-loud",
                  )}
                >
                  {/* hug-w: whole-pixel widths, like Figma's text boxes */}
                  <span className="hug-w">{option.label}</span>
                </button>
              )
            })}
          </div>
        )}

        <div className="flex flex-col gap-6">
          <div ref={plotRef} data-slot="value-locked-chart-plot" className="relative" style={{ height: PLOT_HEIGHT }}>
            {/* the plot clips like Figma's frame: the line's top edge and a cursor on an end are cut */}
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
              <defs>
                {/* Figma "Dot Grid" (3,760 dots): a 2px dot at the top-left of every 6px cell, the area's alpha mask */}
                <pattern id={`${ids}-dots`} width={DOT_PITCH} height={DOT_PITCH} patternUnits="userSpaceOnUse">
                  <circle cx={1} cy={1} r={1} fill="#fff" />
                </pattern>
                <mask id={`${ids}-mask`} maskUnits="userSpaceOnUse" x={0} y={0} width="100%" height={AREA_BOTTOM}>
                  <rect width="100%" height={AREA_BOTTOM} fill={`url(#${ids}-dots)`} />
                </mask>
                {/* Primary/Blue/blue-300 at the area's top to blue-100 at 0% (an SVG gradient: Figma doesn't premultiply) */}
                <linearGradient id={`${ids}-fill`} x1="0" y1="0" x2="0" y2={AREA_FADE}>
                  <stop offset="0" style={{ stopColor: "var(--primary-blue-300)" }} />
                  <stop offset="1" style={{ stopColor: "var(--primary-blue-100)", stopOpacity: 0 }} />
                </linearGradient>
                {/* the cursor's segments: blue-500 at the marker, fading to blue-50 at the plot's edges */}
                <linearGradient id={`${ids}-up`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: "var(--primary-blue-50)" }} />
                  <stop offset="1" style={{ stopColor: "var(--primary-blue-500)" }} />
                </linearGradient>
                <linearGradient id={`${ids}-down`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: "var(--primary-blue-500)" }} />
                  <stop offset="1" style={{ stopColor: "var(--primary-blue-50)" }} />
                </linearGradient>
                {/* the cursor's two soft drop shadows (0 4 16 black at 8%, 0 2 4 at 6%) */}
                <filter id={`${ids}-shadow`} x="-50%" y="-10%" width="200%" height="130%" colorInterpolationFilters="sRGB">
                  <feOffset in="SourceAlpha" dy={4} result="far" />
                  <feGaussianBlur in="far" stdDeviation={7.2} result="farBlur" />
                  <feColorMatrix in="farBlur" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.08 0" result="farShadow" />
                  <feOffset in="SourceAlpha" dy={2} result="near" />
                  <feGaussianBlur in="near" stdDeviation={1.8} result="nearBlur" />
                  <feColorMatrix in="nearBlur" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.06 0" result="nearShadow" />
                  <feMerge>
                    <feMergeNode in="farShadow" />
                    <feMergeNode in="nearShadow" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <clipPath id={`${ids}-wipe`}>
                  <rect ref={wipeRef} x="0" y="0" width="100%" height={PLOT_HEIGHT} />
                </clipPath>
              </defs>
              {line.length > 0 && (
                <>
                  <path
                    ref={areaRef}
                    data-slot="value-locked-chart-area"
                    d={areaPath(line, AREA_BOTTOM)}
                    fill={`url(#${ids}-fill)`}
                    mask={`url(#${ids}-mask)`}
                    clipPath={`url(#${ids}-wipe)`}
                  />
                  {/* Figma "Chart Line": Primary/Blue/blue-500, 2px, mitred */}
                  <path ref={lineRef} data-slot="value-locked-chart-line" d={linePath(line)} fill="none" strokeWidth={2} className="stroke-primary-blue-500" />
                </>
              )}
              {point && (
                <g ref={cursorRef} data-slot="value-locked-chart-cursor" filter={`url(#${ids}-shadow)`}>
                  <rect
                    data-segment="up"
                    x={cursorX - 1}
                    y={0}
                    width={2}
                    height={Math.max(0, cursorY - RING_HALF)}
                    fill={`url(#${ids}-up)`}
                    className="origin-bottom [transform-box:fill-box]"
                  />
                  <rect
                    data-segment="down"
                    x={cursorX - 1}
                    y={cursorY + RING_HALF}
                    width={2}
                    height={Math.max(0, PLOT_HEIGHT - cursorY - RING_HALF)}
                    fill={`url(#${ids}-down)`}
                    className="origin-top [transform-box:fill-box]"
                  />
                  {/* the marker: a 1px blue-500 ring around a 1px blue-100 inner ring around white */}
                  <g data-slot="value-locked-chart-marker" transform={`translate(${cursorX} ${cursorY})`}>
                    <g className="origin-center [transform-box:fill-box]">
                      <rect x={-RING_HALF} y={-RING_HALF} width={2 * RING_HALF} height={2 * RING_HALF} className="fill-primary-blue-500" />
                      <rect x={1 - RING_HALF} y={1 - RING_HALF} width={2 * RING_HALF - 2} height={2 * RING_HALF - 2} className="fill-primary-blue-100" />
                      <rect x={2 - RING_HALF} y={2 - RING_HALF} width={2 * RING_HALF - 4} height={2 * RING_HALF - 4} className="fill-surface-white" />
                    </g>
                  </g>
                </g>
              )}
            </svg>

            <div
              role="slider"
              tabIndex={n ? 0 : -1}
              aria-label={`${title} over the ${period?.label.toLowerCase() ?? "period"}`}
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, n - 1)}
              aria-valuenow={Math.max(0, selected)}
              aria-valuetext={valueText}
              data-slot="value-locked-chart-scrubber"
              onPointerMove={(event) => hover(pointAt(event))}
              onPointerDown={(event) => hover(pointAt(event))}
              onPointerLeave={() => setHovered(null)}
              onPointerUp={(event) => {
                if (event.button === 0) select(pointAt(event))
              }}
              onFocus={(event) => {
                if (!event.currentTarget.matches(":focus-visible")) return
                setFocused(true)
                setTipIndex(selected)
              }}
              onBlur={() => setFocused(false)}
              onKeyDown={onPlotKeyDown}
              className={cn("absolute inset-0 cursor-pointer touch-pan-y outline-none focus-visible:ring-2", RING)}
            />

            {tipPoint && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="value-locked-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap transition-opacity duration-200 motion-reduce:transition-none",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                  !tipOn && "opacity-0",
                )}
                style={{ left: tipLeft, top: tipTop }}
              >
                <ChartTooltipLines label={tipPoint.label} value={money(tipPoint.value)} valueRef={tipValueRef} />
              </div>
            )}
            {/* the same lines with their final text, measured to place the tooltip (the visible value changes width while it counts) */}
            {tipPoint && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <ChartTooltipLines label={tipPoint.label} value={money(tipPoint.value)} />
              </span>
            )}
          </div>

          {/* Figma: three equal columns 8px apart; on a narrow card the last one wraps */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-x-2 gap-y-4">
            {[
              { key: "inflow", label: inflowLabel, ref: inflowRef, text: flow(inflow), tone: "text-fg-loud" },
              { key: "outflow", label: outflowLabel, ref: outflowRef, text: flow(outflow), tone: "text-fg-loud" },
              { key: "net", label: netFlowLabel, ref: netRef, text: signedFlow(net), tone: net < 0 ? "text-error-500" : "text-primary-green-500" },
            ].map((stat) => (
              <div key={stat.key} data-slot="value-locked-chart-stat" className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <p className="typo-label-03-medium -my-0.5 max-w-full truncate py-0.5 text-fg-soft">{stat.label}</p>
                {/* the Figma text box is 30px tall for the 24px style, which centres the glyphs 3px lower */}
                <p ref={stat.ref} className={cn("typo-heading-02-semibold hug-w leading-[30px] whitespace-nowrap transition-colors duration-300", stat.tone)}>
                  {stat.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section data-slot="value-locked-chart-panel" className="relative flex flex-col bg-surface-white p-5">
        <CornerMarks size={9} />
        {/* the bars wrap under the count on a card too narrow for both */}
        <div className="flex flex-wrap items-end gap-x-2.5 gap-y-4 py-2">
          <div className="flex min-w-0 flex-[1_1_auto] items-end gap-2.5">
            <div className="flex shrink-0 flex-col items-start gap-2.5">
              <p className="typo-label-03-medium hug-w whitespace-nowrap text-fg-normal">{transactionsLabel}</p>
              <p ref={transactionsRef} data-slot="value-locked-chart-transactions" className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
                {count(transactions)}
              </p>
            </div>
            {transactionsChange !== undefined && <ChartChangeBadge value={transactionsChange} format={percent} valueRef={transactionsChangeRef} valueClassName="whitespace-nowrap" />}
          </div>

          <div data-slot="value-locked-chart-bars" className="relative ml-auto shrink-0" style={{ width: BARS_WIDTH, height: BARS_HEIGHT }}>
            <svg aria-hidden width={BARS_WIDTH} height={BARS_HEIGHT} className="pointer-events-none absolute inset-0 overflow-visible">
              <defs>
                {/* Figma "Gradient Overlay" seen through the bars: blue-50 up to 20.7% of the box, then to blue-300 at its top */}
                <linearGradient id={`${ids}-bars`} gradientUnits="userSpaceOnUse" x1="0" y1={BARS_HEIGHT} x2="0" y2="0">
                  <stop offset={BAR_FADE} style={{ stopColor: "var(--primary-blue-50)" }} />
                  <stop offset="1" style={{ stopColor: "var(--primary-blue-300)" }} />
                </linearGradient>
              </defs>
              <g key={period?.value} fill={`url(#${ids}-bars)`}>
                {shapes.map((shape, i) => (
                  <g
                    key={i}
                    data-slot="value-locked-chart-bar"
                    className={cn("transition-opacity duration-200 motion-reduce:transition-none", barActive !== null && i !== barActive && "opacity-35")}
                  >
                    {Array.from({ length: shape.lit }, (_, row) => (
                      <rect
                        key={row}
                        data-slot="value-locked-chart-segment"
                        data-bar={i}
                        data-row={row}
                        x={shape.x}
                        y={segmentTop(row)}
                        width={shape.w}
                        height={SEGMENT}
                        rx={2}
                        className="origin-bottom [transform-box:fill-box]"
                      />
                    ))}
                  </g>
                ))}
              </g>
            </svg>
            <div
              role="slider"
              tabIndex={shapes.length ? 0 : -1}
              aria-label={`${transactionsLabel} by ${period?.label.toLowerCase() ?? "period"}`}
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, shapes.length - 1)}
              aria-valuenow={barSlider}
              aria-valuetext={barText}
              data-slot="value-locked-chart-bars-scrubber"
              onPointerMove={(event) => hoverBar(barAt(event))}
              onPointerDown={(event) => hoverBar(barAt(event))}
              onPointerLeave={() => setBarHovered(null)}
              onFocus={(event) => {
                if (!event.currentTarget.matches(":focus-visible")) return
                setBarFocused(true)
                setBarTipIndex(barSlider)
              }}
              onBlur={() => setBarFocused(false)}
              onKeyDown={onBarsKeyDown}
              className={cn("absolute inset-0 cursor-pointer touch-pan-y outline-none focus-visible:ring-2", RING)}
            />
            {barShown !== null && bars[barShown] && (
              <div
                ref={barTipRef}
                aria-hidden
                data-slot="value-locked-chart-bars-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap transition-opacity duration-200 motion-reduce:transition-none",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                  !barTipOn && "opacity-0",
                )}
                style={{ left: barTipLeft, top: barTipTop }}
              >
                <ChartTooltipLines label={bars[barShown].label} value={barCount(bars[barShown].value)} valueRef={barTipValueRef} />
              </div>
            )}
            {barShown !== null && bars[barShown] && (
              <span ref={barSizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <ChartTooltipLines label={bars[barShown].label} value={barCount(bars[barShown].value)} />
              </span>
            )}
          </div>
        </div>
      </section>
    </ChartCard>
  )
}

export {
  ValueLockedChart,
  sampleValueLockedPeriods,
  type ValueLockedBar,
  type ValueLockedChartProps,
  type ValueLockedPeriod,
  type ValueLockedPoint,
}
