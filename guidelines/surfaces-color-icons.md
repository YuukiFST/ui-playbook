# Surfaces, color and icons

## Color

Source: [Isaac](https://x.com/isaacdsign/status/2130374365435060500), "Color for Designers"; the whole article is in the local copy.

- **Mostly neutral, one brand color:** whites, grays and near-blacks carry the screen and the bright color is kept for what needs attention, such as the main button; about 60% dominant neutral, 30% secondary (text, surfaces) and 10% accent is a starting point, not a quota.
  An accent stands out only while it is rare, and the neutrals carry several steps: to tune emphasis, move an element one neutral step up or down instead of adding a color ([Hewar](https://x.com/hewarsaber/status/2133864530132214094)).
- **Grayscale test:** turn the screen gray; if what matters no longer stands out, the hierarchy depends on hue and needs more contrast in lightness.
- **Shades come from a scale:** ten steps of the main color, 50 to 900, and a hover or tinted background picks a step instead of a new color.
  Check the steps by eye: at the same HSL lightness, yellow looks much lighter than blue.
- **Tokens are named by their job:** `text-secondary` and `error`, not `grey-500` and `red`, which makes dark mode and a rebrand a change of values only.
  The name is concrete: `button-hover`, not the `button-quiet` an agent will offer ([Hewar](https://x.com/hewarsaber/status/2133864530132214094)).
- **The clickable color means clickable:** headings and icons that do nothing do not use it.
  Charts are the exception, since their accent marks data (**One accent per chart** in [charts-and-dashboards](charts-and-dashboards.md)).
- **Every control has all its states:** default, hover, pressed, focused and disabled, usually one step of the scale apart.
  Each one answers its moment: a press sinks and springs back, the focus ring grows out of the edge instead of being removed, a loading button keeps its width and ends in a check, Copy says Copied, a disabled control says why, and an invalid field shakes once with the message right under it ([Batu](https://x.com/batukrskl/status/2133298492638691463)).
- **Dark mode is its own palette:** raised surfaces get slightly lighter and bright colors less saturated, instead of the light colors inverted.
  The article prefers dark gray to pure black; the owner's own tools stay near-black, as **Dark means dark** in [user-preferences](user-preferences.md) asks.
- **Body text at 4.5:1 or more,** measured with a tool against the background it really sits on.
- **Grays and shadows take a little of the hue around them:** a trace of the brand hue in the neutrals, and a shadow on a blue background that is dark blue instead of black.
  It is a choice of style: a project with pure grays keeps them.
- **Judge a color in place:** the same gray looks lighter on black than on white, so decide on the real screen, not on the swatch.
- **A gradient starts from a proven palette:** where a gradient has a job (a cover, a share image, a weather or time-of-day screen), take its stops from these, whose images give every hex and position: [20 palettes](https://x.com/yahyavision/status/2127408073782284443) (Midnight Bloom, Deep Ocean, Desert Sand) and [10 skies by hour](https://x.com/ercankeskinx/status/2127653673090359747) (from Astronomical Dawn to Midnight).
  They do not make a decorative gradient acceptable; the removal test in [ai-slop](ai-slop.md) still decides.

## Surfaces and icons

- **Corner radius grows with the component:** one radius everywhere looks sharp on large surfaces; step it with size, for example 12px for buttons and tags, 16px for cards and inputs, 24px for modals and panels ([Gabriel](https://x.com/gabriell_lab/status/2066878376778830295)).
  A nested surface still follows concentric corners: inner radius = outer radius − inset ([craft, nested border radius](https://craft.gustavofior.com/nested-border-radius), [Andreas](https://x.com/andreaskruszaki/status/2121909322200523033), [Hewar](https://x.com/hewarsaber/status/2133864530132214094)).
  It covers the hover fill of a menu item too: a 12px menu with 4px of padding takes an 8px fill ([Pratik](https://x.com/maybepratik/status/2129855756648530393)).
- **Smooth corners are a shape, not a bigger radius:** the iOS-style corner (Figma's "60% smoothing") keeps the radius and eases the curve into the straight edge; add `corner-shape: squircle` to the `border-radius`, and browsers without it draw a normal round corner ([Gabriel](https://x.com/gabriell_lab/status/2073030840787800415), [squircles](../references/skills/craft/articles/layout/squircles.mdx)).
  Only where the shape must be identical everywhere (a logo, an app icon, an exported image), generate the path with [corner-smoothing](../references/skills/corner-smoothing/SKILL.md).
- **A card with a shadow takes a ring, not a border:** a gray border stays a pale line on top of the shadow, while a translucent ring in the same `box-shadow` (`0 0 0 1px rgb(0 0 0 / 6%)`) darkens with it into one crisp edge ([Michael Filipiuk](https://x.com/MichaelFilipiuk/status/2123761295036149990)).
  The ring paints outside the box, so a card beside one with a real border looks 1px larger on each side; use one kind across a set.
- **Selection outlines are never clipped:** a selected thumbnail's border or ring stays fully visible inside its scroll or overflow container ([John Phamous](https://x.com/JohnPhamous/status/2084689582289981898)).
- **Brands show their logo:** options that stand for a brand (providers, integrations, harnesses) show the logo and the display name ("Codex", not `codex`), so people recognize them instead of reading them ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324), [benchmark table](https://x.com/JohnPhamous/status/2104620912192659570)).
- **Secondary icon buttons step back:** a copy button beside a value is smaller and in a muted color, so the eye reads the data first ([copy button](https://x.com/JohnPhamous/status/2055336191478939791), [DNS settings](https://x.com/JohnPhamous/status/2079978538602840525)).
- **Center icons by eye:** a play triangle centered by its box looks pushed toward its flat side; move it a sixth of its width toward its point, `translate: calc(100% / 6)` ([Andreas](https://x.com/andreaskruszaki/status/2123366171667820658)).
  The sixth holds when the `viewBox` hugs the triangle; with padding in the `viewBox`, measure the drawn shape.
  Other uneven icons move by the distance from the box's center to the shape's visual weight: in the post, a 24px edit icon goes 0.5px right and 0.5px up, and a trash can 0.25px up ([Nil](https://x.com/Nil_phy_dreamer/status/2124194975571230845), [nexvyn](https://x.com/nexvyn/status/2127279035076227552)).
- **The text side of an icon button gets 2px more:** an icon's box has air inside it, so equal padding looks wider on the icon's side; `padding-inline: 18px 16px` for text then icon, reversed for icon then text ([Nil](https://x.com/Nil_phy_dreamer/status/2126341527324532928), [n___vc](https://x.com/n___vc/status/2083186342482067504)).
  2px is the usual case; the exact amount is the air in that icon, so a plus with 3px of it takes 13px against 16px on the text side ([Pratik](https://x.com/maybepratik/status/2123689131024994435)).
  If the button still looks loose, make the icon a little smaller and the gap to the label tighter ([Michael Filipiuk](https://x.com/MichaelFilipiuk/status/2122314262064546248)).
  Padding on the label's own `<span>` gives the text its extra space with or without an icon.
- **Filled and outlined buttons look the same size:** a `box-shadow` ring paints outside the box, so a 40px outlined button measures 42px; make the ring `inset` ([Nil](https://x.com/Nil_phy_dreamer/status/2125869035552464965)).
  On a dark page a white button still looks larger, so draw its face 1px inside the box (`::before { inset: 1px }`, radius 1px smaller); the layout and the hit area stay the same.
- **An icon beside text scales with the text:** size it in font units instead of px, so it follows any font size; `block-size: 1cap` with `align-items: baseline` matches the height of the capitals ([nexvyn](https://x.com/nexvyn/status/2114227957640122619)).
  `1cap` suits headings and an icon drawn to the edges of its `viewBox`; at 14px it gives about 10px, too small to read, so small interface text uses `1em` or more.
- **Two-hue gradients blend in OKLCH:** where a gradient has a job, `linear-gradient(to right in oklch, a, b)` keeps it vivid where sRGB goes gray in the middle ([Andreas](https://x.com/andreaskruszaki/status/2120114244309958871)).
  It passes through the hues in between (indigo to amber goes through pink), so check that they suit the brand; `in oklab` adds no new hues.
- **Hover and selected fills are translucent:** black at low opacity in light mode and white in dark mode, instead of a fixed hex, so the same row or button stands out on any background; a fixed light gray turns lighter than a gray page ([n___vc](https://x.com/n___vc/status/2092242642356543664)).
- **Depth in dark mode is a light edge:** a drop shadow disappears on a dark page and inverting it does not work; give raised elements a 0.5 to 1px light `inset` shadow ([n___vc](https://x.com/n___vc/status/2077745007738388925)).
- **Dark pages declare it:** `color-scheme: dark` on `<html>` in the dark theme turns scrollbars and native controls dark too, instead of a white scrollbar on a dark list ([Andreas](https://x.com/andreaskruszaki/status/2126989043703464349)).

## Go deeper

- Palettes, tokens, measured contrast: [better-colors](../references/skills/jakubkrehel/better-colors/SKILL.md).
- Exact radius, shadow and icon values: [better-ui](../references/skills/jakubkrehel/better-ui/SKILL.md).
- Craft articles: [nested-border-radius](../references/skills/craft/articles/layout/nested-border-radius.mdx), [squircles](../references/skills/craft/articles/layout/squircles.mdx), [shadows-not-borders](../references/skills/craft/articles/color/shadows-not-borders.mdx), [oklch](../references/skills/craft/articles/color/oklch.mdx), [noise](../references/skills/craft/articles/color/noise.mdx), [image-outlines](../references/skills/craft/articles/color/image-outlines.mdx), [icons](../references/skills/craft/articles/typography/icons.mdx).
- Batu's skills: every state of a control in [interaction-states](../references/skills/batuhankarasakal/interaction-states/SKILL.md); Liquid Glass as a material in [liquid-glass](../references/skills/batuhankarasakal/liquid-glass/SKILL.md); line spot illustrations in [line-illustrations](../references/skills/batuhankarasakal/line-illustrations/SKILL.md); a 3D icon set from an image model in [dimensional-icons](../references/skills/batuhankarasakal/dimensional-icons/SKILL.md).
