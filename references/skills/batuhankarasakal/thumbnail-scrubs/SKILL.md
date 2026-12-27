---
name: thumbnail-scrubs
description: "Let people move across a thumbnail to flick through what is inside, with a thin line showing where they are. Use for photo albums, video previews, listings, product cards, portfolios and file folders."
---

# Thumbnail scrubs

Use it where people compare many collections and the cover isn't enough: albums, listings, folders, short videos. Between 4 and 12 frames works best. For one long video with sound and a clock, use a player.

## Values

| Part | Default |
| --- | --- |
| Frames | 4 to 12, spread evenly over what is inside |
| Loading starts | 80 ms after the pointer arrives |
| Frame size | The size of the thumbnail, not of the photo |
| Line | 2 px, 12 px from the edges, one part per frame |
| Edges | 12 px on each side belong to the first and last frame |
| Touch | Scrubs after 8 px sideways |
| Back to the cover | 180 ms |

## Build it

```html
<a class="album" href="/albums/cappadocia">
  <img src="cover.jpg" alt="Cappadocia, 8 photos">
</a>
<script type="module">
  import { scrubThumb } from "./thumbnail-scrubs.js";
  scrubThumb(document.querySelector(".album"), {
    frames: ["1-small.jpg", "2-small.jpg", "3-small.jpg", "4-small.jpg"],
    label: "photo",
  });
</script>
```

Use [the CSS](scripts/thumbnail-scrubs.css) and [the runtime](scripts/thumbnail-scrubs.js). Give the link a fixed size or an aspect ratio. For a video, cut the frames on the server, and leave out black ones.

## Details that matter

- **Make it a link first.** Everything works without the scrubbing, and a tap opens the album.
- **Don't play by itself.** A thumbnail that runs through its pictures alone competes with every other one on the page.
- **Choose the frames.** Four different scenes say more than twelve photos of the same balloon.
- **While a frame is missing,** the nearest one that has arrived is shown, so a slow connection gives fewer steps and no holes.
- **Data.** Eight small frames can weigh as much as one large photo. With many albums on a page that adds up, so nothing loads early.
- **Show the count in text** as well. People on touch screens don't know there is more until they read "8 photos".

## Verify

- Cross the grid quickly and look at the network panel. Nothing is requested.
- Move slowly to the last frame and back.
- On a phone, scroll the page with your thumb on a thumbnail. Then swipe sideways.
- Slow the network to 3G and scrub at once.
- Focus the link, press the arrows, then Enter.
- Run `node scripts/check-thumbnail-scrubs.mjs <path>`.
