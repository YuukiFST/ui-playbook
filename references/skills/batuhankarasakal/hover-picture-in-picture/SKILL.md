---
name: hover-picture-in-picture
description: "Add a larger floating reader or media preview to a small cover while preserving its source slot. Use for delayed mouse hover, keyboard and touch activation, viewport-safe placement, reduced motion, and optional explicitly activated Document Picture-in-Picture."
---

# Hover picture-in-picture

Keep the source button and its layout intact. Open one separate nonmodal reading surface from the measured source bounds, and return the surface to those bounds when the preview closes. Put the floating reader next to the trigger in reading order, outside ancestors that clip or establish a fixed containing block.

## Build the interaction

1. Start with a native `button type="button"` that communicates what opens. Connect it to a `hidden inert` reader with a unique ID. When the reader contains controls, label a nonmodal `role="dialog"` with its visible title and provide a visible, labelled Close button. Place Close where it stays reachable when the content scrolls.
2. Start a 250–400 ms dwell on mouse entry when fine hover is available. Cancel it on early departure. Keep the reader open while the pointer or focus is inside it, and give the pointer time to cross the gap from the source. Close on departure from both surfaces after a short grace period. A passive preview leaves focus where it is.
3. Let native button activation on Enter, Space, click or tap open a persistent reader. Move focus into the reader, let focus travel normally, and dismiss with Close, Escape or an outside press. Restore focus to the source for keyboard or explicit dismissal from inside. Outside clicks may focus their own target.
4. Measure the source and the reader separately. Prefer above or below the source, flip when needed, and clamp the complete reader to the visual viewport inset. Limit its height and let the body scroll on small screens. Recalculate on scroll and resize. Dismiss when the source leaves the viewport.
5. Animate a separate surface from the source rectangle using translation and a clipping reveal so the text keeps its natural proportions. Leave the source node in place throughout. Reverse an in-flight transition if the state changes. Use the same settled placement and focus behavior with reduced motion or when the Web Animations API is unavailable.

## Use the zero-dependency reference

Copy [the runtime](scripts/hover-picture-in-picture.js) and [the base CSS](scripts/hover-picture-in-picture.css). Load both as ordinary browser assets. Supply your own content, surface styling and meaningful labels.

```html
<button id="cover" type="button" data-hpip-trigger>Open Morning tide</button>
<section id="reader" role="dialog" aria-labelledby="reader-title" data-hpip-reader hidden inert>
  <h2 id="reader-title">Morning tide</h2>
  <p>The tide turned before sunrise.</p>
  <button type="button" data-hpip-close>Close reader</button>
</section>
<script src="hover-picture-in-picture.js"></script>
<script>
  const reader = HoverPictureInPicture.connectReader({
    trigger: document.querySelector('#cover'),
    surface: document.querySelector('#reader'),
    closeButton: document.querySelector('[data-hpip-close]')
  });
  // Call reader.destroy() when the component unmounts.
</script>
```

Set `--hpip-width` on the reader to size its preferred width. The reference uses `visualViewport` when available and the layout viewport otherwise. If a view renders several covers, coordinate their open states at the view level so readers cannot stack. Use unique IDs and exercise keyboard order after portalling.

## Optional native Document Picture-in-Picture

Keep the in-page reader available. Add an independently labelled “Open in floating window” button only when the product needs an OS-level window. Check a secure, top-level context and that `documentPictureInPicture.requestWindow` is callable. Invoke it directly during a trusted button click with transient user activation. Handle rejection, including browser or policy restrictions, and leave the in-page reader usable. A capability check only tells you whether you can try the request.

The runtime exports `connectDocumentPictureInPicture({ button, render, onUnavailable })`. It hides the extra button when unavailable, opens only from an activated click, and passes the new window to `render`. Supply the new document's styles and content in that callback. Keep application state in the opener for any interactive content shared across the two windows. The returned cleanup closes the window. Read [MDN's API entry](https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API) before enabling this enhancement.

## Verify

- Run `node scripts/check-hover-picture-in-picture.mjs <dir-or-file> [more paths]` to inventory source evidence. Run the same script with `--self-test` to check its fixtures.
- Run `node scripts/test-hover-picture-in-picture.mjs` with Node.js 22+ and Google Chrome. It uses native input through Chrome DevTools, including touch emulation, and exercises API fallback. Set `CHROME_BIN` to use a different Chrome executable.
- Review the real entry point with a slow pointer crossing the gap, an accidental pass, rapid reopen, keyboard including Escape, and mobile tap and scroll. Compare source bounds across states. Check the viewport edges, zoom, accessible name and focus order with assistive technology. If the optional button ships, verify it opens a real OS window in a supported Chrome session and test a rejected request.

The compact-card-to-floating-preview technique was inspired by [Batuhan's original demonstration](https://x.com/batukrskl/status/2134682941171114164).
