# CLIs and agent-facing output

## Commands, CLIs and agents

Source: John Phamous, linked per rule; Vercel's full CLI guide is in [`references/skills/vercel-cli-ux/SKILL.md`](../references/skills/vercel-cli-ux/SKILL.md).

- **Errors end in exact commands:** a refused action says why and prints the command that fixes it, one per intent ("Keep it private: … / Expose it publicly: …"); in agent or JSON mode the same guidance comes as data: `status`, `reason`, and `next: [{ command, when }]` ([post](https://x.com/JohnPhamous/status/2097010769284268367)).
- **Preview before mutation:** an update prints what will change and writes nothing until confirmed; a side effect the tool cannot handle is named ("Removing this variable does not revoke the credential").
- **Confirm against what was resolved, and repair what removal breaks:** before a destructive prompt the CLI prints the team and member it resolved the argument to and asks `(y/N)`, so the default is no; when removing someone would leave a role empty (the invoice recipient), the same flow asks for the replacement and confirms both changes in one question; with `--non-interactive` it changes nothing and returns `status: "action_required"`, the resolved data and `next` ([post](https://x.com/JohnPhamous/status/2132902266785177658)).
- **Warn, don't block, when the user may be right:** a risky value is saved with a warning; a value that cannot be shown gets a visible placeholder (`[SENSITIVE]`), never a silent drop, and a property that changes behavior is its own column in listings.
- **Next steps lead to the happy path:** after success, the output ends with next steps, each a description plus the exact command, the first being the setup that automates the flow ([post](https://x.com/JohnPhamous/status/2097735541144113615)).
- **A 404 is a next step:** a not-found response names the missing path, suggests the closest pages with one line each, links the full index, and answers in the format asked for (Markdown for `Accept: text/markdown`) ([post](https://x.com/JohnPhamous/status/2085776743491899544)).
- **Code blocks say where they run:** when steps switch environments (local terminal, remote shell), each block's header names the environment with its own icon ([post](https://x.com/JohnPhamous/status/2095561216051872163)).
