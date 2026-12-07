# Accessibility and hit targets

## Baseline

Source: [quote in the "be the one who cares" post](https://x.com/pontusab/status/2120808714919968812): "UI components should be lightweight, accessible, and optimized for performance."

- **Accessible:** visible focus, full keyboard navigation, and `prefers-reduced-motion` respected in every animated component.

## Hit targets

Source: [John Phamous, "hit targets should match visual regions"](https://x.com/JohnPhamous/status/2112231058142093723).

- **Text regions hug the text:** in a clickable row, the selectable text regions are only as wide as the text itself, so the rest of the row stays the row's link target; full-width text boxes steal clicks from the anchor.
- **Trailing actions keep their own target:** a row menu (`…`) sits outside the text regions, so a click on it never lands on the date or the avatar.
- **Controls at an edge reach the edge:** a control against the edge of a window or panel extends its hit area to that edge, so a pointer pushed against the frame still lands on it (Fitts' law) ([John Phamous](https://x.com/JohnPhamous/status/2045191874663862601)).

## Go deeper

- WCAG 2.2 review and fixes: [better-accessibility](../references/skills/jakubkrehel/better-accessibility/SKILL.md).
- Interaction, focus, forms, performance checklist: [Web Interface Guidelines](../references/vercel/web-interface-guidelines/README.md).
- Craft articles: [hit-areas](../references/skills/craft/articles/layout/hit-areas.mdx).
