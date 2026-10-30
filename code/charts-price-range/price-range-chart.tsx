"use client"

import { animate, stagger, svg, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { DotsVerticalIcon, HelpCircleIcon, InfoCircleIcon, MaximizeIcon, MinusIcon, PlusIcon, RefreshIcon } from "@/components/ui/chart-icons"
import { ChartSegmentedControl } from "@/components/ui/chart-segmented-control"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { useControllableState } from "@/hooks/use-controllable-state"
import { formatCompactCurrency, formatCurrency, formatPercent, formatTime } from "@/lib/chart-format"
import { alignPolylines, fittedDash, niceTicks, seededRandom, smoothPath, timeTicks, type TimeUnit } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type PricePoint = {
  /** ms since the epoch */
  time: number
  price: number
}

/** Liquidity by price: `amounts` in buckets of `step`, the first starting at `from`. */
type PriceRangeLiquidity = {
  from: number
  step: number
  amounts: number[]
}

/** One option of the token switch, with everything the chart shows for it. */
type PriceRangeAsset = {
  value: string
  label: string
  /** The 24px coin in the switch. */
  icon?: React.ReactNode
  /** Price history per period (`periods[].value`), oldest first; the last point is the current price. */
  history: Record<string, PricePoint[]>
  liquidity?: PriceRangeLiquidity
  /** The range the card opens with and goes back to on reset: [low, high]. */
  range: [number, number]
}

type PriceRangePeriod = { value: string; label: string }

type PriceRangeChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The pool's name in the top panel ("ETH/BTC"). */
  pair?: string
  /** The coins before the pair's name (they overlap by 10px). */
  pairIcons?: React.ReactNode
  /** The grey pills under the pair's name. */
  tags?: string[]
  assets?: PriceRangeAsset[]
  asset?: string
  defaultAsset?: string
  onAssetChange?: (asset: string) => void
  periods?: PriceRangePeriod[]
  period?: string
  defaultPeriod?: string
  onPeriodChange?: (period: string) => void
  /** The selected range [low, high] of the current asset; uncontrolled (one per asset, from `asset.range`) when left out. */
  range?: [number, number]
  onRangeChange?: (range: [number, number], asset: string) => void
  title?: string
  /** The text in the middle of the chart's toolbar. */
  caption?: string
  lowLabel?: string
  highLabel?: string
  /** Text for a time on the x axis (`unit` is what the ticks step in) and in the tooltip. Times are in UTC by default. */
  formatTime?: (time: number, context: "axis" | "tooltip", unit: TimeUnit) => string
  onInfoClick?: () => void
  onHelpClick?: () => void
  onMoreClick?: () => void
  locale?: string
  currency?: string
}

type Point = { x: number; y: number }

// Figma geometry ("ETH/BTC Price Range Chart" 1473:83604)
const PLOT_WIDTH = 842
const PLOT_HEIGHT = 280
const BARS_WIDTH = 60 // the liquidity bars run 60px in from the plot's right edge…
const LINE_GAP = 1 // …and the price line stops 1px short of them
const BAR_COUNT = 126 // the bars fill the height, 0.5px apart (1.73px each at 280px)
const BAR_GAP = 0.5
const BAR_MIN = 2 // a price without liquidity still gets a 2px stub
const TICK_COUNT = 5
const NICE_STEPS = [1, 2, 2.5, 5]
const ZOOM_LIMIT = 3 // zoom steps either way
const MARKER = 8
const HANDLE = 12 // the drag area over each range bound
const TIP_GAP = 12
const LABEL_EDGE = 16 // x-axis ticks closer to an end than this are left out
const LABEL_SPACING = 78 // and there is about one per 78px
const RING = "focus-visible:ring-primary-green-500/40" // the card's focus rings are green
const DRAW_AT = 300
const DRAW_DURATION = 1400
const MORPH = 650

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** `count` prices that drift with some momentum around a level (in log space) and end at `end`. */
function randomWalk(seed: number, count: number, end: number, volatility: number) {
  const random = seededRandom(seed)
  const levels: number[] = []
  let level = 0
  let drift = 0
  for (let i = 0; i < count; i++) {
    drift = drift * 0.82 + (random() - 0.5) * volatility
    level = level * 0.985 + drift
    levels.push(level)
  }
  const last = levels[count - 1] ?? 0
  return levels.map((value) => Math.round(end * Math.exp(value - last) * 100) / 100)
}

/** Liquidity piled around `center`, with a smaller heap below it. */
function sampleLiquidity(seed: number, from: number, step: number, center: number, spread: number): PriceRangeLiquidity {
  const random = seededRandom(seed)
  const amounts = Array.from({ length: BAR_COUNT }, (_, i) => {
    const price = from + (i + 0.5) * step
    const shape = Math.exp(-(((price - center) / spread) ** 2)) + 0.5 * Math.exp(-(((price - center * 0.88) / (spread * 0.45)) ** 2))
    return Math.max(0, Math.round(shape * 64 * (0.5 + random() * 0.5) - 4))
  })
  return { from, step, amounts }
}

const NOW = Date.UTC(2025, 5, 12, 18) // Thursday 12 June 2025, 18:00 UTC
/** Points spaced evenly over the `span` (ms) before NOW. */
const timed = (span: number, prices: number[]): PricePoint[] => prices.map((price, i) => ({ time: NOW - span + (i * span) / Math.max(1, prices.length - 1), price }))

// The Figma line: a week of ETH prices every 20 minutes, read off the drawn curve on the $5K–$25K axis, ending at $15,000.
const ETH_WEEK = [
  21265.21, 21281.04, 21322.13, 21348.26, 21267.25, 20849.97, 20442.43, 20373.58, 20444.41, 20550.38, 20588.3, 20340.43, 19736.52, 19371.24,
  19435.23, 19813.75, 20166.68, 20214.04, 20083.36, 19840.88, 19630.14, 19506.19, 19413.78, 19310.13, 19146.01, 18915.8, 18690.71, 18533.18,
  18420.15, 18360.8, 18348.1, 18446.36, 18732.59, 19145.01, 19552.94, 19862.77, 20005.36, 19980.23, 19590.78, 19086.71, 18936.69, 18758.16, 18393.72,
  18205.24, 18112.65, 17787.32, 17523.86, 17497, 17546.08, 17665.49, 17842.59, 18063.05, 18245.56, 18316.75, 18234.98, 17952.26, 17734.02, 17716.92,
  17761.19, 17825.78, 17859.78, 17867.28, 17869.54, 17878.78, 17938.75, 18077.48, 18247.68, 18412.15, 18571.21, 18667.22, 18680.95, 18519.36,
  18119.48, 17596.6, 17110.57, 16768.3, 16628.01, 16623.01, 16659.29, 16734.49, 16833, 16965.1, 17093.58, 17161.23, 17173.16, 17176.63, 17176.5,
  17162.15, 17083.43, 17002.9, 16990, 17040.91, 17146.49, 17254.21, 17331.92, 17378.32, 17394.23, 17619.48, 18752.51, 19858.05, 20070.22, 20247.15,
  20511.61, 20606.55, 20463.95, 20117.16, 19907.59, 19897.23, 19896.91, 19900.97, 19919.4, 20001.26, 20121.88, 20234.9, 20325.92, 20417.16, 20526.29,
  20674.02, 20837.14, 20932.9, 20917.06, 20602.9, 20176.91, 20043.53, 20072.53, 20158.67, 20286.72, 20423.73, 20562.89, 20687.55, 20782.68, 20852.78,
  20922.05, 21016.32, 21159.28, 21292.21, 21348.56, 21308.42, 21156.79, 21034.22, 21038.29, 21193.7, 21385.23, 21434.45, 21305.09, 20973.91,
  20551.54, 20165.76, 19814.5, 19521.83, 19304.73, 19139.67, 18974.32, 18753.65, 18422.27, 18125.47, 18009.29, 18036.44, 18125.84, 18191.57,
  18197.71, 18197.71, 18197.71, 18197.88, 18203.34, 18222.13, 18257.83, 18344.26, 18493.39, 18640.37, 18738.32, 18808.62, 18842.73, 18847.78,
  18829.4, 18772.52, 18672.74, 18461.19, 18171.58, 18010.25, 18011.55, 18092.41, 18242.6, 18410.21, 18556.93, 18698.58, 18858.46, 19042.54, 19192.26,
  19257.71, 19235.97, 19104.75, 18914.8, 18779.59, 18692.63, 18649.61, 18639.65, 18650.75, 18693.6, 18775.96, 18896.46, 19043.19, 19134.99, 19141.75,
  19045.62, 18908.96, 18863.52, 18971.16, 19217.03, 19358.01, 19335.01, 19206.27, 19020.63, 18879.01, 18786.92, 18704.01, 18588.7, 18248.41,
  17811.13, 17597.18, 17638.93, 17829.8, 17991.49, 18007.98, 17953.15, 17827.69, 17657.11, 17480.35, 17352.51, 17305.03, 17320.41, 17393.04,
  17517.24, 17657.38, 17808.24, 17941.07, 18023.58, 18068.42, 18104.33, 18150.51, 18258.92, 18446.65, 18624.48, 18722.05, 18787.81, 18849.35,
  18925.79, 19036.24, 19159.94, 19262.77, 19332.02, 19389.55, 19447.4, 19514.85, 19577.7, 19613.64, 19616.24, 19498.5, 19226.62, 18911.73, 18672.59,
  18480.66, 18264.64, 17944.92, 17528.28, 17245.19, 17187.57, 17189.01, 17191.39, 17192.36, 17176.26, 17131.77, 17102.12, 17117.74, 17214.76,
  17313.75, 17331.7, 17306.11, 17266.02, 17250.64, 17318.18, 17492.84, 17603.59, 17588.62, 17481.08, 17376.34, 17360.51, 17409.04, 17532.65,
  17714.62, 17918.41, 18081.63, 18150.84, 18102.61, 17831.01, 17357.52, 16852.6, 16431, 16192.99, 16133.95, 16221.82, 16422.32, 16537.16, 16444.4,
  16030.52, 15663.52, 15617.65, 15709, 15832.64, 15870.81, 15811.93, 15620.43, 15298.2, 14905.24, 14534.39, 14337.03, 14315.08, 14347.1, 14429.19,
  14556.39, 14728.94, 14883.06, 14947.14, 14894.96, 14688.09, 14421.24, 14250.04, 14142.52, 14042.92, 13902.04, 13664.87, 13437.05, 13342.29,
  13356.39, 13412.87, 13485.2, 13532.15, 13558, 13580.8, 13620.31, 13733.1, 13883.83, 13995.04, 14040.32, 14070.87, 14108.92, 14190.49, 14356.7,
  14490.18, 14519.84, 14483.93, 14380.27, 14213.29, 13972.72, 13636.68, 13256.32, 12869.67, 12508.89, 12301.61, 12267.09, 12356.47, 12503.62,
  12563.73, 12556.99, 12538.25, 12525.79, 12550.42, 12691.52, 12896.63, 13034.49, 13111.17, 13175.12, 13263.53, 13424.93, 13606.99, 13699.66,
  13696.48, 13653.02, 13610.74, 13603.77, 13615.56, 13652.22, 13717.97, 13885.4, 14110.5, 14228.67, 14217.51, 14127.72, 13971.94, 13806.87, 13669.94,
  13593.09, 13574.07, 13590.83, 13629.04, 13650.89, 13593.44, 13345.44, 13125.74, 13096.44, 13130.29, 13176.07, 13188.87, 13031.7, 12638.57, 12217,
  11939.32, 11711.44, 11523.56, 11368.29, 11240.14, 11119.32, 10983.47, 10834.88, 10670.28, 10474.86, 10220.79, 9951.89, 9803.01, 9786.17, 9791.6,
  9807.52, 9835.76, 9893.45, 9977.77, 10069.69, 10159.53, 10259.2, 10375.67, 10517.63, 10677.07, 10781.96, 10804.93, 10781.28, 10738.19, 10718.37,
  10743.09, 10846.46, 11030.34, 11249.07, 11452.15, 11569.15, 11587.65, 11466.33, 11256.43, 11165.4, 11200.31, 11313.27, 11447.5, 11528.63, 11578.62,
  11625.16, 11697.94, 11865.67, 12077.24, 12239.86, 12331.83, 12407.81, 12487.45, 12585.18, 12677.6, 12729.59, 12735.61, 12677.12, 12519.62,
  12276.34, 11983.36, 11728.8, 11613.46, 11619.57, 11685.09, 11782.94, 11857.05, 11898.71, 11933.89, 11988.66, 12085.93, 12262.94, 12636.66,
  13222.47, 13255.58, 13214.34, 13157.48, 13097.78, 13044.7, 13008.5, 13005.2, 13055.27, 13155.14, 13278.18, 13382.87, 13452.26, 13503.16, 13539.1,
  13566.69, 13595.6, 13636.42, 13697.74, 13784.76, 13909.85, 14107.18, 14407.38, 14673.37, 14845.34, 15000,
]
// The Figma liquidity bars, bottom to top
const ETH_LIQUIDITY = [
  2, 16, 19, 2, 2, 10, 2, 19, 25, 31, 44, 50, 58, 46, 39, 2, 2, 2, 2, 24, 31, 39, 44, 49, 50, 49, 29, 25, 19, 10, 5, 2, 2, 6, 10, 5, 6, 10, 14, 21, 24,
  36, 46, 49, 54, 60, 55, 46, 50, 39, 35, 36, 30, 31, 24, 16, 16, 14, 14, 10, 2, 2, 2, 2, 5, 10, 11, 24, 21, 29, 30, 25, 31, 35, 36, 30, 54, 44, 39, 6,
  10, 5, 6, 5, 2, 2, 2, 2, 6, 11, 16, 24, 35, 31, 39, 44, 54, 39, 36, 30, 35, 14, 5, 6, 2, 2, 6, 6, 11, 24, 2, 2, 10, 6, 5, 10, 35, 30, 14, 16, 21, 16,
  29, 31, 24, 29,
]

/** A 1px Background/Disable rim inside a 32px coin (0.75 units of 24): Figma separates the overlapping pair with it. */
const COIN_RIM = "M0 12a12 12 0 1 0 24 0a12 12 0 1 0 -24 0ZM0.75 12a11.25 11.25 0 1 0 22.5 0a11.25 11.25 0 1 0 -22.5 0Z"

/** The coins of the Figma card (Streamline crypto logos): ETH's violet and BTC's orange disc with a white glyph. */
function EthCoin({ ring, className, ...props }: React.ComponentProps<"svg"> & { ring?: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden data-slot="coin" className={cn("shrink-0", className)} {...props}>
      <circle cx="12" cy="12" r="12" fill="#627eea" />
      {ring && <path d={COIN_RIM} fillRule="evenodd" className="fill-surface-disable" />}
      <path d="M12.373 3V9.6525L17.9958 12.165L12.373 3Z" fill="#fff" fillOpacity={0.602} />
      <path d="M12.3735 3L6.75 12.165L12.3735 9.6525V3Z" fill="#fff" />
      <path d="M12.373 16.4769V20.9971L17.9995 13.2129L12.373 16.4769Z" fill="#fff" fillOpacity={0.602} />
      <path d="M12.3735 20.9971V16.4761L6.75 13.2129L12.3735 20.9971Z" fill="#fff" />
      <path d="M12.373 15.4276L17.9958 12.1629L12.373 9.65186V15.4276Z" fill="#fff" fillOpacity={0.2} />
      <path d="M6.75 12.1629L12.3735 15.4276V9.65186L6.75 12.1629Z" fill="#fff" fillOpacity={0.602} />
    </svg>
  )
}

/** Figma's BTC gradient runs over 3,000px, so on the coin it is #f9aa4b throughout. */
function BtcCoin({ ring, className, ...props }: React.ComponentProps<"svg"> & { ring?: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden data-slot="coin" className={cn("shrink-0", className)} {...props}>
      <circle cx="12" cy="12" r="12" fill="#f9aa4b" />
      {ring && <path d={COIN_RIM} fillRule="evenodd" className="fill-surface-disable" />}
      <path
        d="M17.5945 10.5346C17.824 8.97402 16.6399 8.12949 15.0059 7.56952L15.5383 5.44902L14.2531 5.12772L13.7391 7.19314C13.3994 7.11054 13.0506 7.02792 12.7018 6.95449L13.2158 4.87987L11.9307 4.55859L11.4074 6.66992C11.1229 6.60564 10.8475 6.54139 10.5813 6.47714V6.46797L8.8004 6.02734L8.46075 7.40429C8.46075 7.40429 9.41543 7.62459 9.39708 7.63377C9.9203 7.76229 10.0121 8.11112 9.99375 8.38652L9.3879 10.8008C9.4246 10.8099 9.4705 10.8191 9.52558 10.8467C9.47968 10.8375 9.4338 10.8283 9.3879 10.8099L8.54335 14.1881C8.4791 14.3441 8.31388 14.5828 7.95585 14.491C7.96505 14.5094 7.01953 14.2615 7.01953 14.2615L6.37695 15.7394L8.05683 16.1617C8.36895 16.2443 8.67188 16.3178 8.9748 16.4004L8.44238 18.5392L9.72755 18.8605L10.26 16.74C10.6088 16.8318 10.9576 16.9236 11.2881 17.0062L10.7649 19.1176L12.05 19.4389L12.5824 17.3C14.7856 17.7131 16.4379 17.5478 17.1264 15.5558C17.6863 13.9586 17.0988 13.0314 15.9422 12.4256C16.7959 12.2328 17.4293 11.6728 17.5945 10.5346ZM14.6479 14.6654C14.2531 16.2627 11.5543 15.3998 10.6822 15.1795L11.3891 12.343C12.2611 12.5633 15.0701 12.9947 14.6479 14.6654ZM15.0518 10.507C14.6846 11.9666 12.4447 11.223 11.7195 11.0394L12.3621 8.46912C13.0873 8.65272 15.4281 8.99237 15.0518 10.507Z"
        fill="#fff"
      />
    </svg>
  )
}

const samplePriceRangePeriods: PriceRangePeriod[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
]

// ETH's week is the Figma card (current price $15,000, range $10,000–$20,000); its month and year and all of BTC are
// generated (seeded, so they are the same on every render).
const samplePriceRangeAssets: PriceRangeAsset[] = [
  {
    value: "eth",
    label: "ETH",
    icon: <EthCoin />,
    history: {
      week: timed(7 * DAY, ETH_WEEK),
      month: timed(30 * DAY, randomWalk(228, 361, 15000, 0.012)),
      year: timed(365 * DAY, randomWalk(14, 366, 15000, 0.03)),
    },
    liquidity: { from: 5000, step: 159, amounts: ETH_LIQUIDITY },
    range: [10000, 20000],
  },
  {
    value: "btc",
    label: "BTC",
    icon: <BtcCoin />,
    history: {
      week: timed(7 * DAY, randomWalk(3, 505, 64250, 0.004)),
      month: timed(30 * DAY, randomWalk(4, 361, 64250, 0.01)),
      year: timed(365 * DAY, randomWalk(89, 366, 64250, 0.028)),
    },
    liquidity: sampleLiquidity(13, 40000, 400, 64250, 9000),
    range: [56000, 72000],
  },
]

const niceStep = (index: number) => NICE_STEPS[((index % 4) + 4) % 4] * 10 ** Math.floor(index / 4)

/** The position of a round step (1, 2, 2.5, 5 × 10ⁿ) in that sequence. */
function stepIndex(step: number) {
  const power = Math.floor(Math.log10(step) + 1e-9)
  const mantissa = step / 10 ** power
  const nearest = NICE_STEPS.reduce((best, value, i) => (Math.abs(value - mantissa) < Math.abs(NICE_STEPS[best] - mantissa) ? i : best), 0)
  return power * 4 + nearest
}

/**
 * The price axis: five round ticks that hold the history, the range and the current price; zoomed in or out, five
 * ticks one round step finer or coarser per zoom step around the current price (not below zero for prices that
 * aren't negative).
 */
function priceWindow(current: number, min: number, max: number, zoom: number) {
  const fit = niceTicks(min, max, TICK_COUNT)
  const fitStep = fit[1] - fit[0]
  if (!zoom) return { lo: fit[0], hi: fit[TICK_COUNT - 1], step: fitStep }
  const step = niceStep(stepIndex(fitStep) - zoom)
  let lo = Math.round(current / step) * step - 2 * step
  if (min >= 0 && lo < 0) lo = 0
  lo = Number(lo.toFixed(10))
  return { lo, hi: Number((lo + (TICK_COUNT - 1) * step).toFixed(10)), step }
}

/** The liquidity over a price slot: its bucket when the slot is narrower than one, else the buckets' weighted mean. */
function liquidityAt(liquidity: PriceRangeLiquidity, from: number, to: number) {
  const { from: start, step, amounts } = liquidity
  if (to - from <= step * 1.01) return amounts[Math.floor(((from + to) / 2 - start) / step)] ?? 0
  let sum = 0
  const first = Math.max(0, Math.floor((from - start) / step))
  const last = Math.min(amounts.length - 1, Math.floor((to - start) / step))
  for (let i = first; i <= last; i++) {
    const overlap = Math.min(to, start + (i + 1) * step) - Math.max(from, start + i * step)
    if (overlap > 0) sum += amounts[i] * overlap
  }
  return sum / (to - from)
}

/**
 * Where everything sits for a price history, a range and a zoom at a plot width (see priceWindow for the axis; the
 * current price is the last point). The line runs over the plot's width less the bars.
 */
function layoutChart(points: PricePoint[], liquidity: PriceRangeLiquidity | undefined, low: number, high: number, zoom: number, width: number) {
  const lineWidth = Math.max(0, width - BARS_WIDTH - LINE_GAP)
  const prices = points.map((point) => point.price)
  const current = prices[prices.length - 1] ?? (low + high) / 2
  const min = Math.min(current, low, ...prices)
  const max = Math.max(current, high, ...prices)
  const { lo, hi, step } = priceWindow(current, min, max, zoom)
  const span = hi - lo || 1
  const y = (price: number) => PLOT_HEIGHT - ((price - lo) / span) * PLOT_HEIGHT
  const priceAt = (py: number) => lo + ((PLOT_HEIGHT - py) / PLOT_HEIGHT) * span
  const start = points[0]?.time ?? 0
  const end = points[points.length - 1]?.time ?? 1
  const x = (time: number) => (end > start ? ((time - start) / (end - start)) * lineWidth : lineWidth)
  const line = points.map((point) => ({ x: x(point.time), y: y(point.price) }))
  const pitch = (PLOT_HEIGHT + BAR_GAP) / BAR_COUNT
  const peak = Math.max(0, ...(liquidity?.amounts ?? []))
  const bars = liquidity
    ? Array.from({ length: BAR_COUNT }, (_, i) => {
        const bottom = PLOT_HEIGHT - i * pitch
        const from = priceAt(bottom)
        const amount = liquidityAt(liquidity, from, priceAt(bottom - pitch))
        return { y: bottom - (pitch - BAR_GAP), length: Math.max(BAR_MIN, peak > 0 ? (amount / peak) * BARS_WIDTH : 0), inRange: from >= low && from < high }
      })
    : []
  const { ticks: times, unit } = timeTicks(start, end, Math.max(2, Math.floor(lineWidth / LABEL_SPACING)))
  return {
    lineWidth,
    line,
    current,
    currentY: y(current),
    lo,
    hi,
    step,
    canZoomIn: zoom < ZOOM_LIMIT,
    canZoomOut: zoom > -ZOOM_LIMIT,
    ticks: Array.from({ length: TICK_COUNT }, (_, i) => Number((hi - i * step).toFixed(10))),
    bandTop: y(high),
    bandBottom: y(low),
    bars,
    barThickness: pitch - BAR_GAP,
    priceAt,
    times: times.map((time) => ({ time, x: x(time) })).filter((tick) => tick.x >= LABEL_EDGE && tick.x <= lineWidth - LABEL_EDGE),
    unit,
    span: end - start,
  }
}

/** What the morph animates: the line, the range band, the current price and the bars. */
type Geometry = { line: Point[]; bandTop: number; bandBottom: number; currentY: number; bars: number[] }

const clampY = (y: number) => Math.min(Math.max(y, 0), PLOT_HEIGHT)

/** The low / high price card: label, price with its distance from the current price, and the − / + buttons. */
function RangeStat({
  label,
  value,
  change,
  changeText,
  valueRef,
  changeRef,
  onDecrease,
  onIncrease,
  canDecrease,
  canIncrease,
}: {
  label: string
  value: string
  change: number
  changeText: string
  valueRef: React.Ref<HTMLParagraphElement>
  changeRef: React.Ref<HTMLSpanElement>
  onDecrease: () => void
  onIncrease: () => void
  canDecrease: boolean
  canIncrease: boolean
}) {
  return (
    <div data-slot="price-range-chart-stat" className="flex min-w-80 flex-1 flex-col gap-3 overflow-hidden rounded-2xl bg-surface-disable p-4">
      <p className="typo-label-02-medium hug-w text-fg-soft">{label}</p>
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-end gap-2">
          {/* the Figma text box is 30px tall for the 24px style, which centres the glyphs 3px lower */}
          <p ref={valueRef} className="typo-heading-02-semibold hug-w leading-[30px] whitespace-nowrap text-fg-loud">
            {value}
          </p>
          <span ref={changeRef} className={cn("typo-label-02-medium hug-w whitespace-nowrap", change < 0 ? "text-error-500" : "text-primary-green-500")}>
            {changeText}
          </span>
        </div>
        {/* Figma: + then − */}
        <div className="flex shrink-0 items-center gap-2">
          <ChartButton size="icon" corner="rounded" aria-label={`Raise the ${label.toLowerCase()}`} disabled={!canIncrease} onClick={onIncrease} className={cn("[&_svg]:text-icon-normal", RING)}>
            <PlusIcon />
          </ChartButton>
          <ChartButton size="icon" corner="rounded" aria-label={`Lower the ${label.toLowerCase()}`} disabled={!canDecrease} onClick={onDecrease} className={cn("[&_svg]:text-icon-normal", RING)}>
            <MinusIcon />
          </ChartButton>
        </div>
      </div>
    </div>
  )
}

/**
 * "ETH/BTC Price Range Chart" from the Keitoto library: a liquidity pool's price range picker. The top panel names the
 * pair and switches the token the prices are shown for; the chart draws the price history for a week, month or year,
 * the selected range as a green band between two lines, the current price as a dashed line ending in a pulsing dot,
 * and the pool's liquidity by price as bars on the right, green inside the range. The low and high cards step the
 * range's bounds, the bounds can be dragged on the chart, the toolbar zooms the price axis, fills the window with the
 * range or resets it. Animated with anime.js: the panels rise, the band opens from the current price, the bars grow
 * out from it, the line draws itself; every change morphs the line, the band and the bars while the prices count.
 */
function PriceRangeChart({
  pair = "ETH/BTC",
  pairIcons,
  tags = ["0.3% fee", "Version 4", "79% select"],
  assets = samplePriceRangeAssets,
  asset: assetProp,
  defaultAsset,
  onAssetChange,
  periods = samplePriceRangePeriods,
  period: periodProp,
  defaultPeriod,
  onPeriodChange,
  range: rangeProp,
  onRangeChange,
  title = "Price range",
  caption = "EXPONENTA",
  lowLabel = "Low price",
  highLabel = "High price",
  formatTime: formatTimeProp,
  onInfoClick,
  onHelpClick,
  onMoreClick,
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: PriceRangeChartProps) {
  const [assetValue, setAsset] = useControllableState({ value: assetProp, defaultValue: defaultAsset ?? assets[0]?.value ?? "", onChange: onAssetChange })
  const [periodValue, setPeriod] = useControllableState({ value: periodProp, defaultValue: defaultPeriod ?? periods[0]?.value ?? "", onChange: onPeriodChange })
  const asset = assets.find((option) => option.value === assetValue) ?? assets[0]
  const period = periods.find((option) => option.value === periodValue) ?? periods[0]
  const points = React.useMemo(() => asset?.history[period?.value ?? ""] ?? [], [asset, period])
  const [ranges, setRanges] = React.useState<Record<string, [number, number]>>({})
  const [zooms, setZooms] = React.useState<Record<string, number>>({})
  const key = asset?.value ?? ""
  const [low, high] = rangeProp ?? ranges[key] ?? asset?.range ?? [0, 0]
  const zoom = zooms[key] ?? 0
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const chart = React.useMemo(() => layoutChart(points, asset?.liquidity, low, high, zoom, width), [points, asset, low, high, zoom, width])
  const { lineWidth, line, current, currentY, bandTop, bandBottom, bars } = chart
  const rangeStep = chart.step / 10

  const [hovered, setHovered] = React.useState<number | null>(null)
  const [dragging, setDragging] = React.useState<"low" | "high" | null>(null)
  const hover = hovered !== null && !dragging ? Math.min(hovered, points.length - 1) : null
  const hoverPoint = hover !== null ? points[hover] : undefined
  const hoverAt = hover !== null ? line[hover] : undefined

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const percent = React.useCallback((value: number) => formatPercent(value, { locale, signDisplay: "exceptZero" }), [locale])
  const timeText = (time: number, context: "axis" | "tooltip", unit: TimeUnit) => {
    if (formatTimeProp) return formatTimeProp(time, context, unit)
    if (context === "tooltip") {
      const spacing = points.length > 1 ? chart.span / (points.length - 1) : DAY
      const options: Intl.DateTimeFormatOptions =
        spacing < HOUR ? { weekday: "short", hour: "numeric", minute: "2-digit" } : spacing < DAY ? { month: "short", day: "numeric", hour: "numeric" } : { month: "short", day: "numeric", year: "numeric" }
      return formatTime(time, options, locale)
    }
    if (unit === "hour") return formatTime(time, { hour: "numeric" }, locale)
    if (unit === "day") return formatTime(time, chart.span <= 8 * DAY ? { weekday: "short" } : { month: "short", day: "numeric" }, locale)
    if (unit === "month") return formatTime(time, new Date(time).getUTCMonth() === 0 ? { year: "numeric" } : { month: "short" }, locale)
    return formatTime(time, { year: "numeric" }, locale)
  }
  const lowChange = current ? (low / current - 1) * 100 : 0
  const highChange = current ? (high / current - 1) * 100 : 0

  // The tooltip over a hovered point: centred on it, above it (below when there's no room), inside the plot.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 160, height: 16 })
  const tipWidth = sizer.width + 24
  const tipHeight = sizer.height + 16
  const tipLeft = hoverAt ? Math.min(Math.max(hoverAt.x - tipWidth / 2, 0), Math.max(0, width - tipWidth)) : 0
  const tipTop = hoverAt ? (hoverAt.y - TIP_GAP - tipHeight >= 0 ? hoverAt.y - TIP_GAP - tipHeight : Math.min(hoverAt.y + TIP_GAP, PLOT_HEIGHT - tipHeight)) : 0

  const reduced = useReducedMotion()
  const root = React.useRef<HTMLDivElement>(null)
  const lineRef = React.useRef<SVGPathElement>(null)
  const bandRef = React.useRef<SVGRectElement>(null)
  const topRef = React.useRef<SVGLineElement>(null)
  const bottomRef = React.useRef<SVGLineElement>(null)
  const currentRef = React.useRef<SVGLineElement>(null)
  const markerRef = React.useRef<HTMLSpanElement>(null)
  const pulseRef = React.useRef<HTMLSpanElement>(null)
  const lowRef = React.useRef<HTMLParagraphElement>(null)
  const highRef = React.useRef<HTMLParagraphElement>(null)
  const lowChangeRef = React.useRef<HTMLSpanElement>(null)
  const highChangeRef = React.useRef<HTMLSpanElement>(null)
  const ids = React.useId().replace(/[^\w-]/g, "")
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  const latest = React.useRef({ low, high })
  useIsomorphicLayoutEffect(() => {
    latest.current = { low, high }
  })

  // New bounds count from the old ones.
  useCountUp(lowRef, low, money, { duration: 650 })
  useCountUp(highRef, high, money, { duration: 650 })
  useCountUp(lowChangeRef, lowChange, percent, { duration: 650 })
  useCountUp(highChangeRef, highChange, percent, { duration: 650 })

  // The current price's dot pulses once the card has come in.
  const pulse = React.useRef<JSAnimation | null>(null)
  const startPulse = () => {
    const ring = pulseRef.current
    if (!ring || pulse.current) return
    pulse.current = animate(ring, { scale: [1, 2.6], opacity: [0.45, 0], duration: 1700, ease: "outQuad", loop: true, loopDelay: 500 })
  }
  React.useEffect(
    () => () => {
      pulse.current?.cancel()
      pulse.current = null
    },
    [],
  )

  // Entrance, once the card is in view: the panels rise, the tags and coins come in, the band opens from the current
  // price with its bounds sliding out, the bars grow out from the current price, the line draws itself, the dashed
  // current price line runs back from its end and the dot pops; the bounds count out from the current price.
  useChartEntrance(root, (timeline) => {
    const path = lineRef.current
    const band = bandRef.current
    const currentLine = currentRef.current
    const marker = markerRef.current?.firstElementChild
    const counters = { low: current, high: current, lowChange: 0, highChange: 0 }
    const count = () => {
      if (lowRef.current) lowRef.current.textContent = money(counters.low)
      if (highRef.current) highRef.current.textContent = money(counters.high)
      if (lowChangeRef.current) lowChangeRef.current.textContent = percent(counters.lowChange)
      if (highChangeRef.current) highChangeRef.current.textContent = percent(counters.highChange)
    }
    count()
    const barList = all('[data-slot="price-range-chart-bar"]')
    const centre = Math.max(0, Math.min(barList.length - 1, Math.round(((PLOT_HEIGHT - currentY) / PLOT_HEIGHT) * BAR_COUNT)))
    const endAt = DRAW_AT + DRAW_DURATION
    timeline
      .add(all('[data-slot="price-range-chart-panel"]'), { opacity: { from: 0 }, translateY: { from: 12 }, duration: 700, ease: "outExpo", delay: stagger(90) }, 0)
      .add(all('[data-slot="price-range-chart-pair"] [data-slot="coin"]'), { opacity: { from: 0 }, translateX: { from: -8 }, duration: 600, ease: "outExpo", delay: stagger(80) }, 150)
      .add(all('[data-slot="price-range-chart-tag"]'), { opacity: { from: 0 }, scale: { from: 0.85 }, duration: 500, ease: "outBack(1.7)", delay: stagger(60) }, 250)
      .add(counters, { low: [current, low], high: [current, high], lowChange: [0, lowChange], highChange: [0, highChange], duration: 1300, ease: "outExpo", onUpdate: count }, 450)
    if (band) timeline.add(band, { scaleY: { from: 0 }, duration: 900, ease: "outExpo" }, 350)
    for (const bound of [topRef.current, bottomRef.current]) {
      const at = Number(bound?.getAttribute("y1"))
      if (bound) timeline.add(bound, { translateY: { from: currentY - 0.5 - at }, duration: 900, ease: "outExpo" }, 350)
    }
    if (barList.length) timeline.add(barList, { scaleX: { from: 0 }, duration: 700, ease: "outExpo", delay: stagger(4, { from: centre }) }, 400)
    if (path) timeline.add(svg.createDrawable(path), { draw: ["0 0", "0 1"], duration: DRAW_DURATION, ease: "inOutSine" }, DRAW_AT)
    if (currentLine) timeline.add(currentLine, { x1: { from: lineWidth }, opacity: { from: 0 }, duration: 700, ease: "outQuad" }, endAt - 250)
    if (marker) timeline.add(marker, { scale: { from: 0 }, duration: 500, ease: "outBack(2.2)" }, endAt - 120)
    timeline
      .add(all('[data-slot="price-range-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(45) }, 300)
      .add(all('[data-slot="price-range-chart-time"] > span'), { opacity: { from: 0 }, translateY: { from: 4 }, duration: 600, ease: "outQuad", delay: stagger(40) }, 350)
      .call(startPulse, endAt + 400)
    return () => {
      // createDrawable leaves its dash attributes (revert sets them to "hidden"): give the plain line back
      for (const attribute of ["pathLength", "stroke-dasharray", "stroke-dashoffset"]) path?.removeAttribute(attribute)
      if (lowRef.current) lowRef.current.textContent = money(latest.current.low)
      if (highRef.current) highRef.current.textContent = money(latest.current.high)
      if (lowChangeRef.current) lowChangeRef.current.textContent = percent(current ? (latest.current.low / current - 1) * 100 : 0)
      if (highChangeRef.current) highChangeRef.current.textContent = percent(current ? (latest.current.high / current - 1) * 100 : 0)
    }
  })
  // without motion the dot is still: no pulse
  useIsomorphicLayoutEffect(() => {
    if (!reduced) return
    pulse.current?.cancel()
    pulse.current = null
  }, [reduced])

  // Every change of the drawn geometry (token, period, zoom, range, new data) morphs it from what is on screen: the
  // line (both versions resampled on the same x positions), the band and its bounds, the current price and its dot,
  // and the bar lengths. Dragging a bound moves it directly.
  const geometry: Geometry = React.useMemo(
    () => ({ line, bandTop, bandBottom, currentY, bars: bars.map((bar) => bar.length) }),
    [line, bandTop, bandBottom, currentY, bars],
  )
  const drawn = React.useRef<Geometry>(geometry)
  const morph = React.useRef<JSAnimation | null>(null)
  const direct = React.useRef(false)
  const lastWidth = React.useRef(width)
  useIsomorphicLayoutEffect(() => {
    const from = drawn.current
    const to = geometry
    const resized = lastWidth.current !== width
    lastWidth.current = width
    const skip = direct.current || reduced || resized
    direct.current = false
    if (from === to) return
    morph.current?.cancel()
    const bandEl = bandRef.current
    const topEl = topRef.current
    const bottomEl = bottomRef.current
    const currentEl = currentRef.current
    const markerEl = markerRef.current
    const barEls = all('[data-slot="price-range-chart-bar"]')
    const apply = (g: Geometry) => {
      drawn.current = g
      lineRef.current?.setAttribute("d", smoothPath(g.line))
      const top = clampY(g.bandTop)
      const bottom = clampY(g.bandBottom)
      bandEl?.setAttribute("y", String(top))
      bandEl?.setAttribute("height", String(Math.max(0, bottom - top)))
      for (const [el, y] of [[topEl, g.bandTop], [bottomEl, g.bandBottom], [currentEl, g.currentY]] as const) {
        el?.setAttribute("y1", String(y - 0.5))
        el?.setAttribute("y2", String(y - 0.5))
      }
      if (markerEl) markerEl.style.transform = `translateY(${g.currentY - to.currentY}px)`
      barEls.forEach((bar, i) => {
        const length = g.bars[i] ?? 0
        bar.setAttribute("x", String(width - length))
        bar.setAttribute("width", String(length + 2))
      })
    }
    const finish = () => {
      drawn.current = to
      apply(to)
      markerEl?.style.removeProperty("transform")
    }
    if (skip || !from.line.length || !to.line.length) {
      finish()
      return
    }
    const aligned = alignPolylines(from.line, to.line)
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t
    const state = { t: 0 }
    const frame = () =>
      apply({
        line: aligned.xs.map((x, i) => ({ x, y: lerp(aligned.from[i], aligned.to[i], state.t) })),
        bandTop: lerp(from.bandTop, to.bandTop, state.t),
        bandBottom: lerp(from.bandBottom, to.bandBottom, state.t),
        currentY: lerp(from.currentY, to.currentY, state.t),
        bars: to.bars.map((length, i) => lerp(from.bars[i] ?? length, length, state.t)),
      })
    frame()
    morph.current = animate(state, { t: 1, duration: MORPH, ease: "outExpo", onUpdate: frame, onComplete: finish })
  }, [geometry, width, reduced])
  React.useEffect(
    () => () => {
      morph.current?.cancel()
    },
    [],
  )

  // New ticks or times fade their labels in again.
  const ticksKey = chart.ticks.join(";")
  const timesKey = chart.times.map((tick) => tick.time).join(";")
  const lastLabels = React.useRef({ ticksKey, timesKey })
  useIsomorphicLayoutEffect(() => {
    const before = lastLabels.current
    lastLabels.current = { ticksKey, timesKey }
    if (reduced) return
    if (before.ticksKey !== ticksKey)
      animate(all('[data-slot="price-range-chart-tick"]'), { opacity: [0, 1], translateX: [-4, 0], duration: 450, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
    if (before.timesKey !== timesKey)
      animate(all('[data-slot="price-range-chart-time"] > span'), { opacity: [0, 1], translateY: [4, 0], duration: 450, delay: stagger(30), ease: "outQuad", onComplete: releaseStyles("opacity", "transform") })
  }, [ticksKey, timesKey, reduced])

  const commitRange = (next: [number, number], animated = true) => {
    if (!asset) return
    direct.current = !animated
    if (rangeProp === undefined) setRanges((all) => ({ ...all, [asset.value]: next }))
    onRangeChange?.(next, asset.value)
  }
  const snap = (value: number) => Number((Math.round(value / rangeStep) * rangeStep).toFixed(10))
  const setBound = (bound: "low" | "high", price: number, animated = true) => {
    if (bound === "low") commitRange([Math.min(Math.max(snap(price), 0), Number((high - rangeStep).toFixed(10))), high], animated)
    else commitRange([low, Math.max(snap(price), Number((low + rangeStep).toFixed(10)))], animated)
  }
  const setZoom = (next: number) => {
    if (!asset) return
    setZooms((all) => ({ ...all, [asset.value]: Math.min(Math.max(next, -ZOOM_LIMIT), ZOOM_LIMIT) }))
  }
  const reset = () => {
    if (!asset) return
    setZooms((all) => ({ ...all, [asset.value]: 0 }))
    if (rangeProp === undefined)
      setRanges((all) => {
        const next = { ...all }
        delete next[asset.value]
        return next
      })
    onRangeChange?.(asset.range, asset.value)
  }

  // Pointer positions in the plot's own pixels (the live demo may scale the card with CSS zoom).
  const plotPoint = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.closest('[data-slot="price-range-chart-plot"]')?.getBoundingClientRect()
    if (!box) return { x: 0, y: 0 }
    const scale = box.width / width || 1
    return { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale }
  }
  const nearest = (x: number) => {
    if (!line.length) return null
    let lo = 0
    let hi = line.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (line[mid].x <= x) lo = mid
      else hi = mid
    }
    return x - line[lo].x <= line[hi].x - x ? lo : hi
  }
  const onPlotMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) return
    const { x } = plotPoint(event)
    setHovered(x <= lineWidth + LINE_GAP ? nearest(x) : null)
  }
  const onScrubKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const last = points.length - 1
    if (last < 0) return
    const at = hovered ?? last
    const page = Math.max(1, Math.round(last / 10))
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + page, PageDown: at - page, Home: 0, End: last }[event.key]
    if (event.key === "Escape") {
      setHovered(null)
      return
    }
    if (next === undefined) return
    event.preventDefault()
    setHovered(Math.min(Math.max(next, 0), last))
  }
  const dragTo = (bound: "low" | "high") => ({
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      setDragging(bound)
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragging !== bound) return
      setBound(bound, chart.priceAt(plotPoint(event).y), false)
    },
    onPointerUp: () => setDragging(null),
    onPointerCancel: () => setDragging(null),
  })

  const changeAsset = (next: string) => {
    setHovered(null)
    setAsset(next)
  }
  const tooltip = hoverPoint ? { price: money(hoverPoint.price), time: timeText(hoverPoint.time, "tooltip", chart.unit) } : undefined
  const bandY = clampY(bandTop)
  const bandHeight = Math.max(0, clampY(bandBottom) - bandY)
  const visible = (y: number) => y >= -0.5 && y <= PLOT_HEIGHT + 0.5
  const currentDash = fittedDash(width)

  return (
    <ChartCard ref={root} role="group" aria-label={`${pair} ${title}`} className={cn("w-full gap-1.5 bg-surface-disable", className)} {...props}>
      <div data-slot="price-range-chart-panel" className="flex items-center gap-2.5 overflow-hidden rounded-[20px] bg-surface-white p-3">
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span data-slot="price-range-chart-pair" className="flex shrink-0 items-center [&>[data-slot=coin]]:size-8 [&>[data-slot=coin]:not(:last-child)]:-mr-2.5">
              {pairIcons ?? (
                <>
                  <EthCoin ring />
                  <BtcCoin ring />
                </>
              )}
            </span>
            <p className="typo-heading-01-semibold min-w-0 truncate py-0.5 -my-0.5 text-fg-loud">{pair}</p>
            <button
              type="button"
              aria-label={`About ${pair}`}
              onClick={onInfoClick}
              className="relative size-4 shrink-0 cursor-pointer rounded-full text-icon-soft outline-none transition-colors duration-200 before:absolute before:-inset-2 hover:text-icon-normal focus-visible:ring-2 focus-visible:ring-primary-green-500/40"
            >
              <InfoCircleIcon />
            </button>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {tags.map((tag) => (
                <span key={tag} data-slot="price-range-chart-tag" className="typo-label-01-medium hug-w rounded-full bg-surface-soft px-2 py-1 whitespace-nowrap text-fg-normal">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
        {assets.length > 1 && (
          <ChartSegmentedControl
            aria-label="Show prices for"
            variant="rounded"
            size="fit"
            value={asset?.value}
            onValueChange={changeAsset}
            items={assets.map((option) => ({ value: option.value, label: <span className="flex items-center gap-2">{option.icon}{option.label}</span> }))}
            className="shrink-0 bg-surface-soft p-0.5 [&_[data-slot=chart-segmented-control-item]]:py-2.5 [&_[data-slot=chart-segmented-control-item]]:focus-visible:ring-primary-green-500/40"
          />
        )}
      </div>

      <div data-slot="price-range-chart-panel" className="flex flex-col overflow-hidden rounded-[20px] bg-surface-white">
        {/* Figma draws the 1px Border/Soft line inside the 68px section: 15px of padding under the content, not 16 */}
        <div className="flex items-center gap-2 border-b border-border-soft p-4 pb-[15px]">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <p className="typo-heading-02-semibold min-w-0 truncate leading-[30px] text-fg-loud">{title}</p>
            <button
              type="button"
              aria-label={`About the ${title.toLowerCase()}`}
              onClick={onHelpClick}
              className="relative size-4 shrink-0 cursor-pointer rounded-full text-icon-soft outline-none transition-colors duration-200 before:absolute before:-inset-2 hover:text-icon-normal focus-visible:ring-2 focus-visible:ring-primary-green-500/40"
            >
              <HelpCircleIcon />
            </button>
          </div>
          {periods.length > 1 && (
            <ChartSegmentedControl
              aria-label="Period"
              variant="rounded"
              size="fit"
              value={period?.value}
              onValueChange={(next) => {
                setHovered(null)
                setPeriod(next)
              }}
              items={periods}
              className="shrink-0 [&_[data-slot=chart-segmented-control-item]]:focus-visible:ring-primary-green-500/40"
            />
          )}
          <ChartButton size="icon" corner="rounded" aria-label="Reset the range" onClick={reset} className={RING}>
            <RefreshIcon />
          </ChartButton>
        </div>

        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-2">
            <ChartButton size="icon" corner="rounded" aria-label="Zoom in" disabled={!chart.canZoomIn} onClick={() => setZoom(zoom + 1)} className={cn("[&_svg]:text-icon-normal", RING)}>
              <PlusIcon />
            </ChartButton>
            <ChartButton size="icon" corner="rounded" aria-label="Zoom out" disabled={!chart.canZoomOut} onClick={() => setZoom(zoom - 1)} className={cn("[&_svg]:text-icon-normal", RING)}>
              <MinusIcon />
            </ChartButton>
          </div>
          <p className="typo-label-03-medium min-w-0 truncate text-fg-normal">{caption}</p>
          <div className="flex items-center gap-2">
            <ChartButton size="icon" corner="rounded" aria-label="Full range" onClick={() => commitRange([chart.lo, chart.hi])} className={cn("[&_svg]:text-icon-normal", RING)}>
              <MaximizeIcon />
            </ChartButton>
            <ChartButton size="icon" corner="rounded" aria-label="More options" onClick={onMoreClick} className={cn("[&_svg]:text-icon-normal", RING)}>
              <DotsVerticalIcon />
            </ChartButton>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-4">
          <div className="flex items-start gap-3">
            <div
              ref={plotRef}
              data-slot="price-range-chart-plot"
              className="relative min-w-0 flex-1 touch-pan-y"
              style={{ height: PLOT_HEIGHT }}
              onPointerMove={onPlotMove}
              onPointerDown={(event) => {
                // a tap or a drag across the plot reads the prices on touch screens
                if (event.pointerType !== "mouse") onPlotMove(event)
              }}
              onPointerLeave={() => setHovered(null)}
            >
              <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <defs>
                  <clipPath id={`${ids}-plot`}>
                    <rect x="0" y="0" width={width} height={PLOT_HEIGHT} />
                  </clipPath>
                </defs>
                {/* the range: Primary/Green/green-500 at 8% */}
                <rect
                  ref={bandRef}
                  data-slot="price-range-chart-band"
                  x={0}
                  y={bandY}
                  width={width}
                  height={bandHeight}
                  className="fill-primary-green-500/8"
                  style={{ transformOrigin: `0 ${currentY}px` }}
                />
                {/* Figma's 1px lines sit over [y - 1, y]: the plot's edges in Background/Disable, the bounds in Background/Soft,
                    the current price dashed in Background/Subdued */}
                <line x1={0} x2={width} y1={-0.5} y2={-0.5} className="stroke-surface-disable" />
                <line x1={0} x2={width} y1={PLOT_HEIGHT - 0.5} y2={PLOT_HEIGHT - 0.5} className="stroke-surface-disable" />
                <line x1={width + 0.5} x2={width + 0.5} y1={0} y2={PLOT_HEIGHT} className="stroke-surface-disable" />
                <line ref={topRef} x1={0} x2={width} y1={bandTop - 0.5} y2={bandTop - 0.5} className={cn("stroke-surface-soft", !visible(bandTop) && "opacity-0")} />
                <line ref={bottomRef} x1={0} x2={width} y1={bandBottom - 0.5} y2={bandBottom - 0.5} className={cn("stroke-surface-soft", !visible(bandBottom) && "opacity-0")} />
                <line ref={currentRef} data-slot="price-range-chart-current" x1={0} x2={width} y1={currentY - 0.5} y2={currentY - 0.5} className="stroke-surface-subdued" {...currentDash} />
                <g clipPath={`url(#${ids}-plot)`}>
                  {/* liquidity by price, green inside the range; each bar's right end runs under the clip so only its left end is round */}
                  {bars.map((bar, i) => (
                    <rect
                      key={i}
                      data-slot="price-range-chart-bar"
                      x={width - bar.length}
                      y={bar.y}
                      width={bar.length + 2}
                      height={chart.barThickness}
                      rx={chart.barThickness / 2}
                      className={cn("origin-right transition-[fill] duration-300 [transform-box:fill-box]", bar.inRange ? "fill-primary-green-500" : "fill-surface-base")}
                    />
                  ))}
                  {/* the price: a 2px green-500 line with a soft green drop shadow (Figma: 0 3 3, 40%) */}
                  <path
                    ref={lineRef}
                    data-slot="price-range-chart-line"
                    d={smoothPath(line)}
                    fill="none"
                    strokeWidth={2}
                    className="stroke-primary-green-500 [filter:drop-shadow(0_3px_1.5px_rgb(18_170_76/0.4))]"
                  />
                </g>
                {hoverAt && (
                  <g data-slot="price-range-chart-hover">
                    <line x1={hoverAt.x} x2={hoverAt.x} y1={0} y2={PLOT_HEIGHT} className="stroke-surface-subdued" {...fittedDash(PLOT_HEIGHT)} />
                    <circle cx={hoverAt.x} cy={hoverAt.y} r={4} strokeWidth={2} className="fill-surface-white stroke-primary-green-500" />
                  </g>
                )}
              </svg>

              {line.length > 0 && (
                <span
                  ref={markerRef}
                  aria-hidden
                  data-slot="price-range-chart-marker"
                  className="pointer-events-none absolute"
                  style={{ left: (line[line.length - 1]?.x ?? 0) - MARKER / 2, top: currentY - MARKER / 2, width: MARKER, height: MARKER }}
                >
                  {/* Figma: green-500 with a 3px green-500/25 halo and a soft drop shadow */}
                  <span className="block size-full rounded-full bg-primary-green-500 shadow-[0_4.57px_9.14px_rgb(0_0_0/0.12),0_0_0_3px_rgb(18_170_76/0.25)]" />
                  <span ref={pulseRef} className="absolute inset-0 rounded-full bg-primary-green-500 opacity-0" />
                </span>
              )}

              {/* drag the range's bounds */}
              {(
                [
                  { bound: "high", y: bandTop },
                  { bound: "low", y: bandBottom },
                ] as const
              ).map(({ bound, y }) =>
                visible(y) ? (
                  <div
                    key={bound}
                    aria-hidden
                    data-slot="price-range-chart-handle"
                    className="absolute inset-x-0 z-10 cursor-ns-resize touch-none"
                    style={{ top: y - 0.5 - HANDLE / 2, height: HANDLE }}
                    {...dragTo(bound)}
                  />
                ) : null,
              )}

              <div
                role="slider"
                tabIndex={points.length ? 0 : -1}
                aria-label={`${asset?.label ?? ""} price history`}
                aria-orientation="horizontal"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, points.length - 1)}
                aria-valuenow={hover ?? Math.max(0, points.length - 1)}
                aria-valuetext={
                  points.length
                    ? `${timeText(points[hover ?? points.length - 1].time, "tooltip", chart.unit)}: ${money(points[hover ?? points.length - 1].price)}`
                    : undefined
                }
                data-slot="price-range-chart-scrubber"
                onKeyDown={onScrubKeyDown}
                onFocus={() => setHovered((at) => at ?? points.length - 1)}
                onBlur={() => setHovered(null)}
                className="absolute inset-y-0 left-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-green-500/40"
                style={{ width: lineWidth }}
              />

              {tooltip && (
                <div
                  aria-hidden
                  data-slot="price-range-chart-tooltip"
                  className="pointer-events-none absolute z-20 flex items-center gap-1.5 rounded-xl bg-surface-white px-3 py-2 whitespace-nowrap shadow-[0_0_0_1px_#ececec,0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]"
                  style={{ left: tipLeft, top: tipTop }}
                >
                  <span className="typo-label-03-medium hug-w text-fg-loud">{tooltip.price}</span>
                  <span className="typo-label-02-regular hug-w text-fg-soft">{tooltip.time}</span>
                </div>
              )}
              {tooltip && (
                <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex items-center gap-1.5 whitespace-nowrap">
                  <span className="typo-label-03-medium hug-w">{tooltip.price}</span>
                  <span className="typo-label-02-regular hug-w">{tooltip.time}</span>
                </span>
              )}
            </div>

            {/* Figma "Y Axis Labels": 34px wide, 8px short of the plot's bottom, spread top to bottom. A longer label
              ("$17.5K") runs into the padding, so zooming never resizes the plot. */}
            <div aria-hidden className="flex w-[34px] shrink-0 flex-col justify-between self-stretch pb-2">
              {chart.ticks.map((tick) => (
                <span key={tick} data-slot="price-range-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
                  {formatCompactCurrency(tick, { locale, currency })}
                </span>
              ))}
            </div>
          </div>

          <div aria-hidden className="relative h-3.5">
            {chart.times.map((tick) => (
              <span key={tick.time} data-slot="price-range-chart-time" className="absolute top-0" style={{ left: tick.x }}>
                <span className="typo-label-02-regular block -translate-x-1/2 whitespace-nowrap text-fg-soft">{timeText(tick.time, "axis", chart.unit)}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 p-4">
          <RangeStat
            label={lowLabel}
            value={money(low)}
            change={lowChange}
            changeText={percent(lowChange)}
            valueRef={lowRef}
            changeRef={lowChangeRef}
            onDecrease={() => setBound("low", low - rangeStep)}
            onIncrease={() => setBound("low", low + rangeStep)}
            canDecrease={low > 0}
            canIncrease={low + rangeStep < high}
          />
          <RangeStat
            label={highLabel}
            value={money(high)}
            change={highChange}
            changeText={percent(highChange)}
            valueRef={highRef}
            changeRef={highChangeRef}
            onDecrease={() => setBound("high", high - rangeStep)}
            onIncrease={() => setBound("high", high + rangeStep)}
            canDecrease={high - rangeStep > low}
            canIncrease
          />
        </div>
      </div>
    </ChartCard>
  )
}

export {
  BtcCoin,
  EthCoin,
  PriceRangeChart,
  samplePriceRangeAssets,
  samplePriceRangePeriods,
  type PriceRangeAsset,
  type PriceRangeChartProps,
  type PriceRangeLiquidity,
  type PriceRangePeriod,
  type PricePoint,
}
