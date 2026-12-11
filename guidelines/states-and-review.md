# States and review

## Every state, rendered

Source: [John Phamous, request outcomes](https://x.com/JohnPhamous/status/2090850189489889527).

- **Render each state of the state machine side by side:** success, fallback, client error, server error, timeout, and each data variant (chat, embedding, image, video) in one catalog page, so a weak state shows next to a good one.
- **Same anatomy, honest differences:** every variant keeps the same panel structure, and only what truly differs changes (amber for a 4xx the client can fix, red for a 5xx or timeout, "Usage data is unavailable for this request" instead of zeros).
- **The catalog is the regression test:** a screenshot diff of the catalog page catches a state that breaks.
- **A harness that drives the real component:** model the flow as a state machine and build a test page that mounts the production component and jumps straight to any state, so a tester reaches step 4 without clicking through steps 1 to 3 ([John Phamous](https://x.com/JohnPhamous/status/2059322499570290812)).
  It has one switch per failure point ("fail the next verification request", "cancel the next passkey prompt"), so every error path is reachable by hand or by a test, and an event log shows each transition.

## A design system agents follow

Source: [Emil Kowalski](https://x.com/emilkowalski/status/2123467231510057157).

- **Enforce the system, do not only describe it:** lint rules and strictly typed props reject a wrong value, and CI fails when a component is misused, since an agent skips a written rule more easily than a failing check.
  In a project without those checks, propose them; adding them is the owner's decision.
  [enforce](../workflows/enforce.md) has ready-made lint rules, a check for the rendered page and the typed props, and says which layer fits which rule.
- **Good work leaves a file behind:** when a screen comes out better than usual, write down how it was done, why it is better, which tools it took and the quality expected, where every agent of the project reads it, so the next screen starts from there ([Derek Briggs, 26:41 and 45:42](../references/dive-club/derek-briggs-scaling-craft.md)).
  A correction or question you repeat to an agent goes in the same file; remove the lines a newer model no longer needs.
- **Each component says when to use it:** its documentation covers when and how, and what to use instead.

## Go deeper

- Review a screen: [better-interface](../references/skills/jakubkrehel/better-interface/SKILL.md). Review a diff or PR: [interface-review](../references/skills/jakubkrehel/interface-review/SKILL.md). Overall craft bar: [emil-design-eng](../references/skills/emilkowalski/emil-design-eng/SKILL.md), [craft-design-engineering](../references/skills/craft/craft-design-engineering/SKILL.md), [ui-cheatsheet](../references/skills/emilkowalski/ui-cheatsheet.md).
- How Vercel turns design rules into lint rules: [teaching-agents-product-design](../references/vercel/teaching-agents-product-design.md).
- Generic AI look: [ai-slop](ai-slop.md).
- Worst-case data: [break-ui](../references/skills/emilkowalski/break-ui/SKILL.md), [break](../references/skills/jakubkrehel/break/SKILL.md). Every state on one page: [state-machine](../references/skills/jakubkrehel/state-machine/SKILL.md).
