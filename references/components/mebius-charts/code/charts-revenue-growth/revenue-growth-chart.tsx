"use client"

import { animate, stagger, svg, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { CalendarSolidIcon, ChevronDownIcon } from "@/components/ui/chart-icons"
import { ChartLegendDot } from "@/components/ui/chart-legend-dot"
import { ChartMenu, ChartMenuContent, ChartMenuRadioGroup, ChartMenuRadioItem, ChartMenuTrigger } from "@/components/ui/chart-menu"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatNumber } from "@/lib/chart-format"
import { alignPolylines, fittedDash, linePath, niceTicks, reachAt, xAtLength } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type RevenueGrowthColor = "purple" | "orange" | "blue" | "green"

/** One line of the chart: what it measures (its stat tile's label) and its colour. */
type RevenueGrowthSeries = {
  id: string
  /** The stat tile's label ("Annual Revenue"). */
  label: string
  /** Figma's two are purple and orange; blue and green follow the same recipe. By position when left out. */
  color?: RevenueGrowthColor
}

/** One point of every line: its x-axis label and an amount per series id (a missing one is 0). */
type RevenueGrowthPoint = {
  /** "Year 3": under the axis and next to the stat values. */
  label: string
  values: Record<string, number>
}

/** A horizon in the period menu ("5 Years") and its points, oldest first. */
type RevenueGrowthPeriod = {
  value: string
  label: string
  data: RevenueGrowthPoint[]
}

type RevenueGrowthChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title. */
  description?: string
  /** The label over the plot. */
  label?: string
  /** The lines, back to front. The first is drawn 2px wide and set against the second in the multiplier. */
  series?: RevenueGrowthSeries[]
  /** The period menu's horizons; one period shows no menu. */
  periods?: RevenueGrowthPeriod[]
  /** The shown period (a `value` from `periods`). */
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The selected point (an index into the period's data), or null for the last one (the Figma card). */
  index?: number | null
  defaultIndex?: number | null
  onIndexChange?: (index: number, point: RevenueGrowthPoint) => void
  /** The y-axis values, lowest first. Six round values from $0 by default. */
  ticks?: number[]
  /** The soft text under the multiplier (the first series over the second at the selected point). */
  multiplierLabel?: string
  locale?: string
  currency?: string
}

type Point = { x: number; y: number }

// Figma geometry ("Revenue Growth Chart" 1473:86390)
const PLOT_WIDTH = 591
const PLOT_HEIGHT = 360
const LEVEL_TOP = 7.5 // the highest tick's value is on the middle of its 1px grid line (over [7, 8])…
const LEVEL_BOTTOM = 359.5 // …and the lowest one's on the middle of the axis (over [359, 360])
const X_START = 3 // the first points sit 3px right of the axis line…
const RESERVE = 120 // …and the last ones 120px short of the plot's right edge, which leaves room for the multiplier
const TICK_COUNT = 6
const CURVE = 0.17 // Figma's chart plugin: a point's handles are 0.17 × the distance between its neighbours, flat at the ends
const NODE_RADIUS = 6 // the 12px nodes: the series colour inside a 1.5px white inside stroke
const NODE_RING = 1.5
const CURSOR_TOP = 1 // the cursor runs from 1px under the plot's top to 1px under the axis
const CURSOR_BOTTOM = PLOT_HEIGHT + 1
const CURSOR_WIDTH = 2
const CAP = 10 // its filled triangle caps: 10px long, equilateral, narrowing to the 2px line…
const CAP_HALF = CAP / Math.sqrt(3)
const CURSOR_DASH = fittedDash(CURSOR_BOTTOM - CURSOR_TOP - 2 * (CAP - 1), 4, 4) // …and 4/4 dashes between them (342px)
const NOTE_GAP = 15 // the multiplier starts 15px right of the last points…
const NOTE_TOP = 101 // …101px down, beside the gap between the lines' last points
const NOTE_WIDTH = 97
const AREA_ALPHA = 0.12 // the areas: the series colour at 12% under the line, fading out at the line's lowest point
const LABEL_GAP = 8 // the least space between two x-axis labels
const LABEL_CHAR = 7.5 // about how wide a character of Label/02 is
const DRAW_AT = 350
const DRAW_DURATION = 1400
const RIDE = 450
const MORPH = 800
const RING = "focus-visible:ring-primary-purple-500/40" // the card's focus rings are purple

// Figma's MRR swatch and nodes are a raw #fb8233 while its line and area are Primary/Orange/orange-500, and both lines
// glow in raw colours (#8979ff, #ff928a at 40%). Blue and green borrow the recipe (Total Sales' #3a5eff glow for blue).
type Tone = { stroke: string; fill: string; node: string; dot: string; glow: string; text: string }
const tones: Record<RevenueGrowthColor, Tone> = {
  purple: {
    stroke: "stroke-primary-purple-500",
    fill: "var(--primary-purple-500)",
    node: "fill-primary-purple-500",
    dot: "bg-primary-purple-500 [--dot-ring:var(--primary-purple-500)]",
    glow: "#8979ff",
    text: "text-primary-purple-500",
  },
  orange: {
    stroke: "stroke-primary-orange-500",
    fill: "var(--primary-orange-500)",
    node: "fill-[#fb8233]",
    dot: "bg-[#fb8233] [--dot-ring:#fb8233]",
    glow: "#ff928a",
    text: "text-primary-orange-500",
  },
  blue: {
    stroke: "stroke-primary-blue-500",
    fill: "var(--primary-blue-500)",
    node: "fill-primary-blue-500",
    dot: "bg-primary-blue-500 [--dot-ring:var(--primary-blue-500)]",
    glow: "#3a5eff",
    text: "text-primary-blue-500",
  },
  green: {
    stroke: "stroke-primary-green-500",
    fill: "var(--primary-green-500)",
    node: "fill-primary-green-500",
    dot: "bg-primary-green-500 [--dot-ring:var(--primary-green-500)]",
    glow: "#12aa4c",
    text: "text-primary-green-500",
  },
}
const COLORS: RevenueGrowthColor[] = ["purple", "orange", "blue", "green"]
const colorOf = (s: RevenueGrowthSeries, i: number) => s.color ?? COLORS[i % COLORS.length]
// The three drop shadows under each line (offset y, radius): Figma's blur radius r is a Gaussian of about 0.45r
const GLOWS = [
  [3, 3],
  [6, 9],
  [9, 18],
] as const

const sampleRevenueGrowthSeries: RevenueGrowthSeries[] = [
  { id: "annual", label: "Annual Revenue", color: "purple" },
  { id: "mrr", label: "Monthly Recurring Revenue (MRR)", color: "orange" },
]

// The Figma card: years 0 to 5. The amounts put both lines' points where Figma draws them on its $0–$25M axis
// (within 0.01px), so Year 5 reads $24.4M and $9.8M (Figma's tiles say $22.5M and $4.6M: see FIGMA-GAPS.md). Years 6
// to 10 carry the lines on for the 10-year view.
const ANNUAL = [675_000, 4_470_000, 10_163_000, 14_908_000, 19_652_000, 24_396_000, 27_324_000, 30_603_000, 34_275_000, 38_388_000, 42_995_000]
const MRR = [107_000, 3_350_000, 4_972_000, 6_593_000, 8_215_000, 9_837_000, 11_459_000, 13_080_000, 14_702_000, 16_324_000, 17_946_000]
const years = (last: number): RevenueGrowthPoint[] =>
  Array.from({ length: last + 1 }, (_, i) => ({ label: `Year ${i}`, values: { annual: ANNUAL[i], mrr: MRR[i] } }))

const sampleRevenueGrowthPeriods: RevenueGrowthPeriod[] = [
  { value: "3y", label: "3 Years", data: years(3) },
  { value: "5y", label: "5 Years", data: years(5) },
  { value: "10y", label: "10 Years", data: years(10) },
]
const SAMPLE_PERIOD = "5y"

const round = (n: number) => Math.round(n * 1000) / 1000

/**
 * The curve of Figma's chart plugin through the points, as cubic segments: each inner point's handles lie along the
 * line between its neighbours, 0.17 × its length on either side, and the ends have none. (Figma's lines were drawn
 * this way, then a few points were nudged: the code's lines stay within 0.7px of the drawing.)
 */
function curveSegments(points: Point[]) {
  const n = points.length
  const handle = (i: number) =>
    i <= 0 || i >= n - 1 ? { x: 0, y: 0 } : { x: CURVE * (points[i + 1].x - points[i - 1].x), y: CURVE * (points[i + 1].y - points[i - 1].y) }
  return points.slice(0, -1).map((a, i) => {
    const b = points[i + 1]
    const ha = handle(i)
    const hb = handle(i + 1)
    return [a, { x: a.x + ha.x, y: a.y + ha.y }, { x: b.x - hb.x, y: b.y - hb.y }, b] as const
  })
}

function curvePath(points: Point[]) {
  if (!points.length) return ""
  let d = `M ${round(points[0].x)} ${round(points[0].y)}`
  for (const [, c1, c2, b] of curveSegments(points)) d += ` C ${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(b.x)} ${round(b.y)}`
  return d
}

/** The curve as a dense polyline (for morphs and for timing the entrance along it). */
function sampleCurve(points: Point[], steps = 16) {
  if (points.length < 2) return points.slice()
  const out: Point[] = []
  for (const [a, b, c, d] of curveSegments(points)) {
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const u = 1 - t
      out.push({
        x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
        y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
      })
    }
  }
  out.push(points[points.length - 1])
  return out
}

/** The area under a line (a path of its own), closed along `bottom`. */
function areaPath(line: string, points: Point[], bottom: number) {
  if (!points.length) return ""
  return `${line} L ${round(points[points.length - 1].x)} ${round(bottom)} L ${round(points[0].x)} ${round(bottom)} Z`
}

/** Where a line's area fades: from its highest point (the series colour at 12%) to its lowest (transparent). */
function fadeOf(points: Point[]) {
  const ys = points.map((p) => p.y)
  const top = ys.length ? Math.min(...ys) : 0
  const bottom = ys.length ? Math.max(...ys) : 1
  return { top, bottom: Math.max(bottom, top + 1) }
}

/**
 * Where everything sits at a plot width. The points are spread from 3px right of the axis line to 120px short of the
 * plot's right edge (the multiplier's column), evenly; a value's level runs from the lowest tick on the middle of the
 * axis (359.5) to the highest on the middle of the top grid line (7.5).
 */
function layoutChart(data: RevenueGrowthPoint[], series: RevenueGrowthSeries[], ticksProp: number[] | undefined, width: number) {
  const values = data.flatMap((point) => series.map((s) => point.values[s.id] ?? 0))
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const ticks = ticksProp?.length ? [...ticksProp].sort((a, b) => a - b) : niceTicks(low, high > low ? high : low + 1, TICK_COUNT)
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const level = (value: number) => (hi > lo ? LEVEL_BOTTOM - ((value - lo) / (hi - lo)) * (LEVEL_BOTTOM - LEVEL_TOP) : (LEVEL_TOP + LEVEL_BOTTOM) / 2)
  const n = data.length
  const end = Math.max(X_START, width - RESERVE)
  const step = n > 1 ? (end - X_START) / (n - 1) : 0
  const xs = data.map((_, i) => (n > 1 ? X_START + i * step : end))
  const lines = series.map((s) => data.map((point, i) => ({ x: xs[i], y: level(point.values[s.id] ?? 0) })))
  return { ticks, xs, step, end, lines, zero: level(Math.min(Math.max(0, lo), hi)), grid: ticks.map((tick) => level(tick)) }
}

/** A series' figure at the selected point; a new value counts from the previous one and a new point's label slides in. */
function Stat({
  series,
  tone,
  value,
  pointLabel,
  format,
  onEmphasis,
}: {
  series: RevenueGrowthSeries
  tone: Tone
  value: number
  pointLabel: string
  format: (n: number) => string
  onEmphasis: (id: string | null) => void
}) {
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  const labelRef = React.useRef<HTMLParagraphElement>(null)
  const reduced = useReducedMotion()
  useCountUp(valueRef, value, format, { duration: 600 })
  const lastLabel = React.useRef(pointLabel)
  useIsomorphicLayoutEffect(() => {
    const before = lastLabel.current
    lastLabel.current = pointLabel
    if (before === pointLabel || reduced || !labelRef.current) return
    animate(labelRef.current, { opacity: [0, 1], translateY: [4, 0], duration: 350, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [pointLabel, reduced])
  return (
    <div
      data-slot="revenue-growth-chart-stat"
      className="flex min-w-0 flex-1 flex-col gap-3 overflow-hidden rounded-2xl bg-surface-disable p-4"
      // hovering a figure brings its line forward
      onPointerEnter={() => onEmphasis(series.id)}
      onPointerLeave={() => onEmphasis(null)}
    >
      <div className="flex min-w-0 items-center gap-2">
        <ChartLegendDot size={12} className={tone.dot} />
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-label-02-medium -my-0.5 min-w-0 truncate py-0.5 text-fg-soft">{series.label}</p>
      </div>
      <div className="flex items-end gap-2">
        {/* Figma's value box is 30px tall for the 24px style, which sets the figures lower */}
        <p ref={valueRef} data-slot="revenue-growth-chart-stat-value" data-value={value} className="typo-heading-02-semibold hug-w leading-[30px] whitespace-nowrap text-fg-loud">
          {format(value)}
        </p>
        <p ref={labelRef} className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">
          {pointLabel}
        </p>
      </div>
    </div>
  )
}

/**
 * "Revenue Growth Chart" from the Keitoto library: a figure per series at the selected year in grey tiles, and the
 * series as smooth lines over soft area fills, with a node at every year, on a dashed grid. A dashed black cursor with
 * triangle caps stands on the selected year (the last in Figma), and beside the lines' ends the first series is set
 * against the second ("2.5x more revenue with compounding"). Hover (or drag on touch) scrubs through the years, click or
 * the arrow keys select one; the period menu switches the horizon (3, 5 or 10 years). Animated with anime.js: the
 * figures count up, the grid draws across, both lines draw themselves with their areas filling in behind the tips and
 * their nodes popping as the strokes reach them, then the cursor grows down and the multiplier counts up; a new year
 * sends the cursor riding over while every number counts, and a new period morphs the lines and rescales the axis.
 */
function RevenueGrowthChart({
  title = "Revenue Growth",
  description = "Track recurring revenue growth with compounding.",
  label = "Revenue",
  series = sampleRevenueGrowthSeries,
  periods = sampleRevenueGrowthPeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  ticks: ticksProp,
  multiplierLabel = "more revenue with compounding",
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: RevenueGrowthChartProps) {
  const [periodValue, setPeriod] = useControllableState({
    value: periodProp,
    // the sample opens on Figma's five years, your periods on the first one
    defaultValue: defaultPeriod ?? (periods === sampleRevenueGrowthPeriods ? SAMPLE_PERIOD : (periods[0]?.value ?? "")),
    onChange: onPeriodChange,
  })
  const period = periods.find((p) => p.value === periodValue) ?? periods[0]
  const data = React.useMemo(() => period?.data ?? [], [period])
  const n = data.length
  const [indexValue, setIndex] = useControllableState<number | null>({
    value: indexProp,
    defaultValue: defaultIndex ?? null,
    onChange: (next) => {
      if (next !== null && data[next]) onIndexChange?.(next, data[next])
    },
  })
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const chart = React.useMemo(() => layoutChart(data, series, ticksProp, width), [data, series, ticksProp, width])
  const { ticks, xs, step, end, lines, zero, grid } = chart
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const shapeKey = `${series.map((s) => s.id).join(",")}|${data.map((p) => `${p.label}=${series.map((s) => p.values[s.id] ?? 0).join(",")}`).join(";")}|${ticks.join(",")}`
  const labelsKey = data.map((point) => point.label).join(";")

  const [hovered, setHovered] = React.useState<number | null>(null)
  const [emphasis, setEmphasis] = React.useState<string | null>(null)
  const selected = n ? (indexValue === null ? n - 1 : Math.min(Math.max(Math.round(indexValue), 0), n - 1)) : -1
  const active = hovered !== null && hovered < n ? hovered : selected
  const point = data[active]
  const cursorX = xs[active] ?? end

  const money = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency }), [locale, currency])
  const times = React.useCallback((value: number) => `${formatNumber(value, { locale, minimumFractionDigits: 1, maximumFractionDigits: 1 })}x`, [locale])
  const [first, second] = series
  const ratio = point && first && second && (point.values[second.id] ?? 0) > 0 ? (point.values[first.id] ?? 0) / (point.values[second.id] ?? 0) : undefined

  // The x axis names every point, or every second (third…) one when the points come too close for their labels.
  const longest = Math.max(0, ...data.map((p) => p.label.length))
  const every = n > 1 && step > 0 ? Math.max(1, Math.ceil((longest * LABEL_CHAR + LABEL_GAP) / step)) : 1

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const cursorRef = React.useRef<SVGGElement>(null)
  const ratioRef = React.useRef<HTMLParagraphElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const all = <T extends Element = HTMLElement>(selector: string) => Array.from(root.current?.querySelectorAll<T>(selector) ?? [])
  // what the entrance's callbacks need at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ lines, zero, ratio })
  useIsomorphicLayoutEffect(() => {
    latest.current = { lines, zero, ratio }
  })

  useCountUp(ratioRef, ratio ?? 0, times, { duration: 600 })

  // Entrance, once the card is in view: the figures count up and their dots pop, the axis and the grid lines draw in
  // and the labels come in, both lines draw themselves left to right with their areas filling in behind the tips and
  // each node popping as its stroke reaches it, then the cursor grows down over the selected year and the multiplier
  // comes in counting up.
  useChartEntrance(root, (timeline) => {
    const figures = all('[data-slot="revenue-growth-chart-stat-value"]')
    const ratioEl = ratioRef.current
    const strokes = all<SVGPathElement>('[data-slot="revenue-growth-chart-line"]')
    const wipes = all<SVGRectElement>('[data-slot="revenue-growth-chart-wipe"]')
    const cursor = cursorRef.current
    const sampled = lines.map((line) => sampleCurve(line))
    const reach = (k: number, x: number) => DRAW_AT + reachAt(sampled[k] ?? [], x) * DRAW_DURATION
    const shownAt = active >= 0 && sampled.length ? reach(0, xs[active]) : DRAW_AT + DRAW_DURATION
    const counter = { t: 0, ratio: 0 }
    const count = () => {
      figures.forEach((el) => (el.textContent = money(Number(el.dataset.value) * counter.t)))
      if (ratioEl) ratioEl.textContent = times((latest.current.ratio ?? 0) * counter.ratio)
    }
    count()
    timeline
      .add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 0)
      .add(all('[data-slot="chart-legend-dot"]'), { scale: { from: 0.4 }, opacity: { from: 0 }, duration: 600, ease: "outBack(2)", delay: stagger(90) }, 0)
      .add(all('[data-slot="revenue-growth-chart-axis"]'), { y1: { from: PLOT_HEIGHT }, duration: 900, ease: "outExpo" }, 100)
      .add(all('[data-slot="revenue-growth-chart-grid-line"]'), { x2: { from: 0 }, duration: 900, ease: "outQuad", delay: stagger(45, { from: "last" }) }, 100)
      .add(all('[data-slot="revenue-growth-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45, { from: "last" }) }, 200)
      .add(all('[data-slot="revenue-growth-chart-axis-label"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(60) }, 300)
    strokes.forEach((path) => timeline.add(svg.createDrawable(path), { draw: ["0 0", "0 1"], duration: DRAW_DURATION, ease: "inOutSine" }, DRAW_AT))
    wipes.forEach((wipe, k) => {
      // each area's clip follows its stroke's tip
      const drawn = { f: 0 }
      wipe.setAttribute("width", "0")
      timeline.add(
        drawn,
        {
          f: [0, 1],
          duration: DRAW_DURATION,
          ease: "inOutSine",
          onUpdate: () => {
            const line = sampleCurve(latest.current.lines[k] ?? [])
            wipe.setAttribute("width", String(xAtLength(line, drawn.f)))
          },
          onComplete: () => wipe.setAttribute("width", "100%"),
        },
        DRAW_AT,
      )
    })
    for (const node of all('[data-slot="revenue-growth-chart-node"]')) {
      const k = Number(node.dataset.series)
      const i = Number(node.dataset.index)
      timeline.add(node, { scale: { from: 0 }, duration: 500, ease: "outBack(2.2)" }, Math.max(0, reach(k, xs[i] ?? 0) - 80))
    }
    if (cursor) {
      timeline
        .add(cursor.querySelectorAll("line"), { y2: { from: CURSOR_TOP + CAP - 1 }, duration: 600, ease: "outQuad" }, shownAt - 450)
        .add(cursor.querySelectorAll('[data-cap="start"]'), { scale: { from: 0 }, duration: 400, ease: "outBack(2.2)" }, shownAt - 500)
        .add(cursor.querySelectorAll('[data-cap="end"]'), { scale: { from: 0 }, duration: 400, ease: "outBack(2.2)" }, shownAt + 50)
    }
    const note = all('[data-slot="revenue-growth-chart-note"] > *')
    if (note.length) timeline.add(note, { opacity: { from: 0 }, translateX: { from: -6 }, duration: 600, ease: "outQuad", delay: stagger(80) }, shownAt + 100)
    if (ratioEl) timeline.add(counter, { ratio: [0, 1], duration: 1100, ease: "outExpo", onUpdate: count }, shownAt + 100)
    return () => {
      // createDrawable leaves its dash attributes (revert sets them to "hidden"): give the plain lines back
      for (const path of strokes) for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) path.removeAttribute(attribute)
      wipes.forEach((wipe) => wipe.setAttribute("width", "100%"))
      figures.forEach((el) => (el.textContent = money(Number(el.dataset.value))))
      if (ratioEl) ratioEl.textContent = times(latest.current.ratio ?? 0)
    }
  })

  // A new year sends the cursor riding over to it, and that year's nodes pop (with new data the morph pops them all).
  const drawnX = React.useRef(cursorX)
  const ride = React.useRef<JSAnimation | null>(null)
  const lastSelection = React.useRef({ active, width, cursorX, shapeKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastSelection.current
    lastSelection.current = { active, width, cursorX, shapeKey }
    const cursor = cursorRef.current
    const settle = () => {
      drawnX.current = cursorX
      cursor?.style.removeProperty("transform")
    }
    if (reduced || before.width !== width) {
      ride.current?.cancel()
      settle()
      return
    }
    if (before.active !== active && active >= 0 && before.shapeKey === shapeKey) {
      const nodes = all(`[data-slot="revenue-growth-chart-node"][data-index="${active}"]`)
      if (nodes.length) animate(nodes, { scale: [1, 1.4, 1], duration: 500, ease: "outQuad", onComplete: releaseStyles("transform") })
    }
    const from = drawnX.current
    if (from === cursorX) return
    const state = { x: from }
    const paint = () => {
      drawnX.current = state.x
      if (cursor) cursor.style.transform = `translateX(${state.x - cursorX}px)`
    }
    ride.current?.cancel()
    paint()
    ride.current = animate(state, { x: cursorX, duration: RIDE, ease: "outExpo", onUpdate: paint, onComplete: settle })
  }, [active, width, cursorX, shapeKey, reduced])

  // A new period (or new data) morphs every line and area from the shape on screen (both resampled on the same x
  // positions), then the nodes pop in at their new places. A resize just redraws.
  const shown = React.useRef<Point[][]>(lines.map((line) => sampleCurve(line)))
  const lastShape = React.useRef(shapeKey)
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastShape.current
    lastShape.current = shapeKey
    const target = lines.map((line) => sampleCurve(line))
    if (before === shapeKey) {
      if (!morph.current) shown.current = target
      return
    }
    morph.current?.cancel()
    morph.current = null
    const from = shown.current
    shown.current = target
    if (reduced) return
    const strokes = all<SVGPathElement>('[data-slot="revenue-growth-chart-line"]')
    const areas = all<SVGPathElement>('[data-slot="revenue-growth-chart-area"]')
    const fades = all<SVGLinearGradientElement>('[data-slot="revenue-growth-chart-fade"]')
    const pairs = target.map((to, k) => (from[k]?.length && to.length ? alignPolylines(from[k], to, 48) : null))
    const fadeFrom = from.map(fadeOf)
    const fadeTo = lines.map(fadeOf)
    const draw = (t: number) => {
      const frame = target.map((to, k) => {
        const pair = pairs[k]
        return pair ? pair.xs.map((x, i) => ({ x, y: pair.from[i] + (pair.to[i] - pair.from[i]) * t })) : to
      })
      shown.current = frame
      frame.forEach((points, k) => {
        const d = linePath(points)
        strokes[k]?.setAttribute("d", d)
        areas[k]?.setAttribute("d", areaPath(d, points, zero))
        const a = fadeFrom[k] ?? fadeTo[k]
        const b = fadeTo[k]
        if (a && b) {
          fades[k]?.setAttribute("y1", String(a.top + (b.top - a.top) * t))
          fades[k]?.setAttribute("y2", String(a.bottom + (b.bottom - a.bottom) * t))
        }
      })
    }
    const state = { t: 0 }
    draw(0)
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => draw(state.t),
      onComplete: () => {
        // the latest layout: the plot may have been resized while the lines moved
        const { lines: final, zero: base } = latest.current
        morph.current = null
        shown.current = final.map((line) => sampleCurve(line))
        final.forEach((line, k) => {
          const d = curvePath(line)
          const fade = fadeOf(line)
          strokes[k]?.setAttribute("d", d)
          areas[k]?.setAttribute("d", areaPath(d, line, base))
          fades[k]?.setAttribute("y1", String(fade.top))
          fades[k]?.setAttribute("y2", String(fade.bottom))
        })
      },
    })
    const nodes = all('[data-slot="revenue-growth-chart-node"]')
    if (nodes.length) {
      utils.set(nodes, { scale: 0 })
      animate(nodes, { scale: [0, 1], duration: 450, delay: stagger(30, { start: MORPH * 0.45 }), ease: "outBack(2)", onComplete: releaseStyles("transform") })
    }
  }, [shapeKey, reduced])
  React.useEffect(
    () => () => {
      ride.current?.cancel()
      morph.current?.cancel()
    },
    [],
  )

  // New ticks and x-axis labels come in again (the ticks fade rather than count: a counting label would change the
  // column's width, and the plot's with it, on every frame).
  const ticksKey = ticks.join(";")
  const lastLabels = React.useRef({ ticksKey, labelsKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = { ticksKey, labelsKey }
    if (reduced) return
    const tickLabels = all('[data-slot="revenue-growth-chart-tick"]')
    const labels = all('[data-slot="revenue-growth-chart-axis-label"] > span')
    if (before.ticksKey !== ticksKey && tickLabels.length)
      animate(tickLabels, { opacity: [0, 1], translateX: [-4, 0], duration: 500, delay: stagger(35, { from: "last" }), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (before.labelsKey !== labelsKey && labels.length)
      animate(labels, { opacity: [0, 1], translateY: [4, 0], duration: 500, delay: stagger(30), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [ticksKey, labelsKey, reduced])

  const select = (next: number) => {
    if (!n) return
    setIndex(Math.min(Math.max(next, 0), n - 1))
  }
  const changePeriod = (next: string) => {
    setHovered(null)
    setPeriod(next)
    // a new horizon opens on its last point
    if (indexProp === undefined) setIndex(null)
  }
  const pointAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return n > 1 && step > 0 ? Math.min(n - 1, Math.max(0, Math.round((x - X_START) / step))) : 0
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowRight: selected + 1, ArrowUp: selected + 1, ArrowLeft: selected - 1, ArrowDown: selected - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    setHovered(null)
    select(next)
  }

  const selectedPoint = data[selected]
  const valueText = selectedPoint
    ? `${selectedPoint.label}: ${series.map((s) => `${s.label} ${money(selectedPoint.values[s.id] ?? 0)}`).join(", ")}${
        first && second && (selectedPoint.values[second.id] ?? 0) > 0
          ? `, ${times((selectedPoint.values[first.id] ?? 0) / (selectedPoint.values[second.id] ?? 1))} ${multiplierLabel}`
          : ""
      }`
    : undefined
  const gridDash = fittedDash(width, 5, 5)
  const noteLeft = end + NOTE_GAP

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-0 p-0", className)} {...props}>
      {/* Figma draws the 1px Border/Soft line inside the 82px header: 19px of padding under the content, not 20 */}
      <div className="flex items-center gap-2 border-b border-border-soft p-5 pb-[19px]">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-heading-01-semibold -my-0.5 truncate py-0.5 text-fg-loud">{title}</p>
          {description && <p className="typo-label-02-medium -my-0.5 truncate py-0.5 text-fg-soft">{description}</p>}
        </div>
        {periods.length > 1 && period && (
          <ChartMenu>
            <ChartMenuTrigger {...{ asChild: true }}>
              <ChartButton corner="rounded" aria-label={`Period: ${period.label}`} className={cn("group/trigger text-fg-normal", RING)}>
                <CalendarSolidIcon />
                {period.label}
                <ChevronDownIcon className="transition-transform duration-200 group-data-[state=open]/trigger:rotate-180" />
              </ChartButton>
            </ChartMenuTrigger>
            <ChartMenuContent>
              <ChartMenuRadioGroup value={period.value} onValueChange={changePeriod}>
                {periods.map((p) => (
                  <ChartMenuRadioItem key={p.value} value={p.value}>
                    {p.label}
                  </ChartMenuRadioItem>
                ))}
              </ChartMenuRadioGroup>
            </ChartMenuContent>
          </ChartMenu>
        )}
      </div>

      {series.length > 0 && (
        <div className="flex gap-4 p-5">
          {series.slice(0, 2).map((s, k) => (
            <Stat
              key={s.id}
              series={s}
              tone={tones[colorOf(s, k)]}
              value={point?.values[s.id] ?? 0}
              pointLabel={point?.label ?? ""}
              format={money}
              onEmphasis={setEmphasis}
            />
          ))}
        </div>
      )}

      <div className="flex flex-col gap-4 p-5">
        <p className="typo-label-02-regular text-fg-normal">{label}</p>
        <div className="flex items-start gap-3">
          {/* Figma "Y Axis Labels": 37px wide (wider labels widen it), spread over the plot's height, left-aligned */}
          <div aria-hidden className="hug-w flex min-w-[37px] shrink-0 flex-col justify-between" style={{ height: PLOT_HEIGHT }}>
            {[...ticks].reverse().map((tick) => (
              <span key={tick} data-slot="revenue-growth-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
                {money(tick)}
              </span>
            ))}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div ref={plotRef} data-slot="revenue-growth-chart-plot" className="relative" style={{ height: PLOT_HEIGHT }}>
              <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <defs>
                  {lines.map((line, k) => {
                    const s = series[k]
                    const tone = tones[colorOf(s, k)]
                    const fade = fadeOf(line)
                    return (
                      <React.Fragment key={s.id}>
                        <linearGradient data-slot="revenue-growth-chart-fade" id={`${ids}-fade-${k}`} gradientUnits="userSpaceOnUse" x1="0" y1={fade.top} x2="0" y2={fade.bottom}>
                          <stop offset="0" style={{ stopColor: tone.fill, stopOpacity: AREA_ALPHA }} />
                          <stop offset="1" style={{ stopColor: tone.fill, stopOpacity: 0 }} />
                        </linearGradient>
                        <clipPath id={`${ids}-wipe-${k}`}>
                          <rect data-slot="revenue-growth-chart-wipe" x="0" y="-20" width="100%" height={PLOT_HEIGHT + 40} />
                        </clipPath>
                        {/* Figma's three drop shadows under the stroke, each the stroke blurred, moved down and tinted */}
                        <filter
                          id={`${ids}-glow-${k}`}
                          filterUnits="userSpaceOnUse"
                          x={-40}
                          y={-40}
                          width={width + 80}
                          height={PLOT_HEIGHT + 100}
                          colorInterpolationFilters="sRGB"
                        >
                          {GLOWS.map(([dy, radius], g) => (
                            <React.Fragment key={g}>
                              <feGaussianBlur in="SourceAlpha" stdDeviation={radius * 0.45} result={`blur${g}`} />
                              <feOffset in={`blur${g}`} dy={dy} result={`offset${g}`} />
                              <feFlood floodColor={tone.glow} floodOpacity={0.4} result={`tint${g}`} />
                              <feComposite in={`tint${g}`} in2={`offset${g}`} operator="in" result={`glow${g}`} />
                            </React.Fragment>
                          ))}
                          <feMerge>
                            {GLOWS.map((_, g) => (
                              <feMergeNode key={g} in={`glow${g}`} />
                            ))}
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </React.Fragment>
                    )
                  })}
                </defs>

                {/* Figma stacks the cursor under the axis, the grid and the lines */}
                {point && (
                  // the cursor: a 2px Border/Loud line dashed 4/4 between two filled triangle caps pointing at each other
                  <g ref={cursorRef} data-slot="revenue-growth-chart-cursor" className="fill-border-loud">
                    <line
                      x1={cursorX}
                      x2={cursorX}
                      y1={CURSOR_TOP + CAP - 1}
                      y2={CURSOR_BOTTOM - CAP + 1}
                      strokeWidth={CURSOR_WIDTH}
                      className="stroke-border-loud"
                      {...CURSOR_DASH}
                    />
                    <polygon
                      data-cap="start"
                      points={`${cursorX - CAP_HALF},${CURSOR_TOP} ${cursorX + CAP_HALF},${CURSOR_TOP} ${cursorX + CURSOR_WIDTH / 2},${CURSOR_TOP + CAP} ${cursorX - CURSOR_WIDTH / 2},${CURSOR_TOP + CAP}`}
                      className="origin-top [transform-box:fill-box]"
                    />
                    <polygon
                      data-cap="end"
                      points={`${cursorX - CAP_HALF},${CURSOR_BOTTOM} ${cursorX + CAP_HALF},${CURSOR_BOTTOM} ${cursorX + CURSOR_WIDTH / 2},${CURSOR_BOTTOM - CAP} ${cursorX - CURSOR_WIDTH / 2},${CURSOR_BOTTOM - CAP}`}
                      className="origin-bottom [transform-box:fill-box]"
                    />
                  </g>
                )}
                {/* Figma "Divider": 1px Border/Sub over [0, 1], the plot's full height */}
                <line data-slot="revenue-growth-chart-axis" x1={0.5} x2={0.5} y1={0} y2={PLOT_HEIGHT} className="stroke-border-sub" />
                {/* Figma "Grid Line": 1px over [y - 1, y] at each tick, Border/Soft dashed 5/5, the axis Border/Sub and solid */}
                {grid.map((y, i) => (
                  <line
                    key={i}
                    data-slot="revenue-growth-chart-grid-line"
                    x1={0}
                    x2={width}
                    y1={y}
                    y2={y}
                    className={i === 0 ? "stroke-border-sub" : "stroke-border-soft"}
                    {...(i === 0 ? {} : gridDash)}
                  />
                ))}
                {/* back to front, as in Figma: each series' area, its glowing line, then its nodes */}
                {lines.map((line, k) => {
                  const s = series[k]
                  const tone = tones[colorOf(s, k)]
                  const d = curvePath(line)
                  return (
                    <g
                      key={s.id}
                      data-slot="revenue-growth-chart-series"
                      className={cn("transition-opacity duration-300 motion-reduce:transition-none", emphasis && emphasis !== s.id && "opacity-25")}
                    >
                      <path data-slot="revenue-growth-chart-area" d={areaPath(d, line, zero)} fill={`url(#${ids}-fade-${k})`} clipPath={`url(#${ids}-wipe-${k})`} />
                      <path
                        data-slot="revenue-growth-chart-line"
                        d={d}
                        fill="none"
                        strokeWidth={k === 0 ? 2 : 1}
                        filter={`url(#${ids}-glow-${k})`}
                        className={tone.stroke}
                      />
                      {line.map((p, i) => (
                        <g key={i} data-slot="revenue-growth-chart-node" data-series={k} data-index={i} className="origin-center [transform-box:fill-box]">
                          <circle cx={p.x} cy={p.y} r={NODE_RADIUS} className="fill-surface-white" />
                          <circle cx={p.x} cy={p.y} r={NODE_RADIUS - NODE_RING} className={tone.node} />
                        </g>
                      ))}
                    </g>
                  )
                })}
              </svg>

              {ratio !== undefined && first && (
                // Figma "Value Group": the multiplier (Heading/03, the first series' colour) over Description/01 text
                <div
                  data-slot="revenue-growth-chart-note"
                  className="pointer-events-none absolute flex flex-col gap-2"
                  style={{ left: noteLeft, top: NOTE_TOP, width: Math.max(0, Math.min(NOTE_WIDTH, width - noteLeft)) }}
                >
                  <p ref={ratioRef} className={cn("typo-heading-03-semibold whitespace-nowrap", tones[colorOf(first, 0)].text)}>
                    {times(ratio)}
                  </p>
                  {/* Figma sets these lines 17px apart (its box is 34px tall for two lines of the 132% style) */}
                  <p className="typo-description-01-medium leading-[17px] text-fg-soft">{multiplierLabel}</p>
                </div>
              )}

              <div
                role="slider"
                tabIndex={n ? 0 : -1}
                aria-label={period ? `${label} over ${period.label}` : label}
                aria-orientation="horizontal"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, n - 1)}
                aria-valuenow={Math.max(0, selected)}
                aria-valuetext={valueText}
                data-slot="revenue-growth-chart-scrubber"
                onPointerMove={(event) => setHovered(pointAt(event))}
                onPointerLeave={() => setHovered(null)}
                onPointerUp={(event) => {
                  if (event.button === 0) select(pointAt(event))
                }}
                onKeyDown={onKeyDown}
                className={cn("absolute inset-0 cursor-pointer touch-pan-y rounded-lg outline-none focus-visible:ring-2", RING)}
              />
            </div>

            {/* each point's label centred under it (Figma lays them out in even columns: see FIGMA-GAPS.md) */}
            <div aria-hidden className="relative h-3.5">
              {data.map((p, i) =>
                i % every === 0 ? (
                  <span key={`${i}-${p.label}`} data-slot="revenue-growth-chart-axis-label" className="absolute top-0" style={{ left: xs[i] }}>
                    <span className="typo-label-02-regular block -translate-x-1/2 whitespace-nowrap text-fg-soft">{p.label}</span>
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      </div>
    </ChartCard>
  )
}

export {
  RevenueGrowthChart,
  sampleRevenueGrowthPeriods,
  sampleRevenueGrowthSeries,
  type RevenueGrowthChartProps,
  type RevenueGrowthColor,
  type RevenueGrowthPeriod,
  type RevenueGrowthPoint,
  type RevenueGrowthSeries,
}
