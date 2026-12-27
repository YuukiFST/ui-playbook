---
name: dust-deletes
description: "Turn a deleted item into dust that drifts off while the list closes, and gather the same dust when it is undone. Use for messages, photos, files, notes, tasks and history that people delete one at a time."
---

# Dust deletes

Use it for deleting one thing at a time, by hand, where it matters that people see which one. For clearing fifty at once, or for archiving and moving, use a plain list animation: dust means destroyed.

## Values

| Part | Default |
| --- | --- |
| Whole effect | 900 ms |
| Wave | The first half, from the pressed side |
| Grain | 1.5 to 2 px, in the row's own colors, a little darker |
| Drift | About 150 px along and 110 px up |
| List closes | 320 ms, starting at 540 ms |
| Undo | The same way back, a third faster |

## Build it

```html
<ul id="photos">
  <li><img src="peony.jpg" alt=""> Peony, first bloom <button>Delete</button></li>
</ul>
<script type="module">
  import { dustDelete } from "./dust-deletes.js";
  photos.onclick = e => {
    const row = e.target.closest("button") && e.target.closest("li");
    if (!row) return;
    const gone = dustDelete(row, { from: e });
    toast("Photo deleted", { undo: () => gone.undo() });
  };
</script>
```

Use [the CSS](scripts/dust-deletes.css) and [the runtime](scripts/dust-deletes.js). In a framework, pass `remove: () => setPhotos(without(id))` and `restore: () => setPhotos(before)` so your state owns the list, and render synchronously inside them.

## Details that matter

- **Delete on the server after the undo time,** or be able to restore it there. The dust promises nothing by itself.
- **What the picture contains.** Background colors, rounded corners, words, images from your own domain and line icons. Gradients, shadows and images from other domains are left out, and in a cloud nobody misses them.
- **White rows on a white page** would vanish without dust, so grains are drawn slightly darker than the surface.
- **The wave starts at the button.** Pass the click event as `from`. With the keyboard it starts at the end of the row, and in right-to-left pages the wind turns round as well.
- **Say it in text too.** "Photo deleted" with Undo, in a live region, for at least six seconds.
- **Not for everything.** If people delete all day, as in a mail app, shorten it to 500 ms or leave it out.

## Verify

- Delete two rows quickly, one after the other.
- Press Undo while the dust is still flying.
- Delete the last row with the keyboard and see where focus goes.
- Scroll while it blows. The dust stays with the list.
- Turn on reduced motion. The row goes at once and Undo works the same.
- Run `node scripts/check-dust-deletes.mjs <path>`.
