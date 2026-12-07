# Sizing dropdown menus

Source: https://www.kevdu.co/reads/sizing-dropdown-menus (Kevin Dukkon), text extracted from the HTML on 2026-12-07; the live demos are only on the page.

Let the widest item set the width.

4 November 2026

How wide should a dropdown be? Most products pick a fixed number and move on. A better answer: let the widest item set the width, then add 16px. Below is why that works, the two limits that keep it from breaking, and how the rest of a good menu is built.

[Demo: A working dropdown menu with 12, 16 or 24px after its longest label, and a ruler that measures the space.]

## Let the widest item decide

A menu is a column of labels you scan from top to bottom. When its width comes from the content, the right edge follows the longest label and the whole menu looks deliberate.

The differences are small, but you can see them. With 12px after the longest label, the text crowds the edge and the menu feels tight. With 24px, the slack on the right reads as empty space. 16px is where it settles. A fixed width reused across menus is the same problem, only bigger.

The 16px after the longest label is the part most menus skip. In CSS, that's width: max-content plus the item padding, which is exactly how Microsoft's Fluent 2 menus are built.

## Give it a floor and a ceiling

Content-based width needs two limits, because content isn't always friendly. A menu with only Edit, Share and Copy shrinks to a sliver, so a min-width of 132px keeps it a comfortable target.

A menu that lists user content, like folders or projects, can't know its longest item. A max-width of 240px stops it there. Longer labels truncate and show in full on hover, so nothing gets lost.

[Demo: A floor for short labels, the content in between, a ceiling that truncates.]

## Build the rows

Width is half of it. The rows decide whether a menu is easy to hit and quick to read.

[Demo: Every row is 32px tall and clickable from edge to edge.]

- Rows are 32px tall. WCAG's minimum target size is 24px.
- Icons are 16px, 8px from the label. Either every item gets one, or none does.
- Labels are left-aligned and start with a verb.
- Dividers group related actions. For one or two actions, use buttons instead.
- Unavailable items stay in place, greyed out, so the menu keeps its shape.
- Destructive actions go last, in red, and ask for confirmation.

## Make it work without a mouse

The keys are standard, so nobody has to learn anything new:

| Key | Action |
| --- | --- |
| Enter, Space or ↓ | Open the menu and focus the first item |
| ↑ and ↓ | Move between items |
| Home and End | Jump to the first or last item |
| Any letter | Jump to the next item that starts with it |
| Enter | Choose the item and close |
| Escape | Close and return focus to the button |

Radix and similar libraries handle all of this out of the box, which is reason enough not to build a menu from scratch.

## How design systems size their menus

They all size menus by their content and set the same two limits. Only the numbers differ.

| System | Min | Max |
| --- | --- | --- |
| [Fluent 2](https://fluent2.microsoft.design/components/web/react/core/menu/usage) | 138px | 300px |
| [Material](https://m3.material.io/components/menus/overview) | 112px | 280px |
| [Primer](https://primer.style/product/components/action-menu/) | 192px | Viewport |
| [shadcn/ui](https://ui.shadcn.com/docs/components/radix/dropdown-menu) | 128px | None |
| This guide | 132px | 240px |

## In code

```
.menu {
  width: max-content;
  min-width: 132px;
  max-width: 240px;
  padding: 4px;
  border-radius: 10px;
}

.menu-item {
  height: 32px;
  padding: 0 12px 0 8px; /* 12 + 4 = 16px to the edge */
  gap: 8px;
  border-radius: 6px;
}

.menu-item span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

Sources

- [WAI-ARIA Authoring Practices, Menu Button and Menu](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)
- [WCAG 2.2, 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- [Nielsen Norman Group, Drop-Down Menus](https://www.nngroup.com/articles/drop-down-menus/)
- [Apple Human Interface Guidelines, Pull-down buttons](https://developer.apple.com/design/human-interface-guidelines/pull-down-buttons)
- Fluent 2, Material, Primer and shadcn/ui
