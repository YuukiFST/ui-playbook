# States and review

## Every state, rendered

Source: [John Phamous, request outcomes](https://x.com/JohnPhamous/status/2090850189489889527).

- **Render each state of the state machine side by side:** success, fallback, client error, server error, timeout, and each data variant (chat, embedding, image, video) in one catalog page, so a weak state shows next to a good one.
- **Same anatomy, honest differences:** every variant keeps the same panel structure, and only what truly differs changes (amber for a 4xx the client can fix, red for a 5xx or timeout, "Usage data is unavailable for this request" instead of zeros).
- **The catalog is the regression test:** a screenshot diff of the catalog page catches a state that breaks.
- **A harness that drives the real component:** model the flow as a state machine and build a test page that mounts the production component and jumps straight to any state, so a tester reaches step 4 without clicking through steps 1 to 3 ([John Phamous](https://x.com/JohnPhamous/status/2059322499570290812)).
  It has one switch per failure point ("fail the next verification request", "cancel the next passkey prompt"), so every error path is reachable by hand or by a test, and an event log shows each transition.

## Go deeper

- Review a screen: [better-interface](../references/skills/jakubkrehel/better-interface/SKILL.md). Review a diff or PR: [interface-review](../references/skills/jakubkrehel/interface-review/SKILL.md). Overall craft bar: [emil-design-eng](../references/skills/emilkowalski/emil-design-eng/SKILL.md), [craft-design-engineering](../references/skills/craft/craft-design-engineering/SKILL.md), [ui-cheatsheet](../references/skills/emilkowalski/ui-cheatsheet.md).
- Generic AI look: [no-ai-design-slop](../references/skills/mengto/no-ai-design-slop/SKILL.md) while building, [audit-ai-design-slop](../references/skills/mengto/audit-ai-design-slop/SKILL.md) when auditing.
- Worst-case data: [break-ui](../references/skills/emilkowalski/break-ui/SKILL.md), [break](../references/skills/jakubkrehel/break/SKILL.md). Every state on one page: [state-machine](../references/skills/jakubkrehel/state-machine/SKILL.md).
