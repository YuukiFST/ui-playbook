"use client"

import { animate, stagger, utils } from "animejs"
import * as React from "react"

import { ChartCard } from "@/components/ui/chart-card"
import { ArrowCircleDownIcon, ArrowCircleUpIcon, DotsHorizontalIcon, LockIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { formatCurrency, formatDay, formatNumber, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

type TotalBalanceChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The label over the balance; also the card's accessible name. */
  title?: string
  /** The locked balance. */
  balance?: number
  /** The balance's change in percent: green with an arrow up, red with an arrow down. */
  change?: number | null
  /** The lowest yearly rate, in percent: the first pill ("min 8.6% APR"). `null` hides it. */
  apr?: number | null
  /** What the balance has earned so far: the second pill ("earned +457.97"). `null` hides it. */
  earned?: number | null
  /** When the lock started, as an ISO date ("2025-11-20"). */
  lockedAt?: string
  /** When it unlocks, as an ISO date: the date under the meter. */
  unlockAt?: string
  /** Today, as an ISO date: the maturity is how far it is from `lockedAt` to `unlockAt`. */
  asOf?: string
  /** The maturity in percent, when it doesn't follow the dates. */
  maturity?: number
  /** How many bars the meter has, from 0% to 100%; each lights up once its share of the lock has passed. */
  bars?: number
  /** The percentages over the meter; their bars are the taller, narrower ones. */
  ticks?: number[]
  /** The label over the unlock date. */
  unlockLabel?: string
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

// Figma geometry ("Total Balance Chart" 1473:83548)
const METER_WIDTH = 480
const METER_HEIGHT = 96 // the tick bars: 8 × 96…
const TICK_WIDTH = 8
const BAR_WIDTH = 12 // …the others 12 × 80, bottom-aligned and spread from edge to edge (8px apart at 480px)…
const BAR_HEIGHT = 80
const MIN_GAP = 2 // …and at least 2px apart: on a narrow card they narrow instead
const TIP_GAP = 8 // the tooltip ends 8px above the tick bars
const TIP_PADDING_X = 24 // its 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const BARS_AT = 300
const BAR_STAGGER = 18
const FILL_AT = 650
const FILL_STAGGER = 70
const DAY = 86_400_000
const RING = "focus-visible:ring-primary-green-500/40" // the card's focus rings are green
const TICKS = [0, 50, 100]
// Figma "Bar": a pill with a 1px ring (a spread-only drop shadow) and a white inner shadow (spread 1; radius 3 on the
// green bars, 4 on the grey ones). Figma paints later effects on top; CSS paints the first shadow on top.
const GREEN = "bg-primary-green-500 shadow-[inset_0_0_2.7px_1px_rgb(255_255_255/0.28),0_0_0_1px_#119d46]"
const GREEN_DIM = "bg-primary-green-500/35 shadow-[inset_0_0_2.7px_1px_rgb(255_255_255/0.28),0_0_0_1px_rgb(17_157_70/0.35)]"
const GREY = "bg-surface-subdued shadow-[inset_0_0_3.6px_1px_rgb(255_255_255/0.6),0_0_0_1px_var(--surface-subdued)]"
const ON_THE_WAY = "bg-primary-green-100 shadow-[inset_0_0_3.6px_1px_rgb(255_255_255/0.6),0_0_0_1px_var(--primary-green-100)]"

/** Midnight UTC of an ISO date, in ms (NaN for text that isn't one). */
const dayTime = (date: string) => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date)

/** How far `asOf` is from `lockedAt` to `unlockAt`, in percent (0–100). */
function maturityOf(lockedAt: string, unlockAt: string, asOf: string) {
  const start = dayTime(lockedAt)
  const end = dayTime(unlockAt)
  const now = dayTime(asOf)
  if (![start, end, now].every(Number.isFinite) || !(end > start)) return 0
  return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100))
}

type MeterBar = { x: number; width: number; height: number; tick: boolean; value: number }

/**
 * The meter: `count` bars from 0% to 100%, each bar standing for its share of the lock (k / (count − 1)). The bars of
 * the ticks are 8 × 96, the others 12 × 80; they are spread from edge to edge, whole pixels apart.
 */
function layoutMeter(width: number, count: number, ticks: number[]) {
  const n = Math.max(2, Math.round(count))
  const tickBars = new Set(ticks.map((tick) => Math.round((Math.min(Math.max(tick, 0), 100) / 100) * (n - 1))))
  const widths = Array.from({ length: n }, (_, i) => (tickBars.has(i) ? TICK_WIDTH : BAR_WIDTH))
  const total = widths.reduce((sum, w) => sum + w, 0)
  const scale = Math.min(1, Math.max(0, width - (n - 1) * MIN_GAP) / total)
  const scaled = widths.map((w) => Math.max(1, Math.round(w * scale)))
  const gap = (width - scaled.reduce((sum, w) => sum + w, 0)) / (n - 1)
  let x = 0
  const bars: MeterBar[] = scaled.map((w, i) => {
    const bar = { x: Math.round(x), width: w, height: tickBars.has(i) ? METER_HEIGHT : BAR_HEIGHT, tick: tickBars.has(i), value: (i / (n - 1)) * 100 }
    x += w + gap
    return bar
  })
  return { n, bars }
}

/** How many bars are lit: each one once its share of the lock has passed. */
function litBars(maturity: number, n: number) {
  if (!(maturity >= 0)) return 0
  return Math.min(n, Math.floor((maturity / 100) * (n - 1) + 1e-9) + 1)
}

const relativeFormats = new Map<string, Intl.RelativeTimeFormat>()
/** 28 → "in 28 days", -3 → "3 days ago", 0 → "today". */
function relativeDays(days: number, locale: string) {
  let format = relativeFormats.get(locale)
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
    relativeFormats.set(locale, format)
  }
  return format.format(days, "day")
}

/**
 * "Total Balance Chart" from the Keitoto library: a locked balance with its change, its minimum APR and what it has
 * earned, and a maturity meter of 25 pill bars from 0 to 100, green up to how far the lock has run, over the unlock
 * date and the maturity. Hover, drag or arrow along the meter: each bar shows the date its share of the lock is
 * reached and how far that is from today, the bars on the way to it light up pale green and the passed ones after it
 * dim. Animated with anime.js: the balance counts up, the badge and the pills pop in, the bars rise from left to right,
 * then the passed ones turn green one after another while the maturity counts along; new figures fill or empty the
 * bars while the numbers count.
 */
function TotalBalanceChart({
  title = "Total balance",
  balance = 357835.58,
  change = 2.64,
  apr = 8.6,
  earned = 457.97,
  lockedAt = "2025-11-20",
  unlockAt = "2026-05-20",
  asOf = "2026-01-22",
  maturity: maturityProp,
  bars = 25,
  ticks = TICKS,
  unlockLabel = "Unlock at",
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: TotalBalanceChartProps) {
  const maturity = Math.min(100, Math.max(0, maturityProp ?? maturityOf(lockedAt, unlockAt, asOf)))
  const [meterRef, meter] = useChartSize<HTMLDivElement>({ width: METER_WIDTH, height: METER_HEIGHT })
  const width = meter.width || METER_WIDTH
  const { n, bars: layout } = React.useMemo(() => layoutMeter(width, bars, ticks), [width, bars, ticks])
  const lit = litBars(maturity, n)

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const changeText = React.useCallback((value: number) => formatPercent(Math.abs(value), { locale, minimumFractionDigits: 2 }), [locale])
  const share = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])
  const aprText = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 2 }), [locale])
  const earnedText = React.useCallback(
    (value: number) => formatNumber(value, { locale, signDisplay: "always", minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    [locale],
  )
  const tickText = (tick: number) => formatNumber(tick, { locale, maximumFractionDigits: 1 })

  // When each bar's share of the lock is reached (the dates in whole days) and how far that is from today.
  const start = dayTime(lockedAt)
  const end = dayTime(unlockAt)
  const today = dayTime(asOf)
  const dated = Number.isFinite(start) && Number.isFinite(end) && end > start
  const barDay = (value: number) => Math.round((start + ((end - start) * value) / 100) / DAY) * DAY
  const barDate = (value: number) => formatDay(new Date(barDay(value)).toISOString(), { month: "short", day: "numeric", year: "numeric" }, locale)
  const barWhen = (value: number) => (Number.isFinite(today) ? relativeDays(Math.round((barDay(value) - today) / DAY), locale) : "")

  // The bar under the pointer (or picked with the keys) and what it stands for. The last one is kept after the pointer
  // leaves, so the tooltip can fade out with its text.
  const [inspect, setInspect] = React.useState({ bar: -1, on: false })
  const setInspected = (bar: number | null) => setInspect((current) => (bar === null ? { ...current, on: false } : { bar, on: true }))
  const k = inspect.bar >= 0 ? Math.min(inspect.bar, n - 1) : null
  const active = inspect.on ? k : null
  const inspected = k !== null ? layout[k] : undefined
  const tooltip = inspected
    ? dated
      ? { date: barDate(inspected.value), value: [share(inspected.value), barWhen(inspected.value)].filter(Boolean).join(" · ") }
      : { date: "Maturity", value: share(inspected.value) }
    : null
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 120, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipLeft = inspected ? Math.round(Math.min(Math.max(inspected.x + inspected.width / 2 - tipWidth / 2, 0), Math.max(0, width - tipWidth))) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const balanceRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const aprRef = React.useRef<HTMLSpanElement>(null)
  const earnedRef = React.useRef<HTMLSpanElement>(null)
  const maturityRef = React.useRef<HTMLSpanElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const texts = { balance: money(balance), change: changeText(change ?? 0), maturity: share(maturity) }
  // what the entrance's counters need when they run (new figures may come in before it is done)
  const latest = React.useRef({ balance, change: change ?? 0, maturity, texts })
  useIsomorphicLayoutEffect(() => {
    latest.current = { balance, change: change ?? 0, maturity, texts }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])

  // New figures count from the previous ones.
  useCountUp(balanceRef, balance, money, { duration: 900 })
  useCountUp(changeRef, change ?? 0, changeText, { duration: 800 })
  useCountUp(aprRef, apr ?? 0, aprText, { duration: 800 })
  useCountUp(earnedRef, earned ?? 0, earnedText, { duration: 800 })
  useCountUp(maturityRef, maturity, share, { duration: 800 })

  // Entrance, once the card is in view: the balance counts up, the badge pops with its arrow turning up, the pills come
  // in, the bars rise from left to right and the labels over them come in, then the passed bars turn green one after
  // another while the maturity counts along with them, and the unlock date and the lock come in.
  useChartEntrance(root, (timeline) => {
    const els = { balance: balanceRef.current, change: changeRef.current, maturity: maturityRef.current }
    const counter = { balance: 0, change: 0, fill: 0 }
    const count = () => {
      const now = latest.current
      if (els.balance) els.balance.textContent = money(now.balance * counter.balance)
      if (els.change) els.change.textContent = changeText(now.change * counter.change)
      if (els.maturity) els.maturity.textContent = share(now.maturity * counter.fill)
    }
    count()
    const fillSpan = Math.max(600, (lit - 1) * FILL_STAGGER + 400)
    timeline
      .add(counter, { balance: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 0)
      .add(all('[data-slot="total-balance-chart-heading"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad" }, 0)
      .add(all('[data-slot="total-balance-chart-badge"]'), { opacity: { from: 0 }, scale: { from: 0.8 }, duration: 550, ease: "outBack(1.8)" }, 250)
      .add(all('[data-slot="total-balance-chart-badge"] svg'), { translateY: { from: 3 }, rotate: { from: -90 }, duration: 700, ease: "outBack(1.6)" }, 300)
      .add(counter, { change: [0, 1], duration: 1100, ease: "outExpo", onUpdate: count }, 250)
      .add(all('[data-slot="total-balance-chart-pill"]'), { opacity: { from: 0 }, translateY: { from: 6 }, scale: { from: 0.94 }, duration: 550, ease: "outBack(1.4)", delay: stagger(80) }, 350)
      .add(all('[data-slot="total-balance-chart-bar"]'), { scaleY: { from: 0 }, duration: 650, ease: "outExpo", delay: stagger(BAR_STAGGER) }, BARS_AT)
      .add(all('[data-slot="total-balance-chart-tick"]'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(90) }, BARS_AT + 100)
      .add(all('[data-slot="total-balance-chart-fill"][data-lit]'), { opacity: { from: 0 }, scaleY: { from: 0.6 }, duration: 550, ease: "outBack(1.6)", delay: stagger(FILL_STAGGER) }, FILL_AT)
      .add(counter, { fill: [0, 1], duration: fillSpan, ease: "outQuad", onUpdate: count }, FILL_AT)
      .add(all('[data-slot="total-balance-chart-footer"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(90) }, 500)
      .add(all('[data-slot="total-balance-chart-lock"]'), { scale: { from: 0.4 }, rotate: { from: -20 }, duration: 600, ease: "outBack(2)" }, FILL_AT + fillSpan - 250)
    return () => {
      const now = latest.current.texts
      if (els.balance) els.balance.textContent = now.balance
      if (els.change) els.change.textContent = now.change
      if (els.maturity) els.maturity.textContent = now.maturity
    }
  })

  // A new maturity lights the bars it has passed one after another, or empties the ones it no longer has, from the end
  // back. A new number of bars is laid out again without a sweep.
  const lastLit = React.useRef({ lit, n })
  useIsomorphicLayoutEffect(() => {
    const before = lastLit.current
    lastLit.current = { lit, n }
    if (reduced || before.n !== n || before.lit === lit) return
    const fills = all('[data-slot="total-balance-chart-fill"]')
    if (lit > before.lit) {
      animate(fills.slice(before.lit, lit), { opacity: [0, 1], scaleY: [0.6, 1], duration: 500, ease: "outBack(1.6)", delay: stagger(45), onComplete: releaseStyles("opacity", "transform") })
      return
    }
    const emptied = fills.slice(lit, before.lit).reverse()
    // they are already hidden by React: keep them up while they fade back to grey
    utils.set(emptied, { opacity: 1 })
    animate(emptied, { opacity: [1, 0], duration: 380, ease: "inQuad", delay: stagger(45), onComplete: releaseStyles("opacity", "transform") })
  }, [lit, n, reduced])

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

  // The meter is a slider over the bars: the pointer or the arrow keys pick one, and its tooltip says when it is reached.
  const barAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    let best = 0
    layout.forEach((bar, i) => {
      if (Math.abs(bar.x + bar.width / 2 - x) < Math.abs(layout[best].x + layout[best].width / 2 - x)) best = i
    })
    return best
  }
  const resting = Math.max(0, lit - 1)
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
    const bar = layout[i]
    if (!bar) return undefined
    return dated ? `${share(bar.value)} maturity, ${barDate(bar.value)}${Number.isFinite(today) ? `, ${barWhen(bar.value)}` : ""}` : `${share(bar.value)} maturity`
  }

  const down = change !== null && change < 0
  const ChangeIcon = down ? ArrowCircleDownIcon : ArrowCircleUpIcon
  const unlockDate = formatDay(unlockAt, { month: "short", day: "numeric", year: "numeric" }, locale)

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-7", className)} {...props}>
      {/* Figma lays the stat and the ⋯ icon 80px apart; 16px here, the same at Figma's width */}
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-col gap-3">
            <p data-slot="total-balance-chart-heading" className="typo-label-02-medium -my-0.5 truncate py-0.5 text-fg-soft">
              {title}
            </p>
            <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
              <p ref={balanceRef} className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
                {texts.balance}
              </p>
              {change !== null && (
                <span
                  data-slot="total-balance-chart-badge"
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
              )}
            </div>
          </div>
          {(apr !== null || earned !== null) && (
            <div className="flex flex-wrap items-center gap-1">
              {apr !== null && (
                <span data-slot="total-balance-chart-pill" className="typo-label-02-medium hug-w rounded-full bg-surface-soft px-2.5 py-[7px] whitespace-nowrap text-fg-normal">
                  min <span ref={aprRef}>{aprText(apr)}</span> APR
                </span>
              )}
              {earned !== null && (
                <span data-slot="total-balance-chart-pill" className="typo-label-02-medium hug-w rounded-full bg-surface-soft px-2.5 py-[7px] whitespace-nowrap text-fg-normal">
                  earned <span ref={earnedRef}>{earnedText(earned)}</span>
                </span>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="More options"
          onClick={onMoreClick}
          className={cn("size-6 shrink-0 cursor-pointer rounded-md text-fg-soft outline-none transition-colors duration-200 hover:text-fg-normal focus-visible:ring-2", RING)}
        >
          <DotsHorizontalIcon />
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {/* Figma "X Axis Labels": 0 at the meter's left end, 100 at its right end, the others centred on their bars; the
            ones the maturity has reached in green */}
        <div aria-hidden className="relative h-3.5">
          {ticks.map((tick) => {
            const bar = layout[Math.round((Math.min(Math.max(tick, 0), 100) / 100) * (n - 1))]
            const style: React.CSSProperties = tick <= 0 ? { left: 0 } : tick >= 100 ? { right: 0 } : { left: bar ? bar.x + bar.width / 2 : (tick / 100) * width }
            return (
              <span key={tick} className={cn("absolute top-0", tick > 0 && tick < 100 && "-translate-x-1/2")} style={style}>
                <span
                  data-slot="total-balance-chart-tick"
                  className={cn("typo-label-02-regular block whitespace-nowrap transition-colors duration-300", tick <= maturity ? "text-primary-green-500" : "text-fg-soft")}
                >
                  {tickText(tick)}
                </span>
              </span>
            )
          })}
        </div>

        <div
          ref={meterRef}
          role="slider"
          tabIndex={0}
          aria-label={`Maturity: ${share(maturity)}${unlockDate ? `, unlocks ${unlockDate}` : ""}`}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={active ?? resting}
          aria-valuetext={valueAt(active ?? resting)}
          data-slot="total-balance-chart-meter"
          onPointerMove={(event) => setInspected(barAt(event))}
          onPointerLeave={() => setInspected(null)}
          onPointerDown={(event) => setInspected(barAt(event))}
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) setInspected(resting)
          }}
          onBlur={() => setInspected(null)}
          onKeyDown={onKeyDown}
          className={cn("relative shrink-0 cursor-pointer touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-offset-2", RING)}
          style={{ height: METER_HEIGHT }}
        >
          {layout.map((bar, i) => {
            // inspecting a bar past the lit ones lights the bars on the way to it; one among them dims the lit bars
            // after it
            const onTheWay = active !== null && i >= lit && i <= active
            const after = active !== null && i < lit && i > active
            return (
              <span
                key={i}
                aria-hidden
                data-slot="total-balance-chart-bar"
                className={cn("absolute bottom-0 origin-bottom rounded-full transition-[background-color,box-shadow] duration-200", onTheWay ? ON_THE_WAY : GREY)}
                style={{ left: bar.x, width: bar.width, height: bar.height }}
              >
                {/* …and green once its share of the lock has passed */}
                <span
                  data-slot="total-balance-chart-fill"
                  data-lit={i < lit || undefined}
                  className={cn(
                    "absolute inset-0 origin-bottom rounded-full transition-[background-color,box-shadow] duration-200",
                    i < lit ? "opacity-100" : "opacity-0",
                    after ? GREEN_DIM : GREEN,
                  )}
                />
              </span>
            )
          })}

          {tooltip && (
            <div
              ref={tipRef}
              aria-hidden
              data-slot="total-balance-chart-tooltip"
              className={cn(
                "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud px-3 py-2 whitespace-nowrap",
                // Figma paints later effects on top; CSS paints the first shadow on top
                "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                active !== null ? "opacity-100" : "opacity-0",
              )}
              style={{ left: tipLeft, top: -tipHeight - TIP_GAP }}
            >
              <ChartTooltipLines label={tooltip.date} value={tooltip.value} />
            </div>
          )}
          {/* the same lines, measured to place the tooltip */}
          {tooltip && (
            <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
              <ChartTooltipLines label={tooltip.date} value={tooltip.value} />
            </span>
          )}
        </div>
      </div>

      {/* Figma lays the date and the maturity 28px apart, bottom-aligned */}
      <div className="flex flex-wrap items-end justify-between gap-x-7 gap-y-3">
        <div data-slot="total-balance-chart-footer" className="flex min-w-0 flex-col gap-2">
          <p className="typo-label-01-medium hug-w whitespace-nowrap text-fg-soft">{unlockLabel}</p>
          <p className="typo-heading-01-semibold hug-w whitespace-nowrap text-fg-loud">{unlockDate}</p>
        </div>
        <p data-slot="total-balance-chart-footer" className="flex shrink-0 items-center gap-2 text-primary-green-500">
          <LockIcon data-slot="total-balance-chart-lock" className="shrink-0" />
          <span className="typo-label-03-medium hug-w whitespace-nowrap">
            <span ref={maturityRef}>{texts.maturity}</span> maturity
          </span>
        </p>
      </div>
    </ChartCard>
  )
}

export { TotalBalanceChart, type TotalBalanceChartProps }
