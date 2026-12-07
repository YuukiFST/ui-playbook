"use client"

import * as React from "react"

import { ChartSwatch } from "@/components/ui/chart-swatch"
import { ChartTooltipLabel, ChartTooltipValue } from "@/components/ui/chart-tooltip-lines"
import { useCountUp } from "@/hooks/use-chart-motion"
import { cn } from "@/lib/utils"

type ChartTooltipSeriesRow = {
  /** The series' key. */
  id: string
  /** The series' name, after the amount. */
  label: React.ReactNode
  value: number
  /** The swatch's background class (`bg-primary-blue-500`). */
  swatch: string
}

type ChartTooltipSeriesProps = {
  /** The first line: the time or date the rows read. */
  title: React.ReactNode
  rows: ChartTooltipSeriesRow[]
  /** Formats the amounts, and every frame of a count. */
  format: (value: number) => string
  /** Count the amounts from the previous ones when they change: on in the tooltip, off in a measured copy. */
  counting?: boolean
  /** How long a count takes (ms): match it to how long the tooltip takes to ride to a new point. */
  duration?: number
}

/** A series' row: its 4 × 20 swatch, the amount (counting while `counting` is on) and its name, 6px apart. */
function SeriesRow({ row, format, counting, duration }: { row: ChartTooltipSeriesRow; format: (value: number) => string; counting: boolean; duration: number }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  useCountUp(ref, row.value, format, { enabled: counting, duration })
  return (
    <span data-slot="chart-tooltip-row" className="flex items-center gap-1.5">
      <ChartSwatch className={cn("h-5 w-1", row.swatch)} />
      <ChartTooltipValue ref={ref} variant="light">
        {format(row.value)}
      </ChartTooltipValue>
      <ChartTooltipLabel variant="light">{row.label}</ChartTooltipLabel>
    </span>
  )
}

/**
 * The lines of the Keitoto light (white) tooltip for several series: the time (Label/02 Medium, Text/Soft), then a row
 * per series with its 4 × 20 swatch, the amount (Label/03 Medium, Text/Loud) and the series' name (Text/Soft). They are
 * the lines only, with no box: put them in the tooltip's column (`flex flex-col items-start gap-2` on Background/White).
 * Render them twice: `counting` in the tooltip, and without it in an invisible copy that is measured to place it.
 */
function ChartTooltipSeries({ title, rows, format, counting = false, duration = 400 }: ChartTooltipSeriesProps) {
  return (
    <>
      <span data-slot="chart-tooltip-title" className="typo-label-02-medium hug-w text-fg-soft">
        {title}
      </span>
      {rows.map((row) => (
        <SeriesRow key={row.id} row={row} format={format} counting={counting} duration={duration} />
      ))}
    </>
  )
}

export { ChartTooltipSeries, type ChartTooltipSeriesProps, type ChartTooltipSeriesRow }
