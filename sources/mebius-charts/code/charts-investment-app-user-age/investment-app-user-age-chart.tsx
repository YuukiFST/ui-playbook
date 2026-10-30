"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ChartIconTile } from "@/components/ui/chart-icon-tile"
import { DotsHorizontalIcon, PiggyBankIcon } from "@/components/ui/chart-icons"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatPercent } from "@/lib/chart-format"
import { cn } from "@/lib/utils"

/** One bar: an age group and its share. */
type InvestmentAppUserAgeGroup = {
  /** The label under the bar ("25-34"). */
  label: string
  /** The share in percent (34.6 for 34.6%): how many of the group's people invest through an app. */
  value: number
  /** The youngest age in the group; leave it out for an open start ("Under 18"). */
  minAge?: number
  /** The oldest age in the group; leave it out for an open end ("66+"). */
  maxAge?: number
}

type InvestmentAppUserAgeChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title; "in <year>" by default. */
  description?: string
  /** The glyph in the orange tile (24px, white). */
  icon?: React.ReactNode
  /** One bar per age group, youngest first. */
  data?: InvestmentAppUserAgeGroup[]
  /** The year the ages are counted in: it turns the selected group's ages into the birth years over the chart. */
  year?: number
  /** The selected group (an index into `data`). */
  index?: number
  /** The group with the tallest bar by default. */
  defaultIndex?: number
  onIndexChange?: (index: number, group: InvestmentAppUserAgeGroup) => void
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
}

// Figma geometry ("Investment App User Age Chart" 1473:77228)
const PLOT_WIDTH = 424
const PLOT_HEIGHT = 208.921 // the tallest column: its 16px value, a 4px gap and its bar
const COLUMN_GAP = 8
const BAR_WIDTH = 48 // centred in a 64px column; narrower columns narrow it in proportion
const BAR_RATIO = 48 / 64
const VALUE_HEIGHT = 16
const VALUE_GAP = 4 // between a bar's top and its value
const MAX_BAR = PLOT_HEIGHT - VALUE_HEIGHT - VALUE_GAP // the tallest bar fills the plot (188.921px)
const FADE_TOP = 151 // Figma "Gradient Overlay": white fading in over the bars' feet, 58px tall, opaque from 83.58% down
const FADE_HEIGHT = 58
const BARS_AT = 250
const BAR_STAGGER = 70
const GROW = 1100
const MORPH = 700
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange

// Figma "Bars": a 3D column (two faces, a lid, three white 0.7px edges and white slivers along the lid and the foot)
// drawn once and scaled to each bar's height, so the lid gets deeper with the bar, as in Figma. These are the 34.6%
// bar's shapes (48 × 188.921). At rest a bar is grey at 32%, the selected one orange. The two outer edges are white on
// the white card, so the faces stop where they start (0.88 and 47.05) instead: Chrome blends a shape's anti-aliased
// edge with what is under it, and a white edge drawn over the face would let the face show through (Figma doesn't).
const BAR_VIEW = "0 0 48 188.921"
const BAR_RIGHT = "M23.9683 15.685L47.0527 8.2763V181.04L23.9683 188.449Z"
const BAR_LID = "M23.9672 0.0161L47.7527 8.05164L23.9672 15.6854L0.181641 8.05164Z"
const BAR_LEFT = "M0.881216 8.2758L23.9672 15.6849V188.449L0.881216 180.6494Z"
const BAR_EDGES = [
  // the middle upright edge
  "M23.6187 15.6855h0.699575v172.764h-0.699575Z",
  // along the lid
  "M23.9683 16.4893L23.9684 15.6856L47.7527 8.05167L47.7527 8.8553Z",
  "M24.1562 16.4884L24.1561 15.6847L0.181752 8.05066L0.181702 8.85444Z",
  "M23.9683 0.0161L23.9684 0.81981L47.7527 8.4537L47.7527 7.65007Z",
  "M24.1562 0.016L24.1561 0.81974L0.181752 8.45374L0.181702 7.64996Z",
  // along the foot
  "M24.1994 188.618C23.8191 188.744 23.4483 188.47 23.4484 188.063L47.7536 180.011L47.7536 180.815Z",
  "M23.5824 188.628C23.966 188.749 24.3359 188.472 24.3359 188.063L0.180678 180.413L0.18066 181.217Z",
].join("")

const BETWEEN = "People born between"
const BEFORE = "People born in or before"
const AFTER = "People born in or after"

// The Figma card, 25-34 selected. Every value stands its bar as tall as Figma draws it, on the scale that keeps the
// selected bar's 34.6% (Figma's other five labels don't match their bars: see FIGMA-GAPS.md).
const sampleInvestmentAppUserAgeData: InvestmentAppUserAgeGroup[] = [
  { label: "18-24", value: 22.6, minAge: 18, maxAge: 24 },
  { label: "25-34", value: 34.6, minAge: 25, maxAge: 34 },
  { label: "35-44", value: 19.02, minAge: 35, maxAge: 44 },
  { label: "45-55", value: 27.73, minAge: 45, maxAge: 55 },
  { label: "56-65", value: 23.69, minAge: 56, maxAge: 65 },
  { label: "66+", value: 12.24, minAge: 66 },
]

const round = (n: number) => Math.round(n * 1000) / 1000

type Born = { label: string; from: number; to?: number }

/** The birth years of a group in `year`: who is 25 to 34 that year was born `year - 34` to `year - 25`. */
function bornIn(group: InvestmentAppUserAgeGroup | undefined, year: number): Born | null {
  const minAge = group?.minAge
  const maxAge = group?.maxAge
  if (minAge !== undefined && maxAge !== undefined) return { label: BETWEEN, from: year - maxAge, to: year - minAge }
  if (minAge !== undefined) return { label: BEFORE, from: year - minAge }
  if (maxAge !== undefined) return { label: AFTER, from: year - maxAge }
  return null
}

const bornText = (from: number, to?: number) => (to === undefined ? String(Math.round(from)) : `${Math.round(from)} - ${Math.round(to)}`)

/** A bar's drawing in both looks: grey at 32% and orange (the selected one), cross-fading when the selection moves. */
function BarDrawing({ ids, lit }: { ids: string; lit: boolean }) {
  return (
    <>
      <g data-slot="investment-app-user-age-chart-bar-grey" className={cn("transition-opacity duration-300 motion-reduce:transition-none", lit ? "opacity-0" : "opacity-[0.32]")}>
        <path d={BAR_RIGHT} fill={`url(#${ids}-grey-right)`} />
        <path d={BAR_LID} className="fill-surface-subdued" />
        <path d={BAR_LEFT} fill={`url(#${ids}-grey-left)`} />
        <path d={BAR_EDGES} className="fill-surface-white" />
      </g>
      <g data-slot="investment-app-user-age-chart-bar-lit" className={cn("transition-opacity duration-300 motion-reduce:transition-none", lit ? "opacity-100" : "opacity-0")}>
        <path d={BAR_RIGHT} fill={`url(#${ids}-lit-right)`} />
        <path d={BAR_LID} className="fill-primary-orange-100" />
        <path d={BAR_LEFT} fill={`url(#${ids}-lit-left)`} />
        <path d={BAR_EDGES} className="fill-surface-white" />
      </g>
    </>
  )
}

/** The bars' gradients, once per card (the bars reference them in their own 48 × 188.921 space). */
function BarGradients({ ids }: { ids: string }) {
  const stops = (from: string, to: string) => (
    <>
      <stop style={{ stopColor: `var(${from})` }} />
      <stop offset="1" style={{ stopColor: `var(${to})` }} />
    </>
  )
  return (
    <svg aria-hidden className="pointer-events-none absolute size-0 overflow-hidden">
      <defs>
        {/* grey: the right face lighter at the top, the left one lighter along the middle edge (as drawn) */}
        <linearGradient id={`${ids}-grey-right`} gradientUnits="userSpaceOnUse" x1="35.8613" y1="8.0502" x2="35.8613" y2="188.448">
          {stops("--surface-disable", "--surface-subdued")}
        </linearGradient>
        <linearGradient id={`${ids}-grey-left`} gradientUnits="userSpaceOnUse" x1="23.9673" y1="0" x2="0.181152" y2="0">
          {stops("--surface-disable", "--surface-subdued")}
        </linearGradient>
        {/* orange: both faces lighter along the middle edge */}
        <linearGradient id={`${ids}-lit-right`} gradientUnits="userSpaceOnUse" x1="23.9683" y1="0" x2="47.7538" y2="0">
          {stops("--primary-orange-100", "--primary-orange-300")}
        </linearGradient>
        <linearGradient id={`${ids}-lit-left`} gradientUnits="userSpaceOnUse" x1="23.9672" y1="0" x2="0.181641" y2="0">
          {stops("--primary-orange-100", "--primary-orange-300")}
        </linearGradient>
      </defs>
    </svg>
  )
}

/** A bar's share over it, counting from the previous one when the data changes. */
function BarValue({ value, format, lit }: { value: number; format: (value: number) => string; lit: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  useCountUp(ref, value, format, { duration: MORPH })
  return (
    <span
      ref={ref}
      data-slot="investment-app-user-age-chart-value-text"
      data-value={value}
      className={cn("hug-w block whitespace-nowrap transition-colors duration-200", lit ? "typo-label-03-semibold text-primary-orange-500" : "typo-label-03-medium text-fg-soft")}
    >
      {format(value)}
    </span>
  )
}

/**
 * "Investment App User Age Chart" from the Keitoto library: the share of each age group that invests through an app,
 * as 3D columns under an orange-tiled question. The selected group (25-34 in Figma, the tallest bar by default) turns
 * orange with its share in orange and its label in a dark pill, and the birth years it stands for ("People born between
 * 1992 - 2001" in 2026) sit over the chart. Hover previews a group, click or the arrow keys select one. Animated with
 * anime.js: the tile pops, the birth years count back from the year, the columns rise one after another while their
 * shares count up and the pill pops in; a new group cross-fades the columns, pops its share, slides the pill over and
 * counts the years to the new ones, and new data regrows the columns.
 */
function InvestmentAppUserAgeChart({
  title = "Age of investment app user?",
  description,
  icon = <PiggyBankIcon />,
  data = sampleInvestmentAppUserAgeData,
  year = 2026,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  onMoreClick,
  locale = "en-US",
  className,
  ...props
}: InvestmentAppUserAgeChartProps) {
  const n = data.length
  const values = data.map((group) => Math.max(0, group.value))
  const max = Math.max(0, ...values)
  const tallest = values.reduce((best, value, i) => (value > values[best] ? i : best), 0)
  const [indexValue, setIndex] = useControllableState({
    value: indexProp,
    defaultValue: defaultIndex ?? tallest,
    onChange: (next: number) => {
      if (data[next]) onIndexChange?.(next, data[next])
    },
  })
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const gaps = COLUMN_GAP * Math.max(0, n - 1)
  const columnWidth = n ? (width - gaps) / n : width
  const barWidth = round(Math.max(2, Math.min(BAR_WIDTH, columnWidth * BAR_RATIO)))
  // the tallest bar fills the plot under its value
  const heights = values.map((value) => (max > 0 ? round((value / max) * MAX_BAR) : 0))
  // Content key: parents may pass new arrays on every render, so changes are detected by value.
  const heightsKey = heights.join(",")

  const [hovered, setHovered] = React.useState<number | null>(null)
  const selected = n ? Math.min(Math.max(Math.round(indexValue), 0), n - 1) : -1
  const active = hovered !== null && hovered < n ? hovered : selected
  const born = bornIn(data[active], year)

  const format = React.useCallback((value: number) => formatPercent(value, { locale, minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale])

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const bornRef = React.useRef<HTMLParagraphElement>(null)
  const bornLabelRef = React.useRef<HTMLParagraphElement>(null)
  const pillRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  // what the entrance's callbacks need at play time (the data may change, or another group be hovered, before it ends)
  const latest = React.useRef({ heights, values, born })
  useIsomorphicLayoutEffect(() => {
    latest.current = { heights, values, born }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])

  // The bars' heights on screen. A bar's value rides 4px over its top.
  const shown = React.useRef(heights)
  const draw = (frame: number[]) => {
    shown.current = frame
    const bars = all('[data-slot="investment-app-user-age-chart-bar"]')
    const labels = all('[data-slot="investment-app-user-age-chart-value"]')
    frame.forEach((height, i) => {
      if (bars[i]) bars[i].style.height = `${round(height)}px`
      if (labels[i]) labels[i].style.bottom = `${round(height + VALUE_GAP)}px`
    })
  }
  // How far the entrance has grown each bar (null without one), so new data before it is done keeps growing from there.
  const growing = React.useRef<{ t: number }[] | null>(null)
  // While the entrance counts the birth years back, a new selection leaves the counting to it.
  const countingBorn = React.useRef(false)

  // Entrance, once the card is in view: the tile pops, the birth years count back from the year as their label comes
  // in, the columns rise from their feet one after another while their shares count up, then the labels come in and
  // the pill pops in under the selected column.
  useChartEntrance(root, (timeline) => {
    const growth = latest.current.heights.map(() => ({ t: 0 }))
    growing.current = growth
    const texts = all('[data-slot="investment-app-user-age-chart-value-text"]')
    const grow = () => {
      const { heights, values } = latest.current
      draw(heights.map((height, i) => height * (growth[i]?.t ?? 1)))
      texts.forEach((el, i) => (el.textContent = format((values[i] ?? 0) * (growth[i]?.t ?? 1))))
    }
    grow()
    const bornEl = bornRef.current
    const back = { t: 0 }
    const countBack = () => {
      const target = latest.current.born
      if (!bornEl || !target) return
      const at = (to: number) => year + (to - year) * back.t
      bornEl.textContent = bornText(at(target.from), target.to === undefined ? undefined : at(target.to))
    }
    countingBorn.current = !!bornEl
    countBack()
    const pillAt = BARS_AT + Math.max(0, active) * BAR_STAGGER + GROW * 0.45
    timeline
      .add(all('[data-slot="chart-icon-tile"]'), { scale: { from: 0.6 }, opacity: { from: 0 }, duration: 700, ease: "outBack(1.8)" }, 0)
      .add(all('[data-slot="investment-app-user-age-chart-born"] > *'), { opacity: { from: 0 }, translateY: { from: 6 }, duration: 600, ease: "outQuad", delay: stagger(80) }, 100)
      .add(back, {
        t: [0, 1],
        duration: 1400,
        ease: "outExpo",
        onUpdate: countBack,
        onComplete: () => {
          countingBorn.current = false
        },
      }, 150)
      .add(all('[data-slot="investment-app-user-age-chart-value"]'), { opacity: { from: 0 }, duration: 400, ease: "outQuad", delay: stagger(BAR_STAGGER) }, BARS_AT)
      .add(all('[data-slot="investment-app-user-age-chart-axis-label"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(50) }, 350)
    growth.forEach((state, i) => timeline.add(state, { t: [0, 1], duration: GROW, ease: "outExpo", onUpdate: grow }, BARS_AT + i * BAR_STAGGER))
    if (pillRef.current) timeline.add(pillRef.current, { scale: { from: 0.7 }, opacity: { from: 0 }, duration: 500, ease: "outBack(1.7)" }, pillAt)
    return () => {
      if (growing.current === growth) growing.current = null
      countingBorn.current = false
      const { heights, values, born } = latest.current
      draw(heights)
      texts.forEach((el, i) => (el.textContent = format(values[i] ?? 0)))
      if (bornEl && born) bornEl.textContent = bornText(born.from, born.to)
    }
  })

  // New data regrows every bar from the height it has on screen (new bars from their feet). While the entrance runs,
  // the bars are redrawn as far as it has grown them (it carries on with the new heights).
  const lastHeights = React.useRef(heightsKey)
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    if (lastHeights.current === heightsKey) return
    lastHeights.current = heightsKey
    morph.current?.cancel()
    morph.current = null
    const entrance = growing.current
    if (entrance?.some((bar) => bar.t < 1)) {
      draw(heights.map((height, i) => height * (entrance[i]?.t ?? 1)))
      return
    }
    if (reduced) {
      draw(heights)
      return
    }
    const from = shown.current
    const state = { t: 0 }
    const at = () => heights.map((height, i) => (from[i] ?? 0) + (height - (from[i] ?? 0)) * state.t)
    draw(at())
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => draw(at()),
      onComplete: () => {
        morph.current = null
        draw(heights)
      },
    })
  }, [heightsKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // A new group slides the pill over (from where it is, if it is still sliding) and pops its share.
  const lastActive = React.useRef(active)
  useIsomorphicLayoutEffect(() => {
    const before = lastActive.current
    lastActive.current = active
    const pill = pillRef.current
    if (!pill || reduced || before === active || before < 0 || active < 0 || before >= n) return
    const step = columnWidth + COLUMN_GAP
    animate(pill, { translateX: [(before - active) * step + utils.get(pill, "translateX", false), 0], duration: 550, ease: "outExpo", onComplete: releaseStyles("transform") })
    const share = all('[data-slot="investment-app-user-age-chart-value-text"]')[active]
    if (share) animate(share, { scale: [0.86, 1], duration: 500, ease: "outBack(2)", onComplete: releaseStyles("transform") })
  }, [active, reduced])

  // The birth years count from the ones on screen to the new group's; a different kind of range (an open end) fades in.
  const bornCount = React.useRef<{ tween: JSAnimation | null; from: number; to: number }>({ tween: null, from: born?.from ?? 0, to: born?.to ?? 0 })
  const lastBorn = React.useRef(born)
  useIsomorphicLayoutEffect(() => {
    const before = lastBorn.current
    lastBorn.current = born
    const el = bornRef.current
    const count = bornCount.current
    if (!born) return
    if (!el || reduced || countingBorn.current || !before) {
      count.from = born.from
      count.to = born.to ?? 0
      return
    }
    if (before.label === born.label && before.from === born.from && before.to === born.to) return
    count.tween?.cancel()
    count.tween = null
    if (before.label !== born.label) {
      count.from = born.from
      count.to = born.to ?? 0
      const line = [bornLabelRef.current, el].filter((node): node is HTMLParagraphElement => !!node)
      animate(line, { opacity: [0, 1], translateY: [6, 0], duration: 400, ease: "outQuad", delay: stagger(40), onComplete: releaseStyles("opacity", "transform") })
      return
    }
    const target = born
    count.tween = animate(count, {
      from: target.from,
      to: target.to ?? 0,
      duration: 600,
      ease: "outExpo",
      onUpdate: () => {
        el.textContent = bornText(count.from, target.to === undefined ? undefined : count.to)
      },
      onComplete: () => {
        count.tween = null
        el.textContent = bornText(target.from, target.to)
      },
    })
  }, [born?.label, born?.from, born?.to, reduced])
  React.useEffect(
    () => () => {
      bornCount.current.tween?.cancel()
    },
    [],
  )

  const select = (next: number) => {
    if (!n) return
    setIndex(Math.min(Math.max(next, 0), n - 1))
  }
  const onColumnKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const next = { ArrowRight: selected + 1, ArrowDown: selected + 1, ArrowLeft: selected - 1, ArrowUp: selected - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), n - 1)
    setHovered(null)
    select(index)
    root.current?.querySelectorAll<HTMLButtonElement>('[data-slot="investment-app-user-age-chart-column"]')[index]?.focus()
  }
  const describe = (group: InvestmentAppUserAgeGroup) => {
    const years = bornIn(group, year)
    const range = years ? `, ${years.label.replace("People born", "born")} ${bornText(years.from, years.to)}` : ""
    return `${group.label}: ${format(group.value)}${range}`
  }

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <ChartIconTile>{icon}</ChartIconTile>
          <div className="flex min-w-0 flex-col gap-1.5">
            {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
            <p className="typo-heading-01-semibold -my-0.5 truncate py-0.5 text-fg-loud">{title}</p>
            <p className="typo-label-03-medium -my-0.5 truncate py-0.5 text-fg-soft">{description ?? `in ${year}`}</p>
          </div>
        </div>
        <ChartButton size="icon" corner="rounded" aria-label="More options" onClick={onMoreClick} className={RING}>
          <DotsHorizontalIcon />
        </ChartButton>
      </div>

      {born && (
        <div data-slot="investment-app-user-age-chart-born" className="flex flex-col items-start gap-2.5">
          <p ref={bornLabelRef} className="typo-label-03-medium hug-w whitespace-nowrap text-fg-soft">
            {born.label}
          </p>
          <p ref={bornRef} className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
            {bornText(born.from, born.to)}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div
          ref={plotRef}
          role="group"
          aria-label={`${title} by age`}
          data-slot="investment-app-user-age-chart-plot"
          className="relative isolate flex gap-2"
          style={{ height: PLOT_HEIGHT }}
          onPointerLeave={() => setHovered(null)}
        >
          <BarGradients ids={ids} />
          {data.map((group, i) => (
            <button
              key={i}
              type="button"
              data-slot="investment-app-user-age-chart-column"
              aria-label={describe(group)}
              aria-pressed={i === selected}
              tabIndex={i === selected ? 0 : -1}
              onPointerEnter={() => setHovered(i)}
              onClick={() => select(i)}
              onKeyDown={onColumnKeyDown}
              className="group/column relative min-w-0 flex-1 cursor-pointer outline-none"
            >
              <svg
                aria-hidden
                data-slot="investment-app-user-age-chart-bar"
                viewBox={BAR_VIEW}
                preserveAspectRatio="none"
                className="pointer-events-none absolute bottom-0"
                style={{ left: `calc(50% - ${barWidth / 2}px)`, width: barWidth, height: heights[i] }}
              >
                <BarDrawing ids={ids} lit={i === active} />
              </svg>
              {/* the share, centred 4px over the bar (and over the white fade, should a bar be short) */}
              <span
                aria-hidden
                data-slot="investment-app-user-age-chart-value"
                className="pointer-events-none absolute left-1/2 z-[1] -translate-x-1/2"
                style={{ bottom: round(heights[i] + VALUE_GAP) }}
              >
                <BarValue value={group.value} format={format} lit={i === active} />
              </span>
              {/* keyboard focus rings the column */}
              <span
                aria-hidden
                className="pointer-events-none absolute -inset-1 z-[1] rounded-xl opacity-0 ring-2 ring-primary-orange-500/40 transition-opacity duration-150 group-focus-visible/column:opacity-100"
              />
            </button>
          ))}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bg-linear-to-b/srgb from-surface-white/0 to-surface-white to-[83.58%]"
            style={{ top: FADE_TOP, height: FADE_HEIGHT }}
          />
        </div>

        {/* Figma "X Axis Labels": a 64px cell per column, the selected one a Background/Muted pill with white text */}
        <div aria-hidden className="relative flex gap-2">
          {active >= 0 && (
            <span
              ref={pillRef}
              data-slot="investment-app-user-age-chart-pill"
              className="absolute inset-y-0 rounded-lg bg-surface-muted"
              style={{ left: `calc(${active} * ((100% - ${gaps}px) / ${n} + ${COLUMN_GAP}px))`, width: `calc((100% - ${gaps}px) / ${n})` }}
            />
          )}
          {data.map((group, i) => (
            <span key={`${i}-${group.label}`} data-slot="investment-app-user-age-chart-axis-label" className="relative flex min-w-0 flex-1 justify-center p-1.5">
              <span
                className={cn(
                  "-my-0.5 truncate py-0.5 text-center transition-colors duration-200",
                  i === active ? "typo-label-02-semibold text-fg-white" : "typo-label-02-regular text-fg-soft",
                )}
              >
                {group.label}
              </span>
            </span>
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

export { InvestmentAppUserAgeChart, sampleInvestmentAppUserAgeData, type InvestmentAppUserAgeChartProps, type InvestmentAppUserAgeGroup }
