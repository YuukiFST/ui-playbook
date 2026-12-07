# Improve the look of an app

For requests like "improve the look of my application following this repository".
The order comes from Vercel's method in [teaching-agents-product-design](../references/vercel/teaching-agents-product-design.md).
Work from start to finish without asking for confirmation at each step.
Ask before changing the brand identity, removing a feature, changing the main navigation or installing a dependency.

## 1. Know the app

- Read the app's instructions (`AGENTS.md`, `CLAUDE.md`, `DESIGN.md`), tokens, theme and shared components.
- Run the app with realistic data, and note the current result of build, lint and tests.
- Separate **decisions** (brand, documented design system, a pattern repeated on purpose) from **stock defaults** (untouched framework theme, loose colors and radii in the code).
  Decisions stay. Stock defaults are what you came to improve.

Done when you can say who the app is for, what its main task is and which visual decisions stay.

## 2. Photograph everything

List every route, modal and drawer.
Take a screenshot of each at 1440px and 390px wide, in every theme the app has, in the states it can reach: full, empty, loading and error.

Done when every route has a screenshot or a written reason for not having one.

## 3. Say what each screen must solve

One line per screen: who uses it, what they decide or do there, and which element should dominate.
A screen dominated by anything else already has its first finding.

## 4. Go through each dimension

Read [user-preferences](../guidelines/user-preferences.md), then make one pass per row over all the screenshots and the code.
In this workflow both columns are required reading; from a skill's other files, read the ones its `SKILL.md` points to for what you found.

| Dimension | Rules | Skill |
| --- | --- | --- |
| AI slop | [ai-slop](../guidelines/ai-slop.md) | [no-ai-design-slop](../references/skills/mengto/no-ai-design-slop/SKILL.md) and its [ARTICLE](../references/skills/mengto/no-ai-design-slop/ARTICLE.md) |
| Layout and hierarchy | [layout-and-hierarchy](../guidelines/layout-and-hierarchy.md) | [better-layout](../references/skills/jakubkrehel/better-layout/SKILL.md) |
| Color | [surfaces-color-icons](../guidelines/surfaces-color-icons.md) | [better-colors](../references/skills/jakubkrehel/better-colors/SKILL.md) |
| Surfaces and icons | [surfaces-color-icons](../guidelines/surfaces-color-icons.md) | [better-ui](../references/skills/jakubkrehel/better-ui/SKILL.md) |
| Typography | [typography-and-truncation](../guidelines/typography-and-truncation.md) | [better-typography](../references/skills/jakubkrehel/better-typography/SKILL.md) |
| Copy | [errors-and-safety](../guidelines/errors-and-safety.md) | [better-writing](../references/skills/jakubkrehel/better-writing/SKILL.md) |
| States and loading | [loading-and-speed](../guidelines/loading-and-speed.md), [states-and-review](../guidelines/states-and-review.md) | [fix-layout-shift](../references/skills/emilkowalski/fix-layout-shift/SKILL.md), [break-ui](../references/skills/emilkowalski/break-ui/SKILL.md) |
| Mobile | [mobile](../guidelines/mobile.md) | [mobile-native](../references/skills/emilkowalski/mobile-native/SKILL.md) |
| Accessibility | [accessibility](../guidelines/accessibility.md) | [better-accessibility](../references/skills/jakubkrehel/better-accessibility/SKILL.md) |
| Transitions | [motion](../guidelines/motion.md) | [better-motion](../references/skills/jakubkrehel/better-motion/SKILL.md), [remove-animations](../references/skills/emilkowalski/remove-animations/SKILL.md) |

Also read the topic for each kind of screen the app has (table, dashboard, form, modal, chat), from the table in [AGENTS.md](../AGENTS.md).

Write down each finding with the screen, what is visible, the rule and the smallest fix.

Done when every screen went through every dimension, including the ones with no finding.

## 5. Fix from the base outward

1. **Tokens:** colors, type scale, spacing, radii and shadows. One change here improves every screen.
2. **Shared components:** button, field, table, card, modal, badge.
3. **Screens:** the main task's screen first. This is where layout changes, not only finish.
4. **Mobile and states** of each screen.
5. **Transitions** last, once the screen is right standing still.

Use the components and library the app already has, and preserve data, business rules and behavior.
After each stage, run the app, take the screenshot again and compare it with the previous one.

## 6. Prove it

- The same screenshots as step 2, side by side with the old ones.
- No sideways scrolling at 360 and 390px.
- Measured contrast on text and controls, in every theme.
- The main task done with the keyboard alone, focus always visible.
- `prefers-reduced-motion` respected.
- Long text, empty lists and huge lists that do not break.
- Build, lint and tests equal to or better than in step 1.

An item that fails goes back to step 5.

## 7. Deliver

Report in the user's language: the before and after of the main screens, what changed in each dimension with the rule used, and what stayed unverified (for example, what only a real phone shows).
Record the tokens and decisions in the app's `DESIGN.md`, so the next agent does not undo them.
