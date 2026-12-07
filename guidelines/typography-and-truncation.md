# Typography and truncation

## Text over busy backgrounds

Source: [John Phamous, "stroke to increase contrast & prevent fuzziness"](https://x.com/JohnPhamous/status/2105708078612279364).

- **A 1px stroke in the page background color** around foreground text that sits on a busy or textured background (for example `-webkit-text-stroke`, checked for inner lines on fonts with overlapping contours) separates it from the texture and keeps its edges crisp.

## Truncation

- **Truncate identifiers in the middle:** a long path, URL, branch, SHA or model name keeps its start and end around a `…` (`apps/site/ap…/settings/page.tsx`), and truncates only when it does not fit ([John Phamous](https://x.com/JohnPhamous/status/2044464585143685400)).
  Screen readers and copy still get the full value.
- **Fade overflow with an eased mask:** text cut by a fade mask uses a multi-stop eased gradient, not a two-stop linear one; try the curves on the real string, since the best one depends on the content ([John Phamous](https://x.com/JohnPhamous/status/2100997031976489259)).
- **Clipped text ends in an ellipsis:** a truncated preview ends in `…`, and expanding it uses the system's one "Show more" pattern instead of a custom button ([John Phamous](https://x.com/JohnPhamous/status/2054611399222178036)).
- **Elided content uses the ellipsis character:** any placeholder for hidden content (`{…}`, `[…]`) is the single `…`, never three periods, which a monospace font spreads into a heavy dotted run ([John Phamous](https://x.com/JohnPhamous/status/2079616150187712612)).

## Go deeper

- Scale, wrapping, font features: [better-typography](../references/skills/jakubkrehel/better-typography/SKILL.md).
- Interface copy (labels, empty states, confirmations): [better-writing](../references/skills/jakubkrehel/better-writing/SKILL.md).
- Craft articles: [font-smoothing](../references/skills/craft/articles/typography/font-smoothing.mdx), [letter-spacing](../references/skills/craft/articles/typography/letter-spacing.mdx), [optical-alignment](../references/skills/craft/articles/typography/optical-alignment.mdx), [tabular-numbers](../references/skills/craft/articles/typography/tabular-numbers.mdx), [text-wrapping](../references/skills/craft/articles/typography/text-wrapping.mdx).
- Geist pages (anatomy, variants, states): [typography](../references/vercel/geist/typography.md), [font](../references/vercel/geist/font.md), [middle-truncate](../references/vercel/geist/middle-truncate.md), [description](../references/vercel/geist/description.md), [show-more](../references/vercel/geist/show-more.md), [text-with-copy-button](../references/vercel/geist/text-with-copy-button.md).
