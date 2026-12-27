---
name: page-turns
description: "Turn pages in a spread by dragging a corner: the sheet curls over a roll, shows its back and falls to the nearer side. Use for magazines, lookbooks, menus, portfolios, children's books and reports."
---

# Page turns

Use it for things that really have spreads: a magazine, a lookbook, a menu, a picture book. Don't use it for articles, documentation or anything people search and quote, where scrolling is better. On a phone, a spread is too small to read. Show single pages there.

## Values

| Part | Default |
| --- | --- |
| Roll | 42 px radius, smaller at the start and the end |
| Strips on the bend | 7 for the front, 7 for the back |
| Print showing through | 7% |
| Falls over | Past the spine, or faster than 500 px/s |
| Falling | 620 ms at most, less when it is close |
| Grab area | The outer 12% of each page, 32 px at least |
| Corner | The nearest one, within 30% of the top or bottom |

## Build it

```html
<div class="pt" style="--pt-w: 420px; --pt-h: 560px">
  <section data-page>…</section>
  <section data-page>…</section>
  <section data-page>…</section>
  <section data-page>…</section>
</div>
<script type="module">
  import { pageTurns } from "./page-turns.js";
  const magazine = pageTurns(document.querySelector(".pt"), {
    onTurn: spread => history.replaceState(null, "", "#" + spread),
  });
  magazine.next();
</script>
```

Use [the CSS](scripts/page-turns.css) and [the runtime](scripts/page-turns.js). Pages go in reading order, two per spread. The leaf in the air is made of copies that nobody can reach, and it is removed when the page lands. Text in the pages stays selectable, because only the outer edges take the drag.

## Details that matter

- **Give both sides content.** The back is on show for half of the turn. An empty back looks like a mistake.
- **Same paper on every page.** Set `--pt-paper` once. A transparent page would show the one below it.
- **Load the next pictures early.** The next spread appears at the first touch. Preload one spread ahead.
- **Page numbers and a contents list.** Leafing is slow. People need a way to jump.
- **The leaf rises above the book** in the middle of a turn. Leave 15% of free space above, and don't cut it off with `overflow: hidden`.
- **Catch it in the air.** Pressing the edge while a page falls takes hold of it where it is.
- **Reduced motion** changes the spread at once. The edges and arrows still work.

## Verify

- Pull a corner a little and let go. It falls back.
- Pull it far above the page. The paper stops at the spine and doesn't tear.
- Throw it with a short, fast stroke.
- Use the arrows from the first spread to the last.
- Set `dir="rtl"` and check that the left edge goes forward.
- Run `node scripts/check-page-turns.mjs <path>`.
