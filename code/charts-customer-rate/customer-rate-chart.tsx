"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ArrowCircleDownIcon, ArrowCircleUpIcon, InfoCircleLineIcon } from "@/components/ui/chart-icons"
import { ChartTickLabel } from "@/components/ui/chart-tick-label"
import { ChartTooltipSeries } from "@/components/ui/chart-tooltip-series"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatPercent, formatTime } from "@/lib/chart-format"
import { alignPolylines, edgeAt, fittedDash, niceTicks, roundCorners, timeTicks, type TimeUnit } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type CustomerRatePoint = {
  /** ms since the epoch */
  time: number
  /** A rate in percent (7.66 → 7.66%). */
  value: number
}

/** One area of the chart, with its legend item. */
type CustomerRateSeries = {
  id: string
  /** Shown in the legend and the tooltip ("Returning"). */
  label: string
  /** Oldest first. */
  points: CustomerRatePoint[]
}

/** One row under the rate. */
type CustomerRateChannel = {
  id: string
  label: string
  /** The channel's rate in percent. */
  value: number
  /** Change in percent: ↑ 4.82% in green, ↓ in red when negative. */
  change: number
}

type CustomerRateChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The big rate, in percent. A new value counts from the previous one. */
  value?: number
  /** Its change in percent, in the badge ("+2.51%" in green, red when negative). */
  change?: number
  channels?: CustomerRateChannel[]
  /** The areas: the first is yellow and in front (Returning), the others grey behind it (First time). */
  series?: CustomerRateSeries[]
  /** The times at the first and last dashed lines. By default the first and last times in `series`. */
  domain?: [number, number]
  /** The y-axis values in percent, lowest first. By default four round values from 0 that hold the areas shown. */
  ticks?: number[]
  /** Ids of the series turned off in the legend. */
  hiddenSeries?: string[]
  defaultHiddenSeries?: string[]
  onHiddenSeriesChange?: (hidden: string[]) => void
  /** Text for a time on the x axis and in the tooltip. Times are read in UTC by default. */
  formatTime?: (time: number, context: "axis" | "tooltip") => string
  /** The button in the header. */
  reportLabel?: string
  onReportClick?: () => void
  /** Called by the ⓘ button next to the title. */
  onInfoClick?: () => void
  locale?: string
}

type Point = { x: number; y: number }

// Figma geometry ("Customer Rate Chart" 1473:76117)
const PLOT_WIDTH = 354
const PLOT_HEIGHT = 200
const LEVEL_TOP = 15 // the highest tick's value sits on the top edge of its 1px grid line (over [15, 16])…
const LEVEL_BOTTOM = PLOT_HEIGHT - 1 // …and the lowest one's on the top edge of the bottom line (over [199, 200])
const INSET = 20 // the outer dashed lines cover [20, 21] and [width - 20, width - 19]; the times run between them
const TICK_COUNT = 4
const CORNER = 2 // Figma's corner radius on the areas' vertices (not where they meet the axis)
const LABEL_SPACING = 60 // a time label for every 60px or more
const MARKER = 12
const TIP_GAP = 12 // between the cursor and the tooltip
const TIP_PADDING_X = 24 // the tooltip's 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const RISE_AT = 450
const RISE_DURATION = 1500
const WAVE = 0.45 // the right end of an area starts rising this far (a share of the rise) after the left end
const RIDE = 400
const MORPH = 650
const GRID_DASH = fittedDash(PLOT_HEIGHT) // 4/4 over 200px: 25 periods, half a dash at each end
// Figma's chart markers (Cash Flow): a 2px inside ring with an angular gradient, starting at 6 o'clock
const MARKER_RING =
  "bg-[conic-gradient(from_180deg,#fafafa_0deg,#fafafa_41.33deg,#e3e3e3_64.88deg,#fafafa_97.81deg,#fafafa_222.22deg,#e3e3e3_254.91deg,#fafafa_285.04deg,#fafafa_360deg)]"
const NONE: string[] = []

// The first series is Primary/Yellow/yellow-500, the others Background/Soft with a 1px outline of the same colour. The
// legend swatches' rings are raw colours in Figma. Markers and the tooltip draw the grey series a step darker
// (Background/Subdued), so they stay visible on the grey area.
const SERIES_STYLES = [
  { area: "fill-primary-yellow-500", stroke: 0, fill: "bg-primary-yellow-500", ring: "#ffc03a", marker: "bg-primary-yellow-500" },
  { area: "fill-surface-soft stroke-surface-soft", stroke: 1, fill: "bg-surface-soft", ring: "#f0f0f0", marker: "bg-surface-subdued" },
]
const seriesStyle = (index: number) => SERIES_STYLES[Math.min(index, SERIES_STYLES.length - 1)]

const HOUR = 3_600_000
const DAY = 24 * HOUR
const SAMPLE_START = Date.UTC(2025, 5, 12, 18) // Thursday 12 June 2025, 6 PM
const SAMPLE_DOMAIN: [number, number] = [SAMPLE_START, SAMPLE_START + 8 * HOUR] // to 2 AM

/** Points from their x on the Figma plot, where 6 PM is at 0 and 2 AM at 313 (the areas start a little before 6 PM). */
const drawn = (points: [number, number][]): CustomerRatePoint[] =>
  points.map(([x, value]) => ({ time: SAMPLE_START + Math.round((x / 313) * 8 * HOUR), value }))

// The Figma areas: x as drawn, rates on the 0–30% axis they produce (see FIGMA-GAPS.md).
const sampleCustomerRateSeries: CustomerRateSeries[] = [
  {
    id: "returning",
    label: "Returning",
    points: drawn([[-16, 0], [1, 2.57], [31, 2.93], [55.5, 14.1], [78, 5.01], [102, 3.51], [126, 10.11], [150, 4.48], [178, 6.68], [202, 1.71], [223, 0]]),
  },
  {
    id: "first-time",
    label: "First time",
    points: drawn([
      [-21, 0], [0.85, 7.66], [21.08, 6.33], [48, 14.59], [66, 18.42], [89.5, 3.83], [106, 11.17], [124, 7.66], [142.5, 12.96], [167.5, 14.59],
      [178.07, 9.33], [194, 5.38], [218, 2.36], [256.5, 0],
    ]),
  },
]

// The channels' rates average the card's 8.73%.
const sampleCustomerRateChannels: CustomerRateChannel[] = [
  { id: "online", label: "Online store", value: 10.24, change: 4.82 },
  { id: "facebook", label: "Facebook", value: 6.37, change: 2.64 },
  { id: "offline", label: "Offline store", value: 9.58, change: -1.64 },
]

const round = (n: number) => Math.round(n * 1000) / 1000

/** An area: its rounded top edge, closed along the axis (sharp where the edge meets it, as in Figma). */
function areaShape(points: Point[]) {
  const edge = roundCorners(points, CORNER)
  if (!points.length) return { ...edge, area: "" }
  const first = points[0]
  const last = points[points.length - 1]
  return { ...edge, area: `${edge.d} L ${round(last.x)} ${LEVEL_BOTTOM} L ${round(first.x)} ${LEVEL_BOTTOM} Z` }
}

/** An area mid-rise: each vertex rises from the axis in turn, left to right (`t` from 0 to 1). */
function rising(points: Point[], t: number) {
  if (!points.length) return points
  const left = points[0].x
  const span = points[points.length - 1].x - left || 1
  return points.map((p) => {
    const local = Math.min(1, Math.max(0, (t - ((p.x - left) / span) * WAVE) / (1 - WAVE)))
    return { x: p.x, y: LEVEL_BOTTOM + (p.y - LEVEL_BOTTOM) * (1 - (1 - local) ** 3) }
  })
}

/** A series' value at a time, linear between its points (undefined outside them). */
function valueAtTime(points: CustomerRatePoint[], time: number) {
  const last = points.length - 1
  if (last < 0 || time < points[0].time || time > points[last].time) return undefined
  for (let i = 1; i <= last; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (time <= b.time) return b.time === a.time ? b.value : a.value + ((b.value - a.value) * (time - a.time)) / (b.time - a.time)
  }
  return points[last].value
}

function extent(series: CustomerRateSeries[]): [number, number] {
  const times = series.flatMap((s) => s.points.map((p) => p.time))
  return times.length ? [Math.min(...times), Math.max(...times)] : [0, 0]
}

/**
 * Where everything sits at a plot width. Times run from the first dashed line's inner edge (x 21) to the last one's
 * (width - 20), and the dashed lines sit on the round times of that window: Figma draws them over [x, x + 1], half a
 * pixel outward of the data. A rate's level is the top edge of a grid line at that rate (the lowest grid line covers
 * [199, 200], the highest [15, 16]), and the areas' edges run along the levels, so an area rests on the axis. The
 * scrubber stops at every point of the areas shown.
 */
function layoutChart(series: CustomerRateSeries[], hidden: string[], start: number, end: number, ticksProp: number[] | undefined, width: number) {
  const shown = series.filter((s) => !hidden.includes(s.id))
  const values = (shown.length ? shown : series).flatMap((s) => s.points.map((p) => p.value))
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const ticks = ticksProp?.length ? [...ticksProp].sort((a, b) => a - b) : niceTicks(low, high > low ? high : low + 1, TICK_COUNT)
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const level = (value: number) => (hi > lo ? LEVEL_BOTTOM - ((value - lo) / (hi - lo)) * (LEVEL_BOTTOM - LEVEL_TOP) : (LEVEL_TOP + LEVEL_BOTTOM) / 2)
  const span = end - start
  const fraction = (time: number) => (span > 0 ? (time - start) / span : 0.5)
  const x = (time: number) => INSET + 1 + fraction(time) * (width - 2 * INSET - 1)
  const areas = series.map((s) => s.points.map((p) => ({ x: x(p.time), y: level(p.value) })))
  const { ticks: times, unit } = span > 0 ? timeTicks(start, end, Math.max(2, Math.floor((width - 2 * INSET) / LABEL_SPACING))) : { ticks: [start], unit: "hour" as TimeUnit }
  const stops = [...new Set(shown.flatMap((s) => s.points.map((p) => p.time)))].filter((time) => time >= start && time <= end).sort((a, b) => a - b)
  return {
    ticks,
    level,
    x,
    areas,
    times: times.map((time) => ({ time, x: INSET + 0.5 + fraction(time) * (width - 2 * INSET) })),
    unit,
    span,
    stops,
  }
}

/**
 * Keitoto's 14px legend swatch: the colour under a white inside stroke fading from 24% at the top, a 1.17px ring, a soft
 * drop shadow and a faint inner shadow along the bottom.
 */
function LegendSwatch({ ring, className }: { ring: string; className?: string }) {
  return (
    <span
      aria-hidden
      data-slot="customer-rate-chart-swatch"
      className={cn("relative size-3.5 shrink-0 overflow-hidden rounded-[4.667px]", className)}
      // Figma paints later effects on top; CSS paints the first shadow on top
      style={{ boxShadow: `0 7.2px 14.4px -3.6px rgb(38 45 58 / 0.2), 0 0 0 1.167px ${ring}, inset 0 -3.6px 7.2px -3.6px rgb(0 0 0 / 0.05)` }}
    >
      <span className="absolute inset-0 rounded-[inherit] border-[1.167px] border-transparent [background:linear-gradient(rgb(255_255_255/0.24),rgb(255_255_255/0))_border-box] [mask:linear-gradient(#000_0_0)_padding-box_exclude,linear-gradient(#000_0_0)]" />
    </span>
  )
}

function ChannelRow({ channel, rate, locale }: { channel: CustomerRateChannel; rate: (n: number) => string; locale: string }) {
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const percent = React.useCallback((n: number) => formatPercent(Math.abs(n), { locale }), [locale])
  useCountUp(valueRef, channel.value, rate)
  useCountUp(changeRef, channel.change, percent)
  const down = channel.change < 0
  const Arrow = down ? ArrowCircleDownIcon : ArrowCircleUpIcon
  return (
    <div data-slot="customer-rate-chart-row" className="col-span-full grid grid-cols-subgrid items-center py-1">
      {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
      <p className="typo-label-03-medium -my-0.5 truncate py-0.5 text-fg-loud">{channel.label}</p>
      <p ref={valueRef} data-slot="customer-rate-chart-row-value" className="typo-label-03-semibold whitespace-nowrap text-fg-normal">
        {rate(channel.value)}
      </p>
      <span className={cn("flex items-center gap-1", down ? "text-error-500" : "text-primary-green-500")}>
        <Arrow data-slot="customer-rate-chart-arrow" className="size-3.5 shrink-0" />
        <span ref={changeRef} data-slot="customer-rate-chart-row-change" className="typo-label-02-medium hug-w whitespace-nowrap">
          {percent(channel.change)}
        </span>
      </span>
    </div>
  )
}

/** A 12px marker: the area's colour inside a 2px light ring (Figma's angular gradient) with two soft drop shadows. */
function Marker({ index, x, y, className }: { index: number; x: number; y: number; className?: string }) {
  return (
    <span
      aria-hidden
      data-slot="customer-rate-chart-marker"
      data-index={index}
      data-y={y}
      className="pointer-events-none absolute"
      style={{ left: x - MARKER / 2, top: y - MARKER / 2, width: MARKER, height: MARKER }}
    >
      <span className={cn("flex size-full rounded-full p-0.5 shadow-[0_1px_4px_rgb(0_0_0/0.06),0_2px_8px_rgb(0_0_0/0.12)]", MARKER_RING)}>
        <span className={cn("size-full rounded-full", className)} />
      </span>
    </span>
  )
}

/**
 * "Customer Rate Chart" from the Keitoto library: the customer rate with its change in a badge, a row per sales channel
 * with its own rate and change, and the rate of returning and first-time customers over the evening as a yellow area in
 * front of a grey one. Hover (or drag on touch) scrubs through the points with a dashed cursor, a marker on each area
 * and a tooltip; the legend turns areas on and off. Animated with anime.js: the rate and the rows count up, the grid
 * draws in and both areas rise from the axis in a wave, left to right, when the card scrolls into view; the markers ride
 * along the areas between points, and turning an area off rescales the axis, morphing the other one while the labels
 * count to their new values.
 */
function CustomerRateChart({
  title = "Customer rate",
  value = 8.73,
  change = 2.51,
  channels = sampleCustomerRateChannels,
  series: seriesProp,
  domain: domainProp,
  ticks: ticksProp,
  hiddenSeries: hiddenProp,
  defaultHiddenSeries,
  onHiddenSeriesChange,
  formatTime: formatTimeProp,
  reportLabel = "View Report",
  onReportClick,
  onInfoClick,
  locale = "en-US",
  className,
  ...props
}: CustomerRateChartProps) {
  const series = seriesProp ?? sampleCustomerRateSeries
  // the sample comes with its window (6 PM to 2 AM); other data spans its own times unless `domain` says otherwise
  const [start, end] = domainProp ?? (seriesProp ? extent(seriesProp) : SAMPLE_DOMAIN)
  const [hidden, setHidden] = useControllableState({ value: hiddenProp, defaultValue: defaultHiddenSeries ?? NONE, onChange: onHiddenSeriesChange })
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const chart = React.useMemo(() => layoutChart(series, hidden, start, end, ticksProp, width), [series, hidden, start, end, ticksProp, width])
  const shapes = React.useMemo(() => chart.areas.map((area) => areaShape(area)), [chart])
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const geometryKey = chart.areas.map((area) => area.map((p) => `${round(p.x)},${round(p.y)}`).join(" ")).join("|")
  const stops = chart.stops

  const rate = React.useCallback((n: number) => formatPercent(n, { locale }), [locale])
  const axisRate = React.useCallback((n: number) => formatPercent(n, { locale, maximumFractionDigits: 1 }), [locale])
  const signedPercent = React.useCallback((n: number) => formatPercent(n, { locale, signDisplay: "exceptZero" }), [locale])
  const timeText = (time: number, context: "axis" | "tooltip") => {
    if (formatTimeProp) return formatTimeProp(time, context)
    if (context === "tooltip")
      return formatTime(time, chart.span <= 2 * DAY ? { hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, locale)
    if (chart.unit === "hour") return formatTime(time, { hour: "numeric" }, locale)
    if (chart.unit === "day") return formatTime(time, { month: "short", day: "numeric" }, locale)
    if (chart.unit === "month") return formatTime(time, { month: "short" }, locale)
    return formatTime(time, { year: "numeric" }, locale)
  }

  // The hovered stop; it stays put while the cursor fades out.
  const [hover, setHover] = React.useState<{ index: number; on: boolean } | null>(null)
  const stopIndex = hover && stops.length ? Math.min(hover.index, stops.length - 1) : -1
  const on = !!hover?.on && stopIndex >= 0
  const time = stopIndex >= 0 ? stops[stopIndex] : undefined
  const cursorX = time !== undefined ? chart.x(time) : 0
  const readings =
    time === undefined
      ? []
      : series.flatMap((s, i) => {
          const reading = hidden.includes(s.id) ? undefined : valueAtTime(s.points, time)
          if (reading === undefined) return []
          return [{ id: s.id, label: s.label, index: i, value: reading, y: edgeAt(shapes[i].pieces, cursorX) ?? chart.level(reading) }]
        })
  const tooltip =
    time !== undefined && readings.length
      ? { time: timeText(time, "tooltip"), rows: readings.map((r) => ({ id: r.id, label: r.label, value: r.value, swatch: seriesStyle(r.index).marker })) }
      : undefined

  // The tooltip sits right of the cursor, or left of it when it would run past the plot, centred on the highest marker.
  // Its size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 120, height: 66 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const flipped = cursorX + TIP_GAP + tipWidth > width
  const tipAnchor = flipped ? cursorX - TIP_GAP : cursorX + TIP_GAP
  const highest = readings.length ? Math.min(...readings.map((r) => r.y)) : PLOT_HEIGHT / 2
  const tipTop = Math.round(Math.min(Math.max(highest - tipHeight / 2, 0), Math.max(0, PLOT_HEIGHT - tipHeight)))
  // the cursor is drawn on whole pixels, like a grid line
  const cursorLine = Math.round(cursorX - 0.5) + 0.5

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const cursorRef = React.useRef<SVGGElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  // what the entrance's callbacks need at play time (the card may be resized or get new data before it is in view)
  const latest = React.useRef({ value, change, channels, rate, signedPercent, shapes, areas: chart.areas })
  useIsomorphicLayoutEffect(() => {
    latest.current = { value, change, channels, rate, signedPercent, shapes, areas: chart.areas }
  })

  // New numbers count from the previous ones.
  useCountUp(valueRef, value, rate, { duration: 900 })
  useCountUp(changeRef, change, signedPercent, { duration: 900 })

  // Entrance, once the card is in view: the rate and the rows count up while the rows rise in and their arrows pop,
  // the grid lines draw across and down, the labels fade in, then the grey area and the yellow one rise from the axis
  // in a wave, left to right; the legend comes in last.
  useChartEntrance(root, (timeline) => {
    const valueEl = valueRef.current
    const values = all('[data-slot="customer-rate-chart-row-value"]')
    const changes = all('[data-slot="customer-rate-chart-row-change"]')
    const areas = all('[data-slot="customer-rate-chart-area"]')
    const counter = { total: 0, rows: 0 }
    const count = () => {
      const { value, channels, rate } = latest.current
      if (valueEl) valueEl.textContent = rate(counter.total * value)
      values.forEach((el, i) => {
        if (channels[i]) el.textContent = rate(counter.rows * channels[i].value)
      })
      changes.forEach((el, i) => {
        if (channels[i]) el.textContent = formatPercent(Math.abs(counter.rows * channels[i].change), { locale })
      })
    }
    count()
    timeline
      .add(counter, { total: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 0)
      .add(counter, { rows: [0, 1], duration: 1200, ease: "outExpo", onUpdate: count }, 200)
      .add(all('[data-slot="customer-rate-chart-badge"]'), { opacity: { from: 0 }, scale: { from: 0.8 }, duration: 600, ease: "outBack(1.7)" }, 300)
      .add(all('[data-slot="customer-rate-chart-row"]'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 700, ease: "outExpo", delay: stagger(90) }, 150)
      .add(all('[data-slot="customer-rate-chart-arrow"]'), { scale: { from: 0 }, duration: 500, ease: "outBack(2.2)", delay: stagger(90) }, 350)
      .add(all('[data-slot="customer-rate-chart-grid-row"]'), { scaleX: { from: 0 }, duration: 900, ease: "outExpo", delay: stagger(60, { from: "last" }) }, 200)
      .add(all('[data-slot="customer-rate-chart-grid-column"]'), { y2: { from: 0 }, duration: 800, ease: "outQuad", delay: stagger(45) }, 250)
      .add(all('[data-slot="chart-tick-label"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 300)
      .add(all('[data-slot="customer-rate-chart-time"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(50) }, 350)
    // the areas are in the DOM back to front: the grey one rises first. Each starts flat on the axis (the timeline's
    // first frame mutes callbacks, so it is drawn here).
    areas.forEach((el, k) => {
      const i = Number(el.dataset.index)
      const state = { t: 0 }
      const paint = () => {
        const area = latest.current.areas[i]
        if (area) el.setAttribute("d", areaShape(rising(area, state.t)).area)
      }
      paint()
      timeline.add(state, { t: [0, 1], duration: RISE_DURATION, ease: "linear", onUpdate: paint }, RISE_AT + k * 160)
    })
    timeline.add(all('[data-slot="customer-rate-chart-legend-item"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(80) }, 900)
    return () => {
      const { value, change, channels, rate, signedPercent, shapes } = latest.current
      for (const el of areas) {
        const shape = shapes[Number(el.dataset.index)]
        if (shape) el.setAttribute("d", shape.area)
      }
      if (valueEl) valueEl.textContent = rate(value)
      if (changeRef.current) changeRef.current.textContent = signedPercent(change)
      values.forEach((el, i) => {
        if (channels[i]) el.textContent = rate(channels[i].value)
      })
      changes.forEach((el, i) => {
        if (channels[i]) el.textContent = formatPercent(Math.abs(channels[i].change), { locale })
      })
    }
  })

  // New data, or an area turned on or off (which rescales the axis), morphs the areas from what is on screen; both
  // versions of an edge are resampled on the same x positions when their points differ.
  const drawnAreas = React.useRef(chart.areas)
  const morph = React.useRef<JSAnimation | null>(null)
  const lastGeometry = React.useRef({ key: geometryKey, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastGeometry.current
    lastGeometry.current = { key: geometryKey, width }
    const target = chart.areas
    if (before.key === geometryKey) return
    morph.current?.cancel()
    const paths = all('[data-slot="customer-rate-chart-area"]')
    const finish = () => {
      drawnAreas.current = target
      for (const path of paths) {
        const area = target[Number(path.dataset.index)]
        if (area) path.setAttribute("d", areaShape(area).area)
      }
    }
    if (reduced || before.width !== width) {
      finish()
      return
    }
    const pairs = target.map((area, i) => {
      const from = drawnAreas.current[i]
      if (!from?.length || !area.length) return null
      if (from.length === area.length && from.every((p, k) => Math.abs(p.x - area[k].x) < 1e-6)) return { xs: area.map((p) => p.x), from: from.map((p) => p.y), to: area.map((p) => p.y) }
      return alignPolylines(from, area)
    })
    const state = { t: 0 }
    const frame = () => {
      const areas = target.map((area, i) => {
        const pair = pairs[i]
        return pair ? pair.xs.map((x, k) => ({ x, y: pair.from[k] + (pair.to[k] - pair.from[k]) * state.t })) : area
      })
      drawnAreas.current = areas
      for (const path of paths) {
        const area = areas[Number(path.dataset.index)]
        if (area) path.setAttribute("d", areaShape(area).area)
      }
    }
    frame()
    morph.current = animate(state, { t: 1, duration: MORPH, ease: "outExpo", onUpdate: frame, onComplete: finish })
  }, [geometryKey, width, reduced])

  // Hover: the cursor and the markers ride along the areas to the new point (the markers follow the edges as drawn,
  // not a straight path), the tooltip glides over, or pops in again when it changes sides.
  const drawnX = React.useRef(cursorX)
  const ride = React.useRef<JSAnimation | null>(null)
  const lastHover = React.useRef({ on, cursorX, tipAnchor, tipTop, flipped, key: geometryKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastHover.current
    lastHover.current = { on, cursorX, tipAnchor, tipTop, flipped, key: geometryKey }
    const cursor = cursorRef.current
    const tip = tipRef.current
    const markers = all('[data-slot="customer-rate-chart-marker"]')
    const settle = () => {
      drawnX.current = cursorX
      cursor?.style.removeProperty("transform")
      for (const marker of markers) marker.style.removeProperty("transform")
    }
    if (!on || !before.on || reduced || before.key !== geometryKey) {
      ride.current?.cancel()
      settle()
      if (on && !before.on && !reduced)
        animate(
          markers.map((marker) => marker.firstElementChild).filter((el): el is Element => !!el),
          { scale: [0.4, 1], duration: 350, ease: "outBack(2)", onComplete: releaseStyles("transform") },
        )
      return
    }
    if (tip && (before.tipAnchor !== tipAnchor || before.tipTop !== tipTop || before.flipped !== flipped)) {
      if (before.flipped !== flipped) animate(tip, { opacity: [0, 1], scale: [0.94, 1], duration: 250, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      else
        animate(tip, {
          translateX: [before.tipAnchor - tipAnchor + utils.get(tip, "translateX", false), 0],
          translateY: [before.tipTop - tipTop + utils.get(tip, "translateY", false), 0],
          duration: RIDE,
          ease: "outExpo",
          onComplete: releaseStyles("transform"),
        })
    }
    const from = drawnX.current
    if (from === cursorX) return
    const state = { x: from }
    const paint = () => {
      drawnX.current = state.x
      const dx = state.x - cursorX
      if (cursor) cursor.style.transform = `translateX(${dx}px)`
      for (const marker of markers) {
        const y = edgeAt(latest.current.shapes[Number(marker.dataset.index)]?.pieces ?? [], state.x)
        marker.style.transform = `translate(${dx}px, ${y === undefined ? 0 : y - Number(marker.dataset.y)}px)`
      }
    }
    ride.current?.cancel()
    paint()
    ride.current = animate(state, { x: cursorX, duration: RIDE, ease: "outExpo", onUpdate: paint, onComplete: settle })
  }, [on, cursorX, tipAnchor, tipTop, flipped, geometryKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
      ride.current?.cancel()
    },
    [],
  )

  const toggle = (id: string) => setHidden(hidden.includes(id) ? hidden.filter((other) => other !== id) : [...hidden, id])
  const stopAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    let best = 0
    for (let i = 1; i < stops.length; i++) if (Math.abs(chart.x(stops[i]) - x) < Math.abs(chart.x(stops[best]) - x)) best = i
    return best
  }
  const onPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (stops.length) setHover({ index: stopAt(event), on: true })
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const last = stops.length - 1
    if (last < 0) return
    if (event.key === "Escape") {
      setHover((h) => h && { ...h, on: false })
      return
    }
    const at = stopIndex >= 0 && on ? stopIndex : last
    const page = Math.max(1, Math.round(last / 10))
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + page, PageDown: at - page, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setHover({ index: Math.min(Math.max(next, 0), last), on: true })
  }

  const up = change >= 0
  const slider = stops.length ? (stopIndex >= 0 ? stopIndex : stops.length - 1) : -1
  const valueText =
    slider >= 0
      ? `${timeText(stops[slider], "tooltip")}: ${series
          .filter((s) => !hidden.includes(s.id))
          .flatMap((s) => {
            const reading = valueAtTime(s.points, stops[slider])
            return reading === undefined ? [] : [`${s.label} ${rate(reading)}`]
          })
          .join(", ")}`
      : undefined

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-7 p-6", className)} {...props}>
      <div className="flex items-center gap-20">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex min-w-0 items-center gap-1">
            <p className="typo-label-03-medium hug-w -my-0.5 truncate py-0.5 text-fg-normal">{title}</p>
            <button
              type="button"
              aria-label={`About ${title.toLowerCase()}`}
              onClick={onInfoClick}
              className="relative size-4 shrink-0 cursor-pointer rounded-full text-icon-soft outline-none transition-colors duration-200 before:absolute before:-inset-2 hover:text-icon-normal focus-visible:ring-2 focus-visible:ring-primary-yellow-500/60"
            >
              <InfoCircleLineIcon />
            </button>
          </div>
          <div className="flex items-end gap-2">
            <p ref={valueRef} className="typo-heading-04-semibold hug-w shrink-0 whitespace-nowrap text-fg-loud">
              {rate(value)}
            </p>
            <span data-slot="customer-rate-chart-badge" className={cn("flex shrink-0 rounded-full px-2 py-1", up ? "bg-primary-green-50" : "bg-error-50")}>
              <span ref={changeRef} className={cn("typo-label-01-medium hug-w whitespace-nowrap", up ? "text-primary-green-500" : "text-error-500")}>
                {signedPercent(change)}
              </span>
            </span>
          </div>
        </div>
        <ChartButton corner="rounded" onClick={onReportClick} className="text-fg-normal focus-visible:ring-primary-yellow-500/60">
          {reportLabel}
        </ChartButton>
      </div>

      {channels.length > 0 && (
        // one grid, so the rates and the changes line up (Figma: the values in an 88px column, the changes at least 59px)
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(88px,max-content)_minmax(59px,max-content)] gap-x-6 gap-y-3">
          {channels.map((channel) => (
            <ChannelRow key={channel.id} channel={channel} rate={rate} locale={locale} />
          ))}
        </div>
      )}

      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          {/* Figma "Y Axis Labels": 34px wide, from 8px down to the bottom, spread evenly. A longer label runs into the gap,
              so the plot never moves. */}
          <div aria-hidden className="flex w-[34px] shrink-0 flex-col justify-between self-stretch pt-2">
            {[...chart.ticks].reverse().map((tick, i) => (
              <ChartTickLabel key={i} value={tick} format={axisRate} duration={MORPH} />
            ))}
          </div>

          <div ref={plotRef} data-slot="customer-rate-chart-plot" className="relative min-w-0 flex-1" style={{ height: PLOT_HEIGHT }}>
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
              {/* Figma "Grid Line": 1px Border/Soft over [y - 1, y] at each tick */}
              {chart.ticks.map((tick, i) => {
                const y = chart.level(tick) + 0.5
                return <line key={i} data-slot="customer-rate-chart-grid-row" x1={0} x2={width} y1={y} y2={y} className="origin-left stroke-border-soft [transform-box:fill-box]" />
              })}
              {/* and dashed 4/4 over [x, x + 1] at each round time; the cursor takes the place of one it sits on */}
              {chart.times.map((tick) => (
                <line
                  key={tick.time}
                  data-slot="customer-rate-chart-grid-column"
                  x1={tick.x}
                  x2={tick.x}
                  y1={0}
                  y2={PLOT_HEIGHT}
                  className={cn("stroke-border-soft transition-opacity duration-200 motion-reduce:transition-none", on && Math.abs(tick.x - cursorLine) < 1 && "opacity-0")}
                  {...GRID_DASH}
                />
              ))}
              {/* back to front: the grey area, then the yellow one */}
              {series
                .map((s, i) => ({ s, i }))
                .reverse()
                .map(({ s, i }) => (
                  <path
                    key={s.id}
                    data-slot="customer-rate-chart-area"
                    data-index={i}
                    d={shapes[i].area}
                    strokeWidth={seriesStyle(i).stroke || undefined}
                    className={cn(seriesStyle(i).area, "transition-opacity duration-300 motion-reduce:transition-none", hidden.includes(s.id) && "opacity-0")}
                  />
                ))}
              {stopIndex >= 0 && (
                // Text/Soft: a yellow cursor would disappear on the yellow area
                <g ref={cursorRef} className={cn("transition-opacity duration-200 motion-reduce:transition-none", !on && "opacity-0")}>
                  <line x1={cursorLine} x2={cursorLine} y1={0} y2={PLOT_HEIGHT} className="stroke-fg-soft" {...GRID_DASH} />
                </g>
              )}
            </svg>

            {stopIndex >= 0 && (
              <div className={cn("transition-opacity duration-200 motion-reduce:transition-none", !on && "opacity-0")}>
                {readings.map((reading) => (
                  <Marker key={reading.id} index={reading.index} x={cursorX} y={reading.y} className={seriesStyle(reading.index).marker} />
                ))}
              </div>
            )}

            <div
              role="slider"
              tabIndex={stops.length ? 0 : -1}
              aria-label={`${title} by time`}
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, stops.length - 1)}
              aria-valuenow={Math.max(0, slider)}
              aria-valuetext={valueText}
              data-slot="customer-rate-chart-scrubber"
              onPointerMove={onPointer}
              onPointerDown={onPointer}
              // a touch reading stays after the finger lifts, until the slider loses focus
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") setHover((h) => h && { ...h, on: false })
              }}
              onFocus={() => setHover((h) => (h?.on ? h : { index: Math.max(0, stops.length - 1), on: stops.length > 0 }))}
              onBlur={() => setHover((h) => h && { ...h, on: false })}
              onKeyDown={onKeyDown}
              className="absolute inset-0 cursor-pointer touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-yellow-500/60"
            />

            {tooltip && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="customer-rate-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 flex flex-col items-start gap-2 rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap transition-opacity duration-200 motion-reduce:transition-none",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                  flipped && "-translate-x-full",
                  !on && "opacity-0",
                )}
                style={{ left: tipAnchor, top: tipTop }}
              >
                <ChartTooltipSeries title={tooltip.time} rows={tooltip.rows} format={rate} counting duration={RIDE} />
              </div>
            )}
            {/* the same content with its final text, measured to place the tooltip (the visible numbers change width while they count) */}
            {tooltip && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <ChartTooltipSeries title={tooltip.time} rows={tooltip.rows} format={rate} duration={RIDE} />
              </span>
            )}
          </div>
        </div>

        {/* Figma lays the times out in even columns; they are centred under their dashed lines here (see FIGMA-GAPS.md) */}
        <div aria-hidden className="flex gap-3">
          <span className="w-[34px] shrink-0" />
          <div className="relative h-3.5 min-w-0 flex-1">
            {chart.times.map((tick) => (
              <span key={tick.time} data-slot="customer-rate-chart-time" className="absolute top-0" style={{ left: tick.x }}>
                <span className="typo-label-02-regular block -translate-x-1/2 whitespace-nowrap text-fg-soft">{timeText(tick.time, "axis")}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {series.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {series.map((s, i) => {
            const off = hidden.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                data-slot="customer-rate-chart-legend-item"
                aria-pressed={!off}
                onClick={() => toggle(s.id)}
                className="cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary-yellow-500/60"
              >
                <span data-off={off || undefined} className="flex items-center gap-1.5 transition-opacity duration-200 data-off:opacity-40">
                  <LegendSwatch ring={seriesStyle(i).ring} className={seriesStyle(i).fill} />
                  <span className="typo-label-02-medium hug-w whitespace-nowrap text-fg-normal">{s.label}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </ChartCard>
  )
}

export {
  CustomerRateChart,
  sampleCustomerRateChannels,
  sampleCustomerRateSeries,
  type CustomerRateChannel,
  type CustomerRateChartProps,
  type CustomerRatePoint,
  type CustomerRateSeries,
}
