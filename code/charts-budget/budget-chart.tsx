"use client"

import { animate, utils } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { DotsHorizontalIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

type BudgetChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** What has been spent in the period. */
  spent?: number
  /** The period's spending limit. */
  limit?: number
  /** The label before the spent amount. */
  spentLabel?: string
  /** The label before the limit (also the tooltips' "of the limit"). */
  limitLabel?: string
  /**
   * The advice next to the button. By default it follows the share of the limit spent (`budgetMessage`): well within
   * the limit, past half of it, close to it (from 80%), at it and over it.
   */
  message?: React.ReactNode
  /** How many columns the meter has; each one lights when another equal share of the limit is spent. */
  columns?: number
  /** The button's text. */
  detailsLabel?: string
  /** Called by the "Details" button. */
  onDetailsClick?: () => void
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
  /** Fraction digits of the amounts; whole dollars like Figma by default. */
  fractionDigits?: number
}

// Figma geometry ("Budget Chart" 1473:76306)
const METER_WIDTH = 556
const CELL = 12 // a column is two 12px cells with 3px corners, 4px apart…
const GAP = 4
const ROWS = 2
const RADIUS = 3
const MIN_GAP = 1 // …and the columns narrow when there isn't room for 1px between them
const METER_HEIGHT = ROWS * CELL + (ROWS - 1) * GAP
const TIP_GAP = 8 // the tooltip ends 8px above the meter
const TIP_PADDING_X = 24 // its 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const CLOSE = 0.8 // from this share of the limit the default advice says it is close
const LIT_AT = 300
const COLUMN_STAGGER = 32
const ROW_STAGGER = 16
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange

// The Figma card: $1,657 spent of a $5,000 limit.
const sampleBudget = { spent: 1657, limit: 5000 }

const round = (n: number) => Math.round(n * 1000) / 1000
const plainLabel = (label: string) => label.replace(/\s*:\s*$/, "")

/**
 * The default advice for what has been spent: [first line, second line]. Figma's "You’re getting close to your limit /
 * consider slowing down spending" is the one from 80% of the limit.
 */
function budgetMessage(spent: number, limit: number, money: (value: number) => string): [string, string] {
  if (spent > limit) return [`You’re ${money(spent - limit)} over your limit`, "hold off on new spending for now"]
  const share = limit > 0 ? spent / limit : 0
  if (limit > 0 && share >= 1) return ["You’ve reached your limit", "hold off on new spending for now"]
  if (share >= CLOSE) return ["You’re getting close to your limit", "consider slowing down spending"]
  if (share >= 0.5) return ["You’ve used more than half your limit", "keep an eye on your spending"]
  return ["You’re well within your limit", `${money(Math.max(0, limit - spent))} left to spend`]
}

/** The advice's tier, so a new one can fade its text in. */
const tierOf = (spent: number, limit: number) => (spent > limit ? 4 : limit > 0 && spent >= limit ? 3 : spent >= CLOSE * limit ? 2 : spent >= 0.5 * limit ? 1 : 0)

/** The columns' left edges: spread from edge to edge, 12px wide while there is room for 1px between them. */
function layoutMeter(width: number, count: number) {
  const n = Math.max(1, Math.round(count))
  const cell = round(Math.max(1, Math.min(CELL, (width - (n - 1) * MIN_GAP) / n)))
  const pitch = n > 1 ? (width - cell) / (n - 1) : 0
  const xs = Array.from({ length: n }, (_, i) => round(n > 1 ? i * pitch : (width - cell) / 2))
  return { n, cell, pitch, xs }
}

/**
 * How many columns are lit: each one once its share of the limit is spent, so Figma's $1,657 of $5,000 (11.6 of 35
 * columns) lights 11. Over the limit every column is lit.
 */
function litColumns(spent: number, limit: number, n: number) {
  if (!(spent > 0)) return 0
  if (!(limit > 0)) return n
  return Math.min(n, Math.floor((spent / limit) * n + 1e-9))
}

/**
 * "Budget Chart" from the Keitoto library: what has been spent against the period's limit, a meter of 35 orange
 * columns (two cells high; each one lights when another 35th of the limit is spent), and a line of advice that follows
 * the spending, next to a "Details" button. Hover, drag or arrow along the meter: each column shows what it stands for
 * and how much can still be spent before it. Over the limit the meter turns red. Animated with anime.js: the empty
 * cells fade in, the spent columns light up one after another while the amount counts up, and the advice rises in; new
 * amounts light columns up or put them out from the end back while the numbers count.
 */
function BudgetChart({
  title = "Budget",
  spent = sampleBudget.spent,
  limit = sampleBudget.limit,
  spentLabel = "Spent :",
  limitLabel = "Limit :",
  message: messageProp,
  columns = 35,
  detailsLabel = "Details",
  onDetailsClick,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  fractionDigits = 0,
  className,
  ...props
}: BudgetChartProps) {
  const [meterRef, meter] = useChartSize<HTMLDivElement>({ width: METER_WIDTH, height: METER_HEIGHT })
  const width = meter.width || METER_WIDTH
  const { n, cell, pitch, xs } = React.useMemo(() => layoutMeter(width, columns), [width, columns])
  const lit = litColumns(spent, limit, n)
  const over = spent > limit

  const money = React.useCallback(
    (value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: fractionDigits }),
    [locale, currency, fractionDigits],
  )
  const share = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])
  const [line1, line2] = budgetMessage(spent, limit, money)
  const tier = tierOf(spent, limit)
  const limitName = plainLabel(limitLabel).toLowerCase()

  // The column under the pointer (or picked with the keys) and what it stands for. The last one is kept after the
  // pointer leaves, so the tooltip can fade out with its text.
  const [inspect, setInspect] = React.useState({ column: -1, on: false })
  const setInspected = (column: number | null) => setInspect((current) => (column === null ? { ...current, on: false } : { column, on: true }))
  const k = inspect.column >= 0 ? Math.min(inspect.column, n - 1) : null
  const active = inspect.on ? k : null
  const describe = (i: number) => {
    const level = (limit * (i + 1)) / n
    const room = level - spent
    return {
      label: `${share(((i + 1) / n) * 100)} · ${money(level)}`,
      value: over && i === n - 1 ? `${money(spent - limit)} over the ${limitName}` : room > 0.005 ? `${money(room)} until here` : "Already spent",
    }
  }
  const tooltip = k !== null ? describe(k) : null
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 98, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipLeft = k !== null ? Math.round(Math.min(Math.max(xs[k] + cell / 2 - tipWidth / 2, 0), Math.max(0, width - tipWidth))) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const spentRef = React.useRef<HTMLParagraphElement>(null)
  const limitRef = React.useRef<HTMLParagraphElement>(null)
  const messageRef = React.useRef<HTMLParagraphElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const spentText = money(spent)
  // what the entrance's counter needs when it runs (new amounts may come in before it is done)
  const latest = React.useRef({ spent, spentText })
  useIsomorphicLayoutEffect(() => {
    latest.current = { spent, spentText }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement | SVGElement>(selector) ?? [])
  const at = (cellNode: unknown) => (cellNode as SVGElement).dataset

  // New amounts count from the previous ones.
  useCountUp(spentRef, spent, money, { duration: 900 })
  useCountUp(limitRef, limit, money, { duration: 900 })

  // Entrance, once the card is in view: the empty cells fade in from the left, then the spent columns light up one
  // after another (the lower cell a beat after the upper one) while the amount counts up, and the advice rises in
  // once they are lit.
  useChartEntrance(root, (timeline) => {
    const spentEl = spentRef.current
    const counter = { t: 0 }
    const count = () => {
      if (spentEl) spentEl.textContent = money(latest.current.spent * counter.t)
    }
    count()
    const litCells = all('[data-slot="budget-chart-cell-lit"][data-lit]')
    const sweep = Math.max(1, lit) * COLUMN_STAGGER
    timeline.add(
      all('[data-slot="budget-chart-cell"]'),
      {
        opacity: { from: 0 },
        scale: { from: 0.6 },
        duration: 450,
        ease: "outQuad",
        delay: (c: unknown) => Number(at(c).column) * 8 + Number(at(c).row) * ROW_STAGGER,
        // hand the cells back to their classes (another number of columns re-lays them out without a tween)
        onComplete: releaseStyles("opacity", "transform"),
      },
      0,
    )
    if (litCells.length)
      timeline.add(
        litCells,
        {
          opacity: { from: 0 },
          scale: { from: 0.4 },
          duration: 600,
          ease: "outBack(2.2)",
          delay: (c: unknown) => Number(at(c).column) * COLUMN_STAGGER + Number(at(c).row) * ROW_STAGGER,
          onComplete: releaseStyles("opacity", "transform"),
        },
        LIT_AT,
      )
    timeline
      .add(counter, { t: [0, 1], duration: sweep + 600, ease: "outCubic", onUpdate: count }, LIT_AT)
      .add(
        all('[data-slot="budget-chart-message"]'),
        { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") },
        LIT_AT + sweep + 150,
      )
    return () => {
      if (spentEl) spentEl.textContent = latest.current.spentText
    }
  })

  // New amounts light the columns that are now spent one after another, or put out the ones that no longer are, from
  // the end back. A new number of columns is laid out again without a sweep.
  const lastLit = React.useRef({ lit, n })
  useIsomorphicLayoutEffect(() => {
    const before = lastLit.current
    lastLit.current = { lit, n }
    if (reduced || before.n !== n || before.lit === lit) return
    const cells = all('[data-slot="budget-chart-cell-lit"]')
    const span = (from: number, to: number) => cells.filter((c) => Number(at(c).column) >= from && Number(at(c).column) < to)
    if (lit > before.lit) {
      const on = span(before.lit, lit)
      // set before the staggered tweens run, so no cell shows its new state while it waits
      utils.set(on, { opacity: 0, scale: 0.4 })
      animate(on, {
        opacity: 1,
        scale: 1,
        duration: 550,
        ease: "outBack(2.2)",
        delay: (c: unknown) => (Number(at(c).column) - before.lit) * COLUMN_STAGGER * 0.7 + Number(at(c).row) * ROW_STAGGER,
        onComplete: releaseStyles("opacity", "transform"),
      })
      return
    }
    // they are already hidden by React: keep them up while they go out
    const off = span(lit, before.lit)
    utils.set(off, { opacity: 1, scale: 1 })
    animate(off, {
      opacity: 0,
      scale: 0.4,
      duration: 380,
      ease: "inQuad",
      delay: (c: unknown) => (before.lit - 1 - Number(at(c).column)) * COLUMN_STAGGER * 0.7 + Number(at(c).row) * ROW_STAGGER,
      onComplete: releaseStyles("opacity", "transform"),
    })
  }, [lit, n, reduced])

  // A new tier of advice fades its text in.
  const lastTier = React.useRef(tier)
  useIsomorphicLayoutEffect(() => {
    const before = lastTier.current
    lastTier.current = tier
    const el = messageRef.current
    if (reduced || before === tier || !el || messageProp !== undefined) return
    animate(el, { opacity: [0, 1], translateY: [4, 0], duration: 450, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [tier, reduced])

  // The tooltip fades in over the inspected column and slides along when another column is inspected.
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

  // The meter is a slider over the columns: the pointer or the arrow keys pick one, and its tooltip says what it
  // stands for.
  const columnAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return n > 1 && pitch > 0 ? Math.min(n - 1, Math.max(0, Math.round((x - cell / 2) / pitch))) : 0
  }
  const resting = Math.max(0, lit - 1)
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setInspected(null)
      return
    }
    const from = active ?? resting
    const page = Math.max(1, Math.round(n / 10))
    const next = { ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1, PageUp: from + page, PageDown: from - page, Home: 0, End: n - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setInspected(Math.min(n - 1, Math.max(0, next)))
  }
  const valueText = (i: number) => {
    const level = (limit * (i + 1)) / n
    return `${share(((i + 1) / n) * 100)} of the ${limitName} (${money(level)}): ${describe(i).value.toLowerCase()}`
  }

  const radius = Math.min(RADIUS, cell / 2)

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-7", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-heading-02-semibold -my-1 min-w-0 truncate py-1 text-fg-loud">{title}</p>
        <ChartButton corner="rounded" size="icon" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 whitespace-nowrap">
          <div className="flex min-w-0 items-center gap-1">
            <p className="typo-label-02-medium hug-w text-fg-soft">{spentLabel}</p>
            <p ref={spentRef} className={cn("typo-label-02-medium hug-w transition-colors duration-300", over ? "text-error-500" : "text-fg-loud")}>
              {spentText}
            </p>
          </div>
          <div className="flex min-w-0 items-center gap-1">
            <p className="typo-label-02-medium hug-w text-fg-soft">{limitLabel}</p>
            <p ref={limitRef} className="typo-label-02-medium hug-w text-fg-loud">
              {money(limit)}
            </p>
          </div>
        </div>

        <div
          ref={meterRef}
          role="slider"
          tabIndex={0}
          aria-label={`${plainLabel(spentLabel)}: ${spentText} of ${money(limit)}`}
          aria-orientation="horizontal"
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={(active ?? resting) + 1}
          aria-valuetext={valueText(active ?? resting)}
          data-slot="budget-chart-meter"
          onPointerMove={(event) => setInspected(columnAt(event))}
          onPointerLeave={() => setInspected(null)}
          onPointerDown={(event) => setInspected(columnAt(event))}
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
              // inspecting a column past the spent ones tints the columns on the way to it; one among them dims the
              // spent columns after it
              const onTheWay = active !== null && i >= lit && i <= active
              const after = active !== null && i < lit && i > active
              return Array.from({ length: ROWS }, (_, row) => (
                <g key={`${i}-${row}`}>
                  {/* Figma "Bar": 12 × 12, 3px corners, Background/Disable… */}
                  <rect
                    data-slot="budget-chart-cell"
                    data-column={i}
                    data-row={row}
                    x={x}
                    y={row * (CELL + GAP)}
                    width={cell}
                    height={CELL}
                    rx={radius}
                    className={cn("origin-center transition-[fill] duration-200 [transform-box:fill-box]", onTheWay ? "fill-primary-orange-100" : "fill-surface-disable")}
                  />
                  {/* …and Primary/Orange/orange-500 once spent (Error/error-500 over the limit) */}
                  <rect
                    data-slot="budget-chart-cell-lit"
                    data-column={i}
                    data-row={row}
                    data-lit={i < lit || undefined}
                    x={x}
                    y={row * (CELL + GAP)}
                    width={cell}
                    height={CELL}
                    rx={radius}
                    className={cn(
                      "origin-center transition-[fill] duration-200 [transform-box:fill-box]",
                      i < lit ? "opacity-100" : "opacity-0",
                      over ? (after ? "fill-error-500/35" : "fill-error-500") : after ? "fill-primary-orange-500/35" : "fill-primary-orange-500",
                    )}
                  />
                </g>
              ))
            })}
          </svg>

          {tooltip && (
            <div
              ref={tipRef}
              aria-hidden
              data-slot="budget-chart-tooltip"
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
      </div>

      <div className="flex items-center gap-6">
        {/* Figma's two-line text box is 36px tall: its 132% lines sit 18px apart */}
        <p ref={messageRef} data-slot="budget-chart-message" className="typo-description-02-medium min-w-0 flex-1 leading-[18px] text-fg-normal">
          {messageProp ?? (
            <>
              {line1}
              <br />
              {line2}
            </>
          )}
        </p>
        <ChartButton variant="primary" corner="rounded" onClick={onDetailsClick} className={cn("[--chart-button-accent:var(--primary-orange-500)]", RING)}>
          {detailsLabel}
        </ChartButton>
      </div>
    </ChartCard>
  )
}

export { BudgetChart, budgetMessage, sampleBudget, type BudgetChartProps }
