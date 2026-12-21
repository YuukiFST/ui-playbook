# Loading and speed

## Feeling instant

Sources: [preload on hover](https://x.com/pontusab/status/2121185036519231765) and [preload from pointer trajectory](https://x.com/pontusab/status/2121530911984587230).

- **Fast first, then early:** make the response itself fast before hiding it; a preload only covers what is left of the wait after the hover.
  Sources: [the objection](https://x.com/gregwedow/status/2121638581412278283) ("make loading not be slow") and [the reply](https://x.com/pontusab/status/2121638847658533287) ("why have latency at all"); both hold, in that order, since network distance never reaches zero.
- **Load on intent, not on click:** hover, focus and `pointerdown` start the preload of the route or component, which lands before the click finishes.
- **No fallback for code already downloaded:** a `React.lazy` that suspends shows its fallback, and React holds the swap to the content for up to 300 ms (`FALLBACK_THROTTLE_MS` in the reconciler), even with the module cached.
  A preloaded component renders directly without going through Suspense; the pattern is in the post, and the engineering side lives in agent-dotfiles' `web-perf` skill.
- **Pointer trajectory:** predicting the click from mouse velocity (`js.foresight`) starts the preload even earlier; it pays off only where hover alone arrives late, such as a dense navbar.
- **Preview where the predicted choice leads:** once the pointer's velocity points at one of two buttons, the illustration around them already shows what that choice means (red and unlocked for "Remind me later", blue and locked for "Set up"), before the click ([John Phamous](https://x.com/JohnPhamous/status/2121305863449366854)).
- **Fast mutations:** a `POST`, `PATCH` or `DELETE` answers in under 500 ms, or the UI updates optimistically and rolls back or offers Undo on failure ([Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), Feedback and Performance).
  A like fills and pops the moment it is tapped; if the request fails it deflates gently back, instead of waiting for the server before the heart fills ([Batu](https://x.com/batukrskl/status/2133229931903484378), also for the rules below that cite him).

## Loading states

Source: [John Phamous, "make loading the page feel faster"](https://x.com/JohnPhamous/status/2087588688545132921).

- **One skeleton, shaped like the result:** the skeleton matches the final layout (rows, columns, the search bar above the list) and stays the same skeleton until content arrives; a second, different skeleton in between reads as a layout jump.
  The skeleton hands off to its content line by line, each bar fading into the text that takes its exact place, so nothing on the page moves ([Batu](https://x.com/batukrskl/status/2133229931903484378)).
- **Skeleton, not spinner, for content that has a shape:** a spinner says "an operation is running", a skeleton says "this content is coming"; mixing them on one screen implies two kinds of waiting.
- **A spinner never flashes:** a wait that ends quickly shows no spinner at all, and a spinner that does appear stays long enough to be seen, instead of blinking on and off for a split second ([Batu](https://x.com/batukrskl/status/2133229931903484378)).
- **Progress only moves forward:** a progress bar springs ahead on each update and never slides back, even when the estimate gets worse ([Batu](https://x.com/batukrskl/status/2133229931903484378)).
- **A loading button keeps its width:** swapping the label for a spinner shrinks the button and everything beside it jumps (93px in the post); keep the label in place with `visibility: hidden` and lay the spinner on top ([Jay](https://x.com/uiwithjay/status/2131271906049614155)).
  A hidden label also disappears for screen readers, so the button keeps its name in `aria-label` and gets `aria-busy="true"`.
  A button whose label changes ("Save changes", "Saving…", "Saved") renders every label in one grid cell (`display: grid` on the button, `grid-area: 1 / 1` on each label) and shows only the current one with `visibility`, so the widest label sets the width and Cancel beside it moves 0px instead of 52px ([Aleks](https://x.com/aleksksaa/status/2133609902031720747)).
- **Swap once, when everything is ready:** wait until the content's images (favicons, avatars) have loaded before replacing the skeleton, so they do not pop in one by one as visual noise.
- **A refresh keeps the old results until the new ones arrive:** switching a filter or tab over content already on screen dims the current results and shows a small "Loading…" in the corner, then swaps in the new set at once, instead of clearing the area to a spinner; same wait, no empty flash ([Adheeb](https://x.com/AdheebHameed/status/2132479257024860458)).
  The skeleton is for the first load, when there is nothing to keep; the dimmed results are not clickable while they wait.
- **No skeleton when the content is known:** a state the client can render immediately (logged out, empty account) renders its final content directly.
- **Then make it faster:** polish hides the wait, it does not remove it; the post paired the skeleton fix with a 66% faster API p50.
- **Static chrome is real while loading:** the title, description and footer links render as final content right away; only the parts that wait for data are skeletons ([John Phamous](https://x.com/JohnPhamous/status/2092299728205889687)).
- **A deep link renders its destination, not the pages on the way:** a URL that opens a dialog goes from the shell straight to the final page with that dialog open, never through another page's skeleton or a placeholder dialog; the post's fix took CLS from 0.115 to 0.0083 ([John Phamous](https://x.com/JohnPhamous/status/2098460318980886900)).

## Page shell and slow networks

Sources: John Phamous ([theme-color](https://x.com/JohnPhamous/status/2072368394775707786), [wedding site](https://x.com/JohnPhamous/status/2127108342237843919)).

- **Browser chrome matches the header:** `<meta name="theme-color">` takes the top bar's background, one value per scheme (`media="(prefers-color-scheme: dark)"`), so toolbar and page read as one surface.
- **Start in the reader's language:** the first language comes from `Accept-Language`, and a locale with a dense script or an older audience gets a larger base size.
- **Ship only the glyphs used:** subset large fonts (the post's CJK font went from 4.9 MB to 63 KB), and on unreliable networks combine small images into one request.

## Component weight

Source: [quote in the "be the one who cares" post](https://x.com/pontusab/status/2120808714919968812): "UI components should be lightweight, accessible, and optimized for performance."

- **Lightweight:** before adopting a component, add up the weight of the packages it brings; a large package for a small effect is reported before it is installed.
- **No needless re-renders:** a component that re-renders on every parent tick without changing is a performance bug, not a style issue.

## Go deeper

- Performance cheatsheet: [performance-cheatsheet](../references/skills/emilkowalski/performance-cheatsheet.md); [performance-is-design](../references/skills/craft/articles/craft/performance-is-design.mdx).
- Skeletons, delayed spinners, optimistic updates and forward-only progress: [perceived-speed](../references/skills/batuhankarasakal/perceived-speed/SKILL.md).
