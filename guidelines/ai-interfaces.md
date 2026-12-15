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

## Agent work in progress

Source: Adheeb's founder tips, linked per rule.

- **The wait shows the work:** a task that takes the agent several steps shows each finding as it lands (the person found, then "3 profiles found" with their icons, then "Finding email" with the sources it is checking, then "Email verified"), each step marked done with a check, and the result (the drafted email) builds on what was shown, so the wait is part of the answer instead of a spinner ([Adheeb](https://x.com/AdheebHameed/status/2131026684925329537)).
- **An improve run shows its plan, its progress and what each fix earned:** the button turns into "Improving…" and the panel reads the input ("Reading the article…"), lists the planned fixes as a checklist, counts them off ("Fixing 2 of 4", a progress bar), marks each one done with the points it added (+9, +7), and moves the score as it goes; the end names the result ("Improved from 69 to 95") and folds the fixes into one "4 fixes made" row ([Adheeb](https://x.com/AdheebHameed/status/2124147592879870285)).

## Go deeper

- Live demos of agent status, plan approval, context meter, terminal approval: [philpitus](../references/philpitus/components.md).
- How Vercel teaches agents product design: [teaching-agents-product-design](../references/vercel/teaching-agents-product-design.md).
