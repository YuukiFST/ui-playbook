"use client"

import { animate, stagger, utils } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { CalendarSolidIcon, ChevronDownIcon, DotsHorizontalIcon } from "@/components/ui/chart-icons"
import { ChartMenu, ChartMenuContent, ChartMenuRadioGroup, ChartMenuRadioItem, ChartMenuTrigger } from "@/components/ui/chart-menu"
import { ChartSwatch } from "@/components/ui/chart-swatch"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { sectorPath } from "@/lib/chart-arcs"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

/** A period of the menu ("Weekly"), with what has been saved in it and its saving target. */
type BudgetAllocationPeriod = {
  value: string
  label: string
  /** What has been saved in the period so far ("Current Saved"). */
  saved: number
  /** The period's saving target ("Target Amount"): the gauge is full at this amount. */
  target: number
}

type BudgetAllocationChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The periods of the menu, each with its own amount saved and target. */
  periods?: BudgetAllocationPeriod[]
  /** The period shown (a `value` of `periods`); the first one by default. */
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The label over the amount saved in the period. */
  savedLabel?: string
  /** The label over the period's target. */
  targetLabel?: string
  /** Everything saved so far, in the middle of the gauge. */
  total?: number
  totalLabel?: string
  /** The total's change in percent: "+12%" in green, red below zero. `null` hides the line. */
  change?: number | null
  /** The text after the change. */
  changeLabel?: string
  /** How many segments the gauge has; each stands for an equal part of the target and lights once it is saved. */
  segments?: number
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

// Figma geometry ("Budget Allocation Chart" 1473:80142). The gauge is the top of a 441px ring whose centre sits half a
// pixel left of the card's middle and half a pixel under its bottom edge: the card cuts the rest off.
const SIZE = 441
const CENTER = SIZE / 2
const OUTER = CENTER
const INNER = 165.375 // Figma's inner radius: 75% of the outer one
const CORNER = 3.802 // Figma's corner radius, measured along each edge from the corner
const GAUGE_WIDTH = 440
const GAUGE_HEIGHT = 200 // the "Total" frame: from the ring's top to 20.5px above its centre
const OFFSET_X = -0.5 // the ring's centre, from the gauge's middle
const START = -90.25 // degrees clockwise from 12 o'clock: the first segment starts a quarter of a degree under 9 o'clock…
const END = 90 // …and the last one ends at 3 o'clock (14 segments of 11.25° with 1.75° between them)
const GAP = 1.75
const TEXT_BOTTOM = 32.237 // the text in the middle ends this far above the ring's centre…
const TEXT_HEIGHT = 82.649 // …and is this tall: a 22px label, the 28px amount and the 21px change, 5.825px apart
const TEXT_GAP = 5.825
const HIT_INSIDE = 14 // the pointer picks a segment from 14px inside the ring…
const HIT_OUTSIDE = 8 // …to 8px outside it
const RISE = 14 // the segments rise this far out of the ring's middle as they come in
const SEGMENTS_AT = 120
const SEGMENT_STAGGER = 34
const LIGHT_AT = 520
const LIGHT_STAGGER = 70
const RING = "focus-visible:ring-primary-green-500/40" // the card's focus rings are green
// A segment on the way to the inspected one: Primary/Green/green-100 half over Background/Soft
const ON_THE_WAY = "fill-[color-mix(in_oklab,var(--primary-green-100)_50%,var(--surface-soft))]"

// The lit segments fade along Figma's eight greens, from green-900 at the gauge's start to green-100 at the last lit one.
const RAMP = [900, 800, 700, 600, 500, 300, 200, 100].map((step) => `var(--primary-green-${step})`)

// The Figma card shows the week: $1,820 saved lights 8 of the 14 segments, so the week's target is $3,185 (Figma's
// $12,350 would light 2). Monthly and Yearly are sample periods.
const sampleBudgetAllocationPeriods: BudgetAllocationPeriod[] = [
  { value: "weekly", label: "Weekly", saved: 1820, target: 3185 },
  { value: "monthly", label: "Monthly", saved: 9640, target: 13800 },
  { value: "yearly", label: "Yearly", saved: 121380, target: 165600 },
]

const fixed = (n: number) => Math.round(n * 1000) / 1000
const rad = (deg: number) => (deg * Math.PI) / 180

/** The segments' angles (degrees clockwise from 12 o'clock): n equal arcs from START to END with GAP between them. */
function gaugeSegments(n: number) {
  const gap = Math.min(GAP, (END - START) / n / 3)
  const sweep = (END - START - (n - 1) * gap) / n
  return {
    pitch: sweep + gap,
    arcs: Array.from({ length: n }, (_, i) => {
      const a0 = START + i * (sweep + gap)
      return { a0, a1: a0 + sweep, mid: a0 + sweep / 2 }
    }),
  }
}

/** How many segments are lit: each one once its share of the target is saved. */
function litSegments(saved: number, target: number, n: number) {
  if (!(target > 0) || !(saved > 0)) return 0
  return Math.min(n, Math.floor((saved / target) * n + 1e-9))
}

/** Segment i's colour when `lit` segments are lit (the ones after the last lit one take its colour). */
function rampColor(i: number, lit: number) {
  const t = lit > 1 ? (Math.min(i, lit - 1) / (lit - 1)) * (RAMP.length - 1) : 0
  const at = Math.min(RAMP.length - 2, Math.floor(t + 1e-6))
  const mix = t - at
  if (mix < 0.001) return RAMP[at]
  if (mix > 0.999) return RAMP[at + 1]
  return `color-mix(in oklab, ${RAMP[at + 1]} ${fixed(mix * 100)}%, ${RAMP[at]})`
}

/** A figure over the gauge: its swatch and label over the amount, which counts from the previous one when it changes. */
function Stat({ label, swatch, value, format }: { label: string; swatch: string; value: number; format: (value: number) => string }) {
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  useCountUp(valueRef, value, format, { duration: 900 })
  return (
    <div data-slot="budget-allocation-chart-stat" className="flex min-w-0 flex-1 flex-col items-center gap-2">
      {/* Figma "Legend Item": the 16 × 6 swatch (without the usual shadows) 8px before Label/02 Medium */}
      <div className="flex max-w-full items-center gap-2">
        <ChartSwatch className={cn("shadow-none", swatch)} />
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <span className="typo-label-02-medium -my-0.5 min-w-0 truncate py-0.5 text-fg-soft">{label}</span>
      </div>
      <p ref={valueRef} data-slot="budget-allocation-chart-stat-value" className="typo-heading-03-semibold hug-w whitespace-nowrap text-fg-loud">
        {format(value)}
      </p>
    </div>
  )
}

/**
 * "Budget Allocation Chart" from the Keitoto library: what has been saved in the period against its target, with a
 * period menu, and a half-ring gauge of 14 segments under them, the saved share lit along a ramp of greens from dark
 * at the start to light at the tip, with everything saved so far and its change in the middle. Hover, drag or arrow
 * along the gauge: each segment shows its share of the target and what is left to save up to it. Animated with
 * anime.js: the figures count up, the segments rise out of the ring one after another, the saved ones light up along
 * the ramp and the total counts up; another period lights or drains segments while the figures count.
 */
function BudgetAllocationChart({
  title = "Budget Allocation",
  periods = sampleBudgetAllocationPeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  savedLabel = "Current Saved",
  targetLabel = "Target Amount",
  total = 167350.2,
  totalLabel = "Total Saved",
  change = 12,
  changeLabel = "than last month.",
  segments = 14,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: BudgetAllocationChartProps) {
  const [periodValue, setPeriod] = useControllableState<string>({
    value: periodProp,
    defaultValue: defaultPeriod ?? periods[0]?.value ?? "",
    onChange: onPeriodChange,
  })
  const current = periods.find((p) => p.value === periodValue) ?? periods[0]
  const saved = current?.saved ?? 0
  const target = current?.target ?? 0
  const n = Math.max(1, Math.round(segments))
  const lit = litSegments(saved, target, n)
  const { arcs, pitch } = React.useMemo(() => gaugeSegments(n), [n])

  // The gauge keeps Figma's size and shrinks with a card too narrow for the ring.
  const [gaugeRef, gauge] = useChartSize<HTMLDivElement>({ width: GAUGE_WIDTH, height: GAUGE_HEIGHT })
  const scale = Math.min(1, ((gauge.width || GAUGE_WIDTH) + 1) / SIZE)
  const ringLeft = `calc(50% - ${fixed((CENTER - OFFSET_X) * scale)}px)`
  const textTop = fixed((CENTER - TEXT_BOTTOM) * scale - TEXT_HEIGHT)

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  // the figures are whole amounts when they are whole, as in Figma ("$1,820")
  const wholeSaved = Number.isInteger(saved)
  const wholeTarget = Number.isInteger(target)
  const savedMoney = React.useCallback(
    (value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: wholeSaved ? 0 : undefined }),
    [locale, currency, wholeSaved],
  )
  const targetMoney = React.useCallback(
    (value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: wholeTarget ? 0 : undefined }),
    [locale, currency, wholeTarget],
  )
  const signed = React.useCallback((value: number) => formatPercent(value, { locale, signDisplay: "exceptZero" }), [locale])
  const share = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])

  // The segment under the pointer (or picked with the keys). The last one is kept after the pointer leaves, so the
  // readout in the middle can fade out with its text; before any, the readout holds the last lit segment.
  const [inspect, setInspect] = React.useState({ segment: -1, on: false })
  const setInspected = (segment: number | null) =>
    setInspect((now) => (segment === null ? (now.on ? { ...now, on: false } : now) : now.on && now.segment === segment ? now : { segment, on: true }))
  const resting = Math.max(0, lit - 1)
  const k = inspect.segment >= 0 ? Math.min(inspect.segment, n - 1) : resting
  const active = inspect.on ? k : null
  const milestone = (target * (k + 1)) / n
  const toGo = Math.max(0, milestone - saved)
  const reached = toGo < 0.005

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const milestoneRef = React.useRef<HTMLParagraphElement>(null)
  const texts = { saved: savedMoney(saved), target: targetMoney(target), total: money(total), change: change !== null ? signed(change) : "" }
  // what the entrance's counters need when they run (another period may come in before it is done)
  const latest = React.useRef({ saved, target, total, change: change ?? 0, savedMoney, targetMoney, texts })
  useIsomorphicLayoutEffect(() => {
    latest.current = { saved, target, total, change: change ?? 0, savedMoney, targetMoney, texts }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement | SVGElement>(selector) ?? [])

  // New figures count from the previous ones.
  useCountUp(totalRef, total, money, { duration: 900 })
  useCountUp(changeRef, change ?? 0, signed, { duration: 800 })
  useCountUp(milestoneRef, milestone, money, { duration: 450 })

  // Entrance, once the card is in view: the figures rise in and count up, the segments rise out of the ring's middle
  // one after another from the start, then the saved ones light up along the ramp while the text in the middle comes in
  // and the total and its change count up.
  useChartEntrance(root, (timeline) => {
    const values = all('[data-slot="budget-allocation-chart-stat-value"]')
    const els = { total: totalRef.current, change: changeRef.current }
    const counter = { stats: 0, total: 0 }
    const count = () => {
      const now = latest.current
      if (values[0]) values[0].textContent = now.savedMoney(now.saved * counter.stats)
      if (values[1]) values[1].textContent = now.targetMoney(now.target * counter.stats)
      if (els.total) els.total.textContent = money(now.total * counter.total)
      if (els.change) els.change.textContent = signed(now.change * counter.total)
    }
    count()
    // every element is handed back to its classes when its tween ends (the segments dim and light by class)
    const back = releaseStyles("opacity", "transform")
    timeline
      .add(all('[data-slot="budget-allocation-chart-stat"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(90), onComplete: back }, 0)
      .add(counter, { stats: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 80)
    all('[data-slot="budget-allocation-chart-segment"]').forEach((segment, i) => {
      const mid = rad(arcs[i]?.mid ?? 0)
      timeline.add(
        segment,
        { opacity: { from: 0 }, translateX: { from: fixed(-RISE * Math.sin(mid)) }, translateY: { from: fixed(RISE * Math.cos(mid)) }, duration: 700, ease: "outExpo", onComplete: back },
        SEGMENTS_AT + i * SEGMENT_STAGGER,
      )
    })
    const litFills = all('[data-slot="budget-allocation-chart-fill"][data-lit]')
    if (litFills.length)
      timeline.add(litFills, { opacity: { from: 0 }, duration: 520, ease: "outQuad", delay: stagger(LIGHT_STAGGER), onComplete: releaseStyles("opacity") }, LIGHT_AT)
    timeline
      .add(all('[data-slot="budget-allocation-chart-total"] > *'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 700, ease: "outExpo", delay: stagger(90), onComplete: back }, 300)
      .add(counter, { total: [0, 1], duration: 1600, ease: "outExpo", onUpdate: count }, 300)
    return () => {
      const now = latest.current.texts
      if (values[0]) values[0].textContent = now.saved
      if (values[1]) values[1].textContent = now.target
      if (els.total) els.total.textContent = now.total
      if (els.change) els.change.textContent = now.change
    }
  })

  // Another period lights the segments now saved one after another, or drains the ones no longer saved from the end
  // back; the ramp's colours shift along (a CSS transition). A new number of segments is laid out without a sweep.
  const lastLit = React.useRef({ lit, n })
  useIsomorphicLayoutEffect(() => {
    const before = lastLit.current
    lastLit.current = { lit, n }
    if (reduced || before.n !== n || before.lit === lit) return
    const fills = all('[data-slot="budget-allocation-chart-fill"]')
    if (lit > before.lit) {
      animate(fills.slice(before.lit, lit), { opacity: [0, 1], duration: 480, ease: "outQuad", delay: stagger(55), onComplete: releaseStyles("opacity") })
      return
    }
    const drained = fills.slice(lit, before.lit).reverse()
    // they are already hidden by React: keep them lit while they drain
    utils.set(drained, { opacity: 1 })
    animate(drained, { opacity: [1, 0], duration: 380, ease: "inQuad", delay: stagger(55), onComplete: releaseStyles("opacity") })
  }, [lit, n, reduced])

  // The gauge is a slider over the segments: the pointer or the arrow keys pick one, and the middle tells what it
  // stands for. Pointer positions are in the ring's own pixels (the card may shrink the ring; the live demo may zoom).
  const segmentAt = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const unit = (box.width || 1) / SIZE
    const x = (event.clientX - box.left) / unit - CENTER
    const y = (event.clientY - box.top) / unit - CENTER
    const r = Math.hypot(x, y)
    if (r < INNER - HIT_INSIDE || r > OUTER + HIT_OUTSIDE) return null
    const angle = (Math.atan2(x, -y) * 180) / Math.PI
    return Math.min(n - 1, Math.max(0, Math.round((angle - arcs[0].mid) / pitch)))
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setInspected(null)
      return
    }
    const at = active ?? resting
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setInspected(Math.min(n - 1, Math.max(0, next)))
  }
  const valueText = (i: number) => {
    const amount = (target * (i + 1)) / n
    const left = Math.max(0, amount - saved)
    return `${share(((i + 1) / n) * 100)} of the target, ${money(amount)}: ${left >= 0.005 ? `${money(left)} to go` : "reached"}`
  }

  const changePeriod = (next: string) => {
    if (next === current?.value || !periods.some((p) => p.value === next)) return
    setPeriod(next)
  }
  const down = change !== null && change < 0

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-heading-01-semibold -my-0.5 min-w-0 flex-1 truncate py-0.5 text-fg-loud">{title}</p>
        <div className="flex shrink-0 items-center gap-3">
          <ChartMenu>
            <ChartMenuTrigger {...{ asChild: true }}>
              <ChartButton corner="rounded" aria-label={`Period: ${current?.label ?? ""}`} className={cn("group/trigger text-fg-normal", RING)}>
                <CalendarSolidIcon />
                {current?.label ?? ""}
                <ChevronDownIcon className="transition-transform duration-200 group-data-[state=open]/trigger:rotate-180" />
              </ChartButton>
            </ChartMenuTrigger>
            <ChartMenuContent>
              <ChartMenuRadioGroup value={current?.value ?? ""} onValueChange={changePeriod}>
                {periods.map((p) => (
                  <ChartMenuRadioItem key={p.value} value={p.value}>
                    {p.label}
                  </ChartMenuRadioItem>
                ))}
              </ChartMenuRadioGroup>
            </ChartMenuContent>
          </ChartMenu>
          <ChartButton corner="rounded" size="icon" aria-label="More options" onClick={onMoreClick} className={RING}>
            <DotsHorizontalIcon />
          </ChartButton>
        </div>
      </div>

      {/* Figma "Stats": two equal columns 24px apart, each centred */}
      <div className="flex gap-6">
        <Stat label={savedLabel} swatch="bg-primary-green-500" value={saved} format={savedMoney} />
        <Stat label={targetLabel} swatch="bg-surface-soft" value={target} format={targetMoney} />
      </div>

      <div ref={gaugeRef} data-slot="budget-allocation-chart-gauge" className="relative shrink-0" style={{ height: fixed(GAUGE_HEIGHT * scale) }}>
        {/* Figma "Donut Segments": the ring runs on below the gauge, where the card's edge cuts it off */}
        <svg
          aria-hidden
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="pointer-events-none absolute top-0 overflow-visible"
          style={{ left: ringLeft, width: fixed(SIZE * scale), height: fixed(SIZE * scale) }}
        >
          {arcs.map((arc, i) => {
            const d = sectorPath(INNER, OUTER, rad(arc.a0), rad(arc.a1), { center: CENTER, corner: CORNER })
            const isLit = i < lit
            // inspecting a segment past the saved ones tints the segments on the way to it; one among them dims the
            // saved segments after it
            const onTheWay = active !== null && !isLit && i <= active
            const dimmed = active !== null && isLit && i > active
            return (
              <g key={i} data-slot="budget-allocation-chart-segment">
                {/* Background/Soft under every segment… */}
                <path
                  data-slot="budget-allocation-chart-track"
                  d={d}
                  className={cn("transition-[fill] duration-200 motion-reduce:transition-none", onTheWay ? ON_THE_WAY : "fill-surface-soft")}
                />
                {/* …and the saved ones in their green */}
                <path
                  data-slot="budget-allocation-chart-fill"
                  data-lit={isLit || undefined}
                  d={d}
                  style={{ fill: rampColor(i, lit) }}
                  className={cn(
                    "transition-[fill,fill-opacity] duration-300 motion-reduce:transition-none",
                    isLit ? "opacity-100" : "opacity-0",
                    dimmed && "[fill-opacity:0.35]",
                  )}
                />
              </g>
            )
          })}
        </svg>

        {/* Figma "Total Saved Stat": the label, the total and its change, centred over the ring's middle */}
        <div
          data-slot="budget-allocation-chart-total"
          className={cn(
            "pointer-events-none absolute inset-x-0 flex flex-col items-center transition-opacity duration-200 motion-reduce:transition-none",
            active !== null ? "opacity-0" : "opacity-100",
          )}
          style={{ top: textTop, gap: TEXT_GAP }}
        >
          {/* Body/03 Regular in Figma's 22px box */}
          <p className="typo-body-03-regular hug-w leading-[22px] whitespace-nowrap text-fg-soft">{totalLabel}</p>
          <p ref={totalRef} className="typo-heading-03-semibold hug-w whitespace-nowrap text-fg-loud">
            {texts.total}
          </p>
          {change !== null && (
            // Figma's 21px box sets the 16px line 1.5px under its middle (Chrome rounds it to 2px)
            <p className="typo-label-03-regular h-[21px] leading-[24px] whitespace-nowrap text-fg-soft">
              <span ref={changeRef} className={cn("font-medium transition-colors duration-300", down ? "text-error-500" : "text-primary-green-500")}>
                {texts.change}
              </span>{" "}
              {changeLabel}
            </p>
          )}
        </div>

        {/* While a segment is inspected: its share of the target, its amount and what is left to save up to it */}
        <div
          aria-hidden
          data-slot="budget-allocation-chart-readout"
          className={cn(
            "pointer-events-none absolute inset-x-0 flex flex-col items-center transition-opacity duration-200 motion-reduce:transition-none",
            active !== null ? "opacity-100" : "opacity-0",
          )}
          style={{ top: textTop, gap: TEXT_GAP }}
        >
          <p className="typo-body-03-regular hug-w leading-[22px] whitespace-nowrap text-fg-soft">{`${share(((k + 1) / n) * 100)} of target`}</p>
          <p ref={milestoneRef} className="typo-heading-03-semibold hug-w whitespace-nowrap text-fg-loud">
            {money(milestone)}
          </p>
          <p className="typo-label-03-regular h-[21px] leading-[24px] whitespace-nowrap text-fg-soft">
            {reached ? (
              <span className="font-medium text-primary-green-500">Reached</span>
            ) : (
              <>
                <span className="font-medium text-fg-normal">{money(toGo)}</span> to go
              </>
            )}
          </p>
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label={`${savedLabel}: ${money(saved)} of ${money(target)}`}
          aria-orientation="horizontal"
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={(active ?? resting) + 1}
          aria-valuetext={valueText(active ?? resting)}
          data-slot="budget-allocation-chart-scrubber"
          onPointerMove={(event) => setInspected(segmentAt(event))}
          onPointerDown={(event) => setInspected(segmentAt(event))}
          onPointerLeave={(event) => {
            // a touch keeps its segment until the gauge loses focus
            if (event.pointerType === "mouse") setInspected(null)
          }}
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) setInspected(resting)
          }}
          onBlur={() => setInspected(null)}
          onKeyDown={onKeyDown}
          className={cn("absolute top-0 cursor-pointer touch-pan-y outline-none focus-visible:ring-2", RING)}
          // the ring's top half: the card cuts off the rest
          style={{
            left: ringLeft,
            width: fixed(SIZE * scale),
            height: fixed(CENTER * scale),
            borderRadius: `${fixed(CENTER * scale)}px ${fixed(CENTER * scale)}px 0 0`,
          }}
        />
      </div>
    </ChartCard>
  )
}

export { BudgetAllocationChart, sampleBudgetAllocationPeriods, type BudgetAllocationChartProps, type BudgetAllocationPeriod }
