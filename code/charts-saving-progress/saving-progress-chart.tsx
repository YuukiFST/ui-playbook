"use client"

import { animate, stagger, utils } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ArrowCircleDownIcon, ArrowCircleUpIcon, DotsHorizontalIcon, PiggyBankIcon } from "@/components/ui/chart-icons"
import { ChartSwatch } from "@/components/ui/chart-swatch"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

type SavingProgressChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The glyph in the green tile (12px, white). */
  icon?: React.ReactNode
  /** The line under the title; by default it reads the forecast ("You're on track to reach your saving target 3 days early"). */
  message?: React.ReactNode
  /** The period's saving goal. */
  goal?: number
  /** What has been saved so far. */
  saved?: number
  /** The change in progress since the last period, in percentage points (2.64 → "2.64%" with an arrow up, in green). */
  change?: number | null
  /** Text after the change badge. */
  changeLabel?: string
  /** The line under the percentage. */
  caption?: string
  /**
   * How many days before the period's end the goal is reached at the current pace; negative: after it ("2 days late",
   * in red). `null` hides the forecast.
   */
  forecast?: number | null
  /** The forecast in words: "3 days early", "on time", "2 days late" (the stat starts it with a capital). */
  formatForecast?: (days: number) => string
  goalLabel?: string
  savedLabel?: string
  forecastLabel?: string
  /** How many bars the meter has; each stands for an equal part of the goal and fills once it is saved. */
  bars?: number
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

// Figma geometry ("Saving Progress Chart" 1473:77146)
const METER_WIDTH = 556
const METER_HEIGHT = 60
const BAR_WIDTH = 12 // 42 bars, 12 × 60, spread across the meter (13.27px apart at 556px)…
const BAR_RADIUS = 2
const MIN_GAP = 1 // …at least 1px apart: on a narrow card they narrow instead
const TIP_GAP = 8 // the tooltip ends 8px above the meter
const TIP_PADDING_X = 24 // its 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const BARS_AT = 450
const BAR_STAGGER = 55
const RING = "focus-visible:ring-primary-green-500/40" // the card's focus rings are green

const round = (n: number) => Math.round(n * 1000) / 1000

/** 3 → "3 days early", 1 → "1 day early", 0 → "on time", -2 → "2 days late". */
function defaultForecast(days: number) {
  const d = Math.round(days)
  if (d === 0) return "on time"
  const abs = Math.abs(d)
  return `${abs} ${abs === 1 ? "day" : "days"} ${d > 0 ? "early" : "late"}`
}

/** The bars' left edges: spread from edge to edge, 12px wide while there is room for 1px between them. */
function layoutBars(width: number, count: number) {
  const n = Math.max(1, Math.round(count))
  const barWidth = round(Math.max(1, Math.min(BAR_WIDTH, (width - (n - 1) * MIN_GAP) / n)))
  const pitch = n > 1 ? (width - barWidth) / (n - 1) : 0
  const xs = Array.from({ length: n }, (_, i) => round(n > 1 ? i * pitch : (width - barWidth) / 2))
  return { n, barWidth, pitch, xs }
}

/** How many bars are filled: each one once its share of the goal is saved. */
function filledBars(saved: number, goal: number, n: number) {
  if (!(goal > 0) || !(saved > 0)) return 0
  return Math.min(n, Math.floor((saved / goal) * n + 1e-9))
}

/**
 * "Saving Progress Chart" from the Keitoto library: a green-tiled title over a line that reads the forecast, the share
 * of the goal saved with its change since last month, a meter of 42 bars that fill green as the goal is saved, and the
 * goal, the amount saved and the forecast. Hover, drag or arrow along the meter: each bar shows what it stands for and
 * how much is left to save up to it. Animated with anime.js: the tile pops, the divider draws, the numbers count up, the
 * bars rise and fill one after another, the stats come in; new figures fill or empty the bars while the numbers count.
 */
function SavingProgressChart({
  title = "Saving progress",
  icon = <PiggyBankIcon />,
  message: messageProp,
  goal = 20000,
  saved = 5238.1,
  change = 2.64,
  changeLabel = "Vs last month",
  caption = "Of monthly saving goals",
  forecast = 3,
  formatForecast = defaultForecast,
  goalLabel = "Monthly goals",
  savedLabel = "Saved so far",
  forecastLabel = "Est completion",
  bars = 42,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: SavingProgressChartProps) {
  const progress = goal > 0 ? (saved / goal) * 100 : 0
  const [meterRef, meter] = useChartSize<HTMLDivElement>({ width: METER_WIDTH, height: METER_HEIGHT })
  const width = meter.width || METER_WIDTH
  const { n, barWidth, pitch, xs } = React.useMemo(() => layoutBars(width, bars), [width, bars])
  const filled = filledBars(saved, goal, n)

  const wholeGoal = Number.isInteger(goal)
  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const goalMoney = React.useCallback(
    (value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: wholeGoal ? 0 : undefined }),
    [locale, currency, wholeGoal],
  )
  const share = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])
  const changeShare = React.useCallback((value: number) => formatPercent(Math.abs(value), { locale, minimumFractionDigits: 2 }), [locale])

  const late = forecast !== null && Math.round(forecast) < 0
  const reached = goal > 0 && saved >= goal
  const forecastWords = forecast !== null ? formatForecast(forecast) : ""
  const forecastStat = forecastWords.charAt(0).toUpperCase() + forecastWords.slice(1)
  const forecastTone = late ? "text-error-500" : "text-primary-green-500"
  const message =
    messageProp ??
    (forecast !== null ? (
      <>
        {reached ? "You reached your saving target " : late ? "At this pace you’ll reach your saving target " : "You’re on track to reach your saving target "}
        <span className={cn("transition-colors duration-300", forecastTone)}>{forecastWords}</span>
      </>
    ) : null)

  // The bar under the pointer (or picked with the keys) and what it stands for. The last one is kept after the pointer
  // leaves, so the tooltip can fade out with its text.
  const [inspect, setInspect] = React.useState({ bar: -1, on: false })
  const setInspected = (bar: number | null) => setInspect((current) => (bar === null ? { ...current, on: false } : { bar, on: true }))
  const k = inspect.bar >= 0 ? Math.min(inspect.bar, n - 1) : null
  const active = inspect.on ? k : null
  const milestone = k !== null ? (goal * (k + 1)) / n : 0
  const toGo = Math.max(0, milestone - saved)
  const tooltip = k !== null ? { label: `${share(((k + 1) / n) * 100)} · ${money(milestone)}`, value: toGo > 0.005 ? `${money(toGo)} to go` : "Reached" } : null
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 120, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipLeft = k !== null ? Math.round(Math.min(Math.max(xs[k] + barWidth / 2 - tipWidth / 2, 0), Math.max(0, width - tipWidth))) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const progressRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const goalRef = React.useRef<HTMLParagraphElement>(null)
  const savedRef = React.useRef<HTMLParagraphElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const texts = { progress: share(progress), change: change !== null ? changeShare(change) : "", goal: goalMoney(goal), saved: money(saved) }
  // what the entrance's counters need when they run (new figures may come in before it is done)
  const latest = React.useRef({ progress, change: change ?? 0, goal, saved, texts })
  useIsomorphicLayoutEffect(() => {
    latest.current = { progress, change: change ?? 0, goal, saved, texts }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement | SVGElement>(selector) ?? [])

  // New figures count from the previous ones.
  useCountUp(progressRef, progress, share, { duration: 800 })
  useCountUp(changeRef, change ?? 0, changeShare, { duration: 800 })
  useCountUp(goalRef, goal, goalMoney, { duration: 900 })
  useCountUp(savedRef, saved, money, { duration: 900 })

  // Entrance, once the card is in view: the tile pops and the title steps in, the divider draws across, the badge pops
  // and its change counts, the bars rise from left to right, then the saved ones fill green one after another while
  // the percentage and the amount saved count along with them; the stats come in under the bars.
  useChartEntrance(root, (timeline) => {
    const els = { progress: progressRef.current, change: changeRef.current, goal: goalRef.current, saved: savedRef.current }
    const counter = { fill: 0, change: 0, goal: 0 }
    const count = () => {
      const now = latest.current
      if (els.progress) els.progress.textContent = share(now.progress * counter.fill)
      if (els.change) els.change.textContent = changeShare(now.change * counter.change)
      if (els.goal) els.goal.textContent = goalMoney(now.goal * counter.goal)
      if (els.saved) els.saved.textContent = money(now.saved * counter.fill)
    }
    count()
    const fillSpan = Math.max(600, (filled - 1) * BAR_STAGGER + 450)
    timeline
      .add(all('[data-slot="saving-progress-chart-icon"]'), { scale: { from: 0.6 }, opacity: { from: 0 }, duration: 700, ease: "outBack(1.8)" }, 0)
      .add(all('[data-slot="saving-progress-chart-heading"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(90) }, 60)
      .add(all('[data-slot="saving-progress-chart-divider"]'), { scaleX: { from: 0 }, duration: 900, ease: "outExpo" }, 150)
      .add(counter, { fill: [0, 1], duration: fillSpan, ease: "outQuad", onUpdate: count }, BARS_AT)
      .add(counter, { change: [0, 1], duration: 1100, ease: "outExpo", onUpdate: count }, 300)
      .add(all('[data-slot="saving-progress-chart-badge"]'), { opacity: { from: 0 }, scale: { from: 0.8 }, duration: 550, ease: "outBack(1.8)" }, 300)
      .add(all('[data-slot="saving-progress-chart-badge"] svg'), { translateY: { from: 3 }, rotate: { from: -90 }, duration: 700, ease: "outBack(1.6)" }, 350)
      .add(all('[data-slot="saving-progress-chart-note"]'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 500, ease: "outQuad", delay: stagger(80) }, 380)
      .add(all('[data-slot="saving-progress-chart-track"]'), { opacity: { from: 0 }, scaleY: { from: 0.3 }, duration: 500, ease: "outQuad", delay: stagger(8) }, 280)
      .add(all('[data-slot="saving-progress-chart-bar"][data-filled]'), { scaleY: { from: 0 }, duration: 650, ease: "outExpo", delay: stagger(BAR_STAGGER) }, BARS_AT)
      .add(all('[data-slot="saving-progress-chart-stat"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(110) }, 600)
      .add(all('[data-slot="saving-progress-chart-stat-divider"]'), { scaleY: { from: 0 }, duration: 600, ease: "outExpo", delay: stagger(110) }, 700)
      .add(counter, { goal: [0, 1], duration: 1300, ease: "outExpo", onUpdate: count }, 650)
    return () => {
      const now = latest.current.texts
      if (els.progress) els.progress.textContent = now.progress
      if (els.change) els.change.textContent = now.change
      if (els.goal) els.goal.textContent = now.goal
      if (els.saved) els.saved.textContent = now.saved
    }
  })

  // New figures fill the bars that are now saved one after another, or empty the ones that no longer are, from the end
  // back. A new number of bars is laid out again without a sweep.
  const lastFilled = React.useRef({ filled, n })
  useIsomorphicLayoutEffect(() => {
    const before = lastFilled.current
    lastFilled.current = { filled, n }
    if (reduced || before.n !== n || before.filled === filled) return
    const shapes = all('[data-slot="saving-progress-chart-bar"]')
    if (filled > before.filled) {
      animate(shapes.slice(before.filled, filled), { scaleY: [0, 1], duration: 550, ease: "outExpo", delay: stagger(35), onComplete: releaseStyles("transform") })
      return
    }
    const emptied = shapes.slice(filled, before.filled).reverse()
    // they are already hidden by React: keep them up while they drain
    utils.set(emptied, { opacity: 1 })
    animate(emptied, { scaleY: [1, 0], duration: 420, ease: "inQuad", delay: stagger(35), onComplete: releaseStyles("opacity", "transform") })
  }, [filled, n, reduced])

  // The tooltip fades in over the inspected bar and slides along when another bar is inspected.
  const lastTip = React.useRef({ shown: active !== null, left: tipLeft, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    const shown = active !== null
    lastTip.current = { shown, left: tipLeft, width }
    const tip = tipRef.current
    if (!tip || reduced) return
    if (before.shown !== shown) {
      const from = tip.style.opacity === "" ? (shown ? 0 : 1) : Number(tip.style.opacity)
      animate(tip, {
        opacity: [from, shown ? 1 : 0],
        scale: shown ? [0.94, 1] : [1, 0.97],
        translateY: shown ? [4, 0] : [0, 2],
        duration: shown ? 320 : 180,
        ease: shown ? "outBack(1.6)" : "outQuad",
        onComplete: releaseStyles("opacity", "transform"),
      })
      return
    }
    if (shown && before.left !== tipLeft && before.width === width)
      animate(tip, { translateX: [before.left - tipLeft + utils.get(tip, "translateX", false), 0], duration: 380, ease: "outExpo", onComplete: releaseStyles("transform") })
  }, [active, tipLeft, width, reduced])

  // The meter is a slider over the bars: the pointer or the arrow keys pick one, and its tooltip says what it stands for.
  const barAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return n > 1 && pitch > 0 ? Math.min(n - 1, Math.max(0, Math.round((x - barWidth / 2) / pitch))) : 0
  }
  const resting = Math.max(0, filled - 1)
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const at = active ?? resting
    const page = Math.max(1, Math.round(n / 10))
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + page, PageDown: at - page, Home: 0, End: n - 1 }[event.key]
    if (event.key === "Escape") {
      setInspected(null)
      return
    }
    if (next === undefined) return
    event.preventDefault()
    setInspected(Math.min(n - 1, Math.max(0, next)))
  }
  const valueAt = (i: number) => {
    const amount = (goal * (i + 1)) / n
    const left = Math.max(0, amount - saved)
    return `${share(((i + 1) / n) * 100)} of the goal, ${money(amount)}: ${left > 0.005 ? `${money(left)} to go` : "reached"}`
  }

  const down = change !== null && change < 0
  const ChangeIcon = down ? ArrowCircleDownIcon : ArrowCircleUpIcon
  const stats = [
    { key: "goal", label: goalLabel, swatch: "bg-surface-disable", value: texts.goal, ref: goalRef, tone: "text-fg-loud" },
    { key: "saved", label: savedLabel, swatch: "bg-primary-green-500", value: texts.saved, ref: savedRef, tone: "text-fg-loud" },
    ...(forecast !== null ? [{ key: "forecast", label: forecastLabel, swatch: "bg-primary-blue-500", value: forecastStat, ref: undefined, tone: forecastTone }] : []),
  ]

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col justify-center gap-2">
          <div className="flex min-w-0 items-start gap-2">
            {/* Figma: #11bb51 with a white sheen from the top, a 1px #11bb51 → #0e9f45 inside stroke, an inner shadow at
                the bottom and two drop shadows */}
            <span
              data-slot="saving-progress-chart-icon"
              className="relative flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#11bb51] text-fg-white shadow-[0_4px_4px_-3px_rgb(0_0_0/0.16),0_2px_4px_rgb(1_1_1/0.08)] [&_svg]:size-3"
            >
              <span aria-hidden className="absolute inset-x-0 -top-[9px] h-[17px] bg-linear-to-b/srgb from-white/60 to-white/0" />
              <span className="relative flex">{icon}</span>
              <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_-2px_3px_rgb(0_0_0/0.08)]" />
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent bg-linear-to-b/srgb from-[#11bb51] to-[#0e9f45] bg-origin-border [mask:linear-gradient(#000_0_0)_padding-box_exclude,linear-gradient(#000_0_0)]"
              />
            </span>
            {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
            <p data-slot="saving-progress-chart-heading" className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">
              {title}
            </p>
          </div>
          {message && (
            <p data-slot="saving-progress-chart-heading" className="typo-label-02-medium -my-0.5 truncate py-0.5 text-fg-soft">
              {message}
            </p>
          )}
        </div>
        <ChartButton corner="rounded" size="icon" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      {/* Figma "Divider": 1px Border/Soft across the card */}
      <span aria-hidden data-slot="saving-progress-chart-divider" className="h-px shrink-0 origin-left bg-border-soft" />

      <div className="flex flex-col gap-3">
        <div className="flex items-end gap-4">
          <p ref={progressRef} className="typo-heading-05-semibold hug-w whitespace-nowrap text-fg-loud">
            {texts.progress}
          </p>
          {change !== null && (
            <div className="flex items-end gap-2">
              <span
                data-slot="saving-progress-chart-badge"
                className={cn(
                  "flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 transition-colors duration-300",
                  down ? "bg-error-50 text-error-500" : "bg-primary-green-50 text-primary-green-500",
                )}
              >
                <ChangeIcon className="size-3 shrink-0" />
                <span className="sr-only">{down ? "Down " : "Up "}</span>
                <span ref={changeRef} className="typo-label-01-medium hug-w whitespace-nowrap">
                  {texts.change}
                </span>
              </span>
              <p data-slot="saving-progress-chart-note" className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">
                {changeLabel}
              </p>
            </div>
          )}
        </div>
        <p data-slot="saving-progress-chart-note" className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">
          {caption}
        </p>
      </div>

      <div
        ref={meterRef}
        role="slider"
        tabIndex={0}
        aria-label={`${savedLabel}: ${money(saved)} of ${goalMoney(goal)}`}
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={(active ?? resting) + 1}
        aria-valuetext={valueAt(active ?? resting)}
        data-slot="saving-progress-chart-meter"
        onPointerMove={(event) => setInspected(barAt(event))}
        onPointerLeave={() => setInspected(null)}
        onPointerDown={(event) => setInspected(barAt(event))}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setInspected(resting)
        }}
        onBlur={() => setInspected(null)}
        onKeyDown={onKeyDown}
        className={cn("relative shrink-0 cursor-pointer touch-pan-y rounded-[3px] outline-none focus-visible:ring-2", RING)}
        style={{ height: METER_HEIGHT }}
      >
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
          {xs.map((x, i) => {
            // inspecting a bar past the saved ones lights the bars on the way to it; one among them dims the saved
            // bars after it
            const onTheWay = active !== null && i >= filled && i <= active
            const after = active !== null && i < filled && i > active
            return (
              <g key={i}>
                {/* Figma "Bar": 12 × 60, 2px corners, Background/Disable */}
                <rect
                  data-slot="saving-progress-chart-track"
                  x={x}
                  y={0}
                  width={barWidth}
                  height={METER_HEIGHT}
                  rx={BAR_RADIUS}
                  className={cn("origin-bottom transition-[fill] duration-200 [transform-box:fill-box]", onTheWay ? "fill-primary-green-100" : "fill-surface-disable")}
                />
                {/* …and Primary/Green/green-500 once saved */}
                <rect
                  data-slot="saving-progress-chart-bar"
                  data-filled={i < filled || undefined}
                  x={x}
                  y={0}
                  width={barWidth}
                  height={METER_HEIGHT}
                  rx={BAR_RADIUS}
                  className={cn(
                    "origin-bottom transition-[fill] duration-200 [transform-box:fill-box]",
                    i < filled ? "opacity-100" : "opacity-0",
                    after ? "fill-primary-green-500/35" : "fill-primary-green-500",
                  )}
                />
              </g>
            )
          })}
        </svg>

        {tooltip && (
          <div
            ref={tipRef}
            aria-hidden
            data-slot="saving-progress-chart-tooltip"
            className={cn(
              "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud px-3 py-2 whitespace-nowrap",
              // Figma paints later effects on top; CSS paints the first shadow on top
              "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
              active !== null ? "opacity-100" : "opacity-0",
            )}
            style={{ left: tipLeft, top: -tipHeight - TIP_GAP }}
          >
            <ChartTooltipLines label={tooltip.label} value={tooltip.value} />
          </div>
        )}
        {/* the same lines, measured to place the tooltip */}
        {tooltip && (
          <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
            <ChartTooltipLines label={tooltip.label} value={tooltip.value} />
          </span>
        )}
      </div>

      {/* Figma: the stats spread across the card with 1 × 40 dividers between them; on a card too narrow for the three
          (under about 464px) they wrap, without the dividers */}
      <div className="@container">
        <div className="flex items-center justify-between gap-6 @max-[29rem]:flex-wrap @max-[29rem]:justify-start @max-[29rem]:gap-y-4">
          {stats.map((stat, i) => (
            <React.Fragment key={stat.key}>
              {i > 0 && (
                <span aria-hidden data-slot="saving-progress-chart-stat-divider" className="h-10 w-px shrink-0 rounded-[2px] bg-border-soft @max-[29rem]:hidden" />
              )}
              <div data-slot="saving-progress-chart-stat" className="flex min-w-0 flex-col gap-3">
                <div className="flex items-center gap-2">
                  <ChartSwatch className={stat.swatch} />
                  <span className="typo-label-03-medium hug-w whitespace-nowrap text-fg-normal">{stat.label}</span>
                </div>
                <p ref={stat.ref} className={cn("typo-heading-01-semibold hug-w whitespace-nowrap transition-colors duration-300", stat.tone)}>
                  {stat.value}
                </p>
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

export { SavingProgressChart, type SavingProgressChartProps }
