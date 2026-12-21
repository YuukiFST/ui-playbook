# Accessibility and hit targets

## Baseline

Source: [quote in the "be the one who cares" post](https://x.com/pontusab/status/2120808714919968812): "UI components should be lightweight, accessible, and optimized for performance."

- **Accessible:** visible focus, full keyboard navigation, and `prefers-reduced-motion` respected in every animated component.
- **A scroll box with nothing focusable takes focus itself:** `tabindex="0"`, `role="region"` and an accessible name, so the keyboard can scroll it; not every browser focuses a scroller on its own ([better-accessibility](../references/skills/jakubkrehel/better-accessibility/SKILL.md)).

## Hit targets

Source: [John Phamous, "hit targets should match visual regions"](https://x.com/JohnPhamous/status/2112231058142093723).

- **Text regions hug the text:** in a clickable row, the selectable text regions are only as wide as the text itself, so the rest of the row stays the row's link target; full-width text boxes steal clicks from the anchor.
- **Trailing actions keep their own target:** a row menu (`…`) sits outside the text regions, so a click on it never lands on the date or the avatar.
- **Controls at an edge reach the edge:** a control against the edge of a window or panel extends its hit area to that edge, so a pointer pushed against the frame still lands on it (Fitts' law) ([John Phamous](https://x.com/JohnPhamous/status/2045191874663862601)).
- **Neighboring hit areas meet halfway:** in a row of small icons (a toolbar), each button's hit area grows to the midpoint between it and the next, so the targets tile the bar with no dead gap between them and no overlap where a tap lands on the wrong one ([Juliette](https://x.com/shedsgns/status/2133857308488732722)).
- **Small marks react to a near miss:** in a strip of thin marks (timeline ticks, a scrubber), the mark nearest the pointer activates inside a zone taller than the strip, so nobody has to aim at a 1px line ([Nil](https://x.com/Nil_phy_dreamer/status/2113657919325548999)).
  The zone covers no other control, and leaving it clears the mark, as **Highlight only under the pointer** in [user-preferences](user-preferences.md) asks.

## Go deeper

- WCAG 2.2 review and fixes: [better-accessibility](../references/skills/jakubkrehel/better-accessibility/SKILL.md).
- Interaction, focus, forms, performance checklist: [Web Interface Guidelines](../references/vercel/web-interface-guidelines/README.md).
- Craft articles: [hit-areas](../references/skills/craft/articles/layout/hit-areas.mdx).
- A key for every action and focus that always lands somewhere sensible: [focus-flow](../references/skills/batuhankarasakal/focus-flow/SKILL.md).
