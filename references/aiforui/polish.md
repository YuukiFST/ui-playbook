# Polish Your Product

Source: https://aiforui.dev/polish (Emil Kowalski, updated December 3, 2026), text extracted from the HTML on 2026-12-07, without the menus and the course sign-up.
The five skills are in [`../skills/emilkowalski/`](../skills/emilkowalski/).

Some users value a good mobile experience, others are happy when there’s no layout shift on the page, and some appreciate great animations. This workflow satisfies all of those people.

## When to use it

Whenever you want to improve your app. This could also be set up as a loop to run once a week or so to ensure your app is always in a good state.

You can run the steps one by one, or chain all of them with one prompt:

```text
run /break-ui, /fix-layout-shift, /mobile-native, /review-animations, and /emil-design-eng on this app, in that order. Apply each one’s fixes before starting the next
```

## The steps

Run them in this order. The prompts cover the whole app, but you can point them at one screen too.

### 01 · [/break-ui](../skills/emilkowalski/break-ui/SKILL.md): Break it with real data

Before you start polishing, you need to ensure your app doesn’t break.

Prompt: `/break-ui test this app`

A dev-only “Demo data / Worst case” toggle, and a report with fixes for the broken parts.

### 02 · [/fix-layout-shift](../skills/emilkowalski/fix-layout-shift/SKILL.md): Stop it from jumping

Prevents layout shift on load, but also after you click something. A big cause of annoyance for users.

Prompt: `/fix-layout-shift find and fix the layout shift across the app`

Each shift will be fixed, and you’ll get a before and after video of every fix so you can see the difference.

### 03 · [/mobile-native](../skills/emilkowalski/mobile-native/SKILL.md): Make it feel right on a phone

We don’t want inputs that zoom the page, content under the home indicator, or sticky hovers that make the experience worse.

Prompt: `/mobile-native go through the app and make sure it feels good on a phone`

Fixes all of the quirks and notifies you if something needs to be tested on a real device.

### 04 · [/review-animations](../skills/emilkowalski/review-animations/SKILL.md): Review the motion

Check every animation against strict rules: easing, duration, origin, interruption, and reduced motion.

Prompt: `/review-animations review the animations across the app`

Finds and explains what needs to be changed.

### 05 · [/emil-design-eng](../skills/emilkowalski/emil-design-eng/SKILL.md): Fix the details

A catch-all for everything that doesn’t fit a specific skill: press states, tooltip delays, alignment, etc.

Prompt: `/emil-design-eng review the app and tell me what you’d change to make it feel more polished`

Every change in a Before, After, and Why table, so you can check each one and learn the reasoning behind it.

## What you end up with

- A layout that works with all sorts of data. Long names, empty lists, huge counts, etc.
- A page that doesn’t jump while it loads
- No inputs that zoom the page on mobile, or hovers that stick
- Animations checked against strict rules for proper motion
- The small details fixed like tooltip delays and alignment
