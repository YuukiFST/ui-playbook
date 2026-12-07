# Overlays and menus

## Command palette (⌘K)

Source: [Pontus Abrahamsson, Glass practices](https://x.com/pontusab/status/2121903391001739416).

- **Opens with results:** the palette's data is fetched before the first open, so it never opens on a spinner.
- **Fresh data:** while the app is open, the list stays current through SSE or polling, so it never shows an item that already changed.
- **Contextual:** commands for the current page come first; global commands follow.
- **Slight background blur:** the overlay blurs the content behind it a little (for example Tailwind `backdrop-blur-sm`), and the page stays recognizable.
  Without `backdrop-filter` support, the overlay falls back to a solid translucent color (`supports-backdrop-filter:`).
- **Code ready before the shortcut:** the first ⌘K never waits for the palette's chunk; it is preloaded on intent (hover or focus on the search button) or when the browser goes idle.

## Tooltips

Source: [John Phamous](https://x.com/JohnPhamous/status/2120943475160158533).

- **One surface:** moving from one trigger to its neighbor, the same tooltip changes content and position instead of one unmounting and another mounting; the eye follows one box instead of watching two flash.
  After the first tooltip opens, its peers appear with no delay and no enter animation.
- **Enter from the side it actually opened on:** when the browser flips a tooltip at the viewport edge, an anchored container query (`@container anchored(fallback: flip-block)`) detects the chosen fallback, so the enter animation comes from the right direction ([Gabriel](https://x.com/gabriell_lab/status/2084276632353690061), [MDN `@container`](https://developer.mozilla.org/en-US/docs/Web/CSS/@container)).
- **Highlight the difference:** when a tooltip compares similar values (versions, paths, long names), highlight the part that changes, so the reader reads only the delta.

## Dialogs

Sources: John Phamous ([toolbar modals](https://x.com/JohnPhamous/status/2079253784434479279), [phone input](https://x.com/JohnPhamous/status/2127828836138234138)).

- **Title is the action, description is benefit then constraint:** "Use shared flag overrides", not the feature's name; then what it gives and its limit ("Only your session is affected").
- **Two buttons that name both outcomes:** a secondary and a primary button whose labels each name the result ("Skip overrides" / "Log in"), instead of one button plus a "Continue without…" link.
- **A dialog inside someone else's page says whose it is:** a modal injected into a host app (toolbar, widget, embed) shows the brand wordmark, names the product in its copy without breaking the name across lines, and uses a stronger border and shadow to separate from any host page.
- **No decoration in a task dialog:** an avatar or illustration that carries no information goes.

## Modals and menus

- **Opening a modal moves nothing behind it:** the scroll lock's `overflow: hidden` removes the scrollbar and shifts the page about 15px; reserve its space with `html { scrollbar-gutter: stable }`, or use a library whose scroll lock does it (Base UI's `useScrollLock` sets `scrollbar-gutter: stable` while locked) ([Gabriel](https://x.com/gabriell_lab/status/2087520044196507963), [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-gutter)).
- **A scrolling menu cuts its last item:** its max height leaves the bottom item partly visible, which signals there is more below ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).

## Go deeper

- Toasts with Sonner: [ask-sonner](../references/skills/emilkowalski/ask-sonner/SKILL.md).
- Live demos of tooltips, toasts and hold-to-confirm: [philpitus](../references/philpitus/components.md).
- Geist pages (anatomy, variants, states): [command-menu](../references/vercel/geist/command-menu.md), [tooltip](../references/vercel/geist/tooltip.md), [context-card](../references/vercel/geist/context-card.md), [modal](../references/vercel/geist/modal.md), [drawer](../references/vercel/geist/drawer.md), [sheet](../references/vercel/geist/sheet.md), [menu](../references/vercel/geist/menu.md), [context-menu](../references/vercel/geist/context-menu.md), [dots-menu](../references/vercel/geist/dots-menu.md), [toast](../references/vercel/geist/toast.md), [feedback](../references/vercel/geist/feedback.md).
