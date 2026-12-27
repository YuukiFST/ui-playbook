---
name: confidence-marks
description: "Mark the words an AI wasn't sure of with a soft dotted underline, open the alternatives and the reason with a tap, and clear it once settled. Use for transcripts, translations, summaries, scanned text and extracted data."
---

# Confidence marks

Use it where the text will be relied on and a person can tell which reading is right. Skip it when nobody can check, or when most words would be marked: then the result is not good enough to show as text. Where a fact comes from is another question, for inline-citations.

## Values

| Part | Default |
| --- | --- |
| No mark | 0.85 and up |
| Check this | 0.6 to 0.85, dots every 7 px at 62% strength |
| Not sure | Under 0.6, dots every 4.5 px at full strength |
| Settling | 640 ms: the dots close, then fade |
| At most | About one mark in 20 words |

## Build it

```js
import { confidenceMarks, render } from "./confidence-marks.js";

const text = document.querySelector("#transcript");
text.append(render([
  { text: "The viewing is on the" },
  { text: "14th", confidence: 0.52, options: ["4th"], why: "Noisy at 0:42" },
  { text: "with Mr. Sahin." },
]));
confidenceMarks(text, { onResolve: (element, value, was) => save(value, was) });
```

Use [the CSS](scripts/confidence-marks.css) and [the runtime](scripts/confidence-marks.js). You can also write the marks in HTML, with `data-confidence`, `data-options` and `data-why` on a `span`. Call `scan()` after adding text.

## Details that matter

- **Set the limits from your own data.** A score of 0.8 means different things in different models. Take 200 marked words, count how many were wrong, and move `sure` and `likely` until marks are right often enough to be worth a tap.
- **Mark what would hurt.** Names, dates, amounts and doses first. Nobody needs a mark on "the".
- **The reason is short and true:** "Noisy at 0:42", "Two people have this name". If you don't have one, leave it out.
- **A link to the source** beats any score: play the second of audio, show the scanned line.
- **Settled is settled.** Store it, so nobody checks the same word twice.
- **Dots have another color, another shape and a spoken label,** so the mark doesn't depend on color alone.
- **Copying and printing** give clean text without marks.
- **Keyboard:** Tab goes to each mark, Enter opens it, arrows choose, and the next mark gets the focus after a choice.

## Verify

- Read the text at normal speed. The marks don't stop you.
- Settle every word using only the keyboard.
- Put a mark on the first and last line, and at a line break.
- Check the dots on your dark theme.
- Look at it in forced colors.
- Run `node scripts/check-confidence-marks.mjs <path>`.
