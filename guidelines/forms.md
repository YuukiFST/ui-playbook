# Forms and input

## Forms

Sources: John Phamous ([address](https://x.com/JohnPhamous/status/2112593448109035761), [textarea](https://x.com/JohnPhamous/status/2086863914021834987)).

- **Paste the whole address:** pasting a full address into the first line splits it and fills the other fields (number, city, state, postal code); the user checks instead of retyping.
- **Textarea grows with its content:** the field gets taller as text is added (`field-sizing: content`, with a max height), instead of trapping the text in its own scroll box.
- **Follow-up actions end in an ellipsis:** a menu item that opens a further step reads "Rename…", with the `…` character, not three periods ([Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines), Feedback).
- **Options state their consequence:** each choice in a radio group says what happens once it is chosen ("You can't reveal this value after saving"), then when to pick it ("Use for passwords, API keys and tokens"), and the group has a field label like any other input ([John Phamous](https://x.com/JohnPhamous/status/2084327193753330146)).
- **Say where to find what you ask for:** a field asking for something the user may not remember names where it lives (the exact email subject to search for), and when that place is known, one link opens it with the search prefilled ([John Phamous](https://x.com/JohnPhamous/status/2074542720643940610)).
- **Shift-click selects a range:** in a checkbox list, Shift+click checks every item between the last one clicked and this one, and while Shift is held, hovering previews the range; the collapsed trigger reads "12 selected" ([John Phamous](https://x.com/JohnPhamous/status/2092662120932663409)).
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

## Go deeper

- Labels, errors and announcements: [better-accessibility/forms](../references/skills/jakubkrehel/better-accessibility/forms.md).
- Geist pages (anatomy, variants, states): [input](../references/vercel/geist/input.md), [textarea](../references/vercel/geist/textarea.md), [select](../references/vercel/geist/select.md), [combobox](../references/vercel/geist/combobox.md), [multi-select](../references/vercel/geist/multi-select.md), [search-input](../references/vercel/geist/search-input.md), [clearable-input](../references/vercel/geist/clearable-input.md), [address-input](../references/vercel/geist/address-input.md), [checkbox](../references/vercel/geist/checkbox.md), [radio](../references/vercel/geist/radio.md), [choicebox](../references/vercel/geist/choicebox.md), [switch](../references/vercel/geist/switch.md), [toggle](../references/vercel/geist/toggle.md), [slider](../references/vercel/geist/slider.md), [fieldset](../references/vercel/geist/fieldset.md), [label](../references/vercel/geist/label.md), [calendar](../references/vercel/geist/calendar.md).
