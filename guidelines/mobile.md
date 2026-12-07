# Mobile

Source: Emil Kowalski's [mobile-native](../references/skills/emilkowalski/mobile-native/SKILL.md), which has the code and the reason for each rule, and the [Web Interface Guidelines](../references/vercel/web-interface-guidelines/README.md).

## Layout

- **Nothing scrolls sideways by accident:** at 360 and 390px wide the page has no horizontal overflow; only a table or carousel scrolls, inside its own container.
- **Compact to the eye, large to the finger:** controls keep the dense look the owner prefers, and their hit area grows to at least 44px without overlapping a neighbor.
- **App shell `100dvh`, hero `100svh`:** `100vh` hides bottom-pinned buttons behind the browser bar.
- **Paint to the edge, pad the content:** `viewport-fit=cover` with `env(safe-area-inset-*)` on fixed headers, bottom bars, sheets and toasts.

## Touch

- **Hover only where hover exists:** hover styles live inside `@media (hover: hover) and (pointer: fine)`, and everything they reveal is also reachable by touch.
- **Respond on press:** `:active` feedback in 100 to 160ms, `touch-action: manipulation` on controls, and no gray tap highlight.
- **Controls are not selectable text, content is:** `user-select: none` on buttons and tabs, never on `body`.
- **Gestures name their axis:** `touch-action: pan-y` on a horizontal carousel, so the page still scrolls.
- **Scroll stays in its container:** `overscroll-behavior: contain` on sheets and inner lists.

## Input

- **Fields at 16px or more on touch:** smaller text makes iOS zoom the page; zoom itself is never disabled.
- **The right keyboard:** `inputmode`, `type`, `autocapitalize` and `enterkeyhint` match what is typed.

## Proof

- **Emulation is not a phone:** sticky hover, safe areas, the keyboard and input zoom only show on hardware; the report lists what still needs a real device.

## Go deeper

- Responsive structure and reflow: [better-layout](../references/skills/jakubkrehel/better-layout/SKILL.md).
- Drawers, swipes and sheets: [gestures](../references/skills/emilkowalski/gestures/SKILL.md).
- React Native and Expo: [animate-expo](../references/skills/emilkowalski/animate-expo/SKILL.md).
