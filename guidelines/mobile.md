# Mobile

Source: Emil Kowalski's [mobile-native](../references/skills/emilkowalski/mobile-native/SKILL.md), which has the code and the reason for each rule, and the [Web Interface Guidelines](../references/vercel/web-interface-guidelines/README.md).

## Layout

- **Nothing scrolls sideways by accident:** from 320px up the page has no horizontal overflow; only a table or carousel scrolls, inside its own container ([viewport-audit](../references/skills/jakubkrehel/viewport-audit/SKILL.md)).
- **Test both sides of every breakpoint:** a layout is most squeezed just above a breakpoint and most stretched just below the next, so check each project breakpoint and 1px less, plus 320, 390, 1920 and a phone in landscape (844 × 390), each loaded fresh ([viewport-audit](../references/skills/jakubkrehel/viewport-audit/SKILL.md)).
- **Repair with a constraint, never hide:** let text wrap, cap a width, let a track shrink or move the breakpoint to where the content stops fitting; `overflow-x: hidden` on the page, `display: none` on what does not fit, smaller text, `zoom` and `user-scalable=no` hide the bug instead ([viewport-audit](../references/skills/jakubkrehel/viewport-audit/SKILL.md)).
  A table that needs to become cards, or a band that needs a drawer, is a new design: report it, don't improvise it.
  Dropping a secondary column at a narrow width is that kind of design decision, not a repair: it belongs to the design, its data stays reachable (in the row's detail), and it fades out as **What `display: none` hides fades out** in [motion](motion.md) shows.
- **Compact to the eye, large to the finger:** controls keep the dense look the owner prefers, and their hit area grows to at least 44px without overlapping a neighbor; a 20px icon gets there with `::after { position: absolute; inset: -12px }` on its `position: relative` button ([Andreas](https://x.com/andreaskruszaki/status/2128549835380842863), [n___vc](https://x.com/n___vc/status/2079219564043493682)).
  Slider thumbs and color-picker handles need it too, with a mouse as well as a finger.
- **App shell `100dvh`, hero `100svh`:** `100vh` hides bottom-pinned buttons behind the browser bar ([Andreas](https://x.com/andreaskruszaki/status/2124068298182816181)).
- **Paint to the edge, pad the content:** `viewport-fit=cover` with `env(safe-area-inset-*)` on fixed headers, bottom bars, sheets and toasts; without `viewport-fit=cover` in the viewport meta every inset reads 0, so a fixed tab bar sits under the iPhone home indicator ([Jay](https://x.com/uiwithjay/status/2133075277098160542)).

## Touch

- **Hover only where hover exists:** hover styles live inside `@media (hover: hover) and (pointer: fine)`, and everything they reveal is also reachable by touch ([Batu](https://x.com/batukrskl/status/2133690195702620246)).
- **Respond on press:** `:active` feedback in 100 to 160ms, with mouse and finger alike (`scale: 0.96` in 120ms on a button, [nexvyn](https://x.com/nexvyn/status/2116749848624189724), [Adheeb](https://x.com/AdheebHameed/status/2122327849692692726), since a button that does not react gets tapped again; a color change under `prefers-reduced-motion: reduce`), `touch-action: manipulation` on controls, and no gray tap highlight.
- **Controls are not selectable text, content is:** `user-select: none` on buttons, tabs and the labels of switches, so a double click toggles without highlighting a word; never on `body` ([Andreas](https://x.com/andreaskruszaki/status/2126262003090006393)).
  A stepper's `+` clicked fast is a double click, which highlights the label and number beside it ([Adheeb](https://x.com/AdheebHameed/status/2128131339291668713)).
- **Gestures name their axis:** `touch-action: pan-y` on a horizontal carousel, so the page still scrolls.
- **Scroll stays in its container:** `overscroll-behavior: contain` on sheets, dialogs and inner lists, so scrolling past the end of a dialog's list never moves the page behind it ([Andreas](https://x.com/andreaskruszaki/status/2134234791503614328)).

## Input

- **Fields at 16px or more on touch:** smaller text makes iOS zoom the page; zoom itself is never disabled ([Adheeb](https://x.com/AdheebHameed/status/2120153542094962869)).
- **The right keyboard:** `inputmode`, `type`, `autocapitalize` and `enterkeyhint` match what is typed.

## Proof

- **Emulation is not a phone:** sticky hover, safe areas, the keyboard and input zoom only show on hardware; the report lists what still needs a real device.

## Go deeper

- Sweep every route at every width, with before and after screenshots: [viewport-audit](../references/skills/jakubkrehel/viewport-audit/SKILL.md).
- Responsive structure and reflow: [better-layout](../references/skills/jakubkrehel/better-layout/SKILL.md).
- Breakpoints from the content, container queries, fluid type, safe areas and the on-screen keyboard: [responsive-strategy](../references/skills/batuhankarasakal/responsive-strategy/SKILL.md).
- Drawers, swipes and sheets: [gestures](../references/skills/emilkowalski/gestures/SKILL.md).
- React Native and Expo: [animate-expo](../references/skills/emilkowalski/animate-expo/SKILL.md).
- Sheets, swipes and pull to refresh with momentum: [drag-physics](../references/skills/batuhankarasakal/drag-physics/SKILL.md).
