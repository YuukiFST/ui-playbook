"use client"

import { animate, createTimeline, stagger, svg, utils, type Timeline } from "animejs"
import * as React from "react"

import { ChartCard } from "@/components/ui/chart-card"
import { BarChartIcon, CoinsStackedIcon, LineChartUpCircleIcon, LineChartUpIcon, PieChartSegmentsIcon } from "@/components/ui/chart-icons"
import { ChartMarker } from "@/components/ui/chart-marker"
import { ChartSegmentedControl } from "@/components/ui/chart-segmented-control"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatDay, formatNumber, formatPercent, wholePercents } from "@/lib/chart-format"
import { fittedDash, seededRandom, smoothPath } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

/** A class's bars: the lighter steps of blue as drawn, and three more hues. */
type OptionsPortfolioColor = "blue-light" | "blue-medium" | "blue" | "purple" | "green" | "orange"

/** An asset class of the portfolio: a run of the row's bars, labelled with its name and share. */
type OptionsPortfolioClass = {
  key: string
  label: string
  /** The amount held, in the card's currency; its share of the portfolio sets how many bars it gets (below zero counts as 0). */
  value: number
  color?: OptionsPortfolioColor
}

/** The portfolio's value on a day. */
type OptionsPortfolioPoint = {
  /** The day, as an ISO date ("2025-06-30"). */
  date: string
  value: number
}

/** The two views of the segmented control: the allocation (bars) and the performance (a line). */
type OptionsPortfolioView = "allocation" | "performance"

type OptionsPortfolioChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The portfolio's value under the title; the sum of the classes by default. */
  total?: number
  /** The asset classes, left to right; each takes a share of the row's bars as large as its share of the portfolio. */
  classes?: OptionsPortfolioClass[]
  /** The portfolio's value over time, oldest first: the performance view, and the total return from the first to the last. */
  history?: OptionsPortfolioPoint[]
  /** The key of the class that is the cash balance ("cash"). */
  cashKey?: string
  /** The first stat; the cash class's amount by default. */
  cashBalance?: number
  /** The second stat, in percent; the change over `history` by default. */
  totalReturn?: number
  /** The third stat: how many assets the portfolio holds. */
  assets?: number
  cashBalanceLabel?: string
  totalReturnLabel?: string
  assetsLabel?: string
  view?: OptionsPortfolioView
  defaultView?: OptionsPortfolioView
  onViewChange?: (view: OptionsPortfolioView) => void
  /** The highlighted class (an index into `classes`), its amount shown by its share; null for none. */
  index?: number | null
  defaultIndex?: number | null
  onIndexChange?: (index: number | null, assetClass: OptionsPortfolioClass | null) => void
  /** A day in the performance view's tooltip ("Jun 30, 2025" by default). */
  formatDate?: (date: string) => string
  locale?: string
  currency?: string
}

type Bar = { x: number; group: number; first: boolean }
type Group = { start: number; count: number; share: number; label: number; room: number }

// Figma geometry ("Options Portfolio Chart" 1473:77477)
const ROW_WIDTH = 600
const ROW_HEIGHT = 168
const SHORT_TOP = 48 // a class's first bar runs the row's height, the others start 48px down, under its label
const BAR = 3
const BAR_GAP = 4.25 // at least, between two bars (Figma: 83 bars across 600px, 4.28px apart)
const LABEL_INSET = 11 // a class's label starts 11px right of its first bar (at a whole pixel)
const LINE_TOP = 64 // the performance line keeps under the label…
const LINE_BOTTOM = 160 // …and 8px over the row's bottom
const TIP_GAP = 12 // between the marker and the tooltip
const TIP_PADDING_X = 24 // the tooltip's 8px left and 16px right padding
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const GROW_AT = 300
const BAR_STAGGER = 9
const GROW = 900
const DRAW = 1100
const RING = "focus-visible:ring-primary-blue-500/40" // the card's focus rings are blue, like its bars
const SEGMENT_RING = "[&_[data-slot=chart-segmented-control-item]]:focus-visible:ring-primary-blue-500/40"

// Each colour: the bar's fill and its 1px ring. Figma lightens every fill with a white inner shadow (24%, spread 1,
// blur 3–4), which on a 3px bar comes out as 19% white throughout (measured).
const COLORS: Record<OptionsPortfolioColor, { fill: string; ring: string }> = {
  "blue-light": { fill: "fill-[color-mix(in_srgb,var(--primary-blue-50),#fff_19%)]", ring: "fill-primary-blue-100" },
  "blue-medium": { fill: "fill-[color-mix(in_srgb,var(--primary-blue-300),#fff_19%)]", ring: "fill-primary-blue-300" },
  blue: { fill: "fill-[color-mix(in_srgb,var(--primary-blue-500),#fff_19%)]", ring: "fill-primary-blue-500" },
  purple: { fill: "fill-[color-mix(in_srgb,var(--primary-purple-500),#fff_19%)]", ring: "fill-primary-purple-500" },
  green: { fill: "fill-[color-mix(in_srgb,var(--primary-green-500),#fff_19%)]", ring: "fill-primary-green-500" },
  orange: { fill: "fill-[color-mix(in_srgb,var(--primary-orange-500),#fff_19%)]", ring: "fill-primary-orange-500" },
}
const PALETTE: OptionsPortfolioColor[] = ["blue-light", "blue-medium", "blue", "purple", "green", "orange"]

// The stats' tiles (Figma "Icon Container"): the fill and its 1px inside stroke.
const TILES = {
  purple: "bg-primary-purple-500 [--tile-stroke:var(--primary-purple-600)]",
  blue: "bg-primary-blue-500 [--tile-stroke:var(--primary-blue-600)]",
  green: "bg-primary-green-500 [--tile-stroke:var(--primary-green-500)]",
} as const

// The Figma row: 83 bars, 35 for cash and equivalents, 26 for equities and 22 for fixed income. The sample splits the
// $24,835.58 portfolio in that proportion, so the labels read 42%, 31% and 27% (Figma writes 50%, 28% and 22%).
const sampleOptionsPortfolioClasses: OptionsPortfolioClass[] = [
  { key: "cash", label: "Cash & equivalents", value: 10472.95, color: "blue-light" },
  { key: "equities", label: "Equities", value: 7779.7, color: "blue-medium" },
  { key: "fixed-income", label: "Fixed income", value: 6582.93, color: "blue" },
]

const DAY = 86_400_000
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10)

/**
 * A year of weekly values (seeded, so the line is the same on every render) that rises from $23,460.78 to the sample's
 * $24,835.58: a 5.86% total return, Figma's.
 */
function sampleHistory(): OptionsPortfolioPoint[] {
  const random = seededRandom(586)
  const weeks = 52
  const start = Date.UTC(2024, 6, 1)
  const first = 23460.78
  const last = 24835.58
  let walk = 0
  const steps = Array.from({ length: weeks + 1 }, (_, i) => (i ? (walk += (random() - 0.5) * 2) : 0))
  return steps.map((step, i) => {
    const t = i / weeks
    // a random walk pinned to both ends (a bridge), on a gentle rise
    const bridge = step - steps[weeks] * t
    return { date: isoDay(start + i * 7 * DAY), value: Math.round((first + (last - first) * t + bridge * 95) * 100) / 100 }
  })
}
const sampleOptionsPortfolioHistory = sampleHistory()

const round = (n: number) => Math.round(n * 1000) / 1000

/** How many of `n` bars each class gets: its share, rounded by largest remainder, at least one for a class with a value. */
function barCounts(values: number[], n: number) {
  const sum = values.reduce((total, value) => total + value, 0)
  const counts = values.map(() => 0)
  if (!(sum > 0) || n <= 0) return counts
  const held = values.map((value, i) => ({ value, i })).filter(({ value }) => value > 0)
  if (held.length >= n) {
    // fewer bars than classes: the largest classes get one each
    for (const { i } of held.sort((a, b) => b.value - a.value).slice(0, n)) counts[i] = 1
    return counts
  }
  const exact = values.map((value) => (value / sum) * n)
  for (const { i } of held) counts[i] = Math.max(1, Math.floor(exact[i]))
  const rest = (i: number) => exact[i] - Math.floor(exact[i])
  let left = n - counts.reduce((total, count) => total + count, 0)
  const order = held.map(({ i }) => i).sort((a, b) => rest(b) - rest(a))
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) counts[order[k]]++
  // the classes lifted to their one bar take theirs from the classes with the most
  while (left < 0) {
    const from = order.filter((i) => counts[i] > 1).sort((a, b) => counts[b] - counts[a] || rest(a) - rest(b))[0]
    if (from === undefined) break
    counts[from]--
    left++
  }
  return counts
}

/**
 * The bar row at a width: as many 3px bars as fit (at least 4.25px apart), spread from edge to edge, each class a run of
 * them as long as its share; every run starts with a full-height bar, its label 11px right of it.
 */
function layoutBars(classes: OptionsPortfolioClass[], width: number) {
  const n = Math.max(1, Math.floor((width + BAR_GAP) / (BAR + BAR_GAP)))
  const pitch = n > 1 ? (width - BAR) / (n - 1) : 0
  const values = classes.map((c) => Math.max(0, c.value))
  const counts = barCounts(values, n)
  const shares = wholePercents(values)
  const bars: Bar[] = []
  const groups: Group[] = []
  let at = 0
  counts.forEach((count, group) => {
    const start = at
    for (let k = 0; k < count; k++) bars.push({ x: round(at++ * pitch), group, first: k === 0 })
    groups.push({ start, count, share: shares[group], label: Math.ceil((count ? start * pitch : 0) + LABEL_INSET), room: 0 })
  })
  // each label may run up to 6px short of the next class's label
  groups.forEach((g, i) => {
    const next = groups.slice(i + 1).find((other) => other.count > 0)
    g.room = Math.max(0, (next ? next.label : width) - g.label - 6)
  })
  return { n, pitch, bars, groups }
}

/** The performance line at a width: the values from the row's left edge to its right, between LINE_TOP and LINE_BOTTOM. */
function layoutLine(history: OptionsPortfolioPoint[], width: number) {
  const values = history.map((p) => p.value)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const y = (value: number) => (hi > lo ? LINE_BOTTOM - ((value - lo) / (hi - lo)) * (LINE_BOTTOM - LINE_TOP) : (LINE_TOP + LINE_BOTTOM) / 2)
  const points = history.map((p, i) => ({ x: round(history.length > 1 ? (i * width) / (history.length - 1) : width / 2), y: round(y(p.value)) }))
  return { points, base: history.length ? round(y(history[0].value)) : LINE_BOTTOM }
}

/**
 * A stat's 44px round tile (Figma "Icon Container"): the colour with a white sheen from the top, a 1px inside stroke,
 * an inner shadow along the bottom and two soft drop shadows; the icon is 20px white.
 */
function StatTile({ tone, offset = 0, children }: { tone: keyof typeof TILES; offset?: number; children: React.ReactNode }) {
  return (
    <span
      data-slot="options-portfolio-chart-tile"
      style={offset ? { translate: `${offset}px 0` } : undefined}
      className={cn(
        "relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-fg-white [&_svg]:size-5",
        // Figma paints later effects on top; CSS paints the first shadow on top
        "shadow-[0_4px_3.6px_-3px_rgb(0_0_0/0.16),0_2px_3.6px_rgb(1_1_1/0.08)]",
        TILES[tone],
      )}
    >
      <span aria-hidden className="absolute inset-x-0 -top-2.5 h-[26px] bg-linear-to-b/srgb from-white/60 to-white/0" />
      <span className="relative flex">{children}</span>
      {/* Figma draws the frame's inner shadow and its stroke over the content */}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_-2px_2.7px_rgb(0_0_0/0.08)]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] border border-(--tile-stroke)" />
    </span>
  )
}

/** A stat: its tile, its label and its value (which counts to a new one). */
function Stat({
  tone,
  icon,
  label,
  value,
  format,
  offset,
  negative = false,
}: {
  tone: keyof typeof TILES
  icon: React.ReactNode
  label: string
  value: number
  format: (value: number) => string
  offset?: number
  /** A loss: the value turns Error/error-500. */
  negative?: boolean
}) {
  const ref = React.useRef<HTMLParagraphElement>(null)
  useCountUp(ref, value, format, { duration: 900 })
  return (
    <div data-slot="options-portfolio-chart-stat" className="flex min-w-0 flex-1 basis-[180px] items-center gap-3">
      <StatTile tone={tone} offset={offset}>
        {icon}
      </StatTile>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-label-03-medium hug-w -my-0.5 max-w-full truncate py-0.5 text-fg-soft">{label}</p>
        <p
          ref={ref}
          data-slot="options-portfolio-chart-stat-value"
          data-value={value}
          className={cn("typo-label-04-semibold hug-w max-w-full whitespace-nowrap transition-colors duration-300 motion-reduce:transition-none", negative ? "text-error-500" : "text-fg-loud")}
        >
          {format(value)}
        </p>
      </div>
    </div>
  )
}

/**
 * "Options Portfolio Chart" from the Keitoto library: the portfolio's value, three stats on coloured round tiles (the
 * cash balance, the total return and the number of assets) and a row of thin bars split into the asset classes, each
 * class a run as long as its share, opened by a full-height bar with its name and share. The segmented control switches
 * the row to the performance view: the portfolio's value over time as a line from its starting value. Hover, focus or
 * click a class to light it and show its amount; scrub the line for a day's value. Animated with anime.js: the value
 * and the stats count up, the tiles pop, the bars grow from the floor left to right with the labels counting in;
 * switching views folds the bars down and draws the line (and back).
 */
function OptionsPortfolioChart({
  title = "Options portfolio",
  total: totalProp,
  classes = sampleOptionsPortfolioClasses,
  history = sampleOptionsPortfolioHistory,
  cashKey = "cash",
  cashBalance: cashBalanceProp,
  totalReturn: totalReturnProp,
  assets = 16,
  cashBalanceLabel = "Cash balance",
  totalReturnLabel = "Total return",
  assetsLabel = "Assets",
  view: viewProp,
  defaultView = "allocation",
  onViewChange,
  index: indexProp,
  defaultIndex = null,
  onIndexChange,
  formatDate,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: OptionsPortfolioChartProps) {
  const [view, setView] = useControllableState<OptionsPortfolioView>({ value: viewProp, defaultValue: defaultView, onChange: onViewChange })
  const [indexValue, setIndex] = useControllableState<number | null>({
    value: indexProp,
    defaultValue: defaultIndex,
    onChange: (next) => onIndexChange?.(next, next === null ? null : (classes[next] ?? null)),
  })
  const [rowRef, row] = useChartSize<HTMLDivElement>({ width: ROW_WIDTH, height: ROW_HEIGHT })
  const width = row.width || ROW_WIDTH
  const { pitch, bars, groups } = React.useMemo(() => layoutBars(classes, width), [classes, width])
  const { points, base } = React.useMemo(() => layoutLine(history, width), [history, width])
  const days = history.length
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const barsKey = `${bars.length}|${groups.map((g, i) => `${classes[i]?.key}:${g.start},${g.count},${g.share}`).join(";")}`
  const lineKey = points.map((p) => `${p.x},${p.y}`).join(";")

  const total = totalProp ?? classes.reduce((sum, c) => sum + Math.max(0, c.value), 0)
  const cashBalance = cashBalanceProp ?? classes.find((c) => c.key === cashKey)?.value ?? 0
  const first = history[0]?.value ?? 0
  const last = history[history.length - 1]?.value ?? 0
  const totalReturn = totalReturnProp ?? (first > 0 ? ((last - first) / first) * 100 : 0)

  const [hovered, setHovered] = React.useState<number | null>(null)
  const selected = indexValue !== null && indexValue >= 0 && indexValue < classes.length && groups[indexValue]?.count ? indexValue : null
  const active = view === "allocation" ? (hovered ?? selected) : null
  const [day, setDay] = React.useState<number | null>(null)
  const [scrubbing, setScrubbing] = React.useState(false)
  const shownDay = day !== null && day < days ? day : days - 1

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const percent = React.useCallback((value: number) => formatPercent(value, { locale, minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale])
  const share = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])
  const count = React.useCallback((value: number) => formatNumber(value, { locale }), [locale])
  const signed = React.useCallback((value: number) => formatPercent(value, { locale, signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale])
  const dateText = (date: string) => (formatDate ? formatDate(date) : formatDay(date, { month: "short", day: "numeric", year: "numeric" }, locale))

  const tipPoint = points[shownDay]
  const tooltip = scrubbing && history[shownDay] ? { date: dateText(history[shownDay].date), value: money(history[shownDay].value) } : undefined
  // The tooltip sits right of the marker (left of it near the row's end), its middle level with the marker. Its size is
  // measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 70, height: 36 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const flipped = tipPoint ? tipPoint.x + TIP_GAP + tipWidth > width : false
  const tipLeft = tipPoint ? Math.round(flipped ? tipPoint.x - TIP_GAP - tipWidth : tipPoint.x + TIP_GAP) : 0
  const tipTop = tipPoint ? Math.round(Math.min(Math.max(tipPoint.y - tipHeight / 2, 0), ROW_HEIGHT - tipHeight)) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const lineRef = React.useRef<SVGPathElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  // what the entrance's callbacks need at play time (the data may change before the card scrolls into view)
  const latest = React.useRef({ total, money, share, percent, count })
  useIsomorphicLayoutEffect(() => {
    latest.current = { total, money, share, percent, count }
  })

  const periodRef = React.useRef<HTMLSpanElement>(null)
  useCountUp(totalRef, total, money, { duration: 900 })
  useCountUp(tipValueRef, history[shownDay]?.value ?? 0, money, { duration: 400 })
  useCountUp(periodRef, totalReturn, signed, { duration: 900 })

  // Entrance, once the card is in view: the title and the control come in, the value counts up, the tiles pop while the
  // stats count, then the view comes in: the bars grow from the floor left to right (each class's first bar a little
  // later and longer) with the labels and their shares counting in, or the line draws itself.
  useChartEntrance(root, (timeline) => {
    const totalEl = totalRef.current
    const statValues = all('[data-slot="options-portfolio-chart-stat-value"]')
    const shares = all('[data-slot="options-portfolio-chart-share"]')
    const formats = [latest.current.money, latest.current.percent, latest.current.count]
    const counter = { total: 0, stats: 0, shares: 0 }
    const write = () => {
      const { total: value, money: toMoney, share: toShare } = latest.current
      if (totalEl) totalEl.textContent = toMoney(value * counter.total)
      statValues.forEach((el, i) => (el.textContent = (formats[i] ?? formats[0])(Number(el.dataset.value) * counter.stats)))
      shares.forEach((el) => (el.textContent = toShare(Number(el.dataset.value) * counter.shares)))
    }
    write()
    timeline
      .add(all('[data-slot="options-portfolio-chart-title"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad" }, 0)
      .add(all('[data-slot="chart-segmented-control"]'), { opacity: { from: 0 }, translateY: { from: -4 }, duration: 600, ease: "outQuad" }, 100)
      .add(counter, { total: [0, 1], duration: 1400, ease: "outExpo", onUpdate: write }, 0)
      .add(all('[data-slot="options-portfolio-chart-tile"]'), { scale: { from: 0.6 }, opacity: { from: 0 }, duration: 700, ease: "outBack(1.8)", delay: stagger(90) }, 150)
      .add(all('[data-slot="options-portfolio-chart-stat"] > div'), { opacity: { from: 0 }, translateX: { from: -6 }, duration: 600, ease: "outQuad", delay: stagger(90) }, 220)
      .add(counter, { stats: [0, 1], duration: 1300, ease: "outExpo", onUpdate: write }, 250)
    if (view === "allocation") {
      const barEls = all('[data-slot="options-portfolio-chart-bar"]')
      const firsts = barEls.filter((bar) => bar.hasAttribute("data-first"))
      const rest = barEls.filter((bar) => !bar.hasAttribute("data-first"))
      const delay = (bar: unknown) => Number((bar as SVGElement).dataset.index) * BAR_STAGGER
      timeline
        .add(rest, { scaleY: { from: 0 }, duration: GROW, ease: "outExpo", delay }, GROW_AT)
        .add(firsts, { scaleY: { from: 0 }, duration: GROW + 300, ease: "outExpo", delay: (bar: unknown) => delay(bar) + 60 }, GROW_AT)
      // (the labels' lines, not the labels: those fade by CSS when another class is highlighted)
      all('[data-slot="options-portfolio-chart-label"]').forEach((label) => {
        const at = GROW_AT + Number(label.dataset.start) * BAR_STAGGER + 200
        timeline.add(Array.from(label.children), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(60) }, at)
      })
      timeline.add(counter, { shares: [0, 1], duration: 1300, ease: "outExpo", onUpdate: write }, GROW_AT + 200)
    } else {
      const line = lineRef.current
      if (line) timeline.add(svg.createDrawable(line), { draw: ["0 0", "0 1"], duration: DRAW, ease: "inOutSine" }, GROW_AT)
      timeline
        .add(all('[data-slot="options-portfolio-chart-area"]'), { opacity: { from: 0 }, duration: 700, ease: "outQuad" }, GROW_AT + DRAW * 0.55)
        .add(all('[data-slot="options-portfolio-chart-base"]'), { opacity: { from: 0 }, duration: 600, ease: "outQuad" }, GROW_AT)
        .add(all('[data-slot="options-portfolio-chart-period"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad" }, GROW_AT + 200)
        .add(all('[data-slot="options-portfolio-chart-now"]'), { scale: { from: 0 }, duration: 500, ease: "outBack(2.2)" }, GROW_AT + DRAW - 100)
    }
    return () => {
      const line = lineRef.current
      // createDrawable leaves its dash attributes (revert sets them to "hidden"): give the plain line back
      for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) line?.removeAttribute(attribute)
      counter.total = counter.stats = counter.shares = 1
      write()
    }
  })

  // A new view: the bars fold into the floor from the left as the line draws itself in after them over the starting
  // value, or the line fades as the bars grow back from the left with their labels. React renders the new view; the
  // timeline shows the old one going (its first frame applied before paint) and hands everything back to the classes.
  const lastView = React.useRef(view)
  const switching = React.useRef<{ timeline: Timeline; settle: () => void } | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastView.current
    lastView.current = view
    if (before === view) return
    switching.current?.timeline.cancel()
    switching.current?.settle()
    switching.current = null
    if (reduced) return
    const barsLayer = root.current?.querySelector<HTMLElement>('[data-slot="options-portfolio-chart-bars"]')
    const lineLayer = root.current?.querySelector<HTMLElement>('[data-slot="options-portfolio-chart-line"]')
    const labelsGroup = root.current?.querySelector<HTMLElement>('[data-slot="options-portfolio-chart-labels"]')
    const barEls = all('[data-slot="options-portfolio-chart-bar"]')
    const lines = all('[data-slot="options-portfolio-chart-label"] > span')
    const line = lineRef.current
    const fades = all('[data-slot="options-portfolio-chart-base"], [data-slot="options-portfolio-chart-period"]')
    const area = all('[data-slot="options-portfolio-chart-area"]')
    const now = all('[data-slot="options-portfolio-chart-now"]')
    const touched = [barsLayer, lineLayer, labelsGroup, ...barEls, ...lines, ...fades, ...area, ...now].filter((el): el is HTMLElement => !!el)
    const settle = () => {
      for (const el of touched) for (const property of ["opacity", "transform"]) el.style.removeProperty(property)
      for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) line?.removeAttribute(attribute)
    }
    const timeline = createTimeline({ autoplay: false, onComplete: settle })
    const last = Math.max(0, barEls.length - 1)
    if (view === "performance") {
      const folded = last * 3 + 350
      if (labelsGroup) timeline.add(labelsGroup, { opacity: [1, 0], duration: 150, ease: "outQuad" }, 0)
      if (barEls.length) timeline.add(barEls, { scaleY: [1, 0], duration: 350, ease: "inQuad", delay: stagger(3) }, 0)
      if (barsLayer) timeline.add(barsLayer, { opacity: [1, 0], duration: 120, ease: "linear" }, folded - 60)
      if (line) timeline.add(svg.createDrawable(line), { draw: ["0 0", "0 1"], duration: DRAW, ease: "inOutSine" }, 120)
      if (fades.length) timeline.add(fades, { opacity: [0, 1], duration: 600, ease: "outQuad", delay: stagger(120) }, 200)
      // the area fills in once the line has drawn most of the way
      if (area.length) timeline.add(area, { opacity: [0, 1], duration: 700, ease: "outQuad" }, 120 + DRAW * 0.55)
      if (now.length) timeline.add(now, { scale: [0, 1], duration: 500, ease: "outBack(2.2)" }, 120 + DRAW - 100)
    } else {
      if (lineLayer) timeline.add(lineLayer, { opacity: [1, 0], duration: 300, ease: "outQuad" }, 0)
      if (barEls.length) timeline.add(barEls, { scaleY: [0, 1], duration: GROW, ease: "outExpo", delay: (bar: unknown) => Number((bar as SVGElement).dataset.index) * 4 }, 120)
      all('[data-slot="options-portfolio-chart-label"]').forEach((label) => {
        timeline.add(Array.from(label.children), { opacity: [0, 1], translateY: [6, 0], duration: 500, ease: "outQuad", delay: stagger(60) }, 220 + Number(label.dataset.start) * 4)
      })
    }
    if (barsLayer && view === "performance") barsLayer.style.opacity = "1"
    if (lineLayer && view === "allocation") lineLayer.style.opacity = "1"
    timeline.seek(timeline.duration, true).seek(0, true)
    timeline.play()
    switching.current = { timeline, settle }
  }, [view, reduced])
  React.useEffect(
    () => () => {
      switching.current?.timeline.cancel()
    },
    [],
  )

  // New data: the bars changing class grow again in their new colour, the labels slide to their classes' first bars and
  // the shares count to their new values; the line morphs.
  const snapshot = () => ({
    key: barsKey,
    bars: bars.map((b) => `${b.group}${b.first ? "*" : ""}`),
    labels: new Map(groups.map((g, i) => [classes[i]?.key, g.label])),
    shares: new Map(groups.map((g, i) => [classes[i]?.key, g.share])),
  })
  const lastBars = React.useRef(snapshot())
  useIsomorphicLayoutEffect(() => {
    const before = lastBars.current
    const now = snapshot()
    lastBars.current = now
    if (before.key === barsKey || reduced || view !== "allocation") return
    const changed = all('[data-slot="options-portfolio-chart-bar"]').filter((_, i) => before.bars[i] !== now.bars[i])
    if (changed.length) animate(changed, { scaleY: [0, 1], duration: 700, ease: "outExpo", delay: stagger(4), onComplete: releaseStyles("transform") })
    for (const label of all('[data-slot="options-portfolio-chart-label"]')) {
      const key = label.dataset.key ?? ""
      const was = before.labels.get(key)
      const left = now.labels.get(key) ?? 0
      if (was === undefined) animate(label, { opacity: [0, 1], duration: 500, ease: "outQuad", onComplete: releaseStyles("opacity") })
      else if (was !== left) animate(label, { translateX: [was - left, 0], duration: 650, ease: "outExpo", onComplete: releaseStyles("transform") })
      const shareEl = label.querySelector<HTMLElement>('[data-slot="options-portfolio-chart-share"]')
      const from = before.shares.get(key)
      const to = now.shares.get(key) ?? 0
      if (shareEl && from !== undefined && from !== to) {
        const counter = { n: from }
        animate(counter, { n: to, duration: 650, ease: "outExpo", onUpdate: () => (shareEl.textContent = share(counter.n)), onComplete: () => (shareEl.textContent = share(to)) })
      }
    }
  }, [barsKey, reduced])

  const lastLine = React.useRef({ key: lineKey, points })
  useIsomorphicLayoutEffect(() => {
    const before = lastLine.current
    lastLine.current = { key: lineKey, points }
    const line = lineRef.current
    if (before.key === lineKey || reduced || !line || !before.points.length || !points.length || view !== "performance") return
    const from = before.points
    const at = (t: number) =>
      points.map((p, i) => {
        const j = from.length > 1 ? (i / Math.max(1, points.length - 1)) * (from.length - 1) : 0
        const k = Math.floor(j)
        const y0 = from[Math.min(k, from.length - 1)].y + ((from[Math.min(k + 1, from.length - 1)].y - from[Math.min(k, from.length - 1)].y) * (j - k))
        return { x: p.x, y: y0 + (p.y - y0) * t }
      })
    const area = root.current?.querySelector<SVGPathElement>('[data-slot="options-portfolio-chart-area"]')
    const now = root.current?.querySelector<HTMLElement>('[data-slot="options-portfolio-chart-now"]')
    // the marker follows the morph instead of its own slide
    now?.style.setProperty("transition", "none")
    const state = { t: 0 }
    const draw = () => {
      const shape = at(state.t)
      line.setAttribute("d", smoothPath(shape))
      area?.setAttribute("d", areaShape(shape))
      // the marker rides on the line's last point
      if (now) now.style.transform = `translateY(${round(shape[shape.length - 1].y - points[points.length - 1].y)}px)`
    }
    draw()
    const morph = animate(state, {
      t: 1,
      duration: 800,
      ease: "outExpo",
      onUpdate: draw,
      onComplete: () => {
        now?.style.removeProperty("transform")
        now?.style.removeProperty("transition")
      },
    })
    return () => {
      morph.cancel()
      now?.style.removeProperty("transform")
      now?.style.removeProperty("transition")
    }
  }, [lineKey, reduced])

  // Another day slides the tooltip over; one appearing pops in, and a tooltip changing sides pops in again.
  const lastTip = React.useRef({ shown: !!tooltip, tipLeft, tipTop, flipped })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { shown: !!tooltip, tipLeft, tipTop, flipped }
    const el = tipRef.current
    if (!el || reduced || !tooltip) return
    if (!before.shown || before.flipped !== flipped) {
      animate(el, { opacity: [0, 1], scale: [0.94, 1], duration: 260, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    if (before.tipLeft === tipLeft && before.tipTop === tipTop) return
    animate(el, {
      translateX: [before.tipLeft - tipLeft + utils.get(el, "translateX", false), 0],
      translateY: [before.tipTop - tipTop + utils.get(el, "translateY", false), 0],
      duration: 350,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [tooltip?.date, tipLeft, tipTop, flipped, reduced])

  const changeView = (next: string) => {
    if (next !== "allocation" && next !== "performance") return
    setHovered(null)
    setDay(null)
    setScrubbing(false)
    setView(next)
  }

  // Pointer positions in the row's own pixels (the live demo may scale the card with CSS zoom).
  const pointerX = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    return (event.clientX - box.left) / zoom
  }
  const groupAt = (x: number) => {
    if (!bars.length) return null
    const bar = bars[Math.min(bars.length - 1, Math.max(0, Math.round(pitch ? x / pitch : 0)))]
    return bar ? bar.group : null
  }
  const dayAt = (x: number) => (days > 1 ? Math.min(days - 1, Math.max(0, Math.round((x / width) * (days - 1)))) : 0)
  const toggle = (group: number) => setIndex(group === selected ? null : group)
  const shown = groups.map((g, i) => ({ g, i })).filter(({ g }) => g.count > 0)
  const onClassKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, group: number) => {
    if (event.key === "Escape") {
      setIndex(null)
      setHovered(null)
      return
    }
    const at = shown.findIndex(({ i }) => i === group)
    const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: shown.length - 1 }[event.key]
    if (next === undefined || !shown.length) return
    event.preventDefault()
    const to = shown[Math.min(Math.max(next, 0), shown.length - 1)].i
    setIndex(to)
    root.current?.querySelector<HTMLButtonElement>(`[data-group-button="${to}"]`)?.focus()
  }
  const onLineKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!days) return
    if (event.key === "Escape") {
      setDay(null)
      setScrubbing(false)
      return
    }
    const page = Math.max(1, Math.round(days / 12))
    const next = { ArrowRight: shownDay + 1, ArrowUp: shownDay + 1, ArrowLeft: shownDay - 1, ArrowDown: shownDay - 1, PageUp: shownDay + page, PageDown: shownDay - page, Home: 0, End: days - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setScrubbing(true)
    setDay(Math.min(Math.max(next, 0), days - 1))
  }
  const focusTarget = selected ?? shown[0]?.i ?? -1
  // The stats share the width in thirds 8px apart, so the second and third start at a fraction of a pixel (222.67 and
  // 425.33 in Figma), where Chrome would snap their tiles: the fraction goes on as a translate, so they anti-alias like
  // Figma's.
  const statOffset = (k: number) => {
    if (width < 3 * 180 + 16) return 0 // wrapped: no thirds
    const left = k * ((width - 16) / 3 + 8)
    return round(left - Math.round(left))
  }
  const dimmed = (group: number) => active !== null && group !== active
  const areaD = areaShape(points)
  const lineD = points.length ? smoothPath(points) : ""
  const baseDash = fittedDash(width, 4, 4)
  const periodText = history.length ? `Since ${dateText(history[0].date)}` : ""

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col items-start gap-3">
          <p data-slot="options-portfolio-chart-title" className="typo-label-03-semibold hug-w -my-0.5 max-w-full truncate py-0.5 text-fg-soft uppercase">
            {title}
          </p>
          <p ref={totalRef} className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
            {money(total)}
          </p>
        </div>
        {/* Figma "Segment Control" (State=Icon): Background/Base with two 56px segments */}
        <ChartSegmentedControl
          aria-label="View"
          size="icon"
          value={view}
          onValueChange={changeView}
          items={[
            { value: "allocation", label: <BarChartIcon className="size-4" />, "aria-label": "Allocation" },
            { value: "performance", label: <LineChartUpIcon className="size-4" />, "aria-label": "Performance" },
          ]}
          className={cn("shrink-0 bg-surface-base", SEGMENT_RING)}
        />
      </div>

      <div className="flex flex-wrap gap-2 py-2">
        <Stat tone="purple" icon={<CoinsStackedIcon />} label={cashBalanceLabel} value={cashBalance} format={money} offset={statOffset(0)} />
        <Stat tone="blue" icon={<LineChartUpCircleIcon />} label={totalReturnLabel} value={totalReturn} format={percent} offset={statOffset(1)} negative={totalReturn < 0} />
        <Stat tone="green" icon={<PieChartSegmentsIcon />} label={assetsLabel} value={assets} format={count} offset={statOffset(2)} />
      </div>

      <div ref={rowRef} data-slot="options-portfolio-chart-row" className="relative" style={{ height: ROW_HEIGHT }}>
        {/* the allocation: a run of bars per class */}
        <div
          data-slot="options-portfolio-chart-bars"
          aria-hidden={view !== "allocation"}
          inert={view !== "allocation"}
          className={cn("absolute inset-0", view === "allocation" ? "opacity-100" : "pointer-events-none opacity-0")}
        >
          <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
            {bars.map((bar, i) => {
              const c = classes[bar.group]
              const tone = COLORS[c?.color ?? PALETTE[bar.group % PALETTE.length]]
              const top = bar.first ? 0 : SHORT_TOP
              const height = ROW_HEIGHT - top
              return (
                <g
                  key={i}
                  data-slot="options-portfolio-chart-bar"
                  data-index={i}
                  data-first={bar.first ? "" : undefined}
                  data-height={height}
                  className={cn("origin-bottom transition-opacity duration-300 [transform-box:fill-box] motion-reduce:transition-none", dimmed(bar.group) ? "opacity-35" : "opacity-100")}
                >
                  {/* Figma's 1px ring (a spread drop shadow) under the bar */}
                  <rect x={round(bar.x - 1)} y={top - 1} width={BAR + 2} height={height + 2} rx={(BAR + 2) / 2} className={tone.ring} />
                  <rect x={bar.x} y={top} width={BAR} height={height} rx={BAR / 2} className={tone.fill} />
                </g>
              )
            })}
          </svg>

          <div
            aria-hidden
            data-slot="options-portfolio-chart-pointer"
            className="absolute inset-0 cursor-pointer"
            onPointerMove={(event) => setHovered(groupAt(pointerX(event)))}
            onPointerLeave={() => setHovered(null)}
            onClick={(event) => {
              const group = groupAt(pointerX(event))
              if (group !== null) toggle(group)
            }}
          />

          <div role="group" aria-label={`${title}: allocation`} data-slot="options-portfolio-chart-labels">
            {groups.map((g, i) => {
              const c = classes[i]
              if (!g.count || !c) return null
              const isActive = active === i
              return (
                <button
                  key={c.key}
                  type="button"
                  data-slot="options-portfolio-chart-label"
                  data-group-button={i}
                  data-key={c.key}
                  data-start={g.start}
                  data-left={g.label}
                  aria-label={`${c.label}: ${share(g.share)}, ${money(Math.max(0, c.value))}`}
                  aria-pressed={i === selected}
                  tabIndex={i === focusTarget ? 0 : -1}
                  onPointerEnter={() => setHovered(i)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(null)}
                  onClick={() => toggle(i)}
                  onKeyDown={(event) => onClassKeyDown(event, i)}
                  className={cn(
                    "absolute flex cursor-pointer flex-col items-start gap-1 rounded-md text-left outline-none transition-opacity duration-300 before:absolute before:-inset-1.5 focus-visible:ring-2 motion-reduce:transition-none",
                    RING,
                    dimmed(i) ? "opacity-50" : "opacity-100",
                  )}
                  style={{ left: g.label, top: 9, maxWidth: g.room }}
                >
                  {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
                  <span className="typo-label-01-medium hug-w -my-0.5 max-w-full truncate py-0.5 text-fg-soft">{c.label}</span>
                  <span className="flex max-w-full items-center gap-1.5 whitespace-nowrap">
                    <span data-slot="options-portfolio-chart-share" data-value={g.share} className="typo-label-02-medium hug-w text-fg-loud">
                      {share(g.share)}
                    </span>
                    {/* the class's amount, shown while it is highlighted */}
                    <span
                      className={cn(
                        "typo-label-02-medium hug-w truncate text-fg-soft transition-[opacity,translate] duration-300 motion-reduce:transition-none",
                        isActive ? "translate-x-0 opacity-100" : "-translate-x-1 opacity-0",
                      )}
                    >
                      {money(Math.max(0, c.value))}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* the performance: the value over time from its starting value */}
        <div
          data-slot="options-portfolio-chart-line"
          aria-hidden={view !== "performance"}
          inert={view !== "performance"}
          className={cn("absolute inset-0", view === "performance" ? "opacity-100" : "pointer-events-none opacity-0")}
        >
          <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
            <defs>
              {/* Primary/Blue/blue-500 at 16% under the line, fading out at the floor */}
              <linearGradient id={`${ids}-area`} gradientUnits="userSpaceOnUse" x1="0" y1={LINE_TOP} x2="0" y2={ROW_HEIGHT}>
                <stop offset="0" style={{ stopColor: "var(--primary-blue-500)", stopOpacity: 0.16 }} />
                <stop offset="1" style={{ stopColor: "var(--primary-blue-500)", stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            {/* the starting value, dashed 4/4 across the row */}
            <line data-slot="options-portfolio-chart-base" x1={0} x2={width} y1={base} y2={base} className="stroke-border-soft" {...baseDash} />
            <path data-slot="options-portfolio-chart-area" d={areaD} fill={`url(#${ids}-area)`} />
            <path ref={lineRef} data-slot="options-portfolio-chart-path" d={lineD} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="stroke-primary-blue-500" />
            {scrubbing && tipPoint && <line x1={tipPoint.x} x2={tipPoint.x} y1={LINE_TOP - 8} y2={ROW_HEIGHT} className="stroke-primary-blue-500/40" strokeWidth={1} />}
          </svg>
          {tipPoint && (
            <span
              data-slot="options-portfolio-chart-now"
              // it slides from day to day while scrubbing
              className="pointer-events-none absolute flex size-3 -translate-1/2 transition-[left,top] duration-200 ease-out motion-reduce:transition-none"
              style={{ left: tipPoint.x, top: tipPoint.y }}
            >
              <ChartMarker />
            </span>
          )}

          <div data-slot="options-portfolio-chart-period" className="pointer-events-none absolute top-[9px] left-0 flex flex-col items-start gap-1">
            <span className="typo-label-01-medium hug-w whitespace-nowrap text-fg-soft">{periodText}</span>
            <span ref={periodRef} className={cn("typo-label-02-medium hug-w whitespace-nowrap", totalReturn < 0 ? "text-error-500" : "text-primary-green-500")}>
              {signed(totalReturn)}
            </span>
          </div>

          <div
            role="slider"
            tabIndex={view === "performance" && days ? 0 : -1}
            aria-label={`${title}: performance`}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, days - 1)}
            aria-valuenow={Math.max(0, shownDay)}
            aria-valuetext={history[shownDay] ? `${dateText(history[shownDay].date)}: ${money(history[shownDay].value)}` : undefined}
            data-slot="options-portfolio-chart-scrubber"
            onPointerMove={(event) => {
              setScrubbing(true)
              setDay(dayAt(pointerX(event)))
            }}
            onPointerLeave={() => {
              setScrubbing(false)
              setDay(null)
            }}
            onFocus={(event) => event.currentTarget.matches(":focus-visible") && setScrubbing(true)}
            onBlur={() => {
              setScrubbing(false)
              setDay(null)
            }}
            onKeyDown={onLineKeyDown}
            className={cn("absolute inset-0 cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-2", RING)}
          />

          {tooltip && (
            <div
              ref={tipRef}
              aria-hidden
              data-slot="options-portfolio-chart-tooltip"
              className={cn(
                "pointer-events-none absolute flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap",
                // Figma paints later effects on top; CSS paints the first shadow on top (Net Worth's tooltip)
                "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
              )}
              style={{ left: tipLeft, top: tipTop }}
            >
              <ChartTooltipLines label={tooltip.date} value={tooltip.value} valueRef={tipValueRef} />
            </div>
          )}
          {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
          {tooltip && (
            <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
              <ChartTooltipLines label={tooltip.date} value={tooltip.value} />
            </span>
          )}
        </div>
      </div>
    </ChartCard>
  )
}

/** The area under the performance line, down to the row's floor. */
function areaShape(points: { x: number; y: number }[]) {
  if (!points.length) return ""
  return `${smoothPath(points)} L ${points[points.length - 1].x} ${ROW_HEIGHT} L ${points[0].x} ${ROW_HEIGHT} Z`
}

export {
  OptionsPortfolioChart,
  sampleOptionsPortfolioClasses,
  sampleOptionsPortfolioHistory,
  type OptionsPortfolioChartProps,
  type OptionsPortfolioClass,
  type OptionsPortfolioColor,
  type OptionsPortfolioPoint,
  type OptionsPortfolioView,
}
