---
name: text-wraparound
description: "Flow text around a draggable photo, cutout or shape, line by line and on both sides, following its real outline. Use for editorial pages, product stories, portfolios, invitations and posters."
---

# Text wraparound

Use it for a short text with one object worth playing with: an editorial opener, a product story, an invitation. Don't use it for articles or instructions. A line cut in two is slower to read, and text that moves can't be read at all. For a photo that stays where it is, use the CSS float below and no script.

## Values

| Part | Default |
| --- | --- |
| Gap around the shape | 24 px |
| Narrowest side | 4 line heights. A thinner strip stays empty |
| Stretched spaces | Up to one extra space, then the edge is left ragged |
| Glide | 60 ms time constant, close to 200 ms to settle |
| Outline | 64 rows, read once from the image's transparency |
| Arrow keys | 16 px, 64 px with Shift |

## Build it

```html
<div style="position: relative">
  <p id="story">Tulips keep growing after they are cut …</p>
  <img id="tulip" src="/tulip-cutout.png" alt="A tulip in a black vase" width="280" height="280">
</div>
<script type="module">
  import { textWraparound } from "./text-wraparound.js";
  const flow = textWraparound(story, tulip, { gap: 24 });
  flow.move(320, 80);
</script>
```

Use [the runtime](scripts/text-wraparound.js) and [the CSS](scripts/text-wraparound.css). An image with transparency is followed along its edge. Anything with `border-radius: 50%` counts as a circle, the rest as a box. For a still photo on one side, give it `class="tw-float"` and set `--shape` to `circle()` or `url(cutout.png)`.

## Details that matter

- **Fill lines with arithmetic.** `layout()` takes word widths and returns places. It never asks the browser, so a long paragraph stays cheap on every frame. Reading the DOM while dragging would lay the page out twice per frame.
- **Keep the outline honest.** The gap counts from what you see, so trim soft shadows out of the cutout and draw them with `drop-shadow`.
- **The height changes** when lines get shorter. Reserve room below, or keep the shape inside one section, so the page under it doesn't jump.
- **The same origin.** The outline is read through a canvas. An image from another domain needs CORS headers and `crossorigin`, or set `data-box` on it to wrap it as a box.
- **Text size.** Aim for 15 characters or more on each side of the shape. On a phone, put the photo above the text.
- **Reduced motion** keeps the layout and drops the glide, so words go straight to their places.

## Verify

- Drag the shape in fast circles. No word may cover another.
- Put it against the left edge. The narrow strip stays empty.
- Select the whole paragraph, copy it and paste it. The order is right.
- Reach the shape with Tab and move it with the arrows.
- Load the page with a slow font. The lines settle once it arrives.
- Run `node scripts/check-text-wraparound.mjs <path>`.
