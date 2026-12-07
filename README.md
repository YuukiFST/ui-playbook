# Design for agents

Agents build generic interfaces when nobody tells them what good looks like.
This repository holds everything I collect about design, UI and UX, organized so an agent can take an existing app and improve how it looks.

**Agent: start at [`AGENTS.md`](AGENTS.md).** To improve a whole app, follow [`workflows/improve-app.md`](workflows/improve-app.md).

## Use it on my app

Open an agent in the app's folder and paste:

```text
Improve the look of this application following https://github.com/YuukiFST/design-system
The repository is private: clone it with `gh repo clone YuukiFST/design-system` into a temp folder outside the app, and follow workflows/improve-app.md from start to finish.
```

The workflow covers AI slop, layout, color, surfaces and icons, typography, copy, states, mobile, accessibility and transitions, and ends with a before and after.

## What is here

- [`guidelines/`](guidelines/): the rules, one file per topic. [`user-preferences.md`](guidelines/user-preferences.md) holds my own corrections.
- [`references/`](references/README.md): the originals (posts, skills, Vercel texts) and where each came from.

## Skills stay current

Every day GitHub compares the skills with their authors' repositories.
Text changes land on `main` by themselves; code, or anything that breaks a link, waits for review on a branch.
Either way I get an issue saying what changed.

## Add something

Open an agent here, send the link, image or correction, and ask: "Record this".

`npm run check` verifies the links and that every saved post and text can be reached. There are no dependencies to install.

The repository must stay private: the git history holds the mebius charts, whose license forbids publishing, and `references/` holds third-party copies.
