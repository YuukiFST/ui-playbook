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
- **Preview where the predicted choice leads:** once the pointer's velocity points at one of two buttons, the illustration around them already shows what that choice means (red and unlocked for "Remind me later", blue and locked for "Set up"), before the click ([John Phamous](https://x.com/JohnPhamous/status/2121305863449366854)).
- **Fast mutations:** a `POST`, `PATCH` or `DELETE` answers in under 500 ms, or the UI updates optimistically and rolls back or offers Undo on failure ([Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), Feedback and Performance).

## Loading states

Source: [John Phamous, "make loading the page feel faster"](https://x.com/JohnPhamous/status/2087588688545132921).

- **One skeleton, shaped like the result:** the skeleton matches the final layout (rows, columns, the search bar above the list) and stays the same skeleton until content arrives; a second, different skeleton in between reads as a layout jump.
- **Skeleton, not spinner, for content that has a shape:** a spinner says "an operation is running", a skeleton says "this content is coming"; mixing them on one screen implies two kinds of waiting.
- **Swap once, when everything is ready:** wait until the content's images (favicons, avatars) have loaded before replacing the skeleton, so they do not pop in one by one as visual noise.
- **No skeleton when the content is known:** a state the client can render immediately (logged out, empty account) renders its final content directly.
- **Then make it faster:** polish hides the wait, it does not remove it; the post paired the skeleton fix with a 66% faster API p50.
- **Static chrome is real while loading:** the title, description and footer links render as final content right away; only the parts that wait for data are skeletons ([John Phamous](https://x.com/JohnPhamous/status/2092299728205889687)).
- **A deep link renders its destination, not the pages on the way:** a URL that opens a dialog goes from the shell straight to the final page with that dialog open, never through another page's skeleton or a placeholder dialog; the post's fix took CLS from 0.115 to 0.0083 ([John Phamous](https://x.com/JohnPhamous/status/2098460318980886900)).

## Every state, rendered

Source: [John Phamous, request outcomes](https://x.com/JohnPhamous/status/2090850189489889527).

- **Render each state of the state machine side by side:** success, fallback, client error, server error, timeout, and each data variant (chat, embedding, image, video) in one catalog page, so a weak state shows next to a good one.
- **Same anatomy, honest differences:** every variant keeps the same panel structure, and only what truly differs changes (amber for a 4xx the client can fix, red for a 5xx or timeout, "Usage data is unavailable for this request" instead of zeros).
- **The catalog is the regression test:** a screenshot diff of the catalog page catches a state that breaks.
- **A harness that drives the real component:** model the flow as a state machine and build a test page that mounts the production component and jumps straight to any state, so a tester reaches step 4 without clicking through steps 1 to 3 ([John Phamous](https://x.com/JohnPhamous/status/2059322499570290812)).
  It has one switch per failure point ("fail the next verification request", "cancel the next passkey prompt"), so every error path is reachable by hand or by a test, and an event log shows each transition.

## Hit targets

Source: [John Phamous, "hit targets should match visual regions"](https://x.com/JohnPhamous/status/2112231058142093723).

- **Text regions hug the text:** in a clickable row, the selectable text regions are only as wide as the text itself, so the rest of the row stays the row's link target; full-width text boxes steal clicks from the anchor.
- **Trailing actions keep their own target:** a row menu (`…`) sits outside the text regions, so a click on it never lands on the date or the avatar.
- **Controls at an edge reach the edge:** a control against the edge of a window or panel extends its hit area to that edge, so a pointer pushed against the frame still lands on it (Fitts' law) ([John Phamous](https://x.com/JohnPhamous/status/2045191874663862601)).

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
- **A scrollbar that appears moves nothing:** any panel whose content may overflow reserves the scrollbar's space (`scrollbar-gutter: stable`), so the content stays put when the scrollbar shows or hides ([John Phamous](https://x.com/JohnPhamous/status/2053886627404275789)).
- **Truncate identifiers in the middle:** a long path, URL, branch, SHA or model name keeps its start and end around a `…` (`apps/site/ap…/settings/page.tsx`), and truncates only when it does not fit ([John Phamous](https://x.com/JohnPhamous/status/2044464585143685400)).
  Screen readers and copy still get the full value.
- **Fade overflow with an eased mask:** text cut by a fade mask uses a multi-stop eased gradient, not a two-stop linear one; try the curves on the real string, since the best one depends on the content ([John Phamous](https://x.com/JohnPhamous/status/2100997031976489259)).
- **Clipped text ends in an ellipsis:** a truncated preview ends in `…`, and expanding it uses the system's one "Show more" pattern instead of a custom button ([John Phamous](https://x.com/JohnPhamous/status/2054611399222178036)).
- **Elided content uses the ellipsis character:** any placeholder for hidden content (`{…}`, `[…]`) is the single `…`, never three periods, which a monospace font spreads into a heavy dotted run ([John Phamous](https://x.com/JohnPhamous/status/2079616150187712612)).
- **A scrolling menu cuts its last item:** its max height leaves the bottom item partly visible, which signals there is more below ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).
- **Brands show their logo:** options that stand for a brand (providers, integrations, harnesses) show the logo and the display name ("Codex", not `codex`), so people recognize them instead of reading them ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324), [benchmark table](https://x.com/JohnPhamous/status/2104620912192659570)).
- **Selection outlines are never clipped:** a selected thumbnail's border or ring stays fully visible inside its scroll or overflow container ([John Phamous](https://x.com/JohnPhamous/status/2084689582289981898)).
- **Secondary icon buttons step back:** a copy button beside a value is smaller and in a muted color, so the eye reads the data first ([copy button](https://x.com/JohnPhamous/status/2055336191478939791), [DNS settings](https://x.com/JohnPhamous/status/2079978538602840525)).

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
- **Icon swaps scale from about 75%, not 0:** when one icon turns into another (copy into check), both scale between about 75% and 100% while they cross-fade, so the swap never passes through an empty spot ([John Phamous](https://x.com/JohnPhamous/status/2055336191478939791)).
- **Code samples retype only what changed:** when a control changes a value inside a displayed code sample, the edit plays as typing from the first character that differs, while the rest of the code stays still ([John Phamous](https://x.com/JohnPhamous/status/2057148180845007181)).
  A new choice restarts from the current text instead of queueing behind the running animation; under `prefers-reduced-motion: reduce` the new text appears at once.
- **What `display: none` hides fades out:** an element shown or hidden by `display` (sidebar labels on collapse, a table column dropped at a narrow width, a sidebar that becomes a tab bar at a breakpoint) transitions `opacity` together with `display … allow-discrete`, with `@starting-style` for the entry, so it fades instead of being cut off ([sidebar](https://x.com/nonzeroexitcode/status/2114059059968024615), [table column](https://x.com/nonzeroexitcode/status/2114738840975872236), [breakpoint](https://x.com/nonzeroexitcode/status/2115922759197049045), [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/transition-behavior)).
  MDN marks `transition-behavior` as limited availability; declare the plain `transition` first, so browsers without it just switch instantly.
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
- **Focus the field that still needs input:** on a desktop page whose job is one form, focus goes to the first field the user must fill, skipping the ones already prefilled ([John Phamous](https://x.com/JohnPhamous/status/2092299728205889687)).

## Forms

Sources: John Phamous ([address](https://x.com/JohnPhamous/status/2112593448109035761), [textarea](https://x.com/JohnPhamous/status/2086863914021834987)).

- **Paste the whole address:** pasting a full address into the first line splits it and fills the other fields (number, city, state, postal code); the user checks instead of retyping.
- **Textarea grows with its content:** the field gets taller as text is added (`field-sizing: content`, with a max height), instead of trapping the text in its own scroll box.
- **Follow-up actions end in an ellipsis:** a menu item that opens a further step reads "Rename…", with the `…` character, not three periods ([Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), Feedback).
- **Options state their consequence:** each choice in a radio group says what happens once it is chosen ("You can't reveal this value after saving"), then when to pick it ("Use for passwords, API keys and tokens"), and the group has a field label like any other input ([John Phamous](https://x.com/JohnPhamous/status/2084327193753330146)).
- **Say where to find what you ask for:** a field asking for something the user may not remember names where it lives (the exact email subject to search for), and when that place is known, one link opens it with the search prefilled ([John Phamous](https://x.com/JohnPhamous/status/2074542720643940610)).
- **Shift-click selects a range:** in a checkbox list, Shift+click checks every item between the last one clicked and this one, and while Shift is held, hovering previews the range; the collapsed trigger reads "12 selected" ([John Phamous](https://x.com/JohnPhamous/status/2092662120932663409)).
- **Phone input:** the button names the action ("Send code", not "Continue"); the country picker puts the countries of the browser's language and locale on top, matches names, dial codes and aliases ("+44", "UK", "United Kingdom"), gives every flag one aspect ratio with a hairline border, and right-aligns the dial codes ([John Phamous](https://x.com/JohnPhamous/status/2127828836138234138)).

## Navigation and scrolling

Sources: John Phamous ([tabs above the fold](https://x.com/JohnPhamous/status/2097373167069307305), [scroll position](https://x.com/JohnPhamous/status/2089763024198586470), [breadcrumbs](https://x.com/JohnPhamous/status/2083240045566361794)), and the [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), State & Navigation.

- **Tabs above the fold:** a detail page's tab bar shows in the first viewport, even if it cuts into the content; it signals that more sits below.
- **Scroll only when needed:** after an action that adds content ("Show more posts"), scroll to it only if it landed off screen; if it is already visible, the position stays put.
- **Breadcrumbs of any length:** on long paths, the first and last items stay visible and the middle ones collapse into a `…` that opens the list; long IDs never push the layout.
- **Switching tabs never moves the tab bar:** when the new panel is shorter or taller, the tab bar stays at the same screen position, so the next tab is where the pointer left it ([John Phamous](https://x.com/JohnPhamous/status/2074905153602572601)).
- **Links look like links and name their destination:** a text link uses the link color, and its label says where it goes or what it fixes ("Troubleshoot domain verification"), never "Learn more"; a disclosure says what it does ("Hide DNS configuration") ([marketplace listing](https://x.com/JohnPhamous/status/2084689582289981898), [DNS settings](https://x.com/JohnPhamous/status/2079978538602840525)).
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
- **Bubbles fit their text:** a multi-line bubble uses a smaller radius than a one-line pill, wraps without a lone last word (`text-wrap: pretty`), shrinks to its longest line, and has slightly less padding on the tail side so the text looks centered ([John Phamous](https://x.com/JohnPhamous/status/2052074680828514483)).
- **Show the message, not its envelope:** a message that arrives wrapped in integration metadata (IDs, channel, XML tags) shows its human content in the transcript and the summary; the metadata sits behind a details view ([John Phamous](https://x.com/JohnPhamous/status/2082152865225924801)).

## Tables

Sources: [John Phamous, numeric columns](https://x.com/JohnPhamous/status/2109694364024979820), [add-ons table](https://x.com/JohnPhamous/status/2120581084731806104), and the "Data and evidence" section of [vercel.com/design.md](https://vercel.com/design.md).

- **Numbers right-aligned, header too:** numeric columns align right, and their header follows the same alignment; text columns align left.
- **Tabular figures, one precision:** `font-variant-numeric: tabular-nums` and the same number of decimals down the whole column, with no fake precision.
- **Rows align on the first text line:** body cells use `vertical-align: baseline`, even when one cell wraps; only multi-line headers align to the bottom.
- **No repeated category column:** a category shared by a run of rows becomes a row group, not a column repeating one value.
- **Row labels on one line:** the label column gets enough width that short labels never wrap while other columns have room to spare.
- **Wide tables own the section:** five or more columns take the full width, with the introduction above, never squeezed beside prose.
- **One value per column:** two measures never share a cell (`40K / 210`); each gets its own column, so each sorts and scans on its own, and round values keep the column's decimal (`203.0K`) ([John Phamous](https://x.com/JohnPhamous/status/2066570184148877409)).
- **One unit per column:** every cell uses the same unit and the same parts (all tokens in K, every duration as `3h 39m 02s`), never `1.7M` next to `973.0K`; a column that can be derived from another one shown is dropped ([John Phamous](https://x.com/JohnPhamous/status/2104620912192659570)).
- **Strip the repeated prefix:** when every value in a column starts with the same token (a bot mention, a namespace), drop it so the width goes to the part that differs ([John Phamous](https://x.com/JohnPhamous/status/2065120633873375428)).
- **Recent times are relative, exact on hover:** a recency column shows "3 hours ago", a short date for older items ("on Mar 31"), and the full timestamp in the viewer's timezone on hover, so the header needs no timezone ([John Phamous](https://x.com/JohnPhamous/status/2094836442250014936)).
- **Yes/no as marks:** a true-or-false property gets its own narrow column of ✓/✕ ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).
- **Discount beside the old price:** the current price comes first, with the original struck through and muted below it ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).
- **The search placeholder names its scope:** "Search models and providers…" when it matches more than one field; filters of different kinds sit in labeled groups, and a jargon option carries an info tooltip ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).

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
- **Series differ by shape and color:** each series in a scatter plot gets its own marker shape as well as its color, in the plot and the legend ([John Phamous](https://x.com/JohnPhamous/status/2104620912192659570)).

## Diagrams

Source: [John Phamous, state-machine diagram](https://x.com/JohnPhamous/status/2100272257855811633).

- **Layout shows start and end:** the entry is the top node, the end state is the lowest element; no extra "start" or "end" markers.
- **Fewest bends, ranks and columns:** route edges with as few bends and forks as possible, pack nodes into as few rows and columns as possible, and space the branches of a fork equally.
- **Arrowheads stop short:** a small gap between an arrowhead and its node keeps the joint from looking fuzzy; edge labels sit as small pills on the edge.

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

From more of John Phamous's email posts ([invitation](https://x.com/JohnPhamous/status/2042652611317502426), [sign-in alert](https://x.com/JohnPhamous/status/2044826931003363363), [shared deployment](https://x.com/JohnPhamous/status/2085051969627115527), [failed deployment](https://x.com/JohnPhamous/status/2102446587209458123)):

- **A heading that states the event:** the body opens with what happened ("Production deployment failed"), not "Hi name,", and names the exact object (project, branch, commit, identifiers in code style).
- **Say why it failed:** a failure email carries the cause in a highlighted box (error type and its one-line message), so the reader knows the fix before opening the product.
- **Absolute dates:** "Expires March 27, 2026", never "expires in 72 hours", since the email is read at an unknown time.
- **Human-readable values:** "Chrome 124 on macOS 15.4", not a raw user-agent string.
- **Name the sender fully, show the full destination:** a person appears by display name and email, not by handle, and the button's full URL is printed so the reader can check it against phishing; a note the sender wrote is quoted in its own block.
- **Say who it was sent to:** the footer names the recipient and what to do if they did not expect it, in two short lines ("Didn't expect this? Safe to ignore.").
- **One noun for one thing, fewer words:** once it is an "invitation" it is never also an "invite"; active voice, and one style per element (links, buttons, code, titles) across every template.

## Preventing mistakes

Source: [John Phamous](https://x.com/JohnPhamous/status/2116217344515268796).

- **Steer away from the likely error:** never prefill the previous recipient when reusing it would send to the wrong person.
- **Warn before leaving the team:** sending to an address outside the organization shows a warning beside the field before sending, without blocking someone who meant it.

From more of John Phamous's posts, linked per rule:

- **Say what deleting does, not "Are you sure?":** the confirmation names the item and the concrete outcome in the system's terms ("requests with this key will return 401"), and shows what tells items apart (created, last used, recent activity), so "last used 2 minutes ago" stops a wrong delete ([post](https://x.com/JohnPhamous/status/2036129614888870363)).
  For an irreversible delete, the button stays disabled until the user types the item's name.
- **Safe by default, the warning carries the fix:** a new item starts on the safe setting, and leaving it shows a warning icon inside the field whose tooltip explains the risk in one sentence and offers a one-click button for the safe choice ([post](https://x.com/JohnPhamous/status/2047001297367519678)).
- **Guidance appears only when needed:** the form is plain at rest, and each warning appears beside the field that caused it, only when the risky input is detected ([post](https://x.com/JohnPhamous/status/2051349971958734881)):
  a secret pasted into a free-text note ([post](https://x.com/JohnPhamous/status/2049175625576088046)), a name whose public prefix would expose a secret, and leading or trailing whitespace or line breaks, drawn as visible `·` and `↵` markers instead of saved or trimmed silently.
- **A bulk action shows only what will change:** it lists the items it will modify as a before → after pair, collapses the untouched ones into one count row ("5 projects already protected"), and each option says exactly what it covers and what stays exposed ([post](https://x.com/JohnPhamous/status/2093024503878320586)).

## Error messages

Source: [John Phamous, error message copywriting](https://x.com/JohnPhamous/status/2076717046763811128).

- **No dead ends:** every error ends with the action that fixes it ("Grant it access in GitHub, then try again"), naming where to do it when that is outside the product.
- **No ambiguity:** quote the value that failed ("A repository named "{name}" already exists"), state the limit or the valid options ("must be github, gitlab or bitbucket"), in the user's terms, not the system's ("endpoint", "specified").
- **Short and direct:** imperative verbs, contractions, no "Please" or "In order to".

## Dialogs

Sources: John Phamous ([toolbar modals](https://x.com/JohnPhamous/status/2079253784434479279), [phone input](https://x.com/JohnPhamous/status/2127828836138234138)).

- **Title is the action, description is benefit then constraint:** "Use shared flag overrides", not the feature's name; then what it gives and its limit ("Only your session is affected").
- **Two buttons that name both outcomes:** a secondary and a primary button whose labels each name the result ("Skip overrides" / "Log in"), instead of one button plus a "Continue without…" link.
- **A dialog inside someone else's page says whose it is:** a modal injected into a host app (toolbar, widget, embed) shows the brand wordmark, names the product in its copy without breaking the name across lines, and uses a stronger border and shadow to separate from any host page.
- **No decoration in a task dialog:** an avatar or illustration that carries no information goes.

## Verification (2FA, re-authentication)

Sources: John Phamous ([sudo mode](https://x.com/JohnPhamous/status/2118782796181512599), [2FA flows](https://x.com/JohnPhamous/status/2047363639582261344)).

- **Last method first:** the step opens on the method the user chose last time, with the others behind "Use another method".
- **Say where the code is:** an icon and one line name where the code arrives (authenticator app, or the exact email address), so nobody checks the wrong place; for email, the domain's MX record picks the provider for a direct "Open Gmail" link, next to "Resend code".
- **Paste anywhere:** the code input accepts a pasted code even when no field has focus, and fills every box; a page whose only job is the code may focus it on load (the **Autofocus** exception).
- **Explain the friction:** the extra step carries a collapsed "Why verify again?" that states what it protects, and a failed code says what to try next.

## Inspecting data (logs, JSON, traces)

Source: John Phamous, linked per rule.

- **Copy the whole record as Markdown:** a detail view's copy button puts a Markdown document on the clipboard (a heading with the ID, `Label: value` lines, one section per group, errors in full, missing data as a sentence), so it pastes cleanly into an issue, a chat or an agent prompt ([request](https://x.com/JohnPhamous/status/2095198831835312517), [agent turn](https://x.com/JohnPhamous/status/2064782411276447870)).
  The clipboard gets full precision (ISO timestamps, `189,527`) even when the screen shows "1 hour ago" and "190K".
- **Compress what goes to an agent:** text exported for an LLM merges related fields into one line (`POST /path → 200`), drops decoration, and collapses runs of identical entries into one line with a count and a range (`×10 → 200 24–79ms`); the post halved the tokens without losing a fact ([post](https://x.com/JohnPhamous/status/2044102169889317178)).
- **Repeated names get a distinguishing snippet:** in a list where many rows share a name (tool calls, jobs), the start of each row's input follows the name, muted and truncated to one line ([post](https://x.com/JohnPhamous/status/2069831676457517152)).
- **A failure summary for readers who don't debug:** a failed step gets a readable title ("Draft socials", not `draft_socials`) and one sentence on what it tried and why it stopped; the raw payload sits one level down ([post](https://x.com/JohnPhamous/status/2071643618461524361)).
- **Payloads render as a tree:** an object in a log line shows as an indented, syntax-colored, collapsible tree after the message, using the tree pattern (`role="tree"`, arrow keys) ([post](https://x.com/JohnPhamous/status/2078166599836869025)).
- **Toggles never select text:** clicking or double-clicking an expand chevron opens the node without highlighting anything, while keys and values keep native selection across lines and collapsed nodes ([post](https://x.com/JohnPhamous/status/2077441868594614386)).

## Commands, CLIs and agents

Source: John Phamous, linked per rule; Vercel's full CLI guide is in [`references/skills/vercel-cli-ux/SKILL.md`](references/skills/vercel-cli-ux/SKILL.md).

- **Errors end in exact commands:** a refused action says why and prints the command that fixes it, one per intent ("Keep it private: … / Expose it publicly: …"); in agent or JSON mode the same guidance comes as data: `status`, `reason`, and `next: [{ command, when }]` ([post](https://x.com/JohnPhamous/status/2097010769284268367)).
- **Preview before mutation:** an update prints what will change and writes nothing until confirmed; a side effect the tool cannot handle is named ("Removing this variable does not revoke the credential").
- **Warn, don't block, when the user may be right:** a risky value is saved with a warning; a value that cannot be shown gets a visible placeholder (`[SENSITIVE]`), never a silent drop, and a property that changes behavior is its own column in listings.
- **Next steps lead to the happy path:** after success, the output ends with next steps, each a description plus the exact command, the first being the setup that automates the flow ([post](https://x.com/JohnPhamous/status/2097735541144113615)).
- **A 404 is a next step:** a not-found response names the missing path, suggests the closest pages with one line each, links the full index, and answers in the format asked for (Markdown for `Accept: text/markdown`) ([post](https://x.com/JohnPhamous/status/2085776743491899544)).
- **Code blocks say where they run:** when steps switch environments (local terminal, remote shell), each block's header names the environment with its own icon ([post](https://x.com/JohnPhamous/status/2095561216051872163)).

## Access requests

Source: [John Phamous](https://x.com/JohnPhamous/status/2072730779004874822).

- **Name what is being requested:** the page shows the exact resource and who must approve, before the request button.
- **Identify the account by email:** "Logged in as" shows the email and avatar next to "Switch account", since the wrong account is the most common cause.
- **Say what happens next:** after sending, say who was notified and what changes once they approve; someone returning sees "Requested 2 hours ago", not a fresh button.

## Notification feed

Source: [John Phamous](https://x.com/JohnPhamous/status/2069106900437012534).

- **Timestamp on the first line:** each item's time sits right-aligned on its first line in short form ("7m", "4h", then "Jun 8"), not on a line of its own.
- **Unread as a badge on the icon:** the unread dot overlaps the corner of the item's icon, giving its column back to the text.

## Page shell and slow networks

Sources: John Phamous ([theme-color](https://x.com/JohnPhamous/status/2072368394775707786), [wedding site](https://x.com/JohnPhamous/status/2127108342237843919)).

- **Browser chrome matches the header:** `<meta name="theme-color">` takes the top bar's background, one value per scheme (`media="(prefers-color-scheme: dark)"`), so toolbar and page read as one surface.
- **Start in the reader's language:** the first language comes from `Accept-Language`, and a locale with a dense script or an older audience gets a larger base size.
- **Ship only the glyphs used:** subset large fonts (the post's CJK font went from 4.9 MB to 63 KB), and on unreliable networks combine small images into one request.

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

From John Phamous's polish posts, linked per rule:

- **One container per group:** remove wrapper layers (a section around cards, a box inside a card, a background behind a header) until each group has one surface, and delete a subtitle that only restates its heading ([feature flags](https://x.com/JohnPhamous/status/2082515253901045825), [marketplace](https://x.com/JohnPhamous/status/2084689582289981898)).
  A summary row does not repeat a value already visible below it, and a separator between blocks already apart goes ([env var types](https://x.com/JohnPhamous/status/2084327193753330146)).
- **Lead with the action:** an instruction opens with what the user must do, then why ("Update the DNS records at your provider to match the records below") ([post](https://x.com/JohnPhamous/status/2079978538602840525)).
- **Blocks share edges:** a panel's description, alerts, table and notes start on one left edge, and a page's header, media and body share its vertical grid lines ([DNS settings](https://x.com/JohnPhamous/status/2079978538602840525), [marketplace](https://x.com/JohnPhamous/status/2084689582289981898)).
- **Align ink, not boxes:** a column of numerals or icons under a heading shifts by the glyph's side bearing (2px in the post) so the visible edges line up, checked against a guide line ([post](https://x.com/JohnPhamous/status/2099547481952633175)); an icon inside a label ("Build in [logo]") sits on the text's line so it reads as a word ([post](https://x.com/JohnPhamous/status/2084689582289981898)).
- **Failures outweigh successes:** in a list of mostly successes, the error icon is a filled high-contrast shape and success a light glyph, so the rare failure stands out by shape and weight, not hue alone ([post](https://x.com/JohnPhamous/status/2081790478375346239)).
