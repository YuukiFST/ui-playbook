# Verification and access

## Verification (2FA, re-authentication)

Sources: John Phamous ([sudo mode](https://x.com/JohnPhamous/status/2118782796181512599), [2FA flows](https://x.com/JohnPhamous/status/2047363639582261344)).

- **Last method first:** the step opens on the method the user chose last time, with the others behind "Use another method".
- **Say where the code is:** an icon and one line name where the code arrives (authenticator app, or the exact email address), so nobody checks the wrong place; for email, the domain's MX record picks the provider for a direct "Open Gmail" link, next to "Resend code".
- **Paste anywhere:** the code input accepts a pasted code even when no field has focus, and fills every box; a page whose only job is the code may focus it on load (the [**Autofocus**](forms.md) exception).
- **Explain the friction:** the extra step carries a collapsed "Why verify again?" that states what it protects, and a failed code says what to try next.

## Access requests

Source: [John Phamous](https://x.com/JohnPhamous/status/2072730779004874822).

- **Name what is being requested:** the page shows the exact resource and who must approve, before the request button.
- **Identify the account by email:** "Logged in as" shows the email and avatar next to "Switch account", since the wrong account is the most common cause.
- **Say what happens next:** after sending, say who was notified and what changes once they approve; someone returning sees "Requested 2 hours ago", not a fresh button.
