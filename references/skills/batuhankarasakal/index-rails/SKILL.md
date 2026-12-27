---
name: index-rails
description: "Add an alphabet strip to a long list: letters bend away from the finger, the nearest grows, and the list keeps up. Use for contacts, countries, cities, artists, glossaries, products and team directories."
---

# Index rails

Use it for a sorted list with more than about 60 rows, where people know the name they want. For a shorter list, scrolling is faster. If people know only part of a name, give them search first and the rail second.

## Values

| Part | Default |
| --- | --- |
| Rail | 28 px wide, letters 11 px at 600 |
| Lean | 56 px at the finger, fading over about five letters |
| Nearest letter | 2.6 times its size |
| Opens and closes | In about 0.2 s and 0.3 s |
| List catches up | In about 0.15 s |
| Tight | Under 12 px per letter, every second one is hidden at rest |

## Build it

```html
<div class="people">
  <div class="scroller">
    <section data-letter="A"><h3>A</h3>…</section>
    <section data-letter="B"><h3>B</h3>…</section>
  </div>
</div>
<script type="module">
  import { indexRail } from "./index-rails.js";
  const rail = indexRail(document.querySelector(".scroller"));
</script>
<style>.people { position: relative; } .scroller { height: 100%; overflow: auto; }</style>
```

Use [the CSS](scripts/index-rails.css) and [the runtime](scripts/index-rails.js). The rail is added after the scroller, so both need one positioned parent. Call `measure()` after rows are added or removed inside the sections, and mount it again when a letter comes or goes. `--ir-push` sets how far the wave leans out.

## Details that matter

- **Group names the way the language does.** Sort with `Intl.Collator`, and take the letter from the same rule: in Turkish İ and I are two letters, in Swedish Ö comes last.
- **Put everything else under #** at the end: numbers, symbols, emoji.
- **Leave the lane free.** Names should end before the wave, about 90 px from the side, or be cut with an ellipsis.
- **The big letter is the feedback.** You don't need a bubble in the middle of the screen as well. On phones that support it there is also a short tick per letter.
- **It is a slider for a screen reader** and reads the letter. The headings in the list are still the better way through, so keep them real.
- **Long lists that load in parts** need every heading's position from the start. Reserve the height of each section.
- **Reduced motion** removes the wave and the glide. The jump stays.

## Verify

- Drag slowly from A to Z and read each letter past your thumb.
- Flick from top to bottom. The list ends at the right place.
- Drag past both ends of the rail.
- Tab to it, press the down arrow, then type M.
- Try it 320 px high and in right-to-left.
- Run `node scripts/check-index-rails.mjs <path>`.
