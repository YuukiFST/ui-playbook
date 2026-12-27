---
name: infinite-galleries
description: "Build a wall of pictures that can be thrown in any direction, wraps on both axes and always stops with one picture in the middle. Use for portfolios, moodboards, lookbooks, archives and exhibition pages."
---

# Infinite galleries

Use it for browsing without a goal, with 12 to 40 pictures of similar importance. Don't use it when people look for one thing, compare, or need to know they have seen everything. Give those people a normal grid, also as a second view next to this one.

## Values

| Part | Default |
| --- | --- |
| Columns | 6. Always an even number |
| Picture | 200 × 260 px, 16 px apart |
| Every other column | Half a picture lower |
| Throw | Speed × 320 ms, then to the nearest picture |
| Settle | 620 ms spring, no bounce |
| Size | 110% in the middle, 88% at the edge, 10% less at full speed |

## Build it

```html
<div class="ig" id="wall" style="height: 80svh">
  <ul class="ig-list">
    <li><button><img src="/01.jpg" alt="Balloons over a valley"></button></li>
    …
  </ul>
</div>
<script type="module">
  import { infiniteGallery } from "./infinite-galleries.js";
  infiniteGallery(document.querySelector("#wall"), { cols: 6, onOpen: i => viewer.show(i) });
</script>
```

Use [the runtime](scripts/infinite-galleries.js) and [the CSS](scripts/infinite-galleries.css). The first tap centers a picture, a tap on the one in the middle calls `onOpen`.

## Details that matter

- **Even columns.** Half of them sit lower. With an odd number two low columns meet at the seam, and people see where it repeats.
- **Repeat only when needed.** If the pictures can't cover the screen, copies are added. They are hidden from readers and from Tab.
- **Mix them.** Neighbors come back together every time round, so spread similar colors and subjects over the wall.
- **The wheel moves the wall,** so it can't scroll the page as well. Give it a full screen of its own, or leave a margin people can scroll on.
- **Loading.** Give every picture a background color close to its own, and load small files. At 200 px wide nobody needs 2000.
- **A way out.** Something without an end also needs a visible link back or a list view.
- **Reduced motion** lets you drag, and goes to a picture at once with no glide.

## Verify

- Throw it hard ten times. No empty corner shows up.
- Stop it with a finger while it glides.
- Drag slowly and let go between four pictures.
- Walk through it with the arrow keys and watch the focus ring.
- Open it on a very wide screen with only 12 pictures.
- Run `node scripts/check-infinite-galleries.mjs <path>`.
