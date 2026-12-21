# Overlays and menus

## Command palette (⌘K)

Source: [Pontus Abrahamsson, Glass practices](https://x.com/pontusab/status/2121903391001739416).

- **Opens with results:** the palette's data is fetched before the first open, so it never opens on a spinner.
- **Fresh data:** while the app is open, the list stays current through SSE or polling, so it never shows an item that already changed.
- **Contextual:** commands for the current page come first; global commands follow.
- **Slight background blur:** the overlay blurs the content behind it a little (for example Tailwind `backdrop-blur-sm`), and the page stays recognizable.
  Without `backdrop-filter` support, the overlay falls back to a solid translucent color (`supports-backdrop-filter:`).
- **Code ready before the shortcut:** the first ⌘K never waits for the palette's chunk; it is preloaded on intent (hover or focus on the search button) or when the browser goes idle.
- **Hierarchy from size and space, not lines:** the list runs to the palette's edges with no outer padding, the input and the rows grow (32 to 40px in the post), groups are separated by a 6px gap instead of a divider, and the input and the row highlight share one radius ([buninux](https://x.com/buninux/status/2130261104907460890)).
  Color does the rest in three steps: one tint for the highlight and the input, a light gray for icons, a dark gray for labels (`#FCF9F9`, `#AEB6B6`, `#515151` in the post); the border gives way to a soft shadow with a faint inner glow, as **A card with a shadow takes a ring, not a border** in [surfaces-color-icons](surfaces-color-icons.md) explains.
  The values are the post's; a project's own tokens and radii win.
- **The highlight moves, not the list:** arrow keys scroll the active row with `scrollIntoView({ block: 'nearest' })`, which scrolls only when the row reaches an edge; the default `block: 'start'` pins every row to the top, so the list slides under a still highlight and the eye has nothing to follow ([Gabriel](https://x.com/gabriell_lab/status/2133562172168962364)).
- **Tabs narrow the palette, one key away:** a wide palette gets tabs for its kinds (All, Chats, Agents, Jobs, Library), switched with Tab; each tab's content is prefetched so switching never waits, the placeholder names the tab ("Search jobs…", as **The search placeholder names its scope** in [tables-and-lists](tables-and-lists.md) says), and the open tab lives in the URL so other screens can deep-link into it ([Pontus](https://x.com/pontusab/status/2132833918978314262)).

## Tooltips

Source: [John Phamous](https://x.com/JohnPhamous/status/2120943475160158533).

- **One surface:** moving from one trigger to its neighbor, the same tooltip changes content and position instead of one unmounting and another mounting; the eye follows one box instead of watching two flash.
  After the first tooltip opens, its peers appear with no delay and no enter animation, the box sliding from button to button ([Batu](https://x.com/batukrskl/status/2133690195702620246)).
  The shared box belongs to one group, such as a toolbar's formatting buttons; a control outside the group (the delete button beside it) opens its own ([n___vc](https://x.com/n___vc/status/2086827876616204443)).
- **The first waits 400 ms, the next ones open at once:** the delay keeps tooltips from flashing under a pointer just passing by, while the button itself reacts right away; a neighbor reached within 300 ms of the last one closing also skips the wait ([Kevin Dukkon](../references/kevdu/tooltip-delay.md), also for the next two rules).
  Skipping means both the delay and the fade: `[data-instant] { transition-delay: 0ms; transition-duration: 0ms }`, or the tooltip still trails the pointer ([Andreas](https://x.com/andreaskruszaki/status/2131340466368983234)).
  Keyboard focus never waits, and neither do places where pointing is the task: chart points, a slider's value, a video scrubber.
- **Closes fast, but can be reached:** it closes about 100 ms after the pointer leaves, stays open while the pointer is on it, and closes on Escape or a click.
  A hover card with a button inside bridges the gap to its trigger with an invisible strip (`::before { content: ''; position: absolute; top: -8px; left: 0; right: 0; height: 8px }` for an 8px gap), so the pointer crossing the gap never counts as leaving ([Andreas](https://x.com/andreaskruszaki/status/2133513789811098029), [Batu](https://x.com/batukrskl/status/2133690195702620246)).
  The same gap closes a dropdown under its button when the pointer heads for it; bridge it the same way.
- **One short line that adds to the label:** the name with its shortcut beside it, 8px from the trigger; a heading or a link makes it a popover, and nothing important lives only in a tooltip, since touch has no hover.
- **Flip instead of getting cut off:** a tooltip with no room on its side opens on the other; in CSS, anchor it (`anchor-name`, `position-anchor`, `position-area`) and add `position-try-fallbacks: flip-block, flip-inline`, with no JavaScript measuring ([nexvyn](https://x.com/nexvyn/status/2114590348001374686), [Pratik](https://x.com/maybepratik/status/2124777974235033684)).
  Base UI and Radix already flip; check browser support before dropping them for it.
- **Enter from the side it actually opened on:** when the browser flips a tooltip at the viewport edge, an anchored container query (`@container anchored(fallback: flip-block)`) detects the chosen fallback, so the enter animation comes from the right direction ([Gabriel](https://x.com/gabriell_lab/status/2084276632353690061), [MDN `@container`](https://developer.mozilla.org/en-US/docs/Web/CSS/@container)).
- **Highlight the difference:** when a tooltip compares similar values (versions, paths, long names), highlight the part that changes, so the reader reads only the delta.

## Dialogs

Sources: John Phamous ([toolbar modals](https://x.com/JohnPhamous/status/2079253784434479279), [phone input](https://x.com/JohnPhamous/status/2127828836138234138)).

- **Title is the action, description is benefit then constraint:** "Use shared flag overrides", not the feature's name; then what it gives and its limit ("Only your session is affected").
- **Two buttons that name both outcomes:** a secondary and a primary button whose labels each name the result ("Skip overrides" / "Log in"), instead of one button plus a "Continue without…" link.
- **A dialog inside someone else's page says whose it is:** a modal injected into a host app (toolbar, widget, embed) shows the brand wordmark, names the product in its copy without breaking the name across lines, and uses a stronger border and shadow to separate from any host page.
- **No decoration in a task dialog:** an avatar or illustration that carries no information goes.

## Modals and menus

- **Modal, side panel or full page, by how much context the task needs:** a modal for one focused task or decision, a side panel for details that need the list beside them, a full page for a complex task that needs the room ([Dorian](https://x.com/doriannvdv/status/2134272550192447959)).
  A side panel keeps the overview visible, lets people switch items with one click, and edits the item in place ([Dorian](https://x.com/doriannvdv/status/2133910161861251460)).
- **Opening a modal moves nothing behind it:** the scroll lock's `overflow: hidden` removes the scrollbar and shifts the page about 15px; reserve its space with `html { scrollbar-gutter: stable }`, or use a library whose scroll lock does it (Base UI's `useScrollLock` sets `scrollbar-gutter: stable` while locked) ([Gabriel](https://x.com/gabriell_lab/status/2087520044196507963), [nexvyn](https://x.com/nexvyn/status/2127648003834187987), [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-gutter)).
- **A drag that ends on the backdrop does not close the dialog:** close only when the press and the release both land on the backdrop, or selecting text and letting go past the edge closes it and loses the selection ([nexvyn](https://x.com/nexvyn/status/2128726260348235891)).
- **A submenu stays open while the pointer heads for it:** people cut the corner and brush the next row; while the pointer is inside the triangle between its last point and the submenu's near edge, the other rows do not open theirs ([nexvyn](https://x.com/nexvyn/status/2116039977603862608)).
  A row opens its submenu when the pointer slows down over it, not the instant it is crossed, so passing "Share" on the way to "Move to" does not switch the submenu ([Batu](https://x.com/batukrskl/status/2133690195702620246)).
- **A menu under the next card is not fixed by its own `z-index`:** a `transform` on the card, even a hover lift, traps the menu inside it, so 9999 only competes with the card's children ([Pratik](https://x.com/maybepratik/status/2127312176520327376)).
  Render the menu in the top layer (`popover`) or a portal; if it must stay inside, raise the card: `.card:has(.open) { position: relative; z-index: 1 }`.
- **A scrolling menu cuts its last item:** its max height leaves the bottom item partly visible, which signals there is more below ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).
- **Arrow keys keep the menu's padding:** `scroll-padding-block` equal to the list's padding (4px in the post) stops the highlighted item from sticking to the edge when the keyboard scrolls to it ([n___vc](https://x.com/n___vc/status/2120560915552842188)).
- **The widest item sets the menu's width:** `width: max-content` with 16px after the longest label, at least 132px and at most 240px; in a menu that lists user content (folders, projects), a longer name truncates and shows in full on hover and focus, while a command label is written short enough to fit and never truncates, as **Whole labels** in [tables-and-lists](tables-and-lists.md) asks ([Kevin Dukkon](../references/kevdu/sizing-dropdown-menus.md), also for the next rule).
  A select's list is also at least as wide as its field.
- **Menu rows:** 32px tall (44px on touch) and clickable edge to edge; every item has a 16px icon or none does; labels start with a verb; unavailable items stay in place, grayed out; the destructive one goes last, in red, and asks for confirmation.
  One or two actions are buttons, not a menu.

## Toasts

- **A repeated action reuses its toast:** saving three times shows one "Draft saved" that bounces slightly each time, not a stack of three; different messages still get their own ([n___vc](https://x.com/n___vc/status/2080314219388346587)); the toast can also count the repeats ("Link copied ×3", [Batu](https://x.com/batukrskl/status/2133679026837594482), also for the rules below that cite him).
  To replay the bounce, alternate between two identical keyframes, since setting the same animation name again does not restart it; each repeat also restarts the toast's timer, and under `prefers-reduced-motion: reduce` it does not bounce.
- **A toast waits while it is read:** the pointer over a toast, or focus inside it, pauses its timer (`.toast:is(:hover, :focus-within) { animation-play-state: paused }` on the timer's animation), and it closes only after its full time away from the pointer ([Andreas](https://x.com/andreaskruszaki/status/2132781462546268513)).
  The timer also stops while the tab is hidden (`visibilitychange`), so a toast never expires unseen in the background ([Batu](https://x.com/batukrskl/status/2133679026837594482)).
- **Several toasts stack, then fan out:** new toasts collapse into a stack that shows the newest with the edges of the older ones behind it; hovering the stack spreads it into a list where each keeps its own close button, and leaving collapses it again ([Dorian](https://x.com/doriannvdv/status/2128836725090771125), [buninux](https://x.com/buninux/status/2131364671446024498), [Batu](https://x.com/batukrskl/status/2133679026837594482)).
  Three uploads finishing at once become one stack in the toast corner, not three toasts piled over the Save button.
- **A loading toast becomes its result:** "Uploading…" turns into "Uploaded" in the same toast and the same place, instead of closing while another pops in somewhere else ([Batu](https://x.com/batukrskl/status/2133679026837594482)).
- **The action fills its side, the close sits on the corner:** a toast's one action (Undo) takes the toast's full height as its own area beside a hairline, instead of a small button inside; the close button moves out to the top-right corner as a small circle (a 24px icon in a 28px hit area) and draws the remaining time as a ring around it ([buninux](https://x.com/buninux/status/2131364671446024498)).
  The same post lightens the title (weight 500 to 380 on a variable font), tightens the title-to-detail gap from 4 to 2px and trades the border for a soft shadow.

## Go deeper

- Timing table and code for tooltips: [tooltip-delay](../references/kevdu/tooltip-delay.md). Menu CSS and keyboard table: [sizing-dropdown-menus](../references/kevdu/sizing-dropdown-menus.md).
- Toasts with Sonner: [ask-sonner](../references/skills/emilkowalski/ask-sonner/SKILL.md).
- Live demos of tooltips, toasts and hold-to-confirm: [philpitus](../references/philpitus/components.md).
- Batu's skills: menus, tooltips and hover cards on intent in [hover-intent](../references/skills/batuhankarasakal/hover-intent/SKILL.md); a toast stack in [toast-stack](../references/skills/batuhankarasakal/toast-stack/SKILL.md).
