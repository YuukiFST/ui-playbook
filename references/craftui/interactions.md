# Micro-interactions for React: Copy-Paste Examples

shadcn/ui micro-interactions with real motion craft: morphing menus, hold to confirm, bulk action bars, feedback and subscribe buttons. React and Tailwind.

> For the complete documentation index, see [llms.txt](/llms.txt). Markdown variants are available for the docs, explore, pricing and about pages: append `.md` to the URL or send an `Accept: text/markdown` header (the home page answers the header too). An agent skill is available at [/.well-known/agent-skills/site-skill.md](/.well-known/agent-skills/site-skill.md).



Micro-interactions are the small, single-purpose motions that confirm an action or reveal a control: a button that fills while you hold it, a pill that opens into an email field, a bar that rises when you tick a row. These seven are micro interactions examples you can copy into a real product. Each is a React component built on shadcn/ui and Tailwind CSS and animated with Motion, and you can try it in its preview before you install it. Every one respects reduced motion: it checks the setting and cuts its movement back when it is on. The timings quoted below are the ones in the code, with the reason each was chosen, so you can keep the feel when you change the look.

## The seven micro-interactions

<CategoryHub path="/docs/interactions" />

## Why they feel right

* [Animated Account Menu (Avatar Dropdown)](/docs/interactions/bloom-menu): The ring and the card share one spring (0.5s, bounce 0.25), so the avatar and the card move as one object. The content fades in only after 180ms, so text never shows in a half-grown card.
* [Animated Theme Picker: Fonts and Colours](/docs/interactions/theme-button): Opening and closing use different springs: 0.40s with a little bounce to open, 0.28s and flat to close, because closing is a return, not an event.
* [Animated Subscribe Button with Email Input](/docs/interactions/subscribe-button): Each kind of move has its own spring: opening for the field takes 0.42s with bounce 0.18, the confirmation 0.38s with bounce 0.22, and going home 0.30s with none. Anything that leaves takes 0.16s, about half an arrival.
* [Thumbs Up / Down Feedback for AI Answers](/docs/interactions/feedback-switch): A vote and its undo are not mirror images. The vote grows on a 0.42s spring with bounce 0.18; the undo shrinks in 0.30s with no bounce, because an undo is a correction people want over with.
* [Rule Builder UI Written as a Sentence](/docs/interactions/rule-sentence): Everything that reflows uses one curve and one length (380ms, a strong ease-out), so the words slide to their new places together and nothing drifts apart.
* [Press and Hold Button to Confirm Delete](/docs/interactions/hold-to-confirm): The fill takes 1200ms at a steady rate: deliberate, but not a wait. Letting go drains it on a 0.32s spring with no bounce, about a quarter of the hold, so the fill never dips past empty. A tap under 150ms makes the fill blip, to show it wants a hold.
* [Bulk Action Bar for Tables and Lists](/docs/interactions/bulk-action-bar): The bar arrives on a 0.42s spring with bounce 0.2 and leaves in 0.18s, under half the arrival, so it is out of the way fast. Its actions follow 60ms later, 35ms apart.

## How to choose

| Job                      | Interaction                                             | Use it when                                                    |
| ------------------------ | ------------------------------------------------------- | -------------------------------------------------------------- |
| Account and theme menus  | [Account menu](/docs/interactions/bloom-menu)           | the signed-in person's links should open from their avatar.    |
| Account and theme menus  | [Theme picker](/docs/interactions/theme-button)         | people choose a font or a colour theme from a toolbar.         |
| Capturing input          | [Subscribe button](/docs/interactions/subscribe-button) | you want an email address without a separate form.             |
| Capturing input          | [Thumbs up / down](/docs/interactions/feedback-switch)  | you ask whether an answer or an article helped.                |
| Building filters         | [Rule builder](/docs/interactions/rule-sentence)        | people set conditions and should read them back as a sentence. |
| Safe destructive actions | [Hold to confirm](/docs/interactions/hold-to-confirm)   | a delete should be deliberate but not open a dialog.           |
| Acting on many rows      | [Bulk action bar](/docs/interactions/bulk-action-bar)   | people select several rows of a table or list and act on them. |

## Get the code

The previews and these docs are free. The theme picker, the subscribe button, the thumbs up / down feedback and the hold-to-confirm button are free to install; the account menu, the rule builder and the bulk action bar come with a [paid plan](/pricing). Open an interaction's page and press Code: it has the source and its install command.

<CategoryHub as="links" path="/docs/interactions" />

## FAQ

<div className="mt-6 flex flex-col gap-8">
  {faq.map((item) => (
      <div className="flex flex-col gap-2" key={item.question}>
        <h3 className={`font-heading ${TYPE.headingPanel}`}>{item.question}</h3>
        <p className={TYPE.cardBody}>{item.answer}</p>
        {item.install ? <InstallCommand name={item.install} /> : null}
      </div>
    ))}
</div>

<FaqPageJsonLd items="faq" />
