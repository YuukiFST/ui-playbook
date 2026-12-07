# Navigation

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

## Accordions

- **Collapsed content stays findable:** an accordion renders its closed panels with `hidden="until-found"` instead of not rendering them, so ⌘F and fragment links find the text and the browser opens the panel (`beforematch` fires first) ([Gabriel](https://x.com/gabriell_lab/status/2103491403493847195), [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/hidden)).

## Go deeper

- Geist pages (anatomy, variants, states): [tabs](../references/vercel/geist/tabs.md), [breadcrumbs](../references/vercel/geist/breadcrumbs.md), [pagination](../references/vercel/geist/pagination.md), [keyboard-input](../references/vercel/geist/keyboard-input.md).
