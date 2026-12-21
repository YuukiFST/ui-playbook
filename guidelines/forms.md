# Forms and input

## Forms

Sources: John Phamous ([address](https://x.com/JohnPhamous/status/2112593448109035761), [textarea](https://x.com/JohnPhamous/status/2086863914021834987)) and Gabriel ([textarea](https://x.com/gabriell_lab/status/2061425854844924325)).

- **Paste the whole address:** pasting a full address into the first line splits it and fills the other fields (number, city, state, postal code); the user checks instead of retyping.
- **Textarea grows with its content:** the field gets taller as text is added (`field-sizing: content`, with a max height), instead of trapping the text in its own scroll box.
- **Follow-up actions end in an ellipsis:** a menu item that opens a further step reads "Rename…", with the `…` character, not three periods ([Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), Feedback).
- **Options state their consequence:** each choice in a radio group says what happens once it is chosen ("You can't reveal this value after saving"), then when to pick it ("Use for passwords, API keys and tokens"), and the group has a field label like any other input ([John Phamous](https://x.com/JohnPhamous/status/2084327193753330146)).
- **Say where to find what you ask for:** a field asking for something the user may not remember names where it lives (the exact email subject to search for), and when that place is known, one link opens it with the search prefilled ([John Phamous](https://x.com/JohnPhamous/status/2074542720643940610)).
- **Shift-click selects a range:** in a checkbox list, Shift+click checks every item between the last one clicked and this one, and while Shift is held, hovering previews the range; the collapsed trigger reads "12 selected" ([John Phamous](https://x.com/JohnPhamous/status/2092662120932663409)).
  The preview looks different from a real selection: lighter checks on the rows the click would add, with either a track running along the checkboxes or a "⇧ +4" note on the row under the pointer ([Kevin Dukkon](https://x.com/keviduk/status/2130691170711773692)).
- **An error waits until the field is left:** style invalid fields with `:user-invalid`, not `:invalid`, so typing "maria.lopez" on the way to an address is not called wrong after the first letter; the error shows once the user leaves the field or submits, and goes away as soon as the value is fixed ([Andreas](https://x.com/andreaskruszaki/status/2134959564516913285)).
- **Do the math for people:** a field whose value implies a number the reader would otherwise work out shows it, muted, at the right end of the label row: a due date reads "14 days" beside "Due date" ([Dorian](https://x.com/doriannvdv/status/2131735831974949149)).
- **A field's parts share its lines** ([buninux](https://x.com/buninux/status/2127691969023611068), every value from the post):
  - icons inside the field are as tall as the text's line height (22 to 18px), and sit centered in the rounded end: side padding = (field height − icon) / 2, so 9px in a 36px field;
  - the label and the caption start where the field's content does (indent 0 to 8px), and the label-field-caption gaps tighten (8 to 6px);
  - the label and caption step back by weight and color instead of size (weight 500 to 360, caption opacity 72% to 35%);
  - the focus ring is an outer `box-shadow` with a 2px gap and 2px width, whose radius is the field's plus both (18 + 2 + 2 = 22), the concentric rule from [surfaces-color-icons](surfaces-color-icons.md).
  The post also trades the border for a faint shadow and inner glow, raises the radius from 12 to 18 with 60% corner smoothing, and lowers both shadows in dark mode (15% to 8%, 20% to 16%).
- **Phone input:** the button names the action ("Send code", not "Continue"); the country picker puts the countries of the browser's language and locale on top, matches names, dial codes and aliases ("+44", "UK", "United Kingdom"), gives every flag one aspect ratio with a hairline border, and right-aligns the dial codes ([John Phamous](https://x.com/JohnPhamous/status/2127828836138234138)).

## Autofocus

Source: [John Phamous](https://x.com/JohnPhamous/status/2120218697105317999).

- **Only after an explicit action:** a field takes focus when the user just asked for it (opened the dialog, clicked edit, opened search), never on page load or when a panel appears by itself.
  Stolen focus opens the mobile keyboard, scrolls the page, and swallows the shortcut the user was typing.
  The [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines) allow one exception: on desktop, a page whose only job is one field (sign-in, a dedicated search page) may focus it on load; on mobile, almost never.
- **Focus the field that still needs input:** on a desktop page whose job is one form, focus goes to the first field the user must fill, skipping the ones already prefilled ([John Phamous](https://x.com/JohnPhamous/status/2092299728205889687)).

## Calculators and inputs with a model behind them

Source: the "Calculators and interaction" section of [vercel.com/design.md](https://vercel.com/design.md).

- **One control per variable,** and fixed parameters are not controls.
- **Default result pre-rendered;** dependent outputs update together from full-precision state, then format for display.
- **Invalid input is kept, not clamped:** the field keeps what the user typed, shows the error, and the last valid result stays on screen.

## Payments and transfers

Source: Dorian's payment screens, linked per rule.

- **A fee people can explain:** the fee opens into its parts, a segmented bar with each part named and priced ("Ethereum data €1.72, Base execution €0.12, Route & approval €0.30"), then the choices that change it: a speed from Cheapest to Fastest with its time ("Balanced · ~30 s"), a maximum the person sets ("The swap waits if the fee goes higher") and where it is paid from ([Dorian](https://x.com/doriannvdv/status/2129561502113833016)).
- **Before, during, after, next:** a transfer shows what will be paid before it is confirmed (value, rate, fee, minimum received), that it is working while it runs ("Finding the best route for BTC → USDC…"), that it is done with what it cost (paid, fee, time, transaction ID), and then returns to a form ready for the next one ([Dorian](https://x.com/doriannvdv/status/2127743434048131305)).
  The confirm step in the post is a hold-to-confirm button, which fits an action that moves money and cannot be undone.

## Go deeper

- Labels, errors and announcements: [better-accessibility/forms](../references/skills/jakubkrehel/better-accessibility/forms.md).
- Dates people type in words ("next fri", "dec 21 - jan 8"): [date-craft](../references/skills/batuhankarasakal/date-craft/SKILL.md). A rich-text editor with a slash menu: [editor-craft](../references/skills/batuhankarasakal/editor-craft/SKILL.md).
