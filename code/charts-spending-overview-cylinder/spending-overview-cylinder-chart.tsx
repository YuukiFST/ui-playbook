"use client"

import { animate, stagger, utils, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { CarIcon, CreditCardIcon, DotsHorizontalIcon, FoodIcon, HomeIcon, ShoppingBagIcon, WalletIcon, WalletSolidIcon } from "@/components/ui/chart-icons"
import { ChartSegmentedControl } from "@/components/ui/chart-segmented-control"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useInView, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCurrency, formatDay, formatTime } from "@/lib/chart-format"
import { figmaGradientTransform } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type SpendingOverviewCylinderTone = "blue" | "orange" | "green" | "purple" | "yellow"

type SpendingOverviewCylinderTransaction = {
  id: string
  name: string
  /** When it happened, as an ISO date-time read in UTC ("2026-06-17T12:24:00Z"): the row shows its date and time. */
  time: string
  amount: number
  /** A glyph for the round tile, drawn at 20px (chart-icons' WalletSolidIcon, CarIcon, ShoppingBagIcon…). */
  icon?: React.ReactNode
  tone?: SpendingOverviewCylinderTone
}

type SpendingOverviewCylinderBucket = {
  /** Under the cylinder ("Wed"). */
  label: string
  /** In the tooltip and for screen readers ("Wed, Jun 17"); the label when omitted. */
  name?: string
  /** What was spent: how full the cylinder is. */
  value: number
  /** Listed under the chart while the bucket is highlighted, in this order. */
  transactions?: SpendingOverviewCylinderTransaction[]
}

/** One segment of the Week / Month / Year control and the cylinders it shows. */
type SpendingOverviewCylinderPeriod = {
  value: string
  label: string
  buckets: SpendingOverviewCylinderBucket[]
  /** The bucket highlighted when the period is first shown; the one with the most spending by default. */
  defaultIndex?: number
}

type SpendingOverviewCylinderChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title. */
  description?: string
  /** The amount in the green pill. */
  balance?: number
  balanceLabel?: string
  periods?: SpendingOverviewCylinderPeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The highlighted bucket (an index into the period's buckets). Uncontrolled, each period keeps its own. */
  index?: number
  /** The bucket highlighted first in the first period shown; the period's `defaultIndex` (or its highest) otherwise. */
  defaultIndex?: number
  onIndexChange?: (index: number, bucket: SpendingOverviewCylinderBucket) => void
  /** The amount of a full glass. By default the period's highest bucket fills 69% of it, as Figma's Wednesday does. */
  max?: number
  /** How many transactions the list shows; it keeps that many rows' height so the card doesn't jump. */
  rows?: number
  /** Text for a transaction's date ("June 17, 2026") and time ("12:24 PM"); `time` is its ISO date-time. */
  formatDate?: (time: string, context: "date" | "time") => string
  /** Called by the ⋯ button. */
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

/** A cylinder: its left edge, its width and how full it is (0–1 of the glass). */
type Cylinder = { x: number; w: number; level: number }

// Figma geometry ("Spending Overview Cylinder Chart" 1473:80298): a 720 × 320 plot of 84px glasses
const PLOT_WIDTH = 720
const PLOT_HEIGHT = 320
const INSET = 12 // the cylinders run from 12px in on the left to 12px in on the right…
const WIDTH = 84 // …84px wide and 18px apart; more buckets than fit get narrower cylinders in the same proportions
const GAP = 18
const RIM = 27.614 // the top of the glass (its lid's top edge)
const LID_RY = 8 // the lid: an 84 × 16 ellipse
const SURFACE_RY = 10 // the liquid's surface: an 84 × 20 ring…
const HOLE_RX = 35.988 // …around an ellipse that shows the back of the liquid (the ring is 6px wide at the sides, 3.25px at the front)
const HOLE_RY = 6.754
const BACK_DROP = 0.509 // the back of the liquid: an upper half-ellipse whose ends are 0.5px under the ring's centre line
const BACK_RY = 9.009
const FRONT_RY = 9.5 // the front face starts 1px above the ring's centre line at the sides and dips under the ring in the middle
const BOTTOM_RY = 10.86 // the cylinder's bottom, as round as the glass's
const PEAK = 0.68783 // the highest bucket fills this share of the glass by default (Figma's Wednesday)
const BAND = 8 // the highlight band reaches 8px past its cylinder on each side (100px around 84)
const TIP_GAP = 10 // the tooltip ends 10px above the liquid
const TIP_PADDING_X = 24 // its 8px left and 16px right padding
const TIP_PADDING_Y = 16 // and its 8px top and bottom padding
const ROW_HEIGHT = 72
const ROW_GAP = 12
// The sparkle field (Figma "stars", 135.96 × 96.95) is laid over the lit liquid from 10px under its surface, a copy
// every 92.05px down, its 64th pixel on the cylinder's centre line.
const FIELD_HEIGHT = 96.95
const FIELD_STEP = 92.05
const FIELD_DROP = 10
const FIELD_CENTER = 64
// Figma's glow (52 × 154 on the 199px liquid, 4px right of centre and 5px below the middle): it grows with the liquid
const GLOW_RX = 26
const GLOW_X = 46
const GLOW_RY = 77 / 199
const GLOW_Y = 104 / 199
const GLASSES_AT = 0
const FILL_AT = 200
const STAGGER = 70
const FILL = 1300
const FADE = 320
const MORPH = 800
const SHINE_DELAY = 750
const TWINKLE_GROUPS = 3
const RING = "focus-visible:ring-primary-blue-500/40" // the card's focus rings are blue
const CYLINDER = '[data-slot="spending-overview-cylinder-chart-cylinder"]'

/** A Figma gradient moved from the box it was drawn on to another box over the same pixels (both in the same units). */
function rebaseGradient([[a, b, c], [d, e, f]]: number[][], from: { x: number; y: number; w: number; h: number }, to: { x: number; y: number; w: number; h: number }) {
  const ku = to.w / from.w
  const ou = (to.x - from.x) / from.w
  const kv = to.h / from.h
  const ov = (to.y - from.y) / from.h
  return [
    [a * ku, b * kv, a * ou + b * ov + c],
    [d * ku, e * kv, d * ou + e * ov + f],
  ]
}
// The lit liquid (Figma "Area Fill"): purple-300 at the top left through blue-200 to blue-400 at the bottom right, on
// the front face, on its 12% plus-lighter copy and on the glow. The back of the surface uses the same gradient on a box
// 185px tall; it is drawn here as just its top, so the gradient is moved onto that smaller box.
const LIT = [
  [0.3903021216392517, 1.0666667222976685, -0.26150012016296387],
  [-0.647552490234375, -3.1684916024232734e-8, 0.8232492804527283],
]
const LIT_FILL = figmaGradientTransform(LIT)
const LIT_BACK = figmaGradientTransform(rebaseGradient(LIT, { x: 0.2354, y: -9.001, w: 83.5928, h: 185.2513 }, { x: 0, y: BACK_DROP - BACK_RY, w: WIDTH, h: 12 - BACK_DROP + BACK_RY }))
// The grey liquid's front: Background/Soft at the top left to Background/Subdued at the bottom right
const GREY_FILL = figmaGradientTransform([
  [0.5212669968605042, 0.5598652958869934, -0.0216623917222023],
  [-0.5598652958869934, 0.6547471880912781, 0.47466644644737244],
])

type Sparkle = [kind: "dot" | "star" | "triangle", x: number, y: number, w: number, h: number, dim?: 1]

// Figma "stars": the dots, four-point stars and triangles of the field that can show in an 84px cylinder (with a few
// pixels' margin for the blurred copies), by their boxes in the field (every one is turned 180°, so the triangles point
// down); `dim` ones are at 10% in the lower copies.
const SPARKLES: Sparkle[] = [
  ["dot", 73.741, 32.415, 1.132, 0.953],
  ["dot", 91.649, 13.333, 1.132, 0.953],
  ["dot", 68.23, 65.142, 1.697, 1.429],
  ["dot", 62.723, 7.235, 1.697, 1.429],
  ["dot", 16.229, 78.724, 1.697, 1.429, 1],
  ["dot", 35.305, 65.12, 1.697, 1.429, 1],
  ["dot", 16.121, 31.88, 1.697, 1.429, 1],
  ["dot", 32.427, 4.718, 1.697, 1.429],
  ["dot", 96.111, 79.346, 0.566, 0.476],
  ["dot", 57.24, 39.5, 0.566, 0.476],
  ["dot", 38.444, 74.967, 0.566, 0.476, 1],
  ["dot", 46.197, 12.27, 0.566, 0.476],
  ["dot", 38.129, 50.375, 0.566, 0.476, 1],
  ["dot", 88.87, 96.473, 0.566, 0.476],
  ["dot", 86.252, 33.803, 0.566, 0.476],
  ["dot", 20.605, 59.213, 0.566, 0.476, 1],
  ["dot", 111.59, 2.335, 0.566, 0.476],
  ["dot", 85.632, 61.76, 0.566, 0.476],
  ["dot", 25.284, 16.506, 0.566, 0.476],
  ["dot", 85.611, 29.135, 0.566, 0.476],
  ["dot", 94.166, 32.004, 0.566, 0.476],
  ["dot", 59.43, 65.143, 0.566, 0.476],
  ["dot", 72.858, 14.127, 0.566, 0.476],
  ["dot", 65.474, 55.071, 0.566, 0.476],
  ["triangle", 70.984, 47.52, 1.132, 0.953],
  ["dot", 35.081, 33.014, 0.566, 0.476],
  ["star", 109.751, 14.6, 1.132, 0.953],
  ["star", 66.911, 34.872, 1.132, 0.953],
  ["star", 93.91, 0, 1.132, 0.953],
  ["star", 86.08, 68.93, 1.132, 0.953],
  ["star", 37.779, 22.118, 1.132, 0.953],
]

// Bottom to top, as in Figma: the lower copies blurred (20%, `dim` dots at 10%) and sharp (40% of dots at 50%), then
// the top copy blurred (50%) and sharp (30%). The whole field is added to the liquid with plus-lighter.
const SPARKLE_LAYERS = [
  { top: false, blur: true, opacity: 0.2, fill: 1 },
  { top: false, blur: false, opacity: 0.4, fill: 0.5 },
  { top: true, blur: true, opacity: 0.5, fill: 1 },
  { top: true, blur: false, opacity: 0.3, fill: 1 },
]

/** A Figma four-point star (inner radius 30%) or a triangle (upside down) in its box. */
function sparklePath([kind, x, y, w, h]: Sparkle) {
  const r = (n: number) => Math.round(n * 1000) / 1000
  if (kind === "triangle") return `M${r(x + w / 2)} ${r(y + h)}L${r(x)} ${r(y)}L${r(x + w)} ${r(y)}Z`
  const cx = x + w / 2
  const cy = y + h / 2
  const ix = (w / 2) * 0.3 * Math.SQRT1_2
  const iy = (h / 2) * 0.3 * Math.SQRT1_2
  return `M${r(cx)} ${r(y)}L${r(cx + ix)} ${r(cy - iy)}L${r(x + w)} ${r(cy)}L${r(cx + ix)} ${r(cy + iy)}L${r(cx)} ${r(y + h)}L${r(cx - ix)} ${r(cy + iy)}L${r(x)} ${r(cy)}L${r(cx - ix)} ${r(cy - iy)}Z`
}

const tiles: Record<SpendingOverviewCylinderTone, string> = {
  blue: "bg-primary-blue-50 text-primary-blue-500 shadow-[0_0_0_1px_var(--primary-blue-100)]",
  orange: "bg-primary-orange-50 text-primary-orange-500 shadow-[0_0_0_1px_var(--primary-orange-100)]",
  green: "bg-primary-green-50 text-primary-green-500 shadow-[0_0_0_1px_var(--primary-green-100)]",
  purple: "bg-primary-purple-50 text-primary-purple-500 shadow-[0_0_0_1px_var(--primary-purple-100)]",
  yellow: "bg-primary-yellow-50 text-primary-yellow-500 shadow-[0_0_0_1px_var(--primary-yellow-100)]",
}

type Kind = "income" | "transport" | "groceries" | "food" | "home" | "shopping" | "card"
const kinds: Record<Kind, { icon: React.ReactNode; tone: SpendingOverviewCylinderTone }> = {
  income: { icon: <WalletSolidIcon />, tone: "blue" },
  transport: { icon: <CarIcon />, tone: "orange" },
  groceries: { icon: <ShoppingBagIcon />, tone: "green" },
  food: { icon: <FoodIcon />, tone: "yellow" },
  home: { icon: <HomeIcon />, tone: "purple" },
  shopping: { icon: <ShoppingBagIcon />, tone: "purple" },
  card: { icon: <CreditCardIcon />, tone: "blue" },
}
const tx = (id: string, name: string, time: string, amount: number, kind: Kind): SpendingOverviewCylinderTransaction => ({ id, name, time: `${time}:00Z`, amount, ...kinds[kind] })

// The Figma card: the week of 14 to 20 June 2026 with Wednesday highlighted. Each day's spending fills its cylinder as
// high as Figma draws it (Wednesday, the highest, is its fuel and groceries: $388.56; the others follow its scale to
// within 0.05px), and is what its transactions spend. Wednesday's transactions are Figma's three.
const sampleWeek: SpendingOverviewCylinderBucket[] = [
  {
    label: "Sun",
    name: "Sun, Jun 14",
    value: 112.61,
    transactions: [
      tx("jun14-brunch", "Brunch", "2026-06-14T11:20", 34.2, "food"),
      tx("jun14-groceries", "Groceries", "2026-06-14T16:45", 58.91, "groceries"),
      tx("jun14-parking", "Parking", "2026-06-14T19:10", 19.5, "transport"),
    ],
  },
  {
    label: "Mon",
    name: "Mon, Jun 15",
    value: 230.33,
    transactions: [
      tx("jun15-electricity", "Electricity", "2026-06-15T08:30", 96.4, "home"),
      tx("jun15-coffee", "Coffee", "2026-06-15T09:05", 12.45, "food"),
      tx("jun15-groceries", "Groceries", "2026-06-15T18:15", 121.48, "groceries"),
    ],
  },
  {
    label: "Tue",
    name: "Tue, Jun 16",
    value: 172.5,
    transactions: [
      tx("jun16-fuel", "Fuel", "2026-06-16T07:40", 58.2, "transport"),
      tx("jun16-phone", "Phone Plan", "2026-06-16T10:00", 90.5, "card"),
      tx("jun16-lunch", "Lunch", "2026-06-16T12:35", 23.8, "food"),
    ],
  },
  {
    label: "Wed",
    name: "Wed, Jun 17",
    value: 388.56,
    transactions: [
      tx("jun17-salary", "Salary Deposit", "2026-06-17T09:24", 2764, "income"),
      tx("jun17-fuel", "Fuel", "2026-06-17T12:24", 67.93, "transport"),
      tx("jun17-groceries", "Groceries", "2026-06-17T10:05", 320.63, "groceries"),
    ],
  },
  {
    label: "Thu",
    name: "Thu, Jun 18",
    value: 112.53,
    transactions: [
      tx("jun18-coffee", "Coffee", "2026-06-18T08:50", 6.4, "food"),
      tx("jun18-pharmacy", "Pharmacy", "2026-06-18T13:30", 61.13, "shopping"),
      tx("jun18-taxi", "Taxi", "2026-06-18T18:20", 45, "transport"),
    ],
  },
  {
    label: "Fri",
    name: "Fri, Jun 19",
    value: 172.58,
    transactions: [
      tx("jun19-groceries", "Groceries", "2026-06-19T17:30", 64.33, "groceries"),
      tx("jun19-parking", "Parking", "2026-06-19T19:45", 21.5, "transport"),
      tx("jun19-dinner", "Dinner", "2026-06-19T20:15", 86.75, "food"),
    ],
  },
  {
    label: "Sat",
    name: "Sat, Jun 20",
    value: 230.25,
    transactions: [
      tx("jun20-brunch", "Brunch", "2026-06-20T11:00", 45.35, "food"),
      tx("jun20-clothing", "Clothing", "2026-06-20T14:10", 148.9, "shopping"),
      tx("jun20-cinema", "Cinema", "2026-06-20T19:30", 36, "card"),
    ],
  },
]

// The four weeks up to Figma's (week 4 adds up its days), each with its three largest expenses.
const sampleMonth: SpendingOverviewCylinderBucket[] = [
  {
    label: "Week 1",
    name: "May 24 – 30",
    value: 1284.7,
    transactions: [
      tx("may25-service", "Car Service", "2026-05-25T10:30", 214.6, "transport"),
      tx("may27-groceries", "Groceries", "2026-05-27T18:05", 186.35, "groceries"),
      tx("may29-dinner", "Dinner", "2026-05-29T20:40", 92.4, "food"),
    ],
  },
  {
    label: "Week 2",
    name: "May 31 – Jun 6",
    value: 2961.85,
    transactions: [
      tx("jun01-rent", "Rent", "2026-06-01T09:00", 1850, "home"),
      tx("jun03-groceries", "Groceries", "2026-06-03T17:50", 205.1, "groceries"),
      tx("jun05-fuel", "Fuel", "2026-06-05T08:15", 71.25, "transport"),
    ],
  },
  {
    label: "Week 3",
    name: "Jun 7 – 13",
    value: 1108.42,
    transactions: [
      tx("jun08-insurance", "Car Insurance", "2026-06-08T09:30", 142, "card"),
      tx("jun10-groceries", "Groceries", "2026-06-10T18:20", 163.79, "groceries"),
      tx("jun12-lunch", "Lunch", "2026-06-12T12:45", 28.6, "food"),
    ],
  },
  {
    label: "Week 4",
    name: "Jun 14 – 20",
    value: 1419.36,
    transactions: [
      tx("jun17-groceries", "Groceries", "2026-06-17T10:05", 320.63, "groceries"),
      tx("jun20-clothing", "Clothing", "2026-06-20T14:10", 148.9, "shopping"),
      tx("jun15-groceries", "Groceries", "2026-06-15T18:15", 121.48, "groceries"),
    ],
  },
]

// The twelve months up to June 2026 (so far), each with its rent, its biggest grocery run and one more large expense.
const YEAR: [label: string, month: string, value: number, groceries: number, extra: [name: string, amount: number, day: string, kind: Kind]][] = [
  ["Jul", "2025-07", 5840.25, 486.1, ["Car Insurance", 642, "08", "card"]],
  ["Aug", "2025-08", 6212.4, 512.35, ["Summer Trip", 864.5, "14", "transport"]],
  ["Sep", "2025-09", 5398.9, 455.8, ["School Supplies", 236.4, "02", "shopping"]],
  ["Oct", "2025-10", 5975.6, 498.65, ["Car Service", 418.2, "21", "transport"]],
  ["Nov", "2025-11", 6830.15, 541.2, ["Black Friday", 734.9, "28", "shopping"]],
  ["Dec", "2025-12", 7412.8, 618.45, ["Holiday Gifts", 912.6, "19", "shopping"]],
  ["Jan", "2026-01", 5186.35, 472.3, ["Heating", 268.75, "11", "home"]],
  ["Feb", "2026-02", 5524.1, 463.9, ["Anniversary Dinner", 164.3, "14", "food"]],
  ["Mar", "2026-03", 5908.75, 507.15, ["Spring Wardrobe", 386.2, "22", "shopping"]],
  ["Apr", "2026-04", 6154.3, 525.4, ["Dentist", 240, "09", "card"]],
  ["May", "2026-05", 6488.9, 549.85, ["Weekend Away", 528.8, "16", "transport"]],
  ["Jun", "2026-06", 5489.63, 320.63, ["Car Insurance", 142, "08", "card"]],
]
const sampleYear: SpendingOverviewCylinderBucket[] = YEAR.map(([label, month, value, groceries, [extra, amount, day, kind]]) => ({
  label,
  name: formatDay(`${month}-01`, { month: "long", year: "numeric" }),
  value,
  transactions: [
    tx(`${month}-rent`, "Rent", `${month}-01T09:00`, 1850, "home"),
    tx(`${month}-groceries`, "Groceries", month === "2026-06" ? "2026-06-17T10:05" : `${month}-12T17:40`, groceries, "groceries"),
    tx(`${month}-extra`, extra, `${month}-${day}T13:15`, amount, kind),
  ],
}))

const sampleSpendingOverviewCylinderPeriods: SpendingOverviewCylinderPeriod[] = [
  { value: "week", label: "Week", buckets: sampleWeek },
  { value: "month", label: "Month", buckets: sampleMonth },
  { value: "year", label: "Year", buckets: sampleYear },
]

const NONE: SpendingOverviewCylinderBucket[] = []
const f3 = (n: number) => Math.round(n * 1000) / 1000
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpCylinder = (a: Cylinder, b: Cylinder, t: number): Cylinder => ({ x: lerp(a.x, b.x, t), w: lerp(a.w, b.w, t), level: lerp(a.level, b.level, t) })
const highestIndex = (values: number[]) => values.reduce((best, value, i) => (value > values[best] ? i : best), 0)

/**
 * Where the cylinders sit at a plot width: spread from 12px in on the left to 12px in on the right, 84px wide while
 * there is room for Figma's 18px gaps (narrower in the same proportions when there isn't). A full glass holds `max`,
 * by default the highest value over Figma's share.
 */
function layoutCylinders(values: number[], width: number, max?: number): Cylinder[] {
  const n = values.length
  const inner = Math.max(0, width - 2 * INSET)
  const w = n ? Math.max(1, Math.min(WIDTH, inner / (n + ((n - 1) * GAP) / WIDTH))) : WIDTH
  const spacing = n > 1 ? (inner - w) / (n - 1) : 0
  const highest = Math.max(0, ...values)
  const full = max !== undefined && max > 0 ? max : highest > 0 ? highest / PEAK : 1
  return values.map((value, i) => ({ x: n > 1 ? INSET + i * spacing : (width - w) / 2, w, level: Math.min(1, Math.max(0, value / full)) }))
}

/** A cylinder's lines: the lid's and the bottom's centre lines, the liquid's surface and the ellipses' scale. */
function geometry({ x, w, level }: Cylinder) {
  const s = w / WIDTH
  const lid = RIM + LID_RY * s
  const floor = PLOT_HEIGHT - BOTTOM_RY * s
  return { s, rx: w / 2, cx: x + w / 2, right: x + w, lid, floor, surface: floor - level * (floor - lid) }
}

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${f3(cx - rx)} ${f3(cy)} A ${f3(rx)} ${f3(ry)} 0 1 0 ${f3(cx + rx)} ${f3(cy)} A ${f3(rx)} ${f3(ry)} 0 1 0 ${f3(cx - rx)} ${f3(cy)} Z`

/** Every shape of a cylinder (SVG path data), and where its sparkle field's copies go. */
function cylinderShapes(cylinder: Cylinder) {
  const { x } = cylinder
  const { s, rx, cx, right, lid, floor, surface: y } = geometry(cylinder)
  const lidRy = LID_RY * s
  const liquid = PLOT_HEIGHT - y
  const glowRy = GLOW_RY * liquid
  return {
    // the empty glass: from the lid's front edge to under the liquid's surface (the ring and the front face cover the rest)
    glass: `M ${f3(x)} ${f3(lid)} A ${f3(rx)} ${f3(lidRy)} 0 0 0 ${f3(right)} ${f3(lid)} V ${f3(Math.max(y + 2 * s, lid + lidRy))} H ${f3(x)} Z`,
    // its 1px inside stroke down the sides
    sides: `M ${f3(x + 0.5)} ${f3(lid)} V ${f3(y)} M ${f3(right - 0.5)} ${f3(lid)} V ${f3(y)}`,
    // the lid: filled and stroked on the stroke's centre line, so its outer edge is drawn once (a fill under a stroke with
    // the same edge anti-aliases it twice)
    lid: ellipse(cx, lid, Math.max(0, rx - 0.5), Math.max(0, lidRy - 0.5)),
    back: `M ${f3(x)} ${f3(y + BACK_DROP * s)} A ${f3(rx)} ${f3(BACK_RY * s)} 0 0 1 ${f3(right)} ${f3(y + BACK_DROP * s)} V ${f3(y + 12 * s)} H ${f3(x)} Z`,
    front: `M ${f3(x)} ${f3(y - s)} A ${f3(rx)} ${f3((FRONT_RY + 1) * s)} 0 0 0 ${f3(right)} ${f3(y - s)} V ${f3(floor)} A ${f3(rx)} ${f3(BOTTOM_RY * s)} 0 0 1 ${f3(x)} ${f3(floor)} Z`,
    ring: ellipse(cx, y, rx, SURFACE_RY * s) + ellipse(cx, y, HOLE_RX * s, HOLE_RY * s),
    // the lit ring's 0.5px inside stroke: 2px rings along both edges under the white, which starts 0.5px in (filled
    // shapes, as Chrome draws strokes under 1px as shifted hairlines; each edge is anti-aliased once, over the stroke)
    ringEdge:
      ellipse(cx, y, rx, SURFACE_RY * s) +
      ellipse(cx, y, rx - 2, SURFACE_RY * s - 2) +
      ellipse(cx, y, HOLE_RX * s + 2, HOLE_RY * s + 2) +
      ellipse(cx, y, HOLE_RX * s, HOLE_RY * s),
    ringInner: ellipse(cx, y, rx - 0.5, SURFACE_RY * s - 0.5) + ellipse(cx, y, HOLE_RX * s + 0.5, HOLE_RY * s + 0.5),
    glow: ellipse(x + GLOW_X * s, y + GLOW_Y * liquid, GLOW_RX * s, Math.max(0.01, glowRy)),
    field: (copy: number) => `translate(${f3(cx - FIELD_CENTER)} ${f3(y + FIELD_DROP + copy * FIELD_STEP)})`,
  }
}
type CylinderShapes = ReturnType<typeof cylinderShapes>

/** How many copies of the sparkle field it takes to fill a liquid down to the plot's bottom (Figma's two at Wednesday). */
function fieldCopies(cylinder: Cylinder) {
  const { surface } = geometry(cylinder)
  return Math.max(1, Math.ceil((PLOT_HEIGHT - surface - FIELD_DROP - FIELD_HEIGHT) / FIELD_STEP - 1e-6) + 1)
}

/** Sets every shape of a drawn cylinder to `cylinder` (React renders the same shapes; this draws the in-between frames). */
function drawCylinder(el: Element | undefined, cylinder: Cylinder | undefined) {
  if (!el || !cylinder) return
  const shapes = cylinderShapes(cylinder)
  el.querySelectorAll("[data-shape]").forEach((node) => {
    const shape = node.getAttribute("data-shape") ?? ""
    if (shape === "field") node.setAttribute("transform", shapes.field(Number(node.getAttribute("data-copy"))))
    else if (shape in shapes) node.setAttribute("d", shapes[shape as Exclude<keyof CylinderShapes, "field">])
  })
}

/** Sets how lit a cylinder is (0 grey, 1 lit) as inline opacities over React's; `null` hands it back to React. */
function setLight(el: Element | undefined, light: number | null) {
  el?.querySelectorAll<SVGGElement>("[data-tone]").forEach((node) => {
    if (light === null) node.style.removeProperty("opacity")
    else node.style.opacity = String(node.dataset.tone === "lit" ? light : 1 - light)
  })
}

/** The lit liquid's sparkles: the field's copies down the liquid, four layers each, in three twinkle groups. */
function Sparkles({ cylinder, ids, clip }: { cylinder: Cylinder; ids: string; clip: string }) {
  const shapes = cylinderShapes(cylinder)
  const copies = fieldCopies(cylinder)
  // Figma's order: the lower copies first, the top one last
  const order = Array.from({ length: copies }, (_, k) => copies - 1 - k)
  return (
    <g clipPath={clip} className="mix-blend-plus-lighter" data-slot="spending-overview-cylinder-chart-sparkles">
      {order.map((copy) =>
        SPARKLE_LAYERS.filter((layer) => layer.top === (copy === 0)).map((layer, l) => (
          <g key={`${copy}-${l}`} data-shape="field" data-copy={copy} transform={shapes.field(copy)}>
            <g opacity={layer.opacity} filter={layer.blur ? `url(#${ids}-sparkle-blur)` : undefined}>
              <g data-slot="spending-overview-cylinder-chart-drift" className="fill-surface-white" fillOpacity={layer.fill}>
                {Array.from({ length: TWINKLE_GROUPS }, (_, group) => (
                  <g key={group} data-twinkle={group}>
                    {SPARKLES.map((sparkle, i) => {
                      if (i % TWINKLE_GROUPS !== group) return null
                      const opacity = copy > 0 && sparkle[5] ? 0.1 : undefined
                      const [kind, x, y, w, h] = sparkle
                      return kind === "dot" ? (
                        <ellipse key={i} cx={f3(x + w / 2)} cy={f3(y + h / 2)} rx={f3(w / 2)} ry={f3(h / 2)} opacity={opacity} />
                      ) : (
                        <path key={i} d={sparklePath(sparkle)} opacity={opacity} />
                      )
                    })}
                  </g>
                ))}
              </g>
            </g>
          </g>
        )),
      )}
    </g>
  )
}

/** A transaction under the chart: its tile, name, date and time, and its amount (which counts when the row changes). */
function TransactionRow({
  transaction,
  money,
  dateText,
}: {
  transaction: SpendingOverviewCylinderTransaction
  money: (value: number) => string
  dateText: (time: string, context: "date" | "time") => string
}) {
  const amountRef = React.useRef<HTMLParagraphElement>(null)
  useCountUp(amountRef, transaction.amount, money, { duration: 500 })
  const date = dateText(transaction.time, "date")
  const time = dateText(transaction.time, "time")
  return (
    // Figma "Header Cell": Background/Disable with a 1px Border/Soft stroke inside the 72px row (12 + 1 and 15 + 1)
    <div
      role="listitem"
      data-slot="spending-overview-cylinder-chart-transaction"
      className="flex items-center justify-between gap-4 rounded-2xl border border-border-soft bg-surface-disable px-3 py-[15px]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5", tiles[transaction.tone ?? "blue"])}>
          {transaction.icon}
        </span>
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-label-02-medium -my-0.5 max-w-full truncate py-0.5 text-fg-loud">{transaction.name}</p>
          <p className="flex items-center gap-1.5 typo-label-01-regular whitespace-nowrap text-fg-soft">
            <span className="hug-w">{date}</span>
            {time && (
              <>
                <span aria-hidden className="size-[3px] shrink-0 rounded-[50%] bg-surface-subdued" />
                <span className="hug-w">{time}</span>
              </>
            )}
          </p>
        </div>
      </div>
      <p ref={amountRef} data-slot="spending-overview-cylinder-chart-amount" className="typo-label-04-medium hug-w shrink-0 whitespace-nowrap text-fg-loud">
        {money(transaction.amount)}
      </p>
    </div>
  )
}

/**
 * "Spending Overview Cylinder Chart" from the Keitoto library: the balance in a green pill, a Week / Month / Year
 * switch, the spending of each day (week, month) as liquid in a glass cylinder, and the highlighted day's transactions
 * under the chart. The highlighted cylinder (Wednesday in Figma, the highest by default) glows: a pale band behind it,
 * a clear glass and a purple-to-blue liquid with a soft light and sparkles; the others stay grey. Hover, tap or the
 * arrow keys pick a day: the light moves over, a tooltip gives its spending and the list follows. Animated with
 * anime.js: the glasses rise in, the liquids pour in one after another and the highlighted one lights up while the
 * balance counts and the rows rise; another day cross-fades the light, slides the band and the tooltip and counts the
 * amounts; another period pours every cylinder to its new level (and moves them to their new places); the lit
 * liquid's sparkles twinkle and drift and its light breathes.
 */
function SpendingOverviewCylinderChart({
  title = "Spending Overview",
  description = "Track your spending pattern and stay in control",
  balance = 2653.87,
  balanceLabel = "Balance",
  periods = sampleSpendingOverviewCylinderPeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  index: indexProp,
  defaultIndex,
  onIndexChange,
  max,
  rows = 3,
  formatDate,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: SpendingOverviewCylinderChartProps) {
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod ?? periods[0]?.value ?? "", onChange: onPeriodChange })
  const period = periods.find((p) => p.value === periodValue) ?? periods[0]
  const buckets = period?.buckets ?? NONE
  const n = buckets.length
  // every period's cylinders are drawn in the same slots, so another period morphs them (the spare ones stay empty)
  const slots = Math.max(1, ...periods.map((p) => p.buckets.length))
  const [picked, setPicked] = React.useState<Record<string, number>>(() => (defaultIndex !== undefined && period ? { [period.value]: defaultIndex } : {}))
  const fallback = period?.defaultIndex ?? highestIndex(buckets.map((b) => b.value))
  const selected = n ? Math.min(Math.max(Math.round(indexProp ?? picked[period?.value ?? ""] ?? fallback), 0), n - 1) : -1
  const [hovered, setHovered] = React.useState<number | null>(null)
  const [keyed, setKeyed] = React.useState(false)
  const active = hovered !== null && hovered < n ? hovered : selected
  const bucket = buckets[active]

  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const cylinders = React.useMemo(() => layoutCylinders(buckets.map((b) => b.value), width, max), [buckets, width, max])
  const spare = React.useMemo(() => {
    const w = cylinders[0]?.w ?? WIDTH
    return { x: width - INSET - w, w, level: 0 }
  }, [cylinders, width])
  const slotCylinders = Array.from({ length: slots }, (_, i) => cylinders[i] ?? spare)
  const layoutKey = `${n}|${cylinders.map((c) => [c.x, c.w, c.level].map(f3).join(",")).join(";")}`

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const nameOf = (b: SpendingOverviewCylinderBucket) => b.name ?? b.label
  // a transaction's date and time (an unreadable time is shown as given, without a time)
  const dateText = (time: string, context: "date" | "time") => {
    if (formatDate) return formatDate(time, context)
    const at = Date.parse(time)
    if (Number.isNaN(at)) return context === "date" ? time : ""
    return context === "date" ? formatDay(time, { month: "long", day: "numeric", year: "numeric" }, locale) : formatTime(at, { hour: "numeric", minute: "2-digit" }, locale)
  }

  // The tooltip shows while a pointer is over the chart or the keyboard is on it, centred over the active cylinder and
  // 10px above its liquid (kept inside the plot). Its size is measured on an invisible copy that holds the final text.
  const showTip = !!bucket && (hovered !== null || keyed)
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 73, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const activeCylinder = cylinders[active]
  const activeGeometry = activeCylinder ? geometry(activeCylinder) : undefined
  const tipLeft = activeGeometry ? Math.min(Math.max(Math.round(activeGeometry.cx - tipWidth / 2), 0), Math.max(0, Math.round(width - tipWidth))) : 0
  const tipTop = activeGeometry ? Math.max(0, Math.round(activeGeometry.surface - SURFACE_RY * activeGeometry.s - TIP_GAP - tipHeight)) : 0
  const bandX = activeCylinder ? activeCylinder.x - BAND : 0
  const bandWidth = activeCylinder ? activeCylinder.w + 2 * BAND : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const bandRef = React.useRef<SVGGElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const balanceRef = React.useRef<HTMLSpanElement>(null)
  const inView = useInView(root)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const balanceText = money(balance)
  const transactions = (bucket?.transactions ?? []).slice(0, Math.max(0, rows))
  const listKey = `${period?.value}:${active}:${transactions.map((t) => t.id).join(",")}`
  // what the entrance's callbacks need at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ slotCylinders, n, active, balance, balanceText })
  useIsomorphicLayoutEffect(() => {
    latest.current = { slotCylinders, n, active, balance, balanceText }
  })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const cylinderEls = () => all(CYLINDER)

  // What is on screen, so a change animates from there; the entrance's progress (null without one), so a redraw before
  // it is done (the card resized as its font loads, another day hovered) keeps the liquids where it has them.
  const shown = React.useRef<Cylinder[] | null>(null)
  const growing = React.useRef<{ fill: { t: number }[]; light: { t: number } } | null>(null)
  const morph = React.useRef<JSAnimation | null>(null)
  const [lit, setLit] = React.useState(false)
  /** Draws every cylinder as far as the entrance has it: poured `fill`, the active one lit `light`. */
  const drawEntrance = (els: Element[], entrance: NonNullable<typeof growing.current>) => {
    const { slotCylinders: now, active: on } = latest.current
    els.forEach((el, i) => {
      const cylinder = now[i]
      if (!cylinder) return
      drawCylinder(el, { ...cylinder, level: cylinder.level * (entrance.fill[i]?.t ?? 1) })
      setLight(el, i === on ? entrance.light.t : 0)
    })
  }

  // New values count from the previous ones.
  useCountUp(balanceRef, balance, money, { duration: 900 })
  useCountUp(tipValueRef, bucket?.value ?? 0, money, { duration: 550 })

  // Entrance, once the card is in view: the empty glasses rise in one after another, then the liquids pour in, the
  // highlighted one lighting up (the band behind it fading in) as it fills; the labels come up, the balance counts up
  // and the transactions rise in.
  useChartEntrance(root, (timeline) => {
    const els = cylinderEls()
    const entrance = { fill: els.map(() => ({ t: 0 })), light: { t: 0 } }
    growing.current = entrance
    const draw = () => drawEntrance(els, entrance)
    draw()
    // the cylinders of the period (a slot it doesn't use stays hidden by its own opacity, also if the period changes now)
    const bodies = els.slice(0, latest.current.n).map((el) => el.querySelector('[data-part="body"]')).filter((el): el is SVGGElement => !!el)
    if (bodies.length) timeline.add(bodies, { opacity: { from: 0 }, translateY: { from: 12 }, duration: 900, ease: "outExpo", delay: stagger(60) }, GLASSES_AT)
    entrance.fill.forEach((fill, i) => timeline.add(fill, { t: [0, 1], duration: FILL, ease: "outExpo", onUpdate: draw }, FILL_AT + i * STAGGER))
    const litAt = FILL_AT + Math.max(0, latest.current.active) * STAGGER + FILL * 0.25
    timeline.add(entrance.light, { t: [0, 1], duration: 700, ease: "outQuad", onUpdate: draw }, litAt)
    if (bandRef.current) timeline.add(bandRef.current, { opacity: { from: 0 }, duration: 700, ease: "outQuad" }, litAt)
    const balanceEl = balanceRef.current
    const counter = { t: 0 }
    const count = () => {
      if (balanceEl) balanceEl.textContent = money(latest.current.balance * counter.t)
    }
    count()
    timeline
      .add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: count }, 100)
      .add(all('[data-slot="spending-overview-cylinder-chart-axis-label"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(60) }, 300)
      .add(all('[data-slot="spending-overview-cylinder-chart-transaction"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 800, ease: "outExpo", delay: stagger(90) }, 450)
    timeline.call(() => {
      if (growing.current === entrance) growing.current = null
      els.forEach((el) => setLight(el, null))
      setLit(true)
    })
    return () => {
      if (growing.current === entrance) growing.current = null
      entrance.fill.forEach((fill) => (fill.t = 1))
      entrance.light.t = 1
      draw()
      els.forEach((el) => setLight(el, null))
      if (balanceEl) balanceEl.textContent = latest.current.balanceText
    }
  })

  // Another day cross-fades the light from the old cylinder to the new one (a quick hover back and forth reverses from
  // where each is) and swells the new one's glow; during the entrance the light moves over with it.
  const lastActive = React.useRef(active)
  useIsomorphicLayoutEffect(() => {
    const before = lastActive.current
    lastActive.current = active
    if (before === active) return
    const els = cylinderEls()
    const entrance = growing.current
    if (entrance) {
      drawEntrance(els, entrance)
      return
    }
    if (reduced) return
    for (const [i, to] of [
      [active, 1],
      [before, 0],
    ] as const) {
      els[i]?.querySelectorAll<SVGGElement>("[data-tone]").forEach((node) => {
        const target = node.dataset.tone === "lit" ? to : 1 - to
        const from = node.style.opacity === "" ? 1 - target : Number(node.style.opacity)
        animate(node, { opacity: [from, target], duration: FADE, ease: "outQuad", onComplete: releaseStyles("opacity") })
      })
    }
    const glow = els[active]?.querySelector('[data-slot="spending-overview-cylinder-chart-glow"]')
    if (glow) animate(glow, { scaleY: [0.5, 1], opacity: [0, 1], duration: 900, ease: "outExpo", onComplete: releaseStyles("transform", "opacity") })
    const sparkles = els[active]?.querySelector('[data-slot="spending-overview-cylinder-chart-sparkles"]')
    if (sparkles) animate(sparkles, { opacity: [0, 1], duration: 500, delay: 120, ease: "outQuad", onComplete: releaseStyles("opacity") })
  }, [active, reduced])

  // Another period (or new data) pours every cylinder from its level on screen to the new one while it moves to its new
  // place; cylinders that come in fade in and fill from empty, ones that go drain where they are and fade out. A resize
  // redraws them at once unless it comes during a change.
  const lastLayout = React.useRef({ key: layoutKey, width, n })
  useIsomorphicLayoutEffect(() => {
    const before = lastLayout.current
    lastLayout.current = { key: layoutKey, width, n }
    const target = slotCylinders
    const from = shown.current ?? target
    shown.current = target
    if (before.key === layoutKey) return
    const els = cylinderEls()
    const morphing = !!morph.current
    morph.current?.cancel()
    morph.current = null
    const entrance = growing.current
    if (entrance) {
      drawEntrance(els, entrance)
      return
    }
    if (reduced || (before.width !== width && !morphing)) {
      els.forEach((el, i) => drawCylinder(el, target[i]))
      return
    }
    const starts = target.map((cylinder, i) => (i < before.n && from[i] ? from[i] : { ...cylinder, level: 0 }))
    const ends = target.map((cylinder, i) => (i < n ? cylinder : { ...(from[i] ?? cylinder), level: 0 }))
    els.forEach((el, i) => {
      const coming = i < n && i >= before.n
      const going = i >= n && i < before.n
      if (coming || going) animate(el, { opacity: coming ? [0, 1] : [1, 0], duration: 450, ease: "outQuad", onComplete: releaseStyles("opacity") })
    })
    const state = { t: 0 }
    const frame = () => {
      const now = starts.map((start, i) => lerpCylinder(start, ends[i], state.t))
      els.forEach((el, i) => drawCylinder(el, now[i]))
      shown.current = now
    }
    frame()
    morph.current = animate(state, {
      t: 1,
      duration: MORPH,
      ease: "outExpo",
      onUpdate: frame,
      onComplete: () => {
        morph.current = null
        shown.current = target
        els.forEach((el, i) => drawCylinder(el, target[i]))
      },
    })
  }, [layoutKey, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // The band slides to the new cylinder; the tooltip pops in, then slides along with the active cylinder.
  const lastBand = React.useRef({ bandX, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastBand.current
    lastBand.current = { bandX, width }
    const band = bandRef.current
    if (!band || reduced || before.width !== width || before.bandX === bandX) return
    animate(band, { translateX: [before.bandX - bandX + utils.get(band, "translateX", false), 0], duration: 550, ease: "outExpo", onComplete: releaseStyles("transform") })
  }, [bandX, width, reduced])
  const lastTip = React.useRef({ showTip, tipLeft, tipTop, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { showTip, tipLeft, tipTop, width }
    const tip = tipRef.current
    if (!tip || reduced) return
    if (!showTip) {
      // React has hidden it: fade it out from where it is
      if (before.showTip) animate(tip, { opacity: [utils.get(tip, "opacity", false) || 1, 0], duration: 180, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
      return
    }
    if (!before.showTip || before.width !== width) {
      animate(tip, { opacity: [0, 1], scale: [0.94, 1], translateY: [4, 0], duration: 300, ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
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
  }, [showTip, tipLeft, tipTop, width, reduced])

  // Another day's (or period's) transactions rise in one after another while their amounts count; new labels come up.
  const lastList = React.useRef(listKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastList.current
    lastList.current = listKey
    if (reduced || before === listKey || growing.current) return
    const rowEls = all('[data-slot="spending-overview-cylinder-chart-transaction"]')
    if (rowEls.length) animate(rowEls, { opacity: [0, 1], translateY: [6, 0], duration: 420, delay: stagger(45), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [listKey, reduced])
  const labelsKey = buckets.map((b) => b.label).join(";")
  const lastLabels = React.useRef(labelsKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = labelsKey
    if (reduced || before === labelsKey) return
    const labels = all('[data-slot="spending-overview-cylinder-chart-axis-label"] > span')
    if (labels.length) animate(labels, { opacity: [0, 1], translateY: [4, 0], duration: 500, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [labelsKey, reduced])

  // The shine of the lit liquid, while the card is on screen: the sparkles twinkle in three groups at their own pace and
  // drift up and back like bubbles, and the light breathes. Everything starts from the Figma frame and goes back to it,
  // so stopping (another day, off screen, reduced motion) reverts to the still card.
  React.useEffect(() => {
    if (reduced || !lit || !inView || active < 0) return
    const running = new Set<JSAnimation>()
    const timer = window.setTimeout(() => {
      const el = all(CYLINDER)[active]
      if (!el) return
      const glow = el.querySelector('[data-slot="spending-overview-cylinder-chart-glow"]')
      if (glow) running.add(animate(glow, { opacity: [1, 0.75], scale: [1, 1.06], duration: 2600, ease: "inOutSine", loop: true, alternate: true }))
      const drifting = el.querySelectorAll('[data-slot="spending-overview-cylinder-chart-drift"]')
      if (drifting.length) running.add(animate(drifting, { translateY: [0, -6], duration: 4200, ease: "inOutSine", loop: true, alternate: true }))
      for (let group = 0; group < TWINKLE_GROUPS; group++) {
        const targets = el.querySelectorAll(`[data-twinkle="${group}"]`)
        if (targets.length) running.add(animate(targets, { opacity: [1, 0.15], duration: utils.random(1100, 2100), delay: utils.random(0, 1500), ease: "inOutSine", loop: true, alternate: true }))
      }
    }, SHINE_DELAY)
    return () => {
      window.clearTimeout(timer)
      for (const animation of running) animation.revert()
    }
  }, [active, lit, inView, reduced, layoutKey])

  const select = (next: number) => {
    if (!n || !period) return
    const index = Math.min(Math.max(next, 0), n - 1)
    if (indexProp === undefined) setPicked((p) => ({ ...p, [period.value]: index }))
    onIndexChange?.(index, buckets[index])
  }
  const pointerIndex = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    // CSS zoom (the live demo scales wide demos down) scales the box but not the layout
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(cylinders[i].x + cylinders[i].w / 2 - x) < Math.abs(cylinders[best].x + cylinders[best].w / 2 - x)) best = i
    return best
  }
  const onCylinderKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const next = { ArrowRight: selected + 1, ArrowDown: selected + 1, ArrowLeft: selected - 1, ArrowUp: selected - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined || !n) return
    event.preventDefault()
    const index = Math.min(Math.max(next, 0), n - 1)
    setHovered(null)
    select(index)
    root.current?.querySelector<HTMLButtonElement>(`[data-slot="spending-overview-cylinder-chart-column"][data-index="${index}"]`)?.focus()
  }

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full", className)} {...props}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
          <p className="typo-heading-01-semibold -my-0.5 truncate py-0.5 text-fg-loud">{title}</p>
          {description && <p className="typo-label-02-medium -my-0.5 truncate py-0.5 text-fg-soft">{description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {/* Figma "Balance Item": Primary/Green/green-50 in a 1px green-100 ring, the wallet and the two texts in green-500 */}
          <p
            data-slot="spending-overview-cylinder-chart-balance"
            className="flex items-center gap-1 rounded-full bg-primary-green-50 p-2.5 text-primary-green-500 shadow-[0_0_0_1px_var(--primary-green-100)]"
          >
            <WalletIcon className="size-3.5 shrink-0" />
            <span className="flex items-center gap-2.5 px-0.5 typo-label-03-medium whitespace-nowrap">
              {/* Figma's label box is a fixed 58px */}
              <span className="hug-w min-w-[58px]">{balanceLabel}</span>
              <span ref={balanceRef} className="hug-w">
                {balanceText}
              </span>
            </span>
          </p>
          <ChartButton size="icon" corner="rounded" aria-label="More options" onClick={onMoreClick} className={RING}>
            <DotsHorizontalIcon />
          </ChartButton>
        </div>
      </div>

      {periods.length > 1 && (
        <ChartSegmentedControl
          aria-label="Period"
          variant="rounded"
          items={periods.map((p) => ({ value: p.value, label: p.label }))}
          value={period?.value}
          onValueChange={(next) => {
            setHovered(null)
            setPeriod(next)
          }}
          className="[&_[data-slot=chart-segmented-control-item]]:focus-visible:ring-primary-blue-500/40"
        />
      )}

      <div className="flex flex-col gap-2">
        <div
          ref={plotRef}
          data-slot="spending-overview-cylinder-chart-plot"
          className="relative touch-pan-y"
          style={{ height: PLOT_HEIGHT }}
          onPointerMove={(event) => n && setHovered(pointerIndex(event))}
          onPointerLeave={() => setHovered(null)}
          onPointerUp={(event) => {
            if (event.button === 0 && n) select(pointerIndex(event))
          }}
        >
          <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
            <defs>
              {/* the band: purple-100 fading in to blue-200 from the top, blue-200 fading out to blue-400 at the bottom, at 22% */}
              <linearGradient id={`${ids}-band`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: "var(--primary-purple-100)", stopOpacity: 0.04 }} />
                <stop offset="0.30284" style={{ stopColor: "var(--primary-blue-200)" }} />
                <stop offset="0.64559" style={{ stopColor: "var(--primary-blue-200)" }} />
                <stop offset="1" style={{ stopColor: "var(--primary-blue-400)", stopOpacity: 0.04 }} />
              </linearGradient>
              <linearGradient id={`${ids}-grey`} x1="0" y1="0" x2="1" y2="0" gradientTransform={GREY_FILL}>
                <stop offset="0" style={{ stopColor: "var(--surface-soft)" }} />
                <stop offset="1" style={{ stopColor: "var(--surface-subdued)" }} />
              </linearGradient>
              <linearGradient id={`${ids}-lit`} x1="0" y1="0" x2="1" y2="0" gradientTransform={LIT_FILL}>
                <stop offset="0" style={{ stopColor: "var(--primary-purple-300)" }} />
                <stop offset="0.45673" style={{ stopColor: "var(--primary-blue-200)" }} />
                <stop offset="1" style={{ stopColor: "var(--primary-blue-400)" }} />
              </linearGradient>
              <linearGradient id={`${ids}-sheen`} x1="0" y1="0" x2="1" y2="0" gradientTransform={LIT_FILL}>
                <stop offset="0" style={{ stopColor: "var(--primary-purple-300)" }} />
                <stop offset="0.36538" style={{ stopColor: "var(--primary-blue-200)" }} />
                <stop offset="0.58173" style={{ stopColor: "var(--primary-blue-200)" }} />
                <stop offset="1" style={{ stopColor: "var(--primary-blue-400)" }} />
              </linearGradient>
              <linearGradient id={`${ids}-back`} x1="0" y1="0" x2="1" y2="0" gradientTransform={LIT_BACK}>
                <stop offset="0" style={{ stopColor: "var(--primary-purple-300)" }} />
                <stop offset="1" style={{ stopColor: "var(--primary-blue-400)" }} />
              </linearGradient>
              {/* Figma's blurs are Gaussians with a standard deviation of 0.45 × their radius: the glow's 28 and the sparkles' 9.26 */}
              <filter id={`${ids}-glow-blur`} x="-150%" y="-50%" width="400%" height="200%" colorInterpolationFilters="sRGB">
                <feGaussianBlur stdDeviation={12.6} />
              </filter>
              <filter id={`${ids}-sparkle-blur`} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
                <feGaussianBlur stdDeviation={4.165} />
              </filter>
            </defs>

            {activeCylinder && (
              <g ref={bandRef} data-slot="spending-overview-cylinder-chart-band">
                <rect x={f3(bandX)} y={0} width={f3(bandWidth)} height={PLOT_HEIGHT} fill={`url(#${ids}-band)`} opacity={0.22} />
              </g>
            )}

            {slotCylinders.map((cylinder, i) => {
              const on = i === active
              const shapes = cylinderShapes(cylinder)
              return (
                <g key={i} data-slot="spending-overview-cylinder-chart-cylinder" data-index={i} opacity={i < n ? undefined : 0}>
                  <g data-part="body">
                    {/* the glass: Background/Disable in a 1px Background/Soft stroke, white at 40% in a 60% stroke while lit */}
                    <g>
                      <g data-tone="grey" opacity={on ? 0 : 1}>
                        <path data-shape="glass" d={shapes.glass} className="fill-surface-disable" />
                        <path data-shape="sides" d={shapes.sides} fill="none" className="stroke-surface-soft" />
                        <path data-shape="lid" d={shapes.lid} className="fill-surface-disable stroke-surface-soft" />
                      </g>
                      <g data-tone="lit" opacity={on ? 1 : 0}>
                        <path data-shape="glass" d={shapes.glass} fillOpacity={0.4} className="fill-surface-white" />
                        <path data-shape="sides" d={shapes.sides} fill="none" strokeOpacity={0.6} className="stroke-surface-soft" />
                        <path data-shape="lid" d={shapes.lid} fillOpacity={0.4} strokeOpacity={0.6} className="fill-surface-white stroke-surface-soft" />
                      </g>
                    </g>
                    {/* the grey liquid: Icon/Soft behind the surface, the front from Background/Soft to Subdued, an Icon/Disable ring */}
                    <g data-tone="grey" opacity={on ? 0 : 1}>
                      <path data-shape="back" d={shapes.back} className="fill-icon-soft" />
                      <path data-shape="front" d={shapes.front} fill={`url(#${ids}-grey)`} />
                      <path data-shape="ring" d={shapes.ring} fillRule="evenodd" className="fill-icon-disable" />
                    </g>
                    {/* the lit liquid: the gradient behind the surface and on the front with a 12% plus-lighter copy, a white ring
                        in a 0.5px Background/Soft stroke, a blurred 24% plus-lighter light and the sparkles, clipped to the front */}
                    <g data-tone="lit" opacity={on ? 1 : 0}>
                      <path data-shape="back" d={shapes.back} fill={`url(#${ids}-back)`} />
                      <path data-shape="front" d={shapes.front} fill={`url(#${ids}-lit)`} />
                      <path data-shape="front" d={shapes.front} fill={`url(#${ids}-sheen)`} opacity={0.12} className="mix-blend-plus-lighter" />
                      <path data-shape="ringEdge" d={shapes.ringEdge} fillRule="evenodd" className="fill-surface-soft" />
                      <path data-shape="ringInner" d={shapes.ringInner} fillRule="evenodd" className="fill-surface-white" />
                      {/* the clipped groups blend themselves: a clip-path makes a group of its own, which would keep the
                          plus-lighter children from reaching the liquid */}
                      <g clipPath={`url(#${ids}-clip-${i})`} className="mix-blend-plus-lighter">
                        <g data-slot="spending-overview-cylinder-chart-glow" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
                          <path data-shape="glow" d={shapes.glow} fill={`url(#${ids}-lit)`} opacity={0.24} filter={`url(#${ids}-glow-blur)`} />
                        </g>
                      </g>
                      {on && i < n && <Sparkles cylinder={cylinder} ids={ids} clip={`url(#${ids}-clip-${i})`} />}
                    </g>
                  </g>
                  <clipPath id={`${ids}-clip-${i}`}>
                    <path data-shape="front" d={shapes.front} />
                  </clipPath>
                </g>
              )
            })}
          </svg>

          <div role="group" aria-label={`${title} by ${period?.label.toLowerCase() ?? "period"}`}>
            {cylinders.map((cylinder, i) => {
              const center = cylinder.x + cylinder.w / 2
              const half = n > 1 ? (cylinders[Math.min(i + 1, n - 1)].x - cylinder.x || cylinder.x - cylinders[i - 1].x) / 2 : width / 2
              const left = Math.max(0, center - half)
              const right = Math.min(width, center + half)
              return (
                <button
                  key={i}
                  type="button"
                  data-slot="spending-overview-cylinder-chart-column"
                  data-index={i}
                  aria-label={`${nameOf(buckets[i])}: ${money(buckets[i].value)}`}
                  aria-pressed={i === selected}
                  tabIndex={i === selected ? 0 : -1}
                  onClick={(event) => {
                    // pointers select on pointer up (where a touch drag ends); this is Enter and Space
                    if (event.detail === 0) select(i)
                  }}
                  onKeyDown={onCylinderKeyDown}
                  onFocus={(event) => setKeyed(event.currentTarget.matches(":focus-visible"))}
                  onBlur={() => setKeyed(false)}
                  className={cn("absolute inset-y-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2", RING)}
                  style={{ left, width: right - left }}
                />
              )
            })}
          </div>

          {bucket && (
            <div
              ref={tipRef}
              aria-hidden
              data-slot="spending-overview-cylinder-chart-tooltip"
              className={cn(
                "pointer-events-none absolute flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap",
                // Figma paints later effects on top; CSS paints the first shadow on top
                "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                !showTip && "opacity-0",
              )}
              style={{ left: tipLeft, top: tipTop }}
            >
              <ChartTooltipLines label={nameOf(bucket)} value={money(bucket.value)} valueRef={tipValueRef} />
            </div>
          )}
          {/* the same lines with their final text, measured to place the tooltip (the visible ones change width while they count) */}
          {bucket && (
            <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
              <ChartTooltipLines label={nameOf(bucket)} value={money(bucket.value)} />
            </span>
          )}
        </div>

        {/* each label centred under its cylinder (Figma's sit in equal cells beside them) */}
        <div aria-hidden className="relative h-3.5">
          {cylinders.map((cylinder, i) => (
            <span
              key={`${i}-${buckets[i].label}`}
              data-slot="spending-overview-cylinder-chart-axis-label"
              className="absolute top-0"
              style={{ left: cylinder.x + cylinder.w / 2 }}
            >
              <span
                className={cn(
                  "block -translate-x-1/2 whitespace-nowrap transition-colors duration-200",
                  i === active ? "typo-label-02-semibold text-primary-blue-500" : "typo-label-02-regular text-fg-soft",
                )}
              >
                {buckets[i].label}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div
        role="list"
        aria-label={bucket ? `${nameOf(bucket)} transactions` : "Transactions"}
        data-slot="spending-overview-cylinder-chart-transactions"
        className="flex flex-col gap-3"
        style={{ minHeight: rows > 0 ? rows * ROW_HEIGHT + (rows - 1) * ROW_GAP : undefined }}
      >
        {transactions.map((transaction, k) => (
          <TransactionRow key={k} transaction={transaction} money={money} dateText={dateText} />
        ))}
      </div>
    </ChartCard>
  )
}

export {
  SpendingOverviewCylinderChart,
  sampleSpendingOverviewCylinderPeriods,
  type SpendingOverviewCylinderBucket,
  type SpendingOverviewCylinderChartProps,
  type SpendingOverviewCylinderPeriod,
  type SpendingOverviewCylinderTone,
  type SpendingOverviewCylinderTransaction,
}
