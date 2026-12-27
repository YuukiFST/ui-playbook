---
name: semantic-zoom
description: "Zoom that changes what is shown and not only its size, from overview to detail, anchored on the thing under the fingers. Use for calendars, timelines, maps of work, photo years, org charts and dashboards."
---

# Semantic zoom

Use it when the same things are useful at two to four levels of detail: time, places, projects, a big photo library. For looking closer at one drawing or picture, plain zoom is right, and for two unrelated screens a link is enough.

## Values

| Part | Default |
| --- | --- |
| Levels | 2 to 4, and three is usually right |
| Full step | Fingers 2.4× as far apart |
| Changes level | Past a third of the way, or with a quick flick |
| Neighbors fade | By 42% of the way |
| New drawing arrives | 38% to 58%, before the old one leaves |
| Settles | 420 ms |

## Build it

```html
<section id="calendar"></section>
<script type="module">
  import { semanticZoom } from "./semantic-zoom.js";
  const zoom = semanticZoom(document.querySelector("#calendar"), {
    levels: ["year", "month", "week"], keys: ["2026"],
    render: (level, key) => views[level](key),
    onLevel: (level, key) => history.replaceState(null, "", "?at=" + key),
  });
  zoom.open("2026-06");
</script>
```

Use [the CSS](scripts/semantic-zoom.css) and [the runtime](scripts/semantic-zoom.js). Give the element a size. `render` returns HTML or an element for one level. Put `data-key` on everything that opens, as a button: `data-key="2026-06"` on the small June in the year. If the next level has an element with the same key, such as the row of a week, the two are laid over each other. Otherwise the whole next level is. Mark other text with `data-rest`, and the heading with `data-title`.

## Details that matter

- **Draw the levels in proportion.** If the small month is the big one divided by five, dots turn into numbers in place. Different proportions make the change visible as a jump.
- **Show the same fact at every level.** A blue dot in the year, a dot under the number, then the event. That is how people learn what the dot means.
- **Text grows only once.** Fade between a small label and a large one instead of stretching small text.
- **Don't take over the wheel.** Only a pinch, which arrives with `ctrlKey`, zooms. A plain wheel scrolls the page.
- **Give it a way out you can see.** A back button with the year on it helps people who never pinch.
- **Put the level in the address,** so a link opens the same week.

## Verify

- Pinch slowly to the middle and hold. One thing, not two.
- Pinch a month near the edge. It stays under your fingers.
- Open and close with the keyboard and watch the focus come back to the same month.
- Let go early, then flick fast.
- Turn on reduced motion. Levels change in one step.
- Run `node scripts/check-semantic-zoom.mjs <path>`.
