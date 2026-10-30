"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ChartIconTile } from "@/components/ui/chart-icon-tile"
import { CalendarSolidIcon, ChevronDownIcon, PieChartSegmentsIcon } from "@/components/ui/chart-icons"
import { ChartMenu, ChartMenuContent, ChartMenuRadioGroup, ChartMenuRadioItem, ChartMenuTrigger } from "@/components/ui/chart-menu"
import { ChartSwatch } from "@/components/ui/chart-swatch"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatCurrency, formatTime } from "@/lib/chart-format"
import { fittedDash, niceTicks, seededRandom } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

/** One slot of a period: a bar from what came in, down through each thing the money went on, to what was left. */
type SpendingRangeSlot = {
  /**
   * When the slot starts: an ISO date or date-time ("2026-05-03T05:00", read as UTC unless it names a zone) or ms. It
   * runs until the next slot starts (the last one until the period's `end`).
   */
  start: string | number
  /** What came in during the slot: where its bar starts. */
  moneyIn: number
  /** What went out, in order: a capsule each (an expense, or a shorter stretch's spending), stacked down from the money in. */
  moneyOut: number[]
  /** What the slot's spending usually comes to: whatever went out past it is orange. */
  usual?: number
}

/** One option of the period menu and the slots the card shows for it. */
type SpendingRangePeriod = {
  value: string
  label: string
  /** The period in slots, oldest first: a bar each. */
  slots: SpendingRangeSlot[]
  /** When the period ends (exclusive): the end of its last slot. */
  end: string | number
  /** The calendar unit the x axis names and the lowest stat counts in ("day" unless set). */
  unit?: "day" | "month"
  /** The label over the lowest unit ("Lowest month" for a year by month); the card's `lowestLabel` by default. */
  lowestLabel?: string
}

type SpendingRangeCurrency = {
  /** ISO 4217 code ("USD"): the button's label and the amounts' currency. */
  code: string
  /** A 16px glyph before the code (the sample gives USD Figma's flag). */
  flag?: React.ReactNode
  /** What one unit of the data's currency (the first in the list) is worth in this one. 1 by default. */
  rate?: number
}

/** One bar as the card shows it, in the shown currency. */
type SpendingRangeBar = {
  /** The slot's start and end (ms). */
  start: number
  end: number
  moneyIn: number
  moneyOut: number[]
  /** What went out in all. */
  spent: number
  /** What was left: money in minus what went out (below zero when more went out than came in). */
  left: number
  usual?: number
  /** How far the spending went past its usual (0 when it didn't). */
  over: number
}

type SpendingOverviewRangeChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The glyph in the orange tile (16px, white). */
  icon?: React.ReactNode
  /** The labels over the period's spending, its daily average and its lowest day. */
  totalLabel?: string
  averageLabel?: string
  lowestLabel?: string
  /** The period menu's options, each with its slots. */
  periods?: SpendingRangePeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The currency menu. The data is in the first one; a single currency shows no menu. */
  currencies?: SpendingRangeCurrency[]
  /** The shown currency (a `code` from `currencies`). */
  currency?: string
  defaultCurrency?: string
  onCurrencyChange?: (currency: string) => void
  /** The y-axis values in the shown currency, lowest first. Four round values around the bars by default. */
  ticks?: number[]
  /** The selected bar (an index into the period's slots), or null for none (the Figma card). */
  index?: number | null
  defaultIndex?: number | null
  onIndexChange?: (index: number | null, bar: SpendingRangeBar | null) => void
  /**
   * Text for a stretch of time: a day or month under the axis ("May 3", "Mar") and a slot in the tooltip ("Sun, May 3 ·
   * 5:03 AM – 9:28 AM", "Fri, Apr 24", "March 2026"). `start` and `end` are ms (UTC).
   */
  formatDate?: (start: number, end: number, context: "axis" | "tooltip") => string
  locale?: string
}

/** A bar on screen: its left edge, its top (the money in) and where each capsule ends, the last one at the bottom. */
type Shape = {
  x: number
  top: number
  cuts: number[]
  /** Where the orange starts (the usual): the bottom when the spending stayed under it. */
  over: number
  /** Where the red starts (zero): the bottom when something was left. */
  below: number
}

// Figma geometry ("Spending Overview Range Chart" 1473:79557)
const PLOT_WIDTH = 754
const PLOT_HEIGHT = 200
const GRID_TOP = 16 // Figma's 1px grid lines cover [y - 1, y]: the top one ends at 16…
const GRID_BOTTOM = 196 // …the axis at 196
const BASE = GRID_BOTTOM - 1 // the lowest tick's value sits on the axis' top edge…
const SPAN = GRID_BOTTOM - GRID_TOP // …and the highest one 180px above it, on the top line's top edge
const TICK_COUNT = 4
const BAR_WIDTH = 8
const BAR_INSET = 3 // the first and last bars stand 3px in from the plot's edges, the others spread evenly between
const RADIUS = 4 // Figma's 8 on an 8px capsule: round ends
const GAP = 2 // between a slot's capsules, taken from the one above (a stack is as tall as what went out)
const TIP_GAP = 8 // between the active bar and the tooltip
const TIP_DROP = 6 // the tooltip's top is 6px under the bar's top
const TIP_PADDING_X = 24 // the tooltip's 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const LABEL_GAP = 12 // the least space between two x-axis labels
const LABEL_CHAR = 7.5 // about how wide a character of Label/02 is
const BARS_AT = 250
const BAR_STAGGER = 22
const DROP = 850 // a bar runs down from its money in
const OVER_DELAY = 520 // the orange rises from the bottom this long after its bar starts
const OVER_RISE = 650
const MORPH = 750
const RIDE = 450
const DAY = 86_400_000
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange
const BAR = '[data-slot="spending-overview-range-chart-bar"]'

const round = (n: number) => Math.round(n * 1000) / 1000
const round2 = (n: number) => Math.round(n * 100) / 100
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** Milliseconds for an ISO date or date-time, read as UTC unless it names a zone (so the server and the browser agree). */
function timeOf(value: string | number) {
  if (typeof value === "number") return value
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return Date.parse(value)
  return Date.parse(value.includes("T") ? `${value}Z` : `${value}T00:00:00Z`)
}

/** Figma "united states" (16px), drawn on Background/Disable. */
function UsFlag(props: React.ComponentProps<"svg">) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden data-slot="flag" {...props}>
      <circle cx="8" cy="8" r="8" className="fill-surface-disable" />
      <path d="M7.65234 7.99981H16.0002C16.0002 7.27775 15.9039 6.57825 15.7246 5.91284H7.65234V7.99981Z" fill="#d80027" />
      <path d="M7.65234 3.82598H14.826C14.3362 3.02686 13.7101 2.32051 12.98 1.73901H7.65234V3.82598Z" fill="#d80027" />
      <path d="M7.99941 15.9999C9.88219 15.9999 11.6127 15.3491 12.9793 14.2607H3.01953C4.38609 15.3491 6.11663 15.9999 7.99941 15.9999Z" fill="#d80027" />
      <path d="M1.17398 12.1739H14.8256C15.2188 11.5324 15.5237 10.8311 15.7242 10.0869H0.275391C0.475922 10.8311 0.780828 11.5324 1.17398 12.1739Z" fill="#d80027" />
      <path
        d="M3.70575 1.24931H4.43478L3.75666 1.74197L4.01569 2.53912L3.33759 2.04647L2.6595 2.53912L2.88325 1.85047C2.28619 2.34781 1.76287 2.9305 1.33162 3.57975H1.56522L1.13356 3.89334C1.06631 4.00553 1.00181 4.1195 0.94 4.23516L1.14612 4.86956L0.761563 4.59016C0.665969 4.79269 0.578531 4.99978 0.499938 5.21119L0.727031 5.91019H1.56522L0.887094 6.40284L1.14612 7.2L0.468031 6.70734L0.0618437 7.00247C0.0211875 7.32928 0 7.66216 0 8H8C8 3.58175 8 3.06087 8 0C6.41963 0 4.94641 0.458438 3.70575 1.24931ZM4.01569 7.2L3.33759 6.70734L2.6595 7.2L2.91853 6.40284L2.24041 5.91019H3.07859L3.33759 5.11303L3.59659 5.91019H4.43478L3.75666 6.40284L4.01569 7.2ZM3.75666 4.07241L4.01569 4.86956L3.33759 4.37691L2.6595 4.86956L2.91853 4.07241L2.24041 3.57975H3.07859L3.33759 2.78259L3.59659 3.57975H4.43478L3.75666 4.07241ZM6.88525 7.2L6.20716 6.70734L5.52906 7.2L5.78809 6.40284L5.10997 5.91019H5.94816L6.20716 5.11303L6.46616 5.91019H7.30434L6.62622 6.40284L6.88525 7.2ZM6.62622 4.07241L6.88525 4.86956L6.20716 4.37691L5.52906 4.86956L5.78809 4.07241L5.10997 3.57975H5.94816L6.20716 2.78259L6.46616 3.57975H7.30434L6.62622 4.07241ZM6.62622 1.74197L6.88525 2.53912L6.20716 2.04647L5.52906 2.53912L5.78809 1.74197L5.10997 1.24931H5.94816L6.20716 0.452156L6.46616 1.24931H7.30434L6.62622 1.74197Z"
        fill="#0052b4"
      />
    </svg>
  )
}

const sampleSpendingRangeCurrencies: SpendingRangeCurrency[] = [
  { code: "USD", flag: <UsFlag /> },
  { code: "EUR", rate: 0.86 },
  { code: "GBP", rate: 0.75 },
]

// The Figma week: Friday 1 to Thursday 7 May 2026 in 38 equal slots (4 h 25 min each), as many as Figma draws bars.
// Read on the $5K–$20K axis the bars produce (12px for every $1K), each bar starts at the slot's money in and each
// capsule is something it went on (counting the 2px gap under it); the three orange ends are what Sunday's slots from
// 5 AM to 6 PM spent past their usual. The other slots stay under theirs (those usuals are generated).
const WEEK_START = Date.UTC(2026, 4, 1)
const WEEK_SLOT = (7 * DAY) / 38
const FIGMA_WEEK: [number, number[], number?][] = [
  [17750, [3500, 666.67]],
  [16083.33, [4083.33]],
  [17750, [3500, 1500]],
  [14166.67, [2916.67]],
  [16083.33, [2916.67]],
  [13083.33, [3666.67, 833.33]],
  [17250, [1666.67, 3416.67]],
  [18833.33, [1666.67, 500, 3416.67]],
  [16333.33, [2500, 666.67, 3583.33]],
  [15250, [3500, 666.67]],
  [13583.33, [4083.33]],
  [15250, [3500, 1500]],
  [11666.67, [2916.67], 1416.67],
  [13583.33, [2916.67], 1833.33],
  [10583.33, [1000, 3500], 2500],
  [14750, [1666.67, 3416.67]],
  [16333.33, [1666.67, 500, 3416.67]],
  [13833.33, [2500, 666.67, 3583.33]],
  [14166.67, [2916.67]],
  [16083.33, [2916.67]],
  [13083.33, [3666.67, 833.33]],
  [16333.33, [2500, 666.67, 3583.33]],
  [18583.33, [3500, 666.67]],
  [18583.33, [3500, 1500]],
  [10833.33, [2916.67]],
  [12750, [2916.67]],
  [13916.67, [1666.67, 3416.67]],
  [15000, [1416.67]],
  [16916.67, [4166.67]],
  [17500, [2500]],
  [16666.67, [2583.33]],
  [14500, [2083.33]],
  [17166.67, [1666.67, 1083.33, 2500]],
  [17166.67, [833.33, 1750]],
  [17166.67, [2666.67, 666.67]],
  [15333.33, [2500]],
  [13750, [833.33, 1750]],
  [15333.33, [2250, 666.67]],
]

/** The Figma week's slots, each with a usual: Figma's where the orange shows, a little over the spending elsewhere. */
function figmaWeek(): SpendingRangeSlot[] {
  const random = seededRandom(38)
  return FIGMA_WEEK.map(([moneyIn, moneyOut, usual], i) => ({
    start: WEEK_START + i * WEEK_SLOT,
    moneyIn,
    moneyOut,
    usual: usual ?? Math.round((sum(moneyOut) * (1.08 + random() * 0.45)) / 50) * 50,
  }))
}

/**
 * `count` generated days from `start`, a capsule per third of the day (night, day, evening). Their money in and spending
 * run like the Figma week's days; `over` lists the days that spent past their usual.
 */
function sampleDays(seed: number, start: number, count: number, over: number[]): SpendingRangeSlot[] {
  const random = seededRandom(seed)
  return Array.from({ length: count }, (_, i) => {
    const level = 0.8 + random() * 0.4
    const moneyOut = [0.25, 0.42, 0.33].map((share) => round2(21600 * level * share * (0.7 + random() * 0.6)))
    const spent = sum(moneyOut)
    const usual = over.includes(i) ? spent * (0.72 + random() * 0.12) : spent * (1.06 + random() * 0.4)
    return { start: start + i * DAY, moneyIn: round2(84000 * (0.9 + random() * 0.2)), moneyOut, usual: Math.round(usual / 100) * 100 }
  })
}

/** The Figma week as days: a capsule per third of the day, adding up the slots whose middle falls in it. */
function weekByDay(week: SpendingRangeSlot[]): SpendingRangeSlot[] {
  return Array.from({ length: 7 }, (_, day) => {
    const slots = week.filter((_, i) => Math.floor(((i + 0.5) * 7) / 38) === day)
    const third = (i: number) => Math.floor(((((i + 0.5) * WEEK_SLOT) % DAY) / DAY) * 3)
    const index = (slot: SpendingRangeSlot) => week.indexOf(slot)
    return {
      start: WEEK_START + day * DAY,
      moneyIn: round2(sum(slots.map((slot) => slot.moneyIn))),
      moneyOut: [0, 1, 2]
        .map((part) => round2(sum(slots.filter((slot) => third(index(slot)) === part).map((slot) => sum(slot.moneyOut)))))
        .filter((amount) => amount > 0),
      usual: round2(sum(slots.map((slot) => slot.usual ?? 0))),
    }
  })
}

/** May 2025 to April 2026 by month, generated: a capsule per third of the month (days 1–10, 11–20, 21 to the end). */
function sampleMonths(seed: number, over: number[]): SpendingRangeSlot[] {
  const random = seededRandom(seed)
  return Array.from({ length: 12 }, (_, i) => {
    const start = Date.UTC(2025, 4 + i, 1)
    const days = Math.round((Date.UTC(2025, 5 + i, 1) - start) / DAY)
    const level = 0.88 + random() * 0.24
    const moneyOut = [10, 10, days - 20].map((length) => round2(length * 21600 * level * (0.85 + random() * 0.3)))
    const spent = sum(moneyOut)
    const usual = over.includes(i) ? spent * (0.86 + random() * 0.06) : spent * (1.03 + random() * 0.15)
    return { start, moneyIn: round2(days * 84000 * (0.94 + random() * 0.12)), moneyOut, usual: Math.round(usual / 1000) * 1000 }
  })
}

const sampleWeek = figmaWeek()

const sampleSpendingRangePeriods: SpendingRangePeriod[] = [
  { value: "weekly", label: "Weekly", slots: sampleWeek, end: WEEK_START + 7 * DAY },
  // the last 30 days: 8 April to 7 May, the Figma week by day at the end
  { value: "monthly", label: "Monthly", slots: [...sampleDays(9, WEEK_START - 23 * DAY, 23, [4, 12, 19]), ...weekByDay(sampleWeek)], end: WEEK_START + 7 * DAY },
  // the last twelve full months
  { value: "yearly", label: "Yearly", slots: sampleMonths(31, [2, 7]), end: Date.UTC(2026, 4, 1), unit: "month", lowestLabel: "Lowest month" },
]

/** The bars of a period in the shown currency, with each slot's start and end. */
function periodBars(period: SpendingRangePeriod | undefined, rate: number): SpendingRangeBar[] {
  if (!period) return []
  const starts = period.slots.map((slot) => timeOf(slot.start))
  const end = timeOf(period.end)
  return period.slots.map((slot, i) => {
    const moneyOut = slot.moneyOut.map((amount) => Math.max(0, amount) * rate)
    const spent = sum(moneyOut)
    const usual = slot.usual === undefined ? undefined : slot.usual * rate
    return {
      start: starts[i],
      end: starts[i + 1] ?? end,
      moneyIn: slot.moneyIn * rate,
      moneyOut,
      spent,
      left: slot.moneyIn * rate - spent,
      usual,
      over: usual === undefined ? 0 : Math.max(0, spent - usual),
    }
  })
}

/** The calendar days or months a period covers, from the day or month its first slot starts in. */
function periodUnits(bars: SpendingRangeBar[], unit: "day" | "month") {
  const first = bars[0]?.start
  const last = bars[bars.length - 1]?.end
  if (first === undefined || last === undefined) return []
  const units: { start: number; end: number }[] = []
  if (unit === "day") {
    for (let t = Math.floor(first / DAY) * DAY; t < last; t += DAY) units.push({ start: t, end: t + DAY })
    return units
  }
  const date = new Date(first)
  for (let year = date.getUTCFullYear(), month = date.getUTCMonth(); ; month++) {
    const start = Date.UTC(year, month, 1)
    if (start >= last) break
    units.push({ start, end: Date.UTC(year, month + 1, 1) })
  }
  return units
}

/**
 * The period's spending, its daily average and its lowest day (or month): the slots are counted in the unit their
 * middle falls in. A unit without a slot (longer slots) has no figure, and a unit the period only partly covers (the
 * month so far) is left out of the lowest unless every unit is partial.
 */
function periodStats(bars: SpendingRangeBar[], units: { start: number; end: number }[]) {
  const total = sum(bars.map((bar) => bar.spent))
  const span = bars.length ? bars[bars.length - 1].end - bars[0].start : 0
  const average = span > 0 ? total / Math.max(1, Math.round(span / DAY)) : total
  const periodStart = bars[0]?.start ?? 0
  const periodEnd = bars[bars.length - 1]?.end ?? 0
  const totals = units
    .map((unit) => {
      const inside = bars.filter((bar) => (bar.start + bar.end) / 2 >= unit.start && (bar.start + bar.end) / 2 < unit.end)
      return { ...unit, spent: sum(inside.map((bar) => bar.spent)), slots: inside.length, full: unit.start >= periodStart && unit.end <= periodEnd }
    })
    .filter((unit) => unit.slots > 0)
  const candidates = totals.some((unit) => unit.full) ? totals.filter((unit) => unit.full) : totals
  const lowest = candidates.reduce<(typeof totals)[number] | null>((low, unit) => (low === null || unit.spent < low.spent ? unit : low), null)
  return { total, average, lowest }
}

/**
 * Where everything sits at a plot width. The y scale runs from the lowest tick on the axis (195) to the highest on the
 * top line (15); the bars are 8px capsules spread evenly from 3px inside the plot's left edge to 3px inside its right
 * one, and time runs through them: each slot spans a bar's pitch, centred on its bar.
 */
function layoutChart(bars: SpendingRangeBar[], units: { start: number; end: number }[], ticksProp: number[] | undefined, width: number) {
  const min = Math.min(...bars.map((bar) => bar.left))
  const max = Math.max(...bars.map((bar) => bar.moneyIn))
  const ticks = ticksProp?.length ? [...ticksProp].sort((a, b) => a - b) : bars.length ? niceTicks(min, max > min ? max : min + 1, TICK_COUNT) : niceTicks(0, 1, TICK_COUNT)
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const y = (value: number) => (hi > lo ? BASE - ((Math.min(Math.max(value, lo), hi) - lo) / (hi - lo)) * SPAN : BASE)
  const n = bars.length
  const pitch = n > 1 ? Math.max(0, width - 2 * BAR_INSET - BAR_WIDTH) / (n - 1) : width
  const center = (i: number) => (n > 1 ? BAR_INSET + BAR_WIDTH / 2 + i * pitch : width / 2)
  const shapes: Shape[] = bars.map((bar, i) => {
    let value = bar.moneyIn
    const cuts = bar.moneyOut.map((amount) => y((value -= amount)))
    const bottom = cuts[cuts.length - 1] ?? y(bar.moneyIn)
    return {
      x: center(i) - BAR_WIDTH / 2,
      top: y(bar.moneyIn),
      cuts,
      over: bar.over > 0 ? y(bar.moneyIn - (bar.usual ?? 0)) : bottom,
      below: bar.left < 0 ? Math.min(y(0), bottom) : bottom,
    }
  })
  /** x of a time: through the slot it falls in, each slot as wide as the pitch and centred on its bar. */
  const xOf = (time: number) => {
    if (!n) return 0
    let i = 0
    while (i < n - 1 && time >= bars[i].end) i++
    const bar = bars[i]
    const share = bar.end > bar.start ? (time - bar.start) / (bar.end - bar.start) : 0.5
    return center(i) + (share - 0.5) * (n > 1 ? pitch : width)
  }
  // a 1px line over [y, y + 1] under each tick's value: dashed, the axis (the lowest) solid
  const grid = ticks.map((tick) => ({ tick, y: y(tick) + 0.5, solid: tick === lo }))
  // a day (month) the period only partly covers is named at the middle of the part it covers
  const first = bars[0]?.start ?? 0
  const last = bars[bars.length - 1]?.end ?? 0
  const unitMarks = units.map((unit) => ({ ...unit, x: xOf((Math.max(unit.start, first) + Math.min(unit.end, last)) / 2) }))
  return { ticks, shapes, pitch, grid, centers: bars.map((_, i) => center(i)), unitMarks }
}

/** An 8px capsule from `top` to `bottom`: round ends, or a pill when it is shorter than 8px. */
function capsule(x: number, top: number, bottom: number) {
  const h = bottom - top
  if (h <= 0.01) return ""
  const r = round(Math.min(RADIUS, h / 2))
  const [l, rt, t, b] = [x, x + BAR_WIDTH, top, bottom].map(round)
  return `M ${l} ${round(t + r)} A ${r} ${r} 0 0 1 ${round(l + r)} ${t} H ${round(rt - r)} A ${r} ${r} 0 0 1 ${rt} ${round(t + r)} V ${round(b - r)} A ${r} ${r} 0 0 1 ${round(rt - r)} ${b} H ${round(l + r)} A ${r} ${r} 0 0 1 ${l} ${round(b - r)} Z`
}

/** Each capsule's top and bottom: it ends 2px short of the next one (less when the next one is shorter than that). */
function capsuleSpans(s: Shape) {
  const spans: [number, number][] = []
  let from = s.top
  s.cuts.forEach((cut, k) => {
    const next = s.cuts[k + 1]
    const gap = next === undefined ? 0 : Math.min(GAP, Math.max(0, next - cut))
    spans.push([from, Math.max(from, cut - gap)])
    from = cut
  })
  return spans
}

const grayPath = (s: Shape) =>
  capsuleSpans(s)
    .map(([top, bottom]) => capsule(s.x, top, bottom))
    .join(" ")
/** The part of each capsule from `from` down (Figma: a round-cornered fill inside the capsule, clipped by it). */
const partPath = (s: Shape, from: number) =>
  capsuleSpans(s)
    .map(([top, bottom]) => (bottom > from ? capsule(s.x, Math.max(top, from), bottom) : ""))
    .join(" ")

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const bottomOf = (s: Shape) => s.cuts[s.cuts.length - 1] ?? s.top
function lerpShape(a: Shape, b: Shape, t: number): Shape {
  const count = Math.max(a.cuts.length, b.cuts.length)
  // a stack with fewer capsules gets empty ones at its bottom, so capsules come and go by growing and shrinking
  const pad = (s: Shape) => Array.from({ length: count }, (_, k) => s.cuts[k] ?? bottomOf(s))
  const from = pad(a)
  const to = pad(b)
  return {
    x: lerp(a.x, b.x, t),
    top: lerp(a.top, b.top, t),
    cuts: to.map((cut, k) => lerp(from[k], cut, t)),
    over: lerp(a.over, b.over, t),
    below: lerp(a.below, b.below, t),
  }
}
/** The shape run down `drop` of the way from its money in, its orange and red risen `rise` of the way from its bottom. */
function grownShape(s: Shape, drop: number, rise: number): Shape {
  const bottom = lerp(s.top, bottomOf(s), drop)
  return {
    ...s,
    cuts: s.cuts.map((cut) => Math.min(cut, bottom)),
    over: lerp(bottom, Math.max(s.over, s.top), drop < 1 ? 0 : rise),
    below: lerp(bottom, Math.max(s.below, s.top), drop < 1 ? 0 : rise),
  }
}
/** A bar that is leaving: it runs back up into its money in. */
const shrunkShape = (s: Shape, t: number): Shape => grownShape(s, 1 - t, 1 - t)

type TooltipText = { date: string; spent: string; over: string | null; flow: string }

/** The tooltip's lines. Rendered twice: visible (its amounts count) and as an invisible copy that is measured. */
function TooltipLines({
  text,
  labels,
  spentRef,
  overRef,
}: {
  text: TooltipText
  labels: { spent: string; over: string }
  spentRef?: React.Ref<HTMLSpanElement>
  overRef?: React.Ref<HTMLSpanElement>
}) {
  return (
    <>
      <span className="typo-label-02-regular hug-w text-fg-soft">{text.date}</span>
      <span className="flex items-center gap-1.5">
        {/* Background/Subdued: the bars' Background/Base disappears in a swatch (as on Cash Flow Daily Bar) */}
        <ChartSwatch className="h-5 w-1 bg-surface-subdued" />
        <span ref={spentRef} className="typo-label-03-medium hug-w text-fg-loud">
          {text.spent}
        </span>
        <span className="typo-label-02-regular hug-w text-fg-soft">{labels.spent}</span>
      </span>
      {text.over !== null && (
        <span className="flex items-center gap-1.5">
          <ChartSwatch className="h-5 w-1 bg-primary-orange-500" />
          <span ref={overRef} className="typo-label-03-medium hug-w text-primary-orange-500">
            {text.over}
          </span>
          <span className="typo-label-02-regular hug-w text-fg-soft">{labels.over}</span>
        </span>
      )}
      <span className="typo-label-02-regular hug-w text-fg-soft">{text.flow}</span>
    </>
  )
}

/** A figure in the stats row; a new value counts from the previous one. */
function Stat({
  label,
  value,
  format,
  valueRef,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & { label: string; value: number; format: (value: number) => string; valueRef: React.RefObject<HTMLParagraphElement | null> }) {
  useCountUp(valueRef, value, format, { duration: 900 })
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2" {...props}>
      <p className="typo-label-03-medium hug-w whitespace-nowrap text-fg-soft">{label}</p>
      <p ref={valueRef} data-slot="spending-overview-range-chart-stat-value" className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
        {format(value)}
      </p>
    </div>
  )
}

/**
 * "Spending Overview Range Chart" from the Keitoto library: an orange-tiled spending card with a currency and a period
 * menu, the period's spending, its daily average and its lowest day, and a floating bar per slot of the period on a
 * dashed grid. A bar starts at what came in during the slot and runs down through each thing the money went on (a grey
 * capsule each, 2px apart) to what was left; whatever went out past the slot's usual is orange (and red below zero).
 * Hover, a tap or the arrow keys pick a slot: its bar darkens, its day's label darkens and a tooltip gives what it spent,
 * how far past its usual and what came in and was left; hovering the lowest day lights that day's bars. The period menu
 * shows the week (the Figma card), the last 30 days or the year by month; the currency menu converts every amount.
 * Animated with anime.js: the tile pops, the stats count up, the grid draws across, the bars run down from their money
 * in one after another and the orange rises into their ends; a new period or currency morphs the bars (capsules grow,
 * shrink and slide, new bars run down, gone ones run back up) while the stats count, and the tooltip rides from bar to bar.
 */
function SpendingOverviewRangeChart({
  title = "Spending Overview",
  icon = <PieChartSegmentsIcon />,
  totalLabel = "Total spending",
  averageLabel = "Daily average",
  lowestLabel = "Lowest day",
  periods = sampleSpendingRangePeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  currencies = sampleSpendingRangeCurrencies,
  currency: currencyProp,
  defaultCurrency,
  onCurrencyChange,
  ticks: ticksProp,
  index: indexProp,
  defaultIndex = null,
  onIndexChange,
  formatDate,
  locale = "en-US",
  className,
  ...props
}: SpendingOverviewRangeChartProps) {
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod ?? periods[0]?.value ?? "", onChange: onPeriodChange })
  const period = periods.find((p) => p.value === periodValue) ?? periods[0]
  const [currencyCode, setCurrency] = useControllableState({
    value: currencyProp,
    defaultValue: defaultCurrency ?? currencies[0]?.code ?? "USD",
    onChange: onCurrencyChange,
  })
  const currency = currencies.find((c) => c.code === currencyCode) ?? { code: currencyCode }
  const rate = currency.rate ?? 1
  const unit = period?.unit ?? "day"
  const bars = React.useMemo(() => periodBars(period, rate), [period, rate])
  const units = React.useMemo(() => periodUnits(bars, unit), [bars, unit])
  const { total, average, lowest } = React.useMemo(() => periodStats(bars, units), [bars, units])
  const n = bars.length
  const [indexValue, setIndex] = useControllableState<number | null>({
    value: indexProp,
    defaultValue: defaultIndex,
    onChange: (next) => onIndexChange?.(next, next === null ? null : (bars[next] ?? null)),
  })
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const { ticks, shapes, pitch, grid, centers, unitMarks } = React.useMemo(() => layoutChart(bars, units, ticksProp, width), [bars, units, ticksProp, width])
  const keys = bars.map((bar) => `${bar.start}-${bar.end}`)
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const shapeKey = shapes.map((s, i) => `${keys[i]}=${round(s.x)},${round(s.top)},${s.cuts.map(round).join("/")},${round(s.over)},${round(s.below)}`).join(";")
  const ticksKey = ticks.join(";")
  const labelsKey = `${period?.value}:${units.map((u) => u.start).join(";")}`

  // The hovered bar wins over the selected one; when the pointer leaves, the tooltip fades out where it was.
  const [hovered, setHovered] = React.useState<number | null>(null)
  const [held, setHeld] = React.useState(0)
  const [lowLit, setLowLit] = React.useState(false)
  const selected = indexValue !== null && indexValue >= 0 && indexValue < n ? Math.round(indexValue) : null
  const active = hovered !== null && hovered < n ? hovered : selected
  const visible = active !== null
  const at = Math.max(0, Math.min(active ?? held, n - 1))
  const bar = bars[at]
  const shape = shapes[at]
  const hover = (i: number | null) => {
    setHovered(i)
    if (i !== null) setHeld(i)
  }
  const select = (i: number | null) => {
    setIndex(i)
    if (i !== null) setHeld(i)
  }

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency: currency.code }), [locale, currency.code])
  const dateText = (start: number, end: number, context: "axis" | "tooltip") => {
    if (formatDate) return formatDate(start, end, context)
    const length = end - start
    if (length >= 27 * DAY) return formatTime(start, context === "axis" ? { month: "short" } : { month: "long", year: "numeric" }, locale)
    if (context === "axis" || length >= DAY) return formatTime(start, context === "axis" ? { month: "short", day: "numeric" } : { weekday: "short", month: "short", day: "numeric" }, locale)
    const time = (t: number) => formatTime(t, { hour: "numeric", minute: "2-digit" }, locale)
    return `${formatTime(start, { weekday: "short", month: "short", day: "numeric" }, locale)} · ${time(start)} – ${time(end)}`
  }
  const tipLabels = { spent: "spent", over: "more than usual" }
  const tooltip: TooltipText | undefined = bar
    ? {
        date: dateText(bar.start, bar.end, "tooltip"),
        spent: money(bar.spent),
        over: bar.over > 0 ? money(bar.over) : null,
        flow: `${money(bar.moneyIn)} in · ${money(bar.left)} left`,
      }
    : undefined

  // The tooltip sits right of the bar, or left of it when it would run past the plot, its top 6px under the bar's (kept
  // inside the plot). Its size is measured on an invisible copy that holds the final text.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 180, height: 98 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const flipped = shape ? shape.x + BAR_WIDTH + TIP_GAP + tipWidth > width : false
  const tipLeft = shape ? Math.round(flipped ? Math.max(0, shape.x - TIP_GAP - tipWidth) : shape.x + BAR_WIDTH + TIP_GAP) : 0
  const tipTop = shape ? Math.round(Math.min(Math.max(shape.top + TIP_DROP, 0), Math.max(0, PLOT_HEIGHT - tipHeight))) : 0

  // The x axis names every day (month), or every second (third…) one when they come too close for their labels.
  const axisLabels = unitMarks.map((u) => dateText(u.start, u.end, "axis"))
  const unitPitch = unitMarks.length > 1 ? (unitMarks[unitMarks.length - 1].x - unitMarks[0].x) / (unitMarks.length - 1) : width
  const longest = Math.max(0, ...axisLabels.map((label) => label.length))
  const every = unitPitch > 0 ? Math.max(1, Math.ceil((longest * LABEL_CHAR + LABEL_GAP) / unitPitch)) : 1
  // the unit the active slot falls in, or the lowest one while its stat is hovered
  const activeBar = active !== null ? bars[active] : null
  const litUnit = activeBar
    ? units.findIndex((u) => (activeBar.start + activeBar.end) / 2 >= u.start && (activeBar.start + activeBar.end) / 2 < u.end)
    : lowLit && lowest
      ? units.findIndex((u) => u.start === lowest.start)
      : -1
  const lowestIn = (b: SpendingRangeBar) => lowLit && !!lowest && (b.start + b.end) / 2 >= lowest.start && (b.start + b.end) / 2 < lowest.end

  const reduced = useReducedMotion()
  // useId() may contain characters that don't belong in a url(#…) reference
  const ids = React.useId().replace(/[^\w-]/g, "")
  const ghostId = `${ids}-ghost`
  const root = React.useRef<HTMLDivElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const averageRef = React.useRef<HTMLParagraphElement>(null)
  const lowestRef = React.useRef<HTMLParagraphElement>(null)
  const ghostsRef = React.useRef<SVGGElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipSpentRef = React.useRef<HTMLSpanElement>(null)
  const tipOverRef = React.useRef<HTMLSpanElement>(null)
  const lowestValue = lowest?.spent ?? 0
  const texts = { total: money(total), average: money(average), lowest: money(lowestValue) }
  // what the entrance's callbacks need at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ shapes, total, average, lowestValue, texts })
  useIsomorphicLayoutEffect(() => {
    latest.current = { shapes, total, average, lowestValue, texts }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  /** The paths of each bar on screen (capsules, their clip, orange, red), by bar index. */
  const paths = () =>
    all(BAR).map((el) => ({
      gray: el.querySelector<SVGPathElement>('[data-part="gray"]'),
      clip: el.querySelector<SVGPathElement>('[data-part="clip"]'),
      over: el.querySelector<SVGPathElement>('[data-part="over"]'),
      below: el.querySelector<SVGPathElement>('[data-part="below"]'),
    }))
  type BarPaths = ReturnType<typeof paths>[number]
  const paint = (el: BarPaths | undefined, s: Shape | undefined) => {
    if (!el || !s) return
    const gray = grayPath(s)
    el.gray?.setAttribute("d", gray)
    el.clip?.setAttribute("d", gray)
    el.over?.setAttribute("d", partPath(s, s.over))
    el.below?.setAttribute("d", partPath(s, s.below))
  }
  // How far the entrance has run each bar down (and risen its orange), null without one, so a redraw before it is done
  // (the card resized as its font loads, new data) keeps the bars where the entrance has them.
  const growing = React.useRef<{ drop: number; rise: number }[] | null>(null)

  // New values count from the previous ones.
  useCountUp(tipSpentRef, bar?.spent ?? 0, money, { duration: 400 })
  useCountUp(tipOverRef, bar?.over ?? 0, money, { duration: 400 })

  // Entrance, once the card is in view: the tile pops, the stats count up, the grid lines draw across and the labels
  // come in, then the bars run down from their money in one after another and the orange rises into their ends.
  useChartEntrance(root, (timeline) => {
    const statEls = [totalRef.current, averageRef.current, lowestRef.current]
    const els = paths()
    const growth = els.map(() => ({ drop: 0, rise: 0 }))
    growing.current = growth
    const grow = (i: number) => paint(els[i], latest.current.shapes[i] && grownShape(latest.current.shapes[i], growth[i].drop, growth[i].rise))
    els.forEach((_, i) => grow(i))
    const counter = { t: 0 }
    const count = () => {
      const { total: t, average: a, lowestValue: l } = latest.current
      ;[t, a, l].forEach((value, i) => {
        const el = statEls[i]
        if (el) el.textContent = money(value * counter.t)
      })
    }
    count()
    timeline
      .add(all('[data-slot="chart-icon-tile"]'), { scale: { from: 0.6 }, opacity: { from: 0 }, duration: 700, ease: "outBack(1.8)" }, 0)
      .add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 0)
      .add(all('[data-slot="spending-overview-range-chart-grid-line"]'), { x2: { from: 0 }, duration: 900, ease: "outQuad", delay: stagger(60) }, 100)
      .add(all('[data-slot="spending-overview-range-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 200)
    const labels = all('[data-slot="spending-overview-range-chart-axis-label"] > span')
    if (labels.length) timeline.add(labels, { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(40) }, 300)
    // each bar fades in as it starts to run down, so its first pixel never shows as a flat dash
    const barEls = all(BAR)
    if (barEls.length) timeline.add(barEls, { opacity: { from: 0 }, duration: 300, ease: "outQuad", delay: stagger(BAR_STAGGER) }, BARS_AT)
    growth.forEach((state, i) => {
      timeline
        .add(state, { drop: [0, 1], duration: DROP, ease: "outQuart", onUpdate: () => grow(i) }, BARS_AT + i * BAR_STAGGER)
        .add(state, { rise: [0, 1], duration: OVER_RISE, ease: "outBack(1.4)", onUpdate: () => grow(i) }, BARS_AT + i * BAR_STAGGER + OVER_DELAY)
    })
    return () => {
      if (growing.current === growth) growing.current = null
      growth.forEach((state, i) => {
        state.drop = 1
        state.rise = 1
        grow(i)
      })
      const final = latest.current.texts
      ;[final.total, final.average, final.lowest].forEach((text, i) => {
        const el = statEls[i]
        if (el) el.textContent = text
      })
    }
  })

  // A new period, currency or axis morphs the bars from the shapes they have on screen: a slot that stays moves and
  // reshapes (capsules grow, shrink and slide), a new one runs down from its money in, one that is gone runs back up into
  // it. A resize redraws them at once, unless it comes during a morph; while the entrance runs, they are redrawn as far
  // as it has run them.
  const shown = React.useRef<Map<string, Shape> | null>(null)
  const lastShape = React.useRef({ key: shapeKey, width })
  const morph = React.useRef<JSAnimation | null>(null)
  useIsomorphicLayoutEffect(() => {
    const before = lastShape.current
    lastShape.current = { key: shapeKey, width }
    const target = new Map(keys.map((key, i) => [key, shapes[i]]))
    const from = shown.current ?? target
    shown.current = target
    if (before.key === shapeKey) return
    const els = paths()
    const ghosts = ghostsRef.current
    const morphing = !!morph.current
    morph.current?.cancel()
    morph.current = null
    ghosts?.replaceChildren()
    const entrance = growing.current
    if (entrance?.some((state) => state.drop < 1 || state.rise < 1)) {
      els.forEach((el, i) => paint(el, shapes[i] && grownShape(shapes[i], entrance[i]?.drop ?? 1, entrance[i]?.rise ?? 1)))
      return
    }
    if (reduced || (before.width !== width && !morphing)) {
      els.forEach((el, i) => paint(el, shapes[i]))
      return
    }
    // bars that are gone run back up where they were, drawn into the ghost layer (React doesn't render them any more)
    const leaving = [...from].filter(([key]) => !target.has(key)).map(([, s]) => s)
    const ghostEls = leaving.map((_, i) => {
      const svgNs = "http://www.w3.org/2000/svg"
      const make = (part: string, className: string) => {
        const path = document.createElementNS(svgNs, "path")
        path.setAttribute("data-part", part)
        path.setAttribute("class", className)
        return path
      }
      const clipId = `${ghostId}-${i}`
      const clipPath = document.createElementNS(svgNs, "clipPath")
      clipPath.setAttribute("id", clipId)
      const clip = make("clip", "")
      clipPath.append(clip)
      const gray = make("gray", "fill-surface-base")
      const over = make("over", "fill-primary-orange-500")
      const below = make("below", "fill-error-500")
      over.setAttribute("clip-path", `url(#${clipId})`)
      below.setAttribute("clip-path", `url(#${clipId})`)
      ghosts?.append(clipPath, gray, over, below)
      return { gray, clip, over, below }
    })
    const starts = keys.map((key, i) => from.get(key) ?? grownShape(shapes[i], 0, 0))
    const frame = (t: number) => {
      els.forEach((el, i) => paint(el, shapes[i] && lerpShape(starts[i], shapes[i], t)))
      ghostEls.forEach((el, i) => paint(el, shrunkShape(leaving[i], t)))
      shown.current = new Map(keys.map((key, i) => [key, lerpShape(starts[i], shapes[i], t)]))
    }
    const state = { t: 0 }
    frame(0)
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: () => frame(state.t),
      onComplete: () => {
        morph.current = null
        ghosts?.replaceChildren()
        shown.current = target
        els.forEach((el, i) => paint(el, shapes[i]))
      },
    })
  }, [shapeKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // The tooltip pops in and fades out; moving to another bar rides it over (when it changes sides it pops in again).
  const lastTip = React.useRef({ visible, tipLeft, tipTop, flipped, width, labelsKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { visible, tipLeft, tipTop, flipped, width, labelsKey }
    const tip = tipRef.current
    if (!tip || reduced) return
    if (before.visible !== visible) {
      if (visible) animate(tip, { opacity: [0, 1], scale: [0.94, 1], translateY: [6, 0], duration: 350, ease: "outBack(1.6)", onComplete: releaseStyles("opacity", "transform") })
      else animate(tip, { opacity: [1, 0], duration: 200, ease: "outQuad", onComplete: releaseStyles("opacity") })
      return
    }
    if (!visible || before.width !== width || before.labelsKey !== labelsKey) return
    if (before.flipped !== flipped) {
      animate(tip, { opacity: [0, 1], scale: [0.94, 1], duration: 300, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    if (before.tipLeft === tipLeft && before.tipTop === tipTop) return
    animate(tip, {
      translateX: [before.tipLeft - tipLeft + utils.get(tip, "translateX", false), 0],
      translateY: [before.tipTop - tipTop + utils.get(tip, "translateY", false), 0],
      duration: RIDE,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [visible, tipLeft, tipTop, flipped, width, labelsKey, reduced])

  // New ticks or new days (months) fade their labels in again.
  const lastLabels = React.useRef({ ticksKey, labelsKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = { ticksKey, labelsKey }
    if (reduced) return
    const tickLabels = all('[data-slot="spending-overview-range-chart-tick"]')
    const dayLabels = all('[data-slot="spending-overview-range-chart-axis-label"] > span')
    if (before.ticksKey !== ticksKey && tickLabels.length)
      animate(tickLabels, { opacity: [0, 1], translateX: [-4, 0], duration: 450, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (before.labelsKey !== labelsKey && dayLabels.length)
      animate(dayLabels, { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(25), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [ticksKey, labelsKey, reduced])

  const changePeriod = (next: string) => {
    if (next === period?.value) return
    hover(null)
    select(null)
    setPeriod(next)
  }
  const onBarKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (event.key === "Escape") {
      if (selected === null) return
      event.preventDefault()
      select(null)
      return
    }
    const from = selected ?? i
    const next = { ArrowRight: from + 1, ArrowDown: from + 1, ArrowLeft: from - 1, ArrowUp: from - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), n - 1)
    hover(null)
    select(index)
    root.current?.querySelectorAll<HTMLButtonElement>('[data-slot="spending-overview-range-chart-slot"]')[index]?.focus()
  }

  const gridDash = fittedDash(width, 5, 5)
  const periodLabel = period?.label ?? ""
  const lowestText = lowest ? `${money(lowest.spent)} on ${dateText(lowest.start, lowest.end, "tooltip")}` : money(0)

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      {/* Figma's 80px gap is a minimum the card's width never reaches; a smaller one keeps the title readable on narrow cards */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <ChartIconTile size={30}>{icon}</ChartIconTile>
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-heading-01-semibold -my-0.5 min-w-0 truncate py-0.5 text-fg-loud">{title}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {currencies.length > 1 ? (
            <ChartMenu>
              <ChartMenuTrigger {...{ asChild: true }}>
                <ChartButton aria-label={`Currency: ${currency.code}`} className={cn("group/trigger text-fg-normal", RING)}>
                  {currency.flag}
                  {currency.code}
                  <ChevronDownIcon className="transition-transform duration-200 group-data-[state=open]/trigger:rotate-180" />
                </ChartButton>
              </ChartMenuTrigger>
              <ChartMenuContent>
                <ChartMenuRadioGroup value={currency.code} onValueChange={setCurrency}>
                  {currencies.map((c) => (
                    <ChartMenuRadioItem key={c.code} value={c.code}>
                      <span className="flex items-center gap-2 [&_svg]:size-4 [&_svg]:shrink-0">
                        {c.flag}
                        {c.code}
                      </span>
                    </ChartMenuRadioItem>
                  ))}
                </ChartMenuRadioGroup>
              </ChartMenuContent>
            </ChartMenu>
          ) : (
            <span className="flex h-9 shrink-0 items-center gap-1 px-2.5 typo-label-03-medium text-fg-normal [&_svg]:size-4">
              {currency.flag}
              <span className="hug-w px-0.5">{currency.code}</span>
            </span>
          )}
          {periods.length > 1 && (
            <ChartMenu>
              <ChartMenuTrigger {...{ asChild: true }}>
                {/* Figma draws this calendar in Icon/Normal (the chevron stays Icon/Soft) */}
                <ChartButton aria-label={`Period: ${periodLabel}`} className={cn("group/trigger text-fg-normal [&_svg:first-child]:text-icon-normal", RING)}>
                  <CalendarSolidIcon />
                  {periodLabel}
                  <ChevronDownIcon className="transition-transform duration-200 group-data-[state=open]/trigger:rotate-180" />
                </ChartButton>
              </ChartMenuTrigger>
              <ChartMenuContent>
                <ChartMenuRadioGroup value={period?.value} onValueChange={changePeriod}>
                  {periods.map((p) => (
                    <ChartMenuRadioItem key={p.value} value={p.value}>
                      {p.label}
                    </ChartMenuRadioItem>
                  ))}
                </ChartMenuRadioGroup>
              </ChartMenuContent>
            </ChartMenu>
          )}
        </div>
      </div>

      {/* Figma: three equal columns 8px apart; they wrap when the card gets too narrow for the 32px figures */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-2 gap-y-4">
        <Stat label={totalLabel} value={total} format={money} valueRef={totalRef} />
        <Stat label={averageLabel} value={average} format={money} valueRef={averageRef} />
        {/* hovering the lowest day lights its bars and its label */}
        <Stat
          label={period?.lowestLabel ?? lowestLabel}
          value={lowestValue}
          format={money}
          valueRef={lowestRef}
          role="group"
          aria-label={`${period?.lowestLabel ?? lowestLabel}: ${lowestText}`}
          data-slot="spending-overview-range-chart-lowest"
          onPointerEnter={() => setLowLit(true)}
          onPointerLeave={() => setLowLit(false)}
        />
      </div>

      <div className="flex items-start gap-3">
        {/* Figma "Y Axis Labels": 34px wide (wider labels widen it), spread from 8px down to the bottom, left-aligned */}
        <div aria-hidden className="hug-w flex min-w-[34px] shrink-0 flex-col justify-between pt-2" style={{ height: PLOT_HEIGHT }}>
          {[...ticks].reverse().map((tick) => (
            <span key={tick} data-slot="spending-overview-range-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
              {formatCompactCurrency(tick, { locale, currency: currency.code })}
            </span>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div ref={plotRef} data-slot="spending-overview-range-chart-plot" className="relative" style={{ height: PLOT_HEIGHT }} onPointerLeave={() => hover(null)}>
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
              {/* Figma "Grid Line": 1px Border/Soft over [y, y + 1] under each tick, dashed 5/5, the axis solid */}
              {grid.map((line) => (
                <line
                  key={line.tick}
                  data-slot="spending-overview-range-chart-grid-line"
                  x1={0}
                  x2={width}
                  y1={line.y}
                  y2={line.y}
                  className="stroke-border-soft"
                  {...(line.solid ? {} : gridDash)}
                />
              ))}
              {shapes.map((s, i) => {
                const clipId = `${ids}-clip-${i}`
                const lit = i === active || lowestIn(bars[i])
                return (
                  <g key={keys[i]} data-slot="spending-overview-range-chart-bar" data-active={lit || undefined}>
                    <clipPath id={clipId}>
                      <path data-part="clip" d={grayPath(s)} />
                    </clipPath>
                    {/* Figma "Bar Segment": Background/Base capsules, 2px apart (Background/Subdued while lit) */}
                    <path data-part="gray" d={grayPath(s)} className={cn("transition-[fill] duration-200", lit ? "fill-surface-subdued" : "fill-surface-base")} />
                    {/* what went out past the usual: Primary/Orange/orange-500, round-cornered inside the capsules */}
                    <path data-part="over" d={partPath(s, s.over)} clipPath={`url(#${clipId})`} className="fill-primary-orange-500" />
                    {/* below zero (more went out than came in): Error/error-500 */}
                    <path data-part="below" d={partPath(s, s.below)} clipPath={`url(#${clipId})`} className="fill-error-500" />
                  </g>
                )
              })}
              <g ref={ghostsRef} />
            </svg>

            <div role="group" aria-label={`${title} by slot`}>
              {bars.map((b, i) => {
                const left = n > 1 ? Math.max(0, centers[i] - pitch / 2) : 0
                const right = n > 1 ? Math.min(width, centers[i] + pitch / 2) : width
                return (
                  <button
                    key={keys[i]}
                    type="button"
                    data-slot="spending-overview-range-chart-slot"
                    aria-label={`${dateText(b.start, b.end, "tooltip")}: ${money(b.spent)} ${tipLabels.spent}${b.over > 0 ? `, ${money(b.over)} ${tipLabels.over}` : ""}, ${money(b.moneyIn)} in, ${money(b.left)} left`}
                    aria-pressed={i === selected}
                    tabIndex={i === (selected ?? 0) ? 0 : -1}
                    onPointerEnter={() => hover(i)}
                    onClick={() => select(i === selected ? null : i)}
                    onKeyDown={(event) => onBarKeyDown(event, i)}
                    className={cn("absolute inset-y-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2", RING)}
                    style={{ left, width: right - left }}
                  />
                )
              })}
            </div>

            {tooltip && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="spending-overview-range-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute flex flex-col items-start gap-2 overflow-hidden rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                  !visible && "opacity-0",
                )}
                style={{ left: tipLeft, top: tipTop }}
              >
                <TooltipLines text={tooltip} labels={tipLabels} spentRef={tipSpentRef} overRef={tipOverRef} />
              </div>
            )}
            {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
            {tooltip && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <TooltipLines text={tooltip} labels={tipLabels} />
              </span>
            )}
          </div>

          {/* each day (month) centred under the stretch of the bars it covers */}
          <div aria-hidden className="relative h-3.5">
            {unitMarks.map((u, i) =>
              i % every === 0 ? (
                <span key={u.start} data-slot="spending-overview-range-chart-axis-label" className="absolute top-0" style={{ left: u.x }}>
                  <span className={cn("typo-label-02-regular block -translate-x-1/2 whitespace-nowrap transition-colors duration-200", i === litUnit ? "text-fg-loud" : "text-fg-soft")}>
                    {axisLabels[i]}
                  </span>
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
    </ChartCard>
  )
}

export {
  SpendingOverviewRangeChart,
  sampleSpendingRangeCurrencies,
  sampleSpendingRangePeriods,
  type SpendingOverviewRangeChartProps,
  type SpendingRangeBar,
  type SpendingRangeCurrency,
  type SpendingRangePeriod,
  type SpendingRangeSlot,
}
