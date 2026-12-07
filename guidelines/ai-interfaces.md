# AI interfaces

## AI chat

Sources: [Manan Tank, anchored streaming](https://x.com/MananTank_/status/2122007666835009733) (no longer available, no local copy), [arj, chat for finance](https://x.com/arjmahesh/status/2111841375343743142).

- **The question anchors, the answer streams below it:** on send, the user's message scrolls to the top of the view once, and the response streams in below it with no auto-scroll, so the text being read never moves and the reader never has to scroll up to stop it.
  The response area gets at least the viewport's height, so the message reaches the top even after a short answer; this is [**Scroll only when needed**](navigation.md) applied to streaming.
- **Answer first, no filler:** the first line answers the question; no opener ("Great question!"), no restating the prompt, no closing summary of what was just said.
- **Scannable:** short bullets, and each citation a compact marker beside the claim it supports.
  Numbers follow the [**Tables**](tables-and-lists.md) rules, in the domain's own units and terms (bps, pp and FY25 in finance), and companies show their logo and ticker.
- **Bubbles fit their text:** a multi-line bubble uses a smaller radius than a one-line pill, wraps without a lone last word (`text-wrap: pretty`), shrinks to its longest line, and has slightly less padding on the tail side so the text looks centered ([John Phamous](https://x.com/JohnPhamous/status/2052074680828514483)).
- **Show the message, not its envelope:** a message that arrives wrapped in integration metadata (IDs, channel, XML tags) shows its human content in the transcript and the summary; the metadata sits behind a details view ([John Phamous](https://x.com/JohnPhamous/status/2082152865225924801)).

## Go deeper

- Live demos of agent status, plan approval, context meter, terminal approval: [philpitus](../references/philpitus/components.md).
- How Vercel teaches agents product design: [teaching-agents-product-design](../references/vercel/teaching-agents-product-design.md).
