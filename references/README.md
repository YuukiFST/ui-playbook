# References

The originals that the rules in [`guidelines/`](../guidelines/) came from, and where each one came from.
To know what to read for a task, start at [`AGENTS.md`](../AGENTS.md).
The index of X posts, with the rule each one produced, is [`x/INDEX.md`](x/INDEX.md); the one for skills is [`skills/INDEX.md`](skills/INDEX.md).

## Origin

Everything was sent by the user.

| Folder | Origin | Version | License |
| --- | --- | --- | --- |
| `skills/mengto/` | [MengTo/Skills](https://github.com/MengTo/Skills/tree/main/agent-skills/ui), `no-ai-design-slop` and `audit-ai-design-slop` | `upstreams.json` | MIT |
| `skills/jakubkrehel/` | [jakubkrehel/skills](https://github.com/jakubkrehel/skills), the `skills/` folder without `upskill` (excluded on request) | `upstreams.json` | MIT |
| `skills/emilkowalski/` | [emilkowalski/skills](https://github.com/emilkowalski/skills), the `skills/` folder without `write-swift` (excluded on request), and the two cheatsheets | `upstreams.json` | MIT |
| `skills/craft/` | [gustavo-fior/craft](https://github.com/gustavo-fior/craft), `skills/craft-design-engineering/` and `content/` (as `articles/`) | `upstreams.json` | No license: all rights reserved, consultation only |
| `skills/vercel-cli-ux/` | [vercel/vercel `packages/cli/.agents/skills/cli-ux/SKILL.md`](https://github.com/vercel/vercel/blob/main/packages/cli/.agents/skills/cli-ux/SKILL.md) | `upstreams.json` | Apache-2.0 (vercel/vercel repo) |
| `skills/gridlines/` | [pritamux/gridlines](https://github.com/pritamux/gridlines), the `skills/gridlines/` folder | `upstreams.json` | MIT |
| `skills/batuhankarasakal/` | [batuhankarasakal/Skills](https://github.com/batuhankarasakal/Skills) (Batu, `batukrskl` on X), the `skills/` folder; each skill carries a runtime and a checker script | `upstreams.json` | MIT |
| `skills/corner-smoothing/` | [gabrielobholz/corner-smoothing-skill](https://github.com/gabrielobholz/corner-smoothing-skill), the `skills/gabrielobholz-corner-smoothing/` folder | `2d61145`, frozen | MIT |
| `vercel/web-interface-guidelines/` | [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines), the same content as [vercel.com/design/guidelines](https://vercel.com/design/guidelines) | `upstreams.json` | MIT |
| `vercel/design.md` | [vercel.com/design.md](https://vercel.com/design.md) | 2026-12-04 | Vercel documentation, consultation only |
| `vercel/design-engineer.md` | [vercel.com/design/engineer](https://vercel.com/design/engineer), text extracted from the HTML | 2026-12-04 | Vercel documentation, consultation only |
| `vercel/teaching-agents-product-design.md` | [Teaching agents product design at Vercel](https://vercel.com/blog/teaching-agents-product-design-at-vercel) | 2026-12-04 | Vercel blog, consultation only |
| `x/` | Posts listed in `x/posts.txt`, downloaded by `node references/x/fetch.mjs` through the [fxtwitter](https://github.com/FxEmbed/FxEmbed) API (X requires login) | 2026-12-04 to 2026-12-21 | The authors', consultation only |
| `kevdu/` | Kevin Dukkon's [tooltip-delay](https://www.kevdu.co/reads/tooltip-delay), [sizing-dropdown-menus](https://www.kevdu.co/reads/sizing-dropdown-menus) and [empty-states](https://www.kevdu.co/reads/empty-states), text extracted from the HTML | 2026-12-07 | No license: consultation only |
| `dive-club/derek-briggs-scaling-craft.md` | Dive Club episode 189, [Derek Briggs: Scaling craft at Shopify](https://rss.com/podcasts/diveclub/3290589), transcribed by machine from the podcast audio | 2026-11-03 | The authors', consultation only |
| `aiforui/polish.md` | Emil Kowalski's [Polish Your Product](https://aiforui.dev/polish), text extracted from the HTML | 2026-12-07 | No license: consultation only |
| `craftui/` | craftUI's public guides [interactions](https://www.craftui.space/docs/interactions.md) and [backgrounds](https://www.craftui.space/docs/backgrounds.md), the Markdown the site serves | 2026-12-15 | No license found; the components are paid, consultation only |
| `philpitus/components.md` | [philpitus.com/components](https://philpitus.com/components), only the index of demos | 2026-12-04 | No license: visual reference only |

Known gaps:

- From `gustavo-fior/craft` only the skill and the articles came; the Next.js site with the demos stayed out.
- X videos: each has its thumbnail, the mp4 URL and a sheet with 9 frames in order (`<id>-<n>-frames.jpg`, made by `fetch.mjs --frames` with ffmpeg), which is how an agent "watches" the video.
  Speech is transcribed only where the lesson is spoken (`<id>-<n>-transcript.txt`, made by `fetch.mjs --transcripts`).
- The Derek Briggs episode has only its speech; the screens he shows are not here, except for the easing demo in the [clip](x/ridd_design/2123484229543854351.md) and in [his post](x/PixelJanitor/2123512999810089444.md).
- craftUI's navigation blocks ([explore](https://www.craftui.space/explore?library=blocks&category=navigation)) are paid: their pages carry props but no rules, and their source answers 401 without a token; only the collapsed-sidebar rule came from them, into [`navigation`](../guidelines/navigation.md).
- [interfaces.dev/magazine/skills](https://interfaces.dev/magazine/skills) is the catalog of the jakubkrehel skills already in `skills/jakubkrehel/`; what it adds is how to use them (the agent picks one by the task, or the user calls `/name`, and some run only by name), now in [`AGENTS.md`](../AGENTS.md).
  Its `better-design-system` and `setup-design-system` are given only to magazine readers and are not in the public repo (checked 2026-12-15).
- [jakubkrehel/outtrue](https://github.com/jakubkrehel/outtrue) (MIT, read at `e3e630c`, version 1.1.0, 2026-12-15) is a lint package, not a text: it is installed from npm, so it has no copy here and is not in `upstreams.json`.
  [`packages.json`](packages.json) keeps the version reviewed, and the `watch-packages` workflow opens an issue when a newer one is out.
  When to use it and with which rules is in [`enforce`](../workflows/enforce.md).
- `gabrielobholz/corner-smoothing-skill` was deleted upstream (404 on 2026-12-15), so `skills/corner-smoothing/` is frozen at `2d61145` and left `upstreams.json`; the author's new [`gabrielobholz/skills`](https://github.com/gabrielobholz/skills) has no skills and no license yet, and when the skill appears there it goes back into `upstreams.json` with its new path.
- Manan Tank's post (`2122007666835009733`) is no longer available (404 on 2026-12-07) and had no copy; the rule survives in [`ai-interfaces`](../guidelines/ai-interfaces.md).
- The preferences in [`user-preferences`](../guidelines/user-preferences.md) come from the sessions of 2026-12-01 to 2026-12-04; the chat history of the previous PC is not on this machine.

## Pending

- **Tips by Gabriel ([`gabriell_lab`](https://x.com/search?q=from%3Agabriell_lab%20tip)) and Michael Filipiuk ([`MichaelFilipiuk`](https://x.com/search?q=from%3AMichaelFilipiuk%20tip)):** both post many tips, but X search requires login.
  The user will send the post URLs; when they arrive, follow "Record something new" in [`AGENTS.md`](../AGENTS.md).
  26 of Gabriel's posts are already in `x/gabriell_lab/`, and 3 of Michael's in `x/MichaelFilipiuk/`.

## Update

GitHub repos: the `sync-skills` workflow updates them every day from [`upstreams.json`](upstreams.json), which keeps the commit of each copy. By hand: `npm run sync`.

npm packages the playbook recommends: the `watch-packages` workflow compares them every Monday with [`packages.json`](packages.json). By hand: `npm run watch`.

Vercel pages, updated only by hand: all accept `.md` at the end of the URL or the `Accept: text/markdown` header.

X posts: `node references/x/fetch.mjs --frames` downloads only the missing ones; `--refresh` downloads all again.
