# Make an app enforce the playbook

For requests like "make the agents follow these rules in my app".
An agent skips a written rule more easily than a failing check, so each rule goes to the cheapest layer that can prove it broken, and only what needs judgment stays as text ([Emil Kowalski](https://x.com/emilkowalski/status/2123467231510057157), [Vercel](../references/vercel/teaching-agents-product-design.md)).

| The mistake | Caught by |
| --- | --- |
| Can be made impossible to write | Typed props on the shared component |
| Visible in one file of source code | The ESLint plugin, [`enforce/eslint-plugin.mjs`](../enforce/eslint-plugin.mjs) |
| Visible only after layout | The page check, [`enforce/page-check.js`](../enforce/page-check.js) |
| Depends on the content or the person's task | The guideline, read by the agent and checked in review |

Changing the app's lint, CI or shared components is its owner's decision: propose it, and do it when they agree.
An app that already has a check for the same mistake keeps its own, and that rule is turned off here.

## 1. Lint

1. Copy `enforce/eslint-plugin.mjs` into the app (this repository is private, so the app's CI cannot install from it), and note the commit it came from in the pull request.
2. Add it to the app's flat config, for the files that hold interface code:

   ```js
   import uiPlaybook from './scripts/lint/ui-playbook.mjs';

   export default [
     // ...the app's own config
     { files: ['src/**/*.{jsx,tsx}'], ...uiPlaybook.configs.recommended },
   ];
   ```

3. Run it and read every finding.
   Fix the ones in shared components first, since one fix there settles many screens.
   A rule that is mostly wrong for this app is turned off, with the reason in the config.
4. Accept what is left as a baseline with `npx eslint . --suppress-all`, and commit `eslint-suppressions.json` (ESLint 9.24 or later).
   Old violations stop blocking work and a new one still fails.
   After fixing some, lint fails until `npx eslint . --prune-suppressions` lowers the count, so the fix cannot be undone.
   The command records the violations of every rule in the config; `--suppress-rule ui-playbook/<rule>` limits it to one.

Each message names the guideline it comes from, so the agent that broke it can open the reason.

## 2. Page check

It reads a rendered page and returns `[{ check, rule, element, problem }]`; an empty list is a pass.
With the app's Playwright tests, over every route, at 390 and 1440px, in each theme, with realistic data:

```ts
await page.goto(route);
await page.addScriptTag({ path: 'scripts/ui-playbook/page-check.js' });
expect(await page.evaluate(() => uiPlaybookCheck())).toEqual([]);
```

Declare the function for TypeScript with `declare const uiPlaybookCheck: () => unknown[];`.
Without an E2E suite, paste the file in the browser console, or pass it to `agent-browser eval`, and call the function.
An empty table proves nothing about its columns, so the route needs rows.

Alignment between neighbors is not in this check: run the probe of [gridlines](../references/skills/gridlines/SKILL.md).
Contrast and accessible names belong to axe; adding it is a dependency, so ask first.

## 3. Typed props

Lint finds the mistake after it is written; a type stops it in the editor.
When a defect repeats across screens, the cause is usually a shared component that lacks the prop, so each screen builds its own version.

```tsx
type Shared = Omit<ComponentProps<'button'>, 'children' | 'aria-label' | 'style'> & {
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean; // the button keeps its label and width, and draws the spinner over them
};
type ButtonProps = Shared &
  (
    | { size?: 'default' | 'small'; children: ReactNode; 'aria-label'?: string }
    | { size: 'icon'; children: ReactNode; 'aria-label': string }
  );

type Column<Row> = { header: string } & (
  | { kind: 'text'; value: (row: Row) => string }
  | { kind: 'number'; value: (row: Row) => number; decimals: number } // right-aligned, tabular figures, header too
);

type EmptyStateProps = { reason: string; action: ReactNode };
type ConfirmDeleteProps = { item: string; consequence: string; onConfirm: () => Promise<void> };
```

- **Require what people forget:** an icon button without a name, a number without its precision, an empty state without a way forward and a delete without its consequence do not compile.
- **Offer choices, not values:** `variant` and `size` take names from the system; a color, a radius or a duration is never a prop.
- **Put the rule inside the component:** easing, `transform-origin`, focus ring, hit area and reduced motion live in the shared menu, dialog and button, where no screen can forget them.
- **`className` is the way around all of this:** where the app allows it on shared components, keep it for placement (margin, width, grid position).

Use the app's own names and add a prop only for a defect the app has.

## 4. CI

Lint, type check and page check run on every pull request and block the merge.
Prove each one once: add a violation, see the job fail, remove it.

## Add a check to the playbook

A check earns its place when the rule is in `guidelines/`, the mistake was seen in a real app, and code can tell right from wrong without knowing the intent.
A check that is often wrong teaches agents to silence it, so a rule that needs judgment stays in `guidelines/`.

1. Add the entry to `enforce/`, with `rule` set to `topic › section › name`; `npm run check` fails when that rule does not exist.
2. Add the mistake to the bad fixture and its closest correct neighbor to the good one, in `enforce/fixtures/`.
3. Run `npm run check:enforce` (the header of `scripts/check-enforce.mjs` says what it needs), then run the check on a real app and read every finding before trusting it.
