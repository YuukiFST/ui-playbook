# Charts, dashboards and diagrams

## Dashboards

Source: the screens in [dashboards](../references/dashboards/README.md), which the owner picked as the look to aim for.

- **The header carries the state:** the title or its subtitle says where things stand ("9 members · 2 pending invites"), with the period picker and one dark primary button on the right.
- **KPIs in one strip:** a single container split by hairlines; each number is 24 to 28px, regular or medium weight, in the text color.
- **Color goes to the delta and the mark, not the number:** the change sits in a small light-tinted badge ("+8.2%") beside "vs last week".
  Green and red here mean better and worse against a stated base, the state that **Color with meaning** in [layout-and-hierarchy](layout-and-hierarchy.md) asks for.
- **Each KPI gets the small chart that fits it:** ticks for "22 of 24", a segmented bar for a breakdown, a sparkline for a trend; not the same mini bars four times.
- **One accent per chart:** the rest is gray or a light tint of the accent, and the full color marks the peak, the exception or the bar under the pointer.
- **Annotate the event on the chart:** a small dark flag names what caused the spike ("Holiday Gift Guide sent").
- **Rankings as horizontal bars:** label on the left, thin bar, value on the right, secondary value muted; every bar starts at the same x.
- **Light tables:** small muted header in sentence case, two-line cells (name, then detail), inline micro bars, `…` at the end of the row.
- **Status as a tinted badge with a dot,** never a solid saturated fill, and never a tint on the whole row when most rows share it.
- **Tabs with counts above the table** ("All 38 · Active 31 · Review 5"), on the same row as search and filters.
- **One sentence that reads the data,** in a quiet box inside the card ("Month-1 retention is up from 84% to 91%…").
- **Match the form to the question:** gauge for progress to a target, heatmap for two dimensions, donut with the total in the center only for a few parts of a whole.

## Charts

Source: the "Data and evidence" section of [vercel.com/design.md](https://vercel.com/design.md).

- **Honest encoding:** length starts at zero unless the view is a clearly marked range or delta; units, periods and bases sit next to the value they qualify.
- **One scale for peer bars:** every bar in a set shares one track, label lane and value lane; only the fill length varies, and no label or value changes the plot width.
- **Direct labels over legends:** each series is labeled where it ends; a legend is the fallback.
- **A caption that says what to notice,** plus a table or text alternative for the data.
- **A chart only when it is faster:** tables for exact lookup, one sentence for one conclusion, a chart for a relationship the eye reads faster than text.
- **Series differ by shape and color:** each series in a scatter plot gets its own marker shape as well as its color, in the plot and the legend ([John Phamous](https://x.com/JohnPhamous/status/2104620912192659570)).

## Diagrams

Source: [John Phamous, state-machine diagram](https://x.com/JohnPhamous/status/2100272257855811633).

- **Layout shows start and end:** the entry is the top node, the end state is the lowest element; no extra "start" or "end" markers.
- **Fewest bends, ranks and columns:** route edges with as few bends and forks as possible, pack nodes into as few rows and columns as possible, and space the branches of a fork equally.
- **Arrowheads stop short:** a small gap between an arrowhead and its node keeps the joint from looking fuzzy; edge labels sit as small pills on the edge.

## Go deeper

- 23 dashboard screenshots, each with what to look at: [dashboards](../references/dashboards/README.md).
- 62 chart cards with code (license forbids publishing the files): [mebius-charts](../references/components/mebius-charts/SOURCE.md); find one by title in [charts.json](../references/components/mebius-charts/charts.json).
- Craft articles: [curve-smoothing](../references/skills/craft/articles/data/curve-smoothing.mdx), [living-charts](../references/skills/craft/articles/data/living-charts.mdx).
- Geist pages (anatomy, variants, states): [gauge](../references/vercel/geist/gauge.md), [pie-gauge](../references/vercel/geist/pie-gauge.md).
