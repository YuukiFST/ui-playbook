"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ChartIconTile } from "@/components/ui/chart-icon-tile"
import { DotsHorizontalIcon, GlobeIcon } from "@/components/ui/chart-icons"
import { ChartLegendDot } from "@/components/ui/chart-legend-dot"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatNumber } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

type InvestmentAppAdoptionColor = "orange" | "purple" | "blue" | "green" | "yellow"

/** One stacked series (a country): its segment in every bar, its band between the bars and its legend item. */
type InvestmentAppAdoptionSeries = {
  /** The key of the series' value in each period's `values`. */
  key: string
  label: string
  color?: InvestmentAppAdoptionColor
}

type InvestmentAppAdoptionPeriod = {
  /** The label over the bar ("2025"). */
  label: string
  /** The period's value per series key, e.g. active investors (a missing key counts as 0). */
  values: Record<string, number>
}

type InvestmentAppAdoptionByCountryChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title. */
  description?: string
  /** The glyph in the orange tile (24px, white). */
  icon?: React.ReactNode
  /** The series, stacked bottom to top (and listed left to right in the legend). */
  series?: InvestmentAppAdoptionSeries[]
  /** One stacked bar per period, oldest first. */
  data?: InvestmentAppAdoptionPeriod[]
  /** Keys of the series taken off the chart; each legend item toggles its own. */
  hiddenSeries?: string[]
  defaultHiddenSeries?: string[]
  onHiddenSeriesChange?: (hidden: string[]) => void
  /** The selected period (an index into `data`). */
  index?: number
  /** The latest period by default. */
  defaultIndex?: number
  onIndexChange?: (index: number, period: InvestmentAppAdoptionPeriod) => void
  /** Text for a value under the bars; compact by default ("18.8M"). */
  formatValue?: (value: number) => string
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
}

type Segment = { top: number; bottom: number }
type Stack = { x: number; centre: number; top: number; segments: Segment[] }
/** Where every bar's segments are: what is on screen, and what the morphs and the entrance draw. */
type Frame = { barWidth: number; stacks: Stack[] }

// Figma geometry ("Investment App Adoption by Country Chart" 1473:77348)
const PLOT_WIDTH = 680
const PLOT_HEIGHT = 223 // Figma "Value Row": the tallest stack (200px) under a 3px gap and its 20px year
const YEAR_HEIGHT = 20 // the year: 16px text with 2px above and below
const YEAR_GAP = 3
const STACK_MAX = PLOT_HEIGHT - YEAR_HEIGHT - YEAR_GAP // the tallest stack fills the plot under its year
const BAR_WIDTH = 60
const BAR_SHARE = 0.6 // a bar takes at most 60% of its period's room (many periods narrow the bars)
const INSET = 10 // the first bar starts 10px in, the last one ends 10px short of the right edge
const SEGMENT_GAP = 3
const SEGMENT_RING = 1 // a segment's 1px ring (Figma: a drop shadow with 1px spread), whose outer edges the bands meet
const BAND_GAP = 2 // between a band and the bars it joins
const BAND_RADIUS = 2
const COLUMN_PAD = 12 // a period's column reaches 12px past its bar on each side
const PILL_PADDING = 20 // the pill's 10px side padding, twice
const BARS_AT = 300
const BAR_STAGGER = 160
const STACK = 1000 // a bar's segments stack up one after another within this time
const STACK_DELAY = 0.14 // each segment starts this share of the time after the one under it
const FLOW = 900
const FLOW_STAGGER = 60
const MORPH = 750
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange

// Each series in its palette colour: the segment (with Figma's inner light at the top and shade at the bottom, and its
// ring), the band (its 50 step, 100 while the series is highlighted) and the legend dot. Figma rings India's purple
// segments in purple-600; the other rings are the segment's own colour.
const colors: Record<InvestmentAppAdoptionColor, { segment: string; band: string; bandLit: string; dot: string }> = {
  orange: {
    segment: "bg-primary-orange-500 shadow-[inset_0_2px_1.8px_rgb(255_255_255/0.24),inset_0_-1px_1.8px_rgb(0_0_0/0.16),0_0_0_1px_var(--primary-orange-500)]",
    band: "fill-primary-orange-50",
    bandLit: "fill-primary-orange-100",
    dot: "bg-primary-orange-500 [--dot-ring:var(--primary-orange-500)]",
  },
  purple: {
    segment: "bg-primary-purple-500 shadow-[inset_0_2px_1.8px_rgb(255_255_255/0.24),inset_0_-1px_1.8px_rgb(0_0_0/0.16),0_0_0_1px_var(--primary-purple-600)]",
    band: "fill-primary-purple-50",
    bandLit: "fill-primary-purple-100",
    dot: "bg-primary-purple-500 [--dot-ring:var(--primary-purple-500)]",
  },
  blue: {
    segment: "bg-primary-blue-500 shadow-[inset_0_2px_1.8px_rgb(255_255_255/0.24),inset_0_-1px_1.8px_rgb(0_0_0/0.16),0_0_0_1px_var(--primary-blue-500)]",
    band: "fill-primary-blue-50",
    bandLit: "fill-primary-blue-100",
    dot: "bg-primary-blue-500 [--dot-ring:var(--primary-blue-500)]",
  },
  green: {
    segment: "bg-primary-green-500 shadow-[inset_0_2px_1.8px_rgb(255_255_255/0.24),inset_0_-1px_1.8px_rgb(0_0_0/0.16),0_0_0_1px_var(--primary-green-500)]",
    band: "fill-primary-green-50",
    bandLit: "fill-primary-green-100",
    dot: "bg-primary-green-500 [--dot-ring:var(--primary-green-500)]",
  },
  yellow: {
    segment: "bg-primary-yellow-500 shadow-[inset_0_2px_1.8px_rgb(255_255_255/0.24),inset_0_-1px_1.8px_rgb(0_0_0/0.16),0_0_0_1px_var(--primary-yellow-500)]",
    band: "fill-primary-yellow-50",
    bandLit: "fill-primary-yellow-100",
    dot: "bg-primary-yellow-500 [--dot-ring:var(--primary-yellow-500)]",
  },
}
const PALETTE: InvestmentAppAdoptionColor[] = ["orange", "purple", "blue", "green", "yellow"]

const sampleInvestmentAppAdoptionSeries: InvestmentAppAdoptionSeries[] = [
  { key: "usa", label: "USA", color: "orange" },
  { key: "india", label: "India", color: "purple" },
  { key: "uk", label: "UK", color: "blue" },
  { key: "canada", label: "Canada", color: "green" },
  { key: "other", label: "Other", color: "yellow" },
]

// The Figma card: active investors in 2023, 2024 and 2025, 2025 selected. The segments are as tall as Figma draws them
// (10px per million, 3px apart; 2025's stack fills the plot).
const sampleInvestmentAppAdoptionData: InvestmentAppAdoptionPeriod[] = [
  { label: "2023", values: { usa: 1_800_000, india: 1_600_000, uk: 1_200_000, canada: 1_000_000, other: 600_000 } },
  { label: "2024", values: { usa: 3_600_000, india: 3_200_000, uk: 2_400_000, canada: 2_000_000, other: 1_200_000 } },
  { label: "2025", values: { usa: 6_000_000, india: 4_400_000, uk: 3_600_000, canada: 3_200_000, other: 1_600_000 } },
]

const round = (n: number) => Math.round(n * 1000) / 1000
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const outCubic = (t: number) => 1 - (1 - t) ** 3

/**
 * Stacks a period's values (bottom series first, 0 for a hidden one) up from the baseline, `scale` px per unit with
 * 3px between two segments. An empty segment sits in the gap where it would start, so it can grow out of the stack.
 * `grow` (0–1 per series, for the entrance) scales a segment and the gap under it; `snap` puts the edges on whole
 * pixels, like Figma's.
 */
function stackUp(values: number[], scale: number, grow?: number[], snap = false) {
  const at = (n: number) => (snap ? Math.round(n) : n)
  let sum = 0
  let gaps = 0
  let placed = false
  let top = PLOT_HEIGHT
  const segments = values.map((value, s): Segment => {
    const g = grow ? (grow[s] ?? 1) : 1
    const v = Math.max(0, value) * g
    if (!(v > 0)) {
      const y = PLOT_HEIGHT - at(sum * scale) - gaps - (placed ? SEGMENT_GAP / 2 : 0)
      return { top: y, bottom: y }
    }
    if (placed) gaps += SEGMENT_GAP * g
    const bottom = PLOT_HEIGHT - at(sum * scale) - gaps
    sum += v
    top = PLOT_HEIGHT - at(sum * scale) - gaps
    placed = true
    return { top, bottom }
  })
  return { top, segments }
}

/**
 * Where everything sits at a plot width. The tallest stack of the shown series fills the plot under its year (its
 * segments 3px apart), and the bars are spread from 10px in on the left to 10px in on the right, 60px wide while there
 * is room.
 */
function layoutChart(data: InvestmentAppAdoptionPeriod[], series: InvestmentAppAdoptionSeries[], hidden: string[], width: number) {
  const shown = series.map((s) => !hidden.includes(s.key))
  const amounts = data.map((period) => series.map((s, k) => (shown[k] ? Math.max(0, period.values[s.key] ?? 0) : 0)))
  const totals = amounts.map((values) => values.reduce((sum, value) => sum + value, 0))
  const count = shown.filter(Boolean).length
  const max = Math.max(0, ...totals)
  const scale = max > 0 ? Math.max(0, STACK_MAX - SEGMENT_GAP * Math.max(0, count - 1)) / max : 0
  const n = data.length
  const room = Math.max(0, width - 2 * INSET)
  const barWidth = round(n > 1 ? Math.min(BAR_WIDTH, (room * BAR_SHARE) / n) : Math.min(BAR_WIDTH, room))
  const pitch = n > 1 ? (room - barWidth) / (n - 1) : 0
  const stacks: Stack[] = amounts.map((values, i) => {
    const x = round(n > 1 ? INSET + i * pitch : (width - barWidth) / 2)
    return { x, centre: round(x + barWidth / 2), ...stackUp(values, scale, undefined, true) }
  })
  return { shown, amounts, totals, scale, barWidth, stacks }
}

/** A segment's edges as a band meets them: the outer edges of its 1px ring, never below the baseline. */
function bandEdge(segment: Segment | undefined) {
  if (!segment) return { top: PLOT_HEIGHT, bottom: PLOT_HEIGHT }
  const ring = Math.min(SEGMENT_RING, Math.max(0, segment.bottom - segment.top) / 2)
  return { top: segment.top - ring, bottom: Math.min(PLOT_HEIGHT, segment.bottom + ring) }
}

/**
 * A closed polygon with every corner rounded like Figma's vertex radius: an arc tangent to both edges, its reach
 * limited to half of the shorter edge. Zero-length edges (a band narrowing to a point) are drawn straight.
 */
function roundedPolygon(points: { x: number; y: number }[], radius: number) {
  const n = points.length
  let d = ""
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n]
    const b = points[i]
    const c = points[(i + 1) % n]
    const ux = a.x - b.x
    const uy = a.y - b.y
    const vx = c.x - b.x
    const vy = c.y - b.y
    const lu = Math.hypot(ux, uy)
    const lv = Math.hypot(vx, vy)
    const angle = lu > 1e-6 && lv > 1e-6 ? Math.acos(Math.min(1, Math.max(-1, (ux * vx + uy * vy) / (lu * lv)))) : 0
    if (angle < 1e-3 || angle > Math.PI - 1e-3) {
      d += `${i ? "L" : "M"}${round(b.x)} ${round(b.y)}`
      continue
    }
    const tan = Math.tan(angle / 2)
    const reach = Math.min(radius / tan, lu / 2, lv / 2)
    const r = reach * tan
    // the arc turns the way the outline does: clockwise on screen when (b - a) × (c - b) > 0
    const sweep = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0 ? 1 : 0
    d += `${i ? "L" : "M"}${round(b.x + (ux / lu) * reach)} ${round(b.y + (uy / lu) * reach)}`
    d += `A${round(r)} ${round(r)} 0 0 ${sweep} ${round(b.x + (vx / lv) * reach)} ${round(b.y + (vy / lv) * reach)}`
  }
  return `${d}Z`
}

/** The band of series `s` from one bar to the next: from the edges of its segment there to the edges of the next one. */
function bandPath(from: Stack | undefined, to: Stack | undefined, s: number, barWidth: number) {
  if (!from || !to) return ""
  const x0 = from.x + barWidth + BAND_GAP
  const x1 = to.x - BAND_GAP
  if (!(x1 > x0)) return ""
  const l = bandEdge(from.segments[s])
  const r = bandEdge(to.segments[s])
  if (l.bottom - l.top < 0.01 && r.bottom - r.top < 0.01) return ""
  return roundedPolygon(
    [
      { x: x0, y: l.top },
      { x: x1, y: r.top },
      { x: x1, y: r.bottom },
      { x: x0, y: l.bottom },
    ],
    BAND_RADIUS,
  )
}

/** The series under a point of the plot: a segment of a bar (half the gap around it counts), or a band between two. */
function seriesAt(x: number, y: number, stacks: Stack[], barWidth: number, shown: boolean[]) {
  for (const stack of stacks) {
    if (x < stack.x - BAND_GAP || x > stack.x + barWidth + BAND_GAP) continue
    for (let s = stack.segments.length - 1; s >= 0; s--) {
      const segment = stack.segments[s]
      if (shown[s] && segment.bottom > segment.top && y >= segment.top - SEGMENT_GAP / 2 && y <= segment.bottom + SEGMENT_GAP / 2) return s
    }
    return -1
  }
  for (let i = 0; i + 1 < stacks.length; i++) {
    const x0 = stacks[i].x + barWidth + BAND_GAP
    const x1 = stacks[i + 1].x - BAND_GAP
    if (x < x0 || x > x1) continue
    const t = x1 > x0 ? (x - x0) / (x1 - x0) : 0
    for (let s = 0; s < stacks[i].segments.length; s++) {
      if (!shown[s]) continue
      const l = bandEdge(stacks[i].segments[s])
      const r = bandEdge(stacks[i + 1].segments[s])
      const top = l.top + (r.top - l.top) * t
      const bottom = l.bottom + (r.bottom - l.bottom) * t
      if (bottom - top > 0.5 && y >= top && y <= bottom) return s
    }
    return -1
  }
  return -1
}

/** A frame `t` of the way from `from` to `to` (bars that weren't there grow from the baseline). */
function lerpFrame(from: Frame, to: Frame, t: number): Frame {
  const lerp = (a: number, b: number) => a + (b - a) * t
  return {
    barWidth: lerp(from.barWidth, to.barWidth),
    stacks: to.stacks.map((stack, i) => {
      const start = from.stacks[i]
      return {
        x: lerp(start?.x ?? stack.x, stack.x),
        centre: lerp(start?.centre ?? stack.centre, stack.centre),
        top: lerp(start?.top ?? PLOT_HEIGHT, stack.top),
        segments: stack.segments.map((segment, s) => {
          const was = start?.segments[s] ?? { top: PLOT_HEIGHT, bottom: PLOT_HEIGHT }
          return { top: lerp(was.top, segment.top), bottom: lerp(was.bottom, segment.bottom) }
        }),
      }
    }),
  }
}

/** A value under a bar, counting from the previous one when it changes; the selected one is white on the pill. */
function AxisValue({ value, format, lit }: { value: number; format: (value: number) => string; lit: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  useCountUp(ref, value, format, { duration: 600 })
  return (
    <span
      ref={ref}
      data-slot="investment-app-adoption-by-country-chart-axis-value"
      className={cn("hug-w block -translate-x-1/2 whitespace-nowrap transition-colors duration-200", lit ? "typo-label-02-semibold text-fg-white" : "typo-label-02-regular text-fg-soft")}
    >
      {format(value)}
    </span>
  )
}

/**
 * "Investment App Adoption by Country Chart" from the Keitoto library: active investors per country, a stacked bar per
 * year with soft bands carrying each country from one bar to the next, under an orange-tiled question and a legend.
 * The selected year (2025 in Figma, the latest by default) has its label in orange and its total in a dark pill under
 * the bars. Hover previews a year, click or the arrow keys select one; hovering a country (its segment, its band or its
 * legend item) lights its bands and dims the others while the values under the bars turn into that country's, and each
 * legend item shows or hides its country. Animated with anime.js: the tile pops, the legend dots pop in, the bars stack
 * up segment by segment one year after another, the bands flow across once both of their bars are up, the totals count
 * up and the pill pops in; a new year pops its label and slides the pill over while the values count, and hiding or
 * showing a country morphs every stack and band.
 */
function InvestmentAppAdoptionByCountryChart({
  title = "Which country leads investment app adoption?",
  description = "Active investor",
  icon = <GlobeIcon />,
  series = sampleInvestmentAppAdoptionSeries,
  data = sampleInvestmentAppAdoptionData,
  hiddenSeries,
  defaultHiddenSeries,
  onHiddenSeriesChange,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  formatValue,
  onMoreClick,
  locale = "en-US",
  className,
  ...props
}: InvestmentAppAdoptionByCountryChartProps) {
  const n = data.length
  const [indexValue, setIndex] = useControllableState({
    value: indexProp,
    defaultValue: defaultIndex ?? Math.max(0, n - 1),
    onChange: (next: number) => {
      if (data[next]) onIndexChange?.(next, data[next])
    },
  })
  const [hidden, setHidden] = useControllableState<string[]>({ value: hiddenSeries, defaultValue: defaultHiddenSeries ?? [], onChange: onHiddenSeriesChange })
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const layout = React.useMemo(() => layoutChart(data, series, hidden, width), [data, series, hidden, width])
  const { shown, amounts, totals, barWidth, stacks } = layout
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const shapeKey = `${barWidth}|${stacks.map((stack) => `${stack.x}:${stack.segments.map((segment) => `${segment.top},${segment.bottom}`).join(",")}`).join(";")}`

  const [hovered, setHovered] = React.useState<number | null>(null)
  // the series under the pointer, and the legend item hovered or focused
  const [pointed, setPointed] = React.useState<number | null>(null)
  const [legendHover, setLegendHover] = React.useState<number | null>(null)
  const selected = n ? Math.min(Math.max(Math.round(indexValue), 0), n - 1) : -1
  const active = hovered !== null && hovered < n ? hovered : selected
  const lit = legendHover ?? pointed
  const highlight = lit !== null && shown[lit] ? lit : null
  // under the bars: each year's total, or the highlighted country's value
  const values = highlight !== null ? amounts.map((row) => row[highlight] ?? 0) : totals

  const format = React.useCallback((value: number) => (formatValue ? formatValue(value) : formatNumber(value, { locale, notation: "compact" })), [formatValue, locale])
  const colorOf = (k: number): InvestmentAppAdoptionColor => series[k]?.color ?? PALETTE[k % PALETTE.length]

  // The pill is centred under the active bar and as wide as its value (measured on an invisible copy that holds the
  // final text) and the padding.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 41, height: 14 })
  const pillWidth = Math.round(sizer.width) + PILL_PADDING
  const pillLeft = stacks[active] ? Math.round(stacks[active].centre - pillWidth / 2) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const pillRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  // what the entrance's callbacks need at play time (the card may be resized, or a country toggled, before it ends)
  const latest = React.useRef({ layout, values })
  useIsomorphicLayoutEffect(() => {
    latest.current = { layout, values }
  })
  const all = <T extends Element = HTMLElement>(selector: string) => Array.from(root.current?.querySelectorAll<T>(selector) ?? [])

  /** Writes a frame's geometry to the segments and the years (and the bands, unless they keep React's). */
  const shownFrame = React.useRef<Frame>({ barWidth, stacks })
  const drawFrame = (frame: Frame, bands = true) => {
    shownFrame.current = frame
    for (const el of all('[data-slot="investment-app-adoption-by-country-chart-segment"]')) {
      const stack = frame.stacks[Number(el.dataset.period)]
      const segment = stack?.segments[Number(el.dataset.series)]
      if (!stack || !segment) continue
      el.style.left = `${round(stack.x)}px`
      el.style.width = `${round(frame.barWidth)}px`
      el.style.top = `${round(segment.top)}px`
      el.style.height = `${round(Math.max(0, segment.bottom - segment.top))}px`
    }
    for (const el of all('[data-slot="investment-app-adoption-by-country-chart-year"]')) {
      const stack = frame.stacks[Number(el.dataset.period)]
      if (!stack) continue
      el.style.left = `${round(stack.x)}px`
      el.style.width = `${round(frame.barWidth)}px`
      el.style.top = `${round(stack.top - YEAR_GAP - YEAR_HEIGHT)}px`
    }
    if (!bands) return
    for (const el of all<SVGPathElement>('[data-slot="investment-app-adoption-by-country-chart-band"]')) {
      const i = Number(el.dataset.period)
      el.setAttribute("d", bandPath(frame.stacks[i], frame.stacks[i + 1], Number(el.dataset.series), frame.barWidth))
    }
  }
  // How far the entrance has grown each stack (null without one), so a redraw before it is done keeps the stacks where
  // the entrance has them (it carries on with the new layout).
  const growing = React.useRef<{ t: number }[] | null>(null)
  /** The latest layout with stack i grown `growth[i].t` of the way: each segment grows after the one under it. */
  const grownFrame = (growth: { t: number }[]): Frame => {
    const { layout } = latest.current
    return {
      barWidth: layout.barWidth,
      stacks: layout.stacks.map((stack, i) => {
        const values = layout.amounts[i] ?? []
        const window = 1 - STACK_DELAY * Math.max(0, values.length - 1)
        const t = growth[i]?.t ?? 1
        const grow = values.map((_, s) => outCubic(clamp01((t - s * STACK_DELAY) / window)))
        return { ...stack, ...stackUp(values, layout.scale, grow) }
      }),
    }
  }

  // Entrance, once the card is in view: the tile pops, the legend dots pop in with their names, the bars stack up from
  // the baseline segment by segment (one year after another) with their years riding on top, each band flows across
  // from its left bar once the right one is up, and the values under the bars count up while the pill pops in under
  // the selected year.
  useChartEntrance(root, (timeline) => {
    const growth = latest.current.layout.stacks.map(() => ({ t: 0 }))
    growing.current = growth
    const grow = () => drawFrame(grownFrame(growth), false)
    grow()
    const texts = all('[data-slot="investment-app-adoption-by-country-chart-axis-value"]')
    const counter = { t: 0 }
    const count = () => texts.forEach((el, i) => (el.textContent = format((latest.current.values[i] ?? 0) * counter.t)))
    count()
    // the bands' clips open from the left, the lowest band first
    const clips = all<SVGRectElement>('[data-slot="investment-app-adoption-by-country-chart-band-clip"]')
    const flows = clips.map((rect) => ({ rect, width: Number(rect.getAttribute("width")) || 0, t: { p: 0 } }))
    const flow = () => flows.forEach(({ rect, width, t }) => rect.setAttribute("width", String(round(width * t.p))))
    flow()
    const pillAt = BARS_AT + Math.max(0, active) * BAR_STAGGER + STACK * 0.75
    timeline
      .add(all('[data-slot="chart-icon-tile"]'), { scale: { from: 0.6 }, opacity: { from: 0 }, duration: 700, ease: "outBack(1.8)" }, 0)
      .add(all('[data-slot="chart-legend-dot"]'), { scale: { from: 0 }, duration: 600, ease: "outBack(2.2)", delay: stagger(70) }, 100)
      .add(all('[data-slot="investment-app-adoption-by-country-chart-legend-label"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 500, ease: "outQuad", delay: stagger(70) }, 150)
      .add(all('[data-slot="investment-app-adoption-by-country-chart-year"]'), { opacity: { from: 0 }, duration: 500, ease: "outQuad", delay: stagger(BAR_STAGGER) }, BARS_AT + 150)
      .add(all('[data-slot="investment-app-adoption-by-country-chart-axis-label"]'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(BAR_STAGGER) }, BARS_AT + 250)
      .add(counter, { t: [0, 1], duration: 1500, ease: "outExpo", onUpdate: count }, BARS_AT + 250)
    growth.forEach((state, i) => timeline.add(state, { t: [0, 1], duration: STACK, ease: "linear", onUpdate: grow }, BARS_AT + i * BAR_STAGGER))
    flows.forEach(({ rect, t }) => {
      const at = BARS_AT + (Number(rect.dataset.period) + 1) * BAR_STAGGER + STACK * 0.6 + Number(rect.dataset.series) * FLOW_STAGGER
      timeline.add(t, { p: [0, 1], duration: FLOW, ease: "inOutSine", onUpdate: flow }, at)
    })
    if (pillRef.current) timeline.add(pillRef.current, { scale: { from: 0.7 }, opacity: { from: 0 }, duration: 500, ease: "outBack(1.7)" }, pillAt)
    return () => {
      if (growing.current === growth) growing.current = null
      const { layout, values } = latest.current
      drawFrame({ barWidth: layout.barWidth, stacks: layout.stacks }, false)
      flows.forEach(({ rect, width }) => rect.setAttribute("width", String(width)))
      texts.forEach((el, i) => (el.textContent = format(values[i] ?? 0)))
    }
  })

  // A hidden or shown country, new data or a new width morphs every stack, year and band from what is on screen (the
  // segments of a hidden country fold away, the others close up and grow into the room). A resize redraws them at
  // once, unless it comes during a morph; while the entrance runs, the stacks are redrawn as far as it has grown them.
  const lastShape = React.useRef({ key: shapeKey, width })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastShape.current
    lastShape.current = { key: shapeKey, width }
    if (before.key === shapeKey) return
    const morphing = !!morph.current
    morph.current?.cancel()
    morph.current = null
    const target: Frame = { barWidth, stacks }
    const entrance = growing.current
    if (entrance?.some((stack) => stack.t < 1)) {
      drawFrame(grownFrame(entrance), false)
      return
    }
    if (reduced || (before.width !== width && !morphing)) {
      drawFrame(target)
      return
    }
    const from = shownFrame.current
    const state = { t: 0 }
    drawFrame(lerpFrame(from, target, 0))
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => drawFrame(lerpFrame(from, target, state.t)),
      onComplete: () => {
        morph.current = null
        drawFrame(target)
      },
    })
  }, [shapeKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // A new year (or a new value in the pill) slides and stretches the pill over from where it is. The width tween ends
  // on React's width, so it stays inline (only the transform is released).
  const lastPill = React.useRef({ left: pillLeft, width: pillWidth, n })
  useIsomorphicLayoutEffect(() => {
    const before = lastPill.current
    lastPill.current = { left: pillLeft, width: pillWidth, n }
    const pill = pillRef.current
    if (!pill || reduced || before.n !== n || (before.left === pillLeft && before.width === pillWidth)) return
    animate(pill, {
      translateX: [before.left - pillLeft + utils.get(pill, "translateX", false), 0],
      width: [before.width, pillWidth],
      duration: 550,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [pillLeft, pillWidth, n, reduced])

  // A new year pops its label.
  const lastActive = React.useRef(active)
  useIsomorphicLayoutEffect(() => {
    const before = lastActive.current
    lastActive.current = active
    if (reduced || before === active || active < 0) return
    const year = all('[data-slot="investment-app-adoption-by-country-chart-year"]').find((el) => el.dataset.period === String(active))
    if (year) animate(year, { scale: [0.86, 1], duration: 500, ease: "outBack(2)", onComplete: releaseStyles("transform") })
  }, [active, reduced])

  const select = (next: number) => {
    if (!n) return
    setIndex(Math.min(Math.max(next, 0), n - 1))
  }
  const toggle = (key: string) => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key])
  const onColumnKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const next = { ArrowRight: selected + 1, ArrowDown: selected + 1, ArrowLeft: selected - 1, ArrowUp: selected - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), n - 1)
    setHovered(null)
    select(index)
    root.current?.querySelectorAll<HTMLButtonElement>('[data-slot="investment-app-adoption-by-country-chart-column"]')[index]?.focus()
  }
  const onPlotPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    const y = (event.clientY - box.top) / zoom
    const column = stacks.findIndex((stack) => x >= stack.x - COLUMN_PAD && x <= stack.x + barWidth + COLUMN_PAD)
    setHovered(column >= 0 ? column : null)
    const s = seriesAt(x, y, stacks, barWidth, shown)
    setPointed(s >= 0 ? s : null)
  }
  const describe = (i: number) => {
    const period = data[i]
    const parts = series.flatMap((s, k) => (shown[k] ? [`${s.label} ${format(amounts[i]?.[k] ?? 0)}`] : []))
    return `${period.label}: ${parts.join(", ")}; total ${format(totals[i] ?? 0)}`
  }

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ChartIconTile>{icon}</ChartIconTile>
          <div className="flex min-w-0 flex-col gap-1.5">
            {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
            <p className="typo-heading-01-semibold -my-0.5 truncate py-0.5 text-fg-loud">{title}</p>
            {description && <p className="typo-label-03-medium -my-0.5 truncate py-0.5 text-fg-soft">{description}</p>}
          </div>
        </div>
        <ChartButton size="icon" corner="rounded" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      {/* Figma "Legend": round swatches, Label/03 Medium names 6px after them, 24px apart */}
      <div role="group" aria-label="Countries" className="flex flex-wrap items-center gap-x-6 gap-y-2 py-1">
        {series.map((s, k) => {
          const off = !shown[k]
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={!off}
              data-slot="investment-app-adoption-by-country-chart-legend-item"
              onClick={() => toggle(s.key)}
              onPointerEnter={() => setLegendHover(k)}
              onPointerLeave={() => setLegendHover(null)}
              onFocus={() => setLegendHover(k)}
              onBlur={() => setLegendHover(null)}
              className={cn(
                "group/legend relative flex cursor-pointer items-center gap-1.5 rounded-md outline-none transition-opacity duration-300 before:absolute before:-inset-x-1.5 before:-inset-y-1 focus-visible:ring-2",
                RING,
                highlight !== null && highlight !== k && "opacity-40",
              )}
            >
              <ChartLegendDot className={off ? "bg-surface-subdued [--dot-ring:var(--surface-subdued)]" : colors[colorOf(k)].dot} />
              <span
                data-slot="investment-app-adoption-by-country-chart-legend-label"
                className={cn("typo-label-03-medium hug-w whitespace-nowrap transition-colors duration-200", off ? "text-fg-soft" : "text-fg-normal group-hover/legend:text-fg-loud")}
              >
                {s.label}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-col gap-2">
        <div
          ref={plotRef}
          data-slot="investment-app-adoption-by-country-chart-plot"
          className="relative"
          style={{ height: PLOT_HEIGHT }}
          onPointerMove={onPlotPointerMove}
          onPointerLeave={() => {
            setHovered(null)
            setPointed(null)
          }}
        >
          {/* Figma "Chart Shape": a band per country between two bars, in its 50 step with 2px corners, meeting the
              outer edges of the segments' rings 2px from the bars */}
          <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
            <defs>
              {stacks.slice(1).map((stack, i) =>
                series.map((s, k) => (
                  <clipPath key={`${i}-${s.key}`} id={`${ids}-flow-${i}-${k}`}>
                    <rect
                      data-slot="investment-app-adoption-by-country-chart-band-clip"
                      data-period={i}
                      data-series={k}
                      x={round(stacks[i].x + barWidth)}
                      y={-SEGMENT_GAP}
                      width={round(Math.max(0, stack.x - stacks[i].x - barWidth))}
                      height={PLOT_HEIGHT + 2 * SEGMENT_GAP}
                    />
                  </clipPath>
                )),
              )}
            </defs>
            {stacks.slice(1).map((stack, i) =>
              series.map((s, k) => (
                <path
                  key={`${i}-${s.key}`}
                  data-slot="investment-app-adoption-by-country-chart-band"
                  data-period={i}
                  data-series={k}
                  d={bandPath(stacks[i], stack, k, barWidth)}
                  clipPath={`url(#${ids}-flow-${i}-${k})`}
                  className={cn(
                    "transition-[fill,opacity] duration-300",
                    highlight === k ? colors[colorOf(k)].bandLit : colors[colorOf(k)].band,
                    !shown[k] ? "opacity-0" : highlight !== null && highlight !== k && "opacity-30",
                  )}
                />
              )),
            )}
          </svg>

          {stacks.map((stack, i) =>
            stack.segments.map((segment, k) => (
              <span
                key={`${i}-${series[k]?.key ?? k}`}
                aria-hidden
                data-slot="investment-app-adoption-by-country-chart-segment"
                data-period={i}
                data-series={k}
                className={cn(
                  "pointer-events-none absolute rounded-md transition-opacity duration-300",
                  colors[colorOf(k)].segment,
                  !shown[k] ? "opacity-0" : highlight !== null && highlight !== k && "opacity-30",
                )}
                style={{ left: stack.x, width: barWidth, top: segment.top, height: Math.max(0, segment.bottom - segment.top) }}
              />
            )),
          )}

          {/* Figma "Value": the year over its bar, Label/03 Medium in Text/Soft, the selected one Semibold orange-500 */}
          {stacks.map((stack, i) => (
            <span
              key={`${i}-${data[i].label}`}
              aria-hidden
              data-slot="investment-app-adoption-by-country-chart-year"
              data-period={i}
              className={cn(
                "pointer-events-none absolute flex justify-center py-0.5 whitespace-nowrap transition-colors duration-200",
                i === active ? "typo-label-03-semibold text-primary-orange-500" : "typo-label-03-medium text-fg-soft",
              )}
              style={{ left: stack.x, width: barWidth, top: stack.top - YEAR_GAP - YEAR_HEIGHT }}
            >
              {data[i].label}
            </span>
          ))}

          <div role="group" aria-label={`${title} by year`}>
            {stacks.map((stack, i) => (
              <button
                key={i}
                type="button"
                data-slot="investment-app-adoption-by-country-chart-column"
                aria-label={describe(i)}
                aria-pressed={i === selected}
                tabIndex={i === selected ? 0 : -1}
                onClick={() => select(i)}
                onKeyDown={onColumnKeyDown}
                className="absolute inset-y-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary-orange-500/40"
                style={{ left: stack.x - COLUMN_PAD, width: barWidth + 2 * COLUMN_PAD }}
              />
            ))}
          </div>
        </div>

        {/* under each bar its year's total (or the highlighted country's value), the selected one white on a
            Background/Muted pill */}
        <div aria-hidden className="relative h-[26px]">
          {stacks[active] && (
            <span
              ref={pillRef}
              data-slot="investment-app-adoption-by-country-chart-pill"
              className="absolute inset-y-0 rounded-lg bg-surface-muted"
              style={{ left: pillLeft, width: pillWidth }}
            />
          )}
          {stacks.map((stack, i) => (
            <span key={`${i}-${data[i].label}`} data-slot="investment-app-adoption-by-country-chart-axis-label" className="absolute top-1.5" style={{ left: stack.centre }}>
              <AxisValue value={values[i] ?? 0} format={format} lit={i === active} />
            </span>
          ))}
          {/* the pill's value with its final text, measured to size the pill (the visible one changes width while it counts) */}
          <span ref={sizerRef} className="typo-label-02-semibold hug-w pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap">
            {format(values[active] ?? 0)}
          </span>
        </div>
      </div>
    </ChartCard>
  )
}

export {
  InvestmentAppAdoptionByCountryChart,
  sampleInvestmentAppAdoptionData,
  sampleInvestmentAppAdoptionSeries,
  type InvestmentAppAdoptionByCountryChartProps,
  type InvestmentAppAdoptionColor,
  type InvestmentAppAdoptionPeriod,
  type InvestmentAppAdoptionSeries,
}
