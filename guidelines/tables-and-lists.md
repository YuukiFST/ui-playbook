# Tables and lists

## Tables

Sources: [John Phamous, numeric columns](https://x.com/JohnPhamous/status/2109694364024979820), [add-ons table](https://x.com/JohnPhamous/status/2120581084731806104), and the "Data and evidence" section of [vercel.com/design.md](https://vercel.com/design.md).

- **Numbers right-aligned, header too:** numeric columns align right, and their header follows the same alignment; text columns align left.
- **Tabular figures, one precision:** `font-variant-numeric: tabular-nums` and the same number of decimals down the whole column, with no fake precision ([Pratik](https://x.com/maybepratik/status/2117890135945822554)).
  Any number that changes on screen (timer, counter, live metric) uses them too, or it shakes as the digits change ([nexvyn](https://x.com/nexvyn/status/2114952765193732418), [Adheeb](https://x.com/AdheebHameed/status/2133570818382925888)).
- **The cents step back:** an amount's decimals are smaller and lighter than the whole part on the same baseline (`€5,800` then a muted `.00`), so the eye reads the amount first and the cents stay there for whoever needs them ([Dorian](https://x.com/doriannvdv/status/2125939303045824529)).
- **Money out is not an error:** incoming amounts are green with a `+`, outgoing ones are in the text color with a `−`, and red is kept for what went wrong (a failed transfer, "12d overdue") ([Dorian](https://x.com/doriannvdv/status/2130316294683541661)).
  The green marks a direction backed by the sign, a state as **Color with meaning** in [layout-and-hierarchy](layout-and-hierarchy.md) asks, not a reward for a good number.
- **Rows align on the first text line:** body cells use `vertical-align: baseline`, even when one cell wraps; only multi-line headers align to the bottom.
- **No repeated category column:** a category shared by a run of rows becomes a row group, not a column repeating one value.
- **Row labels on one line:** the label column gets enough width that short labels never wrap while other columns have room to spare.
- **Wide tables own the section:** five or more columns take the full width, with the introduction above, never squeezed beside prose.
- **One value per column:** two measures never share a cell (`40K / 210`); each gets its own column, so each sorts and scans on its own, and round values keep the column's decimal (`203.0K`) ([John Phamous](https://x.com/JohnPhamous/status/2066570184148877409)).
- **One unit per column:** every cell uses the same unit and the same parts (all tokens in K, every duration as `3h 39m 02s`), never `1.7M` next to `973.0K`; a column that can be derived from another one shown is dropped ([John Phamous](https://x.com/JohnPhamous/status/2104620912192659570)).
- **The unit goes in the header:** "Latency ms", with the unit in a lighter tone, and bare numbers below ([Juliette](https://x.com/shedsgns/status/2124910860447658255)).
  It needs the single unit above; a value with several parts (`3h 39m 02s`) or a price alone in a settings row keeps its unit.
- **A dash for missing, a zero for zero:** an empty cell shows a muted "—" in the number's position, so nobody reads "not measured" as 0 or as a loading failure ([Juliette](https://x.com/shedsgns/status/2124910860447658255)).
- **Header and first column stay pinned:** in a table that scrolls, the header stays on top and the column that names the row stays on the left, so a number is never without its labels ([Juliette](https://x.com/shedsgns/status/2124910860447658255)).
- **The sorted column says so:** its header is darker and carries the arrow of the direction; the others show none at rest ([Juliette](https://x.com/shedsgns/status/2124910860447658255)).
- **One row height:** in a table made for scanning, long user text truncates to one line and shows in full on hover and focus, so rows stay equal (40px in the post); short labels and actions still never truncate ([Juliette](https://x.com/shedsgns/status/2124910860447658255)).
- **Strip the repeated prefix:** when every value in a column starts with the same token (a bot mention, a namespace), drop it so the width goes to the part that differs ([John Phamous](https://x.com/JohnPhamous/status/2065120633873375428)).
- **Recent times are relative, exact on hover:** a recency column shows "3 hours ago", a short date for older items ("on Mar 31"), and the full timestamp in the viewer's timezone on hover, so the header needs no timezone ([John Phamous](https://x.com/JohnPhamous/status/2094836442250014936)).
- **Yes/no as marks:** a true-or-false property gets its own narrow column of ✓/✕ ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).
- **Discount beside the old price:** the current price comes first, with the original struck through and muted below it ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).
- **The search placeholder names its scope:** "Search models and providers…" when it matches more than one field; filters of different kinds sit in labeled groups, and a jargon option carries an info tooltip ([John Phamous](https://x.com/JohnPhamous/status/2102084206902022324)).

Settings tables (the add-ons post) add:

- **A title and one sentence before the table:** the section says what it is and what it is for ("Add features to your plan and manage the ones your team uses"), in place of a column header row that repeats the obvious.
- **Groups as cards:** each category's label and icon sit outside a bordered card that holds its rows, instead of full-width group rows inside one table.
- **Dense rows:** a shorter row height when each row is one short setting, so the whole list needs less scrolling.
- **One format:** a value follows one pattern across the table (`$200/mo per project`, never `$200 / month per project` on one row and `$100/mo` on the next), and the add-on cost sits in a secondary tone (`Included` + a muted `$6.50/100k events`).
- **Whole labels:** an action never truncates (`Manage projects`, not `Manage proj…`); if it does not fit, the column grows.

## Filtered lists

Source: the "Frame the reader's job" section of [vercel.com/design.md](https://vercel.com/design.md).

- **A neutral default subset:** a long filterable table opens on the rows the reader's task needs (all failures, all exceptions), not on "All", and never on hand-picked favorable rows.
- **Say what is shown:** the active filter and the current and total counts stay visible, with a one-step way to show every row.

- **Sections in order of what needs doing:** a list of open items groups them under "Needs attention", "In progress" and "Awaiting", in that order, and each row says its state where the amount is ("12d overdue" in red, "Confirming" in blue), so the reader starts with what is late ([Dorian](https://x.com/doriannvdv/status/2131011061499523194)).

## Timelines and step lists

Source: Dorian's payment screens, linked per rule.

- **A timeline shows every step, done or not:** the steps of a process (Sent, Viewed, Due, Overdue, Paid) sit on one line, each with its date; steps not reached yet are gray with "—" for the date, and a late step turns red with how late it is ("12 days overdue") and the action that helps right there (send a reminder, which turns into "Sent ✓") ([Dorian](https://x.com/doriannvdv/status/2132098211850432558)).
- **A step list opens into its evidence:** a process with checks (created, signed, confirmed, screened, settled) lists each step with an icon for its outcome (done, warning, in progress) and its time or count on the right ("24 s · 12/12 confirmations", "11 s (1 retry)"); a step expands into what happened inside it (the rejected attempt and the retry, the lists screened and their hits, the sub-steps still waiting), and a summary strip above says time, fees, risk and checks passed ([Dorian](https://x.com/doriannvdv/status/2128474341360980389)).

## Empty states

Source: [Kevin Dukkon](../references/kevdu/empty-states.md), which has ready copy for each type.

- **Say why it is empty and what fills it:** a title of up to five words names what is missing ("No invoices yet"), and one sentence says what makes it appear, without repeating the title; never "No data found", a joke or blame.
- **One action, or none:** a verb and a noun ("Create project", not "Get started"), with docs as a text link below.
  A cleared inbox needs no button; someone without permission sees who has it and a way to ask, not a disabled button.
- **No results shows the search and the way back:** repeat the query in quotes and offer a wider search; if a filter hides items, name it and count them ("3 tasks are hidden by Status: Open").
- **Only after the answer arrives:** a skeleton while loading, and a failed request gets its own message with "Try again"; "No projects yet" never flashes before the projects.
- **Keep the frame:** an empty table keeps its header and an empty folder its path, so nothing jumps when the first row arrives.
- **One component, three sizes:** page (small visual, title, line, action), card (the same, tighter) and inline (one line of text, no icon), in one visual style across the product; a large illustration only on a full page at first use.

## Notification feed

Source: [John Phamous](https://x.com/JohnPhamous/status/2069106900437012534).

- **Timestamp on the first line:** each item's time sits right-aligned on its first line in short form ("7m", "4h", then "Jun 8"), not on a line of its own.
- **An audit entry is one sentence, details on expand:** the line says who did what to what in plain words ("You created an access token for Vercel Toolbar"), a muted second line carries the context (location · IP · client), and the rest (scopes, grant type, lifetimes, fingerprints) opens as a label and value list in the same row ([John Phamous](https://x.com/JohnPhamous/status/2133627047763484766)).
  The details turn raw values into readable ones ("28800 seconds" becomes "8 hours", `otp` becomes "One-Time Password" with the code under it), and a column of truncated IDs goes.
- **Unread as a badge on the icon:** the unread dot overlaps the corner of the item's icon, giving its column back to the text.

## Go deeper

- Batu's skills: table behavior (sticky header, sort, resize, selection, keyboard grid, refetch) in [table-behaviors](../references/skills/batuhankarasakal/table-behaviors/SKILL.md); numbers, currencies and units for people in [data-formatting](../references/skills/batuhankarasakal/data-formatting/SKILL.md); drag-to-select in [marquee-select](../references/skills/batuhankarasakal/marquee-select/SKILL.md).
