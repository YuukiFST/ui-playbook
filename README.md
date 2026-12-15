# UI playbook

Agents build generic interfaces when nobody tells them what good looks like.
This repository holds everything I collect about design, UI and UX, organized so an agent can take an existing app and improve how it looks.

**Agent: start at [`AGENTS.md`](AGENTS.md).** To improve a whole app, follow [`workflows/improve-app.md`](workflows/improve-app.md).

## Use it on my app

Open an agent in the app's folder and paste:

```text
Improve the look of this application following https://github.com/YuukiFST/ui-playbook
The repository is private: clone it with `gh repo clone YuukiFST/ui-playbook` into a temp folder outside the app, and follow workflows/improve-app.md from start to finish.
```

The workflow gives every rule in `guidelines/` and every reference text behind it a line in a ledger, and ends only when each line has a verdict (fixed, already fine, does not apply, kept by a project decision, or still open), next to a before and after.

## What is here

- [`guidelines/`](guidelines/): the rules, one file per topic. [`user-preferences.md`](guidelines/user-preferences.md) holds my own corrections.
- [`enforce/`](workflows/enforce.md): the rules code can prove, as an ESLint plugin and a check that runs in the rendered page.
- [`references/`](references/README.md): the originals (posts, skills, Vercel texts) and where each came from.

## Skills stay current

Every day GitHub compares the skills with their authors' repositories.
Text changes land on `main` by themselves; code, or anything that breaks a link, waits for review on a branch.
Either way I get an issue saying what changed.
Every Monday it does the same for the npm packages the playbook recommends, such as outtrue: a new release opens an issue with its changelog.

## Add something

Open an agent here, send the link, image or correction, and ask: "Record this".

`npm run check` verifies the links, that every saved post and text can be reached, and that every rule can be tracked by the ledger. There are no dependencies to install.
`npm run check:enforce` tests the checks in `enforce/`; it needs ESLint and Chrome, as the header of `scripts/check-enforce.mjs` says.

The repository must stay private: the git history holds the mebius charts, whose license forbids publishing, and `references/` holds third-party copies.
