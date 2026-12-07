"use client"

import { animate, stagger, utils, type AnimationParams, type JSAnimation } from "animejs"
import * as React from "react"

import { ChartButton } from "@/components/ui/chart-button"
import { ChartCard } from "@/components/ui/chart-card"
import { ChartChangeBadge } from "@/components/ui/chart-change-badge"
import { RefreshIcon, TriangleDownIcon, TriangleUpIcon } from "@/components/ui/chart-icons"
import { ChartTooltipLines } from "@/components/ui/chart-tooltip-lines"
import { releaseStyles, useChartEntrance, useCountUp, useIsomorphicLayoutEffect, useReducedMotion } from "@/hooks/use-chart-motion"
import { useChartSize } from "@/hooks/use-chart-size"
import { formatCompactCurrency, formatCurrency, formatNumber, formatPercent } from "@/lib/chart-format"
import { fittedDash, niceTicks } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

/** A coin you hold: a bar on the chart with the coin under it. */
type YourAssetHolding = {
  /** The ticker ("BTC"). BTC, ETH, ADA, USDT, USDC, BNB, TRX and DOT bring their logo; others get a lettered disc. */
  symbol: string
  name: string
  /** What the holding is worth: the bar. */
  value: number
  /** Your own logo for the coin (drawn 28px under the bar and 20px in the list). */
  icon?: React.ReactNode
}

/** A pill of the live ticker. */
type YourAssetQuote = {
  symbol: string
  price: number
  /** The price's change in percent: green and up from zero, red and down below. */
  change: number
}

/** A tile under the chart. */
type YourAssetStat = {
  label: string
  value: number
  /** Change in percent ("4.52" → ↑ 4.52% in green, negative values in red). */
  change: number
  changeLabel?: string
}

/** A row of the list under the tiles. */
type YourAssetDeposit = {
  symbol: string
  name: string
  /** In the coin itself ("0.00836" BTC). */
  amount: number
  icon?: React.ReactNode
}

type YourAssetChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  title?: string
  /** The soft line under the title. */
  description?: string
  /** The soft text before the refresh button ("Updating in 5 min"). */
  status?: React.ReactNode
  /** Called by the refresh button (its arrows spin). */
  onRefresh?: () => void
  /** The live ticker's pills, in order. It scrolls when they don't fit. */
  quotes?: YourAssetQuote[]
  /** A grey pill after the quotes ("12% YoY Growth"); none when empty. */
  quotesNote?: string
  /** The bars, left to right. */
  holdings?: YourAssetHolding[]
  /** The y-axis values, lowest first. Five round values from zero by default. */
  ticks?: number[]
  /** The tiles under the chart (two in Figma). */
  stats?: YourAssetStat[]
  /** The list under the tiles. */
  deposits?: YourAssetDeposit[]
  /** The list's name for screen readers. */
  depositsLabel?: string
  locale?: string
  currency?: string
}

type BarShape = { center: number; left: number; top: number; height: number }

// Figma geometry ("Your Asset Chart" 1473:88345)
const PLOT_WIDTH = 593
const PLOT_HEIGHT = 244
const BASE = 244 // the $0 line: Figma's 1px line covers [243, 244]
const GRID_TOP = 8 // the highest tick's dashed line is centred 8px down
const BAR_BOTTOM = 240 // the bars stand 4px above the $0 line: a bar's top marks its value
const BAR_WIDTH = 16
const DOT_INSET = 2 // the orange dot sits 2px inside the bar's top
const COIN = 28
const CELL_START = -8 // the coins' equal cells start 8px left of the plot (the label column is 2px from them, 10px from the plot)
const CELL_GAP = 2
const GRID_DASH = { dash: 4, gap: 4 }
const TIP_GAP = 8 // between the bar and the tooltip
const TIP_PADDING_X = 24 // the dark tooltip's padding: 8px left, 16px right
const TIP_PADDING_Y = 16 // and 8px top and bottom
const TICKER_GAP = 12
const TICKER_SPEED = 32 // px per second
const RING = "focus-visible:ring-primary-orange-500/40" // the card's focus rings are orange, like its bars
const BARS_AT = 320
const BAR_STAGGER = 70
const GROW = 900

// The bars as drawn: each top on the $0–$20M axis (236px over the 20M, the $0 line at 244).
const sampleYourAssetHoldings: YourAssetHolding[] = [
  { symbol: "BTC", name: "Bitcoin", value: 8_644_067.8 },
  { symbol: "ETH", name: "Ethereum", value: 7_457_627.12 },
  { symbol: "ADA", name: "Cardano", value: 9_406_779.66 },
  { symbol: "USDT", name: "Tether", value: 6_271_186.44 },
  { symbol: "USDC", name: "USD Coin", value: 13_983_050.85 },
  { symbol: "BNB", name: "BNB", value: 11_271_186.44 },
  { symbol: "TRX", name: "TRON", value: 15_932_203.39 },
  { symbol: "DOT", name: "Polkadot", value: 6_271_186.44 },
]

// Figma's pills; the sub-dollar prices it writes "$0,972.00" are $0.9720 and so on.
const sampleYourAssetQuotes: YourAssetQuote[] = [
  { symbol: "DOGE", price: 0.178, change: -4.2 },
  { symbol: "ETH", price: 1249, change: 13 },
  { symbol: "BNB", price: 1985, change: 10 },
  { symbol: "USDT", price: 0.972, change: -0.9 },
  { symbol: "XRP", price: 0.104, change: 2 },
]

const sampleYourAssetStats: YourAssetStat[] = [
  { label: "Deposit", value: 8937.08, change: 4.52, changeLabel: "vs last month" },
  { label: "Withdrawal", value: 3746.91, change: -0.64, changeLabel: "vs last month" },
]

const sampleYourAssetDeposits: YourAssetDeposit[] = [
  { symbol: "BTC", name: "Bitcoin", amount: 0.00836 },
  { symbol: "USDT", name: "Tether", amount: 2.7368 },
  { symbol: "ETH", name: "Ethereum", amount: 6.8375 },
]

/** Where each holding stands at a plot width: centred over its coin's cell, its top at its value. */
function layoutBars(holdings: YourAssetHolding[], ticks: number[], width: number) {
  const n = holdings.length
  const top = ticks[ticks.length - 1] ?? 0
  const y = (value: number) => (top > 0 ? BASE - (Math.max(0, value) / top) * (BASE - GRID_TOP) : BASE)
  const cell = n ? (width - CELL_START - (n - 1) * CELL_GAP) / n : width
  const bars: BarShape[] = holdings.map((holding, i) => {
    const center = CELL_START + cell / 2 + i * (cell + CELL_GAP)
    // a bar's left on whole pixels, so its edges stay sharp as in Figma (the coins keep their exact centres)
    const barTop = Math.min(y(holding.value), BAR_BOTTOM - BAR_WIDTH)
    return { center, left: Math.round(center - BAR_WIDTH / 2), top: barTop, height: BAR_BOTTOM - barTop }
  })
  return { y, bars }
}

/** The decimals a number is written with ("0.00836" → 5), for amounts that count up at a fixed width. */
function decimalsOf(value: number) {
  const text = String(value)
  if (text.includes("e-")) return Math.min(8, Number(text.split("e-")[1]) + (text.split("e-")[0].split(".")[1]?.length ?? 0))
  return Math.min(8, text.split(".")[1]?.length ?? 0)
}

/** A coin's disc and glyph (the Figma file's crypto logos, 28px grid), filled with the coin's brand colour. */
const COINS: Record<string, { color: string; paths: { d: string; opacity?: number; evenOdd?: boolean }[] }> = {
  BTC: {
    color: "#f7931a",
    paths: [
      {
        evenOdd: true,
        d: "M9.94985 6.39295L13.1673 7.25458L13.8864 4.57422L15.4951 5.01076L14.804 7.5804L16.1162 7.93295L16.8086 5.33531L18.4453 5.77313L17.7402 8.38476C17.7402 8.38476 20.4129 8.97658 21.0417 11.1504C21.6704 13.3242 19.6595 14.4659 19.0384 14.5091C19.0384 14.5091 21.3802 15.7933 20.5759 18.3197C19.7715 20.846 17.3024 21.2979 14.7048 20.7188L13.9997 23.4271L12.3629 22.9893L13.082 20.3229L11.7839 19.9691L11.0648 22.6546L9.44076 22.218L10.1611 19.5453L6.8584 18.6544L7.69076 16.8064C7.69076 16.8064 8.6224 17.0609 8.97494 17.1449C9.32749 17.2289 9.55403 16.8624 9.65331 16.4959C9.75258 16.1293 11.248 10.0546 11.3893 9.5544C11.5306 9.05422 11.4733 8.66349 10.8802 8.50949C10.2871 8.35549 9.48022 8.11495 9.48022 8.11495L9.94985 6.39295ZM13.1953 14.4379L12.3044 17.9799C12.3044 17.9799 16.722 19.5746 17.2871 17.3308C17.8522 15.0869 13.1953 14.4379 13.1953 14.4379ZM13.6051 12.7579L14.4795 9.5124C14.4795 9.5124 18.262 10.1895 17.7962 11.9955C17.3304 13.8015 15.1006 13.1091 13.6051 12.7579Z",
      },
    ],
  },
  ETH: {
    color: "#627eea",
    paths: [
      { d: "M14.4355 3.5V11.2613L20.9954 14.1925L14.4355 3.5Z", opacity: 0.602 },
      { d: "M14.4357 3.5L7.875 14.1925L14.4357 11.2613V3.5Z" },
      { d: "M14.4355 19.2221V24.4957L20.9998 15.4141L14.4355 19.2221Z", opacity: 0.602 },
      { d: "M14.4357 24.4957V19.2212L7.875 15.4141L14.4357 24.4957Z" },
      { d: "M14.4355 18.0011L20.9954 14.1922L14.4355 11.2627V18.0011Z", opacity: 0.2 },
      { d: "M7.875 14.1922L14.4357 18.0011V11.2627L7.875 14.1922Z", opacity: 0.602 },
    ],
  },
  ADA: {
    color: "#0d1e30",
    paths: [
      {
        d: "M13.759 5.30214C14.1781 5.08601 14.69 5.58564 14.4677 5.99776C14.3374 6.33376 13.8465 6.42301 13.5962 6.16664C13.3311 5.92164 13.4177 5.43514 13.759 5.30126V5.30214ZM9.24836 5.77989C9.50299 5.67664 9.82586 5.90589 9.79961 6.17976C9.82586 6.47551 9.45836 6.69426 9.19848 6.55339C8.85461 6.42214 8.89399 5.87264 9.24836 5.77989ZM18.4866 6.56126C18.0885 6.51401 18.0255 5.89801 18.4079 5.77376C18.7054 5.63201 18.9784 5.89889 19.0221 6.17626C18.9591 6.41251 18.7579 6.62951 18.4866 6.56126ZM10.2747 7.66814C10.7009 7.40301 11.3081 7.79764 11.2425 8.28501C11.2206 8.77589 10.5574 9.06114 10.1829 8.72864C9.82061 8.46789 9.87574 7.86939 10.2747 7.66814ZM16.776 7.94989C16.9659 7.46864 17.7359 7.45289 17.952 7.92189C18.1664 8.28676 17.903 8.73914 17.5224 8.86339C17.0175 8.95614 16.5389 8.41889 16.776 7.94989ZM13.2156 8.83626C13.2112 8.42151 13.5945 8.11351 13.9944 8.08464C14.2604 8.13714 14.5491 8.24826 14.6629 8.51164C14.8755 8.87564 14.6865 9.37526 14.3041 9.54239C14.1291 9.63864 13.9209 9.60276 13.7301 9.59139C13.4387 9.45139 13.1929 9.17401 13.2156 8.83626ZM6.50786 9.44001C6.89724 9.20376 7.42224 9.63251 7.27436 10.049C7.19386 10.4086 6.70211 10.5548 6.42124 10.3255C6.12111 10.1103 6.16836 9.59314 6.50874 9.43914L6.50786 9.44001ZM20.9121 9.43826C21.242 9.18626 21.7871 9.47589 21.7469 9.88539C21.7696 10.259 21.298 10.5416 20.9707 10.3491C20.6102 10.189 20.5726 9.64301 20.9121 9.43914V9.43826ZM15.1021 10.1829C15.6464 9.99039 16.2939 10.2205 16.6036 10.6991C17.0131 11.2828 16.7961 12.1718 16.16 12.5069C15.502 12.9033 14.5404 12.5681 14.2962 11.8436C14.0206 11.1961 14.4231 10.3859 15.1012 10.1829H15.1021ZM11.9057 10.2468C12.5095 9.96676 13.3224 10.2013 13.6137 10.8085C13.9567 11.4 13.6916 12.2234 13.0782 12.5288C12.464 12.8726 11.5969 12.6119 11.3002 11.9775C10.9669 11.3633 11.2626 10.5294 11.9057 10.2468ZM8.70586 11.3221C8.75224 10.9398 9.11886 10.6904 9.48899 10.6641C9.68201 10.6845 9.86241 10.7698 10.0007 10.906C10.139 11.0422 10.2269 11.2213 10.2502 11.414C10.224 11.8078 9.91511 12.191 9.49161 12.1893C9.02524 12.2286 8.61661 11.7719 8.70586 11.3221ZM18.1576 10.7481C18.6362 10.4743 19.3004 10.8724 19.2794 11.4131C19.3117 11.9863 18.5767 12.3896 18.1007 12.0536C17.6055 11.7736 17.644 10.9861 18.1576 10.7481ZM10.6064 12.7668C11.1646 12.6154 11.8051 12.8744 12.079 13.3801C12.3791 13.8894 12.2566 14.5964 11.7902 14.9709C11.1909 15.5186 10.0875 15.2981 9.76899 14.5509C9.40236 13.8658 9.84774 12.947 10.6055 12.7659L10.6064 12.7668ZM16.6675 12.7641C17.2109 12.611 17.8496 12.8166 18.1419 13.304C18.5286 13.8614 18.344 14.6935 17.7691 15.0523C17.1654 15.4696 16.2326 15.2509 15.9001 14.5981C15.4976 13.9235 15.9027 12.9698 16.6675 12.7641ZM7.00749 13.3994C7.49049 13.22 8.02599 13.7441 7.82999 14.2158C7.71099 14.6445 7.09586 14.8038 6.77824 14.487C6.40636 14.1895 6.54374 13.5289 7.00749 13.3994ZM20.1054 14.0836C20.0963 13.891 20.1636 13.7026 20.2928 13.5594C20.4219 13.4162 20.6023 13.3297 20.7949 13.3189C21.1256 13.3714 21.4476 13.6339 21.4214 13.9883C21.452 14.4564 20.8789 14.774 20.4729 14.5544C20.283 14.459 20.1859 14.2674 20.1054 14.0836ZM4.63186 13.6321C4.92236 13.507 5.28199 13.7546 5.21549 14.0723C5.19974 14.4319 4.65986 14.571 4.46211 14.27C4.28711 14.0609 4.39211 13.7398 4.63186 13.6313V13.6321ZM22.9622 13.6243C23.167 13.4816 23.496 13.584 23.5765 13.8194C23.7139 14.0766 23.4619 14.4284 23.1679 14.3855C22.7549 14.4223 22.6219 13.8036 22.9622 13.6243ZM12.1849 15.3506C12.9496 15.1555 13.7721 15.7829 13.7774 16.5581C13.8264 17.3413 13.0161 18.0351 12.2339 17.8549C11.6284 17.7586 11.1532 17.1846 11.1734 16.5835C11.1716 16.0078 11.6126 15.4723 12.1849 15.3506ZM15.2141 15.3498C15.9902 15.1363 16.8372 15.775 16.825 16.5678C16.8661 17.336 16.0812 18.0071 15.3147 17.854C14.5929 17.763 14.0609 16.9834 14.2621 16.2939C14.3636 15.8354 14.7539 15.4626 15.2141 15.3489V15.3498ZM9.37261 15.8266C9.90986 15.7365 10.4139 16.3254 10.196 16.8276C10.0367 17.3631 9.24574 17.5075 8.89574 17.0709C8.48624 16.6509 8.79249 15.8844 9.37261 15.8266ZM18.2574 15.8503C18.7369 15.6525 19.3249 16.0603 19.2881 16.5721C19.3074 17.1348 18.5811 17.5233 18.113 17.1943C17.5819 16.8994 17.679 16.0305 18.2574 15.8503ZM20.7406 18.3003C20.5534 17.9564 20.8937 17.5005 21.2831 17.5644C21.4756 17.5609 21.6112 17.7105 21.7346 17.8365C21.76 18.0404 21.8029 18.2836 21.6305 18.4403C21.3969 18.7316 20.8675 18.6485 20.7406 18.3003ZM6.50611 17.6598C6.86924 17.4226 7.39161 17.777 7.30936 18.1935C7.26561 18.5636 6.79311 18.7745 6.48249 18.5645C6.14824 18.3746 6.16049 17.833 6.50611 17.6598ZM13.675 18.4324C14.1501 18.2268 14.7556 18.6336 14.7101 19.1481C14.7451 19.7169 13.997 20.1106 13.5324 19.7694C13.0161 19.4763 13.1027 18.6135 13.675 18.4324ZM10.3552 19.1945C10.7595 18.9854 11.302 19.3468 11.2652 19.793C11.2775 20.1588 10.9152 20.4703 10.5477 20.416C10.2441 20.4099 10.0464 20.1413 9.94836 19.8866C9.95361 19.6093 10.07 19.3004 10.3552 19.1954V19.1945ZM17.0805 19.2015C17.497 18.9478 18.0885 19.3118 18.0491 19.7878C18.0596 20.2865 17.3911 20.605 17.0035 20.2778C16.629 20.0214 16.6745 19.4054 17.0805 19.2015ZM18.2504 22.0453C18.0649 21.7705 18.2827 21.4389 18.5829 21.3759C18.8252 21.424 19.0816 21.6034 19.03 21.8781C18.995 22.2518 18.4402 22.3655 18.2504 22.0461V22.0453ZM8.96574 21.8064C9.03924 21.5876 9.21774 21.3715 9.47936 21.4284C9.85998 21.4546 9.97286 22.0199 9.63949 22.194C9.34024 22.3926 8.99199 22.1205 8.96574 21.8064ZM13.4457 22.0575C13.5184 21.7338 13.9427 21.5771 14.2227 21.7486C14.4082 21.8274 14.4625 22.0304 14.5097 22.2036C14.4848 22.2936 14.4614 22.3841 14.4397 22.4749C14.3251 22.6079 14.1772 22.7418 13.9865 22.7374C13.6321 22.7785 13.3119 22.3839 13.4449 22.0575H13.4457Z",
      },
    ],
  },
  USDT: {
    color: "#26a17b",
    paths: [
      {
        evenOdd: true,
        d: "M15.6819 15.2103V15.2085C15.5857 15.2155 15.0896 15.2453 13.9827 15.2453C13.0989 15.2453 12.4768 15.219 12.2581 15.2085V15.2112C8.85607 15.0615 6.31682 14.4692 6.31682 13.7604C6.31682 13.0525 8.85607 12.4602 12.2581 12.3079V14.6214C12.4803 14.6372 13.1173 14.6748 13.9976 14.6748C15.0537 14.6748 15.5831 14.631 15.6819 14.6223V12.3097C19.0769 12.461 21.6101 13.0534 21.6101 13.7604C21.6101 14.4692 19.0769 15.0598 15.6819 15.2103ZM15.6819 12.069V9.9988H20.4192V6.8418H7.52082V9.9988H12.2581V12.0682C8.40807 12.2449 5.5127 13.0079 5.5127 13.9214C5.5127 14.8349 8.40807 15.597 12.2581 15.7747V22.4089H15.6819V15.7729C19.5258 15.5962 22.4142 14.834 22.4142 13.9214C22.4142 13.0088 19.5258 12.2467 15.6819 12.069Z",
      },
    ],
  },
  USDC: {
    color: "#2775ca",
    paths: [
      {
        d: "M17.8496 16.2164C17.8496 14.1801 16.6253 13.4737 14.1753 13.1822C12.424 12.9493 12.0753 12.4822 12.0753 11.6664C12.0753 10.8506 12.6582 10.3237 13.824 10.3237C14.8753 10.3237 15.4582 10.6737 15.7496 11.5493C15.7809 11.6337 15.8374 11.7064 15.9114 11.7576C15.9854 11.8088 16.0733 11.8361 16.1633 11.8357H17.0962C17.1502 11.8371 17.204 11.8275 17.2542 11.8074C17.3044 11.7874 17.35 11.7574 17.3882 11.7191C17.4264 11.6809 17.4564 11.6353 17.4765 11.5851C17.4965 11.5349 17.5061 11.4812 17.5047 11.4271V11.3699C17.392 10.7376 17.0736 10.1603 16.5991 9.72763C16.1245 9.29494 15.5203 9.03112 14.8804 8.97715V7.57715C14.8804 7.34424 14.7047 7.16987 14.4133 7.11133H13.5376C13.3047 7.11133 13.1304 7.28569 13.0718 7.57715V8.92369C11.3167 9.16296 10.2082 10.3237 10.2082 11.7822C10.2082 13.7079 11.3753 14.4664 13.8253 14.7579C15.4582 15.0493 15.9889 15.3942 15.9889 16.3322C15.9889 17.2702 15.1731 17.9079 14.0645 17.9079C12.5474 17.9079 12.0282 17.2715 11.8474 16.3908C11.8308 16.2924 11.7801 16.203 11.7043 16.1381C11.6285 16.0732 11.5323 16.037 11.4325 16.0357H10.436C10.382 16.0345 10.3283 16.0442 10.2782 16.0643C10.2281 16.0844 10.1826 16.1145 10.1444 16.1526C10.1062 16.1908 10.0762 16.2363 10.0561 16.2865C10.036 16.3366 10.0262 16.3903 10.0274 16.4442V16.5028C10.2616 17.9613 11.1945 19.0113 13.1202 19.3028V20.7028C13.1202 20.9357 13.2945 21.1113 13.586 21.1699H14.4616C14.6945 21.1699 14.8702 20.9942 14.9274 20.7028V19.3028C16.6774 19.0113 17.8445 17.7857 17.8445 16.2113L17.8496 16.2164Z",
      },
      {
        d: "M11.0242 22.3415C9.34576 21.7259 7.89679 20.6097 6.87318 19.144C5.84957 17.6782 5.30066 15.9336 5.30066 14.1458C5.30066 12.358 5.84957 10.6133 6.87318 9.14754C7.89679 7.68179 9.34576 6.56567 11.0242 5.95003C11.1362 5.9016 11.2303 5.81938 11.2932 5.71486C11.3562 5.61035 11.385 5.48878 11.3755 5.36713V4.55003C11.3833 4.44286 11.3521 4.33647 11.2875 4.25058C11.2229 4.16469 11.1294 4.10513 11.0242 4.08294C10.9421 4.07438 10.8596 4.09512 10.7913 4.14149C8.66764 4.81648 6.81386 6.14975 5.4983 7.94831C4.18273 9.74687 3.47363 11.9174 3.47363 14.1458C3.47363 16.3741 4.18273 18.5447 5.4983 20.3432C6.81386 22.1418 8.66764 23.475 10.7913 24.15C10.8398 24.1782 10.8943 24.1945 10.9503 24.1976C11.0063 24.2006 11.0622 24.1904 11.1135 24.1676C11.1648 24.1449 11.21 24.1104 11.2453 24.0668C11.2807 24.0233 11.3052 23.972 11.3169 23.9171C11.3755 23.8586 11.3755 23.8 11.3755 23.6829V22.8671C11.3755 22.6915 11.1998 22.4586 11.0242 22.3415ZM17.2084 4.14149C17.1598 4.11331 17.1052 4.09707 17.0491 4.09408C16.993 4.09109 16.9371 4.10146 16.8857 4.12431C16.8344 4.14717 16.7893 4.18187 16.754 4.22557C16.7187 4.26926 16.6943 4.3207 16.6827 4.37567C16.6255 4.43294 16.6255 4.49149 16.6255 4.60858V5.4244C16.6353 5.54204 16.672 5.65587 16.7326 5.75714C16.7933 5.8584 16.8764 5.94442 16.9755 6.00858C18.6539 6.62421 20.1029 7.74034 21.1265 9.20609C22.1501 10.6718 22.699 12.4165 22.699 14.2043C22.699 15.9921 22.1501 17.7368 21.1265 19.2025C20.1029 20.6683 18.6539 21.7844 16.9755 22.4C16.8636 22.4485 16.7697 22.5308 16.7069 22.6353C16.6442 22.7399 16.6157 22.8614 16.6255 22.9829V23.8C16.6176 23.907 16.6487 24.0133 16.713 24.0991C16.7773 24.185 16.8706 24.2447 16.9755 24.2671C17.0576 24.2757 17.1401 24.255 17.2084 24.2086C19.3312 23.5243 21.1823 22.1843 22.4954 20.3813C23.8085 18.5784 24.5159 16.4055 24.5159 14.175C24.5159 11.9446 23.8085 9.77167 22.4954 7.96874C21.1823 6.16582 19.3312 4.82582 17.2084 4.14149Z",
      },
    ],
  },
  BNB: {
    color: "#f3ba2f",
    paths: [
      {
        d: "M10.6015 12.6035L14 9.205L17.4002 12.6053L19.3778 10.6277L14 5.25L8.624 10.626L10.6015 12.6035ZM5.25 14L7.2275 12.0225L9.205 14L7.2275 15.9775L5.25 14ZM10.6015 15.3965L14 18.795L17.4002 15.3947L19.3778 17.3714L14 22.75L8.624 17.374L8.62137 17.3714L10.6015 15.3965ZM18.795 14L20.7725 12.0225L22.75 14L20.7725 15.9775L18.795 14ZM16.0055 13.9983H16.0073V14L14 16.0073L11.9954 14.0035L11.9919 14L11.9954 13.9974L12.3462 13.6456L12.5169 13.475L14 11.9928L16.0064 13.9991L16.0055 13.9983Z",
      },
    ],
  },
  TRX: {
    color: "#ef0027",
    paths: [
      {
        d: "M19.1905 8.67361L6.5625 6.34961L13.2081 23.0726L22.4682 11.7904L19.1905 8.67361ZM18.9875 9.69736L20.9195 11.534L15.6363 12.4904L18.9875 9.69736ZM14.4882 12.2987L8.91975 7.68048L18.0215 9.35523L14.4882 12.2987ZM14.0919 13.116L13.1836 20.6235L8.288 8.30086L14.0919 13.1151V13.116ZM14.9319 13.5141L20.783 12.4554L14.0718 20.6305L14.9319 13.5141Z",
      },
    ],
  },
  DOT: {
    color: "#e6007a",
    paths: [
      {
        d: "M14.2377 5.79688C10.9941 5.79688 8.34375 8.43237 8.34375 11.6909C8.34375 12.3463 8.45225 12.9859 8.65525 13.6089C8.72711 13.8146 8.87685 13.9838 9.07224 14.0802C9.26763 14.1766 9.49306 14.1924 9.7 14.1243C9.90552 14.0522 10.0746 13.9024 10.1708 13.707C10.267 13.5117 10.2827 13.2863 10.2145 13.0795C10.0434 12.5938 9.9642 12.0805 9.98087 11.5658C10.043 9.36775 11.821 7.55825 14.0199 7.44975C14.5959 7.41949 15.172 7.50671 15.7132 7.70611C16.2544 7.90551 16.7494 8.21292 17.168 8.60964C17.5867 9.00637 17.9203 9.48411 18.1485 10.0138C18.3767 10.5435 18.4948 11.1141 18.4955 11.6909C18.4942 12.7756 18.0786 13.8188 17.3337 14.6073C16.5888 15.3958 15.5709 15.87 14.488 15.9329C14.488 15.9329 13.6611 15.9792 13.256 16.0422C13.053 16.0729 12.8972 16.1044 12.7879 16.1201C12.7406 16.1359 12.6942 16.0886 12.7091 16.0414L12.85 15.3562L13.6139 11.8318C13.6584 11.621 13.6179 11.4012 13.5013 11.2202C13.3846 11.0391 13.2012 10.9114 12.9909 10.8649C12.78 10.8204 12.5601 10.861 12.379 10.9778C12.1979 11.0947 12.0703 11.2783 12.024 11.4887C12.024 11.4887 10.1839 20.0655 10.1681 20.1591C10.1236 20.37 10.1642 20.5899 10.2811 20.771C10.3979 20.9521 10.5815 21.0797 10.792 21.126C11.0029 21.1705 11.2228 21.1299 11.4038 21.0131C11.5849 20.8962 11.7125 20.7126 11.7589 20.5021C11.7737 20.4085 12.024 19.2701 12.024 19.2701C12.1126 18.8528 12.3279 18.4729 12.6405 18.1826C12.9531 17.8922 13.3477 17.7055 13.7705 17.6479C14.0764 17.6144 14.383 17.5884 14.6901 17.57C16.1706 17.4546 17.5532 16.7853 18.562 15.6956C19.5708 14.6059 20.1316 13.1759 20.1326 11.6909C20.1326 8.43237 17.4814 5.79688 14.2377 5.79688ZM14.6586 19.3637C14.5317 19.3364 14.4005 19.3345 14.2728 19.3581C14.1451 19.3818 14.0233 19.4305 13.9146 19.5016C13.8059 19.5726 13.7123 19.6646 13.6394 19.772C13.5664 19.8795 13.5155 20.0003 13.4896 20.1276C13.3802 20.6579 13.7084 21.1881 14.2535 21.2975C14.3806 21.325 14.5119 21.327 14.6397 21.3033C14.7676 21.2797 14.8895 21.2309 14.9983 21.1597C15.1072 21.0886 15.2008 20.9965 15.2737 20.8889C15.3467 20.7812 15.3976 20.6602 15.4234 20.5327C15.5319 19.9876 15.2046 19.4722 14.6586 19.3637Z",
      },
    ],
  },
}

/** A coin logo at `size` px: the built-in one for its symbol, a lettered grey disc for others. */
function CoinLogo({ symbol, size = COIN, className }: { symbol: string; size?: number; className?: string }) {
  const coin = COINS[symbol.toUpperCase()]
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden data-slot="coin" className={cn("shrink-0", className)}>
      <circle cx={14} cy={14} r={14} fill={coin?.color ?? "var(--fg-soft)"} />
      {coin ? (
        coin.paths.map((path, i) => <path key={i} d={path.d} fill="#fff" fillOpacity={path.opacity} fillRule={path.evenOdd ? "evenodd" : undefined} clipRule={path.evenOdd ? "evenodd" : undefined} />)
      ) : (
        <text x={14} y={14} dy="0.35em" textAnchor="middle" fill="#fff" fontSize={13} fontWeight={600}>
          {symbol.slice(0, 1).toUpperCase()}
        </text>
      )}
    </svg>
  )
}

/** A pill of the ticker: the symbol, the price, an arrow and the change in brackets, coloured by its sign. */
function QuotePill({ quote, price, change }: { quote: YourAssetQuote; price: string; change: string }) {
  const down = quote.change < 0
  const tone = down ? "text-error-500" : "text-primary-green-500"
  return (
    <span
      data-slot="your-asset-chart-quote"
      className="flex shrink-0 items-center gap-1 rounded-full border border-border-soft bg-surface-disable px-[7px] py-[5px] typo-label-01-medium whitespace-nowrap"
    >
      {/* hug-w: whole-pixel widths, like Figma's text boxes */}
      <span className="hug-w text-fg-normal">{quote.symbol} :</span>
      <span className="hug-w text-fg-soft">{price}</span>
      {down ? <TriangleDownIcon className={cn("shrink-0", tone)} /> : <TriangleUpIcon className={cn("shrink-0", tone)} />}
      <span className={cn("flex", tone)}>
        <span className="hug-w">(</span>
        <span className="hug-w">{change}</span>
        <span className="hug-w">)</span>
      </span>
    </span>
  )
}

/** A tile under the chart: the label, the amount (counting to new values) and its change. */
function StatTile({ stat, money, percent }: { stat: YourAssetStat; money: (value: number) => string; percent: (value: number) => string }) {
  const valueRef = React.useRef<HTMLParagraphElement>(null)
  const changeRef = React.useRef<HTMLSpanElement>(null)
  useCountUp(valueRef, stat.value, money, { duration: 900 })
  useCountUp(changeRef, stat.change, percent, { duration: 900 })
  return (
    <div data-slot="your-asset-chart-stat" className="flex min-w-0 flex-1 flex-col gap-3 overflow-hidden rounded-2xl bg-surface-disable p-4">
      <p className="typo-label-02-medium -my-0.5 max-w-full truncate py-0.5 text-fg-soft">{stat.label}</p>
      {/* the Figma text box is 30px tall for the 24px style, which centres the glyphs 3px lower */}
      <p ref={valueRef} data-slot="your-asset-chart-stat-value" data-value={stat.value} className="typo-heading-02-semibold hug-w leading-[30px] whitespace-nowrap text-fg-loud">
        {money(stat.value)}
      </p>
      <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
        <ChartChangeBadge value={stat.change} format={percent} valueRef={changeRef} valueClassName="whitespace-nowrap" />
        {stat.changeLabel && <span className="typo-label-02-medium hug-w min-w-0 truncate text-fg-soft">{stat.changeLabel}</span>}
      </div>
    </div>
  )
}

/**
 * "Your Asset Chart" from the Keitoto library: a live ticker of coin prices under the title (it scrolls when the pills
 * don't fit, fading out at both ends), the value of each coin you hold as a capsule bar with an orange dot on a $
 * axis, the coins' logos under their bars, two tiles (Deposit and Withdrawal, with their change against last month) and
 * the latest deposits. Hover, touch or the arrow keys pick a coin: the other bars fade back, its logo grows and a dark
 * tooltip gives its value, and its deposit row lights up (hovering a row picks its coin too). Animated with anime.js:
 * the header comes in and the pills slide in before the ticker starts scrolling, the grid draws across, the bars grow
 * from the bottom one after another with their dots and coins popping, and the tiles and rows count up; new values
 * grow or shrink the bars, and the refresh button spins.
 */
function YourAssetChart({
  title = "Your Asset",
  description = "Live asset performance tracking",
  status = "Updating in 5 min",
  onRefresh,
  quotes = sampleYourAssetQuotes,
  quotesNote = "12% YoY Growth",
  holdings = sampleYourAssetHoldings,
  ticks: ticksProp,
  stats = sampleYourAssetStats,
  deposits = sampleYourAssetDeposits,
  depositsLabel = "Recent deposits",
  locale = "en-US",
  currency = "USD",
  className,
  ...props
}: YourAssetChartProps) {
  const n = holdings.length
  // the axis starts at zero (the bars are measured from it): custom ticks get a $0 if they lack one
  const ticks = React.useMemo(
    () =>
      ticksProp?.length
        ? [...new Set([0, ...ticksProp.filter((tick) => tick > 0)])].sort((a, b) => a - b)
        : niceTicks(0, Math.max(0, ...holdings.map((holding) => holding.value)), 5),
    [ticksProp, holdings],
  )
  const [plotRef, plot] = useChartSize<HTMLDivElement>({ width: PLOT_WIDTH, height: PLOT_HEIGHT })
  const width = plot.width || PLOT_WIDTH
  const { y, bars } = React.useMemo(() => layoutBars(holdings, ticks, width), [holdings, ticks, width])
  const ticksKey = ticks.join(";")
  const [hovered, setHovered] = React.useState<number | null>(null)
  const [focused, setFocused] = React.useState(false)
  // the tooltip keeps showing the last coin while it fades out
  const [tipIndex, setTipIndex] = React.useState<number | null>(null)
  const pick = (index: number | null) => {
    setHovered(index)
    if (index !== null) setTipIndex(index)
  }
  const active = hovered !== null && hovered < n ? hovered : focused && tipIndex !== null && tipIndex < n ? tipIndex : null
  const shown = tipIndex !== null && tipIndex < n ? tipIndex : null
  const activeSymbol = active !== null ? holdings[active]?.symbol : undefined

  const money = React.useCallback((value: number) => formatCurrency(value, { locale, currency }), [locale, currency])
  const compact = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale, currency])
  const axis = React.useCallback((value: number) => formatCompactCurrency(value, { locale, currency }), [locale, currency])
  const percent = React.useCallback((value: number) => formatPercent(Math.abs(value), { locale, minimumFractionDigits: 2 }), [locale])
  // prices under a dollar get four decimals ("$0.9720"), as crypto prices do; the others two ("$1,249.00")
  const subDollar = React.useMemo(() => new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 4, maximumFractionDigits: 4 }), [locale, currency])
  const price = React.useCallback((value: number) => (Math.abs(value) < 1 ? subDollar.format(value) : formatCurrency(value, { locale, currency })), [subDollar, locale, currency])
  const change = React.useCallback((value: number) => formatPercent(value, { locale, signDisplay: "always", maximumFractionDigits: 1 }), [locale])

  // The tooltip sits right of the active bar (left of it near the right edge), centred on its dot.
  const [sizerRef, sizer] = useChartSize<HTMLSpanElement>({ width: 96, height: 38 })
  const tipWidth = sizer.width + TIP_PADDING_X
  const tipHeight = sizer.height + TIP_PADDING_Y
  const tipBar = shown !== null ? bars[shown] : undefined
  const flipped = tipBar ? tipBar.left + BAR_WIDTH + TIP_GAP + tipWidth > width : false
  const tipLeft = tipBar ? (flipped ? tipBar.left - TIP_GAP - tipWidth : tipBar.left + BAR_WIDTH + TIP_GAP) : 0
  const tipTop = tipBar ? Math.round(Math.min(Math.max(tipBar.top + DOT_INSET + 6 - tipHeight / 2, 0), Math.max(0, PLOT_HEIGHT - tipHeight))) : 0
  const tipHolding = shown !== null ? holdings[shown] : undefined
  const on = active !== null

  // The ticker: the pills centred in the card (as in Figma) and, when they don't fit, scrolling left in a loop with a
  // copy following them.
  const [rowRef, row] = useChartSize<HTMLDivElement>({ width: 680, height: 26 })
  const [trackRef, track] = useChartSize<HTMLDivElement>({ width: 1002, height: 26 })
  const reduced = useReducedMotion()
  const overflowing = track.width > row.width
  const scrolling = !reduced && overflowing
  const quotesKey = `${quotes.map((quote) => `${quote.symbol}=${quote.price},${quote.change}`).join(";")}|${quotesNote}`

  const root = React.useRef<HTMLDivElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const tipValueRef = React.useRef<HTMLSpanElement>(null)
  const trackEl = React.useRef<HTMLDivElement | null>(null)
  const refreshIconRef = React.useRef<HTMLSpanElement>(null)
  const marquee = React.useRef<JSAnimation | null>(null)
  const hold = React.useRef({ pointer: false, focus: false, entrance: true })
  const all = (selector: string) => Array.from(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])
  // what the entrance needs at play time (the card may be resized before it scrolls into view)
  const latest = React.useRef({ holdings, bars, stats, deposits })
  useIsomorphicLayoutEffect(() => {
    latest.current = { holdings, bars, stats, deposits }
  })
  // The bars' heights are React's inline style; tweens write them frame by frame and remember what is on screen, so
  // a new value grows a bar from where it is. The entrance grows each bar towards the latest height (a resize or new
  // values while it runs are picked up on the way).
  const drawn = React.useRef(new Map<string, number>())
  const growing = React.useRef<{ t: number }[] | null>(null)
  const barTweens = React.useRef(new Map<string, JSAnimation>())
  const barEls = () => Array.from(root.current?.querySelectorAll<HTMLElement>('[data-slot="your-asset-chart-bar"]') ?? [])
  const drawBar = (el: HTMLElement | undefined, symbol: string, height: number) => {
    if (el) el.style.height = `${height}px`
    drawn.current.set(symbol, height)
  }

  useCountUp(tipValueRef, tipHolding?.value ?? 0, compact, { duration: 400 })

  const setTrack = React.useCallback(
    (node: HTMLDivElement | null) => {
      trackEl.current = node
      trackRef(node)
    },
    [trackRef],
  )

  /** Plays the ticker unless the pointer or the focus is on it (or the entrance is still bringing the pills in). */
  const resume = React.useCallback(() => {
    const { pointer, focus, entrance } = hold.current
    if (pointer || focus || entrance) marquee.current?.pause()
    else marquee.current?.play()
  }, [])

  // Entrance, once the card is in view: the header comes in and the refresh button pops, the pills slide in from the
  // right (the ticker starts scrolling after them), the grid draws across and the labels fade in, the bars grow from
  // the bottom one after another with their dots and coins popping, then the tiles and the rows rise counting up.
  useChartEntrance(root, (timeline) => {
    const add = (targets: Element[], params: AnimationParams, at: number) => {
      if (targets.length) timeline.add(targets, params, at)
    }
    const back = releaseStyles("opacity", "transform")
    hold.current.entrance = true
    resume()
    add(all('[data-slot="your-asset-chart-head"]'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 700, ease: "outExpo", delay: stagger(80), onComplete: back }, 0)
    if (refreshIconRef.current?.parentElement) add([refreshIconRef.current.parentElement], { scale: { from: 0.6 }, opacity: { from: 0 }, duration: 600, ease: "outBack(2)", onComplete: back }, 120)
    add(all('[data-slot="your-asset-chart-quote"], [data-slot="your-asset-chart-note"]'), { opacity: { from: 0 }, translateX: { from: 18 }, duration: 700, ease: "outExpo", delay: stagger(60), onComplete: back }, 150)
    add(all('[data-slot="your-asset-chart-grid"]'), { scaleX: { from: 0 }, duration: 900, ease: "outExpo", delay: stagger(60) }, 150)
    add(all('[data-slot="your-asset-chart-tick"]'), { opacity: { from: 0 }, translateX: { from: -4 }, duration: 600, ease: "outQuad", delay: stagger(50), onComplete: back }, 220)
    const els = barEls()
    const growth = els.map(() => ({ t: 0 }))
    growing.current = growth
    const grow = (i: number) => {
      const holding = latest.current.holdings[i]
      if (holding) drawBar(els[i], holding.symbol, (latest.current.bars[i]?.height ?? 0) * growth[i].t)
    }
    els.forEach((bar, i) => {
      grow(i)
      const at = BARS_AT + i * BAR_STAGGER
      timeline.add(growth[i], { t: [0, 1], duration: GROW, ease: "outExpo", onUpdate: () => grow(i) }, at)
      const dot = bar.querySelector('[data-slot="your-asset-chart-dot"]')
      if (dot) timeline.add(dot, { scale: { from: 0 }, duration: 600, ease: "outBack(2.6)", onComplete: back }, at + 120)
    })
    add(all('[data-slot="your-asset-chart-coin"] > span'), { scale: { from: 0 }, duration: 650, ease: "outBack(2)", delay: stagger(BAR_STAGGER), onComplete: back }, BARS_AT + 60)
    add(all('[data-slot="your-asset-chart-stat"]'), { opacity: { from: 0 }, translateY: { from: 10 }, duration: 700, ease: "outExpo", delay: stagger(90), onComplete: back }, 650)
    add(all('[data-slot="chart-change-badge"]'), { scale: { from: 0.8 }, duration: 600, ease: "outBack(2)", delay: stagger(90), onComplete: back }, 800)
    add(all('[data-slot="your-asset-chart-deposit"]'), { opacity: { from: 0 }, translateY: { from: 8 }, duration: 650, ease: "outExpo", delay: stagger(80), onComplete: back }, 820)

    // the tiles' amounts and the rows' amounts count up from zero
    const statValues = all('[data-slot="your-asset-chart-stat-value"]')
    const amounts = all('[data-slot="your-asset-chart-amount"]')
    const counter = { t: 0 }
    const countAll = () => {
      const now = latest.current
      statValues.forEach((el, k) => (el.textContent = money((now.stats[k]?.value ?? 0) * counter.t)))
      amounts.forEach((el, k) => {
        const deposit = now.deposits[k]
        if (deposit) el.textContent = formatNumber(deposit.amount * counter.t, { locale, minimumFractionDigits: decimalsOf(deposit.amount), maximumFractionDigits: decimalsOf(deposit.amount) })
      })
    }
    countAll()
    timeline.add(counter, { t: [0, 1], duration: 1400, ease: "outExpo", onUpdate: countAll }, 650)
    const started = { done: 0 }
    timeline.add(started, {
      done: 1,
      duration: 1,
      onComplete: () => {
        hold.current.entrance = false
        resume()
      },
    }, 1100)
    return () => {
      if (growing.current === growth) growing.current = null
      growth.forEach((state, i) => {
        state.t = 1
        grow(i)
      })
      counter.t = 1
      countAll()
      hold.current.entrance = false
      resume()
    }
  })

  // The ticker scrolls one copy's width (and the gap) in a loop, at a steady speed; it pauses under the pointer and
  // while it has the focus.
  useIsomorphicLayoutEffect(() => {
    const el = trackEl.current
    if (!el || !scrolling) return
    const distance = track.width + TICKER_GAP
    marquee.current = animate(el, { translateX: [0, -distance], duration: (distance / TICKER_SPEED) * 1000, ease: "linear", loop: true, autoplay: false })
    resume()
    return () => {
      marquee.current?.revert()
      marquee.current = null
    }
  }, [scrolling, track.width, quotesKey, resume])

  // New values grow or shrink the bars from what is on screen (a new coin grows from the bottom), one after another; a
  // resize just redraws. New ticks fade their labels in again.
  const barsKey = holdings.map((holding, i) => `${holding.symbol}:${bars[i]?.height}`).join(";")
  const lastBars = React.useRef({ key: barsKey, width })
  useIsomorphicLayoutEffect(() => {
    const before = lastBars.current
    lastBars.current = { key: barsKey, width }
    if (before.key === barsKey) return
    const els = barEls()
    const entrance = growing.current
    // while the entrance grows them, the bars carry on towards the new heights
    if (entrance?.some((state) => state.t < 1)) return
    holdings.forEach((holding, i) => {
      const to = bars[i]?.height ?? BAR_WIDTH
      const from = drawn.current.get(holding.symbol) ?? 0
      barTweens.current.get(holding.symbol)?.cancel()
      barTweens.current.delete(holding.symbol)
      if (reduced || before.width !== width || Math.abs(from - to) < 0.5) {
        drawBar(els[i], holding.symbol, to)
        return
      }
      const state = { h: from }
      drawBar(els[i], holding.symbol, from)
      barTweens.current.set(
        holding.symbol,
        animate(state, {
          h: to,
          duration: 800,
          delay: i * 40,
          ease: "outExpo",
          onUpdate: () => drawBar(els[i], holding.symbol, state.h),
          onComplete: () => {
            barTweens.current.delete(holding.symbol)
            drawBar(els[i], holding.symbol, latest.current.bars[i]?.height ?? to)
          },
        }),
      )
    })
  }, [barsKey, width, reduced])
  React.useEffect(() => {
    const tweens = barTweens.current
    return () => tweens.forEach((tween) => tween.cancel())
  }, [])
  const lastTicks = React.useRef(ticksKey)
  useIsomorphicLayoutEffect(() => {
    const before = lastTicks.current
    lastTicks.current = ticksKey
    if (before === ticksKey || reduced) return
    animate(all('[data-slot="your-asset-chart-tick"]'), { opacity: [0, 1], duration: 500, delay: stagger(35), ease: "outQuad", onComplete: releaseStyles("opacity") })
  }, [ticksKey, reduced])

  // The tooltip glides from coin to coin (it pops in again when it changes sides).
  const lastTip = React.useRef({ tipLeft, tipTop, flipped, on })
  useIsomorphicLayoutEffect(() => {
    const before = lastTip.current
    lastTip.current = { tipLeft, tipTop, flipped, on }
    const tip = tipRef.current
    if (!tip || reduced || !on || !before.on) return
    if (before.flipped !== flipped) {
      animate(tip, { scale: [0.94, 1], duration: 250, ease: "outQuad", onComplete: releaseStyles("transform") })
      return
    }
    if (before.tipLeft === tipLeft && before.tipTop === tipTop) return
    animate(tip, {
      translateX: [before.tipLeft - tipLeft + (utils.get(tip, "translateX", false) as number), 0],
      translateY: [before.tipTop - tipTop + (utils.get(tip, "translateY", false) as number), 0],
      duration: 350,
      ease: "outExpo",
      onComplete: releaseStyles("transform"),
    })
  }, [tipLeft, tipTop, flipped, on, reduced])

  const refresh = () => {
    const icon = refreshIconRef.current
    if (icon && !reduced) animate(icon, { rotate: [0, -360], duration: 800, ease: "inOutQuad", onComplete: releaseStyles("transform") })
    onRefresh?.()
  }

  // Pointer positions in the chart's own pixels (the live demo may scale the card with CSS zoom): the nearest coin.
  const indexAt = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.currentTarget
    const box = target.getBoundingClientRect()
    const zoom = box.width / (target.offsetWidth || box.width || 1) || 1
    const x = (event.clientX - box.left) / zoom
    let best = 0
    for (let i = 1; i < bars.length; i++) if (Math.abs(bars[i].center - x) < Math.abs(bars[best].center - x)) best = i
    return best
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!n) return
    if (event.key === "Escape") {
      setFocused(false)
      setHovered(null)
      return
    }
    const at = active ?? 0
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: n - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setHovered(null)
    setFocused(true)
    setTipIndex(Math.min(Math.max(next, 0), n - 1))
  }
  const sliderValue = active ?? 0
  const valueText = holdings[sliderValue] ? `${holdings[sliderValue].name} (${holdings[sliderValue].symbol}): ${money(holdings[sliderValue].value)}` : undefined
  const iconOf = (symbol: string) => holdings.find((holding) => holding.symbol === symbol)?.icon

  const quotePills = (copy: boolean) => (
    <>
      {quotes.map((quote) => (
        <QuotePill key={`${copy ? "copy-" : ""}${quote.symbol}`} quote={quote} price={price(quote.price)} change={change(quote.change)} />
      ))}
      {quotesNote && (
        <span
          data-slot="your-asset-chart-note"
          className="flex shrink-0 items-center rounded-full border border-fg-soft/40 bg-fg-soft/12 px-[7px] py-[5px] typo-label-01-medium whitespace-nowrap text-fg-soft"
        >
          <span className="hug-w">{quotesNote}</span>
        </span>
      )}
    </>
  )

  return (
    <ChartCard ref={root} role="group" aria-label={title} className={cn("w-full gap-0 p-0", className)} {...props}>
      {/* Figma "Card Header": a 1px Border/Soft stroke along its bottom, inside its 120px */}
      <div className="flex flex-col gap-3 border-b border-border-soft px-5 pt-5 pb-[19px]">
        <div className="flex items-center gap-2">
          <div data-slot="your-asset-chart-head" className="flex min-w-0 flex-1 flex-col gap-2">
            {/* the padding keeps the descenders out of truncate's clip (the text styles have a line height of 1) */}
            <p className="typo-heading-01-semibold -my-0.5 truncate py-0.5 text-fg-loud">{title}</p>
            {description && <p className="typo-label-02-medium -my-0.5 truncate py-0.5 text-fg-soft">{description}</p>}
          </div>
          {status && (
            <p data-slot="your-asset-chart-head" aria-live="polite" className="typo-label-02-medium hug-w shrink-0 whitespace-nowrap text-fg-soft">
              {status}
            </p>
          )}
          <ChartButton size="icon" corner="rounded" aria-label="Refresh" onClick={refresh} className={RING}>
            <span ref={refreshIconRef} className="flex">
              <RefreshIcon />
            </span>
          </ChartButton>
        </div>

        {/* the ticker runs under the card's padding to its edges, where white fades cover its ends */}
        {/* focusable (when it scrolls), so the keyboard can hold it still too */}
        <div
          ref={rowRef}
          role="marquee"
          aria-label="Live prices"
          tabIndex={scrolling ? 0 : undefined}
          className={cn("relative -mx-5 flex h-[26px] items-center justify-center overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset", RING)}
          onPointerEnter={() => {
            hold.current.pointer = true
            resume()
          }}
          onPointerLeave={() => {
            hold.current.pointer = false
            resume()
          }}
          onFocus={() => {
            hold.current.focus = true
            resume()
          }}
          onBlur={() => {
            hold.current.focus = false
            resume()
          }}
        >
          <div ref={setTrack} className="relative flex shrink-0 items-center gap-3">
            {quotePills(false)}
            <div aria-hidden className={cn("absolute top-0 left-[calc(100%_+_12px)] flex h-full items-center gap-3", !scrolling && "invisible")}>
              {quotePills(true)}
            </div>
          </div>
          {/* Figma's two white fades over the cut ends: 60px on the left (opaque for its first 5.3%), 64px on the right
              (from 94.7%); none when every pill fits */}
          {overflowing && (
            <>
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[60px] bg-linear-to-r from-surface-white from-[5.3%] to-surface-white/0" />
              <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-linear-to-r from-surface-white/0 to-surface-white to-[94.7%]" />
            </>
          )}
        </div>
      </div>

      <div className="flex gap-2.5 p-5">
        {/* Figma "Y Axis Labels": 37px wide (wider labels widen it), spread over the plot's height, left-aligned */}
        <div aria-hidden className="hug-w flex min-w-[37px] shrink-0 flex-col justify-between" style={{ height: PLOT_HEIGHT }}>
          {[...ticks].reverse().map((tick) => (
            <span key={tick} data-slot="your-asset-chart-tick" className="typo-label-02-regular whitespace-nowrap text-fg-soft">
              {axis(tick)}
            </span>
          ))}
        </div>

        <div className="relative flex min-w-0 flex-1 flex-col gap-2">
          <div ref={plotRef} data-slot="your-asset-chart-plot" className="relative" style={{ height: PLOT_HEIGHT }}>
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
              {/* Figma "Grid Line": Border/Soft, 1.2px, dashed 4/4 with round caps (fitted, half a dash at each end) */}
              {ticks.slice(1).map((tick) => (
                <line
                  key={tick}
                  data-slot="your-asset-chart-grid"
                  x1={0}
                  x2={width}
                  y1={y(tick)}
                  y2={y(tick)}
                  strokeWidth={1.2}
                  strokeLinecap="round"
                  className="origin-left stroke-border-soft [transform-box:fill-box]"
                  {...fittedDash(width, GRID_DASH.dash, GRID_DASH.gap)}
                />
              ))}
              {/* the $0 line: 1px Border/Sub over [243, 244] */}
              <line data-slot="your-asset-chart-grid" x1={0} x2={width} y1={BASE - 0.5} y2={BASE - 0.5} strokeWidth={1} className="origin-left stroke-border-sub [transform-box:fill-box]" />
            </svg>

            {holdings.map((holding, i) => {
              const bar = bars[i]
              if (!bar) return null
              return (
                // Figma "Bar": orange-100 in a 1px orange-200 ring, a white inner glow and a white inside stroke fading out
                // by 12% of its height; the orange-500 dot sits 2px inside its top, its shadow kept inside the bar
                <span
                  key={holding.symbol}
                  data-slot="your-asset-chart-bar"
                  className={cn(
                    "pointer-events-none absolute w-4 overflow-hidden rounded-full bg-primary-orange-100 shadow-[0_0_0_1px_var(--primary-orange-200)] transition-opacity duration-200 motion-reduce:transition-none",
                    active !== null && i !== active && "opacity-40",
                  )}
                  style={{ left: bar.left, bottom: PLOT_HEIGHT - BAR_BOTTOM, height: bar.height }}
                >
                  <span
                    data-slot="your-asset-chart-dot"
                    className={cn(
                      "absolute top-0.5 left-0.5 size-3 rounded-full bg-primary-orange-500",
                      // Figma paints later effects on top; CSS paints the first shadow on top
                      "shadow-[inset_0_0.75px_0_rgb(255_255_255/0.15),0_4.5px_5.4px_rgb(40_40_40/0.28),0_0_0_1.5px_var(--primary-orange-500)]",
                    )}
                  />
                  {/* Figma paints a frame's inner shadow over its children */}
                  <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_18px_rgb(255_255_255/0.16)]" />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent [background:linear-gradient(rgb(255_255_255/0.26),rgb(255_255_255/0)_12%)_border-box] [mask:linear-gradient(#000_0_0)_padding-box_exclude,linear-gradient(#000_0_0)]"
                  />
                </span>
              )
            })}

            {tipHolding && (
              <div
                ref={tipRef}
                aria-hidden
                data-slot="your-asset-chart-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 flex flex-col items-start gap-2 overflow-hidden rounded-[10px] bg-surface-loud py-2 pr-4 pl-2 whitespace-nowrap transition-opacity duration-200 motion-reduce:transition-none",
                  // Figma paints later effects on top; CSS paints the first shadow on top
                  "shadow-[inset_0_2px_8px_rgb(255_255_255/0.24),0_0_0_1px_var(--surface-muted),0_2px_4px_rgb(0_0_0/0.06),0_4px_16px_rgb(0_0_0/0.08)]",
                  !on && "opacity-0",
                )}
                style={{ left: tipLeft, top: tipTop }}
              >
                <ChartTooltipLines label={`${tipHolding.name} (${tipHolding.symbol})`} value={compact(tipHolding.value)} valueRef={tipValueRef} />
              </div>
            )}
            {/* the same lines with their final text, measured to place the tooltip (the visible value changes width while it counts) */}
            {tipHolding && (
              <span ref={sizerRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col items-start gap-2 whitespace-nowrap">
                <ChartTooltipLines label={`${tipHolding.name} (${tipHolding.symbol})`} value={compact(tipHolding.value)} />
              </span>
            )}
          </div>

          {/* Figma "X-Labels": a 28px logo centred in each of the equal cells that start 8px left of the plot. The coins sit
              at fractional x like Figma's: a whole-pixel left and the rest as a translate. */}
          <div aria-hidden className="relative h-9">
            {holdings.map((holding, i) => {
              const bar = bars[i]
              if (!bar) return null
              const left = bar.center - COIN / 2
              return (
                <span
                  key={holding.symbol}
                  data-slot="your-asset-chart-coin"
                  className="absolute top-1 flex"
                  style={{ left: Math.floor(left), transform: `translateX(${left - Math.floor(left)}px)`, width: COIN, height: COIN }}
                >
                  <span className="flex">
                    <span className={cn("flex size-7 transition-transform duration-200 ease-out motion-reduce:transition-none [&>svg]:size-full", i === active && "scale-[1.15]")}>
                      {holding.icon ?? <CoinLogo symbol={holding.symbol} />}
                    </span>
                  </span>
                </span>
              )
            })}
          </div>

          <div
            role="slider"
            tabIndex={n ? 0 : -1}
            aria-label={`${title} by coin`}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, n - 1)}
            aria-valuenow={sliderValue}
            aria-valuetext={valueText}
            data-slot="your-asset-chart-scrubber"
            onPointerMove={(event) => pick(indexAt(event))}
            onPointerDown={(event) => pick(indexAt(event))}
            onPointerLeave={() => setHovered(null)}
            onFocus={(event) => {
              if (!event.currentTarget.matches(":focus-visible")) return
              setFocused(true)
              setTipIndex(active ?? 0)
            }}
            onBlur={() => setFocused(false)}
            onKeyDown={onKeyDown}
            className={cn("absolute inset-0 cursor-pointer touch-pan-y rounded-lg outline-none focus-visible:ring-2", RING)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-6 p-5">
        {stats.length > 0 && (
          <div className="flex gap-3">
            {stats.map((stat, k) => (
              <StatTile key={`${k}-${stat.label}`} stat={stat} money={money} percent={percent} />
            ))}
          </div>
        )}

        {deposits.length > 0 && (
          <ul aria-label={depositsLabel} className="flex flex-col gap-3">
            {deposits.map((deposit, k) => {
              const index = holdings.findIndex((holding) => holding.symbol === deposit.symbol)
              const lit = activeSymbol !== undefined && deposit.symbol === activeSymbol
              const digits = decimalsOf(deposit.amount)
              return (
                <li
                  key={`${k}-${deposit.symbol}`}
                  data-slot="your-asset-chart-deposit"
                  onPointerEnter={() => index >= 0 && pick(index)}
                  onPointerLeave={() => setHovered(null)}
                  className={cn(
                    "flex items-center justify-between gap-2.5 rounded-2xl border bg-surface-disable px-3 py-[15px] transition-colors duration-200 motion-reduce:transition-none",
                    lit ? "border-primary-orange-200" : "border-border-soft",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-5 shrink-0 [&>svg]:size-full">{deposit.icon ?? iconOf(deposit.symbol) ?? <CoinLogo symbol={deposit.symbol} size={20} />}</span>
                    <span className="typo-label-02-medium -my-0.5 min-w-0 truncate py-0.5">
                      <span className="text-fg-loud">{deposit.name}</span>
                      <span className="text-fg-normal"> ({deposit.symbol})</span>
                    </span>
                  </span>
                  <span className="typo-label-02-medium hug-w shrink-0 whitespace-nowrap text-fg-loud">
                    <span data-slot="your-asset-chart-amount">{formatNumber(deposit.amount, { locale, minimumFractionDigits: digits, maximumFractionDigits: digits })}</span> {deposit.symbol}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </ChartCard>
  )
}

export {
  YourAssetChart,
  sampleYourAssetDeposits,
  sampleYourAssetHoldings,
  sampleYourAssetQuotes,
  sampleYourAssetStats,
  type YourAssetChartProps,
  type YourAssetDeposit,
  type YourAssetHolding,
  type YourAssetQuote,
  type YourAssetStat,
}
