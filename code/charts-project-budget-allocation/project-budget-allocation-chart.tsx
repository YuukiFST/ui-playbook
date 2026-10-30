"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ArrowCircleDownIcon, ArrowCircleUpIcon, DotsHorizontalIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

/** One phase of the project: a stretch of the stream and a figure under it. */
type ProjectBudgetAllocationPhase = {
  key: string
  label: string
  amount: number
}

type ProjectBudgetAllocationChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  totalLabel?: string
  /** The big number; the sum of the phases by default. */
  total?: number
  /** The total a month ago: the badge shows the change since. Leave it out (or null) for no badge. */
  previousTotal?: number | null
  /** The text after the badge. */
  changeLabel?: string
  /** The phases, first to last: the stream steps down (or up) from one to the next. */
  phases?: ProjectBudgetAllocationPhase[]
  /** The selected phase (an index into `phases`), or null for none. */
  index?: number | null
  defaultIndex?: number | null
  onIndexChange?: (index: number | null, phase: ProjectBudgetAllocationPhase | null) => void
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

type Cubic = readonly [number, number, number, number]

// Figma geometry ("Project Budget Allocation Chart" 1473:81440)
const PLOT_WIDTH = 743
const PLOT_HEIGHT = 209
const STREAM_LEFT = 12.042 // the stream starts 12.04px in…
const STREAM_RIGHT = 8.958 // …and ends 8.96px before the plot's right edge (722px at Figma's width)
// Figma's three "Area Fill"s are one outline drawn three times: each a band mirrored about its own middle line, which
// lies under the plot (so the plot shows its top half), scaled down about it and painted at its own opacity.
const LAYERS = [
  // the middle glow first: Figma paints the outer one over it
  { key: "middle", center: 218, scale: 166 / 199.5, squeeze: 1, opacity: 0.5 },
  { key: "outer", center: 211.5, scale: 1, squeeze: 1, opacity: 0.2 },
  // the core is also 1.26% narrower toward the start (its last level runs on to the end)
  { key: "core", center: 210, scale: 113 / 199.5, squeeze: 243.04517540564905 / 246.13636363636365, opacity: 0.5 },
] as const
const MAX_LEVEL = 199.5 // the largest phase: the outer band's half thickness, its top 12px under the plot's top
// Figma's outline, from its middle layer (a computed path): where the dividers stand, as shares of the stream's
// length, at the even positions j / phases (here a quarter, a half and three quarters)…
const DIVIDERS: [number, number][] = [
  [0, 0],
  [0.25, 160.958 / 722],
  [0.5, 356.958 / 722],
  [0.75, 543.958 / 722],
  [1, 1],
]
// …where each phase after the first reaches its level, as a share of its stretch (the first starts at its level)…
const ANCHORS: [number, number][] = [
  [0, 85.1784 / 196],
  [0.5, 107.5455 / 187],
  [1, 88.4231 / 178.042],
]
// …and the curve from one level to the next: its handles as shares of the run and of the change in level (the
// first eases out of the start, the second overshoots a little, the third rises a little before it drops).
const CURVES: [number, Cubic][] = [
  [0, [0.492308, 0, 0.35641, 1]],
  [0.5, [0.33815, 0, 0.219826, 1.098153]],
  [1, [0.363178, -0.032861, 0.53759, 1]],
]
const DIVIDER_WIDTH = 2
const END_TICK = "#367bf6" // Figma: a raw blue, the core's end
const TIP_GAP = 8 // the tooltip ends 8px over the core
const TIP_PADDING_X = 24 // its 8px left and 16px right padding
const TIP_PADDING_Y = 16 // and 8px top and bottom
const FEATHER = 160
const FLOW_AT = 350
const FLOW = 1500
const MORPH = 750
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange

// The Figma card. Figma's figures don't match its stream (see FIGMA-GAPS.md): these amounts keep the total
// ($59,250.00) and stand the stream as tall as Figma draws it in each phase (within 0.12px). Last month's total is
// sample data (Figma's "$163,747" is more than the whole project).
const sampleProjectBudgetAllocationPhases: ProjectBudgetAllocationPhase[] = [
  { key: "research", label: "Research & UI/UX", amount: 27600 },
  { key: "frontend", label: "Frontend Dev", amount: 17650 },
  { key: "backend", label: "Backend & Infra", amount: 10700 },
  { key: "qa", label: "QA & Deployment", amount: 3300 },
]
const SAMPLE_PREVIOUS_TOTAL = 42875

const round = (n: number) => Math.round(n * 1000) / 1000

/** Figma's blue end tick: as tall as the core's last level, on whole pixels. */
const tickTop = (levels: number[]) => Math.min(PLOT_HEIGHT, Math.round(LAYERS[2].center - (levels[levels.length - 1] ?? 0) * LAYERS[2].scale))

/** A piecewise-linear lookup through [position, value] pairs. */
function along(points: [number, number][], at: number) {
  if (at <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]
    const [x0, y0] = points[i - 1]
    if (at <= x1) return y0 + ((y1 - y0) * (at - x0)) / (x1 - x0 || 1)
  }
  return points[points.length - 1][1]
}

/** Figma's curve shapes, blended for a curve at `at` (0 the first, 1 the last). */
function curveAt(at: number): Cubic {
  const i = Math.max(1, CURVES.findIndex(([p]) => p >= at))
  const [p0, a] = CURVES[i - 1]
  const [p1, b] = CURVES[Math.min(i, CURVES.length - 1)]
  const t = p1 > p0 ? Math.min(1, Math.max(0, (at - p0) / (p1 - p0))) : 0
  return [0, 1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t) as unknown as Cubic
}

/**
 * Where the phases sit along a stream from `start` to `end`: their dividers and the point where each reaches its
 * level, spread like Figma's four (more or fewer phases follow the same proportions), and each curve's shape.
 */
function layoutPhases(count: number, start: number, end: number) {
  const span = end - start
  const dividers = Array.from({ length: Math.max(0, count - 1) }, (_, j) => start + span * along(DIVIDERS, (j + 1) / count))
  const edges = [start, ...dividers, end]
  const anchors = Array.from({ length: count }, (_, i) => {
    if (i === 0) return start
    const at = count > 2 ? (i - 1) / (count - 2) : 1
    return edges[i] + (edges[i + 1] - edges[i]) * along(ANCHORS, at)
  })
  const curves = Array.from({ length: Math.max(0, count - 1) }, (_, j) => curveAt(count > 2 ? j / (count - 2) : 0))
  return { dividers, edges, anchors, curves }
}

type Geometry = ReturnType<typeof layoutPhases>

/**
 * One layer of the stream at the given levels (each phase's half thickness): its top edge left to right through the
 * phases' anchors, flat after the last, and the same edge mirrored under its middle line back to the start.
 */
function layerPath(geometry: Geometry, levels: number[], layer: (typeof LAYERS)[number], start: number, end: number) {
  if (!levels.length) return ""
  const x = (at: number) => round(start + (at - start) * layer.squeeze)
  const up = (level: number) => round(layer.center - level * layer.scale)
  const down = (level: number) => round(layer.center + level * layer.scale)
  const segments = geometry.curves.map((curve, j) => {
    const [x0, x1] = [geometry.anchors[j], geometry.anchors[j + 1]]
    const [h0, h1] = [levels[j], levels[j + 1]]
    const run = x1 - x0
    const change = h1 - h0
    return { x0, x1, h0, h1, c1: [x0 + curve[0] * run, h0 + curve[1] * change], c2: [x0 + curve[2] * run, h0 + curve[3] * change] }
  })
  let top = `M ${round(start)} ${up(levels[0])}`
  for (const s of segments) top += ` C ${x(s.c1[0])} ${up(s.c1[1])} ${x(s.c2[0])} ${up(s.c2[1])} ${x(s.x1)} ${up(s.h1)}`
  const last = levels[levels.length - 1]
  top += ` L ${round(end)} ${up(last)} L ${round(end)} ${down(last)}`
  let bottom = ` L ${x(segments.length ? segments[segments.length - 1].x1 : start)} ${down(last)}`
  for (const s of [...segments].reverse()) bottom += ` C ${x(s.c2[0])} ${down(s.c2[1])} ${x(s.c1[0])} ${down(s.c1[1])} ${x(s.x0)} ${down(s.h0)}`
  return `${top}${bottom} Z`
}

/** The top of a layer at `at` along the stream (for the tooltip and the end tick), sampled from its curves. */
function layerTop(geometry: Geometry, levels: number[], layer: (typeof LAYERS)[number], start: number, at: number) {
  if (!levels.length) return PLOT_HEIGHT
  const point = start + (at - start) / layer.squeeze
  let level = levels[levels.length - 1]
  if (point <= geometry.anchors[0]) level = levels[0]
  else
    geometry.curves.forEach((curve, j) => {
      const [x0, x1] = [geometry.anchors[j], geometry.anchors[j + 1]]
      if (point < x0 || point > x1) return
      const [h0, h1] = [levels[j], levels[j + 1]]
      // the curve's x grows steadily, so t is found by bisection
      const bez = (t: number, a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
      const run = x1 - x0
      let lo = 0
      let hi = 1
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2
        if (bez(mid, x0, x0 + curve[0] * run, x0 + curve[2] * run, x1) < point) lo = mid
        else hi = mid
      }
      level = bez((lo + hi) / 2, h0, h0 + curve[1] * (h1 - h0), h0 + curve[3] * (h1 - h0), h1)
    })
  return layer.center - level * layer.scale
}

/** A phase's figure under the stream: its label and its amount, which counts from the previous one. */
function PhaseStat({
  phase,
  format,
  dim,
  selected,
  focusable,
  onPreview,
  onSelect,
  onKeyDown,
}: {
  phase: ProjectBudgetAllocationPhase
  format: (value: number) => string
  dim: boolean
  selected: boolean
  focusable: boolean
  onPreview: (on: boolean) => void
  onSelect: () => void
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void
}) {
  const ref = React.useRef<HTMLSpanElement>(null)
  useCountUp(ref, phase.amount, format, { duration: MORPH })
  return (
    <button
      type="button"
      data-slot="project-budget-allocation-chart-stat"
      aria-pressed={selected}
      tabIndex={focusable ? 0 : -1}
      onPointerEnter={() => onPreview(true)}
      onPointerLeave={() => onPreview(false)}
      onFocus={() => onPreview(true)}
      onBlur={() => onPreview(false)}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn(
        "relative flex w-41 min-w-0 shrink-0 cursor-pointer flex-col items-start gap-2.5 rounded-lg text-left outline-none transition-opacity duration-300 before:absolute before:-inset-2 focus-visible:ring-2",
        RING,
        dim ? "opacity-40" : "opacity-100",
      )}
    >
      {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
      <span className="typo-label-03-medium -my-0.5 w-full truncate py-0.5 text-fg-soft">{phase.label}</span>
      {/* Figma's amount box is 30px tall for the 24px style, which sets the figures 3px lower */}
      <span ref={ref} data-count={phase.amount} className="typo-heading-02-semibold hug-w max-w-full leading-[30px] whitespace-nowrap text-fg-loud">
        {format(phase.amount)}
      </span>
    </button>
  )
}

/**
 * "Project Budget Allocation Chart" from the Keitoto library: the project's total expenses with their change since
 * last month, and a stream that steps down through the project's phases, as tall over each phase as its amount, in
 * three layers (two orange glows around a core that turns from orange through yellow to blue), with each phase's
 * amount under it. Hover a phase (in the stream or its figure) to light it with a tooltip of its amount and share while
 * the others fade back; click or press Enter to keep it, the arrow keys walk the phases. Animated with anime.js: the
 * numbers count up, the divider opens, the stream flows in from the left on a soft edge while it rises out of the
 * plot's floor, the phase dividers drop in as the flow passes and the end tick pops; another phase slides the tooltip
 * over while its numbers count, and new amounts reshape the stream from where it is.
 */
function ProjectBudgetAllocationChart({
  title = "Project Budget Allocation",
  totalLabel = "Total Project Expenses",
  total: totalProp,
  previousTotal: previousProp,
  changeLabel = "vs last month",
  phases: phasesProp,
  index: indexProp,
  defaultIndex = null,
  onIndexChange,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: ProjectBudgetAllocationChartProps) {
  const phases = phasesProp ?? sampleProjectBudgetAllocationPhases
  const n = phases.length
  const total = totalProp ?? phases.reduce((sum, phase) => sum + phase.amount, 0)
  // the sample's last month, your data's only when given
  const previousTotal = previousProp !== undefined ? previousProp : phasesProp ? null : SAMPLE_PREVIOUS_TOTAL
  const change = previousTotal === null ? null : total - previousTotal
  const [indexValue, setIndex] = useControllableState<number | null>({
    value: indexProp,
    defaultValue: defaultIndex,
    onChange: (next) => onIndexChange?.(next, next === null ? null : (phases[next] ?? null)),
  })
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const start = STREAM_LEFT
  const end = Math.max(start + 1, width - STREAM_RIGHT)
  const geometry = React.useMemo(() => layoutPhases(n, start, end), [n, start, end])
  // each phase's level: the largest stands the outer glow 12px under the plot's top
  const largest = Math.max(0, ...phases.map((phase) => phase.amount))
  const levels = phases.map((phase) => (largest > 0 ? (Math.max(0, phase.amount) / largest) * MAX_LEVEL : 0))
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const levelsKey = levels.map(round).join(",")

  const [hovered, setHovered] = React.useState<number | null>(null)
  const selected = indexValue !== null && indexValue >= 0 && indexValue < n ? indexValue : null
  const active = hovered !== null && hovered < n ? hovered : selected
  const activePhase = active !== null ? phases[active] : undefined

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const wholeMoney = React.useCallback((value: number) => formatCurrency(Math.abs(value), { locale, currency, maximumFractionDigits: 0 }), [locale, currency])
  const tipFormat = React.useCallback(
    (value: number) => `${money(value)} · ${formatPercent(total > 0 ? (value / total) * 100 : 0, { locale, maximumFractionDigits: 1 })}`,
    [money, total, locale],
  )

  // The tooltip is centred over the active phase's stretch, 8px over the core there (kept inside the plot). Its size
  // is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 150, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const center = active !== null ? (geometry.edges[active] + geometry.edges[active + 1]) / 2 : 0
  const core = LAYERS[2]
  const tipLeft = Math.round(Math.min(Math.max(center - tipWidth / 2, 0), Math.max(0, width - tipWidth)))
  const tipTop = active !== null ? Math.round(Math.max(0, layerTop(geometry, levels, core, start, center) - TIP_GAP - tipHeight)) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const layerRefs = React.useRef<(SVGPathElement | null)[]>([])
  const tickRef = React.useRef<SVGRectElement>(null)
  const maskRef = React.useRef<SVGRectElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])

  useCountUp(totalRef, total, money, { duration: 900 })
  useCountUp(changeRef, change ?? 0, wholeMoney, { duration: 900, enabled: change !== null })
  useCountUp(tipValueRef, activePhase?.amount ?? 0, tipFormat, { duration: 550, enabled: !!activePhase })

  // What the animations need when they run, and the levels on screen (morphs start from them).
  const latest = React.useRef({ geometry, levels, start, end, width, total, change })
  useIsomorphicLayoutEffect(() => {
    latest.current = { geometry, levels, start, end, width, total, change }
  })
  const shown = React.useRef(levels)
  /** Draws the stream at some levels: the three layers and the end tick on the core's last level. */
  const draw = React.useCallback((frame: number[]) => {
    shown.current = frame
    const { geometry: g, start: s, end: e } = latest.current
    LAYERS.forEach((layer, i) => layerRefs.current[i]?.setAttribute("d", layerPath(g, frame, layer, s, e)))
    const tick = tickRef.current
    if (tick) {
      const top = tickTop(frame)
      tick.setAttribute("y", String(top))
      tick.setAttribute("height", String(PLOT_HEIGHT - top))
    }
  }, [])
  // How far the entrance has raised the stream (null without one), so a redraw before it is done (the card resized as
  // its font loads, new amounts) keeps the stream where the entrance has it.
  const rising = React.useRef<{ t: number } | null>(null)

  // Entrance, once the card is in view: the heading comes in, the divider opens, the total and the badge count up, the
  // stream flows in from the left on a soft edge while it rises out of the plot's floor, the phase dividers drop in
  // as the flow passes them, the end tick pops, and the figures come in counting up.
  useChartEntrance(root, (timeline) => {
    const mask = maskRef.current
    const run = () => latest.current.width + FEATHER
    const reveal = { x: 0 }
    const flow = () => mask?.setAttribute("x", String(round(-run() + reveal.x * run())))
    flow()
    const rise = { t: 0 }
    rising.current = rise
    const raise = () => draw(latest.current.levels.map((level) => level * rise.t))
    raise()
    const totalEl = totalRef.current
    const changeEl = changeRef.current
    const stats = all('[data-slot="project-budget-allocation-chart-stat"] [data-count]')
    const counter = { t: 0, stats: 0 }
    const count = () => {
      if (totalEl) totalEl.textContent = money(latest.current.total * counter.t)
      if (changeEl) changeEl.textContent = wholeMoney((latest.current.change ?? 0) * counter.t)
      stats.forEach((el) => (el.textContent = money(Number(el.dataset.count) * counter.stats)))
    }
    count()
    const { dividers, edges } = latest.current.geometry
    const reach = (x: number) => FLOW_AT + FLOW * Math.min(1, (x + FEATHER / 2) / run())
    timeline
      .add(all('[data-slot="project-budget-allocation-chart-header"] > *'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(80) }, 0)
      .add(all('[data-slot="project-budget-allocation-chart-divider"]'), { scaleX: { from: 0 }, duration: 900, ease: "outExpo" }, 100)
      .add(all('[data-slot="project-budget-allocation-chart-total"] > *'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 700, ease: "outExpo", delay: stagger(90) }, 150)
      .add(all('[data-slot="project-budget-allocation-chart-badge"]'), { scale: { from: 0.8 }, duration: 600, ease: "outBack(1.8)" }, 330)
      .add(counter, { t: [0, 1], duration: 1600, ease: "outExpo", onUpdate: count }, 200)
      .add(all('[data-slot="project-budget-allocation-chart-start"]'), { scaleY: { from: 0 }, duration: 900, ease: "outExpo" }, FLOW_AT - 150)
      .add(reveal, { x: [0, 1], duration: FLOW, ease: "inOutSine", onUpdate: flow }, FLOW_AT)
      .add(rise, { t: [0, 1], duration: FLOW + 300, ease: "outCubic", onUpdate: raise, onComplete: () => (rising.current = null) }, FLOW_AT)
      .add(all('[data-slot="project-budget-allocation-chart-stat"]'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 700, ease: "outExpo", delay: stagger(110), onComplete: releaseStyles("opacity", "transform") }, 500)
      .add(counter, { stats: [0, 1], duration: 1500, ease: "outExpo", onUpdate: count }, 550)
    all('[data-slot="project-budget-allocation-chart-phase-divider"]').forEach((line, j) =>
      timeline.add(line, { scaleY: { from: 0 }, duration: 700, ease: "outExpo" }, reach((dividers[j] ?? 0) - edges[0])),
    )
    if (tickRef.current) timeline.add(tickRef.current, { scaleY: { from: 0 }, opacity: { from: 0 }, duration: 600, ease: "outBack(2)" }, FLOW_AT + FLOW - 100)
    return () => {
      if (rising.current === rise) rising.current = null
      mask?.setAttribute("x", "0")
      draw(latest.current.levels)
      if (totalEl) totalEl.textContent = money(latest.current.total)
      if (changeEl) changeEl.textContent = wholeMoney(latest.current.change ?? 0)
      stats.forEach((el) => (el.textContent = money(Number(el.dataset.count))))
    }
  })

  // New amounts reshape the stream from the levels on screen (a phase added or removed rises from the floor again);
  // a resize redraws at once. While the entrance runs, the stream is redrawn as far as it has risen.
  const lastLevels = React.useRef(levelsKey)
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const entrance = rising.current
    if (lastLevels.current === levelsKey) {
      if (!morph.current) draw(entrance ? levels.map((level) => level * entrance.t) : levels)
      return
    }
    lastLevels.current = levelsKey
    morph.current?.cancel()
    morph.current = null
    if (entrance) {
      draw(levels.map((level) => level * entrance.t))
      return
    }
    if (reduced) {
      draw(levels)
      return
    }
    const from = shown.current.length === levels.length ? shown.current : levels.map(() => 0)
    const state = { t: 0 }
    const at = () => levels.map((level, i) => from[i] + (level - from[i]) * state.t)
    draw(at())
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => draw(at()),
      onComplete: () => {
        morph.current = null
        draw(levels)
      },
    })
  })
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // Another phase slides the tooltip over (from where it is, if it is still sliding); one appearing pops in.
  const lastTip = React.useRef({ active, tipLeft, tipTop })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { active, tipLeft, tipTop }
    const el = tipRef.current
    if (!el || reduced || (before.active === active && before.tipLeft === tipLeft && before.tipTop === tipTop)) return
    if (before.active === null) {
      animate(el, { opacity: [0, 1], scale: [0.94, 1], translateY: [6, 0], duration: 350, ease: "outBack(1.6)", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    animate(el, {
      translateX: [before.tipLeft - tipLeft + utils.get(el, "translateX", false), 0],
      translateY: [before.tipTop - tipTop + utils.get(el, "translateY", false), 0],
      duration: 550,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [active, tipLeft, tipTop, reduced])

  const select = (next: number | null) => setIndex(next !== null && next === selected ? null : next)
  const onStatKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (event.key === "Escape") {
      setIndex(null)
      setHovered(null)
      return
    }
    const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const to = Math.min(Math.max(next, 0), n - 1)
    setIndex(to)
    root.current?.querySelectorAll<HTMLButtonElement>('[data-slot="project-budget-allocation-chart-stat"]')[to]?.focus()
  }

  const down = change !== null && change < 0
  const span = end - start
  const coreGradientEnd = start + span / 0.9753086566925049

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div data-slot="project-budget-allocation-chart-header" className="flex items-center justify-between gap-20">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">{title}</p>
        <ChartButton size="icon" corner="rounded" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      {/* Figma "Divider": a 1px Border/Soft line over [y - 1, y] that takes no room */}
      <div aria-hidden className="relative h-0">
        <span data-slot="project-budget-allocation-chart-divider" className="absolute inset-x-0 -top-px h-px origin-left bg-border-soft" />
      </div>

      <div data-slot="project-budget-allocation-chart-total" className="flex flex-col items-start gap-2.5">
        <p className="typo-label-03-medium hug-w -my-0.5 max-w-full truncate py-0.5 text-fg-normal">{totalLabel}</p>
        <p ref={totalRef} className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
          {money(total)}
        </p>
        {change !== null && (
          <div className="flex max-w-full items-center gap-2">
            {/* the change is green and up, or red and down (Error/error-50 and error-500) */}
            <span
              data-slot="project-budget-allocation-chart-badge"
              className={cn("flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5", down ? "bg-error-50 text-error-500" : "bg-primary-green-50 text-primary-green-500")}
            >
              {down ? <ArrowCircleDownIcon className="size-3 shrink-0" /> : <ArrowCircleUpIcon className="size-3 shrink-0" />}
              <span ref={changeRef} className="typo-label-01-medium hug-w whitespace-nowrap">
                {wholeMoney(change)}
              </span>
            </span>
            {changeLabel && <span className="typo-label-02-medium hug-w -my-0.5 min-w-0 truncate py-0.5 text-fg-normal">{changeLabel}</span>}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-6">
        <div ref={plotRef} data-slot="project-budget-allocation-chart-plot" className="relative" style={{ height: PLOT_HEIGHT }} onPointerLeave={() => setHovered(null)}>
          <svg aria-hidden className="absolute inset-0 size-full overflow-hidden">
            <defs>
              {/* the glows: orange-500 fading out to the right */}
              <linearGradient id={`${ids}-glow`} gradientUnits="userSpaceOnUse" x1={round(start)} y1={0} x2={round(end)} y2={0}>
                <stop offset="0" style={{ stopColor: "var(--primary-orange-500)" }} />
                <stop offset="1" style={{ stopColor: "var(--primary-orange-500)", stopOpacity: 0 }} />
              </linearGradient>
              {/* the core: orange-500 → yellow-500 → blue-500 (Figma's gradient runs 2.5% past the stream's end) */}
              <linearGradient id={`${ids}-core`} gradientUnits="userSpaceOnUse" x1={round(start)} y1={0} x2={round(coreGradientEnd)} y2={0}>
                <stop offset="0.22596" style={{ stopColor: "var(--primary-orange-500)" }} />
                <stop offset="0.51923" style={{ stopColor: "var(--primary-yellow-500)" }} />
                <stop offset="0.98077" style={{ stopColor: "var(--primary-blue-500)" }} />
              </linearGradient>
              {/* the flow's soft edge: white (shown) to black (hidden) over its last FEATHER px */}
              <linearGradient id={`${ids}-feather`} x1="0" y1="0" x2="1" y2="0">
                <stop offset={round(width / (width + FEATHER))} stopColor="#fff" />
                <stop offset="1" stopColor="#000" />
              </linearGradient>
              <mask id={`${ids}-flow`} maskUnits="userSpaceOnUse" x={round(-width - FEATHER)} y={0} width={round(2 * (width + FEATHER))} height={PLOT_HEIGHT}>
                <rect ref={maskRef} x={0} y={0} width={round(width + FEATHER)} height={PLOT_HEIGHT} fill={`url(#${ids}-feather)`} />
              </mask>
            </defs>
            <g mask={`url(#${ids}-flow)`}>
              {LAYERS.map((layer, i) => (
                <path
                  key={layer.key}
                  ref={(node) => {
                    layerRefs.current[i] = node
                  }}
                  data-slot="project-budget-allocation-chart-layer"
                  d={layerPath(geometry, levels, layer, start, end)}
                  fill={`url(#${ids}-${layer.key === "core" ? "core" : "glow"})`}
                  opacity={layer.opacity}
                />
              ))}
              {/* the phases other than the active one fade back under white */}
              {geometry.edges.slice(0, -1).map((left, i) => (
                <rect
                  key={i}
                  data-slot="project-budget-allocation-chart-veil"
                  x={round(left)}
                  y={0}
                  width={round(geometry.edges[i + 1] - left)}
                  height={PLOT_HEIGHT}
                  className={cn("fill-surface-white transition-opacity duration-300", active !== null && i !== active ? "opacity-60" : "opacity-0")}
                />
              ))}
            </g>
            {/* Figma "Grid Line"s: 2px white dividers between the phases, the orange start and the blue end of the core */}
            {geometry.dividers.map((x, j) => (
              <rect
                key={j}
                data-slot="project-budget-allocation-chart-phase-divider"
                x={round(x - DIVIDER_WIDTH / 2)}
                y={0}
                width={DIVIDER_WIDTH}
                height={PLOT_HEIGHT}
                className="origin-top fill-surface-white [transform-box:fill-box]"
              />
            ))}
            <rect data-slot="project-budget-allocation-chart-start" x={0} y={0} width={2} height={PLOT_HEIGHT} className="origin-bottom fill-primary-orange-500 [transform-box:fill-box]" />
            <rect
              ref={tickRef}
              data-slot="project-budget-allocation-chart-end"
              x={round(width - 2)}
              y={tickTop(levels)}
              width={2}
              height={PLOT_HEIGHT - tickTop(levels)}
              fill={END_TICK}
              className="origin-bottom [transform-box:fill-box]"
            />
          </svg>

          {/* each phase's stretch previews it, a click keeps it */}
          {geometry.edges.slice(0, -1).map((left, i) => (
            <div
              key={i}
              aria-hidden
              data-slot="project-budget-allocation-chart-hit"
              className="absolute inset-y-0 cursor-pointer"
              style={{ left: round(i === 0 ? 0 : left), width: round((i === n - 1 ? width : geometry.edges[i + 1]) - (i === 0 ? 0 : left)) }}
              onPointerEnter={() => setHovered(i)}
              onClick={() => select(i)}
            />
          ))}

          {activePhase && (
            <div
              ref={tipRef}
              aria-hidden
              data-slot="project-budget-allocation-chart-tooltip"
              className={cn(
                "pointer-events-none absolute flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap",
                // Figma paints later effects on top; CSS paints the first shadow on top
                "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
              )}
              style={{ left: tipLeft, top: tipTop }}
            >
              <ChartTooltipLines label={activePhase.label} value={tipFormat(activePhase.amount)} valueRef={tipValueRef} />
            </div>
          )}
          {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
          {activePhase && (
            <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
              <ChartTooltipLines label={activePhase.label} value={tipFormat(activePhase.amount)} />
            </span>
          )}
        </div>

        {/* Figma "Stats": 164px columns 24px apart from 24px in. The last runs 9px into the card's padding, as drawn, so
            the row may use the padding; on a narrower card the figures wrap. They pick the phase. */}
        <div role="group" aria-label={`${title}: phases`} className="-mr-5 flex flex-wrap gap-x-6 gap-y-4 pl-6">
          {phases.map((phase, i) => (
            <PhaseStat
              key={phase.key}
              phase={phase}
              format={money}
              dim={active !== null && i !== active}
              selected={i === selected}
              focusable={i === (selected ?? 0)}
              onPreview={(on) => setHovered((current) => (on ? i : current === i ? null : current))}
              onSelect={() => select(i)}
              onKeyDown={(event) => onStatKeyDown(event, i)}
            />
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

export { ProjectBudgetAllocationChart, sampleProjectBudgetAllocationPhases, type ProjectBudgetAllocationChartProps, type ProjectBudgetAllocationPhase }
