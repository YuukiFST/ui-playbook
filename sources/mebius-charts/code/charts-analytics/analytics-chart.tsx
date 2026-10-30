"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { CalendarSolidIcon, ChevronDownIcon } from "@/components/ui/chart-icons"
import { ChartMenu, ChartMenuContent, ChartMenuRadioGroup, ChartMenuRadioItem, ChartMenuTrigger } from "@/components/ui/chart-menu"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useInView, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatPercent } from "@/lib/chart-format"
import { starPath, trianglePath } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

/** A tab over the chart: the category whose amounts the bars show. */
type AnalyticsCategory = { value: string; label: string }

/** One bar: a day of the week, a week of the month, a month of the year. */
type AnalyticsBar = {
  /** The name under the bar ("Wed"). */
  label: string
  /** The bar's name in the tooltip and for screen readers ("Wed, Oct 21"); the label by default. */
  title?: string
  /** The bar's amount in each category, by the category's value (a missing one is 0). */
  values: Record<string, number>
}

/** A period of the menu: its bars and what the change compares their total with. */
type AnalyticsPeriod = {
  value: string
  /** The menu's label ("Weekly"). */
  label: string
  /** Oldest first. */
  bars: AnalyticsBar[]
  /** Each category's total in the period before, by category value: the change compares the total with it. */
  previous?: Record<string, number>
  /** The text after the change ("Vs Last week"). */
  comparisonLabel?: string
}

type AnalyticsChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The label over the total (the sum of the period's bars in the selected category). */
  valueLabel?: string
  /** The tabs over the chart. */
  categories?: AnalyticsCategory[]
  category?: string
  defaultCategory?: string
  onCategoryChange?: (category: string) => void
  periods?: AnalyticsPeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The highlighted bar (an index into the period's bars). */
  index?: number
  /** The highest bar by default (Figma's Wednesday with the sample); a new period highlights its own. */
  defaultIndex?: number
  onIndexChange?: (index: number, bar: AnalyticsBar) => void
  locale?: string
  currency?: string
}

/** A bar on the plot: its left edge, its width and its height above the floor. */
type Bar = { x: number; width: number; height: number }

// Figma geometry ("Analytics Chart" 1473:74810)
const PLOT_WIDTH = 440
const PLOT_HEIGHT = 220 // the bars stand on the plot's bottom edge, the highest one reaches its top
const BAR_WIDTH = 50 // seven 50px bars 15px apart; more get narrower in proportion, fewer keep 50px and spread out
const BAR_GAP = 15
const RADIUS = 12 // the bars' top corners
const TAB_GAP = 10
// Figma "Stripe Pattern": 128 white stripes 4px wide every 6px in a frame turned 63.95°, whose origin sits this far
// from the bar's left edge and from its middle (the frame is centred on the bar, so the stripes follow its middle)
const STRIPE_COS = 0.43911033868789673
const STRIPE_SIN = 0.8984330296516418
const STRIPE_X = -380.588623046875
const STRIPE_Y = 99.21241760253906
const STRIPE_LENGTH = 534.4678
const STRIPE_PATH = Array.from({ length: 128 }, (_, k) => `M0 ${k * 6}H${STRIPE_LENGTH}V${k * 6 + 4}H0Z`).join("")
// The lit bar's light: an ellipse 31 of the bar's 50px wide and 12px in from its top and bottom (Figma "Circle"), in
// Primary/Blue/blue-800, added with plus-lighter and blurred 24 (CSS blur(10.8px)); and an inner light (white 32%,
// radius 6, spread 2) over everything in the bar
const GLOW_WIDTH = 31 / 50
const GLOW_INSET = 12
const INNER_SPREAD = 2
const TIP_GAP = 8 // the tooltip sits 8px beside the hovered bar
const TIP_PADDING_X = 24 // its 8px left and 16px right padding
const TIP_PADDING_Y = 16 // and 8px top and bottom
const BARS_AT = 250
const BAR_STAGGER = 70
const GROW = 900
const FILL = 750 // the highlighted bar filling up with blue from the floor
const DRAIN = 450
const MORPH = 750
const SINK = 280 // a period's bars sinking into the floor when another one comes in
const THUMB = 550 // the blue tab sliding to another category
const GLINT = 72 // the glint's band (turned 20°), parked under the bar until it sweeps up
const SHINE_DELAY = 600 // a bar has to stay lit this long before its shine loops start
const BAR = '[data-slot="analytics-chart-bar"]'

type Sparkle = { x: number; y: number; rx: number; ry: number; star?: boolean; triangle?: boolean }

// Figma "stars": a 221 × 172 field of white dots, four-point stars and a tiny triangle laid over the lit bar twice (the
// second copy 163.66px lower), the same field as Total Revenue's at 97%. These are the ones that can show inside a
// 50px bar, by their centres from the bar's top left (the field stays centred on narrower bars).
const SPARKLES: Sparkle[] = [
  { x: 46.541, y: -45.168, rx: 0.9195, ry: 0.847, star: true },
  { x: 42.868, y: -21.465, rx: 0.9195, ry: 0.847 },
  { x: 11.869, y: -20.473, rx: 0.4595, ry: 0.4235 },
  { x: 32.595, y: 6.21, rx: 0.4595, ry: 0.4235 },
  { x: 46.498, y: 11.309, rx: 0.4595, ry: 0.4235 },
  { x: 13.764, y: 12.462, rx: 0.9195, ry: 0.847 },
  { x: 33.636, y: 14.509, rx: 0.4595, ry: 0.4235 },
  { x: 2.664, y: 16.831, rx: 0.9195, ry: 0.847, star: true },
  { x: 9.29, y: 39.317, rx: 0.9195, ry: 0.847, triangle: true },
  { x: -0.131, y: 52.322, rx: 0.4595, ry: 0.4235 },
  { x: 32.627, y: 64.216, rx: 0.4595, ry: 0.4235 },
  { x: 5.265, y: 71.074, rx: 1.379, ry: 1.27 },
  { x: 33.817, y: 77.386, rx: 0.9195, ry: 0.847, star: true },
  { x: 49.66, y: 95.481, rx: 0.4595, ry: 0.4235 },
  { x: 37.891, y: 125.932, rx: 0.4595, ry: 0.4235 },
]
const STARS = SPARKLES.filter((sparkle) => sparkle.star)
const SPARKLE_PERIOD = 163.659
const TWINKLE_GROUPS = 3
// Bottom to top: the lower copy blurred (20%) and sharp (40%, its dots white at 50%), then the upper copy blurred (50%)
// and sharp (30%). The sharp ones are added with plus-lighter; Figma's layer blur 9.26 renders like CSS blur(4.17px).
const SPARKLE_LAYERS = [
  { tile: 1, opacity: 0.2, blur: true, dots: 1 },
  { tile: 1, opacity: 0.4, blur: false, dots: 0.5 },
  { tile: 0, opacity: 0.5, blur: true, dots: 1 },
  { tile: 0, opacity: 0.3, blur: false, dots: 1 },
]

const sampleAnalyticsCategories: AnalyticsCategory[] = [
  { value: "technical", label: "Technical" },
  { value: "account", label: "Account" },
  { value: "billing", label: "Billing" },
  { value: "product", label: "Product" },
]

// The Figma week, Sunday 18 to Saturday 24 October 2026: Technical's days stand its bars as tall as Figma draws them
// (Wednesday, the highest, fills the plot) and add up to Figma's $56,754.08, 1.16% over the week before. A month is
// its last four weeks (the latest two are the weekly totals) and a year its last twelve months.
const sampleAnalyticsPeriods: AnalyticsPeriod[] = [
  {
    value: "weekly",
    label: "Weekly",
    comparisonLabel: "Vs Last week",
    previous: { technical: 56103.28, account: 39105.7, billing: 45880.12, product: 60987.31 },
    bars: [
      { label: "Sun", title: "Sun, Oct 18", values: { technical: 6977.62, account: 4210.55, billing: 5912.04, product: 7340.18 } },
      { label: "Mon", title: "Mon, Oct 19", values: { technical: 9071.48, account: 6104.37, billing: 7208.33, product: 9612.75 } },
      { label: "Tue", title: "Tue, Oct 20", values: { technical: 5873.35, account: 5937.12, billing: 6491.85, product: 10288.4 } },
      { label: "Wed", title: "Wed, Oct 21", values: { technical: 12792.93, account: 4802.66, billing: 8137.62, product: 8854.16 } },
      { label: "Thu", title: "Thu, Oct 22", values: { technical: 6978.21, account: 6650.38, billing: 7759.1, product: 9967.33 } },
      { label: "Fri", title: "Fri, Oct 23", values: { technical: 10699.27, account: 6893.41, billing: 6884.27, product: 8410.92 } },
      { label: "Sat", title: "Sat, Oct 24", values: { technical: 4361.22, account: 3814.07, billing: 4846.69, product: 7046.7 } },
    ],
  },
  {
    value: "monthly",
    label: "Monthly",
    comparisonLabel: "Vs Last month",
    previous: { technical: 199420.18, account: 165032.4, billing: 158770.25, product: 214388.62 },
    bars: [
      { label: "Sep 27", title: "Sep 27 – Oct 3", values: { technical: 41872.35, account: 44960.12, billing: 35214.88, product: 52447.31 } },
      { label: "Oct 4", title: "Oct 4 – 10", values: { technical: 49615.8, account: 36284.77, billing: 41903.46, product: 47809.95 } },
      { label: "Oct 11", title: "Oct 11 – 17", values: { technical: 56103.28, account: 39105.7, billing: 45880.12, product: 60987.31 } },
      { label: "Oct 18", title: "Oct 18 – 24", values: { technical: 56754.08, account: 38412.56, billing: 47239.9, product: 61520.44 } },
    ],
  },
  {
    value: "yearly",
    label: "Yearly",
    comparisonLabel: "Vs Last year",
    previous: { technical: 2183604.12, account: 1701955.3, billing: 1794310.47, product: 2451876.09 },
    bars: [
      { label: "Nov", title: "November 2025", values: { technical: 168340.55, account: 131204.37, billing: 142880.41, product: 184907.62 } },
      { label: "Dec", title: "December 2025", values: { technical: 231908.12, account: 168930.66, billing: 190215.36, product: 262318.44 } },
      { label: "Jan", title: "January 2026", values: { technical: 142622.4, account: 112118.25, billing: 125904.18, product: 161776.39 } },
      { label: "Feb", title: "February 2026", values: { technical: 151845.73, account: 109872.4, billing: 131312.07, product: 168440.15 } },
      { label: "Mar", title: "March 2026", values: { technical: 185114.86, account: 127561.93, billing: 149045.92, product: 199395.8 } },
      { label: "Apr", title: "April 2026", values: { technical: 198377.09, account: 143208.71, billing: 161830.65, product: 214118.47 } },
      { label: "May", title: "May 2026", values: { technical: 214902.44, account: 151340.29, billing: 170112.38, product: 228607.92 } },
      { label: "Jun", title: "June 2026", values: { technical: 176553.18, account: 129927.06, billing: 148478.2, product: 197054.31 } },
      { label: "Jul", title: "July 2026", values: { technical: 162497.62, account: 118385.12, billing: 139027.84, product: 183936.58 } },
      { label: "Aug", title: "August 2026", values: { technical: 203830.27, account: 142760.84, billing: 165654.19, product: 219480.06 } },
      { label: "Sep", title: "September 2026", values: { technical: 221681.95, account: 155118.53, billing: 176305.71, product: 236275.19 } },
      { label: "Oct", title: "October 2026", values: { technical: 236118.4, account: 157204.66, billing: 186921.33, product: 248913.27 } },
    ],
  },
]

const r3 = (n: number) => Math.round(n * 1000) / 1000
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpBar = (a: Bar, b: Bar, t: number): Bar => ({ x: lerp(a.x, b.x, t), width: lerp(a.width, b.width, t), height: lerp(a.height, b.height, t) })

/** The highest bar (the first of equals). */
function bestBar(values: number[]) {
  return values.reduce((best, value, i) => (value > (values[best] ?? -Infinity) ? i : best), 0)
}

/**
 * Where the bars sit at a plot width: seven 50px bars 15px apart over Figma's 440px (more get narrower with the same
 * proportions, fewer keep 50px and spread out), each as tall as its amount on a scale from zero to the highest one,
 * which reaches the plot's top.
 */
function layoutBars(values: number[], width: number): Bar[] {
  const n = values.length
  const fit = n > 0 ? width / (n + ((n - 1) * BAR_GAP) / BAR_WIDTH) : width
  const barWidth = Math.min(BAR_WIDTH, fit)
  const gap = n > 1 ? (width - n * barWidth) / (n - 1) : 0
  const max = Math.max(0, ...values)
  return values.map((value, i) => ({
    x: r3(n > 1 ? i * (barWidth + gap) : (width - barWidth) / 2),
    width: r3(barWidth),
    height: max > 0 ? r3((Math.max(0, value) / max) * PLOT_HEIGHT) : 0,
  }))
}

/** A bar's outline from `top` down to `bottom`, its top corners rounded by `radius` (less when the bar is smaller). */
function barPath(x: number, top: number, width: number, bottom: number, radius: number) {
  if (width <= 0 || bottom - top <= 0) return ""
  const r = r3(Math.max(0, Math.min(radius, width / 2, bottom - top)))
  return `M${r3(x)} ${r3(bottom)}V${r3(top + r)}A${r} ${r} 0 0 1 ${r3(x + r)} ${r3(top)}H${r3(x + width - r)}A${r} ${r} 0 0 1 ${r3(x + width)} ${r3(top + r)}V${r3(bottom)}Z`
}

/** Where the blue reaches up to in a bar `level` (0–1) full of it, rings included: under them when empty, over them when full. */
const revealLine = (top: number, level: number) => r3(level <= 0 ? PLOT_HEIGHT + 2 : level >= 1 ? top - 2 : PLOT_HEIGHT + 1 - level * (PLOT_HEIGHT + 2 - top))

/**
 * Every attribute a bar `grown` (0–1) of its height and `level` (0–1) full of blue sets, by the `data-part` of the
 * elements it goes to (the grey and the blue look share their geometry). React renders them and the animations write
 * them, so both draw the same thing.
 */
function shapeAttributes({ x, width, height }: Bar, grown: number, level: number) {
  const h = Math.max(0, height * grown)
  const top = PLOT_HEIGHT - h
  const shown = h > 0.01
  const line = revealLine(top, level)
  const left = x + width / 2 - BAR_WIDTH / 2 // where a 50px bar centred on this one would start
  return {
    "grey-clip": { y: -PLOT_HEIGHT, height: r3(Math.max(0, line + PLOT_HEIGHT)) },
    "lit-clip": { y: line, height: r3(Math.max(0, 2 * PLOT_HEIGHT - line)) },
    shape: { d: shown ? barPath(x, top, width, PLOT_HEIGHT, RADIUS) : "" },
    // Figma's drop shadow with a 1px spread and no blur: the bar grown by 1px all round
    ring: { d: shown ? barPath(x - 1, top - 1, width + 2, PLOT_HEIGHT + 1, RADIUS + 1) : "" },
    // the middle of the 1px inside stroke
    stroke: { d: h > 1 ? barPath(x + 0.5, top + 0.5, width - 1, PLOT_HEIGHT - 0.5, RADIUS - 0.5) : "" },
    // the inner light: a frame around the bar less the bar shrunk by the spread, blurred and clipped to the bar
    inner: {
      d: shown
        ? `M${r3(x - 12)} ${r3(top - 12)}H${r3(x + width + 12)}V${PLOT_HEIGHT + 12}H${r3(x - 12)}Z${barPath(x + INNER_SPREAD, top + INNER_SPREAD, width - 2 * INNER_SPREAD, PLOT_HEIGHT - INNER_SPREAD, RADIUS - INNER_SPREAD)}`
        : "",
    },
    stripes: { transform: `matrix(${STRIPE_COS} ${-STRIPE_SIN} ${STRIPE_SIN} ${STRIPE_COS} ${r3(left + STRIPE_X)} ${r3(top + h / 2 + STRIPE_Y)})` },
    glow: { cx: r3(x + width / 2), cy: r3(top + h / 2), rx: r3((width * GLOW_WIDTH) / 2), ry: r3(Math.max(0, h / 2 - GLOW_INSET)) },
    anchor: { transform: `translate(${r3(left)} ${r3(top)})` },
    glint: { transform: `translate(${r3(x)} ${PLOT_HEIGHT})` },
    // the light, the sparkles and the glint only while the bar holds some blue
    decor: { display: shown && level > 0 ? "inline" : "none" },
  }
}
type ShapeAttributes = ReturnType<typeof shapeAttributes>

const partsCache = new WeakMap<Element, Map<string, Element[]>>()
/** A bar's elements by `data-part` (React keeps the same elements for as long as the bar is there). */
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

/** Writes a bar's shape to its elements. */
function paintBar(el: Element, attributes: ShapeAttributes) {
  const parts = partsOf(el)
  for (const [part, values] of Object.entries(attributes)) {
    for (const node of parts.get(part) ?? []) for (const [name, value] of Object.entries(values)) node.setAttribute(name, String(value))
  }
}

/**
 * A box from `left` over `width` (fractional, like Figma's 102.5px tabs) as a whole-pixel box and a transform that
 * moves and scales it there: Chrome snaps box edges to whole pixels, a transformed box anti-aliases them like Figma.
 */
function fractionalBox(left: number, width: number) {
  const x = Math.floor(left)
  const w = Math.max(1, Math.ceil(width))
  return { left: x, width: w, transform: `translateX(${r3(left - x)}px) scaleX(${width / w})` }
}

/**
 * The lit bar's sparkles: the four layers of the field and a flare over each four-point star (hidden at rest), placed
 * at the bar's top left by their `anchor` part. They sit in the bar's clipped group with its blue, so the sharp layers'
 * plus-lighter adds to it.
 */
function Sparkles({ anchor }: { anchor: string }) {
  return (
    <>
      {SPARKLE_LAYERS.map((layer, l) => (
        <g key={l} opacity={layer.opacity} className={cn("fill-surface-white", layer.blur ? "[filter:blur(4.165px)]" : "mix-blend-plus-lighter")}>
          <g data-part="anchor" transform={anchor}>
            <g data-slot="analytics-chart-sparkles">
              {Array.from({ length: TWINKLE_GROUPS }, (_, group) => (
                <g key={group} data-twinkle={group} opacity={layer.dots < 1 ? layer.dots : undefined}>
                  {SPARKLES.map((sparkle, i) => {
                    if (i % TWINKLE_GROUPS !== group) return null
                    const s = { ...sparkle, y: r3(sparkle.y + layer.tile * SPARKLE_PERIOD) }
                    if (s.star) return <path key={i} d={starPath(s)} />
                    if (s.triangle) return <path key={i} d={trianglePath(s)} />
                    return <ellipse key={i} cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} />
                  })}
                </g>
              ))}
            </g>
          </g>
        </g>
      ))}
      <g className="fill-surface-white mix-blend-plus-lighter">
        <g data-part="anchor" transform={anchor}>
          <g data-slot="analytics-chart-sparkles">
            {[0, 1].flatMap((tile) =>
              STARS.map((star, i) => (
                <g key={`${tile}-${i}`} transform={`translate(${star.x} ${r3(star.y + tile * SPARKLE_PERIOD)})`}>
                  <path
                    data-slot="analytics-chart-flare"
                    d="M0 -5.5L1.056 -1.056L5.5 0L1.056 1.056L0 5.5L-1.056 1.056L-5.5 0L-1.056 -1.056Z"
                    className="origin-center opacity-0 [transform-box:fill-box]"
                  />
                </g>
              )),
            )}
          </g>
        </g>
      </g>
    </>
  )
}

/**
 * One bar in both its looks, clipped at the line the blue has risen to: grey above it (Background/Soft with Figma's
 * white stripes, a 1px Background/Subdued ring and a white inside stroke fading out downward) and blue below it
 * (Primary/Blue/blue-600 in a 1px blue-500 ring, with its light, sparkles, inner light and a white inside stroke
 * fading from 16% to 8%).
 */
function AnalyticsBarShape({ ids, barId, barKey, index, attributes }: { ids: string; barId: string; barKey: string; index: number; attributes: ShapeAttributes }) {
  const a = attributes
  return (
    <g data-slot="analytics-chart-bar" data-key={barKey} data-index={index}>
      <defs>
        <clipPath id={`${barId}-grey`}>
          <rect data-part="grey-clip" x={-PLOT_WIDTH} width={PLOT_WIDTH * 8} {...a["grey-clip"]} />
        </clipPath>
        <clipPath id={`${barId}-lit`}>
          <rect data-part="lit-clip" x={-PLOT_WIDTH} width={PLOT_WIDTH * 8} {...a["lit-clip"]} />
        </clipPath>
        <clipPath id={`${barId}-shape`}>
          <path data-part="shape" {...a.shape} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${barId}-grey)`}>
        <path data-part="ring" className="fill-surface-subdued" {...a.ring} />
        <path data-part="shape" className="fill-surface-soft" {...a.shape} />
        <g clipPath={`url(#${barId}-shape)`}>
          <use data-part="stripes" href={`#${ids}-stripes`} className="fill-surface-white" opacity={0.16} {...a.stripes} />
        </g>
        <path data-part="stroke" fill="none" strokeWidth={1} stroke={`url(#${ids}-grey-stroke)`} {...a.stroke} />
      </g>
      <g clipPath={`url(#${barId}-lit)`}>
        <path data-part="ring" className="fill-primary-blue-500" {...a.ring} />
        {/* the clip isolates this group: the light and the sparkles add to the blue inside it */}
        <g clipPath={`url(#${barId}-shape)`}>
          <path data-part="shape" className="fill-primary-blue-600" {...a.shape} />
          <g data-part="decor" {...a.decor}>
            <ellipse data-part="glow" className="fill-primary-blue-800 mix-blend-plus-lighter [filter:blur(10.8px)]" {...a.glow} />
            <Sparkles anchor={a.anchor.transform} />
            {/* a soft diagonal sheen, parked under the bar until it sweeps up */}
            <g className="mix-blend-plus-lighter">
              <g data-part="glint" {...a.glint}>
                <g data-slot="analytics-chart-glint">
                  <rect x={-24} y={20} width={BAR_WIDTH + 48} height={32} transform={`rotate(-20 ${BAR_WIDTH / 2} 36)`} fill={`url(#${ids}-glint)`} />
                </g>
              </g>
            </g>
          </g>
          <path data-part="inner" fill="#fff" fillOpacity={0.32} fillRule="evenodd" className="[filter:blur(2.7px)]" {...a.inner} />
        </g>
        <path data-part="stroke" fill="none" strokeWidth={1} stroke={`url(#${ids}-lit-stroke)`} {...a.stroke} />
      </g>
    </g>
  )
}

/**
 * "Analytics Chart" from the Keitoto library: the period's total for one category with its change against the period
 * before, four category tabs, and a bar per day of the week (week of the month, month of the year) in grey with white
 * stripes, the highlighted one (Wednesday in Figma, the highest by default) blue with a soft light and a field of
 * sparkles, its name in blue under it. Hover previews a bar with a tooltip of its amount, a click or the arrow keys
 * select one, the tabs switch the category and the period menu shows the week by day, the month by week or the year by
 * month. Animated with anime.js: the total counts up and the change comes in, the tabs come in and the blue tab pops,
 * the bars rise from the floor one after another, then blue fills the highlighted bar from the floor and a glint
 * sweeps up it; another bar drains the blue from the old one and fills the new one, another category slides the blue
 * tab over while the bars morph and the numbers count, and another period sinks the bars and raises the new ones.
 * While a bar is lit its sparkles twinkle and drift, the four-point stars flare now and then and a glint sweeps up it.
 */
function AnalyticsChart({
  title = "Analytics",
  valueLabel = "Total portfolio value",
  categories = sampleAnalyticsCategories,
  category: categoryProp,
  defaultCategory,
  onCategoryChange,
  periods = sampleAnalyticsPeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: AnalyticsChartProps) {
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod ?? periods[0]?.value ?? "", onChange: onPeriodChange })
  const period = periods.find((p) => p.value === periodValue) ?? periods[0]
  const bars = React.useMemo(() => period?.bars ?? [], [period])
  const n = bars.length
  const [categoryValue, setCategory] = useControllableState({ value: categoryProp, defaultValue: defaultCategory ?? categories[0]?.value ?? "", onChange: onCategoryChange })
  const categoryIndex = Math.max(0, categories.findIndex((c) => c.value === categoryValue))
  const category = categories[categoryIndex]
  const categoryKey = category?.value ?? ""
  // Content keys: parents may pass new arrays on every render, so changes are detected by value.
  const valuesKey = bars.map((bar) => Math.max(0, bar.values[categoryKey] ?? 0)).join(";")
  const values = React.useMemo(() => (valuesKey ? valuesKey.split(";").map(Number) : []), [valuesKey])
  // onIndexChange is called here with the bar of the period it belongs to (a new period picks its own)
  const [indexValue, setIndexValue] = useControllableState({ value: indexProp, defaultValue: defaultIndex ?? bestBar(values) })
  const setIndex = (next: number, list = bars) => {
    setIndexValue(next)
    if (list[next]) onIndexChange?.(next, list[next])
  }
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  // the tabs share the row (Figma's are 102.5px wide, 10px apart): the blue one is placed over the selected tab
  const [tabsRef, tabsBox] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: 36 })
  const tabCount = Math.max(categories.length, 1)
  const tabWidth = ((tabsBox.width || PLOT_WIDTH) - (tabCount - 1) * TAB_GAP) / tabCount
  const thumbBox = fractionalBox(categoryIndex * (tabWidth + TAB_GAP), tabWidth)
  const layout = React.useMemo(() => layoutBars(values, width), [values, width])
  const scope = (period?.value ?? "").replace(/[^\w-]/g, "_")
  const keys = bars.map((_, i) => `${scope}-${i}`)
  const layoutKey = `${keys.join(";")}|${layout.map((b) => [b.x, b.width, b.height].join(",")).join(";")}`
  const labelsKey = `${scope}|${bars.map((bar) => bar.label).join(";")}`

  const [hovered, setHovered] = React.useState<number | null>(null)
  const [focused, setFocused] = React.useState(false)
  const selected = n ? Math.min(Math.max(Math.round(indexValue), 0), n - 1) : -1
  const active = hovered !== null && hovered < n ? hovered : selected
  const activeKey = keys[active] ?? ""

  const total = values.reduce((sum, value) => sum + value, 0)
  const previous = period?.previous?.[categoryKey]
  const change = previous !== undefined && previous > 0 ? ((total - previous) / previous) * 100 : undefined
  const down = change !== undefined && change < 0

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  // Figma's "+1.16%": always two decimals and a sign (none at zero)
  const percent = React.useCallback(
    (value: number) => formatPercent(value, { locale, signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    [locale],
  )
  const barTitle = (bar: AnalyticsBar) => bar.title ?? bar.label

  // The tooltip shows the hovered bar (or the selected one while it has the keyboard focus) and stays on the last one
  // while it fades out. It sits right of the bar, or left of it when it would run past the plot, its top level with
  // the bar's (inside the plot); its size is measured on an invisible copy that holds the final text.
  const [held, setHeld] = React.useState(0)
  const tipIndex = hovered !== null && hovered < n ? hovered : focused ? selected : null
  const visible = tipIndex !== null && tipIndex >= 0
  const at = Math.max(0, Math.min(tipIndex ?? held, n - 1))
  const tipBar = bars[at]
  const tipShape = layout[at]
  const tooltip = tipBar ? { date: barTitle(tipBar), value: money(values[at] ?? 0) } : undefined
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 82, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const flipped = tipShape ? tipShape.x + tipShape.width + TIP_GAP + tipWidth > width : false
  const tipLeft = tipShape ? Math.round(flipped ? Math.max(0, tipShape.x - TIP_GAP - tipWidth) : tipShape.x + tipShape.width + TIP_GAP) : 0
  const tipTop = tipShape ? Math.round(Math.min(Math.max(PLOT_HEIGHT - tipShape.height, 0), Math.max(0, PLOT_HEIGHT - tipHeight))) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const totalRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  const barsRef = React.useRef<SVGGElement>(null)
  const ghostsRef = React.useRef<SVGGElement>(null)
  const thumbRef = React.useRef<HTMLSpanElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const inView = useInView(root)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const totalText = money(total)
  // what the animations need when they run (the card may be resized before it scrolls into view, or another bar
  // hovered while it rises)
  const latest = React.useRef({ keys, layout, active, total, totalText })
  useIsomorphicLayoutEffect(() => {
    latest.current = { keys, layout, active, total, totalText }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const barEl = (key: string) => barsRef.current?.querySelector(`${BAR}[data-key="${key}"]`) ?? null

  // What is on screen, by bar key: its geometry mid-morph, how far it has risen and how full of blue it is.
  const morphed = React.useRef<Map<string, Bar> | null>(null)
  const risen = React.useRef(new Map<string, number>())
  const levels = React.useRef(new Map<string, number>())
  // The entrance's progress (null without one): how far each bar has risen and the highlighted one has filled. A
  // redraw before it is done (the card resized, another bar hovered) keeps the bars where it has them, and the filling
  // moves to the newly highlighted bar.
  const growing = React.useRef<{ grown: Map<string, number>; fill: { t: number } } | null>(null)
  const entering = () => {
    const entrance = growing.current
    return entrance && (entrance.fill.t < 1 || [...entrance.grown.values()].some((t) => t < 1)) ? entrance : null
  }
  /** Draws bar `key` as the animations have it. */
  const draw = (key: string) => {
    const { keys, layout, active } = latest.current
    const i = keys.indexOf(key)
    const el = barEl(key)
    if (i < 0 || !el) return
    const entrance = entering()
    const bar = morphed.current?.get(key) ?? layout[i]
    const grown = entrance ? (entrance.grown.get(key) ?? 1) : (risen.current.get(key) ?? 1)
    const level = entrance ? (i === active ? entrance.fill.t : 0) : (levels.current.get(key) ?? (i === active ? 1 : 0))
    paintBar(el, shapeAttributes(bar, grown, level))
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
  useCountUp(tipValueRef, values[at] ?? 0, money, { duration: 400 })

  // The shine loops start once the entrance is over (they never start with reduced motion).
  const [lit, setLit] = React.useState(false)

  // Entrance, once the card is in view: the total counts up and the change comes in, the tabs come in one after another
  // and the blue tab pops, the bars rise from the floor one after another, then blue fills the highlighted bar from the
  // floor and a glint sweeps up it; the names under the bars come in on the way.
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
        BARS_AT + i * BAR_STAGGER,
      )
    })
    const filledAt = BARS_AT + Math.max(0, active) * BAR_STAGGER + GROW * 0.45
    timeline.add(entrance.fill, { t: [0, 1], duration: FILL + 250, ease: "outCubic", onUpdate: () => drawAll() }, filledAt)
    const counter = { t: 0 }
    const totalEl = totalRef.current
    const count = () => {
      if (totalEl) totalEl.textContent = money(latest.current.total * counter.t)
    }
    count()
    // each tab's pill and label come in together
    const tabIn = { opacity: { from: 0 }, translateY: { from: 6 }, duration: 500, ease: "outQuad", delay: stagger(60), onComplete: releaseStyles("opacity", "transform") }
    timeline
      .add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 0)
      .add(all('[data-slot="analytics-chart-change"]'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad" }, 250)
      .add(all('[data-slot="analytics-chart-tab-pill"]'), tabIn, 100)
      .add(all('[data-slot="analytics-chart-tab-label"]'), tabIn, 100)
      .add(all('[data-slot="analytics-chart-tab-thumb"]'), { opacity: { from: 0 }, scale: { from: 0.85 }, duration: 600, ease: "outBack(2)", onComplete: releaseStyles("opacity", "transform") }, 300)
      .add(all('[data-slot="analytics-chart-axis-label"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(BAR_STAGGER), onComplete: releaseStyles("opacity", "transform") }, BARS_AT + 100)
    const glint = all(`${BAR}[data-key="${keys[active] ?? ""}"] [data-slot="analytics-chart-glint"]`)[0]
    if (glint) timeline.add(glint, { translateY: [0, -(PLOT_HEIGHT + GLINT)], duration: 1100, ease: "inOutSine", onComplete: releaseStyles("transform") }, filledAt + FILL * 0.6)
    timeline.call(() => setLit(true), filledAt + FILL + 250)
    return () => {
      if (growing.current === entrance) growing.current = null
      drawAll()
      if (totalEl) totalEl.textContent = latest.current.totalText
    }
  })

  // New heights (another category or new data) morph the bars that stay from where they are on screen; a new period's
  // bars rise from the floor one after another (the highlighted one fills once it is up). A resize redraws them at once
  // unless it comes during a morph. While the entrance runs, it carries on with the new bars.
  const lastLayout = React.useRef({ key: layoutKey, width, bars: new Map(keys.map((key, i) => [key, layout[i]])) })
  useIsomorphicLayoutEffect(() => {
    const before = lastLayout.current
    const target = new Map(keys.map((key, i) => [key, layout[i]]))
    lastLayout.current = { key: layoutKey, width, bars: target }
    if (before.key === layoutKey) return
    // where each bar is on screen: mid-morph, or where the last layout put it
    const from = new Map(before.bars)
    morphed.current?.forEach((bar, key) => from.set(key, bar))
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
        morphed.current = new Map(staying.map((key) => [key, lerpBar(from.get(key) as Bar, target.get(key) as Bar, state.t)]))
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
      // after the bars that leave have mostly sunk
      const delay = 200 + arriving.indexOf(key) * (BAR_STAGGER * 0.7)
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

  // Another highlighted bar drains the blue from the old one and fills the new one from the floor (a quick hover back
  // and forth reverses from where each is). During the entrance the filling moves over to the new bar; a bar still
  // rising fills once it is up.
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
      if (!k || !barEl(k) || (to && tweens.current.has(`rise:${k}`))) continue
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

  // The blue tab slides over to another category (from where it is, if it is still on its way).
  const lastTab = React.useRef(categoryIndex)
  useIsomorphicLayoutEffect(() => {
    const from = lastTab.current
    lastTab.current = categoryIndex
    const thumb = thumbRef.current
    if (reduced || from === categoryIndex || !thumb) return
    const inFlight = Number(utils.get(thumb, "translateX", false)) || 0
    animate(thumb, { translateX: [(from - categoryIndex) * (tabWidth + TAB_GAP) + inFlight, 0], duration: THUMB, ease: "outExpo", onComplete: releaseStyles("transform") })
  }, [categoryIndex, reduced])

  // The tooltip pops in and fades out; moving to another bar slides it over (when it changes sides it pops in again).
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
      translateX: [before.tipLeft - tipLeft + Number(utils.get(tip, "translateX", false)), 0],
      translateY: [before.tipTop - tipTop + Number(utils.get(tip, "translateY", false)), 0],
      duration: 450,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [visible, tipLeft, tipTop, flipped, width, labelsKey, reduced])

  // A new period fades its names in again.
  const lastLabels = React.useRef(labelsKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = labelsKey
    if (reduced || entering() || before === labelsKey) return
    const axisLabels = all('[data-slot="analytics-chart-axis-label"] > span')
    if (axisLabels.length)
      animate(axisLabels, { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(40, { start: 150 }), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [labelsKey, reduced])

  // A selection by click or key sends a glint up the bar.
  const selectedKey = keys[selected] ?? ""
  const lastSelected = React.useRef(selectedKey)
  React.useEffect(() => {
    const before = lastSelected.current
    lastSelected.current = selectedKey
    if (reduced || before === selectedKey || !lit) return
    all(`${BAR}[data-key="${selectedKey}"] [data-slot="analytics-chart-glint"]`).forEach((glint) =>
      animate(glint, { translateY: [0, -(PLOT_HEIGHT + GLINT)], duration: 900, delay: 150, ease: "inOutSine", onComplete: releaseStyles("transform") }),
    )
  }, [selectedKey, reduced, lit])

  // The shine of the lit bar, while the card is on screen: the sparkles twinkle in three groups at their own pace and
  // drift up and back, the four-point stars flare now and then, and every few seconds a glint sweeps up the bar.
  // Everything starts from the Figma frame and goes back to it, so stopping (another bar, off screen, reduced motion)
  // reverts to the still card.
  React.useEffect(() => {
    if (reduced || !lit || !inView || !activeKey) return
    const running = new Set<JSAnimation>()
    const timers = new Set<number>()
    const later = (callback: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id)
        callback()
      }, ms)
      timers.add(id)
    }
    const track = (animation: JSAnimation) => {
      running.add(animation)
      return animation
    }
    later(() => {
      const bar = barEl(activeKey)
      if (!bar) return
      const drifting = bar.querySelectorAll('[data-slot="analytics-chart-sparkles"]')
      if (drifting.length) track(animate(drifting, { translateY: [0, -6], duration: 4600, ease: "inOutSine", loop: true, alternate: true }))
      for (let group = 0; group < TWINKLE_GROUPS; group++) {
        const targets = bar.querySelectorAll(`[data-twinkle="${group}"]`)
        if (targets.length) track(animate(targets, { opacity: [1, 0.15], duration: utils.random(1100, 2100), delay: utils.random(0, 1500), ease: "inOutSine", loop: true, alternate: true }))
      }
      bar.querySelectorAll<SVGPathElement>('[data-slot="analytics-chart-flare"]').forEach((flare) => {
        const flash = () => {
          const animation = track(
            animate(flare, {
              // upright at its brightest
              opacity: [0, 0.85, 0],
              scale: [0.2, 1, 0.2],
              rotate: [-45, 45],
              duration: 1100,
              ease: "inOutSine",
              onComplete: () => {
                running.delete(animation)
                later(flash, utils.random(2600, 6400))
              },
            }),
          )
        }
        later(flash, utils.random(500, 3200))
      })
      const glint = bar.querySelector('[data-slot="analytics-chart-glint"]')
      const sweep = () => {
        if (glint) {
          const animation = track(
            animate(glint, {
              translateY: [0, -(PLOT_HEIGHT + GLINT)],
              duration: 1600,
              ease: "inOutSine",
              onComplete: (self) => {
                running.delete(animation)
                releaseStyles("transform")(self)
              },
            }),
          )
        }
        later(sweep, utils.random(4200, 6800))
      }
      later(sweep, utils.random(1500, 2600))
    }, SHINE_DELAY)
    return () => {
      for (const id of timers) window.clearTimeout(id)
      for (const animation of running) animation.revert()
    }
  }, [activeKey, lit, inView, reduced, layoutKey])

  /** The bars on screen sink into the floor and fade (a copy: React draws the new period's bars already). */
  const sinkBars = () => {
    const live = barsRef.current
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
    sinkBars()
    setPeriod(option.value)
    // the new period highlights its highest bar
    setIndex(
      bestBar(option.bars.map((bar) => bar.values[categoryKey] ?? 0)),
      option.bars,
    )
  }
  const chooseCategory = (i: number) => {
    const next = categories[i]
    if (next && next.value !== categoryKey) setCategory(next.value)
  }
  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const count = categories.length
    const next = { ArrowRight: categoryIndex + 1, ArrowDown: categoryIndex + 1, ArrowLeft: categoryIndex - 1, ArrowUp: categoryIndex - 1, Home: 0, End: count - 1 }[event.key]
    if (next === undefined || !count) return
    event.preventDefault()
    const index = (next + count) % count
    chooseCategory(index)
    root.current?.querySelector<HTMLButtonElement>(`[data-slot="analytics-chart-tab"][data-index="${index}"]`)?.focus()
  }
  const barAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(layout[i].x + layout[i].width / 2 - x) < Math.abs(layout[best].x + layout[best].width / 2 - x)) best = i
    return best
  }
  const hover = (i: number | null) => {
    setHovered(i)
    if (i !== null) setHeld(i)
  }
  const onBarKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const next = { ArrowRight: selected + 1, ArrowDown: selected + 1, ArrowLeft: selected - 1, ArrowUp: selected - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), n - 1)
    hover(null)
    setHeld(index)
    select(index)
    root.current?.querySelector<HTMLButtonElement>(`[data-slot="analytics-chart-bar-button"][data-index="${index}"]`)?.focus()
  }


  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
        <p className="typo-heading-01-semibold -my-0.5 min-w-0 flex-1 truncate py-0.5 text-fg-loud">{title}</p>
        {periods.length > 0 && (
          <ChartMenu>
            <ChartMenuTrigger {...{ asChild: true }}>
              {/* Figma draws this calendar in Icon/Normal (the chevron stays Icon/Soft) */}
              <ChartButton corner="rounded" aria-label={`Period: ${period?.label ?? ""}`} className="group/trigger text-fg-normal [&_svg:first-child]:text-icon-normal">
                <CalendarSolidIcon />
                {period?.label ?? ""}
                <ChevronDownIcon className="transition-transform duration-200 motion-reduce:transition-none group-data-[state=open]/trigger:rotate-180" />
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

      {/* the period's total in the selected category and its change against the period before */}
      <div className="flex flex-col gap-3">
        <p className="typo-label-02-medium -my-0.5 truncate py-0.5 text-fg-soft">{valueLabel}</p>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <p ref={totalRef} data-slot="analytics-chart-total" className="typo-heading-04-semibold hug-w whitespace-nowrap text-fg-loud">
            {totalText}
          </p>
          {change !== undefined && (
            <p data-slot="analytics-chart-change" className="flex items-center gap-1 whitespace-nowrap">
              <span className="sr-only">{down ? "Down" : "Up"}</span>
              <span ref={changeRef} className={cn("typo-label-01-medium hug-w transition-colors duration-300 motion-reduce:transition-none", down ? "text-error-500" : "text-primary-green-500")}>
                {percent(change)}
              </span>
              {period?.comparisonLabel && <span className="typo-label-01-regular hug-w text-fg-soft">{period.comparisonLabel}</span>}
            </p>
          )}
        </div>
      </div>

      {/* Figma "Actions": the categories as Keitoto buttons, the selected one Primary (a blue pill that slides between
          them under the labels), the others Secondary */}
      {categories.length > 0 && (
        <div ref={tabsRef} role="radiogroup" aria-label={`${title}: category`} data-slot="analytics-chart-tabs" className="group/tabs relative isolate flex gap-2.5">
          {categories.map((c, i) => {
            const on = i === categoryIndex
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                data-slot="analytics-chart-tab"
                data-index={i}
                onClick={() => chooseCategory(i)}
                onKeyDown={onTabKeyDown}
                className="group/tab relative flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-full px-3 outline-none select-none"
              >
                {/* Secondary: white, a #ececec ring and a soft drop shadow, 12% black over the white on hover */}
                <span
                  aria-hidden
                  data-slot="analytics-chart-tab-pill"
                  className={cn(
                    "absolute inset-0 rounded-full bg-surface-white shadow-[0_1px_2px_rgb(40_40_40/0.08),0_0_0_1px_#ececec] transition-[background-color,opacity] duration-200 motion-reduce:transition-none",
                    "group-hover/tab:bg-[color-mix(in_srgb,var(--surface-white),#000_12%)]",
                    on && "opacity-0",
                  )}
                />
                <span
                  data-slot="analytics-chart-tab-label"
                  className={cn("typo-label-03-medium relative z-[2] -my-0.5 min-w-0 truncate px-0.5 py-0.5 transition-colors duration-200 motion-reduce:transition-none", on ? "text-fg-white" : "text-fg-normal")}
                >
                  {c.label}
                </span>
              </button>
            )
          })}
          {/* Primary: blue-500 in a ring of itself, a white inner glow, a white inside stroke fading from 16% to 8% and
              a drop shadow; 8% darker on hover; the focus ring of the selected tab. The outer span slides between the
              tabs, the inner one lands on the tab's fractional edges. */}
          <span
            ref={thumbRef}
            aria-hidden
            data-slot="analytics-chart-tab-thumb"
            className="pointer-events-none absolute inset-y-0 z-[1]"
            style={{ left: thumbBox.left, width: thumbBox.width }}
          >
            <span
              className={cn(
                "absolute inset-0 origin-top-left rounded-full bg-primary-blue-500 transition-colors duration-200 motion-reduce:transition-none",
                // Figma paints later effects on top; CSS paints the first shadow on top
                "shadow-[0_3px_6px_rgb(0_0_0/0.2),0_0_0_1px_var(--primary-blue-500),inset_0_0_6px_2px_rgb(255_255_255/0.32)]",
                "group-has-[[aria-checked=true]:hover]/tabs:bg-[color-mix(in_srgb,var(--primary-blue-500),#171717_8%)]",
                "group-has-[:focus-visible]/tabs:ring-2 group-has-[:focus-visible]/tabs:ring-primary-blue-500/40",
              )}
              style={{ transform: thumbBox.transform }}
            >
              <span className="absolute inset-0 rounded-[inherit] border border-transparent [background:linear-gradient(rgb(255_255_255/0.16),rgb(255_255_255/0.08))_border-box] [mask:linear-gradient(#000_0_0)_padding-box_exclude,linear-gradient(#000_0_0)]" />
            </span>
          </span>
        </div>
      )}

      {/* Figma "Chart Area": the bars and, 8px under them, their names */}
      <div className="flex flex-col gap-2">
        <div
          ref={plotRef}
          data-slot="analytics-chart-plot"
          className="relative touch-pan-y"
          style={{ height: PLOT_HEIGHT }}
          onPointerMove={(event) => hover(barAt(event))}
          onPointerLeave={() => hover(null)}
          onPointerUp={(event) => {
            if (event.button === 0) select(barAt(event))
          }}
        >
          <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
            <defs>
              <path id={`${ids}-stripes`} d={STRIPE_PATH} />
              {/* the inside strokes, down each bar's own box: white 24% fading out on grey, 16% to 8% on blue */}
              <linearGradient id={`${ids}-grey-stroke`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity={0.24} />
                <stop offset="1" stopColor="#fff" stopOpacity={0} />
              </linearGradient>
              <linearGradient id={`${ids}-lit-stroke`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity={0.16} />
                <stop offset="1" stopColor="#fff" stopOpacity={0.08} />
              </linearGradient>
              <linearGradient id={`${ids}-glint`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity={0} />
                <stop offset="0.5" stopColor="#fff" stopOpacity={0.26} />
                <stop offset="1" stopColor="#fff" stopOpacity={0} />
              </linearGradient>
            </defs>
            {/* a period's bars sinking while the next one's rise */}
            <g ref={ghostsRef} />
            <g ref={barsRef}>
              {layout.map((bar, i) => (
                <AnalyticsBarShape key={keys[i]} ids={ids} barId={`${ids}-${keys[i]}`} barKey={keys[i]} index={i} attributes={shapeAttributes(bar, 1, i === active ? 1 : 0)} />
              ))}
            </g>
          </svg>

          <div role="group" aria-label={`${title}: ${category?.label ?? ""}, ${period?.label ?? ""}`}>
            {layout.map((bar, i) => {
              // each bar's button reaches halfway to its neighbours
              const before = i > 0 ? (layout[i - 1].x + layout[i - 1].width + bar.x) / 2 : 0
              const after = i < n - 1 ? (bar.x + bar.width + layout[i + 1].x) / 2 : width
              return (
                <button
                  key={keys[i]}
                  type="button"
                  data-slot="analytics-chart-bar-button"
                  data-index={i}
                  aria-label={`${barTitle(bars[i])}: ${money(values[i] ?? 0)}`}
                  aria-pressed={i === selected}
                  tabIndex={i === selected ? 0 : -1}
                  onClick={(event) => {
                    // pointers select on pointer up (where a touch drag ends); this is Enter and Space
                    if (event.detail === 0) select(i)
                  }}
                  onKeyDown={onBarKeyDown}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(":focus-visible")) {
                      setHeld(i)
                      setFocused(true)
                    }
                  }}
                  onBlur={() => setFocused(false)}
                  className="absolute inset-y-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-blue-500/40"
                  style={{ left: before, width: after - before }}
                />
              )
            })}
          </div>

          {tooltip && (
            <div
              ref={tipRef}
              aria-hidden
              data-slot="analytics-chart-tooltip"
              className={cn(
                "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap",
                // Figma paints later effects on top; CSS paints the first shadow on top
                "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                !visible && "opacity-0",
              )}
              style={{ left: tipLeft, top: tipTop }}
            >
              <ChartTooltipLines label={tooltip.date} value={tooltip.value} valueRef={tipValueRef} />
            </div>
          )}
          {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
          {tooltip && (
            <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
              <ChartTooltipLines label={tooltip.date} value={tooltip.value} />
            </span>
          )}
        </div>

        {/* Figma "X Axis Labels": each name centred under its bar, the highlighted one Label/02 Semibold in blue */}
        <div aria-hidden className="relative h-3.5 overflow-x-clip">
          {layout.map((bar, i) => (
            <span key={keys[i]} data-slot="analytics-chart-axis-label" className="absolute top-0" style={{ left: bar.x + bar.width / 2 }}>
              <span
                className={cn(
                  "block -translate-x-1/2 whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none",
                  i === active ? "typo-label-02-semibold text-primary-blue-500" : "typo-label-02-regular text-fg-soft",
                )}
              >
                {bars[i].label}
              </span>
            </span>
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

export {
  AnalyticsChart,
  sampleAnalyticsCategories,
  sampleAnalyticsPeriods,
  type AnalyticsBar,
  type AnalyticsCategory,
  type AnalyticsChartProps,
  type AnalyticsPeriod,
}
