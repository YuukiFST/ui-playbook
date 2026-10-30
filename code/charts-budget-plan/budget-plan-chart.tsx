"use client"

import { animate, stagger, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ChevronRightIcon, CreditCardIcon, DotsHorizontalIcon, WalletIcon } from "@/components/ui/chart-icons"
import { ChartMarker } from "@/components/ui/chart-marker"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

/** The side of the split the card shows: the expenses (left of it) or the saving (right of it). */
type BudgetPlanView = "expenses" | "saving"

/** What `onSaveClick` gets: the income, how it is split, and the expenses' share of it in percent. */
type BudgetPlan = { income: number; expenses: number; saving: number; ratio: number }

type BudgetPlanChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The step's name, last in the breadcrumb. */
  title?: string
  /** The plan's name, before the chevron. */
  planLabel?: string
  /** The current step (from 1) and the number of steps: "Step 2/2" and the step pills. */
  step?: number
  steps?: number
  /** The text over the breadcrumb ("Step 2/2"). */
  formatStep?: (step: number, steps: number) => string
  /** The income the plan splits between expenses and saving. */
  income?: number
  /** The planned expenses (the rest of the income is saving). Dragging the bar or the arrow keys change it. */
  expenses?: number
  defaultExpenses?: number
  onExpensesChange?: (expenses: number) => void
  /** Which side of the split the card shows; the button in the box switches it. */
  view?: BudgetPlanView
  defaultView?: BudgetPlanView
  onViewChange?: (view: BudgetPlanView) => void
  expensesLabel?: string
  savingLabel?: string
  /** The percentages under the bar. */
  ticks?: number[]
  /** The secondary footer button's text. */
  adjustLabel?: string
  /** The primary footer button's text. */
  saveLabel?: string
  /** Called by the "Adjust budget" button. */
  onAdjustClick?: () => void
  /** Called by the "Save plan" button with the plan as it is set. */
  onSaveClick?: (plan: BudgetPlan) => void
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

// Figma geometry ("Budget Plan Chart" 1473:76395)
const BOX_WIDTH = 556
const ROW_HEIGHT = 68 // the Expenses row; the dot texture covers it
const TRACK_HEIGHT = 4
const AXIS_INSET = 16 // the end labels sit 16px in from the box's sides
const DOT_PITCH = 8 // 4px dots, 4px apart…
const DOT_ROWS = 9 // …in nine rows over the Expenses row
const HIT_ABOVE = 10 // the slider takes the pointer from 10px above the track down to the box's bottom
const THUMB = 12 // the slider's thumb is the line charts' 12px marker
const SNAP = 1000 // the pointer sets the split in steps of 0.1%
const MORPH = 750
const VIEW_MORPH = 800
const DOTS_AT = 0
const FILL_AT = 250
const COUNT_AT = 200
const PILL_AT = 500
const RING = "focus-visible:ring-primary-blue-500/40" // the card's focus rings are blue

// Figma's dot texture, row by row: g #f2f2f2, b #e2effe (#e2effa after the layer's Darken blend on the #fafafa box),
// d #ebebeb. Wider boxes repeat it.
const DOT_PATTERN = [
  "gbbbggbggbbdbggbgbgbggbgbbggbbbbggggggggbdgbbgbggbbgggggbgdbggbggbdbbb",
  "ggdbbbgdggbbgbbggggbgbgbbbgbbdbbbgbbbbggggdbbbggbgbgggbgggbbbbggbgggdb",
  "bbggbgbggbgbgbggggggggbggbgggbdbgggbgbbbbggbbbgbbggbbgbdgbgbbgbggggbbb",
  "bbggbggbdgdgggbbggggggbbbbgggbgggggbbbggbgbbgggbbgbgbbgbbgbbgggbgbddbb",
  "ggdbbbbggbgbgggbbbbdbbbgbbgbgbbggbggdbggbgbbbbgbbgdbbgggbbbgggggbggdgg",
  "bgbbgbgggbgbbggbgbgdgggbbbbbggdgbggdgggbggbgbbgbggggdgbgbbgdbgdggbgbbg",
  "dbgbggdgbggggbgggbbgbggbgbbbggggbgggbgbgbbgbdgbgbggbgbddgbgbgggggbgdbb",
  "bdbgbbbgggggbgbggggggbbbbgbgbgbbggdbgggbbggbgbbbbbgbbdbbggbbbgbgggdggb",
  "bdbgbbbgggggbgbggggggbbbbgbgbgbbggdbgggbbggbgbbbbbgbbdbbggbbbgbgggdggb",
]
const DOT_FILL: Record<string, string> = { g: "fill-[#f2f2f2]", b: "fill-[#e2effa]", d: "fill-surface-soft" }

// The Figma card: $1,645.97 of expenses. Its bar is filled 180.51px of 556, which is $1,645.97 of a $5,070 income
// (32.47%, the badge's "32.5%").
const sampleBudgetPlan = { income: 5070, expenses: 1645.97 }

const round = (n: number) => Math.round(n * 1000) / 1000
const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1)

/**
 * The two fills at a split (px) and a view between expenses (0) and saving (1): the expenses fill runs from the left
 * edge to the split, the saving fill from the split to the right edge. Switching views shrinks the one into the split
 * over the first half and grows the other out of it over the second.
 */
function fills(split: number, view: number, width: number) {
  const shrink = clamp01(view * 2)
  const grow = clamp01(view * 2 - 1)
  return {
    expenses: { x: round(split * shrink), width: round(split * (1 - shrink)) },
    saving: { x: round(split), width: round((width - split) * grow) },
  }
}

/** The thumb's centre for a split: on it, but kept whole inside the box at 0% and 100% (the box clips). */
const thumbAt = (split: number, width: number) => round(Math.min(Math.max(split, THUMB / 2), Math.max(THUMB / 2, width - THUMB / 2)))

/** One axis label: the ends inside the box's 16px padding, the others centred on their share of the bar. */
function tickStyle(tick: number, width: number): React.CSSProperties {
  if (tick <= 0) return { left: AXIS_INSET }
  if (tick >= 100) return { right: AXIS_INSET }
  return { left: round((tick / 100) * width) }
}

/**
 * "Budget Plan Chart" from the Keitoto library: the last step of a budget plan, where the income is split between
 * expenses and saving. A box over a dot texture shows the expenses, their share of the income in a badge, and a bar
 * filled up to the split over a 0–100% axis; "Adjust budget" and "Save plan" close the step. Drag the bar (or use the
 * arrow keys) to move the split; the button in the box switches the box to the saving side. Animated with anime.js:
 * the texture washes in, the bar fills to the split while the amount and the share count up and the step pill
 * stretches; a new split slides the fill and counts the numbers, and switching sides pours the fill through the split.
 */
function BudgetPlanChart({
  title = "Expense Ratio",
  planLabel = "Budget Plan",
  step = 2,
  steps = 2,
  formatStep = (current, count) => `Step ${current}/${count}`,
  income = sampleBudgetPlan.income,
  expenses: expensesProp,
  defaultExpenses = sampleBudgetPlan.expenses,
  onExpensesChange,
  view: viewProp,
  defaultView = "expenses",
  onViewChange,
  expensesLabel = "Expenses",
  savingLabel = "Saving",
  ticks = [0, 25, 50, 75, 100],
  adjustLabel = "Adjust budget",
  saveLabel = "Save plan",
  onAdjustClick,
  onSaveClick,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: BudgetPlanChartProps) {
  const [expenses, setExpenses] = useControllableState({ value: expensesProp, defaultValue: defaultExpenses, onChange: onExpensesChange })
  const [view, setView] = useControllableState<BudgetPlanView>({ value: viewProp, defaultValue: defaultView, onChange: onViewChange })
  const saving = income - expenses
  const ratio = income > 0 ? expenses / income : 0
  const split01 = clamp01(ratio)
  const viewT = view === "saving" ? 1 : 0

  const [boxRef, box] = useChartSize<HTMLDivElement>({ width: BOX_WIDTH, height: 118 })
  const width = box.width || BOX_WIDTH
  const split = round(split01 * width)
  const shape = fills(split, viewT, width)
  const columns = Math.max(1, Math.floor((width + DOT_PITCH / 2) / DOT_PITCH))

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const percent = React.useCallback((value: number) => formatPercent(value, { locale, minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale])
  const tickText = (value: number) => formatPercent(value, { locale, maximumFractionDigits: 1 })
  const shownAmount = view === "saving" ? saving : expenses
  const shownShare = income > 0 ? (shownAmount / income) * 100 : 0
  // more expenses than income (a negative saving) is the one state that isn't sound: red instead of green
  const short = expenses > income
  const otherLabel = view === "saving" ? expensesLabel : savingLabel

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const amountRef = React.useRef<HTMLParagraphElement>(null)
  const badgeRef = React.useRef<HTMLSpanElement>(null)
  const expensesFill = React.useRef<SVGRectElement>(null)
  const savingFill = React.useRef<SVGRectElement>(null)
  const thumbRef = React.useRef<HTMLSpanElement>(null)
  const viewButtonRef = React.useRef<HTMLButtonElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const [dragging, setDragging] = React.useState(false)
  // pointer moves while dragging draw the split at once; clicks and keys animate it
  const instant = React.useRef(false)

  // New numbers count from the previous ones (not while dragging: the numbers follow the pointer).
  useCountUp(amountRef, shownAmount, money, { duration: 700, enabled: !dragging })
  useCountUp(badgeRef, shownShare, percent, { duration: 700, enabled: !dragging })

  // The fills and the thumb are drawn from fractions (the split's share of the width, the view between 0 and 1), so
  // a resize redraws them where they are, also halfway through a morph or the entrance.
  const drawn = React.useRef({ split: split01, view: viewT })
  const latest = React.useRef({ width, split01, viewT, shownAmount, shownShare })
  useIsomorphicLayoutEffect(() => {
    latest.current = { width, split01, viewT, shownAmount, shownShare }
  })
  const draw = React.useCallback(() => {
    const { width } = latest.current
    const at = round(drawn.current.split * width)
    const next = fills(at, drawn.current.view, width)
    for (const [rect, part] of [
      [expensesFill.current, next.expenses],
      [savingFill.current, next.saving],
    ] as const) {
      rect?.setAttribute("x", String(part.x))
      rect?.setAttribute("width", String(part.width))
    }
    if (thumbRef.current) thumbRef.current.style.left = `${thumbAt(at, width)}px`
  }, [])
  const morph = React.useRef<JSAnimation | null>(null)
  // How far the entrance has filled the bar (null without one, or once it is done): until then a new split or view
  // only redraws the bar as far as the entrance has it, and the entrance carries on to the new split.
  const entrance = React.useRef<{ p: number; from: number } | null>(null)
  const drawEntrance = React.useCallback(() => {
    const state = entrance.current
    if (!state) return
    const { split01, viewT } = latest.current
    drawn.current = { split: state.from + (split01 - state.from) * state.p, view: viewT }
    draw()
  }, [draw])
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement | SVGElement>(selector) ?? [])

  // Entrance, once the card is in view: the dot texture washes in from the left and rises toward the bar, the bar
  // fills up to the split while the amount and its share count up, the axis labels come in, and the current step's
  // pill stretches out.
  useChartEntrance(root, (timeline) => {
    const amountEl = amountRef.current
    const badgeEl = badgeRef.current
    const counter = { t: 0 }
    const count = () => {
      if (amountEl) amountEl.textContent = money(latest.current.shownAmount * counter.t)
      if (badgeEl) badgeEl.textContent = percent(latest.current.shownShare * counter.t)
    }
    count()
    morph.current?.cancel()
    morph.current = null
    // the expenses fill grows out of the left edge, the saving fill out of the right one
    const state = { p: 0, from: latest.current.viewT ? 1 : 0 }
    entrance.current = state
    drawEntrance()
    const at = (dot: unknown) => (dot as SVGElement).dataset
    timeline
      .add(
        all('[data-slot="budget-plan-chart-dot"]'),
        {
          opacity: { from: 0 },
          duration: 500,
          ease: "outQuad",
          delay: (dot: unknown) => Number(at(dot).column) * 9 + (DOT_ROWS - 1 - Number(at(dot).row)) * 22,
          onComplete: releaseStyles("opacity"),
        },
        DOTS_AT,
      )
      .add(
        state,
        {
          p: [0, 1],
          duration: 1300,
          ease: "outExpo",
          onUpdate: drawEntrance,
          onComplete: () => {
            if (entrance.current === state) entrance.current = null
          },
        },
        FILL_AT,
      )
      .add(counter, { t: [0, 1], duration: 1300, ease: "outExpo", onUpdate: count }, COUNT_AT)
      .add(
        all('[data-slot="budget-plan-chart-tick"]'),
        { opacity: { from: 0 }, translateY: { from: 4 }, duration: 500, ease: "outQuad", delay: stagger(50), onComplete: releaseStyles("opacity", "transform") },
        300,
      )
      // the pill hands its width back to its class, so a new step can resize it
      .add(all('[data-slot="budget-plan-chart-pill"][data-active]'), { width: { from: 20 }, duration: 800, ease: "outBack(1.6)", onComplete: releaseStyles("width") }, PILL_AT)
    return () => {
      if (entrance.current === state) entrance.current = null
      drawn.current = { split: latest.current.split01, view: latest.current.viewT }
      draw()
      if (amountEl) amountEl.textContent = money(latest.current.shownAmount)
      if (badgeEl) badgeEl.textContent = percent(latest.current.shownShare)
    }
  })

  // A new split (a key, a click on the bar, new props) slides the fill and the thumb over from where they are; a new
  // view pours the fill through the split into the other side. Dragging draws the split at once, and so does a
  // resize (draw() reads the latest width).
  useIsomorphicLayoutEffect(() => {
    if (entrance.current) {
      drawEntrance()
      return
    }
    const from = { ...drawn.current }
    if (from.split === split01 && from.view === viewT) {
      draw()
      return
    }
    morph.current?.cancel()
    morph.current = null
    if (reduced || instant.current) {
      drawn.current = { split: split01, view: viewT }
      draw()
      return
    }
    const state = { t: 0 }
    const viewChanged = from.view !== viewT
    const step = () => {
      drawn.current = { split: from.split + (split01 - from.split) * state.t, view: from.view + (viewT - from.view) * state.t }
      draw()
    }
    step()
    morph.current = animate(state, {
      t: 1,
      duration: viewChanged ? VIEW_MORPH : MORPH,
      ease: viewChanged ? "inOutQuart" : "outExpo",
      onUpdate: step,
      onComplete: () => {
        morph.current = null
        drawn.current = { split: split01, view: viewT }
        draw()
      },
    })
  }, [split01, viewT, width, reduced, draw, drawEntrance])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // Switching views swaps the button's icon and label with a short rise.
  const lastView = React.useRef(view)
  useIsomorphicLayoutEffect(() => {
    const before = lastView.current
    lastView.current = view
    if (reduced || before === view) return
    const button = viewButtonRef.current
    if (button) animate(Array.from(button.children), { opacity: [0, 1], translateY: [5, 0], duration: 400, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    animate(all('[data-slot="budget-plan-chart-label"]'), { opacity: [0, 1], translateY: [4, 0], duration: 400, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [view, reduced])

  // A new step stretches its pill and shrinks the one before.
  const lastStep = React.useRef(step)
  useIsomorphicLayoutEffect(() => {
    const before = lastStep.current
    lastStep.current = step
    if (reduced || before === step) return
    const pills = all('[data-slot="budget-plan-chart-pill"]')
    const old = pills[before - 1]
    const next = pills[step - 1]
    if (old) animate(old, { width: [48, 20], duration: 600, ease: "outExpo", onComplete: releaseStyles("width") })
    if (next) animate(next, { width: [20, 48], duration: 700, ease: "outBack(1.6)", onComplete: releaseStyles("width") })
  }, [step, reduced])

  const setRatio = (next: number, animated: boolean) => {
    instant.current = !animated
    const value = Math.round(clamp01(next) * income * 100) / 100
    if (value !== expenses) setExpenses(value)
  }
  const ratioAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const bounds = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = bounds.width / (target.offsetWidth || bounds.width || 1) || 1
    const x = (event.clientX - bounds.left) / zoom
    return Math.round(clamp01(x / (target.offsetWidth || 1)) * SNAP) / SNAP
  }
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !income) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    setRatio(ratioAt(event), true)
  }
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setRatio(ratioAt(event), false)
  }
  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    setDragging(false)
    // new props after the drag animate again
    instant.current = false
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const percentNow = split01 * 100
    // arrow keys step to the next whole percent, Page Up / Down to the next ten
    const next = {
      ArrowRight: Math.floor(percentNow + 1e-6) + 1,
      ArrowUp: Math.floor(percentNow + 1e-6) + 1,
      ArrowLeft: Math.ceil(percentNow - 1e-6) - 1,
      ArrowDown: Math.ceil(percentNow - 1e-6) - 1,
      PageUp: (Math.floor(percentNow / 10 + 1e-6) + 1) * 10,
      PageDown: (Math.ceil(percentNow / 10 - 1e-6) - 1) * 10,
      Home: 0,
      End: 100,
    }[event.key]
    if (next === undefined || !income) return
    event.preventDefault()
    setRatio(next / 100, true)
  }

  const valueText = `${expensesLabel} ${money(expenses)} (${percent(ratio * 100)}), ${savingLabel.toLowerCase()} ${money(saving)} (${percent(100 - ratio * 100)})`
  const plan: BudgetPlan = { income, expenses, saving, ratio: ratio * 100 }

  return (
    <ChartCard ref={root} role="group" aria-label={`${planLabel}: ${title}`} className={cn("w-full gap-7", className)} {...props}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="typo-label-02-medium hug-w text-fg-soft">{formatStep(step, steps)}</p>
          <div className="flex min-w-0 items-start gap-1.5 whitespace-nowrap">
            <p className="typo-heading-01-medium hug-w shrink-0 text-fg-soft">{planLabel}</p>
            <ChevronRightIcon aria-hidden className="size-5 shrink-0 text-icon-disable" />
            {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
            <p className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">{title}</p>
          </div>
        </div>
        <ChartButton corner="rounded" size="icon" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      <div
        ref={boxRef}
        data-slot="budget-plan-chart-box"
        className={cn(
          "relative flex flex-col overflow-hidden rounded-xl bg-[#fafafa]",
          // Figma paints later effects on top; CSS paints the first shadow on top
          "shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_#ececec]",
        )}
      >
        {/* Figma "Chart Mask": the dot texture, faded by an alpha mask from 24% at the top to 100% at the bar */}
        <svg aria-hidden className="pointer-events-none absolute top-0 left-0 w-full [mask-image:linear-gradient(rgb(0_0_0/0.24),#000)]" style={{ height: ROW_HEIGHT }}>
          {DOT_PATTERN.map((line, row) =>
            Array.from({ length: columns }, (_, column) => (
              <circle
                key={`${row}-${column}`}
                data-slot="budget-plan-chart-dot"
                data-row={row}
                data-column={column}
                cx={column * DOT_PITCH + 2}
                cy={row * DOT_PITCH + 2}
                r={2}
                className={DOT_FILL[line[column % line.length]]}
              />
            )),
          )}
        </svg>

        <div className="relative flex items-center gap-3 p-4" style={{ height: ROW_HEIGHT }}>
          <div data-slot="budget-plan-chart-label" className="flex min-w-0 flex-1 items-center gap-1 whitespace-nowrap">
            <p className="typo-label-02-medium hug-w shrink-0 text-fg-soft">{view === "saving" ? savingLabel : expensesLabel}</p>
            <p ref={amountRef} className={cn("typo-label-02-medium hug-w min-w-0 truncate transition-colors duration-300", shownAmount < 0 ? "text-error-500" : "text-fg-loud")}>
              {money(shownAmount)}
            </p>
          </div>
          {/* Figma "Change Badge": the shown side's share of the income, green-50 / green-500 (red when the expenses
              are more than the income) */}
          <span
            data-slot="budget-plan-chart-badge"
            className={cn("flex shrink-0 items-center rounded-full px-3 py-2 transition-colors duration-300", short ? "bg-error-50" : "bg-primary-green-50")}
          >
            <span ref={badgeRef} className={cn("typo-label-01-medium hug-w text-center whitespace-nowrap", short ? "text-error-500" : "text-primary-green-500")}>
              {percent(shownShare)}
            </span>
          </span>
          <ChartButton
            ref={viewButtonRef}
            corner="rounded"
            aria-label={`Show ${otherLabel.toLowerCase()}`}
            onClick={() => {
              instant.current = false
              setView(view === "saving" ? "expenses" : "saving")
            }}
            className={cn("text-fg-normal [&_svg]:text-primary-blue-500", RING)}
          >
            {view === "saving" ? <CreditCardIcon /> : <WalletIcon />}
            {otherLabel}
          </ChartButton>
        </div>

        {/* Figma "Plot Area": the Background/Subdued track and the fill, Primary/Blue/blue-500 at the split fading to the
            track's grey at 32% at the far end (a 4px bar with 2px corners) */}
        <svg aria-hidden className="relative block w-full" style={{ height: TRACK_HEIGHT }}>
          <defs>
            <linearGradient id={`${ids}-expenses`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" style={{ stopColor: "var(--surface-subdued)", stopOpacity: 0.32 }} />
              <stop offset="1" style={{ stopColor: "var(--primary-blue-500)" }} />
            </linearGradient>
            <linearGradient id={`${ids}-saving`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" style={{ stopColor: "var(--primary-blue-500)" }} />
              <stop offset="1" style={{ stopColor: "var(--surface-subdued)", stopOpacity: 0.32 }} />
            </linearGradient>
          </defs>
          <rect width="100%" height={TRACK_HEIGHT} className="fill-surface-subdued" />
          <rect ref={expensesFill} data-slot="budget-plan-chart-fill" x={shape.expenses.x} width={shape.expenses.width} height={TRACK_HEIGHT} rx={2} fill={`url(#${ids}-expenses)`} />
          <rect ref={savingFill} data-slot="budget-plan-chart-fill" x={shape.saving.x} width={shape.saving.width} height={TRACK_HEIGHT} rx={2} fill={`url(#${ids}-saving)`} />
        </svg>

        {/* Figma "Value Row": Background/Soft under the 0–100% labels */}
        <div aria-hidden className="relative h-[46px] bg-surface-soft">
          {ticks.map((tick) => (
            <span key={tick} className={cn("absolute top-4", tick > 0 && tick < 100 && "-translate-x-1/2")} style={tickStyle(tick, width)}>
              <span data-slot="budget-plan-chart-tick" className="typo-label-02-medium block whitespace-nowrap text-fg-soft">
                {tickText(tick)}
              </span>
            </span>
          ))}
        </div>

        {/* The slider: from just above the bar to the box's bottom. Its thumb (the line charts' marker) shows on hover,
            focus and while dragging. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${expensesLabel} share of the income`}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(split01 * 1000) / 10}
          aria-valuetext={valueText}
          data-slot="budget-plan-chart-slider"
          data-dragging={dragging ? "" : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
          className="peer/slider absolute inset-x-0 bottom-0 cursor-pointer touch-pan-y outline-none data-dragging:cursor-grabbing"
          style={{ top: ROW_HEIGHT - HIT_ABOVE }}
        />
        <span
          ref={thumbRef}
          aria-hidden
          data-slot="budget-plan-chart-thumb"
          className={cn(
            "pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full",
            "scale-50 opacity-0 transition-[opacity,scale] duration-200 ease-out",
            "peer-hover/slider:scale-100 peer-hover/slider:opacity-100 peer-focus-visible/slider:scale-100 peer-focus-visible/slider:opacity-100 peer-focus-visible/slider:ring-2 peer-focus-visible/slider:ring-primary-blue-500/40 peer-data-dragging/slider:scale-100 peer-data-dragging/slider:opacity-100",
          )}
          style={{ left: thumbAt(split, width), top: ROW_HEIGHT + TRACK_HEIGHT / 2 }}
        >
          <ChartMarker className="block" />
        </span>
      </div>

      <div className="flex items-center gap-12">
        <div aria-hidden className="flex min-w-0 flex-1 items-center gap-1">
          {Array.from({ length: Math.max(1, steps) }, (_, i) => (
            <span
              key={i}
              data-slot="budget-plan-chart-pill"
              data-active={i === step - 1 ? "" : undefined}
              className={cn("h-1.5 shrink-0 rounded-xl transition-colors duration-300", i === step - 1 ? "w-12 bg-primary-blue-100" : "w-5 bg-surface-soft")}
            />
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ChartButton corner="rounded" onClick={onAdjustClick} className={cn("text-fg-normal", RING)}>
            {adjustLabel}
          </ChartButton>
          <ChartButton variant="primary" corner="rounded" onClick={() => onSaveClick?.(plan)} className={RING}>
            {saveLabel}
          </ChartButton>
        </div>
      </div>
    </ChartCard>
  )
}

export { BudgetPlanChart, sampleBudgetPlan, type BudgetPlan, type BudgetPlanChartProps, type BudgetPlanView }
