# AI slop

Slop is a choice made by reflex instead of for the product: it could be pasted into an unrelated app unchanged.
Source: MengTo's [no-ai-design-slop](../references/skills/mengto/no-ai-design-slop/SKILL.md), plus **Reject generated-design reflexes** in [layout-and-hierarchy](layout-and-hierarchy.md), which lists the usual suspects.

## Removal test

- **Every decoration passes the removal test:** run it on every gradient, glow, glass layer, pill, eyebrow, icon tile, nested card, decorative number and entrance animation.
  1. Name the element and the job it does (information, state, action, hierarchy or brand).
  2. Picture the screen without it. If nothing is lost, delete it.
  3. If something real is lost, make the smallest fix with the existing system; a new effect is not a replacement.

## Make it specific

- **One idea per screen:** one focal point and one primary action; type, color and motion support the same idea.
- **Real content only:** invented metrics, testimonials, logos, ratings and activity go, replaced by real data or an honest empty state.
  Real also means messy: read the schema and the limits the backend enforces before drawing the data, instead of smooth curves and round numbers ([Hewar](https://x.com/hewarsaber/status/2133864530132214094)).
- **Structure from the product:** sections and cards follow what this user does here, not the default template (hero, three cards, testimonials; or four equal KPIs and a table).
- **Keep the character:** useful density, humor, asymmetry and a distinctive brand choice stay; the goal is more specific, not more neutral.
- **No system yet, define a small one first:** type roles, spacing steps, palette, radii, borders, shadows, icons and motion, before polishing any screen.

## Unslop pass

Source: Hewar's [How I unslop design](https://x.com/hewarsaber/status/2133864530132214094) and its [before and after](https://x.com/hewarsaber/status/2134376812696252793), for a screen an agent drafted.
His slop list: eyebrow text, pulse icons, glowing text, section labels, section separators, serif mixed with sans, emoji, scroll-reveal animation, Lucide everywhere and purple gradients.

- **Delete text first:** the first round shortens paragraphs and removes eyebrows, section labels and supporting text, and a sentence that repeats what a chart already shows.
- **Symbols are not structure:** an arrow character where an icon belongs and a middle dot gluing unrelated things ("Brand · 3h") are typed shortcuts for layout; use the icon, or put the time in its own place.
  A secondary line of short metadata about one item may keep its dots, as in **An audit entry is one sentence, details on expand** in [tables-and-lists](tables-and-lists.md).
- **One typeface, about three sizes:** in a product, for example 20px for the title, 16px for headings and table text and 14px for the rest, with no bold weight; a lighter color does part of the hierarchy that agents push onto size and weight.
  A brand serif stays where the brand decided (a marketing h1), and agents keep sneaking it into the product, so the rule is written down and checked.
- **Every spacing value is on the scale:** an 18px padding where the scale goes 16 to 20 is swapped for a step, and related things sit closer than unrelated ones; one off value is invisible, a screen of them looks cheap.
- **One icon set:** an agent mixes the default set (Lucide) with icons it draws itself; pick one set and draw nothing alongside it.
  An arrow beside text is no larger than the text, and an icon-only button gets an icon large enough to be seen.

## Go deeper

- Catalog of patterns, by section: [ARTICLE](../references/skills/mengto/no-ai-design-slop/ARTICLE.md).
- Formal audit without editing: [audit-ai-design-slop](../references/skills/mengto/audit-ai-design-slop/SKILL.md).
- How the best products solve the pattern you are about to redesign, measured into exact values instead of guessed: [ui-research](../references/skills/emilkowalski/ui-research/SKILL.md); it opens other sites, so run it only when the user allows the network.
