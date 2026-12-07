"use client"

import { animate, stagger, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartCard } from "@/components/ui/chart-card"
import { CarIcon, HomeIcon, ShieldPlusIcon, ShoppingBagIcon, SlashDividerIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

type BudgetHealthCategory = {
  /** A unique key; `category` and `onCategoryChange` use it. */
  id: string
  /** Shown in the badge and the tooltip while the card shows the category, and read by screen readers ("Shopping"). */
  name: string
  /** The 14px glyph in its round tile. */
  icon: React.ReactNode
  /** What the category may spend in the period. */
  budget: number
  /** What it has spent so far. */
  spent: number
  /** The change in its utilization since the last period, in percentage points ("+3.25%" in green, "-1.40%" in red). */
  change?: number
}

/** The purple badge next to the title: a percentage and what it measures. */
type BudgetHealthBadge = {
  /** In percent (26.4 → "26.4%"). */
  value: number
  /** What the number is ("Expense ratio"): read by screen readers and shown on hover. */
  label: string
}

type BudgetHealthChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft text before the slash, like a breadcrumb ("Threshold"); "" shows the title alone. */
  section?: string
  /** The purple badge in the header; `null` hides it. */
  badge?: BudgetHealthBadge | null
  /** One round tile each under the meter: hover previews a category, click (or Enter) shows it, again shows them all. */
  categories?: BudgetHealthCategory[]
  /** The period's whole budget and what has been spent; the categories' sums by default. */
  budget?: number
  spent?: number
  /** The change in the whole budget's utilization since the last period, in percentage points. */
  change?: number
  /** In percent (39.3 → "39.3%"); `null` hides the stat. */
  savingRate?: number | null
  utilizationLabel?: string
  savingRateLabel?: string
  categoriesLabel?: string
  /** The category the card shows (its id), or null for the whole budget. */
  category?: string | null
  defaultCategory?: string | null
  onCategoryChange?: (category: string | null) => void
  /** The badge under the meter while the card shows the whole budget ("4 Categories"). */
  formatCount?: (count: number) => string
  /** The tooltip's name for the whole budget. */
  allLabel?: string
  locale?: string
  currency?: string
}

// Figma geometry ("Budget Health Chart" 1473:77061)
const METER_WIDTH = 556
const METER_HEIGHT = 32
const TICK = 4 // the grey ticks are 4px wide…
const PITCH = 6 // …2px apart, counted from the meter's right edge (93 places at 556px, the first one at 0)
const TRACK_TOP = 4 // the ticks and the fill are 24px tall, 4px under the marker's top
const TRACK_HEIGHT = 24
const MARKER = 4 // the marker is 4 × 32 at the fill's end
const RADIUS = 4 // the fill's left corners
const TIP_GAP = 8 // the tooltip ends 8px above the meter
const TIP_PADDING_X = 24 // its 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const AXIS = [0, 25, 50, 75, 100]
const FILL_AT = 450
const FILL_DURATION = 1300
const MORPH = 750
const RING = "focus-visible:ring-2 focus-visible:ring-primary-purple-500/40" // the card's focus rings are purple
const BADGE = "typo-label-01-medium hug-w shrink-0 overflow-hidden rounded-full bg-primary-purple-50 px-3 py-2 whitespace-nowrap text-primary-purple-500"

// The Figma card's four categories (shopping-bag-03, car-01, home-line, shield-plus). Their spending adds up to $2,950
// of $5,000: 59.0%, where Figma draws the fill (it ends 328px into the 556px meter).
const sampleBudgetHealthCategories: BudgetHealthCategory[] = [
  { id: "shopping", name: "Shopping", icon: <ShoppingBagIcon />, budget: 1200, spent: 890.4, change: 3.25 },
  { id: "transport", name: "Transport", icon: <CarIcon />, budget: 600, spent: 312.6, change: -1.4 },
  { id: "housing", name: "Housing", icon: <HomeIcon />, budget: 2500, spent: 1500, change: 0.85 },
  { id: "insurance", name: "Insurance", icon: <ShieldPlusIcon />, budget: 700, spent: 247, change: -2.1 },
]

// Figma's 26.4%, the number on Budget Plan's expense ratio badge in Figma
const sampleBudgetHealthBadge: BudgetHealthBadge = { value: 26.4, label: "Expense ratio" }

const round = (n: number) => Math.round(n * 1000) / 1000

/** The grey ticks' left edges, from the right edge in: every place but the first, where the marker sits at 0%. */
function tickPositions(width: number) {
  const places = Math.max(0, Math.floor((width - TICK) / PITCH))
  return Array.from({ length: places }, (_, j) => width - PITCH * j - TICK)
}

/**
 * Where the fill (and the marker on its end) stops for a share of the budget: on a tick's place, so the first grey
 * tick always starts 2px after the marker, the nearest place to the share (59% of 556px: 328). Only from 100% does the
 * fill run the whole meter; below it at least one tick stays grey.
 */
function fillEnd(width: number, ratio: number) {
  const places = Math.max(0, Math.floor((width - TICK) / PITCH))
  const grey = ratio >= 1 ? 0 : Math.min(places, Math.max(1, Math.round(((1 - Math.max(0, ratio)) * width) / PITCH)))
  return width - PITCH * grey
}

/** The fill up to the marker: 24px tall, its left corners round. It runs 2px under the marker so the two never seam. */
function barPath(end: number) {
  const right = round(end - MARKER / 2)
  if (right <= 0) return ""
  const r = round(Math.min(RADIUS, right / 2))
  const top = TRACK_TOP
  const bottom = TRACK_TOP + TRACK_HEIGHT
  return `M ${r} ${top} H ${right} V ${bottom} H ${r} A ${r} ${r} 0 0 1 0 ${bottom - r} V ${top + r} A ${r} ${r} 0 0 1 ${r} ${top} Z`
}

/**
 * "Budget Health Chart" from the Keitoto library: a breadcrumb title with a purple badge, the budget's utilization with
 * its change and the saving rate, a meter from 0% to 100% (a purple fill with a tall marker on its end, grey ticks for
 * what is left; red from 100%), and the budget's categories as round tiles. Hover a tile to preview its category, click
 * it (or Enter) to show it, again to show the whole budget; hover the meter for the amounts. Animated with anime.js: the
 * title steps in, the numbers count up, the ticks rise, the fill sweeps out to its value and the marker settles, the
 * tiles pop in; a new category sweeps the fill over while the numbers count and the badge swaps its text.
 */
function BudgetHealthChart({
  title = "Budget Health",
  section = "Threshold",
  badge = sampleBudgetHealthBadge,
  categories = sampleBudgetHealthCategories,
  budget: budgetProp,
  spent: spentProp,
  change = 1.16,
  savingRate = 39.3,
  utilizationLabel = "Budget Utilization",
  savingRateLabel = "Saving rate",
  categoriesLabel = "Budget categories",
  category: categoryProp,
  defaultCategory = null,
  onCategoryChange,
  formatCount,
  allLabel = "All categories",
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: BudgetHealthChartProps) {
  const [selectedId, setSelectedId] = useControllableState<string | null>({ value: categoryProp, defaultValue: defaultCategory, onChange: onCategoryChange })
  const [hoveredId, setHoveredId] = React.useState<string | null>(null)
  const [meterHovered, setMeterHovered] = React.useState(false)
  const selected = categories.find((item) => item.id === selectedId) ?? null
  const hovered = categories.find((item) => item.id === hoveredId) ?? null
  const shown = hovered ?? selected
  const totalBudget = budgetProp ?? categories.reduce((sum, item) => sum + item.budget, 0)
  const totalSpent = spentProp ?? categories.reduce((sum, item) => sum + item.spent, 0)
  const view = shown
    ? { name: shown.name, budget: shown.budget, spent: shown.spent, change: shown.change }
    : { name: allLabel, budget: totalBudget, spent: totalSpent, change }
  const utilization = view.budget > 0 ? (view.spent / view.budget) * 100 : 0
  const over = utilization > 100

  const [meterRef, meter] = useChartSize<HTMLDivElement>({ width: METER_WIDTH, height: METER_HEIGHT })
  const width = meter.width || METER_WIDTH
  const ticks = React.useMemo(() => tickPositions(width), [width])
  const end = fillEnd(width, utilization / 100)

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const share = React.useCallback((value: number) => formatPercent(value, { locale, minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale])
  const signedShare = React.useCallback((value: number) => formatPercent(value, { locale, signDisplay: "exceptZero", minimumFractionDigits: 2 }), [locale])
  const countText = formatCount ? formatCount(categories.length) : `${categories.length} ${categories.length === 1 ? "Category" : "Categories"}`
  const categoryBadge = shown ? shown.name : countText
  const tooltip = { label: view.name, value: `${money(view.spent)} of ${money(view.budget)}` }
  const tipShown = meterHovered || hovered !== null

  // The tooltip is centred over the marker (kept over the meter) and ends 8px above it. Its size is measured on an
  // invisible copy.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 150, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipLeftAt = (at: number, meterWidth: number, w: number) => Math.round(Math.min(Math.max(at - MARKER / 2 - w / 2, 0), Math.max(0, meterWidth - w)))

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const utilRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLParagraphElement>(null)
  const rateRef = React.useRef<HTMLParagraphElement>(null)
  const badgeValueRef = React.useRef<HTMLSpanElement>(null)
  const fillRef = React.useRef<SVGPathElement>(null)
  const markerRef = React.useRef<SVGRectElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const countBadgeRef = React.useRef<HTMLSpanElement>(null)
  const countTextRef = React.useRef<HTMLSpanElement>(null)
  const texts = {
    util: share(utilization),
    change: view.change !== undefined ? signedShare(view.change) : "",
    rate: savingRate !== null ? share(savingRate) : "",
    badge: badge ? share(badge.value) : "",
  }
  // what the animations need when they run (the card may be resized, or a tile hovered, while they play)
  const latest = React.useRef({ end, width, tipWidth, utilization, change: view.change ?? 0, savingRate: savingRate ?? 0, badge: badge?.value ?? 0, texts })
  useIsomorphicLayoutEffect(() => {
    latest.current = { end, width, tipWidth, utilization, change: view.change ?? 0, savingRate: savingRate ?? 0, badge: badge?.value ?? 0, texts }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])

  // Draws the fill (and moves the marker and the tooltip) to end at `at`, the way the entrance and the morphs paint it.
  const drawn = React.useRef(end)
  const draw = (at: number) => {
    const { width, tipWidth } = latest.current
    drawn.current = at
    fillRef.current?.setAttribute("d", barPath(at))
    markerRef.current?.setAttribute("x", String(round(at - MARKER)))
    if (tipRef.current) tipRef.current.style.left = `${tipLeftAt(at, width, tipWidth)}px`
  }
  // How far the entrance has swept the fill (null without one), so a redraw before it is done (the card resized as its
  // font loads, a tile hovered) keeps the fill where the entrance has it.
  const growing = React.useRef<{ t: number } | null>(null)

  // New values count from the previous ones.
  useCountUp(utilRef, utilization, share, { duration: 750 })
  useCountUp(changeRef, view.change ?? 0, signedShare, { duration: 750 })
  useCountUp(rateRef, savingRate ?? 0, share, { duration: 900 })
  useCountUp(badgeValueRef, badge?.value ?? 0, share, { duration: 900 })

  // Entrance, once the card is in view: the title steps in and the badges pop, the saving rate and the badge count up
  // from zero, the ticks rise from left to right, then the fill sweeps out from 0% with the marker on its end (the
  // utilization counts along with it) and the marker settles with a small stretch; the axis labels and the category
  // tiles come in meanwhile.
  useChartEntrance(root, (timeline) => {
    const els = { util: utilRef.current, change: changeRef.current, rate: rateRef.current, badge: badgeValueRef.current }
    const counter = { util: 0, rate: 0, badge: 0 }
    const count = () => {
      const now = latest.current
      if (els.util) els.util.textContent = share(now.utilization * counter.util)
      if (els.change) els.change.textContent = signedShare(now.change * counter.util)
      if (els.rate) els.rate.textContent = share(now.savingRate * counter.rate)
      if (els.badge) els.badge.textContent = share(now.badge * counter.badge)
    }
    count()
    const grow = { t: 0 }
    growing.current = grow
    const paint = () => {
      const { end, width } = latest.current
      const from = fillEnd(width, 0)
      draw(from + (end - from) * grow.t)
    }
    paint()
    timeline
      .add(all('[data-slot="budget-health-chart-crumb"]'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(70) }, 0)
      .add(all('[data-slot="budget-health-chart-badge"]'), { opacity: { from: 0 }, scale: { from: 0.85 }, duration: 550, ease: "outBack(1.6)", delay: stagger(650) }, 150)
      .add(counter, { badge: [0, 1], duration: 1100, ease: "outExpo", onUpdate: count }, 150)
      .add(all('[data-slot="budget-health-chart-label"]'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 500, ease: "outQuad", delay: stagger(60) }, 100)
      .add(counter, { rate: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 250)
      // the utilization (and its change) count with the fill, so the number reads where the marker is
      .add(counter, { util: [0, 1], duration: FILL_DURATION, ease: "inOutQuart", onUpdate: count }, FILL_AT)
      .add(all('[data-slot="budget-health-chart-tick"]'), { opacity: { from: 0 }, scaleY: { from: 0.3 }, duration: 450, ease: "outQuad", delay: stagger(5) }, 200)
      .add(all('[data-slot="budget-health-chart-fill"]'), { opacity: { from: 0 }, duration: 200, ease: "linear" }, FILL_AT)
      .add(grow, { t: [0, 1], duration: FILL_DURATION, ease: "inOutQuart", onUpdate: paint }, FILL_AT)
      .add(all('[data-slot="budget-health-chart-axis-label"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(60) }, 550)
      .add(all('[data-slot="budget-health-chart-tile"]'), { opacity: { from: 0 }, scale: { from: 0.6 }, duration: 600, ease: "outBack(1.8)", delay: stagger(70) }, 750)
    if (markerRef.current)
      timeline.add(
        markerRef.current,
        { scaleY: [{ to: 1.28, duration: 160, ease: "outQuad" }, { to: 1, duration: 520, ease: "outBack(2.4)" }] },
        FILL_AT + FILL_DURATION - 120,
      )
    return () => {
      if (growing.current === grow) growing.current = null
      grow.t = 1
      draw(latest.current.end)
      const now = latest.current.texts
      if (els.util) els.util.textContent = now.util
      if (els.change) els.change.textContent = now.change
      if (els.rate) els.rate.textContent = now.rate
      if (els.badge) els.badge.textContent = now.badge
    }
  })

  // A new category (or new data) sweeps the fill from where it is on screen to its new end. A resize redraws it at once
  // unless a sweep is running (it carries on to the new layout); while the entrance runs, the fill is redrawn as far as
  // the entrance has swept it.
  const lastEnd = React.useRef({ end, width })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastEnd.current
    lastEnd.current = { end, width }
    if (before.end === end && before.width === width) return
    const entrance = growing.current
    if (entrance && entrance.t < 1) {
      const from = fillEnd(width, 0)
      draw(from + (end - from) * entrance.t)
      return
    }
    const morphing = !!morph.current
    morph.current?.cancel()
    morph.current = null
    if (reduced || (before.width !== width && !morphing)) {
      draw(end)
      return
    }
    const state = { at: drawn.current }
    draw(state.at)
    morph.current = animate(state, {
      at: end,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => draw(state.at),
      onComplete: () => {
        morph.current = null
        draw(latest.current.end)
      },
    })
  }, [end, width, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // The tooltip fades in (and out) from whatever it shows: a quick hover back and forth reverses instead of jumping.
  const lastTip = React.useRef(tipShown)
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = tipShown
    const tip = tipRef.current
    if (!tip || before === tipShown || reduced) return
    const from = tip.style.opacity === "" ? (tipShown ? 0 : 1) : Number(tip.style.opacity)
    animate(tip, {
      opacity: [from, tipShown ? 1 : 0],
      scale: tipShown ? [0.94, 1] : [1, 0.97],
      translateY: tipShown ? [4, 0] : [0, 2],
      duration: tipShown ? 320 : 180,
      ease: tipShown ? "outBack(1.6)" : "outQuad",
      onComplete: releaseStyles("opacity", "transform"),
    })
  }, [tipShown, reduced])

  // The badge under the meter swaps its text (a category's name, or the count): the new text rises in while the badge
  // eases to its new width.
  const lastBadge = React.useRef<{ text: string; width: number } | null>(null)
  useIsomorphicLayoutEffect(() => {
    const el = countBadgeRef.current
    if (!el) return
    const before = lastBadge.current
    const running = el.style.width !== ""
    const shownWidth = running ? el.offsetWidth : (before?.width ?? 0)
    el.style.removeProperty("width")
    const natural = el.offsetWidth
    lastBadge.current = { text: categoryBadge, width: natural }
    if (!before || before.text === categoryBadge || reduced) return
    animate(el, { width: [shownWidth, natural], duration: 450, ease: "outExpo", onComplete: releaseStyles("width") })
    if (countTextRef.current)
      animate(countTextRef.current, { opacity: [0, 1], translateY: [5, 0], duration: 320, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [categoryBadge, reduced])

  // A tile that gets selected pops.
  const lastSelected = React.useRef(selectedId)
  useIsomorphicLayoutEffect(() => {
    const before = lastSelected.current
    lastSelected.current = selectedId
    if (reduced || before === selectedId || !selectedId) return
    const tile = all('[data-slot="budget-health-chart-tile"]').find((el) => el.dataset.id === selectedId)
    if (tile?.firstElementChild) animate(tile.firstElementChild, { scale: [0.82, 1], duration: 500, ease: "outBack(2.2)", onComplete: releaseStyles("transform") })
  }, [selectedId, reduced])

  // The tiles are one tab stop: arrow keys move between them, Enter or Space shows a category (again: all of them),
  // Escape goes back to the whole budget.
  const [focusIndex, setFocusIndex] = React.useState<number | null>(null)
  const selectedIndex = categories.findIndex((item) => item.id === selectedId)
  const tabStop = Math.min(Math.max(focusIndex ?? (selectedIndex >= 0 ? selectedIndex : 0), 0), Math.max(0, categories.length - 1))
  const onTileKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = categories.length
    if (event.key === "Escape" && selectedId !== null) {
      event.preventDefault()
      setSelectedId(null)
      return
    }
    const next = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: count - 1 }[event.key]
    if (next === undefined || !count) return
    event.preventDefault()
    const target = (next + count) % count
    setFocusIndex(target)
    all('[data-slot="budget-health-chart-tile"]')[target]?.focus()
  }

  const changeTone = (view.change ?? 0) < 0 ? "text-error-500" : "text-primary-green-500"
  const fillTone = over ? "fill-error-500" : "fill-primary-purple-500"
  const valueText = `${share(utilization)} used: ${money(view.spent)} of ${money(view.budget)}${shown ? ` (${shown.name})` : ""}`

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-7", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-1.5">
          {section && (
            <>
              <span data-slot="budget-health-chart-crumb" className="typo-heading-01-medium hug-w shrink-0 whitespace-nowrap text-fg-soft">
                {section}
              </span>
              <span data-slot="budget-health-chart-crumb" className="flex shrink-0 text-icon-disable">
                <SlashDividerIcon className="size-5" />
              </span>
            </>
          )}
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p data-slot="budget-health-chart-crumb" className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">
            {title}
          </p>
        </div>
        {badge && (
          <span data-slot="budget-health-chart-badge" title={badge.label} className={BADGE}>
            <span className="sr-only">{badge.label}: </span>
            <span ref={badgeValueRef}>{texts.badge}</span>
          </span>
        )}
      </div>

      <div className="flex gap-7">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p data-slot="budget-health-chart-label" className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">
            {utilizationLabel}
          </p>
          <div className="flex items-end gap-2">
            <p ref={utilRef} className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
              {texts.util}
            </p>
            {view.change !== undefined && (
              <p ref={changeRef} className={cn("typo-label-01-medium hug-w whitespace-nowrap transition-colors duration-300", changeTone)}>
                {texts.change}
              </p>
            )}
          </div>
        </div>
        {savingRate !== null && (
          <div className="flex min-w-0 flex-1 flex-col items-end gap-3">
            <p data-slot="budget-health-chart-label" className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">
              {savingRateLabel}
            </p>
            <p ref={rateRef} className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
              {texts.rate}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <div
          ref={meterRef}
          role="meter"
          aria-label={utilizationLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(Math.max(utilization, 0), 100) * 10) / 10}
          aria-valuetext={valueText}
          data-slot="budget-health-chart-meter"
          className="relative"
          style={{ height: METER_HEIGHT }}
          onPointerEnter={() => setMeterHovered(true)}
          onPointerLeave={() => setMeterHovered(false)}
        >
          <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
            {/* Figma "Bar": what is left, 4 × 24 Background/Soft ticks, 2px apart from the right edge in */}
            {ticks.map((x, j) => (
              <rect
                key={j}
                data-slot="budget-health-chart-tick"
                x={x}
                y={TRACK_TOP}
                width={TICK}
                height={TRACK_HEIGHT}
                className="origin-bottom fill-surface-soft [transform-box:fill-box]"
              />
            ))}
            {/* Figma "Bar Segment"s: the fill (Primary/Purple/purple-500, its left corners round) and the 4 × 32 marker on
                its end, over the ticks it has reached; Error/error-500 from 100% */}
            <g data-slot="budget-health-chart-fill" className={cn("transition-[fill] duration-300", fillTone)}>
              <path ref={fillRef} d={barPath(end)} />
              <rect ref={markerRef} x={round(end - MARKER)} y={0} width={MARKER} height={METER_HEIGHT} className="origin-center [transform-box:fill-box]" />
            </g>
          </svg>

          <div
            ref={tipRef}
            aria-hidden
            data-slot="budget-health-chart-tooltip"
            className={cn(
              "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud px-3 py-2 whitespace-nowrap",
              // Figma paints later effects on top; CSS paints the first shadow on top
              "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
              tipShown ? "opacity-100" : "opacity-0",
            )}
            style={{ left: tipLeftAt(end, width, tipWidth), top: -tipHeight - TIP_GAP }}
          >
            <ChartTooltipLines label={tooltip.label} value={tooltip.value} />
          </div>
          {/* the same lines, measured to place the tooltip */}
          <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
            <ChartTooltipLines label={tooltip.label} value={tooltip.value} />
          </span>
        </div>

        {/* 0% and 100% at the meter's ends, the others centred on their place */}
        <div aria-hidden className="relative h-3.5">
          {AXIS.map((tick) => (
            <span
              key={tick}
              data-slot="budget-health-chart-axis-label"
              className={cn("absolute top-0", tick === 100 ? "right-0" : "w-0")}
              style={tick === 100 ? undefined : { left: (tick / 100) * width }}
            >
              <span className={cn("typo-label-02-medium block w-max whitespace-nowrap text-fg-soft", tick > 0 && tick < 100 && "-translate-x-1/2")}>
                {formatPercent(tick, { locale, maximumFractionDigits: 0 })}
              </span>
            </span>
          ))}
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex items-center gap-7">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p data-slot="budget-health-chart-label" className="typo-label-02-medium hug-w whitespace-nowrap text-fg-soft">
              {categoriesLabel}
            </p>
            <div role="group" aria-label={categoriesLabel} className="flex flex-wrap items-center gap-1" onPointerLeave={() => setHoveredId(null)}>
              {categories.map((item, i) => {
                const pressed = item.id === selectedId
                const used = item.budget > 0 ? (item.spent / item.budget) * 100 : 0
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-slot="budget-health-chart-tile"
                    data-id={item.id}
                    aria-pressed={pressed}
                    aria-label={`${item.name}: ${share(used)} used, ${money(item.spent)} of ${money(item.budget)}`}
                    tabIndex={i === tabStop ? 0 : -1}
                    onPointerEnter={() => setHoveredId(item.id)}
                    onFocus={() => setFocusIndex(i)}
                    onClick={() => setSelectedId(pressed ? null : item.id)}
                    onKeyDown={(event) => onTileKeyDown(event, i)}
                    className={cn("group/tile relative size-8 shrink-0 cursor-pointer rounded-full outline-none", RING)}
                  >
                    {/* Figma "Icon Container": Background/Soft, the glyph Icon/Normal. Hover and the selected tile are not
                        drawn: a darker grey, and the badge's purple */}
                    <span
                      className={cn(
                        "flex size-full items-center justify-center rounded-full transition-[background-color,color,box-shadow] duration-200 [&_svg]:size-3.5",
                        pressed
                          ? "bg-primary-purple-50 text-primary-purple-500 shadow-[0_0_0_1px_var(--primary-purple-100)]"
                          : "bg-surface-soft text-icon-normal group-hover/tile:bg-[color-mix(in_srgb,var(--surface-soft),#000_6%)] group-hover/tile:text-icon-loud",
                      )}
                    >
                      {item.icon}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <span ref={countBadgeRef} data-slot="budget-health-chart-badge" className={BADGE}>
            <span ref={countTextRef} className="block">
              {categoryBadge}
            </span>
          </span>
        </div>
      )}
    </ChartCard>
  )
}

export {
  BudgetHealthChart,
  sampleBudgetHealthBadge,
  sampleBudgetHealthCategories,
  type BudgetHealthBadge,
  type BudgetHealthCategory,
  type BudgetHealthChartProps,
}
