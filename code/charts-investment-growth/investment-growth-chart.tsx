"use client"

import { animate, stagger, utils, type AnimationParams, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { DotsHorizontalIcon, InsightIcon } from "@/components/ui/chart-icons"
import { ChartSwatch } from "@/components/ui/chart-swatch"
import { ChartTrend } from "@/components/ui/chart-trend"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

/** One slot of the period: a bar. */
type InvestmentGrowthBar = {
  /** The amount invested in the slot (amounts below zero count as 0). */
  value: number
  /** The bar's name in the tooltip ("Oct 22, 8 AM"); by default the tick of the part of the period it falls in ("Thu"). */
  label?: string
}

type InvestmentGrowthChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The label over the total. */
  totalLabel?: string
  /** The big number; the sum of the bars by default. A new value counts from the previous one. */
  total?: number
  /** The total's change against the previous period, in percent: up in green, down in red. */
  change?: number
  /** Text after the change ("Last Week"). */
  changeLabel?: string
  /** The period in equal slots, oldest first: one bar each. */
  bars?: InvestmentGrowthBar[]
  /** Names for equal parts of the period, each centred under the bars it covers ("Mon" … "Sun"). */
  ticks?: string[]
  /** What a bar's amount is, after it in the tooltip ("Invested"). */
  valueLabel?: string
  /** The line in the insight box; without one there is no box. */
  insight?: string
  /** The bold lead-in of the insight box. */
  insightLabel?: string
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

/** A bar on screen: where it stands, how wide and how tall it is, and its shade (0–2). */
type Drawn = { x: number; w: number; h: number; level: number }

// Figma geometry ("Investment Growth Chart" 1473:81578)
const PLOT_WIDTH = 374
const PLOT_HEIGHT = 132 // the Bars frame: as tall as the tallest bar
const BAR_GAP = 2 // the bars (and the tick cells under them) sit 2px apart
const BAR_RADIUS = 2
const TIP_GAP = 8 // the tooltip sits 8px right of the active bar (left of it near the edge)
const TIP_PADDING_X = 24 // its 12px side padding
const TIP_PADDING_Y = 16 // and 8px top and bottom
const LABEL_CHAR = 7.5 // about how wide a character of Label/02 is
const LABEL_GAP = 8 // the least space between two ticks
const BARS_AT = 220
const BAR_STAGGER = 16
const GROW = 900
const MORPH = 650
const MORPH_STAGGER = 6 // a morph runs over the bars left to right, 6ms apart
const RING = "focus-visible:ring-primary-green-500/40" // the card's focus rings are green, like its bars

/**
 * The bars' three greens, lightest first: a slot at or below the period's average; a run of slots above it; a run that
 * peaks above twice the average. Figma's middle green is the bump around Wednesday, its darkest the surge from Friday
 * into Saturday (its shorter bars included).
 */
const LEVELS = [
  { bar: "fill-primary-green-100", swatch: "bg-primary-green-100" },
  { bar: "fill-primary-green-300", swatch: "bg-primary-green-300" },
  { bar: "fill-primary-green-500", swatch: "bg-primary-green-500" },
]

/** Each amount's shade (0–2): runs of amounts above the average take 1, or 2 when the run peaks above twice it. */
function levelsOf(values: number[], average: number) {
  const levels = values.map(() => 0)
  for (let i = 0; i < values.length; ) {
    if (!(values[i] > average)) {
      i++
      continue
    }
    let end = i
    let peak = 0
    while (end < values.length && values[end] > average) peak = Math.max(peak, values[end++])
    levels.fill(peak > 2 * average ? 2 : 1, i, end)
    i = end
  }
  return levels
}

// The Figma week (Monday 19 to Sunday 25 October 2026): 43 equal slots under seven day labels. The amounts are the
// drawn heights, scaled so that they add up to Figma's $2,350.
const sampleInvestmentGrowthBars: InvestmentGrowthBar[] = [
  18.85, 14.14, 14.14, 43.98, 14.14, 36.13, 43.98, 14.14, 36.13, 36.13, 26.71, 14.14, 32.99, 43.98, 34.56, 32.99, 72.26, 92.68, 92.68, 61.26,
  72.26, 21.99, 26.71, 36.13, 21.99, 36.13, 51.84, 37.7, 86.4, 146.09, 175.94, 207.35, 146.09, 98.96, 175.94, 26.7, 14.14, 43.98, 26.7, 43.98,
  36.13, 14.14, 26.7,
].map((value) => ({ value }))
const sampleInvestmentGrowthTicks = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

const round = (n: number) => Math.round(n * 1000) / 1000
const outExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t))

/**
 * Where the bars sit at a plot width: equal bars 2px apart across the plot, standing on its bottom edge, the largest
 * as tall as the plot. Each takes its green from the run of above-average slots it is in (see LEVELS).
 */
function layoutBars(bars: InvestmentGrowthBar[], width: number) {
  const values = bars.map((bar) => Math.max(0, bar.value))
  const max = Math.max(0, ...values)
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
  const levels = levelsOf(values, average)
  const n = bars.length
  const barWidth = round(n ? Math.max(0, (width - BAR_GAP * (n - 1)) / n) : 0)
  const pitch = barWidth + BAR_GAP
  const drawn = values.map((value, i): Drawn => ({ x: round(i * pitch), w: barWidth, h: max > 0 ? round((value / max) * PLOT_HEIGHT) : 0, level: levels[i] }))
  return { barWidth, pitch, drawn }
}

/** Writes a bar's geometry to its rectangle. */
function drawBar(rect: SVGRectElement | undefined, bar: Pick<Drawn, "x" | "w" | "h">) {
  if (!rect) return
  const h = round(Math.max(0, bar.h))
  rect.setAttribute("x", String(round(bar.x)))
  rect.setAttribute("width", String(round(Math.max(0, bar.w))))
  rect.setAttribute("y", String(round(PLOT_HEIGHT - h)))
  rect.setAttribute("height", String(h))
}

const lerpBar = (from: Drawn, to: Drawn, t: number): Drawn => {
  const lerp = (a: number, b: number) => a + (b - a) * t
  return { x: lerp(from.x, to.x), w: lerp(from.w, to.w), h: lerp(from.h, to.h), level: to.level }
}

/** The tooltip's title and row. Rendered twice: visible (its amount counts) and as an invisible copy that is measured. */
function TooltipContent({
  title,
  value,
  label,
  swatch,
  money,
  counting,
}: {
  title: string
  value: number
  label: string
  swatch: string
  money: (value: number) => string
  counting?: boolean
}) {
  const valueRef = React.useRef<HTMLSpanElement>(null)
  useCountUp(valueRef, value, money, { enabled: !!counting, duration: 450 })
  return (
    <>
      <span className="typo-label-02-medium hug-w text-fg-soft">{title}</span>
      <span className="flex items-center gap-1.5">
        <ChartSwatch className={cn("h-5 w-1 transition-colors duration-200", swatch)} />
        <span ref={valueRef} className="typo-label-03-medium hug-w text-fg-loud">
          {money(value)}
        </span>
        <span className="typo-label-02-regular hug-w text-fg-soft">{label}</span>
      </span>
    </>
  )
}

/**
 * "Investment Growth Chart" from the Keitoto library: the total invested over the period with its change against the
 * last one, a thin bar per slot of the period in three greens (pale at or below the average, the runs above it darker,
 * darkest where a run peaks above twice the average), the days named under them and an insight line. Hover, touch or the arrow keys scrub the bars: the others dim, the day under
 * the active bar darkens and a tooltip gives its amount. Animated with anime.js: the total and the change count up,
 * the bars grow from the baseline left to right, the days rise in, then the insight slides in with its sparkle
 * popping; new bars morph in a wave (resampled when the slot count changes) while the total counts.
 */
function InvestmentGrowthChart({
  title = "Investment Growth",
  totalLabel = "Total invested this week",
  total: totalProp,
  change = 15.3,
  changeLabel = "Last Week",
  bars = sampleInvestmentGrowthBars,
  ticks = sampleInvestmentGrowthTicks,
  valueLabel = "Invested",
  insight = "Portfolio grew steadily towards the weekend",
  insightLabel = "Insights:",
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: InvestmentGrowthChartProps) {
  const n = bars.length
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const { barWidth, pitch, drawn } = React.useMemo(() => layoutBars(bars, width), [bars, width])
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const shapeKey = drawn.map((bar) => `${bar.x},${bar.w},${bar.h}`).join(";")
  const total = totalProp ?? bars.reduce((sum, bar) => sum + Math.max(0, bar.value), 0)

  const [hovered, setHovered] = React.useState<number | null>(null)
  // the tooltip keeps showing the last bar while it fades out
  const [tipIndex, setTipIndex] = React.useState<number | null>(null)
  const hover = (index: number | null) => {
    setHovered(index)
    if (index !== null) setTipIndex(index)
  }
  const active = hovered !== null && hovered < n ? hovered : null
  const shownTip = tipIndex !== null && tipIndex < n ? tipIndex : null

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  // the total is a whole amount, as in Figma ("$2,350")
  const whole = React.useCallback((value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: 0 }), [locale, currency])
  // ChartTrend's text with one fixed decimal ("15.3%"), for the entrance's count
  const percent = React.useCallback((value: number) => formatPercent(Math.abs(value), { locale, minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale])

  // Ticks: equal cells laid out like the bars (2px apart), each centred under its part of the period. When they would
  // crowd, every second (third…) one is named.
  const m = ticks.length
  const longest = Math.max(0, ...ticks.map((tick) => tick.length))
  const cellPitch = m ? (width + BAR_GAP) / m : width
  const every = m > 1 ? Math.max(1, Math.ceil((longest * LABEL_CHAR + LABEL_GAP) / cellPitch)) : 1
  const tickOf = (i: number) => (m && n ? Math.min(m - 1, Math.floor(((i + 0.5) / n) * m)) : -1)
  const activeTick = active !== null ? tickOf(active) : -1
  const barName = (i: number) => bars[i]?.label ?? ticks[tickOf(i)] ?? ""

  const tipValue = shownTip !== null ? Math.max(0, bars[shownTip]?.value ?? 0) : 0
  const tipTitle = shownTip !== null ? barName(shownTip) : ""
  const tipSwatch = LEVELS[shownTip !== null ? (drawn[shownTip]?.level ?? 0) : 0].swatch

  // The tooltip sits 8px right of the active bar, or left of it when it would run past the plot, its top level with the
  // bar's (inside the plot). Its size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 98, height: 42 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipBar = shownTip !== null ? drawn[shownTip] : undefined
  const flipped = tipBar ? tipBar.x + barWidth + TIP_GAP + tipWidth > width : false
  const tipLeft = tipBar ? Math.round(flipped ? Math.max(0, tipBar.x - TIP_GAP - tipWidth) : tipBar.x + barWidth + TIP_GAP) : 0
  const tipTop = tipBar ? Math.round(Math.max(0, Math.min(PLOT_HEIGHT - tipBar.h, PLOT_HEIGHT - tipHeight))) : 0
  const on = active !== null

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const insightRef = React.useRef<HTMLParagraphElement>(null)
  // what the entrance's callbacks need at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ drawn, total, change })
  useIsomorphicLayoutEffect(() => {
    latest.current = { drawn, total, change }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const rects = () => Array.from(root.current?.querySelectorAll<SVGRectElement>('[data-slot="investment-growth-chart-bar"]') ?? [])

  // A new total counts from the previous one (the change counts inside ChartTrend).
  useCountUp(totalRef, total, whole, { duration: 900 })

  // How far the entrance has grown each bar (null without one), so a redraw before it is done (the card resized, new
  // data) keeps the bars where the entrance has them.
  const growing = React.useRef<{ t: number }[] | null>(null)
  /** Draws bar i of the latest layout `t` (eased) of the way up from the baseline. */
  const growBar = (rect: SVGRectElement | undefined, i: number, t: number) => {
    const bar = latest.current.drawn[i]
    if (bar) drawBar(rect, { ...bar, h: bar.h * t })
  }

  // Entrance, once the card is in view: the total and the change count up as the trend arrow pops, the days rise in,
  // every bar grows from the baseline (left to right), then the insight slides in with its sparkle popping.
  useChartEntrance(root, (timeline) => {
    const add = (targets: Element[], params: AnimationParams, at: number) => {
      if (targets.length) timeline.add(targets, params, at)
    }
    const shapes = rects()
    const totalEl = totalRef.current
    const changeEl = root.current?.querySelector<HTMLElement>('[data-slot="chart-trend-value"]') ?? null
    const growth = shapes.map(() => ({ t: 0 }))
    growing.current = growth
    shapes.forEach((rect, i) => growBar(rect, i, 0))
    const counter = { t: 0 }
    const count = () => {
      if (totalEl) totalEl.textContent = whole(latest.current.total * counter.t)
      if (changeEl) changeEl.textContent = percent(latest.current.change * counter.t)
    }
    count()
    timeline.add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 0)
    // every element is handed back to its classes when its tween ends
    const back = releaseStyles("opacity", "transform")
    add(all('[data-slot="chart-trend"] > svg'), { scale: { from: 0 }, duration: 600, ease: "outBack(2.2)", onComplete: back }, 250)
    add(all('[data-slot="investment-growth-chart-tick"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(50), onComplete: back }, 250)
    growth.forEach((state, i) =>
      timeline.add(state, { t: [0, 1], duration: GROW, ease: "outCubic", onUpdate: () => growBar(shapes[i], i, state.t) }, BARS_AT + i * BAR_STAGGER),
    )
    const insightAt = BARS_AT + shapes.length * BAR_STAGGER * 0.6
    add(all('[data-slot="investment-growth-chart-insight"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 700, ease: "outExpo", onComplete: back }, insightAt)
    add(all('[data-slot="investment-growth-chart-insight-icon"]'), { scale: { from: 0 }, rotate: { from: -90 }, duration: 800, ease: "outBack(2.2)", onComplete: back }, insightAt + 120)
    return () => {
      if (growing.current === growth) growing.current = null
      latest.current.drawn.forEach((bar, i) => drawBar(shapes[i], bar))
      if (totalEl) totalEl.textContent = whole(latest.current.total)
      if (changeEl) changeEl.textContent = percent(latest.current.change)
    }
  })

  // New bars: every bar morphs from what is on screen to the new layout in a wave from left to right. When the slot
  // count changes each new bar starts from the old bar at the same place along the period. A resize redraws at once,
  // unless it comes during a morph. While the entrance runs, the bars are redrawn as far as it has grown them.
  const shown = React.useRef<Drawn[]>(drawn)
  const lastShape = React.useRef({ key: shapeKey, width })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastShape.current
    lastShape.current = { key: shapeKey, width }
    if (before.key === shapeKey) return
    const shapes = rects()
    const morphing = !!morph.current
    morph.current?.cancel()
    morph.current = null
    const entrance = growing.current
    if (entrance?.some((bar) => bar.t < 1)) {
      shown.current = drawn
      shapes.forEach((rect, i) => growBar(rect, i, entrance[i]?.t ?? 1))
      return
    }
    const draw = (frame: Drawn[]) => {
      shown.current = frame
      frame.forEach((bar, i) => drawBar(shapes[i], bar))
    }
    if (reduced || (before.width !== width && !morphing)) {
      draw(drawn)
      return
    }
    const old = shown.current
    const from = drawn.map((bar, j): Drawn => {
      if (!old.length) return { ...bar, h: 0 }
      const at = old.length === drawn.length ? j : Math.min(old.length - 1, Math.max(0, Math.round(((j + 0.5) * old.length) / drawn.length - 0.5)))
      return old[at]
    })
    const state = { t: 0 }
    const length = MORPH + MORPH_STAGGER * drawn.length
    const frame = () => draw(drawn.map((bar, i) => lerpBar(from[i], bar, outExpo(Math.min(1, Math.max(0, (state.t * length - i * MORPH_STAGGER) / MORPH))))))
    frame()
    morph.current = animate(state, {
      t: 1,
      duration: length,
      ease: "linear",
      onUpdate: frame,
      onComplete: () => {
        morph.current = null
        draw(drawn)
      },
    })
  }, [shapeKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // New ticks or a new insight come in again.
  const textKey = `${ticks.join(";")}|${insight}`
  const lastText = React.useRef(textKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastText.current
    lastText.current = textKey
    if (before === textKey || reduced) return
    const labels = all('[data-slot="investment-growth-chart-tick"] > span')
    if (labels.length) animate(labels, { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (insightRef.current) animate(insightRef.current, { opacity: [0, 1], translateX: [-6, 0], duration: 500, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [textKey, reduced])

  // The tooltip glides from bar to bar (it pops in again when it changes sides).
  const lastTip = React.useRef({ tipLeft, tipTop, flipped, on })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { tipLeft, tipTop, flipped, on }
    const tip = tipRef.current
    if (!tip || reduced || !on || !before.on) return
    if (before.flipped !== flipped) {
      animate(tip, { scale: [0.94, 1], duration: 250, ease: "outQuad", onComplete: releaseStyles("transform") })
      return
    }
    if (before.tipLeft === tipLeft && before.tipTop === tipTop) return
    animate(tip, {
      translateX: [before.tipLeft - tipLeft + utils.get(tip, "translateX", false), 0],
      translateY: [before.tipTop - tipTop + utils.get(tip, "translateY", false), 0],
      duration: 350,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [tipLeft, tipTop, flipped, on, reduced])

  // Pointer positions in the plot's own pixels (the live demo may scale the card with CSS zoom).
  const indexAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return Math.min(n - 1, Math.max(0, Math.floor((x + BAR_GAP / 2) / (pitch || 1))))
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!n) return
    if (event.key === "Escape") {
      setHovered(null)
      return
    }
    const at = active ?? n - 1
    const page = Math.max(1, Math.round(n / Math.max(1, m)))
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + page, PageDown: at - page, Home: 0, End: n - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    hover(Math.min(n - 1, Math.max(0, next)))
  }
  const sliderValue = active ?? Math.max(0, n - 1)
  const valueText = (i: number) => (bars[i] ? `${barName(i)}: ${money(Math.max(0, bars[i].value))} ${valueLabel.toLowerCase()}` : undefined)

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      {/* Figma lays the header out space-between with an 80px gap: a 16px minimum gap is the same at its width */}
      <div className="flex items-center justify-between gap-4">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-heading-01-semibold -my-0.5 min-w-0 flex-1 truncate py-0.5 text-fg-loud">{title}</p>
        <ChartButton corner="rounded" size="icon" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      <div className="flex flex-col items-start gap-2">
        <p className="typo-label-03-medium -my-0.5 max-w-full truncate py-0.5 text-fg-normal">{totalLabel}</p>
        <p ref={totalRef} data-slot="investment-growth-chart-total" className="typo-heading-03-semibold hug-w whitespace-nowrap text-fg-loud">
          {whole(total)}
        </p>
        <div className="flex max-w-full items-center gap-1">
          <ChartTrend value={change} fractionDigits={1} locale={locale} />
          {changeLabel && <span className="typo-label-02-medium -my-0.5 min-w-0 truncate py-0.5 text-fg-normal">{changeLabel}</span>}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-2">
          <div ref={plotRef} data-slot="investment-growth-chart-plot" className="relative" style={{ height: PLOT_HEIGHT }}>
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
              {drawn.map((bar, i) => (
                <rect
                  key={i}
                  data-slot="investment-growth-chart-bar"
                  x={bar.x}
                  y={round(PLOT_HEIGHT - bar.h)}
                  width={bar.w}
                  height={bar.h}
                  rx={BAR_RADIUS}
                  className={cn(
                    LEVELS[bar.level].bar,
                    "transition-[fill,opacity] duration-200 motion-reduce:transition-none",
                    active !== null && i !== active && "opacity-35",
                  )}
                />
              ))}
            </svg>

            <div
              role="slider"
              tabIndex={n ? 0 : -1}
              aria-label={`${title} by slot`}
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, n - 1)}
              aria-valuenow={sliderValue}
              aria-valuetext={valueText(sliderValue)}
              data-slot="investment-growth-chart-scrubber"
              onPointerMove={(event) => hover(indexAt(event))}
              onPointerDown={(event) => hover(indexAt(event))}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") setHovered(null)
              }}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible") && hovered === null) hover(sliderValue)
              }}
              onBlur={() => setHovered(null)}
              onKeyDown={onKeyDown}
              className={cn("absolute inset-0 cursor-pointer touch-pan-y rounded-lg outline-none focus-visible:ring-2", RING)}
            />

            {shownTip !== null && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="investment-growth-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 flex flex-col items-start gap-2 rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap transition-opacity duration-200 motion-reduce:transition-none",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                  !on && "opacity-0",
                )}
                style={{ left: tipLeft, top: tipTop }}
              >
                <TooltipContent title={tipTitle} value={tipValue} label={valueLabel} swatch={tipSwatch} money={money} counting />
              </div>
            )}
            {/* the same content with its final text, measured to place the tooltip (the visible amount changes width while it counts) */}
            {shownTip !== null && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <TooltipContent title={tipTitle} value={tipValue} label={valueLabel} swatch={tipSwatch} money={money} />
              </span>
            )}
          </div>

          {/* Figma "X-Labels": equal cells 2px apart like the bars, each label centred in its cell */}
          <div aria-hidden className="flex gap-[2px]">
            {ticks.map((tick, k) => (
              <span key={`${k}-${tick}`} data-slot="investment-growth-chart-tick" className="flex min-w-0 flex-1 justify-center px-1 py-2">
                <span
                  className={cn(
                    "typo-label-02-regular hug-w block whitespace-nowrap transition-colors duration-200",
                    k === activeTick ? "text-fg-loud" : "text-fg-soft",
                    k % every !== 0 && "invisible",
                  )}
                >
                  {tick}
                </span>
              </span>
            ))}
          </div>
        </div>

        {insight && (
          // Figma "Header Cell": #fbfbfb (a raw colour) inside a 1px Border/Soft stroke, 8px corners
          <div data-slot="investment-growth-chart-insight" className="flex items-center gap-1.5 rounded-lg border border-border-soft bg-[#fbfbfb] p-[11px]">
            <span className="flex shrink-0 items-center gap-2">
              <span data-slot="investment-growth-chart-insight-icon" className="flex size-4 shrink-0 text-primary-orange-500">
                <InsightIcon className="size-4" />
              </span>
              <span className="typo-body-02-semibold hug-w leading-5 whitespace-nowrap text-fg-loud">{insightLabel}</span>
            </span>
            {/* a 20px line box: one line sits where Figma's 14px box does (centred in the 20px row), and a long insight
                that wraps gets some air between its lines */}
            <p ref={insightRef} aria-live="polite" className="typo-label-02-medium min-w-0 flex-1 leading-5 text-fg-normal">
              {insight}
            </p>
          </div>
        )}
      </div>
    </ChartCard>
  )
}

export { InvestmentGrowthChart, sampleInvestmentGrowthBars, sampleInvestmentGrowthTicks, type InvestmentGrowthBar, type InvestmentGrowthChartProps }
