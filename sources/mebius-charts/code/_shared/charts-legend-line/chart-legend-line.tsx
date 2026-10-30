import * as React from "react"

import { fittedDash } from "@/lib/chart-series"
import { cn } from "@/lib/utils"

type ChartLegendLineProps = React.ComponentProps<"svg"> & {
  /** Figma's 4/4 dashes, fitted to the line (half a dash at each end). */
  dashed?: boolean
}

/**
 * Figma "Marker Line": the 18.5 × 4 line before a legend label, solid or dashed, in the text colour
 * (`text-primary-purple-500`). An SVG, so its half pixel anti-aliases like Figma's.
 */
function ChartLegendLine({ dashed = false, className, ...props }: ChartLegendLineProps) {
  return (
    <svg aria-hidden data-slot="chart-legend-line" width={18.5} height={4} className={cn("shrink-0 overflow-visible", className)} {...props}>
      <line x1={0} x2={18.5} y1={2} y2={2} stroke="currentColor" strokeWidth={4} {...(dashed ? fittedDash(18.5, 4, 4) : {})} />
    </svg>
  )
}

export { ChartLegendLine, type ChartLegendLineProps }
