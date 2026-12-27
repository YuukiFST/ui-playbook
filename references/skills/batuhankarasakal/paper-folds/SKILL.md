---
name: paper-folds
description: "Open details by unfolding hinged panels in perspective, with light and dark sides and a crease that stays. Use for itineraries, menus, tickets, order details, contact cards and maps."
---

# Paper folds

Use it for one card with three to six parts that belong together, such as a trip, a menu or an order. For a list of questions, or anything opened many times in a row, use a plain accordion. The fold takes 760 ms, and nobody wants to wait for that ten times.

## Values

| Part | Default |
| --- | --- |
| Panels | 3 to 6, each 60 to 200 px high |
| Folded angle | 90°, so a shut panel takes no room |
| Spring | 760 ms, no bounce |
| From top to bottom | The last panel starts at 42% of the way |
| Dark side | Up to 58% shade at the crease |
| Perspective | 1100 px |
| Crease when flat | 9 px, at 5.5% |

## Build it

```html
<div class="pf">
  <div data-panel>Weekend in Göreme <button aria-label="Itinerary"></button></div>
  <div data-panel>Fri: cave hotel, 15:00</div>
  <div data-panel>Sat: balloons, 05:40</div>
  <div data-panel>Sun: Rose Valley, 10:00</div>
</div>
<script type="module">
  import { paperFold } from "./paper-folds.js";
  const card = document.querySelector(".pf");
  paperFold(card, card.querySelector("button"));
</script>
```

Use [the CSS](scripts/paper-folds.css) and [the runtime](scripts/paper-folds.js). The first panel is the cover: it never folds and holds the button. Set the paper with `--pf-paper` and the outer corners with `--pf-radius`. For a picture across a crease, put it in two panels and shift the second copy up by the height of the first.

## Details that matter

- **Print across a crease.** One picture or map over two panels does more for the illusion than any shadow.
- **Even heights fold best.** Two neighbors of the same height come back to the surface. Very different ones leave the end of the paper hanging in the air.
- **No bounce.** Paper goes flat and stops. A spring that overshoots would fold it the wrong way.
- **Cast the shadow from the folded shape.** Put a `drop-shadow` on a parent. A box shadow stays rectangular while the sides go in and out.
- **Heights are read once,** when it starts to move. Content that loads during the fold should have its space reserved.
- **Open for printing and search.** Pass `open: true` when the details matter more than the effect.
- **Reduced motion** opens it at once.

## Verify

- Press the button twice in the middle of opening. It turns round where it is.
- Freeze it halfway and look at both sides. The edges meet at every crease.
- Watch the content below. It never overlaps the card.
- Tab through the page while it is shut. Nothing hidden gets focus.
- Check text on the dark side for contrast once it is flat.
- Run `node scripts/check-paper-folds.mjs <path>`.
