"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ArrowCircleDownIcon, ArrowCircleUpIcon, ChevronRightIcon, HelpCircleIcon, RefreshIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatCurrency, formatDay, formatNumber, formatPercent } from "@/lib/chart-format"
import { fittedDash, niceTicks } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type PerformanceColor = "orange" | "purple" | "blue" | "green"

/** A figure of the Performance panel: this period's value against the same figure for the period before. */
type PerformanceStat = {
  /** "revenue" and "conversion" also name the Daily chart's bars: hovering the stat brings its bar forward. */
  id: string
  label: string
  value: number
  /** The period before: the change ("8.34% vs last month") is read from it. Without one there is no change line. */
  previous?: number
  /** "currency" ($23,561.16, the default), "number" (266) or "percent" (88.83%). */
  format?: "currency" | "number" | "percent"
  /** The swatch before the label; orange by default. */
  color?: PerformanceColor
}

/** One day of the Daily chart: its revenue and conversion rate, each against its target. */
type PerformanceDay = {
  /** The day, as an ISO date ("2026-06-19"). */
  date: string
  revenue: number
  revenueTarget: number
  /** In percent (50.71 is 50.71%). */
  conversion: number
  conversionTarget: number
}

type PerformanceChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The upper panel's title; also the card's accessible name. */
  title?: string
  /** The upper panel's figures, in tiles left to right (four in Figma). */
  stats?: PerformanceStat[]
  /** The soft text after a stat's change. */
  changeLabel?: string
  /** The lower panel's title. */
  dailyTitle?: string
  /** One entry per day, oldest first. The chart shows one day at a time. */
  days?: PerformanceDay[]
  /** The shown day (an index into `days`). */
  index?: number
  /** The latest day by default. */
  defaultIndex?: number
  onIndexChange?: (index: number, day: PerformanceDay) => void
  /** The orange bar's name (right axis, in the currency). */
  revenueLabel?: string
  /** The purple bar's name (left axis, in percent). */
  conversionLabel?: string
  /** The right axis' values, lowest first. Five round amounts from $0 that fit every day by default. */
  revenueTicks?: number[]
  /** The left axis' values, lowest first. Five round percentages from 0% that fit every day by default. */
  conversionTicks?: number[]
  /** Text for a day: under the bars and beside them ("June 19"), and for screen readers ("Friday, June 19, 2026"). */
  formatDate?: (date: string, context: "pill" | "label") => string
  /** Called by the refresh button, which also brings back the latest day. */
  onRefresh?: () => void
  /** Called by the help buttons after the titles. */
  onHelpClick?: (panel: "performance" | "daily") => void
  locale?: string
  currency?: string
}

type BarKey = "revenue" | "conversion"
type Bar = { key: BarKey; x: number; width: number; top: number; target: number }

// Figma geometry ("Performance Chart" 1473:83845)
const PLOT_WIDTH = 795
const PLOT_HEIGHT = 280 // the lowest tick's value sits on the plot's bottom edge, the highest on its top edge
const BAR_WIDTH = 120 // narrower when the plot is narrower than the pair
const BAR_GAP = 4 // the two bars stand 4px apart, the marker between them
const BAR_RADIUS = 6
const MARKER_WIDTH = 2
const CAP = 10 // the marker's filled triangle caps: 10px long, equilateral, narrowing to the 2px line…
const CAP_HALF = CAP / Math.sqrt(3)
const MARKER_DASH = fittedDash(PLOT_HEIGHT - 2 * (CAP - 1), 4, 4) // …and 4/4 dashes between them (262px)
const TICK_COUNT = 5
const HIT = 6 // the pointer picks a bar from 6px either side of it
const TIP_GAP = 8 // the tooltip ends 8px above the hovered bar (or its target, whichever is higher)
const TIP_PADDING_X = 24 // its 8px left and 16px right padding
const TIP_PADDING_Y = 16 // and 8px top and bottom
const SWIPE = 40 // a horizontal drag this long shows the next (or previous) day
const DRAG = 0.4 // the bars follow a drag at this share of its length…
const DRAG_MAX = 48 // …up to 48px
const STATS_AT = 0
const STAT_STAGGER = 70
const BARS_AT = 350
const GROW = 900
const MORPH = 650
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange, like its revenue
const DAY = 86_400_000

/**
 * A colour's legend dot, the Daily chart's bars (the 50 step behind, the 300 step in front) and the axis text of a
 * hovered bar. Figma rings the orange dots in orange-600 and the others in their own 500 step.
 */
const colors: Record<PerformanceColor, { dot: string; dotRing: string; target: string; value: string; text: string }> = {
  orange: {
    dot: "bg-primary-orange-500",
    dotRing: "var(--primary-orange-600)",
    target: "fill-primary-orange-50",
    value: "fill-primary-orange-300",
    text: "text-primary-orange-500",
  },
  purple: {
    dot: "bg-primary-purple-500",
    dotRing: "var(--primary-purple-500)",
    target: "fill-primary-purple-50",
    value: "fill-primary-purple-300",
    text: "text-primary-purple-500",
  },
  blue: {
    dot: "bg-primary-blue-500",
    dotRing: "var(--primary-blue-500)",
    target: "fill-primary-blue-50",
    value: "fill-primary-blue-300",
    text: "text-primary-blue-500",
  },
  green: {
    dot: "bg-primary-green-500",
    dotRing: "var(--primary-green-500)",
    target: "fill-primary-green-50",
    value: "fill-primary-green-300",
    text: "text-primary-green-500",
  },
}
const BAR_COLORS: Record<BarKey, PerformanceColor> = { revenue: "orange", conversion: "purple" }

// The Figma tiles: this month against last month. Figma writes 8.34% under every tile and $94.84 for the average
// order: the sample keeps its revenue, orders and conversion rate, makes the average order the revenue over the
// orders and reads every change from last month's figures (see FIGMA-GAPS.md).
const REVENUE = 23561.16
const ORDERS = 266
const LAST_REVENUE = 21747.42
const LAST_ORDERS = 246
const samplePerformanceStats: PerformanceStat[] = [
  { id: "revenue", label: "Revenue", value: REVENUE, previous: LAST_REVENUE, format: "currency", color: "orange" },
  { id: "orders", label: "Orders", value: ORDERS, previous: LAST_ORDERS, format: "number", color: "blue" },
  { id: "conversion", label: "Conversion rate", value: 88.83, previous: 81.99, format: "percent", color: "purple" },
  { id: "average-order", label: "Avg Order value", value: REVENUE / ORDERS, previous: LAST_REVENUE / LAST_ORDERS, format: "currency", color: "orange" },
]

/** One day per [revenue, conversion rate] from `start` (an ISO date), against the same targets every day. */
function daily(start: string, values: [number, number][], revenueTarget: number, conversionTarget: number): PerformanceDay[] {
  const from = Date.parse(`${start}T00:00:00Z`)
  return values.map(([revenue, conversion], i) => ({
    date: new Date(from + i * DAY).toISOString().slice(0, 10),
    revenue,
    revenueTarget,
    conversion,
    conversionTarget,
  }))
}

// The Figma day is 19 June 2026: its bars stand 121 and 162px (revenue against its target) and 142 and 189px
// (conversion against its target) on the $0–$2K and 0–100% axes the month produces. The days before are sample days;
// the month's revenue adds up to the Revenue tile and its conversion rates average its 88.83%.
const samplePerformanceDays = daily(
  "2026-06-01",
  [
    [1220.81, 90.27], [1000.75, 88.34], [1063.17, 90.69], [1280.59, 94.81], [1517.87, 86.98], [1627.46, 85.71],
    [1471.09, 87.2], [1059.08, 96.55], [1046.96, 95.43], [1039.51, 92.26], [1184.33, 91.17], [1111.44, 92.65],
    [1527.2, 86.58], [1350.8, 96.68], [1291.35, 87.96], [1286.36, 90.72], [1351.4, 96.57], [1266.7, 86.49],
    [864.29, 50.71],
  ],
  1157.14,
  67.5,
)

const round = (n: number) => Math.round(n * 1000) / 1000
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi)

/** y of a value on an axis whose lowest tick sits on the plot's bottom edge and highest on its top edge. */
function level(value: number, ticks: number[]) {
  const lo = ticks[0] ?? 0
  const hi = ticks[ticks.length - 1] ?? 0
  return hi > lo ? PLOT_HEIGHT * (1 - clamp((value - lo) / (hi - lo), 0, 1)) : PLOT_HEIGHT
}

/**
 * The day's bars at a plot width: centred as a pair (on a whole pixel, as Figma's 276px at 795), revenue left on the
 * right axis and the conversion rate right on the left axis, each over its target; narrower when the plot is narrower
 * than the pair.
 */
function layoutDay(day: PerformanceDay | undefined, revenueTicks: number[], conversionTicks: number[], width: number) {
  const barWidth = Math.max(1, Math.min(BAR_WIDTH, Math.floor((width - BAR_GAP) / 2)))
  const left = Math.round((width - (2 * barWidth + BAR_GAP)) / 2)
  const bars: Bar[] = [
    { key: "revenue", x: left, width: barWidth, top: level(day?.revenue ?? 0, revenueTicks), target: level(day?.revenueTarget ?? 0, revenueTicks) },
    {
      key: "conversion",
      x: left + barWidth + BAR_GAP,
      width: barWidth,
      top: level(day?.conversion ?? 0, conversionTicks),
      target: level(day?.conversionTarget ?? 0, conversionTicks),
    },
  ]
  return { center: left + barWidth + BAR_GAP / 2, bars }
}

/** A bar from the plot's bottom up to `top`, its top corners rounded 6px (less when it is shorter). */
function barPath(x: number, width: number, top: number) {
  const height = PLOT_HEIGHT - top
  if (height <= 0.01) return `M ${round(x)} ${PLOT_HEIGHT} Z`
  const r = round(Math.min(BAR_RADIUS, height, width / 2))
  const [l, rt, t] = [x, x + width, top].map(round)
  return `M ${l} ${PLOT_HEIGHT} V ${round(t + r)} A ${r} ${r} 0 0 1 ${round(l + r)} ${t} H ${round(rt - r)} A ${r} ${r} 0 0 1 ${rt} ${round(t + r)} V ${PLOT_HEIGHT} Z`
}

/** The 10px legend dot: the colour in a 0.7px ring, a soft drop shadow, a faint inner shadow and a white top edge. */
function Dot({ color }: { color: PerformanceColor }) {
  const gradient = `performance-dot-${React.useId().replace(/[^\w-]/g, "")}`
  return (
    <span
      aria-hidden
      data-slot="performance-chart-dot"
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

/** The 16px help-circle after a title. */
function HelpButton({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "relative size-4 shrink-0 cursor-pointer rounded-full text-icon-soft outline-none transition-colors duration-200 before:absolute before:-inset-2 hover:text-icon-normal focus-visible:ring-2",
        RING,
      )}
    >
      <HelpCircleIcon />
    </button>
  )
}

/** A tile of the Performance panel: the swatch and label, the value (counting to new values) and its change. */
function Stat({
  stat,
  changeLabel,
  format,
  onEmphasis,
}: {
  stat: PerformanceStat
  changeLabel: string
  format: (value: number, kind: PerformanceStat["format"]) => string
  onEmphasis: (id: string | null) => void
}) {
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const kind = stat.format ?? "currency"
  const change = stat.previous !== undefined && stat.previous !== 0 ? ((stat.value - stat.previous) / Math.abs(stat.previous)) * 100 : undefined
  const changeText = React.useCallback((n: number) => formatPercent(Math.abs(n), { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [])
  useCountUp(valueRef, stat.value, (n) => format(n, kind), { duration: 900 })
  useCountUp(changeRef, change ?? 0, changeText, { enabled: change !== undefined, duration: 900 })
  const down = change !== undefined && change < 0
  return (
    <div
      data-slot="performance-chart-stat"
      // hovering a figure the Daily chart draws brings its bar forward
      onPointerEnter={() => onEmphasis(stat.id)}
      onPointerLeave={() => onEmphasis(null)}
      className={cn(
        "flex min-w-[168px] flex-1 basis-0 flex-col justify-end gap-2.5 overflow-hidden rounded-2xl bg-surface-white p-4",
        // Figma paints later effects on top; CSS paints the first shadow on top
        "shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_var(--border-soft)]",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span data-slot="performance-chart-stat-dot" className="flex shrink-0">
          <Dot color={stat.color ?? "orange"} />
        </span>
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-label-03-medium -my-0.5 min-w-0 truncate py-0.5 text-fg-normal">{stat.label}</p>
      </div>
      {/* Figma's value box is 30px tall for the 24px style, which sets the figures lower */}
      <p
        ref={valueRef}
        data-slot="performance-chart-stat-value"
        data-value={stat.value}
        data-format={kind}
        className="typo-heading-02-semibold hug-w leading-[30px] whitespace-nowrap text-fg-loud"
      >
        {format(stat.value, kind)}
      </p>
      {change !== undefined && (
        <p data-slot="performance-chart-stat-change" className="flex items-center gap-1.5 whitespace-nowrap">
          {/* green and up, or red and down */}
          <span className={cn("flex items-center gap-1", down ? "text-error-500" : "text-primary-green-500")}>
            {down ? <ArrowCircleDownIcon className="size-3 shrink-0" /> : <ArrowCircleUpIcon className="size-3 shrink-0" />}
            <span ref={changeRef} className="typo-label-01-medium hug-w">
              {changeText(change)}
            </span>
          </span>
          {changeLabel && <span className="typo-label-02-medium hug-w -my-0.5 min-w-0 truncate py-0.5 text-fg-soft">{changeLabel}</span>}
        </p>
      )}
    </div>
  )
}

/**
 * "Performance Chart" from the Keitoto library: two panels on Background/Disable. The upper one has the period's
 * figures in tiles (revenue, orders, conversion rate and average order value), each with its change against the period
 * before; the lower one ("Daily") shows one day: its revenue against its target (orange, on the right axis) and its
 * conversion rate against its target (purple, on the left axis), the targets as pale bars behind, a dashed marker with
 * triangle caps between the two and the day in a dark pill under it. Hover a bar for its tooltip; the arrow keys, a
 * swipe or the neighbouring dates beside the pill go from day to day, and the refresh button brings back the latest.
 * Animated with anime.js: the tiles rise in with their figures counting up, the grid draws across, the targets and then
 * the bars grow from the axis, the marker grows down between them and the pill pops in; another day slides the pair
 * over while the bars morph to its values.
 */
function PerformanceChart({
  title = "Performance",
  stats = samplePerformanceStats,
  changeLabel = "vs last month",
  dailyTitle = "Daily",
  days = samplePerformanceDays,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  revenueLabel = "Revenue",
  conversionLabel = "Conversion rate",
  revenueTicks: revenueTicksProp,
  conversionTicks: conversionTicksProp,
  formatDate,
  onRefresh,
  onHelpClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: PerformanceChartProps) {
  const n = days.length
  const [indexValue, setIndex] = useControllableState({
    value: indexProp,
    defaultValue: defaultIndex ?? n - 1,
    onChange: (next: number) => {
      if (days[next]) onIndexChange?.(next, days[next])
    },
  })
  const selected = n ? clamp(Math.round(indexValue), 0, n - 1) : -1
  const day = days[selected]

  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  // Both axes fit every day, so the bars keep their scale from day to day.
  const revenueTicks = React.useMemo(() => {
    if (revenueTicksProp?.length) return [...revenueTicksProp].sort((a, b) => a - b)
    const high = Math.max(0, ...days.flatMap((d) => [d.revenue, d.revenueTarget]))
    return niceTicks(0, high > 0 ? high : 1, TICK_COUNT)
  }, [revenueTicksProp, days])
  const conversionTicks = React.useMemo(() => {
    if (conversionTicksProp?.length) return [...conversionTicksProp].sort((a, b) => a - b)
    const high = Math.max(0, ...days.flatMap((d) => [d.conversion, d.conversionTarget]))
    return niceTicks(0, high > 0 ? high : 1, TICK_COUNT)
  }, [conversionTicksProp, days])
  const { center, bars } = React.useMemo(() => layoutDay(day, revenueTicks, conversionTicks, width), [day, revenueTicks, conversionTicks, width])
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const shapeKey = bars.map((bar) => `${bar.x},${bar.width},${bar.top},${bar.target}`).join(";")

  const [hovered, setHovered] = React.useState<BarKey | null>(null)
  const [emphasis, setEmphasis] = React.useState<string | null>(null)
  const focus: BarKey | null = hovered ?? (emphasis === "revenue" || emphasis === "conversion" ? emphasis : null)

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const rate = React.useCallback((value: number) => formatPercent(value, { locale, minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale])
  const formatStat = React.useCallback(
    (value: number, kind: PerformanceStat["format"]) =>
      kind === "percent" ? rate(value) : kind === "number" ? formatNumber(value, { locale }) : money(value),
    [locale, money, rate],
  )
  const dateText = (date: string, context: "pill" | "label") =>
    formatDate
      ? formatDate(date, context)
      : formatDay(date, context === "pill" ? { month: "long", day: "numeric" } : { weekday: "long", month: "long", day: "numeric", year: "numeric" }, locale)
  const labelOf = (key: BarKey) => (key === "revenue" ? revenueLabel : conversionLabel)
  const valueOf = (key: BarKey, d: PerformanceDay) => (key === "revenue" ? money(d.revenue) : rate(d.conversion))
  const targetOf = (key: BarKey, d: PerformanceDay) => (key === "revenue" ? money(d.revenueTarget) : rate(d.conversionTarget))
  const shareOf = (key: BarKey, d: PerformanceDay) => {
    const [value, target] = key === "revenue" ? [d.revenue, d.revenueTarget] : [d.conversion, d.conversionTarget]
    return target > 0 ? formatPercent((value / target) * 100, { locale, maximumFractionDigits: 0 }) : undefined
  }

  const hoveredBar = hovered ? bars.find((bar) => bar.key === hovered) : undefined
  const tooltip =
    hoveredBar && day
      ? {
          date: `${labelOf(hoveredBar.key)} · ${shareOf(hoveredBar.key, day) ? `${shareOf(hoveredBar.key, day)} of ` : "target "}${targetOf(hoveredBar.key, day)}`,
          value: valueOf(hoveredBar.key, day),
          raw: hoveredBar.key === "revenue" ? day.revenue : day.conversion,
        }
      : undefined
  // The tooltip is centred over the hovered bar (kept inside the plot) and ends 8px above it, or above its target when
  // that is higher. Its size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 150, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipLeft = hoveredBar ? clamp(Math.round(hoveredBar.x + hoveredBar.width / 2 - tipWidth / 2), 0, Math.max(0, Math.floor(width - tipWidth))) : 0
  const tipTop = hoveredBar ? Math.max(0, Math.round(Math.min(hoveredBar.top, hoveredBar.target) - TIP_GAP - tipHeight)) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const slideRef = React.useRef<SVGGElement>(null)
  const markerRef = React.useRef<SVGGElement>(null)
  const pillRef = React.useRef<HTMLDivElement>(null)
  const pillTextRef = React.useRef<HTMLParagraphElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const refreshIconRef = React.useRef<HTMLSpanElement>(null)
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const paths = () => Array.from(root.current?.querySelectorAll<SVGPathElement>('[data-slot="performance-chart-bar-shape"]') ?? [])
  // what the entrance's callbacks need at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ bars, formatStat })
  useIsomorphicLayoutEffect(() => {
    latest.current = { bars, formatStat }
  })

  // The tooltip pops in over the first bar hovered and slides to the next one; its value counts when the same bar
  // shows another day (another bar shows its own value at once).
  const tipCount = React.useRef<JSAnimation | null>(null)
  const lastTip = React.useRef<{ key: BarKey; raw: number; left: number; top: number } | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = hoveredBar && tooltip ? { key: hoveredBar.key, raw: tooltip.raw, left: tipLeft, top: tipTop } : null
    const tip = tipRef.current
    const value = tipValueRef.current
    // a count for another bar (or a tooltip that closed) would write that bar's numbers
    if (!before || !hoveredBar || before.key !== hoveredBar.key) {
      tipCount.current?.cancel()
      tipCount.current = null
    }
    if (!hoveredBar || !tooltip || !tip || reduced) return
    if (!before) {
      animate(tip, { opacity: [0, 1], translateY: [4, 0], scale: [0.96, 1], duration: 300, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    if (before.left !== tipLeft || before.top !== tipTop)
      animate(tip, {
        translateX: [before.left - tipLeft + Number(utils.get(tip, "translateX", false) || 0), 0],
        translateY: [before.top - tipTop + Number(utils.get(tip, "translateY", false) || 0), 0],
        duration: 450,
        ease: "outExpo",
        onComplete: releaseStyles("transform"),
      })
    if (value && before.key === hoveredBar.key && before.raw !== tooltip.raw) {
      const format = hoveredBar.key === "conversion" ? rate : money
      const counter = { n: before.raw }
      const to = tooltip.raw
      tipCount.current?.cancel()
      tipCount.current = animate(counter, {
        n: to,
        duration: 450,
        ease: "outExpo",
        onUpdate: () => (value.textContent = format(counter.n)),
        onComplete: () => (value.textContent = format(to)),
      })
    }
  }, [hoveredBar?.key, tooltip?.raw, tipLeft, tipTop, reduced])
  React.useEffect(
    () => () => {
      tipCount.current?.cancel()
    },
    [],
  )

  /** Draws the bars (targets first, then the values: the order of the shapes) at `frame`'s tops. */
  const drawBars = (frame: Bar[], shapes = paths()) => {
    frame.forEach((bar, i) => {
      shapes[2 * i]?.setAttribute("d", barPath(bar.x, bar.width, bar.target))
      shapes[2 * i + 1]?.setAttribute("d", barPath(bar.x, bar.width, bar.top))
    })
  }
  // How far the entrance has grown each shape (targets, then values; null without one), so a redraw before it is done
  // (the card resized as its font loads, another day) keeps the bars where the entrance has them.
  const growing = React.useRef<{ t: number }[] | null>(null)
  const grownFrame = (growth: { t: number }[]) =>
    latest.current.bars.map((bar, i) => ({
      ...bar,
      target: PLOT_HEIGHT + (bar.target - PLOT_HEIGHT) * (growth[i]?.t ?? 1),
      top: PLOT_HEIGHT + (bar.top - PLOT_HEIGHT) * (growth[2 + i]?.t ?? 1),
    }))

  // Entrance, once the card is in view: the tiles rise in one after another with their dots popping and their figures
  // and changes counting up, the grid draws across and the axis labels come in, the targets grow from the axis and the
  // bars after them, the marker grows down between them with its caps popping, then the pill pops in.
  useChartEntrance(root, (timeline) => {
    const figures = all('[data-slot="performance-chart-stat-value"]')
    const shapes = paths()
    const marker = markerRef.current
    const counter = { t: 0 }
    const count = () => figures.forEach((el) => (el.textContent = latest.current.formatStat(Number(el.dataset.value) * counter.t, el.dataset.format as PerformanceStat["format"])))
    count()
    // targets first, then the values: [revenue target, conversion target, revenue, conversion]
    const growth = [0, 1, 2, 3].map(() => ({ t: 0 }))
    growing.current = growth
    const grow = () => drawBars(grownFrame(growth), shapes)
    grow()
    timeline
      .add(all('[data-slot="performance-chart-stat"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 800, ease: "outExpo", delay: stagger(STAT_STAGGER) }, STATS_AT)
      .add(all('[data-slot="performance-chart-stat-dot"]'), { scale: { from: 0 }, duration: 600, ease: "outBack(2.2)", delay: stagger(STAT_STAGGER) }, STATS_AT + 150)
      .add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, STATS_AT + 100)
      .add(all('[data-slot="performance-chart-stat-change"]'), { opacity: { from: 0 }, translateX: { from: -6 }, duration: 600, ease: "outQuad", delay: stagger(STAT_STAGGER) }, STATS_AT + 350)
      .add(all('[data-slot="performance-chart-grid-line"]'), { x2: { from: 0 }, duration: 900, ease: "outQuad", delay: stagger(50, { from: "last" }) }, 150)
      .add(all('[data-slot="performance-chart-tick"][data-side="left"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45, { from: "last" }) }, 250)
      .add(all('[data-slot="performance-chart-tick"][data-side="right"]'), { opacity: { from: 0 }, translateX: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(45, { from: "last" }) }, 250)
    growth.forEach((state, i) => timeline.add(state, { t: [0, 1], duration: GROW, ease: "outExpo", onUpdate: grow }, BARS_AT + (i < 2 ? i * 90 : 260 + (i - 2) * 90)))
    if (marker) {
      timeline
        .add(marker.querySelectorAll('[data-cap="start"]'), { scale: { from: 0 }, duration: 450, ease: "outBack(2.2)" }, BARS_AT + 250)
        .add(marker.querySelectorAll("line"), { y2: { from: CAP - 1 }, duration: 700, ease: "outQuad" }, BARS_AT + 300)
        .add(marker.querySelectorAll('[data-cap="end"]'), { scale: { from: 0 }, duration: 450, ease: "outBack(2.2)" }, BARS_AT + 850)
    }
    if (pillRef.current) timeline.add(pillRef.current, { opacity: { from: 0 }, translateY: { from: 6 }, scale: { from: 0.94 }, duration: 550, ease: "outBack(1.6)" }, BARS_AT + 700)
    return () => {
      if (growing.current === growth) growing.current = null
      growth.forEach((state) => (state.t = 1))
      drawBars(latest.current.bars, shapes)
      figures.forEach((el) => (el.textContent = latest.current.formatStat(Number(el.dataset.value), el.dataset.format as PerformanceStat["format"])))
    }
  })

  // Another day (or new data) morphs the bars from the shapes on screen; a step from day to day also slides the pair
  // in from that side and the pill's date after it. A resize redraws at once; while the entrance runs, the bars are
  // redrawn as far as it has grown them.
  const shown = React.useRef(bars)
  const lastShape = React.useRef({ shapeKey, width, selected })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastShape.current
    lastShape.current = { shapeKey, width, selected }
    if (before.shapeKey === shapeKey && before.selected === selected) return
    const shapes = paths()
    const morphing = !!morph.current
    morph.current?.cancel()
    morph.current = null
    const entrance = growing.current
    if (entrance?.some((state) => state.t < 1)) {
      shown.current = bars
      drawBars(grownFrame(entrance), shapes)
      return
    }
    const draw = (frame: Bar[]) => {
      shown.current = frame
      drawBars(frame, shapes)
    }
    if (reduced || (before.width !== width && !morphing && before.selected === selected)) {
      draw(bars)
      return
    }
    const from = shown.current
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t
    const at = (t: number) =>
      bars.map((bar, i) => {
        const start = from[i] ?? { ...bar, top: PLOT_HEIGHT, target: PLOT_HEIGHT }
        return { ...bar, x: lerp(start.x, bar.x, t), width: lerp(start.width, bar.width, t), top: lerp(start.top, bar.top, t), target: lerp(start.target, bar.target, t) }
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
        draw(latest.current.bars)
      },
    })
    const direction = Math.sign(selected - before.selected)
    if (direction && before.width === width) {
      const slide = slideRef.current
      if (slide) animate(slide, { translateX: [direction * 28 + Number(utils.get(slide, "translateX", false) || 0), 0], duration: MORPH, ease: "outExpo" })
      if (pillTextRef.current)
        animate(pillTextRef.current, { opacity: [0, 1], translateX: [direction * 12, 0], duration: 450, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    }
  }, [shapeKey, selected, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // New ticks fade their labels in again.
  const ticksKey = `${revenueTicks.join(";")}|${conversionTicks.join(";")}`
  const lastTicks = React.useRef(ticksKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastTicks.current
    lastTicks.current = ticksKey
    if (before === ticksKey || reduced) return
    animate(all('[data-slot="performance-chart-tick"]'), { opacity: [0, 1], duration: 450, delay: stagger(30), ease: "outQuad", onComplete: releaseStyles("opacity") })
  }, [ticksKey, reduced])

  const select = (next: number) => {
    if (!n) return
    setIndex(clamp(next, 0, n - 1))
  }
  const refresh = () => {
    onRefresh?.()
    select(n - 1)
    if (refreshIconRef.current && !reduced) animate(refreshIconRef.current, { rotate: [0, -360], duration: 700, ease: "outExpo", onComplete: releaseStyles("transform") })
  }

  // Pointer: hovering a bar shows its tooltip, a horizontal drag (or swipe) of 40px goes to the next or previous day
  // (the bars follow it a little), and a tap on a bar toggles its tooltip.
  const drag = React.useRef<{ id: number; x: number; dx: number } | null>(null)
  const localX = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    return (event.clientX - box.left) / zoom
  }
  const barAt = (x: number) => bars.find((bar) => x >= bar.x - HIT && x <= bar.x + bar.width + HIT)?.key ?? null
  const follow = (dx: number) => {
    const slide = slideRef.current
    if (slide && !reduced) utils.set(slide, { translateX: clamp(dx * DRAG, -DRAG_MAX, DRAG_MAX) })
  }
  const settleDrag = () => {
    const slide = slideRef.current
    if (slide && !reduced) animate(slide, { translateX: 0, duration: 500, ease: "outExpo" })
  }
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    drag.current = { id: event.pointerId, x: localX(event), dx: 0 }
  }
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const x = localX(event)
    const current = drag.current
    if (current && current.id === event.pointerId) {
      current.dx = x - current.x
      if (Math.abs(current.dx) > 4) {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId)
        setHovered(null)
        follow(current.dx)
        return
      }
    }
    if (event.pointerType !== "touch") setHovered(barAt(x))
  }
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    drag.current = null
    if (!current || current.id !== event.pointerId) return
    if (Math.abs(current.dx) >= SWIPE) {
      const next = selected + (current.dx < 0 ? 1 : -1)
      if (next >= 0 && next < n) select(next)
      settleDrag()
      return
    }
    if (Math.abs(current.dx) > 4) {
      settleDrag()
      return
    }
    // a tap
    const key = barAt(localX(event))
    setHovered((previous) => (event.pointerType === "touch" && previous === key ? null : key))
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowRight: selected + 1, ArrowUp: selected + 1, ArrowLeft: selected - 1, ArrowDown: selected - 1, PageUp: selected + 7, PageDown: selected - 7, Home: 0, End: n - 1 }[
      event.key
    ]
    if (next === undefined || !n) return
    event.preventDefault()
    setHovered(null)
    select(next)
  }

  const valueText = day
    ? `${dateText(day.date, "label")}: ${revenueLabel} ${money(day.revenue)} of ${money(day.revenueTarget)} target, ${conversionLabel} ${rate(day.conversion)} of ${rate(day.conversionTarget)} target`
    : undefined
  const previousDay = days[selected - 1]
  const nextDay = days[selected + 1]
  const tickText = (side: "left" | "right", tick: number) => (side === "left" ? formatPercent(tick, { locale }) : formatCompactCurrency(tick, { locale, currency }))
  const axis = (side: "left" | "right") => {
    const ticks = side === "left" ? conversionTicks : revenueTicks
    const key: BarKey = side === "left" ? "conversion" : "revenue"
    return (
      // Figma "Y Axis Labels": 35px wide on the left and 34px on the right (wider labels widen them), spread from the
      // top down to 8px short of the axis, left-aligned; the labels of a hovered bar's axis take its colour. The right
      // column runs 1px into the card's padding, so "$1.5K" (34.8px) leaves the plot Figma's 795px.
      <div
        aria-hidden
        className={cn("hug-w flex min-w-[35px] shrink-0 flex-col justify-between pb-2", side === "right" && "-mr-px")}
        style={{ height: PLOT_HEIGHT }}
      >
        {[...ticks].reverse().map((tick) => (
          <span
            key={tick}
            data-slot="performance-chart-tick"
            data-side={side}
            className={cn("typo-label-02-regular whitespace-nowrap transition-colors duration-300", focus === key ? colors[BAR_COLORS[key]].text : "text-fg-soft")}
          >
            {tickText(side, tick)}
          </span>
        ))}
      </div>
    )
  }
  const sideDay = (target: PerformanceDay | undefined, step: -1 | 1) => (
    // Figma's three slots are equally wide whatever their padding: flex-1 items without padding share the row evenly
    <span className="flex h-[18px] min-w-0 flex-1 basis-0 items-center justify-center">
      {target && (
        // the neighbouring day: there to click while the pointer is over the chart (Figma keeps the slot empty)
        <button
          type="button"
          tabIndex={-1}
          aria-label={dateText(target.date, "label")}
          onClick={() => {
            setHovered(null)
            select(selected + step)
          }}
          className="flex min-w-0 cursor-pointer items-center gap-1 rounded-md text-fg-soft opacity-0 outline-none transition-[opacity,color] duration-300 group-focus-within/daily:opacity-100 group-hover/daily:opacity-100 hover:text-fg-normal motion-reduce:transition-none"
        >
          {step < 0 && <ChevronRightIcon className="size-3.5 shrink-0 rotate-180" />}
          <span className="typo-label-02-medium -my-0.5 min-w-0 truncate py-0.5">{dateText(target.date, "pill")}</span>
          {step > 0 && <ChevronRightIcon className="size-3.5 shrink-0" />}
        </button>
      )}
    </span>
  )

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-2 bg-surface-disable", className)} {...props}>
      <div data-slot="performance-chart-panel" className="flex flex-col gap-5 overflow-hidden rounded-[20px] bg-surface-white p-3">
        <div className="flex min-w-0 items-center gap-3">
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">{title}</p>
          <HelpButton label={`About ${title.toLowerCase()}`} onClick={() => onHelpClick?.("performance")} />
        </div>
        {stats.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {stats.map((stat) => (
              <Stat key={stat.id} stat={stat} changeLabel={changeLabel} format={formatStat} onEmphasis={setEmphasis} />
            ))}
          </div>
        )}
      </div>

      <div data-slot="performance-chart-daily" className="group/daily flex flex-col overflow-hidden rounded-[20px] bg-surface-white">
        <div className="flex items-center gap-2 p-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {/* Figma's title box is 30px tall for the 24px style, which sets the text lower */}
            <p className="typo-heading-02-semibold min-w-0 truncate leading-[30px] text-fg-loud">{dailyTitle}</p>
            <HelpButton label={`About ${dailyTitle.toLowerCase()}`} onClick={() => onHelpClick?.("daily")} />
          </div>
          <ChartButton size="icon" corner="rounded" aria-label="Refresh" onClick={refresh} className={RING}>
            <span ref={refreshIconRef} className="flex">
              <RefreshIcon />
            </span>
          </ChartButton>
        </div>

        <div className="flex flex-col gap-4 p-4">
          <div className="flex items-start gap-3">
            {axis("left")}

            <div ref={plotRef} data-slot="performance-chart-plot" className="relative min-w-0 flex-1" style={{ height: PLOT_HEIGHT }}>
              <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                {/* Figma "Grid Line": 1px over [y - 1, y] at each tick, Border/Soft, the axis Border/Sub */}
                {revenueTicks.map((tick, i) => {
                  const y = PLOT_HEIGHT * (1 - i / Math.max(1, revenueTicks.length - 1)) - 0.5
                  return <line key={i} data-slot="performance-chart-grid-line" x1={0} x2={width} y1={y} y2={y} className={i === 0 ? "stroke-border-sub" : "stroke-border-soft"} />
                })}
                {/* the marker: a 2px Text/Loud line dashed 4/4 between two filled triangle caps pointing at each other,
                    under the bars (Figma stacks it below them, so the bottom cap shows in the gap between them) */}
                <g ref={markerRef} data-slot="performance-chart-marker" className="fill-fg-loud">
                  <line x1={center} x2={center} y1={CAP - 1} y2={PLOT_HEIGHT - CAP + 1} strokeWidth={MARKER_WIDTH} className="stroke-fg-loud" {...MARKER_DASH} />
                  <polygon
                    data-cap="start"
                    points={`${center - CAP_HALF},0 ${center + CAP_HALF},0 ${center + MARKER_WIDTH / 2},${CAP} ${center - MARKER_WIDTH / 2},${CAP}`}
                    className="origin-top [transform-box:fill-box]"
                  />
                  <polygon
                    data-cap="end"
                    points={`${center - CAP_HALF},${PLOT_HEIGHT} ${center + CAP_HALF},${PLOT_HEIGHT} ${center + MARKER_WIDTH / 2},${PLOT_HEIGHT - CAP} ${center - MARKER_WIDTH / 2},${PLOT_HEIGHT - CAP}`}
                    className="origin-bottom [transform-box:fill-box]"
                  />
                </g>
                {/* the pair slides as one when the day changes (anime.js owns this group's transform) */}
                <g ref={slideRef} data-slot="performance-chart-bars">
                  {bars.map((bar) => {
                    const tone = colors[BAR_COLORS[bar.key]]
                    return (
                      <g
                        key={bar.key}
                        data-slot="performance-chart-bar"
                        data-series={bar.key}
                        className={cn("transition-opacity duration-300 motion-reduce:transition-none", focus && focus !== bar.key && "opacity-35")}
                      >
                        {/* the target: the colour's 50 step behind; the value: its 300 step in front, both 6px round on top */}
                        <path data-slot="performance-chart-bar-shape" d={barPath(bar.x, bar.width, bar.target)} className={tone.target} />
                        <path data-slot="performance-chart-bar-shape" d={barPath(bar.x, bar.width, bar.top)} className={tone.value} />
                        {bar.top < bar.target - 1 && (
                          // a value past its target hides the pale bar: a white line marks the target on it
                          <line x1={bar.x} x2={bar.x + bar.width} y1={bar.target} y2={bar.target} strokeWidth={2} className="stroke-surface-white/70" />
                        )}
                      </g>
                    )
                  })}
                </g>
              </svg>

              <div
                role="slider"
                tabIndex={n ? 0 : -1}
                aria-label={`${dailyTitle}: ${revenueLabel} and ${conversionLabel.toLowerCase()}`}
                aria-orientation="horizontal"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, n - 1)}
                aria-valuenow={Math.max(0, selected)}
                aria-valuetext={valueText}
                data-slot="performance-chart-scrubber"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => {
                  drag.current = null
                  settleDrag()
                }}
                onPointerLeave={(event) => {
                  if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) setHovered(null)
                }}
                onBlur={() => setHovered(null)}
                onKeyDown={onKeyDown}
                className={cn("absolute inset-0 cursor-grab touch-pan-y rounded-lg outline-none select-none focus-visible:ring-2 active:cursor-grabbing", RING)}
              />

              {tooltip && (
                <div
                  ref={tipRef}
                  aria-hidden
                  data-slot="performance-chart-tooltip"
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
              {/* the same lines with their final text, measured to place the tooltip (the visible value counts) */}
              {tooltip && (
                <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                  <ChartTooltipLines label={tooltip.date} value={tooltip.value} />
                </span>
              )}
            </div>

            {axis("right")}
          </div>

          {/* Figma "June 19 Row": the day in a dark pill in the middle of three equal slots; the outer ones hold the
              neighbouring days, shown while the pointer is over the panel */}
          <div className="flex items-center gap-[15px] px-11">
            {sideDay(previousDay, -1)}
            <div className="flex min-w-0 flex-1 basis-0">
              {day && (
                <div ref={pillRef} data-slot="performance-chart-pill" className="flex w-full min-w-0 items-center justify-center overflow-hidden rounded-lg bg-surface-muted p-1.5">
                  <p ref={pillTextRef} aria-live="polite" className="typo-label-02-semibold min-w-0 flex-1 truncate text-center text-fg-white">
                    {dateText(day.date, "pill")}
                  </p>
                </div>
              )}
            </div>
            {sideDay(nextDay, 1)}
          </div>
        </div>
      </div>
    </ChartCard>
  )
}

export { PerformanceChart, samplePerformanceDays, samplePerformanceStats, type PerformanceChartProps, type PerformanceColor, type PerformanceDay, type PerformanceStat }
