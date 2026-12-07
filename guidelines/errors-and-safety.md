# Errors and preventing mistakes

## Preventing mistakes

Source: [John Phamous](https://x.com/JohnPhamous/status/2116217344515268796).

- **Steer away from the likely error:** never prefill the previous recipient when reusing it would send to the wrong person.
- **Warn before leaving the team:** sending to an address outside the organization shows a warning beside the field before sending, without blocking someone who meant it.

From more of John Phamous's posts, linked per rule:

- **Say what deleting does, not "Are you sure?":** the confirmation names the item and the concrete outcome in the system's terms ("requests with this key will return 401"), and shows what tells items apart (created, last used, recent activity), so "last used 2 minutes ago" stops a wrong delete ([post](https://x.com/JohnPhamous/status/2036129614888870363)).
  For an irreversible delete, the button stays disabled until the user types the item's name.
- **Safe by default, the warning carries the fix:** a new item starts on the safe setting, and leaving it shows a warning icon inside the field whose tooltip explains the risk in one sentence and offers a one-click button for the safe choice ([post](https://x.com/JohnPhamous/status/2047001297367519678)).
- **Guidance appears only when needed:** the form is plain at rest, and each warning appears beside the field that caused it, only when the risky input is detected ([post](https://x.com/JohnPhamous/status/2051349971958734881)):
  a secret pasted into a free-text note ([post](https://x.com/JohnPhamous/status/2049175625576088046)), a name whose public prefix would expose a secret, and leading or trailing whitespace or line breaks, drawn as visible `·` and `↵` markers instead of saved or trimmed silently.
- **A bulk action shows only what will change:** it lists the items it will modify as a before → after pair, collapses the untouched ones into one count row ("5 projects already protected"), and each option says exactly what it covers and what stays exposed ([post](https://x.com/JohnPhamous/status/2093024503878320586)).

## Error messages

Source: [John Phamous, error message copywriting](https://x.com/JohnPhamous/status/2076717046763811128).

- **No dead ends:** every error ends with the action that fixes it ("Grant it access in GitHub, then try again"), naming where to do it when that is outside the product.
- **No ambiguity:** quote the value that failed ("A repository named "{name}" already exists"), state the limit or the valid options ("must be github, gitlab or bitbucket"), in the user's terms, not the system's ("endpoint", "specified").
- **Short and direct:** imperative verbs, contractions, no "Please" or "In order to".

## Go deeper

- Error, empty-state and confirmation templates: [better-writing](../references/skills/jakubkrehel/better-writing/SKILL.md).
- Geist pages (anatomy, variants, states): [error](../references/vercel/geist/error.md), [error-card](../references/vercel/geist/error-card.md), [destructive-action-modal](../references/vercel/geist/destructive-action-modal.md), [destructive-confirmation-input](../references/vercel/geist/destructive-confirmation-input.md).
