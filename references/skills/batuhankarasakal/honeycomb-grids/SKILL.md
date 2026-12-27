---
name: honeycomb-grids
description: "Pack round items in a honeycomb that grows in the middle and shrinks toward the edge as you drag, with every item easy to tap. Use for people, apps, contacts, teams, genres and watch-size screens."
---

# Honeycomb grids

Use it for 19 to 60 items people know by their picture: faces, apps, covers. Don't use it for things that need a name to be told apart, or when people search. Then a list is faster. 7, 19, 37 and 61 items fill complete rings.

## Values

| Part | Default |
| --- | --- |
| Item | 84 px, 8 px apart |
| Full size | Up to 22% of the way to the edge |
| Smallest | 20% of the size, a third past the edge |
| Tap reach | 14 px around an item |
| Settle | 480 ms spring, a slight overshoot |
| Throw | Speed × 260 ms, then the nearest item |

## Build it

```html
<div class="hc" id="team" style="height: 420px">
  <ul class="hc-list">
    <li><button aria-label="Mina Okafor"><img src="/mina.jpg" alt=""></button></li>
    …
  </ul>
</div>
<script type="module">
  import { honeycomb } from "./honeycomb-grids.js";
  honeycomb(document.querySelector("#team"), { size: 84, onOpen: i => openPerson(i) });
</script>
```

Use [the runtime](scripts/honeycomb-grids.js) and [the CSS](scripts/honeycomb-grids.css). `fisheye(x, y, rx, ry)` gives the place and size of any point, if you draw the items yourself.

## Details that matter

- **Distance is the running sum of size.** If you only scale items, holes open at the edge. Adding up the sizes from the middle outward tells you how far each item has to move in.
- **Order by use.** The first seven items are the ones people reach without dragging. Put the most used there and keep them there, since people learn places.
- **Say the name.** A face without a label needs `aria-label`, and the item in the middle should show its name in text below the grid.
- **Crop faces the same way.** Eyes at the same height and heads of the same size matter more here than in any grid.
- **Leave room.** The edge fades by getting small, so give it space and no frame. With a hard edge, items look cut off.
- **The wheel moves the grid,** so keep it smaller than the screen, or people get stuck in it while scrolling.
- **Reduced motion** keeps the lens and drops the spring.

## Verify

- Drag in circles and look at the edge. Nothing touches or jumps.
- Tap the smallest item with a thumb.
- Pull it far past the end and let go.
- Walk to the outer ring with the arrow keys.
- Try it with 5 items and with 61.
- Run `node scripts/check-honeycomb-grids.mjs <path>`.
