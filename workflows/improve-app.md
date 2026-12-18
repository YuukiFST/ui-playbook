# Improve the look of an app

For requests like "improve the look of my application following this repository".
The order comes from Vercel's method in [teaching-agents-product-design](../references/vercel/teaching-agents-product-design.md).
Work from start to finish without asking for confirmation at each step.
Ask before changing the brand identity, removing a feature, changing the main navigation or installing a dependency.

## 1. Know the app

- Read the "On taste and attitude" texts listed in [AGENTS.md](../AGENTS.md); they set the bar the rest is judged by.
- Read the app's instructions (`AGENTS.md`, `CLAUDE.md`, `DESIGN.md`), tokens, theme and shared components.
- Run the app with realistic data, and note the current result of build, lint and tests.
- Separate **decisions** (brand, documented design system, a pattern repeated on purpose) from **stock defaults** (untouched framework theme, loose colors and radii in the code).
  Decisions stay. Stock defaults are what you came to improve.

Done when you can say who the app is for, what its main task is and which visual decisions stay.

## 2. Photograph everything

List every route, modal and drawer.
Take a screenshot of each at 1440px and 390px wide, in every theme the app has, in the states it can reach: full, empty, loading and error.
Keep the screenshots and the ledger of step 4 in one scratch folder outside the app's tracked files.

Done when every route has a screenshot or a written reason for not having one.

## 3. Say what each screen must solve

One line per screen: who uses it, what they decide or do there, and which element should dominate.
A screen dominated by anything else already has its first finding.

## 4. Settle the ledger, topic by topic

The ledger is how nothing in this repository gets skipped: it holds one line for every topic in [`guidelines/`](../guidelines/), every rule in it, and every reference text the topic sends you to.
Create it from the playbook's folder: `node scripts/ledger.mjs <scratch>/ledger.md`.

1. Mark each topic's `Applies` line.
   `[no]` needs the reason the app has no such surface (it sends no email, it has no chart); when unsure, `[yes]`.
2. For each topic that applies, in the ledger's order:
   - read the topic file in full, then every file under its `Sources`; from a skill's other files, read the ones its `SKILL.md` points to for what you found;
     a source marked **On request.** in [the skills index](../references/skills/INDEX.md) is read and applied like the others, since the user asked for the whole app; only its own report format and flow stay out;
   - check every screenshot and the code behind it against each rule, opening the rule's cited post and its image in `references/x/` when the text alone leaves the fix unclear;
   - write each verdict in the ledger before the next topic: the screen, what is visible there and, for a defect, the smallest fix.
     A problem a source teaches that no rule names goes under the topic as an extra `- [open]` line.
3. The topics and their sources add up to more than one context holds.
   With subagents, give each topic (or a few small ones) to its own, passing the step 1 notes, the scratch folder, [user-preferences](../guidelines/user-preferences.md) and the topic's ledger section, and have it return that section filled.
   Without them, go one topic at a time and rely on the ledger, not memory, for what came before.

At this step a defect is `[open]`; step 5 turns it into `[fixed]`.

Done when `node scripts/ledger.mjs --verify <scratch>/ledger.md` reports 0 lines still to settle.

## 5. Fix from the base outward

1. **Tokens:** colors, type scale, spacing, radii and shadows. One change here improves every screen.
2. **Shared components:** button, field, table, card, modal, badge.
3. **Screens:** the main task's screen first. This is where layout changes, not only finish.
4. **Mobile and states** of each screen.
5. **Transitions** last, once the screen is right standing still.

Use the components and library the app already has, and preserve data, business rules and behavior.
After each stage, run the app, take the screenshot again, compare it with the previous one, and move the ledger lines it settled from `[open]` to `[fixed]`.
A defect a project decision forbids fixing becomes `[kept]`.

## 6. Prove it

- The same screenshots as step 2, side by side with the old ones.
- [`enforce/page-check.js`](../enforce/page-check.js) returns an empty list on every route at 390 and 1440px, or each finding has a reason.
- No sideways scrolling at 360 and 390px.
- Measured contrast on text and controls, in every theme.
- The main task done with the keyboard alone, focus always visible.
- `prefers-reduced-motion` respected.
- Long text, empty lists and huge lists that do not break.
- Build, lint and tests equal to or better than in step 1.
- `node scripts/ledger.mjs --verify <scratch>/ledger.md` still reports 0 lines to settle, and each `[open]` left says why it could not be fixed or verified here.

An item that fails goes back to step 5.

## 7. Deliver

Report in the user's language: the before and after of the main screens, the verdict counts `--verify` prints, what changed in each topic with the rule used, every `[kept]` and `[open]` line with its reason, each topic marked as not applying, and what stayed unverified (for example, what only a real phone shows).
Record the tokens and decisions in the app's `DESIGN.md`, so the next agent does not undo them.
Propose [enforce](enforce.md) when the app has no checks that would stop the defects you fixed from coming back.
