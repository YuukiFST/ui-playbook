# Typography and truncation

## Text over busy backgrounds

Source: [John Phamous, "stroke to increase contrast & prevent fuzziness"](https://x.com/JohnPhamous/status/2105708078612279364).

- **A 1px stroke in the page background color** around foreground text that sits on a busy or textured background (for example `-webkit-text-stroke`, checked for inner lines on fonts with overlapping contours) separates it from the texture and keeps its edges crisp.

## Choosing a font

Source: [volkan](https://x.com/volkanakielle/status/2127445069208637463), ten free fonts, all under the OFL 1.1 license.

- **No brand font yet, start from a free one that fits the job:** Geist, Inter or Manrope for the interface and body; JetBrains Mono for code and IBM Plex Mono for data; Space Grotesk, Bricolage Grotesque, Fraunces or Instrument Serif for headlines; Newsreader for long reading.
  A product needs one for the interface and at most one more with a job of its own; the project's existing font always wins.
- **Check the weights before choosing:** Instrument Serif has only 400, so a bold heading in it is faked by the browser; Space Grotesk goes from 300 to 700.

## Wrapping and rhythm

- **No heading leaves one word alone:** `text-wrap: balance` on every heading evens its lines at any width, so "week" never drops to a line by itself ([Andreas](https://x.com/andreaskruszaki/status/2118545042600268226), [Aleks](https://x.com/aleksksaa/status/2132513308867781106)).
  Body text uses `text-wrap: pretty` instead.
- **A long word wraps inside its box:** names, emails and other user text get `overflow-wrap: anywhere`, so a long surname breaks instead of running out of the card ([Andreas](https://x.com/andreaskruszaki/status/2124808676787556406)).
  In a table or flex row, give that column a minimum width, since `anywhere` also lets it shrink to a few letters.
- **Line height lands on the 4px grid:** `line-height: round(up, 1.5em, 4px)` turns the 21px of 14px text into 24px, so side-by-side columns in 16px and 14px keep their lines level ([Andreas](https://x.com/andreaskruszaki/status/2122640137545007148)).
  Set it on each text element: an `em` line height is inherited as a fixed length.
- **Underlines clear the letters:** `text-underline-offset: 0.2em` drops the line below the baseline, away from the letters ([Andreas](https://x.com/andreaskruszaki/status/2129160854302323172)).

## Truncation

- **Cut what repeats, keep what differs:** titles differ at the start, so cut the end; file names differ at both ends, so cut the middle; a list of changed files shares its folders, so cut the start (`…/invoice-filters.tsx`) ([Nil](https://x.com/Nil_phy_dreamer/status/2128451792451129829)).
  In CSS, the start is cut with `direction: rtl; text-align: left` on the container; wrap the path in `<bdi dir="ltr">`, or a leading `/` or `.` jumps to the other end.
- **Truncate identifiers in the middle:** a long path, file name, URL, branch, SHA or model name keeps its start and end around a `…` (`apps/site/ap…/settings/page.tsx`), and truncates only when it does not fit ([John Phamous](https://x.com/JohnPhamous/status/2044464585143685400)).
  In a file list the kept end covers what tells the files apart plus the extension (`Q4-board…v4-notes.pdf`), so versions never look the same; a fixed number of characters is enough only when every name ends alike ([Michael Filipiuk](https://x.com/MichaelFilipiuk/status/2129564538362290230), [Andreas](https://x.com/andreaskruszaki/status/2120837761326547341)).
  Screen readers and copy still get the full value.
- **Fade overflow with an eased mask:** text cut by a fade mask uses a multi-stop eased gradient, not a two-stop linear one; try the curves on the real string, since the best one depends on the content ([John Phamous](https://x.com/JohnPhamous/status/2100997031976489259)).
- **A cut sidebar title scrolls on hover:** long titles stay on one line with a faded end, and hovering or focusing the row slides the text to its end, instead of wrapping to two lines ([Nil](https://x.com/Nil_phy_dreamer/status/2103468801291391216)).
  Only titles that overflow move; under `prefers-reduced-motion: reduce` a tooltip shows the full title, and touch, with no hover, shows it on the opened page.
- **Clipped text ends in an ellipsis:** a truncated preview ends in `…`, and expanding it uses the system's one "Show more" pattern instead of a custom button ([John Phamous](https://x.com/JohnPhamous/status/2054611399222178036)).
  The `…` says there is more to open; a single line whose end you reach in place (a secret in a field, a sidebar title that slides on hover) fades instead, as the two rules above show.
- **Elided content uses the ellipsis character:** any placeholder for hidden content (`{…}`, `[…]`) is the single `…`, never three periods, which a monospace font spreads into a heavy dotted run ([John Phamous](https://x.com/JohnPhamous/status/2079616150187712612)).

## Go deeper

- Scale, wrapping, font features: [better-typography](../references/skills/jakubkrehel/better-typography/SKILL.md).
- Interface copy (labels, empty states, confirmations): [better-writing](../references/skills/jakubkrehel/better-writing/SKILL.md).
- Craft articles: [font-smoothing](../references/skills/craft/articles/typography/font-smoothing.mdx), [letter-spacing](../references/skills/craft/articles/typography/letter-spacing.mdx), [optical-alignment](../references/skills/craft/articles/typography/optical-alignment.mdx), [tabular-numbers](../references/skills/craft/articles/typography/tabular-numbers.mdx), [text-wrapping](../references/skills/craft/articles/typography/text-wrapping.mdx).
- Batu's skills: quotes, dashes and primes in [typography-details](../references/skills/batuhankarasakal/typography-details/SKILL.md); one letter case per role in [ui-casing](../references/skills/batuhankarasakal/ui-casing/SKILL.md); button, error and empty-state copy in [ux-writing](../references/skills/batuhankarasakal/ux-writing/SKILL.md).
