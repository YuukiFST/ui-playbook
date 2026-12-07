# Logs, JSON and traces

## Inspecting data (logs, JSON, traces)

Source: John Phamous, linked per rule.

- **Copy the whole record as Markdown:** a detail view's copy button puts a Markdown document on the clipboard (a heading with the ID, `Label: value` lines, one section per group, errors in full, missing data as a sentence), so it pastes cleanly into an issue, a chat or an agent prompt ([request](https://x.com/JohnPhamous/status/2095198831835312517), [agent turn](https://x.com/JohnPhamous/status/2064782411276447870)).
  The clipboard gets full precision (ISO timestamps, `189,527`) even when the screen shows "1 hour ago" and "190K".
- **Compress what goes to an agent:** text exported for an LLM merges related fields into one line (`POST /path → 200`), drops decoration, and collapses runs of identical entries into one line with a count and a range (`×10 → 200 24–79ms`); the post halved the tokens without losing a fact ([post](https://x.com/JohnPhamous/status/2044102169889317178)).
- **Repeated names get a distinguishing snippet:** in a list where many rows share a name (tool calls, jobs), the start of each row's input follows the name, muted and truncated to one line ([post](https://x.com/JohnPhamous/status/2069831676457517152)).
- **A failure summary for readers who don't debug:** a failed step gets a readable title ("Draft socials", not `draft_socials`) and one sentence on what it tried and why it stopped; the raw payload sits one level down ([post](https://x.com/JohnPhamous/status/2071643618461524361)).
- **Payloads render as a tree:** an object in a log line shows as an indented, syntax-colored, collapsible tree after the message, using the tree pattern (`role="tree"`, arrow keys) ([post](https://x.com/JohnPhamous/status/2078166599836869025)).
- **Toggles never select text:** clicking or double-clicking an expand chevron opens the node without highlighting anything, while keys and values keep native selection across lines and collapsed nodes ([post](https://x.com/JohnPhamous/status/2077441868594614386)).

## Go deeper

- Geist pages (anatomy, variants, states): [json-view](../references/vercel/geist/json-view.md), [code-block](../references/vercel/geist/code-block.md), [code](../references/vercel/geist/code.md), [snippet](../references/vercel/geist/snippet.md).
