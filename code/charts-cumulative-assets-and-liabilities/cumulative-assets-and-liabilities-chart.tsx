"use client"

import { animate, stagger, svg, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartCard } from "@/components/ui/chart-card"
import { ClockIcon, PieChartIcon } from "@/components/ui/chart-icons"
import { ChartLegendSwatch } from "@/components/ui/chart-legend-swatch"
import { ChartMenu, ChartMenuContent, ChartMenuRadioGroup, ChartMenuRadioItem, ChartMenuTrigger } from "@/components/ui/chart-menu"
import { ChartSwatch } from "@/components/ui/chart-swatch"
import { ChartTickLabel } from "@/components/ui/chart-tick-label"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatCurrency, formatDay } from "@/lib/chart-format"
import { alignPolylines, fittedDash, linePath, niceTicks, smoothPath, valueAt, xAtLength } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type CumulativeSeries = "assets" | "liabilities"

type CumulativePoint = {
  /** The day, as an ISO date ("2025-03-14"). */
  date: string
  /** Cumulative assets on that day: the green line. */
  assets: number
  /** Cumulative liabilities on that day: the red area. */
  liabilities: number
}

/** One option of the period menu and the points it shows. */
type CumulativePeriod = {
  value: string
  /** The badge's text ("YTD"). */
  label: string
  /** Oldest first; the points are spaced evenly across the plot. */
  data: CumulativePoint[]
  /** Labels spread evenly under the plot; by default the months the data covers ("Jan" … "Jul"). */
  axis?: string[]
}

type CumulativeAssetsAndLiabilitiesChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The grey pill on the right of the title. */
  tag?: string
  /** The glyph in the blue tile (12px, white). */
  icon?: React.ReactNode
  /** The legend's names of the two series. */
  assetsLabel?: string
  liabilitiesLabel?: string
  /** The tooltip's names of the two series and of their difference. */
  tooltipLabels?: { assets?: string; liabilities?: string; net?: string }
  periods?: CumulativePeriod[]
  period?: string
  /** The period the card opens with ("ytd", the Figma card); the first period when no period has this value. */
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The series switched off in the legend. */
  hiddenSeries?: CumulativeSeries[]
  defaultHiddenSeries?: CumulativeSeries[]
  onHiddenSeriesChange?: (hidden: CumulativeSeries[]) => void
  /** The y-axis values, lowest first. Five round values around the shown series by default. */
  ticks?: number[]
  /** Text for a day in the tooltip ("Mar 14, 2025") and, once per month, under the plot ("Mar"). */
  formatDate?: (date: string, context: "axis" | "tooltip") => string
  locale?: string
  currency?: string
}

type Point = { x: number; y: number }

// Figma geometry ("Cumulative Assets and Liabilities Chart" 1473:84327)
const SLOT = "cumulative-assets-and-liabilities-chart"
const PLOT_WIDTH = 470
const PLOT_HEIGHT = 280
const GRID_TOP = 8 // the grid lines sit at 8, 76, 144, 212 and 280; Figma draws a 1px line at y over [y - 1, y]
const SCALE_TOP = 7 // the highest tick is level with the top grid line's upper edge, where the drawn line peaks…
const SCALE_BOTTOM = PLOT_HEIGHT // …and the lowest with the bottom line's lower edge, where it starts
const AREA_BASE = PLOT_HEIGHT - 1 // the liabilities area sits on the bottom line
const OVERHANG = 1 // the points run to the far side of the 1px axis line on the plot's right edge
const TICK_COUNT = 5
const DOT = 10
const TIP_GAP = 12 // between the cursor and the tooltip
const TIP_PADDING_X = 24 // the tooltip's 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const TIP_ROW = 15 // the date row's middle, level with the higher dot
const DRAW_AT = 350
const DRAW_DURATION = 1400
const RIDE = 400
const MORPH = 750
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-primary-green-500/40" // the card's focus rings are green
const BADGE = "flex shrink-0 items-center gap-1 rounded-full bg-primary-green-50 px-2.5 py-1.5 text-primary-green-500"

const DAY = 86_400_000
const JAN_1 = Date.UTC(2025, 0, 1)
const STEP = 211 / 67 // days between Figma's points: 68 of them from 1 January to 31 July 2025

/** Points `first`, `first + 1`, … counted from 1 January 2025, STEP days apart (rounded to whole days). */
function sampleDays(first: number, assets: number[], liabilities: number[]): CumulativePoint[] {
  return assets.map((value, i) => ({
    date: new Date(JAN_1 + Math.round((first + i) * STEP) * DAY).toISOString().slice(0, 10),
    assets: value,
    liabilities: liabilities[i] ?? 0,
  }))
}

// The Figma card: 68 points from 1 January to 31 July 2025, read off the drawn line and area on the $50K–$250K axis
// (the line starts at $50,000 and peaks at $250,000; the area is sampled at the line's points).
const FIGMA_DAYS = sampleDays(
  0,
  [
    50000, 57858.69, 53460.71, 69754.87, 66654.65, 62977.64, 62689.25, 55767.84, 65068.49, 74585.43, 89437.63, 83813.99, 92321.55, 94268.21,
    91744.77, 107966.84, 112292.72, 108255.23, 101045.42, 119069.94, 123107.43, 137454.94, 141780.82, 147764.96, 166222.06, 176532.08, 168240.8,
    159300.65, 151009.37, 162545.06, 177757.75, 195782.26, 193403.03, 193907.72, 187923.58, 180785.87, 187779.38, 185039.65, 178478.73,
    193619.32, 187635.18, 196647.44, 192177.36, 207822.64, 220728.19, 221088.68, 232263.88, 228514.78, 230173.04, 233705.84, 243078.59, 250000,
    249423.22, 241780.82, 234282.62, 236517.66, 235940.88, 239545.78, 233922.13, 228082.19, 221737.56, 213157.89, 217339.58, 227649.6, 242718.1,
    237815.43, 241276.14, 233489.55,
  ],
  [
    50732.6, 50732.6, 54765.9, 58868.43, 62300.11, 64814.16, 65887.01, 65859.37, 65095.52, 64006.3, 63180.48, 63005.8, 63573.64, 64886.46,
    66813.91, 68962.97, 70795.7, 71924.15, 72233.83, 71759.64, 70515.83, 68769.54, 67100.15, 65989.01, 65516.47, 65408.42, 65656.73, 66262.63,
    67179.72, 68311.58, 69535.58, 70738.96, 71842.27, 72873, 74094.81, 75493.98, 76959.89, 78333.32, 79478.04, 80333.2, 80796.88, 80202.92,
    78580.77, 76389.32, 74339.73, 73110.53, 73088.38, 74914.01, 81703.74, 94726.13, 104109.9, 107705.04, 109819.89, 111741.52, 113676.47,
    115915.22, 118819.97, 122779.07, 128076.32, 134843.92, 151597.73, 167729.53, 179621.09, 191184.76, 204649.46, 224740.91, 240289.57, 250000,
  ],
)
// August to December 2024, for the year: generated
const LATE_2024 = sampleDays(
  -48,
  [
    66729.44, 65438.74, 64468.52, 63284.8, 62095.47, 66289.03, 62035.71, 64421.24, 65175.15, 68953.47, 64587.15, 66335.28, 65759.89, 71075.41,
    64767, 66201.79, 70023.24, 65755.99, 67694.29, 67251.96, 66380.56, 62352.26, 64840.48, 65598.22, 61099.25, 63321.76, 66170.29, 61918.98,
    62487.56, 61709.79, 65661.29, 64824.16, 60945, 62654.23, 63774.14, 61436.41, 58820.09, 61080.93, 59864.03, 61000.44, 58710.11, 60402.31,
    58449.92, 57658.48, 57490.8, 58368.82, 55579.91, 58148.87,
  ],
  [
    57073.47, 56995.78, 56761.53, 56683.77, 56684.61, 56728.84, 56639.65, 56696.31, 56567.47, 56481.46, 56450.2, 56419.17, 56281.45, 56285.43,
    56176.31, 56126.57, 56091.08, 55977.77, 55857.63, 55840.85, 55888.76, 55862.08, 55895.51, 55780.46, 55686.2, 55515.16, 55214.26, 55028.97,
    54764.69, 54521.8, 54289.15, 53971.11, 53762.01, 53605.78, 53383.04, 53088.47, 52828.16, 52562.15, 52359.48, 52139.66, 51954.8, 51862.65,
    51773.76, 51624.43, 51485.37, 51327.4, 51185.6, 51088.85,
  ],
)

// Year to date is the Figma card; the last three months and the last year are views of the same history.
const sampleCumulativeAssetsPeriods: CumulativePeriod[] = [
  { value: "3m", label: "3M", data: FIGMA_DAYS.filter((point) => point.date >= "2025-05-01") },
  { value: "ytd", label: "YTD", data: FIGMA_DAYS },
  { value: "1y", label: "1Y", data: [...LATE_2024, ...FIGMA_DAYS] },
]

/**
 * Where everything sits for some points at a plot width. The points are spaced evenly from the plot's left edge to the
 * far side of the axis line on its right (Figma's line runs from 0 to 471 on the 470px plot). Values are placed on the
 * ticks' scale (the shown series' by default), its lowest tick 280px down and its highest 7px; the grid lines are
 * spread from 8 to 280 like Figma's, one per tick.
 */
function layoutChart(data: CumulativePoint[], assetsShown: boolean, liabilitiesShown: boolean, ticksProp: number[] | undefined, width: number) {
  const n = data.length
  const pick = (series: CumulativeSeries) => data.map((point) => point[series])
  const shown = [...(assetsShown ? pick("assets") : []), ...(liabilitiesShown ? pick("liabilities") : [])]
  const values = shown.length ? shown : [...pick("assets"), ...pick("liabilities")]
  const ticks = ticksProp?.length
    ? [...ticksProp].sort((a, b) => a - b)
    : values.length
      ? niceTicks(Math.min(...values), Math.max(...values), TICK_COUNT)
      : niceTicks(0, 100, TICK_COUNT)
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const y = (value: number) => (hi > lo ? SCALE_BOTTOM - ((value - lo) / (hi - lo)) * (SCALE_BOTTOM - SCALE_TOP) : (SCALE_TOP + SCALE_BOTTOM) / 2)
  const span = width + OVERHANG
  const x = (i: number) => (n > 1 ? (i * span) / (n - 1) : width / 2)
  return {
    ticks,
    step: n > 1 ? span / (n - 1) : span,
    assets: data.map((point, i) => ({ x: x(i), y: y(point.assets) })),
    // the area's top edge stays in the plot, on or above the line it sits on
    liabilities: data.map((point, i) => ({ x: x(i), y: Math.min(Math.max(y(point.liabilities), 0), AREA_BASE) })),
    grid: ticks.map((_, i) => (ticks.length > 1 ? GRID_TOP + (i * (PLOT_HEIGHT - GRID_TOP)) / (ticks.length - 1) : PLOT_HEIGHT)),
  }
}

/** The liabilities area: a smooth top edge through the points, closed along the bottom line. */
function liabilitiesPath(points: Point[]) {
  if (!points.length) return ""
  const first = points[0]
  const last = points[points.length - 1]
  return `${smoothPath(points)} L ${last.x} ${AREA_BASE} L ${first.x} ${AREA_BASE} Z`
}

/** y of smoothPath's curve through the points at x (the same monotone cubic), so a marker can ride along it. */
function smoothAt(points: Point[], x: number) {
  const n = points.length
  if (n < 3) return valueAt(points, x)
  if (x <= points[0].x) return points[0].y
  if (x >= points[n - 1].x) return points[n - 1].y
  const slope = (i: number) => (points[i + 1].y - points[i].y) / (points[i + 1].x - points[i].x || 1)
  const tangent = (i: number): number => {
    if (i === 0) return (3 * slope(0) - tangent(1)) / 2
    if (i === n - 1) return (3 * slope(n - 2) - tangent(n - 2)) / 2
    const h0 = points[i].x - points[i - 1].x
    const h1 = points[i + 1].x - points[i].x
    const s0 = slope(i - 1)
    const s1 = slope(i)
    const p = (s0 * h1 + s1 * h0) / (h0 + h1 || 1)
    return (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0
  }
  let i = 0
  while (i < n - 2 && x > points[i + 1].x) i++
  const a = points[i]
  const b = points[i + 1]
  const h = b.x - a.x || 1
  const s = (x - a.x) / h
  const s2 = s * s
  const s3 = s2 * s
  return (2 * s3 - 3 * s2 + 1) * a.y + (s3 - 2 * s2 + s) * h * tangent(i) + (-2 * s3 + 3 * s2) * b.y + (s3 - s2) * h * tangent(i + 1)
}

/** The month names the points cover, in order ("Jan" … "Jul"). */
function monthLabels(data: CumulativePoint[], text: (date: string) => string) {
  const labels: string[] = []
  let month = ""
  for (const point of data) {
    if (point.date.slice(0, 7) === month) continue
    month = point.date.slice(0, 7)
    labels.push(text(point.date))
  }
  return labels
}

type TooltipText = {
  date: string
  assets?: string
  liabilities?: string
  net?: string
  /** Liabilities exceed assets (red). */
  down?: boolean
}

/** The tooltip's rows. Rendered twice: visible (its numbers count) and as an invisible copy that is measured. */
function TooltipRows({
  text,
  labels,
  dividerWidth,
  assetsRef,
  liabilitiesRef,
  netRef,
}: {
  text: TooltipText
  labels: { assets: string; liabilities: string; net: string }
  dividerWidth: number
  assetsRef?: React.Ref<HTMLSpanElement>
  liabilitiesRef?: React.Ref<HTMLSpanElement>
  netRef?: React.Ref<HTMLSpanElement>
}) {
  const dash = fittedDash(dividerWidth, 3, 3)
  return (
    <>
      <span className="typo-label-02-medium hug-w text-fg-normal">{text.date}</span>
      {text.assets !== undefined && (
        <span className="flex items-center gap-1.5">
          <ChartSwatch className="h-5 w-1 bg-primary-green-500" />
          <span ref={assetsRef} className="typo-label-03-medium hug-w text-fg-loud">
            {text.assets}
          </span>
          <span className="typo-label-02-regular hug-w text-fg-soft">{labels.assets}</span>
        </span>
      )}
      {text.liabilities !== undefined && (
        <span className="flex items-center gap-1.5">
          <ChartSwatch className="h-5 w-1 bg-error-500" />
          <span ref={liabilitiesRef} className="typo-label-03-medium hug-w text-fg-loud">
            {text.liabilities}
          </span>
          <span className="typo-label-02-regular hug-w text-fg-soft">{labels.liabilities}</span>
        </span>
      )}
      {text.net !== undefined && (
        <>
          {/* Icon/Soft, dashed 3/3 and fitted to the width; drawn over the 1px above its spot, like the Cash Flow tooltip's */}
          <svg aria-hidden width={dividerWidth} height={1} className="-mt-px block shrink-0 overflow-visible">
            <line x1={0} x2={dividerWidth} y1={0.5} y2={0.5} className="stroke-icon-soft" {...dash} />
          </svg>
          <span className="flex items-center gap-1.5">
            {/* keeps the amounts in one column with the rows above */}
            <span className="w-1 shrink-0" />
            <span ref={netRef} className={cn("typo-label-03-medium hug-w", text.down ? "text-error-500" : "text-primary-green-500")}>
              {text.net}
            </span>
            <span className="typo-label-02-regular hug-w text-fg-soft">{labels.net}</span>
          </span>
        </>
      )}
    </>
  )
}

/**
 * "Cumulative Assets and Liabilities Chart" from the Keitoto library: a finance overview card with a legend, a period
 * badge, cumulative assets as a glowing green line and cumulative liabilities as a red area on a dashed grid. Hover
 * (or drag on touch, or the arrow keys) scrubs through the days: a dashed cursor, a dot on each series and a tooltip
 * with both amounts and the net worth between them. The legend switches each series off and on (the axis fits the
 * series that are left), the badge opens the period menu. Animated with anime.js: the grid draws in, the line draws
 * itself with the area wiping in behind its tip; scrubbing sends the cursor and the dots riding along the series while
 * the amounts count, and a new period or series morphs the line and the area while the axis counts to its new values.
 */
function CumulativeAssetsAndLiabilitiesChart({
  title = "Cumulative Assets and Liabilities",
  tag = "FINANCE OVERVIEW",
  icon = <PieChartIcon />,
  assetsLabel = "Cumulative Assets",
  liabilitiesLabel = "Cumulative Liabilities",
  tooltipLabels,
  periods = sampleCumulativeAssetsPeriods,
  period: periodProp,
  defaultPeriod = "ytd",
  onPeriodChange,
  hiddenSeries,
  defaultHiddenSeries,
  onHiddenSeriesChange,
  ticks: ticksProp,
  formatDate,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: CumulativeAssetsAndLiabilitiesChartProps) {
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod, onChange: onPeriodChange })
  const [hidden, setHidden] = useControllableState<CumulativeSeries[]>({ value: hiddenSeries, defaultValue: defaultHiddenSeries ?? [], onChange: onHiddenSeriesChange })
  const period = periods.find((option) => option.value === periodValue) ?? periods[0]
  const data = React.useMemo(() => period?.data ?? [], [period])
  const n = data.length
  const assetsShown = !hidden.includes("assets")
  const liabilitiesShown = !hidden.includes("liabilities")
  const anyShown = assetsShown || liabilitiesShown
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const chart = React.useMemo(() => layoutChart(data, assetsShown, liabilitiesShown, ticksProp, width), [data, assetsShown, liabilitiesShown, ticksProp, width])
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const dataKey = data.map((point) => `${point.date}=${point.assets},${point.liabilities}`).join(";")
  const geometryKey = `${dataKey}|${chart.ticks.join(";")}`

  const labels = { assets: tooltipLabels?.assets ?? "Assets", liabilities: tooltipLabels?.liabilities ?? "Liabilities", net: tooltipLabels?.net ?? "Net worth" }
  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const signedMoney = React.useCallback((value: number) => formatCurrency(value, { locale, currency, signDisplay: "exceptZero" }), [locale, currency])
  const compact = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency }), [locale, currency])
  const dateText = (date: string, context: "axis" | "tooltip") =>
    formatDate ? formatDate(date, context) : formatDay(date, context === "axis" ? { month: "short" } : { month: "short", day: "numeric", year: "numeric" }, locale)
  const axisLabels = period?.axis ?? monthLabels(data, (date) => dateText(date, "axis"))

  // The hover layer shows the scrubbed point; when the pointer leaves it fades out where it was. The tooltip's amounts
  // count from one point to the next while scrubbing, not when the tooltip comes in.
  const [hovered, setHovered] = React.useState<number | null>(null)
  const [held, setHeld] = React.useState(0)
  const [scrubbing, setScrubbing] = React.useState(false)
  const scrub = (index: number | null) => {
    setScrubbing(index !== null && hovered !== null)
    setHovered(index)
    if (index !== null) setHeld(index)
  }
  const hover = hovered !== null && hovered < n && anyShown ? hovered : null
  const visible = hover !== null
  const at = Math.max(0, Math.min(hover ?? held, n - 1))
  const point = data[at]
  const cursorX = chart.assets[at]?.x ?? width / 2
  const assetsY = chart.assets[at]?.y ?? 0
  const liabilitiesY = chart.liabilities[at]?.y ?? AREA_BASE
  const net = point ? point.assets - point.liabilities : 0
  const tooltip: TooltipText | undefined = point
    ? {
        date: dateText(point.date, "tooltip"),
        assets: assetsShown ? money(point.assets) : undefined,
        liabilities: liabilitiesShown ? money(point.liabilities) : undefined,
        net: assetsShown && liabilitiesShown ? signedMoney(net) : undefined,
        down: net < 0,
      }
    : undefined

  // The tooltip sits right of the cursor, or left of it when it would run past the plot (kept inside the plot on a narrow
  // card), with its date level with the higher dot. Its size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 175, height: 92 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const flipped = cursorX + TIP_GAP + tipWidth > width && (cursorX - TIP_GAP - tipWidth >= 0 || cursorX > width / 2)
  const tipLeft = Math.round(Math.min(Math.max(flipped ? cursorX - TIP_GAP - tipWidth : cursorX + TIP_GAP, 0), Math.max(0, width - tipWidth)))
  const highest = Math.min(assetsShown ? assetsY : PLOT_HEIGHT, liabilitiesShown ? liabilitiesY : PLOT_HEIGHT)
  const tipTop = Math.round(Math.min(Math.max(highest - TIP_ROW, 0), Math.max(0, PLOT_HEIGHT - tipHeight)))

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const lineRef = React.useRef<SVGPathElement>(null)
  const areaRef = React.useRef<SVGPathElement>(null)
  const wipeRef = React.useRef<SVGRectElement>(null)
  const axisRef = React.useRef<SVGLineElement>(null)
  const cursorRef = React.useRef<SVGLineElement>(null)
  const assetsDotRef = React.useRef<HTMLSpanElement>(null)
  const liabilitiesDotRef = React.useRef<HTMLSpanElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipAssetsRef = React.useRef<HTMLSpanElement>(null)
  const tipLiabilitiesRef = React.useRef<HTMLSpanElement>(null)
  const tipNetRef = React.useRef<HTMLSpanElement>(null)
  const periodLabelRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  // what the entrance's callbacks need at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ assets: chart.assets })
  useIsomorphicLayoutEffect(() => {
    latest.current = { assets: chart.assets }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])

  // The tooltip's amounts count from the previous point's.
  useCountUp(tipAssetsRef, point?.assets ?? 0, money, { duration: 400, enabled: scrubbing })
  useCountUp(tipLiabilitiesRef, point?.liabilities ?? 0, money, { duration: 400, enabled: scrubbing })
  useCountUp(tipNetRef, net, signedMoney, { duration: 400, enabled: scrubbing })

  // Entrance, once the card is in view: the legend and the badge come in, the grid lines draw left to right and the
  // axis line grows up, the labels fade in, then the green line draws itself with the red area wiping in behind its tip.
  useChartEntrance(root, (timeline) => {
    const line = lineRef.current
    const wipe = wipeRef.current
    timeline
      .add(all(`[data-slot="${SLOT}-legend-item"]`), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(90) }, 0)
      .add(all(`[data-slot="${SLOT}-period"]`), { opacity: { from: 0 }, scale: { from: 0.85 }, duration: 500, ease: "outBack(1.7)" }, 200)
      .add(all(`[data-slot="${SLOT}-grid-line"]`), { x2: { from: 0 }, duration: 900, ease: "outQuad", delay: stagger(60) }, 100)
      .add(all(`[data-slot="${SLOT}-axis"]`), { y1: { from: PLOT_HEIGHT }, duration: 900, ease: "outExpo" }, 150)
      .add(all('[data-slot="chart-tick-label"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 250)
      .add(all(`[data-slot="${SLOT}-axis-label"]`), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(50) }, 300)
    if (line && assetsShown) timeline.add(svg.createDrawable(line), { draw: ["0 0", "0 1"], duration: DRAW_DURATION, ease: "inOutSine" }, DRAW_AT)
    if (wipe) {
      // the area's clip follows the green stroke's tip (or sweeps across when the line is off)
      const drawn = { f: 0 }
      wipe.setAttribute("width", "0")
      timeline.add(
        drawn,
        {
          f: [0, 1],
          duration: DRAW_DURATION,
          ease: "inOutSine",
          onUpdate: () => {
            const line = latest.current.assets
            const reach = assetsShown && line.length > 1 ? xAtLength(line, drawn.f) : drawn.f * (line[line.length - 1]?.x ?? 0)
            wipe.setAttribute("width", String(reach))
          },
          onComplete: () => wipe.setAttribute("width", "100%"),
        },
        DRAW_AT,
      )
    }
    return () => {
      // createDrawable leaves its dash attributes (revert sets them to "hidden"): give the plain line back
      for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) line?.removeAttribute(attribute)
      wipe?.setAttribute("width", "100%")
    }
  })

  // A new period, series or tick range morphs the line and the area from what is on screen (both resampled on the same
  // x positions); a resize redraws them at once.
  const geometry = React.useMemo(() => ({ assets: chart.assets, liabilities: chart.liabilities }), [chart])
  const drawn = React.useRef(geometry)
  const morph = React.useRef<JSAnimation | null>(null)
  const lastGeometry = React.useRef({ key: geometryKey, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastGeometry.current
    lastGeometry.current = { key: geometryKey, width }
    if (before.key === geometryKey && before.width === width) return
    const from = drawn.current
    const to = geometry
    const line = lineRef.current
    const area = areaRef.current
    morph.current?.cancel()
    const finish = () => {
      drawn.current = to
      line?.setAttribute("d", linePath(to.assets))
      area?.setAttribute("d", liabilitiesPath(to.liabilities))
    }
    if (reduced || before.width !== width || !from.assets.length || !to.assets.length) {
      finish()
      return
    }
    const assets = alignPolylines(from.assets, to.assets)
    const liabilities = alignPolylines(from.liabilities, to.liabilities)
    const state = { t: 0 }
    const frame = () => {
      const blend = (pair: typeof assets) => pair.xs.map((x, i) => ({ x, y: pair.from[i] + (pair.to[i] - pair.from[i]) * state.t }))
      const next = { assets: blend(assets), liabilities: blend(liabilities) }
      drawn.current = next
      line?.setAttribute("d", linePath(next.assets))
      area?.setAttribute("d", liabilitiesPath(next.liabilities))
    }
    frame()
    morph.current = animate(state, { t: 1, duration: MORPH, ease: "outExpo", onUpdate: frame, onComplete: finish })
  }, [geometryKey, width, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // Switching a series off fades the line out or lowers the area onto the bottom line; switching it on draws the line
  // again from the left or raises the area.
  const lastShown = React.useRef({ assets: assetsShown, liabilities: liabilitiesShown })
  useIsomorphicLayoutEffect(() => {
    const before = lastShown.current
    lastShown.current = { assets: assetsShown, liabilities: liabilitiesShown }
    const line = lineRef.current
    const area = areaRef.current
    if (reduced) return
    if (line && before.assets !== assetsShown) {
      utils.remove(line)
      if (assetsShown)
        animate(svg.createDrawable(line), {
          draw: ["0 0", "0 1"],
          duration: 900,
          ease: "inOutSine",
          onComplete: () => {
            for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) line.removeAttribute(attribute)
          },
        })
      else animate(line, { opacity: [1, 0], translateY: [0, 6], duration: 350, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    }
    if (area && before.liabilities !== liabilitiesShown) {
      utils.remove(area)
      animate(area, {
        scaleY: liabilitiesShown ? [0, 1] : [1, 0],
        opacity: liabilitiesShown ? [1, 1] : [1, 0.4],
        duration: liabilitiesShown ? 800 : 450,
        ease: liabilitiesShown ? "outExpo" : "inOutQuad",
        onComplete: releaseStyles("opacity", "transform"),
      })
    }
  }, [assetsShown, liabilitiesShown, reduced])

  // The hover layer pops in and fades out.
  const lastVisible = React.useRef(visible)
  useIsomorphicLayoutEffect(() => {
    const before = lastVisible.current
    lastVisible.current = visible
    if (reduced || before === visible) return
    const cursor = cursorRef.current
    const dots = [assetsShown && assetsDotRef.current, liabilitiesShown && liabilitiesDotRef.current].filter((dot): dot is HTMLSpanElement => !!dot)
    const tip = tipRef.current
    const layer = [cursor, ...dots, tip].filter((el): el is NonNullable<typeof el> => !!el)
    if (visible) {
      animate(layer, { opacity: [0, 1], duration: 200, ease: "outQuad", onComplete: releaseStyles("opacity") })
      for (const dot of dots) if (dot.firstElementChild) animate(dot.firstElementChild, { scale: [0, 1], duration: 400, ease: "outBack(2.2)", onComplete: releaseStyles("transform") })
      if (tip) animate(tip, { scale: [0.94, 1], translateY: [6, 0], duration: 350, ease: "outBack(1.6)", onComplete: releaseStyles("transform") })
    } else animate(layer, { opacity: [1, 0], duration: 200, ease: "outQuad", onComplete: releaseStyles("opacity") })
  }, [visible, reduced])

  // A new point sends the cursor and the dots riding along the series to it (the dots follow the line and the area's
  // edge, not a straight path) and slides the tooltip over; when the tooltip changes sides it pops in again.
  const drawnX = React.useRef(cursorX)
  const ride = React.useRef<JSAnimation | null>(null)
  const lastHover = React.useRef({ at, visible, width, geometryKey, tipLeft, tipTop, flipped })
  useIsomorphicLayoutEffect(() => {
    const before = lastHover.current
    lastHover.current = { at, visible, width, geometryKey, tipLeft, tipTop, flipped }
    const cursor = cursorRef.current
    const assetsDot = assetsDotRef.current
    const liabilitiesDot = liabilitiesDotRef.current
    const tip = tipRef.current
    const settle = () => {
      drawnX.current = cursorX
      cursor?.style.removeProperty("transform")
      assetsDot?.style.removeProperty("transform")
      liabilitiesDot?.style.removeProperty("transform")
    }
    if (reduced || !visible || !before.visible || before.width !== width || before.geometryKey !== geometryKey) {
      ride.current?.cancel()
      settle()
      return
    }
    if (tip && (before.tipLeft !== tipLeft || before.tipTop !== tipTop || before.flipped !== flipped)) {
      if (before.flipped !== flipped) animate(tip, { opacity: [0, 1], scale: [0.94, 1], duration: 250, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      else
        animate(tip, {
          translateX: [before.tipLeft - tipLeft + utils.get(tip, "translateX", false), 0],
          translateY: [before.tipTop - tipTop + utils.get(tip, "translateY", false), 0],
          duration: RIDE,
          ease: "outExpo",
          onComplete: releaseStyles("transform"),
        })
    }
    const from = drawnX.current
    if (from === cursorX) return
    const state = { x: from }
    const { assets, liabilities } = geometry
    const paint = () => {
      drawnX.current = state.x
      const dx = state.x - cursorX
      if (cursor) cursor.style.transform = `translateX(${dx}px)`
      if (assetsDot) assetsDot.style.transform = `translate(${dx}px, ${valueAt(assets, state.x) - valueAt(assets, cursorX)}px)`
      if (liabilitiesDot) liabilitiesDot.style.transform = `translate(${dx}px, ${smoothAt(liabilities, state.x) - smoothAt(liabilities, cursorX)}px)`
    }
    ride.current?.cancel()
    paint()
    ride.current = animate(state, { x: cursorX, duration: RIDE, ease: "outExpo", onUpdate: paint, onComplete: settle })
  }, [at, visible, width, geometryKey, tipLeft, tipTop, flipped, reduced])
  React.useEffect(
    () => () => {
      ride.current?.cancel()
    },
    [],
  )

  // A new period fades the month labels in again and swaps the badge's text.
  const labelsKey = `${period?.value}|${axisLabels.join(";")}`
  const lastLabels = React.useRef(labelsKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = labelsKey
    if (before === labelsKey || reduced) return
    animate(all(`[data-slot="${SLOT}-axis-label"]`), { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (periodLabelRef.current) animate(periodLabelRef.current, { opacity: [0, 1], translateY: [3, 0], duration: 300, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [labelsKey, reduced])

  const toggle = (series: CumulativeSeries) => setHidden(hidden.includes(series) ? hidden.filter((s) => s !== series) : [...hidden, series])
  const changePeriod = (next: string) => {
    scrub(null)
    setPeriod(next)
  }
  const indexAt = (event: React.PointerEvent<HTMLElement>) => {
    // the scrubber reaches a little past the plot, so the first and last points get a full target
    const plotEl = event.currentTarget.parentElement ?? event.currentTarget
    const box = plotEl.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (plotEl.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return n > 1 ? Math.min(n - 1, Math.max(0, Math.round(x / chart.step))) : 0
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      scrub(null)
      return
    }
    const current = hover ?? n - 1
    const page = Math.max(1, Math.round((n - 1) / 10))
    const next = { ArrowRight: current + 1, ArrowUp: current + 1, ArrowLeft: current - 1, ArrowDown: current - 1, PageUp: current + page, PageDown: current - page, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    scrub(Math.min(Math.max(next, 0), n - 1))
  }
  const valueText = point
    ? [
        dateText(point.date, "tooltip"),
        assetsShown && `${labels.assets} ${money(point.assets)}`,
        liabilitiesShown && `${labels.liabilities} ${money(point.liabilities)}`,
        assetsShown && liabilitiesShown && `${labels.net} ${signedMoney(net)}`,
      ]
        .filter(Boolean)
        .join(", ")
    : undefined
  const legend = [
    { series: "assets" as const, label: assetsLabel, shown: assetsShown, color: "bg-primary-green-500 [--swatch-ring:#11bb51]" },
    { series: "liabilities" as const, label: liabilitiesLabel, shown: liabilitiesShown, color: "bg-error-500 [--swatch-ring:#f84239]" },
  ]
  const gridDash = fittedDash(width)
  const periodBadge = (
    <>
      <ClockIcon className="size-3 shrink-0" />
      <span ref={periodLabelRef} className="typo-label-01-medium hug-w whitespace-nowrap">
        {period?.label}
      </span>
    </>
  )

  return (
    <ChartCard
      ref={root}
      role="group"
      aria-label={title}
      // Figma: Background/Disable with a 2px padding, 16px corners, a 1px #ebebeb ring and a soft drop shadow
      className={cn("w-full gap-0 rounded-2xl bg-surface-disable p-0.5 shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_var(--border-soft)]", className)}
      {...props}
    >
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Figma: #429bff with a white sheen from the top, a 1px #429bff → #3393ff inside stroke, an inner shadow at the
              bottom and two drop shadows */}
          <span className="relative flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#429bff] text-fg-white shadow-[0_4px_4px_-3px_rgb(0_0_0/0.16),0_2px_4px_rgb(1_1_1/0.08)] [&_svg]:size-3">
            <span aria-hidden className="absolute inset-x-0 -top-2.5 h-[22px] bg-linear-to-b/srgb from-white/60 to-white/0" />
            <span className="relative flex">{icon}</span>
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_-2px_3px_rgb(0_0_0/0.08)]" />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent bg-linear-to-b/srgb from-[#429bff] to-[#3393ff] bg-origin-border [mask:linear-gradient(#000_0_0)_padding-box_exclude,linear-gradient(#000_0_0)]"
            />
          </span>
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-label-04-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">{title}</p>
        </div>
        {tag && <span className="typo-label-01-medium hug-w shrink-0 rounded-full bg-surface-soft px-3 py-2 whitespace-nowrap text-fg-normal">{tag}</span>}
      </div>

      <div className="flex flex-col gap-6 overflow-hidden rounded-[14px] bg-surface-white p-4 shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_var(--border-soft)]">
        <div className="flex items-center gap-6">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2">
            {legend.map((item) => (
              <button
                key={item.series}
                type="button"
                aria-pressed={item.shown}
                data-slot={`${SLOT}-legend-item`}
                onClick={() => toggle(item.series)}
                className={cn("group/legend relative flex cursor-pointer items-center gap-1.5 rounded-md before:absolute before:-inset-x-1.5 before:-inset-y-2", RING)}
              >
                {/* switched off: a grey swatch and a soft label (not drawn in Figma) */}
                <ChartLegendSwatch className={item.shown ? item.color : "bg-surface-subdued [--swatch-ring:var(--surface-subdued)]"} />
                <span
                  className={cn(
                    "typo-label-02-medium hug-w whitespace-nowrap transition-colors duration-200",
                    item.shown ? "text-fg-normal group-hover/legend:text-fg-loud" : "text-fg-soft group-hover/legend:text-fg-normal",
                  )}
                >
                  {item.label}
                </span>
              </button>
            ))}
          </div>
          {periods.length > 1 ? (
            <ChartMenu>
              <ChartMenuTrigger
                aria-label={`Period: ${period?.label ?? ""}`}
                data-slot={`${SLOT}-period`}
                className={cn(BADGE, "cursor-pointer transition-colors duration-200 hover:bg-primary-green-100/70 data-[state=open]:bg-primary-green-100/70", RING)}
              >
                {periodBadge}
              </ChartMenuTrigger>
              <ChartMenuContent>
                <ChartMenuRadioGroup value={period?.value} onValueChange={changePeriod}>
                  {periods.map((option) => (
                    <ChartMenuRadioItem key={option.value} value={option.value}>
                      {option.label}
                    </ChartMenuRadioItem>
                  ))}
                </ChartMenuRadioGroup>
              </ChartMenuContent>
            </ChartMenu>
          ) : period ? (
            <span data-slot={`${SLOT}-period`} className={BADGE}>
              {periodBadge}
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div ref={plotRef} data-slot={`${SLOT}-plot`} className="relative min-w-0 flex-1 touch-pan-y" style={{ height: PLOT_HEIGHT }}>
              <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <defs>
                  <clipPath id={`${ids}-wipe`}>
                    <rect ref={wipeRef} x="0" y="0" width="100%" height={PLOT_HEIGHT} />
                  </clipPath>
                </defs>
                {/* Figma "Grid Line": 1px over [y - 1, y]; Border/Soft dashed 4/4, the bottom one solid Background/Disable */}
                {chart.grid.map((y, i) => (
                  <line
                    key={i}
                    data-slot={`${SLOT}-grid-line`}
                    x1={0}
                    x2={width}
                    y1={y - 0.5}
                    y2={y - 0.5}
                    className={i === chart.grid.length - 1 ? "stroke-surface-disable" : "stroke-border-soft"}
                    {...(i === chart.grid.length - 1 ? {} : gridDash)}
                  />
                ))}
                {/* cumulative liabilities: Error/error-50 (Figma fills the shape Primary/Green/green-50, see FIGMA-GAPS.md) */}
                {n > 0 && (
                  <path
                    ref={areaRef}
                    data-slot={`${SLOT}-area`}
                    d={liabilitiesPath(chart.liabilities)}
                    clipPath={`url(#${ids}-wipe)`}
                    className={cn("origin-[0_279px] fill-error-50", !liabilitiesShown && "opacity-0")}
                  />
                )}
                {/* Figma "Marker Line": the plot's right edge, 1px Border/Soft over [x, x + 1] */}
                <line ref={axisRef} data-slot={`${SLOT}-axis`} x1={width + 0.5} x2={width + 0.5} y1={0} y2={PLOT_HEIGHT} className="stroke-border-soft" />
                {n > 0 && (
                  <line
                    ref={cursorRef}
                    data-slot={`${SLOT}-cursor`}
                    x1={cursorX}
                    x2={cursorX}
                    y1={0}
                    y2={PLOT_HEIGHT}
                    className={cn("stroke-surface-subdued", !visible && "opacity-0")}
                    {...fittedDash(PLOT_HEIGHT)}
                  />
                )}
                {/* cumulative assets: a 2px green-500 line with a soft #11bb51 glow (Figma: drop shadow 0 3 3, 40%) */}
                {n > 0 && (
                  <path
                    ref={lineRef}
                    data-slot={`${SLOT}-line`}
                    d={linePath(chart.assets)}
                    fill="none"
                    strokeWidth={2}
                    className={cn("stroke-primary-green-500 [filter:drop-shadow(0_3px_1.5px_rgb(17_187_81/0.4))]", !assetsShown && "opacity-0")}
                  />
                )}
              </svg>

              {n > 0 && (
                <>
                  <Dot ref={assetsDotRef} x={cursorX} y={assetsY} hidden={!visible || !assetsShown} className="border-primary-green-500" />
                  <Dot ref={liabilitiesDotRef} x={cursorX} y={liabilitiesY} hidden={!visible || !liabilitiesShown} className="border-error-500" />
                </>
              )}

              <div
                role="slider"
                tabIndex={n ? 0 : -1}
                aria-label={`${title}, ${period?.label ?? ""}`}
                aria-orientation="horizontal"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, n - 1)}
                aria-valuenow={hover ?? Math.max(0, n - 1)}
                aria-valuetext={valueText}
                data-slot={`${SLOT}-scrubber`}
                onPointerMove={(event) => scrub(indexAt(event))}
                onPointerDown={(event) => {
                  // a tap or a drag across the plot reads the values on touch screens
                  if (event.pointerType !== "mouse") scrub(indexAt(event))
                }}
                onPointerLeave={() => scrub(null)}
                onFocus={() => {
                  if (hovered === null) scrub(Math.max(0, n - 1))
                }}
                onBlur={() => scrub(null)}
                onKeyDown={onKeyDown}
                className="absolute inset-y-0 -right-1 -left-1 cursor-crosshair rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-green-500/40"
              />

              {tooltip && (
                <div
                  ref={tipRef}
                  aria-hidden
                  data-slot={`${SLOT}-tooltip`}
                  className={cn(
                    "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap",
                    // Figma paints later effects on top; CSS paints the first shadow on top
                    "shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                    !visible && "opacity-0",
                  )}
                  style={{ top: tipTop, left: tipLeft }}
                >
                  <TooltipRows text={tooltip} labels={labels} dividerWidth={sizer.width} assetsRef={tipAssetsRef} liabilitiesRef={tipLiabilitiesRef} netRef={tipNetRef} />
                </div>
              )}
              {/* the same rows with their final text, measured to place the tooltip (the visible ones change width while they count) */}
              {tooltip && (
                <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                  <TooltipRows text={tooltip} labels={labels} dividerWidth={0} />
                </span>
              )}
            </div>

            {/* Figma "Y Axis Labels": 42px wide, 8px short of the plot's bottom, spread top to bottom */}
            <div aria-hidden className="flex w-[42px] shrink-0 flex-col justify-between self-stretch pb-2">
              {[...chart.ticks].reverse().map((tick, i) => (
                <ChartTickLabel key={i} value={tick} format={compact} />
              ))}
            </div>
          </div>

          {/* Figma "X Axis Labels": spread in equal slots with 15px between, the first left-aligned and the last
              right-aligned, ending 2px short of the plot */}
          <div aria-hidden className="flex gap-[15px] pr-14">
            {axisLabels.map((label, i) => (
              <span
                key={`${period?.value}-${i}`}
                data-slot={`${SLOT}-axis-label`}
                className={cn(
                  "typo-label-02-regular min-w-0 flex-1 whitespace-nowrap text-fg-soft",
                  i === 0 ? "text-left" : i === axisLabels.length - 1 ? "text-right" : "text-center",
                )}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </ChartCard>
  )
}

/** A 10px dot on a series at the scrubbed point: white with a 2px ring in the series' colour. */
function Dot({ x, y, hidden, className, ref }: { x: number; y: number; hidden: boolean; className?: string; ref?: React.Ref<HTMLSpanElement> }) {
  return (
    <span
      ref={ref}
      aria-hidden
      data-slot={`${SLOT}-dot`}
      className={cn("pointer-events-none absolute", hidden && "opacity-0")}
      style={{ left: x - DOT / 2, top: y - DOT / 2, width: DOT, height: DOT }}
    >
      <span className={cn("block size-full rounded-full border-2 bg-surface-white shadow-[0_1px_3px_rgb(0_0_0/0.16)]", className)} />
    </span>
  )
}

export {
  CumulativeAssetsAndLiabilitiesChart,
  sampleCumulativeAssetsPeriods,
  type CumulativeAssetsAndLiabilitiesChartProps,
  type CumulativePeriod,
  type CumulativePoint,
  type CumulativeSeries,
}
