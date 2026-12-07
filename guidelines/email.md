# Email

## Transactional email

Sources: [John Phamous, failed-payment email](https://x.com/JohnPhamous/status/2118044364329140653) and [Vercel's transactional email guidelines](https://x.com/JohnPhamous/status/2090125401586794796) (only the opening shown in the post is public).

- **Decide whether to send first:** the activity feed and audit logs are the full record, and email is a selective intervention.
  Default to not sending; send only when all of these hold:
  - An authoritative event, requested action or current state exists.
  - The recipient is directly affected, accountable, or must act.
  - Email is needed to deliver an authentication or recovery step, or the information stays useful outside the product session.
  - Email is proportionate to the urgency and consequence.
  - Email adds value beyond the activity feed, audit logs or an in-product notification.

The guidelines also cover timing, copywriting and deliverability, never assume what the author did not say (they ask clarifying questions), and are enforced in code review.
For the content:

- **Specific subject in sentence case:** it says what happened and to whom ("Payment failed for Example Studio"), with no Title Case and no stacked threats.
- **Always set the preheader:** the preview line carries the next action and the deadline ("Pay by November 10, 2026 to keep projects online"); without it, the mail client shows junk.
- **Easy to scan:** the facts the reader looks for sit on labeled lines (`Amount due`, `Card on file`), not inside a paragraph.
- **Current state with a date:** say what is already restricted and what still works, dated.
- **Show what they would lose:** list their affected items with real numbers (projects and traffic) instead of a generic shutdown threat.
- **Deadline in bold, one primary action:** the deadline sits in bold right before the primary button; the alternative is a link that names its destination ("pay directly through Stripe"), never "click here".

From more of John Phamous's email posts ([invitation](https://x.com/JohnPhamous/status/2042652611317502426), [sign-in alert](https://x.com/JohnPhamous/status/2044826931003363363), [shared deployment](https://x.com/JohnPhamous/status/2085051969627115527), [failed deployment](https://x.com/JohnPhamous/status/2102446587209458123)):

- **A heading that states the event:** the body opens with what happened ("Production deployment failed"), not "Hi name,", and names the exact object (project, branch, commit, identifiers in code style).
- **Say why it failed:** a failure email carries the cause in a highlighted box (error type and its one-line message), so the reader knows the fix before opening the product.
- **Absolute dates:** "Expires March 27, 2026", never "expires in 72 hours", since the email is read at an unknown time.
- **Human-readable values:** "Chrome 124 on macOS 15.4", not a raw user-agent string.
- **Name the sender fully, show the full destination:** a person appears by display name and email, not by handle, and the button's full URL is printed so the reader can check it against phishing; a note the sender wrote is quoted in its own block.
- **Say who it was sent to:** the footer names the recipient and what to do if they did not expect it, in two short lines ("Didn't expect this? Safe to ignore.").
- **One noun for one thing, fewer words:** once it is an "invitation" it is never also an "invite"; active voice, and one style per element (links, buttons, code, titles) across every template.
