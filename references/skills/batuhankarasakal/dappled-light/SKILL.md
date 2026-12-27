---
name: dappled-light
description: "Let sunlight through a window and leaves fall across a card and move slowly, without hurting the contrast of its text. Use for calendars, greetings, weather, music, reading and calm empty screens."
---

# Dappled light

Use it once, on a quiet surface with few words: a greeting, a day with nothing planned, a now-playing screen. Leave it off tables, forms and anything people work in for hours. Moving light behind work is a distraction.

## Values

| Part | Default |
| --- | --- |
| Near leaves | Blur of 0.85% of the card's size, 90% dark |
| Far leaves | Blur of 3%, 50% dark |
| Window frame | Blur of 1.3%, leaning as light from the top left would |
| Shade | `#7d808c` multiplied, 50% at most |
| Text in full shade | At least 4.5 to 1 |
| Wind | Swings of 3, 5 and 9 seconds that meet again every minute |
| Drawing | 30 frames a second at a third of the size |

## Build it

```html
<section class="card" id="today">
  <h2>Sunday</h2>
  <p>Slow morning, nothing planned</p>
</section>
<script type="module">
  import { dappledLight } from "./dappled-light.js";
  const light = dappledLight(document.querySelector("#today"));
  light.cloud(6); // the sun goes away and comes back within six seconds
</script>
```

Use [the CSS](scripts/dappled-light.css) and [the runtime](scripts/dappled-light.js). Give the card a real background color: the shade multiplies it. `panes: [1, 9]` gives blinds, `panes: null` leaves only the leaves, and another `seed` grows another branch.

## Details that matter

- **Shade darkens, light does nothing.** Don't add a yellow glow on top. A warm white card and a neutral shade already look like sun.
- **Text color decides the depth.** The runtime reads the colors of the words once. Call `guard()` again after you change the theme or the text.
- **Dark cards** hide it, because multiplying near-black changes nothing. Use it on light surfaces only.
- **Pausing.** Movement that starts by itself and lasts longer than five seconds needs a way to stop. Connect `pause()` to your motion setting or to a small control.
- **One per screen.** Two cards with their own sun look wrong at once.
- **It is decoration.** The canvas is hidden from screen readers, never takes a click, and doesn't print.

## Verify

- Read the palest line while it is fully in the shade.
- Watch for a full minute and look for a jump.
- Scroll it away and check that the canvas stops drawing.
- Turn on reduced motion. The light is there and stands still.
- Look at it at arm's length. If you notice the leaves before the words, lower `strength`.
- Run `node scripts/check-dappled-light.mjs <path>`.
