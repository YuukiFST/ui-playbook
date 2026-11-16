# Design guidelines

Collected design rules, each with its source.
They apply to any system that receives a component from this repo, and to the gallery itself.

## Command palette (⌘K)

Source: [Pontus Abrahamsson, Glass practices](https://x.com/pontusab/status/2121903391001739416).

- **Opens with results:** the palette's data is fetched before the first open, so it never opens on a spinner.
- **Fresh data:** while the app is open, the list stays current through SSE or polling, so it never shows an item that already changed.
- **Contextual:** commands for the current page come first; global commands follow.
- **Slight background blur:** the overlay blurs the content behind it a little (for example Tailwind `backdrop-blur-sm`), and the page stays recognizable.
  Without `backdrop-filter` support, the overlay falls back to a solid translucent color (`supports-backdrop-filter:`).
- **Code ready before the shortcut:** the first ⌘K never waits for the palette's chunk; it is preloaded on intent (hover or focus on the search button) or when the browser goes idle.

## Feeling instant

Sources: [preload on hover](https://x.com/pontusab/status/2121185036519231765) and [preload from pointer trajectory](https://x.com/pontusab/status/2121530911984587230).

- **Fast first, then early:** make the response itself fast before hiding it; a preload only covers what is left of the wait after the hover.
  Sources: [the objection](https://x.com/gregwedow/status/2121638581412278283) ("make loading not be slow") and [the reply](https://x.com/pontusab/status/2121638847658533287) ("why have latency at all"); both hold, in that order, since network distance never reaches zero.
- **Load on intent, not on click:** hover, focus and `pointerdown` start the preload of the route or component, which lands before the click finishes.
- **No fallback for code already downloaded:** a `React.lazy` that suspends shows its fallback, and React holds the swap to the content for up to 300 ms (`FALLBACK_THROTTLE_MS` in the reconciler), even with the module cached.
  A preloaded component renders directly without going through Suspense; the pattern is in the post, and the engineering side lives in agent-dotfiles' `web-perf` skill.
- **Pointer trajectory:** predicting the click from mouse velocity (`js.foresight`) starts the preload even earlier; it pays off only where hover alone arrives late, such as a dense navbar.
- **Fast mutations:** a `POST`, `PATCH` or `DELETE` answers in under 500 ms, or the UI updates optimistically and rolls back or offers Undo on failure ([Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), Feedback and Performance).

## Loading states

Source: [John Phamous, "make loading the page feel faster"](https://x.com/JohnPhamous/status/2087588688545132921).

- **One skeleton, shaped like the result:** the skeleton matches the final layout (rows, columns, the search bar above the list) and stays the same skeleton until content arrives; a second, different skeleton in between reads as a layout jump.
- **Skeleton, not spinner, for content that has a shape:** a spinner says "an operation is running", a skeleton says "this content is coming"; mixing them on one screen implies two kinds of waiting.
- **Swap once, when everything is ready:** wait until the content's images (favicons, avatars) have loaded before replacing the skeleton, so they do not pop in one by one as visual noise.
- **No skeleton when the content is known:** a state the client can render immediately (logged out, empty account) renders its final content directly.
- **Then make it faster:** polish hides the wait, it does not remove it; the post paired the skeleton fix with a 66% faster API p50.

## Every state, rendered

Source: [John Phamous, request outcomes](https://x.com/JohnPhamous/status/2090850189489889527).

- **Render each state of the state machine side by side:** success, fallback, client error, server error, timeout, and each data variant (chat, embedding, image, video) in one catalog page, so a weak state shows next to a good one.
- **Same anatomy, honest differences:** every variant keeps the same panel structure, and only what truly differs changes (amber for a 4xx the client can fix, red for a 5xx or timeout, "Usage data is unavailable for this request" instead of zeros).
- **The catalog is the regression test:** a screenshot diff of the catalog page catches a state that breaks.

## Hit targets

Source: [John Phamous, "hit targets should match visual regions"](https://x.com/JohnPhamous/status/2112231058142093723).

- **Text regions hug the text:** in a clickable row, the selectable text regions are only as wide as the text itself, so the rest of the row stays the row's link target; full-width text boxes steal clicks from the anchor.
- **Trailing actions keep their own target:** a row menu (`…`) sits outside the text regions, so a click on it never lands on the date or the avatar.

## Text over busy backgrounds

Source: [John Phamous, "stroke to increase contrast & prevent fuzziness"](https://x.com/JohnPhamous/status/2105708078612279364).

- **A 1px stroke in the page background color** around foreground text that sits on a busy or textured background (for example `-webkit-text-stroke`, checked for inner lines on fonts with overlapping contours) separates it from the texture and keeps its edges crisp.

## Components

Source: [quote in the "be the one who cares" post](https://x.com/pontusab/status/2120808714919968812): "UI components should be lightweight, accessible, and optimized for performance."

- **Lightweight:** when porting an item, add up the weight of the `packages` it brings; a large package for a small effect is reported before it is installed.
- **Accessible:** visible focus, full keyboard navigation, and `prefers-reduced-motion` respected in every animated component.
- **Corner radius grows with the component:** one radius everywhere looks sharp on large surfaces; step it with size, for example 12px for buttons and tags, 16px for cards and inputs, 24px for modals and panels ([Gabriel](https://x.com/gabriell_lab/status/2066878376778830295)).
  A nested surface still follows concentric corners: inner radius = outer radius − inset ([craft, nested border radius](https://craft.gustavofior.com/nested-border-radius)).
- **Opening a modal moves nothing behind it:** the scroll lock's `overflow: hidden` removes the scrollbar and shifts the page about 15px; reserve its space with `html { scrollbar-gutter: stable }`, or use a library whose scroll lock does it (Base UI's `useScrollLock` sets `scrollbar-gutter: stable` while locked) ([Gabriel](https://x.com/gabriell_lab/status/2087520044196507963), [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-gutter)).
- **Collapsed content stays findable:** an accordion renders its closed panels with `hidden="until-found"` instead of not rendering them, so ⌘F and fragment links find the text and the browser opens the panel (`beforematch` fires first) ([Gabriel](https://x.com/gabriell_lab/status/2103491403493847195), [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/hidden)).
- **No needless re-renders:** a component that re-renders on every parent tick without changing is a performance bug, not a style issue.

## Motion and continuity

Source: Gabriel's design engineering tips, linked per rule.

- **Fade the glass, not its parent:** an ancestor with `opacity` below 1 cuts `backdrop-filter` off from the page behind it, so the blur is missing for the whole fade and pops in on the last frame; put the `opacity` transition on the blurred element itself ([post](https://x.com/gabriell_lab/status/2120505480485146803)).
- **A menu item blinks before the menu closes:** on selection, the highlight turns off and on once (about 90 ms each) and only then the menu closes, confirming the click landed on the right item, as macOS does ([post](https://x.com/gabriell_lab/status/2104946256950813044)).
- **Moving playing media keeps it playing:** relocating a playing embed or video with `appendChild` or `insertBefore` removes and reinserts it, which restarts it; `Element.moveBefore()` moves it with its state kept (iframe loading, playback, focus, open popovers), with `insertBefore` as the fallback where it is missing ([post](https://x.com/gabriell_lab/status/2108890580529099211), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore)).
- **Thrown objects travel in an arc:** an element flying to a new spot (a reordered card, a picked swatch) follows a slight curve instead of a straight line; in Motion, `transition={{ path: arc() }}`, or `transition={{ layout: { path: arc() } }}` for layout and `layoutId` animations ([post](https://x.com/gabriell_lab/status/2104194013314097321), [reordered cards](https://x.com/gabriell_lab/status/2089016710745534571), [Motion `arc()`](https://motion.dev/docs/arc)).
- **Text never scales with its box:** Motion's `layout` animates size with `scale`, so text inside a resizing container stretches like an image; give the text `layout="position"` so it moves with the box at its real size ([post](https://x.com/gabriell_lab/status/2091140734560669972), [Motion layout animations](https://motion.dev/docs/react-layout-animations)).
- **A second animation adds to the idle one:** when a one-off animation (a shake) targets the same property as a running loop (a float), the later one replaces it by default and the element snaps back; `animation-composition: replace, add` layers the shake on top of the float ([post](https://x.com/gabriell_lab/status/2093712246115287470), [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-composition)).
- **A locked action shakes when tried:** a short shake (about 280 ms) says "not yet" without a dialog ([post](https://x.com/gabriell_lab/status/2094801103904801164)).
  The post fires it on hover; fire it on the click or key press instead, since a hover shake moves the screen for someone just passing the pointer, and pair it with text saying why the action is locked.
- **What sits behind a modal recedes:** presenting a modal or a stacked sheet scales the page behind it down slightly as well as dimming it, so the foreground reads as closer ([post](https://x.com/gabriell_lab/status/2079908738538860705)).
  Under `prefers-reduced-motion: reduce`, keep only the dim.
- **Expand to the content's height without measuring it:** wrap the collapsible content in a grid whose `grid-template-rows` transitions from `0fr` to `1fr` (the child gets `min-height: 0` and `overflow: hidden`), instead of a jump to `height: auto` ([post](https://x.com/gabriell_lab/status/2071947977766117468)).
  It still runs layout on every frame, so keep it short ([Emil Kowalski, accordion recipe](https://github.com/emilkowalski/skills)); a headless primitive that supplies the height (Base UI's panel) needs neither.
- **The shadow stays on the ground:** when an element lifts off its surface (a notification flying away), its shadow stays in place and shrinks and fades with distance instead of travelling with it; keep it for moments that need emphasis, not every hover ([post](https://x.com/gabriell_lab/status/2063591609392840984)).
- **Draggable split views snap:** the divider settles on 25, 50 or 75% when released near one, and stays where it was dropped otherwise ([post](https://x.com/gabriell_lab/status/2100219330373849371)).

## Tooltips

Source: [John Phamous](https://x.com/JohnPhamous/status/2120943475160158533).

- **One surface:** moving from one trigger to its neighbor, the same tooltip changes content and position instead of one unmounting and another mounting; the eye follows one box instead of watching two flash.
  After the first tooltip opens, its peers appear with no delay and no enter animation.
- **Enter from the side it actually opened on:** when the browser flips a tooltip at the viewport edge, an anchored container query (`@container anchored(fallback: flip-block)`) detects the chosen fallback, so the enter animation comes from the right direction ([Gabriel](https://x.com/gabriell_lab/status/2084276632353690061), [MDN `@container`](https://developer.mozilla.org/en-US/docs/Web/CSS/@container)).
- **Highlight the difference:** when a tooltip compares similar values (versions, paths, long names), highlight the part that changes, so the reader reads only the delta.

## Autofocus

Source: [John Phamous](https://x.com/JohnPhamous/status/2120218697105317999).

- **Only after an explicit action:** a field takes focus when the user just asked for it (opened the dialog, clicked edit, opened search), never on page load or when a panel appears by itself.
  Stolen focus opens the mobile keyboard, scrolls the page, and swallows the shortcut the user was typing.
  The [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines) allow one exception: on desktop, a page whose only job is one field (sign-in, a dedicated search page) may focus it on load; on mobile, almost never.

## Forms

Sources: John Phamous ([address](https://x.com/JohnPhamous/status/2112593448109035761), [textarea](https://x.com/JohnPhamous/status/2086863914021834987)).

- **Paste the whole address:** pasting a full address into the first line splits it and fills the other fields (number, city, state, postal code); the user checks instead of retyping.
- **Textarea grows with its content:** the field gets taller as text is added (`field-sizing: content`, with a max height), instead of trapping the text in its own scroll box.
- **Follow-up actions end in an ellipsis:** a menu item that opens a further step reads "Rename…", with the `…` character, not three periods ([Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), Feedback).

## Navigation and scrolling

Sources: John Phamous ([tabs above the fold](https://x.com/JohnPhamous/status/2097373167069307305), [scroll position](https://x.com/JohnPhamous/status/2089763024198586470), [breadcrumbs](https://x.com/JohnPhamous/status/2083240045566361794)), and the [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), State & Navigation.

- **Tabs above the fold:** a detail page's tab bar shows in the first viewport, even if it cuts into the content; it signals that more sits below.
- **Scroll only when needed:** after an action that adds content ("Show more posts"), scroll to it only if it landed off screen; if it is already visible, the position stays put.
- **Breadcrumbs of any length:** on long paths, the first and last items stay visible and the middle ones collapse into a `…` that opens the list; long IDs never push the layout.
- **The URL holds the state:** filters, tabs, pagination and expanded panels live in the URL, so a link reproduces the view and Back returns to it.
- **Hover emphasis never changes width:** a nav link that turns bold on hover pushes its neighbors, since heavier weights are wider; with a variable font that has a grade axis, darken it with `font-variation-settings: "GRAD" 150` instead ([Gabriel](https://x.com/gabriell_lab/status/2113978631127253395)).
- **Hold the modifier to reveal shortcuts:** holding ⌘ shows a shortcut tag on each sidebar item (⌘1–⌘9 jumps to it); the titles fade out under the tags while the tags fade in with a slight blur ([Gabriel](https://x.com/gabriell_lab/status/2118694481230692522)).
  In a browser, check the combination is not one the browser keeps for itself before binding it.

## AI chat

Sources: [Manan Tank, anchored streaming](https://x.com/MananTank_/status/2122007666835009733), [arj, chat for finance](https://x.com/arjmahesh/status/2111841375343743142).

- **The question anchors, the answer streams below it:** on send, the user's message scrolls to the top of the view once, and the response streams in below it with no auto-scroll, so the text being read never moves and the reader never has to scroll up to stop it.
  The response area gets at least the viewport's height, so the message reaches the top even after a short answer; this is **Scroll only when needed** applied to streaming.
- **Answer first, no filler:** the first line answers the question; no opener ("Great question!"), no restating the prompt, no closing summary of what was just said.
- **Scannable:** short bullets, and each citation a compact marker beside the claim it supports.
  Numbers follow the **Tables** rules, in the domain's own units and terms (bps, pp and FY25 in finance), and companies show their logo and ticker.

## Tables

Sources: [John Phamous, numeric columns](https://x.com/JohnPhamous/status/2109694364024979820), [add-ons table](https://x.com/JohnPhamous/status/2120581084731806104), and the "Data and evidence" section of [vercel.com/design.md](https://vercel.com/design.md).

- **Numbers right-aligned, header too:** numeric columns align right, and their header follows the same alignment; text columns align left.
- **Tabular figures, one precision:** `font-variant-numeric: tabular-nums` and the same number of decimals down the whole column, with no fake precision.
- **Rows align on the first text line:** body cells use `vertical-align: baseline`, even when one cell wraps; only multi-line headers align to the bottom.
- **No repeated category column:** a category shared by a run of rows becomes a row group, not a column repeating one value.
- **Row labels on one line:** the label column gets enough width that short labels never wrap while other columns have room to spare.
- **Wide tables own the section:** five or more columns take the full width, with the introduction above, never squeezed beside prose.

Settings tables (the add-ons post) add:

- **A title and one sentence before the table:** the section says what it is and what it is for ("Add features to your plan and manage the ones your team uses"), in place of a column header row that repeats the obvious.
- **Groups as cards:** each category's label and icon sit outside a bordered card that holds its rows, instead of full-width group rows inside one table.
- **Dense rows:** a shorter row height when each row is one short setting, so the whole list needs less scrolling.
- **One format:** a value follows one pattern across the table (`$200/mo per project`, never `$200 / month per project` on one row and `$100/mo` on the next), and the add-on cost sits in a secondary tone (`Included` + a muted `$6.50/100k events`).
- **Whole labels:** an action never truncates (`Manage projects`, not `Manage proj…`); if it does not fit, the column grows.

## Filtered lists

Source: the "Frame the reader's job" section of [vercel.com/design.md](https://vercel.com/design.md).

- **A neutral default subset:** a long filterable table opens on the rows the reader's task needs (all failures, all exceptions), not on "All", and never on hand-picked favorable rows.
- **Say what is shown:** the active filter and the current and total counts stay visible, with a one-step way to show every row.

## Charts

Source: the "Data and evidence" section of [vercel.com/design.md](https://vercel.com/design.md).

- **Honest encoding:** length starts at zero unless the view is a clearly marked range or delta; units, periods and bases sit next to the value they qualify.
- **One scale for peer bars:** every bar in a set shares one track, label lane and value lane; only the fill length varies, and no label or value changes the plot width.
- **Direct labels over legends:** each series is labeled where it ends; a legend is the fallback.
- **A caption that says what to notice,** plus a table or text alternative for the data.
- **A chart only when it is faster:** tables for exact lookup, one sentence for one conclusion, a chart for a relationship the eye reads faster than text.

## Calculators and inputs with a model behind them

Source: the "Calculators and interaction" section of [vercel.com/design.md](https://vercel.com/design.md).

- **One control per variable,** and fixed parameters are not controls.
- **Default result pre-rendered;** dependent outputs update together from full-precision state, then format for display.
- **Invalid input is kept, not clamped:** the field keeps what the user typed, shows the error, and the last valid result stays on screen.

## Transactional email

Sources: [John Phamous, failed-payment email](https://x.com/JohnPhamous/status/2118044364329140653) and [Vercel's transactional email guidelines](https://x.com/JohnPhamous/status/2090125401586794796) (only the opening shown in the post is public).

Decide whether to send first: the activity feed and audit logs are the full record, and email is a selective intervention.
Default to not sending; send only when all of these hold:

- An authoritative event, requested action or current state exists.
- The recipient is directly affected, accountable, or must act.
- Email is needed to deliver an authentication or recovery step, or the information stays useful outside the product session.
- Email is proportionate to the urgency and consequence.
- Email adds value beyond the activity feed, audit logs or an in-product notification.

The guidelines also cover timing, copywriting and deliverability, never assume what the author did not say (they ask clarifying questions), and are enforced in code review.
For the content:

- **Specific subject in sentence case:** it says what happened and to whom ("Payment failed for Example Studio"), with no Title Case and no stacked threats.
- **Always set the preheader:** the preview line carries the next action and the deadline ("Pay by November 10, 2026 to keep projects online"); without it, the mail client shows junk.
- **Easy to scan:** the facts the reader looks for sit on labeled lines (`Amount due`, `Card on file`), not inside a paragraph.
- **Current state with a date:** say what is already restricted and what still works, dated.
- **Show what they would lose:** list their affected items with real numbers (projects and traffic) instead of a generic shutdown threat.
- **Deadline in bold, one primary action:** the deadline sits in bold right before the primary button; the alternative is a link that names its destination ("pay directly through Stripe"), never "click here".

## Preventing mistakes

Source: [John Phamous](https://x.com/JohnPhamous/status/2116217344515268796).

- **Steer away from the likely error:** never prefill the previous recipient when reusing it would send to the wrong person.
- **Warn before leaving the team:** sending to an address outside the organization shows a warning beside the field before sending, without blocking someone who meant it.

## Hierarchy and restraint

Source: [vercel.com/design.md](https://vercel.com/design.md), sections "Choose the composition", "Typography and rhythm", "Color, surfaces, and boundaries", "Motion and delight" and "Reject generated-design reflexes".
That file is Vercel's brand guide for report pages; only the rules that hold outside the brand are here.

- **Typography before surfaces:** hierarchy comes from size, weight and space; a border, card or color comes in only when spacing cannot express the grouping.
  No cards inside cards, and no border used to repair weak hierarchy.
- **Align the text, not the tint:** a chip or row with a tinted background (selected, hovered, a tag in a list) lets the tint hang outside the column, with a negative inline margin equal to its padding, so its text starts on the same edge as the plain text above and below ([Juliette](https://x.com/shedsgns/status/2114582799072317610)).
  That margin aligns an edge and owns no gap, so **Every gap has one owner** still holds.
- **Color with meaning:** color only for state, action or data, always paired with a non-color cue; a favorable value does not turn green just for being favorable.
- **Metadata yields to the title:** at rest, a row's tags stack and overlap so the title gets the width; on hover they spread into full tags ([Gabriel](https://x.com/gabriell_lab/status/2117611847805272267)).
  Keyboard focus spreads them too, and touch, with no hover, shows the full tags where they fit.
- **Equal peers, equal treatment:** equivalent items share type role, size, weight and number format; none grows because its text or value is longer.
- **Every gap has one owner:** the container (stack, grid) sets the gap and its children add no margin of their own; an odd gap is fixed in the grouping, never with a one-off margin.
- **Readable text:** body copy at a comfortable size, around 60 to 68 characters per line; never tiny gray text to make density fit.
- **Sentence-case headings** that state the conclusion or the question, with no all-caps eyebrows and no decorative section numbers.
- **Stillness by default:** motion only explains a state change, keeps continuity, or confirms an action; nothing reveals on scroll or moves on hover for decoration.
- **Reject generated-design reflexes:** decorative gradients, glows, glass and shadows; a centered hero followed by a card grid; pills for ordinary metadata; icons in colored tiles; a legend where a direct label fits.
- **Squint test:** at a glance the dominant element is obvious; with the text blurred, the hierarchy still shows grouping, emphasis and sequence.
