# Navigation

## Navigation and scrolling

Sources: John Phamous ([tabs above the fold](https://x.com/JohnPhamous/status/2097373167069307305), [scroll position](https://x.com/JohnPhamous/status/2089763024198586470), [breadcrumbs](https://x.com/JohnPhamous/status/2083240045566361794)), and the [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), State & Navigation.

- **Tabs above the fold:** a detail page's tab bar shows in the first viewport, even if it cuts into the content; it signals that more sits below.
- **Scroll only when needed:** after an action that adds content ("Show more posts"), scroll to it only if it landed off screen; if it is already visible, the position stays put.
- **Anchors land below the sticky header:** a section reached by a link gets `scroll-margin-top` of the header's height plus a small gap (64px in the post), so its heading is not hidden ([Andreas](https://x.com/andreaskruszaki/status/2125538988945535434)).
- **Breadcrumbs of any length:** on long paths, the first and last items stay visible and the middle ones collapse into a `…` that opens the list; long IDs never push the layout.
- **Switching tabs never moves the tab bar:** when the new panel is shorter or taller, the tab bar stays at the same screen position, so the next tab is where the pointer left it ([John Phamous](https://x.com/JohnPhamous/status/2074905153602572601)).
  A centered dialog breaks this, since it re-centers whenever its height changes; pin the edge next to the tabs and let the other one move: `top: max(1rem, 12dvh); translate: -50% 0` ([Nil](https://x.com/Nil_phy_dreamer/status/2125155684425642193)).
- **Links look like links and name their destination:** a text link uses the link color, and its label says where it goes or what it fixes ("Troubleshoot domain verification"), never "Learn more"; a disclosure says what it does ("Hide DNS configuration") ([marketplace listing](https://x.com/JohnPhamous/status/2084689582289981898), [DNS settings](https://x.com/JohnPhamous/status/2079978538602840525)).
- **The URL holds the state:** filters, tabs, pagination and expanded panels live in the URL, so a link reproduces the view and Back returns to it.
- **Hover emphasis never changes width:** a nav link that turns bold on hover pushes its neighbors, since heavier weights are wider; with a variable font that has a grade axis, darken it with `font-variation-settings: "GRAD" 150` instead ([Gabriel](https://x.com/gabriell_lab/status/2113978631127253395)).
- **Hold the modifier to reveal shortcuts:** holding ⌘ shows a shortcut tag on each sidebar item (⌘1–⌘9 jumps to it); the titles fade out under the tags while the tags fade in with a slight blur ([Gabriel](https://x.com/gabriell_lab/status/2118694481230692522)).
  In a browser, check the combination is not one the browser keeps for itself before binding it.

## Sidebars

Source: Nil's sidebar series ([flat](https://x.com/Nil_phy_dreamer/status/2127803589351641236), [nested](https://x.com/Nil_phy_dreamer/status/2128877738962587996), [rail](https://x.com/Nil_phy_dreamer/status/2129907571251139012)).

- **Few numbers set every line:** padding, icon size, gap and row height are the only values picked; the rest is computed from them, so changing one keeps everything aligned.
  With padding 8, icon 16, gap 8 and row 32: every icon, logo and avatar is centered at x 24 (`padding + row / 2`), all text starts at 40 (`icon center + icon / 2 + gap`), and the header is 48 tall (`row + 2 × padding`).
- **The right side mirrors the left:** counts, chevrons and trailing icons are centered as far from the right edge as the icons are from the left.
- **Rows touch, space separates groups:** rows have one height and no gap between them, and the sidebar header and the page's top bar share one center line.
- **A child starts where its parent's text does:** each level indents by `icon / 2 + gap`, so a child's icon is centered on the x where its parent's text starts, a text-only child lines up with its siblings' text, and the tree line runs down the center of the parent's icon.
  A group opens in 200 ms and closes in 150 ms.
- **A collapsed sidebar keeps what the labels said:** each label becomes the tooltip of its icon, and a count becomes a dot on the icon, so collapsing hides text, never information ([craftUI, collapsible sidebar](https://www.craftui.space/docs/blocks/collapsible-sidebar)).
- **An icon rail is as wide as the collapsed sidebar:** `row + 2 × padding` (48), with its buttons centered; the panel beside it repeats the same lines measured from its own edge.

## Accordions

- **Collapsed content stays findable:** an accordion renders its closed panels with `hidden="until-found"` instead of not rendering them, so ⌘F and fragment links find the text and the browser opens the panel (`beforematch` fires first) ([Gabriel](https://x.com/gabriell_lab/status/2103491403493847195), [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/hidden)).

## Go deeper

- Infinite canvas that pans and zooms like a native app: [canvas-navigation](../references/skills/batuhankarasakal/canvas-navigation/SKILL.md). Route changes with the View Transitions API: [page-transitions](../references/skills/batuhankarasakal/page-transitions/SKILL.md).
