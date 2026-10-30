"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ArrowCircleDownIcon, ArrowCircleUpIcon, CalendarIcon, ChevronDownIcon, DotsHorizontalIcon, InsightIcon } from "@/components/ui/chart-icons"
import { ChartLegendLine } from "@/components/ui/chart-legend-line"
import { ChartMenu, ChartMenuContent, ChartMenuRadioGroup, ChartMenuRadioItem, ChartMenuTrigger } from "@/components/ui/chart-menu"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/chart-format"
import { figmaGradientTransform, niceTicks } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

/** One bar: a day of the week, a week of the month, a month of the year. */
type SalesPerformanceBar = {
  /** The name under the bar ("Thu"). */
  label: string
  /** The bar's name in the tooltip and for screen readers ("Thu, Oct 22"); the label by default. */
  title?: string
  /** The revenue: the solid part of the bar. */
  revenue: number
  /** The target: the bar's full height, dashed above the revenue. */
  target: number
  /** The insight while the bar is highlighted. */
  note?: string
}

/** A period of the menu: its bars and what the badge compares their revenue with. */
type SalesPerformancePeriod = {
  value: string
  /** The menu's label ("Weekly"). */
  label: string
  /** Oldest first. */
  bars: SalesPerformanceBar[]
  /** The revenue of the period before: the badge compares the total with it (no badge without it). */
  previousRevenue?: number
  /** The text after the badge ("vs last week"). */
  comparisonLabel?: string
  /** The legend's name for the dashed part ("Daily Target"). */
  targetLabel?: string
  /** The insight for bars without a note of their own. */
  insight?: string
}

type SalesPerformanceChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The label over the period's revenue. */
  valueLabel?: string
  /** The legend's name for the solid part of the bars. */
  revenueLabel?: string
  periods?: SalesPerformancePeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The highlighted bar (an index into the period's bars). */
  index?: number
  /** The bar with the highest revenue by default (Figma's Thursday with the sample); a new period highlights its own. */
  defaultIndex?: number
  onIndexChange?: (index: number, bar: SalesPerformanceBar) => void
  /** The bold lead-in of the insights box. */
  insightLabel?: string
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

/** A bar on the plot: its slot (front face and side face) and the heights of its target and its revenue. */
type Column = { x: number; width: number; side: number; target: number; revenue: number }
type Segment = { top: number; bottom: number }
/** A column as drawn: the dashed part above the revenue, the grey revenue and the orange one (as far as it is filled). */
type ColumnShape = { x: number; front: number; width: number; box: Segment; solid: Segment; lit: Segment; level: number }

// Figma geometry ("Sales Performance Chart" 1473:80181)
const PLOT_WIDTH = 699
const PLOT_HEIGHT = 294
const SLOT = PLOT_WIDTH / 7 // seven 99.86px columns side by side, each a front face and a side face…
const SIDE = 24 // …24px wide (Figma's are 23 or 24), narrower in proportion when the columns are
// Figma stretches one side face to every height, so its top drops 30.5px for every 184px of height
const SLOPE = 30.5 / 184
const DASH = 4 // the dashed part's 4/4 dashes, fitted to each edge
const SEAM = 0.5 // the opaque front faces reach this far under the side faces, so no white shows through their seam
const LIT_STROKE = 1.4555555582046509 // the orange front's inside stroke (no top edge)
const TICK_COUNT = 6
const TIP_GAP = 8 // the tooltip sits 8px right of the active column (left of it near the edge)…
const TIP_DROP = 6 // …its top 6px under the column's
const TIP_PADDING_X = 24 // its 12px side padding, twice
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const LABEL_CHAR = 7.5 // about how wide a character of Label/02 is
const LABEL_GAP = 8 // the least space between two x-axis labels
const COLUMNS_AT = 250
const COLUMN_STAGGER = 70
const GROW = 900
const FILL = 750 // the highlighted column filling up with orange
const DRAIN = 450
const MORPH = 750
const SINK = 280 // a period's columns sinking into the floor when another one comes in
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange
const COLUMN = '[data-slot="sales-performance-chart-column"]'

// The highlighted column's faces (Figma "Bar Fill" and "Area Fill"): the dashed part's front fades orange-100 out over
// 229% of its height; the revenue's front runs orange-400 to white over 155% of it, its side face white to orange-400.
const LIT_BOX_FRONT = figmaGradientTransform([
  [0.0007032519206404686, 0.43629181385040283, -0.0003516259603202343],
  [-0.43629181385040283, 0.0010070732096210122, 0.7181459069252014],
])
const LIT_FRONT = figmaGradientTransform([
  [4.5298791384595916e-9, 0.6454964876174927, -0.001154736615717411],
  [-0.6454964876174927, 1.9451494637223732e-8, 0.8251389861106873],
])
const LIT_SIDE = figmaGradientTransform([
  [-0.001865327125415206, 0.7981059551239014, 0.000932663562707603],
  [-0.7981059551239014, -0.06788767874240875, 0.8990529775619507],
])

// The Figma week, Monday 19 to Sunday 25 October 2026: each revenue and target stands its bar as tall as Figma draws it
// on the $0–$25K axis (11.76px per $1K). The week before made $64,002.47 (the badge's 12.4%), its Thursday $6,282.11
// (Thursday's 145%).
const sampleSalesPerformancePeriods: SalesPerformancePeriod[] = [
  {
    value: "weekly",
    label: "Weekly",
    previousRevenue: 64002.47,
    comparisonLabel: "vs last week",
    targetLabel: "Daily Target",
    bars: [
      { label: "Mon", title: "Mon, Oct 19", revenue: 7653.06, target: 18197, note: "Monday started slow while two large invoices waited for approval." },
      { label: "Tue", title: "Tue, Oct 20", revenue: 10374.15, target: 16837, note: "Tuesday picked up with renewals from returning customers." },
      { label: "Wed", title: "Wed, Oct 21", revenue: 12244.9, target: 17517, note: "Wednesday kept the pace with a strong day of online orders." },
      { label: "Thu", title: "Thu, Oct 22", revenue: 15391.16, target: 25000, note: "Thursday’s revenue surged by 145% from 3 enterprise deals." },
      { label: "Fri", title: "Fri, Oct 23", revenue: 2040.82, target: 12585, note: "Friday fell short after a payment provider outage." },
      { label: "Sat", title: "Sat, Oct 24", revenue: 11054.42, target: 15901, note: "The weekend promotion brought in new customers on Saturday." },
      { label: "Sun", title: "Sun, Oct 25", revenue: 13180.27, target: 17942, note: "Sunday came closest to its daily target, at 73%." },
    ],
  },
  {
    value: "monthly",
    label: "Monthly",
    previousRevenue: 236912.48,
    comparisonLabel: "vs last month",
    targetLabel: "Weekly Target",
    bars: [
      { label: "Sep 28", title: "Sep 28 – Oct 4", revenue: 58420.35, target: 110000, note: "The quarter closed quietly in the last days of September." },
      { label: "Oct 5", title: "Oct 5 – 11", revenue: 61987.12, target: 115000, note: "The autumn campaign lifted orders in the first full week of October." },
      { label: "Oct 12", title: "Oct 12 – 18", revenue: 64002.47, target: 120000, note: "Renewals kept the second week of October steady." },
      { label: "Oct 19", title: "Oct 19 – 25", revenue: 71938.78, target: 123979, note: "Three enterprise deals made this the best week of the month." },
    ],
  },
  {
    value: "yearly",
    label: "Yearly",
    previousRevenue: 2183164.2,
    comparisonLabel: "vs last year",
    targetLabel: "Monthly Target",
    insight: "Revenue stayed within 10% of the monthly target all year.",
    bars: [
      { label: "Nov", title: "November 2025", revenue: 188420.55, target: 200000 },
      { label: "Dec", title: "December 2025", revenue: 246904.18, target: 250000, note: "Holiday sales made December the strongest month of the year." },
      { label: "Jan", title: "January 2026", revenue: 162377.2, target: 180000, note: "January slowed down after the holidays, as it does every year." },
      { label: "Feb", title: "February 2026", revenue: 168118.64, target: 180000 },
      { label: "Mar", title: "March 2026", revenue: 191560.92, target: 200000 },
      { label: "Apr", title: "April 2026", revenue: 198887.31, target: 210000 },
      { label: "May", title: "May 2026", revenue: 207410.07, target: 220000 },
      { label: "Jun", title: "June 2026", revenue: 196995.48, target: 210000 },
      { label: "Jul", title: "July 2026", revenue: 188734.9, target: 200000 },
      { label: "Aug", title: "August 2026", revenue: 204301.66, target: 215000 },
      { label: "Sep", title: "September 2026", revenue: 219872.13, target: 230000 },
      { label: "Oct", title: "October 2026", revenue: 238210.44, target: 250000, note: "October is close to its target with a week to go." },
    ],
  },
]

const r3 = (n: number) => Math.round(n * 1000) / 1000

/** The bar with the highest revenue (the first of equals). */
function bestBar(bars: SalesPerformanceBar[]) {
  return bars.reduce((best, bar, i) => (bar.revenue > (bars[best]?.revenue ?? -Infinity) ? i : best), 0)
}

/** Round values from zero that fit the highest bar: the count nearest 6 whose top value wastes the least height. */
function axisTicks(max: number) {
  const top = max > 0 ? max : 1
  let best = niceTicks(0, top, TICK_COUNT)
  for (const count of [TICK_COUNT - 1, TICK_COUNT + 1, TICK_COUNT - 2]) {
    const ticks = niceTicks(0, top, count)
    if (ticks[ticks.length - 1] < best[best.length - 1] - 1e-9) best = ticks
  }
  return best
}

/**
 * Where the columns sit at a plot width: side by side in equal slots, each a front face and a 24px side face (narrower
 * in proportion when the slots are narrower than Figma's), standing on the plot's bottom edge, as tall as their target
 * and filled up to their revenue on an axis from zero.
 */
function layoutColumns(bars: SalesPerformanceBar[], width: number) {
  const max = Math.max(0, ...bars.map((bar) => Math.max(bar.target, bar.revenue)))
  const ticks = axisTicks(max)
  const top = ticks[ticks.length - 1]
  const height = (value: number) => (top > 0 ? r3((Math.min(Math.max(value, 0), top) / top) * PLOT_HEIGHT) : 0)
  const n = bars.length
  const slot = n ? width / n : width
  const side = r3(SIDE * Math.min(1, slot / SLOT))
  const columns: Column[] = bars.map((bar, i) => ({ x: r3(i * slot), width: r3(slot), side, target: height(bar.target), revenue: height(bar.revenue) }))
  return { ticks, columns, slot }
}

/** A column `grown` (0–1) of its height and `level` (0–1) full of orange. */
function columnShape(c: Column, grown = 1, level = 0): ColumnShape {
  const target = PLOT_HEIGHT - c.target * grown
  const revenue = PLOT_HEIGHT - c.revenue * grown
  return {
    x: c.x,
    front: Math.max(0, c.width - c.side),
    width: c.width,
    // a revenue over its target leaves no dashed part
    box: { top: Math.min(target, revenue), bottom: revenue },
    solid: { top: revenue, bottom: PLOT_HEIGHT },
    lit: { top: PLOT_HEIGHT - c.revenue * grown * level, bottom: PLOT_HEIGHT },
    level,
  }
}

/** A side face from `top` to `bottom`: its top edge drops toward the back as Figma's stretched face does. */
function sidePath(left: number, right: number, { top, bottom }: Segment) {
  const drop = SLOPE * (bottom - top)
  return `M ${r3(left)} ${r3(top)} L ${r3(right)} ${r3(top + drop)} L ${r3(right)} ${r3(bottom)} L ${r3(left)} ${r3(bottom)} Z`
}

/**
 * Every attribute a column's shape sets, by the `data-part` of the elements it goes to (the grey and the orange look
 * share their geometry). React renders them and the animations write them, so both draw the same thing.
 */
function shapeAttributes(s: ColumnShape) {
  const left = s.x
  const edge = s.x + s.front
  const right = s.x + s.width
  const { box, solid, lit } = s
  const boxHeight = box.bottom - box.top
  const drop = SLOPE * boxHeight
  const solidHeight = solid.bottom - solid.top
  const litHeight = lit.bottom - lit.top
  const inset = LIT_STROKE / 2
  const seam = s.width > s.front ? SEAM : 0
  return {
    "grey-box": { opacity: r3(1 - s.level) },
    "lit-box": { opacity: r3(s.level) },
    // the orange revenue covers the grey one once it is full
    "grey-solid": { opacity: s.level >= 1 ? 0 : 1 },
    "box-front": { x: r3(left), y: r3(box.top), width: r3(s.front), height: r3(boxHeight) },
    "box-side": { d: sidePath(edge, right, box) },
    // Figma's dashed inside strokes: 2px lines along the edges, clipped to their face (the inside half), up the front's
    // left edge and along its top, and up the side face's left edge, along its top and down its right edge (the bottom
    // edges fade out to nothing)
    "box-front-edges": { d: `M ${r3(left)} ${r3(box.bottom)} V ${r3(box.top)} H ${r3(edge)}` },
    "box-side-edges": { d: `M ${r3(edge)} ${r3(box.bottom)} V ${r3(box.top)} L ${r3(right)} ${r3(box.top + drop)} V ${r3(box.bottom)}` },
    // the dashes fade out from the box's top to its bottom
    "box-stroke": { y1: r3(box.top), y2: r3(Math.max(box.bottom, box.top + 0.01)) },
    "solid-front": { x: r3(left), y: r3(solid.top), width: r3(s.front + seam), height: r3(solidHeight) },
    "solid-front-stroke": { x: r3(left + 0.5), y: r3(solid.top + 0.5), width: r3(Math.max(0, s.front - 1)), height: r3(Math.max(0, solidHeight - 1)) },
    "solid-side": { d: sidePath(edge, right, solid) },
    "lit-front": { x: r3(left), y: r3(lit.top), width: r3(s.front + seam), height: r3(litHeight) },
    // left, bottom and right, inside
    "lit-front-stroke": {
      d:
        litHeight > inset
          ? `M ${r3(left + inset)} ${r3(lit.top)} V ${r3(lit.bottom - inset)} H ${r3(edge - inset)} V ${r3(lit.top)}`
          : `M ${r3(left)} ${r3(lit.bottom)} Z`,
    },
    "lit-side": { d: sidePath(edge, right, lit) },
  }
}

const partsCache = new WeakMap<Element, Map<string, Element[]>>()
/** A column's elements by `data-part` (React keeps the same elements for as long as the column is there). */
function partsOf(el: Element) {
  let parts = partsCache.get(el)
  if (!parts) {
    parts = new Map()
    for (const node of el.querySelectorAll("[data-part]")) {
      const name = node.getAttribute("data-part") ?? ""
      parts.set(name, [...(parts.get(name) ?? []), node])
    }
    partsCache.set(el, parts)
  }
  return parts
}

/** Writes a column's shape to its elements. */
function paintColumn(el: Element, s: ColumnShape) {
  const parts = partsOf(el)
  for (const [part, attributes] of Object.entries(shapeAttributes(s))) {
    for (const node of parts.get(part) ?? []) for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value))
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpColumn = (a: Column, b: Column, t: number): Column => ({
  x: lerp(a.x, b.x, t),
  width: lerp(a.width, b.width, t),
  side: lerp(a.side, b.side, t),
  target: lerp(a.target, b.target, t),
  revenue: lerp(a.revenue, b.revenue, t),
})

/**
 * Figma's dashes along consecutive edges of one stroke: each edge fitted to whole 4/4 periods on its own, with half a
 * dash at each end (the two halves at a corner make one dash), as a stroke-dasharray for the whole line. One stroke
 * paints its corners once, where two lines would paint them twice.
 */
function edgeDashes(...lengths: number[]) {
  const pattern: number[] = []
  let carry = 0
  for (const length of lengths) {
    const periods = Math.max(1, Math.round(length / (2 * DASH)))
    const dash = length / periods / 2
    pattern.push(carry + dash / 2, dash)
    for (let k = 1; k < periods; k++) pattern.push(dash, dash)
    carry = dash / 2
  }
  pattern.push(carry, 10000)
  return pattern.map(r3).join(" ")
}

/** The dash patterns of a column's two dashed lines, fitted to the edges of its final shape. */
function columnDashes(s: ColumnShape) {
  const height = s.box.bottom - s.box.top
  const side = s.width - s.front
  const drop = SLOPE * height
  return { front: edgeDashes(height, s.front), side: edgeDashes(height, Math.hypot(side, drop), height - drop) }
}

/**
 * One column in its two looks: grey (a dashed box over a grey bar) and orange, the highlighted one's, faded in over it
 * as it fills. Per-column ids: the clip paths of its side faces and the vertical fades of its dashes.
 */
function SalesColumn({ ids, columnId, shape, index, columnKey }: { ids: string; columnId: string; shape: ColumnShape; index: number; columnKey: string }) {
  const a = shapeAttributes(shape)
  const dashes = columnDashes(shape)
  const id = (name: string) => `${columnId}-${name}`
  const url = (name: string) => `url(#${id(name)})`
  const fill = (name: string) => `url(#${ids}-${name})`
  const stroke = { y1: a["box-stroke"].y1, y2: a["box-stroke"].y2 }
  const boxLines = (frontStroke: string, sideStroke: string) => (
    <g fill="none" strokeOpacity={0.32} strokeWidth={2}>
      <path data-part="box-front-edges" d={a["box-front-edges"].d} stroke={frontStroke} strokeDasharray={dashes.front} clipPath={url("front-clip")} />
      <path data-part="box-side-edges" d={a["box-side-edges"].d} stroke={sideStroke} strokeDasharray={dashes.side} clipPath={url("box-clip")} />
    </g>
  )
  return (
    <g data-slot="sales-performance-chart-column" data-key={columnKey} data-index={index}>
      <defs>
        <clipPath id={id("front-clip")}>
          <rect data-part="box-front" {...a["box-front"]} />
        </clipPath>
        <clipPath id={id("box-clip")}>
          <path data-part="box-side" d={a["box-side"].d} />
        </clipPath>
        <clipPath id={id("solid-clip")}>
          <path data-part="solid-side" d={a["solid-side"].d} />
        </clipPath>
        <clipPath id={id("lit-clip")}>
          <path data-part="lit-side" d={a["lit-side"].d} />
        </clipPath>
        {/* Figma's dashes: Icon/Normal (orange-300 when highlighted) fading out down the dashed part, at 32% */}
        <linearGradient id={id("grey-dash")} data-part="box-stroke" gradientUnits="userSpaceOnUse" x1={0} x2={0} {...stroke}>
          <stop offset="0" style={{ stopColor: "var(--icon-normal)" }} />
          <stop offset="1" style={{ stopColor: "var(--icon-normal)", stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={id("lit-dash")} data-part="box-stroke" gradientUnits="userSpaceOnUse" x1={0} x2={0} {...stroke}>
          <stop offset="0" style={{ stopColor: "var(--primary-orange-300)" }} />
          <stop offset="1" style={{ stopColor: "var(--surface-subdued)", stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={id("lit-side-dash")} data-part="box-stroke" gradientUnits="userSpaceOnUse" x1={0} x2={0} {...stroke}>
          <stop offset="0" style={{ stopColor: "var(--primary-orange-300)" }} />
          <stop offset="1" style={{ stopColor: "var(--primary-orange-300)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>

      {/* grey: the target above the revenue, Background/Soft fading to white at 10% with the dashes… */}
      <g data-part="grey-box" opacity={a["grey-box"].opacity}>
        <rect data-part="box-front" {...a["box-front"]} fill={fill("box")} fillOpacity={0.1} />
        <path data-part="box-side" d={a["box-side"].d} fill={fill("box")} fillOpacity={0.1} />
        {boxLines(url("grey-dash"), url("grey-dash"))}
      </g>
      {/* …and the revenue: Background/Soft to white on the front, white to Background/Soft on the side, inside a 1px
          Border/Soft stroke fading to 24% */}
      <g data-part="grey-solid" opacity={a["grey-solid"].opacity}>
        <rect data-part="solid-front" {...a["solid-front"]} fill={fill("solid-front")} />
        <rect data-part="solid-front-stroke" {...a["solid-front-stroke"]} fill="none" stroke={fill("solid-stroke")} />
        <path data-part="solid-side" d={a["solid-side"].d} fill={fill("solid-side")} />
        <path data-part="solid-side" d={a["solid-side"].d} fill="none" stroke={fill("solid-stroke")} strokeWidth={2} clipPath={url("solid-clip")} />
      </g>

      {/* orange: the target in orange-100 at 50% with orange-300 dashes… */}
      <g data-part="lit-box" opacity={a["lit-box"].opacity}>
        <rect data-part="box-front" {...a["box-front"]} fill={fill("lit-box-front")} fillOpacity={0.5} />
        <path data-part="box-side" d={a["box-side"].d} fill={fill("lit-box-side")} fillOpacity={0.5} />
        {boxLines(url("lit-dash"), url("lit-side-dash"))}
      </g>
      {/* …and the revenue rising in orange-400, inside an orange-500 stroke fading out downward at 32% */}
      <g>
        <rect data-part="lit-front" {...a["lit-front"]} fill={fill("lit-front")} />
        <path data-part="lit-front-stroke" d={a["lit-front-stroke"].d} fill="none" stroke={fill("lit-stroke")} strokeOpacity={0.32} strokeWidth={LIT_STROKE} />
        <path data-part="lit-side" d={a["lit-side"].d} fill={fill("lit-side")} />
        <path data-part="lit-side" d={a["lit-side"].d} fill="none" stroke={fill("lit-stroke")} strokeOpacity={0.32} strokeWidth={2} clipPath={url("lit-clip")} />
      </g>
    </g>
  )
}

/** The gradients every column shares (each runs over the face it fills). */
function ColumnGradients({ ids }: { ids: string }) {
  const stops = (from: string, to: string, toOpacity = 1) => (
    <>
      <stop offset="0" style={{ stopColor: `var(${from})` }} />
      <stop offset="1" style={{ stopColor: `var(${to})`, stopOpacity: toOpacity }} />
    </>
  )
  const down = { x1: 0, y1: 0, x2: 0, y2: 1 }
  return (
    <defs>
      <linearGradient id={`${ids}-box`} {...down}>
        {stops("--surface-soft", "--surface-white")}
      </linearGradient>
      <linearGradient id={`${ids}-solid-front`} {...down}>
        {stops("--surface-soft", "--surface-white")}
      </linearGradient>
      <linearGradient id={`${ids}-solid-side`} {...down}>
        {stops("--surface-white", "--surface-soft")}
      </linearGradient>
      <linearGradient id={`${ids}-solid-stroke`} {...down}>
        {stops("--border-soft", "--border-soft", 0.24)}
      </linearGradient>
      <linearGradient id={`${ids}-lit-box-front`} x1={0} y1={0} x2={1} y2={0} gradientTransform={LIT_BOX_FRONT}>
        {stops("--primary-orange-100", "--surface-white")}
      </linearGradient>
      <linearGradient id={`${ids}-lit-box-side`} {...down}>
        {stops("--primary-orange-100", "--surface-white")}
      </linearGradient>
      <linearGradient id={`${ids}-lit-front`} x1={0} y1={0} x2={1} y2={0} gradientTransform={LIT_FRONT}>
        {stops("--primary-orange-400", "--surface-white")}
      </linearGradient>
      <linearGradient id={`${ids}-lit-side`} x1={0} y1={0} x2={1} y2={0} gradientTransform={LIT_SIDE}>
        {stops("--surface-white", "--primary-orange-400")}
      </linearGradient>
      <linearGradient id={`${ids}-lit-stroke`} {...down}>
        {stops("--primary-orange-500", "--primary-orange-500", 0)}
      </linearGradient>
    </defs>
  )
}

/**
 * "Sales Performance Chart" from the Keitoto library: the period's revenue with its change against the period before,
 * and a 3D column per day (week, month): dashed up to its target and solid up to its revenue, the highlighted one
 * (Thursday in Figma, the best day by default) orange, with its insight in a box under the chart. Hover, tap or the
 * arrow keys pick a column: it fills orange while the old one drains, a tooltip gives its revenue and its share of the
 * target, and the insight follows it; the period menu shows the week by day, the month by week or the year by month.
 * Animated with anime.js: the revenue counts up and the badge pops, the columns rise from the floor one after another,
 * then the highlighted one fills with orange and the insight slides in with its sparkle; a new period sinks the
 * columns and raises the new ones while the numbers count.
 */
function SalesPerformanceChart({
  title = "Sales Performance",
  valueLabel = "Total revenue",
  revenueLabel = "Actual Revenue",
  periods = sampleSalesPerformancePeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  insightLabel = "Insights:",
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: SalesPerformanceChartProps) {
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod ?? periods[0]?.value ?? "", onChange: onPeriodChange })
  const period = periods.find((p) => p.value === periodValue) ?? periods[0]
  const bars = React.useMemo(() => period?.bars ?? [], [period])
  const n = bars.length
  // onIndexChange is called here with the bar of the period it belongs to (a new period picks its own)
  const [indexValue, setIndexValue] = useControllableState({ value: indexProp, defaultValue: defaultIndex ?? bestBar(bars) })
  const setIndex = (next: number, list = bars) => {
    setIndexValue(next)
    if (list[next]) onIndexChange?.(next, list[next])
  }
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const { ticks, columns, slot } = React.useMemo(() => layoutColumns(bars, width), [bars, width])
  const scope = (period?.value ?? "").replace(/[^\w-]/g, "_")
  const keys = bars.map((_, i) => `${scope}-${i}`)
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const layoutKey = `${keys.join(";")}|${columns.map((c) => [c.x, c.width, c.side, c.target, c.revenue].join(",")).join(";")}`
  const ticksKey = ticks.join(";")
  const labelsKey = `${scope}|${bars.map((bar) => bar.label).join(";")}`

  const [hovered, setHovered] = React.useState<number | null>(null)
  const [focused, setFocused] = React.useState(false)
  const selected = n ? Math.min(Math.max(Math.round(indexValue), 0), n - 1) : -1
  const active = hovered !== null && hovered < n ? hovered : selected
  const activeBar = bars[active]
  const activeKey = keys[active] ?? ""

  const total = bars.reduce((sum, bar) => sum + Math.max(0, bar.revenue), 0)
  const previous = period?.previousRevenue
  const change = previous !== undefined && previous > 0 ? ((total - previous) / previous) * 100 : undefined
  const down = change !== undefined && change < 0
  const insight = activeBar?.note ?? period?.insight
  const hasInsight = !!period?.insight || bars.some((bar) => bar.note)

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const percent = React.useCallback((value: number) => formatPercent(Math.abs(value), { locale, minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale])
  const share = React.useCallback((value: number) => formatPercent(value, { locale, maximumFractionDigits: 0 }), [locale])
  const targetMoney = (value: number) => formatCurrency(value, { locale, currency, maximumFractionDigits: Number.isInteger(value) ? 0 : undefined })
  const barTitle = (bar: SalesPerformanceBar) => bar.title ?? bar.label
  const ofTarget = (bar: SalesPerformanceBar) => `${share(bar.target > 0 ? (bar.revenue / bar.target) * 100 : 0)} of ${targetMoney(bar.target)} target`

  // The tooltip shows the hovered column (or the selected one while it has the keyboard focus) and stays on the last
  // one while it fades out. It sits right of the column, or left of it when it would run past the plot, its top 6px
  // under the column's; its size is measured on an invisible copy that holds the final text.
  const [held, setHeld] = React.useState(0)
  const tipIndex = hovered !== null && hovered < n ? hovered : focused ? selected : null
  const visible = tipIndex !== null && tipIndex >= 0
  const at = Math.max(0, Math.min(tipIndex ?? held, n - 1))
  const tipBar = bars[at]
  const tipColumn = columns[at]
  const tooltip = tipBar ? { date: barTitle(tipBar), value: money(tipBar.revenue), target: ofTarget(tipBar) } : undefined
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 150, height: 60 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipTopOf = (c: Column) => PLOT_HEIGHT - Math.max(c.target, c.revenue)
  const flipped = tipColumn ? tipColumn.x + tipColumn.width + TIP_GAP + tipWidth > width : false
  const tipLeft = tipColumn ? Math.round(flipped ? Math.max(0, tipColumn.x - TIP_GAP - tipWidth) : tipColumn.x + tipColumn.width + TIP_GAP) : 0
  const tipTop = tipColumn ? Math.round(Math.min(Math.max(tipTopOf(tipColumn) + TIP_DROP, 0), Math.max(0, PLOT_HEIGHT - tipHeight))) : 0

  // The x axis names every column, or every second (third…) one when they come too close for their labels.
  const longest = Math.max(0, ...bars.map((bar) => bar.label.length))
  const every = n > 1 && slot > 0 ? Math.max(1, Math.ceil((longest * LABEL_CHAR + LABEL_GAP) / slot)) : 1

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const insightRef = React.useRef<HTMLParagraphElement>(null)
  const columnsRef = React.useRef<SVGGElement>(null)
  const ghostsRef = React.useRef<SVGGElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const totalText = money(total)
  // what the animations need when they run (the card may be resized before it scrolls into view, or another column
  // hovered while it rises)
  const latest = React.useRef({ keys, columns, active, total, totalText })
  useIsomorphicLayoutEffect(() => {
    latest.current = { keys, columns, active, total, totalText }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const columnEl = (key: string) => columnsRef.current?.querySelector(`${COLUMN}[data-key="${key}"]`) ?? null

  // What is on screen, by column key: its geometry mid-morph, how far it has risen and how full of orange it is.
  const morphed = React.useRef<Map<string, Column> | null>(null)
  const risen = React.useRef(new Map<string, number>())
  const levels = React.useRef(new Map<string, number>())
  // The entrance's progress (null without one): how far each column has risen and the highlighted one has filled. A
  // redraw before it is done (the card resized as its font loads, another column hovered) keeps the columns where it
  // has them, and the filling moves to the newly highlighted column.
  const growing = React.useRef<{ grown: Map<string, number>; fill: { t: number } } | null>(null)
  const entering = () => {
    const entrance = growing.current
    return entrance && (entrance.fill.t < 1 || [...entrance.grown.values()].some((t) => t < 1)) ? entrance : null
  }
  /** Draws column `key` as the animations have it. */
  const draw = (key: string) => {
    const { keys, columns, active } = latest.current
    const i = keys.indexOf(key)
    const el = columnEl(key)
    if (i < 0 || !el) return
    const entrance = entering()
    const column = morphed.current?.get(key) ?? columns[i]
    const grown = entrance ? (entrance.grown.get(key) ?? 1) : (risen.current.get(key) ?? 1)
    const level = entrance ? (i === active ? entrance.fill.t : 0) : (levels.current.get(key) ?? (i === active ? 1 : 0))
    paintColumn(el, columnShape(column, grown, level))
  }
  const drawAll = () => latest.current.keys.forEach(draw)
  const tweens = React.useRef(new Map<string, JSAnimation>())
  const run = (name: string, animation: JSAnimation | null) => {
    tweens.current.get(name)?.cancel()
    if (animation) tweens.current.set(name, animation)
    else tweens.current.delete(name)
  }

  // New values count from the previous ones.
  useCountUp(totalRef, total, money, { duration: 900 })
  useCountUp(changeRef, change ?? 0, percent, { duration: 700 })
  useCountUp(tipValueRef, tipBar?.revenue ?? 0, money, { duration: 400 })

  // Entrance, once the card is in view: the revenue counts up and the badge pops, the legend, the axis labels and the
  // day names come in, the columns rise from the floor one after another, then the highlighted column fills with orange
  // and the insight slides in with its sparkle popping.
  useChartEntrance(root, (timeline) => {
    const { keys, active } = latest.current
    const entrance = { grown: new Map(keys.map((key) => [key, 0])), fill: { t: 0 } }
    growing.current = entrance
    drawAll()
    keys.forEach((key, i) => {
      const rise = { t: 0 }
      timeline.add(
        rise,
        {
          t: [0, 1],
          duration: GROW,
          ease: "outExpo",
          onUpdate: () => {
            entrance.grown.set(key, rise.t)
            draw(key)
          },
        },
        COLUMNS_AT + i * COLUMN_STAGGER,
      )
    })
    const filledAt = COLUMNS_AT + Math.max(0, active) * COLUMN_STAGGER + GROW * 0.45
    timeline.add(entrance.fill, { t: [0, 1], duration: FILL + 250, ease: "outCubic", onUpdate: () => drawAll() }, filledAt)
    const counter = { t: 0 }
    const totalEl = totalRef.current
    const count = () => {
      if (totalEl) totalEl.textContent = money(latest.current.total * counter.t)
    }
    count()
    const insightAt = filledAt + 250
    timeline
      .add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 0)
      .add(all('[data-slot="sales-performance-chart-badge"]'), { opacity: { from: 0 }, scale: { from: 0.6 }, duration: 600, ease: "outBack(2)" }, 250)
      .add(all('[data-slot="sales-performance-chart-comparison"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 500, ease: "outQuad" }, 350)
      .add(all('[data-slot="sales-performance-chart-legend-item"]'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 500, ease: "outQuad", delay: stagger(90) }, 150)
      .add(all('[data-slot="sales-performance-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 200)
      .add(all('[data-slot="sales-performance-chart-axis-label"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(COLUMN_STAGGER) }, COLUMNS_AT + 100)
      .add(all('[data-slot="sales-performance-chart-insight"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 700, ease: "outExpo" }, insightAt)
      .add(all('[data-slot="sales-performance-chart-insight-icon"]'), { scale: { from: 0 }, rotate: { from: -90 }, duration: 800, ease: "outBack(2.2)" }, insightAt + 120)
    return () => {
      if (growing.current === entrance) growing.current = null
      drawAll()
      if (totalEl) totalEl.textContent = latest.current.totalText
    }
  })

  // A new period or new data morphs the columns that stay from where they are on screen and raises the new ones from
  // the floor one after another (the highlighted one fills once it is up); a resize redraws them at once unless it
  // comes during a morph. While the entrance runs, it carries on with the new columns.
  const lastLayout = React.useRef({ key: layoutKey, width, columns: new Map(keys.map((key, i) => [key, columns[i]])) })
  useIsomorphicLayoutEffect(() => {
    const before = lastLayout.current
    const target = new Map(keys.map((key, i) => [key, columns[i]]))
    lastLayout.current = { key: layoutKey, width, columns: target }
    if (before.key === layoutKey) return
    // where each column is on screen: mid-morph, or where the last layout put it
    const from = new Map(before.columns)
    morphed.current?.forEach((column, key) => from.set(key, column))
    const wasMorphing = !!morphed.current
    run("morph", null)
    morphed.current = null
    if (entering()) {
      drawAll()
      return
    }
    const staying = keys.filter((key) => from.has(key))
    const arriving = keys.filter((key) => !from.has(key))
    for (const key of [...risen.current.keys()]) if (!target.has(key)) risen.current.delete(key)
    for (const key of [...levels.current.keys()]) if (!target.has(key)) levels.current.delete(key)
    if (reduced || (before.width !== width && !wasMorphing && !arriving.length)) {
      for (const key of arriving) risen.current.delete(key)
      drawAll()
      return
    }
    if (staying.length) {
      const state = { t: 0 }
      const frame = () => {
        morphed.current = new Map(staying.map((key) => [key, lerpColumn(from.get(key) as Column, target.get(key) as Column, state.t)]))
        staying.forEach(draw)
      }
      frame()
      run(
        "morph",
        animate(state, {
          t: 1,
          duration: MORPH,
          ease: "outExpo",
          onUpdate: frame,
          onComplete: () => {
            morphed.current = null
            tweens.current.delete("morph")
            staying.forEach(draw)
          },
        }),
      )
    }
    const { active } = latest.current
    arriving.forEach((key) => {
      const i = keys.indexOf(key)
      const rise = { t: 0 }
      risen.current.set(key, 0)
      if (i === active) levels.current.set(key, 0)
      draw(key)
      // after the columns that leave have mostly sunk
      const delay = 200 + arriving.indexOf(key) * (COLUMN_STAGGER * 0.7)
      run(
        `rise:${key}`,
        animate(rise, {
          t: 1,
          duration: GROW,
          delay,
          ease: "outExpo",
          onUpdate: () => {
            risen.current.set(key, rise.t)
            draw(key)
          },
          onComplete: () => {
            risen.current.delete(key)
            tweens.current.delete(`rise:${key}`)
            draw(key)
          },
        }),
      )
      if (i !== active) return
      const fill = { level: 0 }
      run(
        `level:${key}`,
        animate(fill, {
          level: 1,
          duration: FILL,
          delay: delay + GROW * 0.45,
          ease: "outCubic",
          onUpdate: () => {
            levels.current.set(key, fill.level)
            draw(key)
          },
          onComplete: () => tweens.current.delete(`level:${key}`),
        }),
      )
    })
  }, [layoutKey, reduced])

  // Another highlighted column drains the orange from the old one and fills the new one (a quick hover back and forth
  // reverses from where each is). During the entrance the filling moves over to the new column; a column still rising
  // fills once it is up.
  const lastActive = React.useRef({ key: activeKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastActive.current
    const key = activeKey
    lastActive.current = { key }
    if (before.key === key) return
    if (entering()) {
      drawAll()
      return
    }
    for (const [k, to] of [
      [before.key, 0],
      [key, 1],
    ] as const) {
      if (!k || !columnEl(k) || (to && tweens.current.has(`rise:${k}`))) continue
      const from = levels.current.get(k) ?? 1 - to
      if (reduced) {
        run(`level:${k}`, null)
        levels.current.set(k, to)
        draw(k)
        continue
      }
      const state = { level: from }
      levels.current.set(k, from)
      draw(k)
      run(
        `level:${k}`,
        animate(state, {
          level: to,
          duration: to ? FILL : DRAIN,
          ease: to ? "outCubic" : "inOutQuad",
          onUpdate: () => {
            levels.current.set(k, state.level)
            draw(k)
          },
          onComplete: () => tweens.current.delete(`level:${k}`),
        }),
      )
    }
  }, [activeKey, reduced])
  React.useEffect(() => {
    const running = tweens.current
    return () => {
      for (const animation of running.values()) animation.cancel()
      running.clear()
    }
  }, [])

  // The tooltip pops in and fades out; moving to another column slides it over (when it changes sides it pops in again).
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
      duration: 450,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [visible, tipLeft, tipTop, flipped, width, labelsKey, reduced])

  // New ticks or a new period fade their labels in again; a new insight fades over the old one.
  const lastLabels = React.useRef({ ticksKey, labelsKey, insight })
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = { ticksKey, labelsKey, insight }
    if (reduced || entering()) return
    const tickLabels = all('[data-slot="sales-performance-chart-tick"]')
    const axisLabels = all('[data-slot="sales-performance-chart-axis-label"] > span')
    if (before.ticksKey !== ticksKey && tickLabels.length)
      animate(tickLabels, { opacity: [0, 1], translateX: [-4, 0], duration: 450, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (before.labelsKey !== labelsKey && axisLabels.length)
      animate(axisLabels, { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(40, { start: 150 }), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (before.insight !== insight && insightRef.current)
      animate(insightRef.current, { opacity: [0, 1], translateY: [3, 0], duration: 400, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [ticksKey, labelsKey, insight, reduced])

  /** The columns on screen sink into the floor and fade (a copy: React draws the new period's columns already). */
  const sinkColumns = () => {
    const live = columnsRef.current
    const layer = ghostsRef.current
    if (!live || !layer || reduced || entering()) return
    const ghost = live.cloneNode(true) as SVGGElement
    for (const node of ghost.querySelectorAll("[data-slot],[data-key]")) {
      node.removeAttribute("data-slot")
      node.removeAttribute("data-key")
    }
    layer.replaceChildren(ghost)
    ghost.style.transformOrigin = `0 ${PLOT_HEIGHT}px`
    run(
      "sink",
      animate(ghost, {
        scaleY: [1, 0],
        opacity: [1, 0],
        duration: SINK,
        ease: "inQuad",
        onComplete: () => {
          ghost.remove()
          tweens.current.delete("sink")
        },
      }),
    )
  }

  const select = (next: number) => {
    if (!n) return
    setIndex(Math.min(Math.max(next, 0), n - 1))
  }
  const changePeriod = (next: string) => {
    const option = periods.find((p) => p.value === next)
    if (!option || option.value === period?.value) return
    setHovered(null)
    sinkColumns()
    setPeriod(option.value)
    // the new period highlights its best bar
    setIndex(bestBar(option.bars), option.bars)
  }
  const columnAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    return n && slot > 0 ? Math.min(n - 1, Math.max(0, Math.floor(x / slot))) : 0
  }
  const hover = (i: number | null) => {
    setHovered(i)
    if (i !== null) setHeld(i)
  }
  const onColumnKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const next = { ArrowRight: selected + 1, ArrowDown: selected + 1, ArrowLeft: selected - 1, ArrowUp: selected - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), n - 1)
    hover(null)
    setHeld(index)
    select(index)
    root.current?.querySelector<HTMLButtonElement>(`[data-slot="sales-performance-chart-bar"][data-index="${index}"]`)?.focus()
  }

  const targetLabel = period?.targetLabel ?? "Target"
  const legend = [
    { key: "revenue", label: revenueLabel, line: "text-[#ff8459]", dashed: false },
    { key: "target", label: targetLabel, line: "text-[#ffd1c0]", dashed: true },
  ]
  const ChangeIcon = down ? ArrowCircleDownIcon : ArrowCircleUpIcon

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-center justify-between gap-20">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-heading-01-semibold -my-0.5 min-w-0 flex-1 truncate py-0.5 text-fg-loud">{title}</p>
        <div className="flex shrink-0 items-center gap-3">
          {periods.length > 0 && (
            <ChartMenu>
              <ChartMenuTrigger {...{ asChild: true }}>
                {/* Figma: the 14px calendar in Icon/Normal (the chevron stays Icon/Soft) and a 58px label box */}
                <ChartButton
                  corner="rounded"
                  aria-label={`Period: ${period?.label ?? ""}`}
                  className={cn("group/trigger text-fg-normal [&_svg:first-child]:size-3.5 [&_svg:first-child]:text-icon-normal", RING)}
                >
                  <CalendarIcon />
                  {/* buttons centre their text: Figma's label sits at the start of its box */}
                  <span data-slot="chart-button-label" className="hug-w min-w-[62px] px-0.5 text-left">
                    {period?.label ?? ""}
                  </span>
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
          <ChartButton size="icon" corner="rounded" aria-label="More options" onClick={onMoreClick} className={RING}>
            <DotsHorizontalIcon />
          </ChartButton>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-4">
        {/* the period's revenue and its change against the period before (the legend wraps under it on a narrow card) */}
        <div className="flex flex-[1_0_auto] flex-col gap-2.5">
          <div className="flex flex-col gap-2.5">
            <p className="typo-label-03-medium hug-w whitespace-nowrap text-fg-normal">{valueLabel}</p>
            <p ref={totalRef} data-slot="sales-performance-chart-total" className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
              {totalText}
            </p>
          </div>
          {change !== undefined && (
            <div className="flex items-center gap-2 whitespace-nowrap">
              {/* Figma: #11bb51 at 12% under #11bb51; coloured by sign here (green-500, or error-500 when it fell) */}
              <span
                data-slot="sales-performance-chart-badge"
                className={cn(
                  "flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 transition-colors duration-300",
                  down ? "bg-error-500/12 text-error-500" : "bg-primary-green-500/12 text-primary-green-500",
                )}
              >
                <ChangeIcon className="shrink-0" />
                <span className="sr-only">{down ? "Down" : "Up"}</span>
                <span ref={changeRef} className="typo-label-01-medium hug-w">
                  {percent(change)}
                </span>
              </span>
              {period?.comparisonLabel && (
                <p data-slot="sales-performance-chart-comparison" className="typo-label-02-medium hug-w text-fg-normal">
                  {period.comparisonLabel}
                </p>
              )}
            </div>
          )}
        </div>
        {/* Figma "Actual Revenue Row": 4px lines before the labels, 12px apart */}
        <div className="flex shrink-0 items-center gap-3 py-1">
          {legend.map((item) => (
            <span key={item.key} data-slot="sales-performance-chart-legend-item" className="flex items-center gap-1.5">
              <ChartLegendLine className={item.line} dashed={item.dashed} />
              <span className="typo-label-02-medium hug-w whitespace-nowrap text-fg-normal">{item.label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2.5">
          {/* Figma "Y Axis Labels": 34px wide (wider labels widen it), spread from the plot's top to its bottom, left-aligned */}
          <div aria-hidden className="hug-w flex min-w-[34px] shrink-0 flex-col justify-between" style={{ height: PLOT_HEIGHT }}>
            {[...ticks].reverse().map((tick) => (
              <span key={tick} data-slot="sales-performance-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
                {formatCompactCurrency(tick, { locale, currency })}
              </span>
            ))}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div
              ref={plotRef}
              data-slot="sales-performance-chart-plot"
              className="relative touch-pan-y"
              style={{ height: PLOT_HEIGHT }}
              onPointerMove={(event) => hover(columnAt(event))}
              onPointerLeave={() => hover(null)}
              onPointerUp={(event) => {
                if (event.button === 0) select(columnAt(event))
              }}
            >
              <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <ColumnGradients ids={ids} />
                {/* a period's columns sinking while the next one's rise */}
                <g ref={ghostsRef} />
                <g ref={columnsRef}>
                  {columns.map((column, i) => (
                    <SalesColumn
                      key={keys[i]}
                      ids={ids}
                      columnId={`${ids}-${keys[i]}`}
                      columnKey={keys[i]}
                      index={i}
                      shape={columnShape(column, 1, i === active ? 1 : 0)}
                    />
                  ))}
                </g>
              </svg>

              <div role="group" aria-label={`${title}: ${period?.label ?? ""}`}>
                {bars.map((bar, i) => (
                  <button
                    key={keys[i]}
                    type="button"
                    data-slot="sales-performance-chart-bar"
                    data-index={i}
                    aria-label={`${barTitle(bar)}: ${money(bar.revenue)}, ${ofTarget(bar)}`}
                    aria-pressed={i === selected}
                    tabIndex={i === selected ? 0 : -1}
                    onClick={(event) => {
                      // pointers select on pointer up (where a touch drag ends); this is Enter and Space
                      if (event.detail === 0) select(i)
                    }}
                    onKeyDown={onColumnKeyDown}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(":focus-visible")) {
                        setHeld(i)
                        setFocused(true)
                      }
                    }}
                    onBlur={() => setFocused(false)}
                    className={cn("absolute inset-y-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2", RING)}
                    style={{ left: columns[i].x, width: columns[i].width }}
                  />
                ))}
              </div>

              {tooltip && (
                <div
                  ref={tipRef}
                  aria-hidden
                  data-slot="sales-performance-chart-tooltip"
                  className={cn(
                    "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud px-3 py-2 whitespace-nowrap",
                    // Figma paints later effects on top; CSS paints the first shadow on top
                    "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                    !visible && "opacity-0",
                  )}
                  style={{ left: tipLeft, top: tipTop }}
                >
                  <ChartTooltipLines label={tooltip.date} value={tooltip.value} valueRef={tipValueRef} />
                  <span className="typo-label-02-regular hug-w text-fg-disable">{tooltip.target}</span>
                </div>
              )}
              {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
              {tooltip && (
                <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                  <ChartTooltipLines label={tooltip.date} value={tooltip.value} />
                  <span className="typo-label-02-regular hug-w text-fg-disable">{tooltip.target}</span>
                </span>
              )}
            </div>

            {/* each label centred under its column (Figma's sit in cells 5px left of the columns) */}
            <div aria-hidden className="relative h-[30px] overflow-x-clip">
              {bars.map((bar, i) =>
                i % every === 0 ? (
                  <span key={keys[i]} data-slot="sales-performance-chart-axis-label" className="absolute top-2" style={{ left: columns[i].x + columns[i].width / 2 }}>
                    <span className="typo-label-02-regular block -translate-x-1/2 whitespace-nowrap text-fg-soft">{bar.label}</span>
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>

        {hasInsight && (
          // Figma "Header Cell": Background/Disable inside a 1px Border/Soft stroke, 8px corners
          <div data-slot="sales-performance-chart-insight" className="flex items-center gap-1.5 rounded-lg border border-border-soft bg-surface-disable p-[11px]">
            <span className="flex shrink-0 items-center gap-2">
              <span data-slot="sales-performance-chart-insight-icon" className="flex size-4 shrink-0 text-primary-orange-500">
                <InsightIcon className="size-4" />
              </span>
              {/* not hug-w: Chrome sets "Insights:" 0.08px wider than Figma's 53px box, and a whole pixel more would push the
                  insight right */}
              <span className="typo-body-02-semibold whitespace-nowrap leading-5 text-fg-loud">{insightLabel}</span>
            </span>
            {/* a 20px line box: one line sits where Figma's 14px box does (the row is the label's 20px), and an insight that
                wraps gets some air between its lines */}
            <p ref={insightRef} aria-live="polite" className="typo-label-02-medium min-w-0 flex-1 leading-5 text-fg-normal">
              {insight ?? ""}
            </p>
          </div>
        )}
      </div>
    </ChartCard>
  )
}

export {
  SalesPerformanceChart,
  sampleSalesPerformancePeriods,
  type SalesPerformanceBar,
  type SalesPerformanceChartProps,
  type SalesPerformancePeriod,
}
