# Layout and hierarchy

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

- **One container per group:** remove wrapper layers (a section around cards, a box inside a card, a background behind a header) until each group has one surface, and delete a subtitle that only restates its heading; a tinted callout that carries its own message (a reading of the data, an alert) is content, not a wrapper, and stays ([feature flags](https://x.com/JohnPhamous/status/2082515253901045825), [marketplace](https://x.com/JohnPhamous/status/2084689582289981898)).
  A summary row does not repeat a value already visible below it, and a separator between blocks already apart goes ([env var types](https://x.com/JohnPhamous/status/2084327193753330146)).
- **Lead with the action:** an instruction opens with what the user must do, then why ("Update the DNS records at your provider to match the records below") ([post](https://x.com/JohnPhamous/status/2079978538602840525)).
- **Blocks share edges:** a panel's description, alerts, table and notes start on one left edge, and a page's header, media and body share its vertical grid lines ([DNS settings](https://x.com/JohnPhamous/status/2079978538602840525), [marketplace](https://x.com/JohnPhamous/status/2084689582289981898)).
- **A title above a card lines up with the text inside it:** it gets the card's horizontal padding, so title and content share one left edge instead of the title following the card's border ([n___vc](https://x.com/n___vc/status/2082457653624627400)).
- **Align ink, not boxes:** a column of numerals or icons under a heading shifts by the glyph's side bearing (2px in the post) so the visible edges line up, checked against a guide line ([post](https://x.com/JohnPhamous/status/2099547481952633175)); an icon inside a label ("Build in [logo]") sits on the text's line so it reads as a word ([post](https://x.com/JohnPhamous/status/2084689582289981898)).
- **The icon hangs from the title:** beside a title with a description, the icon aligns to the top of the title's capitals (`align-items: start` on the row, `text-box: cap alphabetic` on the title), so it stays put when the description wraps instead of floating to the middle ([Andreas](https://x.com/andreaskruszaki/status/2119385433796927751)).
  That suits an icon in a tile; a checkbox or a bare icon the size of the text centers on the first line: put it in a slot exactly one line tall (`height: 1lh`, content centered) at the start of the row, or give it `align-items: start` and `margin-top: calc((1lh - 1em) / 2)`, so it stays on line one at any font size ([nexvyn](https://x.com/nexvyn/status/2128001535523381552), [Pratik](https://x.com/maybepratik/status/2130214998765142479)).
  `align-items: center` drops it to the middle of the wrapped label, and plain `flex-start` leaves a 16px box 4px too high in a 24px line.
- **Pad the ink, not the line box:** a line of text carries empty space above and below its letters, so a card's 24px padding looks like 30px on top and 28px at the bottom; `text-box: trim-both cap alphabetic` on the card makes it look like 24px ([Nil](https://x.com/Nil_phy_dreamer/status/2127106369429869014)).
  In a flex or grid card, put it on the first and last text elements, since the trim does not reach into flex or grid items.
- **Failures outweigh successes:** in a list of mostly successes, the error icon is a filled high-contrast shape and success a light glyph, so the rare failure stands out by shape and weight, not hue alone ([post](https://x.com/JohnPhamous/status/2081790478375346239)).

## Alignment pass

Source: [Pritam Paul](https://x.com/pritamux/status/2124157134212673722) and the [gridlines](../references/skills/gridlines/SKILL.md) skill, which measures the rendered page and lists every item off its line.

- **Draw the lines, then move the items:** on a screen that looks off, draw vertical guides through each container's icons, text and trailing items and correct what sits 2px or more away; by eye, each panel drifts by 2 to 4px and nobody can say which edge was meant.
- **The outlier moves, not the majority:** the line is where most rows already are, unless the project documents another.
- **Fix the container, not the item:** change the padding or a shared inset variable that header and rows both read; a one-off margin on a label misses again on the next row.
- **Section headers start on the icon edge:** in a sidebar or list with icons, the group's header lines up with the icons and not with the labels, which shows that it owns the group.
- **A toolbar has one center line:** every item is centered on it whatever its height, and the first and last items sit on the lines of the panel below.
- **A button in a panel's corner nests so its label meets the text:** button edge = text line minus the button's own padding (text at 16px and 8px of padding put the button at 8px), as **Align the text, not the tint** does for chips.

## Stable layout

- **Say which children shrink:** in a flex row, icons, avatars, checkboxes and icon buttons get `flex-shrink: 0` so a circle never squashes into a capsule, and the child holding text gets `min-width: 0` (`minmax(0, 1fr)` on a grid track) so a long word or URL cannot push the row past the viewport; ellipsis does nothing until it has it ([better-layout](../references/skills/jakubkrehel/better-layout/SKILL.md)).

- **A scrollbar that appears moves nothing:** any panel whose content may overflow reserves the scrollbar's space (`scrollbar-gutter: stable`), so the content stays put when the scrollbar shows or hides ([John Phamous](https://x.com/JohnPhamous/status/2053886627404275789)).
  It matters most in a list with right-aligned numbers, which jump 12px sideways when the list outgrows its box; a header outside the scrolling area reserves the same space, or it stops lining up with its column ([Jay](https://x.com/uiwithjay/status/2127642891355042162)).

## Go deeper

- Alignment pass with guides drawn on the page: [gridlines](../references/skills/gridlines/SKILL.md).
- Grouping, alignment, responsive structure: [better-layout](../references/skills/jakubkrehel/better-layout/SKILL.md).
- Content that jumps: [fix-layout-shift](../references/skills/emilkowalski/fix-layout-shift/SKILL.md).
- Composition of report and marketing pages: [design](../references/vercel/design.md).
- Craft articles: [html-background](../references/skills/craft/articles/layout/html-background.mdx), [scroll-fades](../references/skills/craft/articles/layout/scroll-fades.mdx), [clip-path](../references/skills/craft/articles/layout/clip-path.mdx).
- Split panes and resizable sidebars: [resizable-panels](../references/skills/batuhankarasakal/resizable-panels/SKILL.md). Snapping and smart guides on a canvas: [smart-guides](../references/skills/batuhankarasakal/smart-guides/SKILL.md).
