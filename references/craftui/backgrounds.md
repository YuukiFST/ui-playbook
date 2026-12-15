# Animated Backgrounds for React: WebGL Shaders

shadcn/ui animated backgrounds for your website: silk waves, light beams, water caustics, mesh gradients and more. Copy the React and Tailwind code.

> For the complete documentation index, see [llms.txt](/llms.txt). Markdown variants are available for the docs, explore, pricing and about pages: append `.md` to the URL or send an `Accept: text/markdown` header (the home page answers the header too). An agent skill is available at [/.well-known/agent-skills/site-skill.md](/.well-known/agent-skills/site-skill.md).



An animated background is the moving picture behind a hero, a pricing table or a sign-in card. These are background animations for your website that you install as code, not as a video: each is a React component for shadcn/ui and Tailwind CSS that draws on one WebGL canvas, with no three.js and no other library. You give it a size, put your content inside, and it fills the box behind it. Every one follows your theme, stops drawing when it is off screen, and holds still when someone has asked for reduced motion. Each also ships with a `DESIGN.md` that lists every value in it and what breaks if you change it.

## The backgrounds

<CategoryHub path="/docs/backgrounds" />

## How to choose a background

| Where it goes              | Background                                               | Use it when                                                                                                               |
| -------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Behind a hero headline     | [Silk waves](/docs/backgrounds/silk-waves)               | you want colour across the whole hero, calm enough for text.                                                              |
| Behind a hero headline     | [Plume](/docs/backgrounds/plume)                         | one cluster of light should sit behind a prompt box or a headline.                                                        |
| Behind a hero headline     | [Beams](/docs/backgrounds/beams)                         | a dark hero needs one bold shape in the middle.                                                                           |
| Behind a hero headline     | [Fan](/docs/backgrounds/fan)                             | the light should open upward from the bottom, like a launch.                                                              |
| Behind a hero headline     | [Chevrons](/docs/backgrounds/chevrons)                   | the page is about growth, speed or progress.                                                                              |
| Behind a hero headline     | [Folds](/docs/backgrounds/folds)                         | you want bands of light that move like cloth.                                                                             |
| Behind a hero headline     | [Caustics](/docs/backgrounds/caustics)                   | the whole section should feel like light through water.                                                                   |
| Behind a hero headline     | [Horizon](/docs/backgrounds/horizon)                     | the headline sits high and the bottom of the hero needs a glow.                                                           |
| Behind a hero headline     | [Spotlight](/docs/backgrounds/spotlight)                 | a headline or a product shot should look lit from above.                                                                  |
| Behind a hero headline     | [Ellipse blur](/docs/backgrounds/ellipse-blur)           | a product sits low in the hero and needs a soft ring of colour round it.                                                  |
| Behind a card              | [Halo](/docs/backgrounds/halo)                           | a sign-in or pricing card needs light round it, not behind it.                                                            |
| Behind a card              | [Arcs](/docs/backgrounds/arcs)                           | a card or an icon sits in the middle of the section.                                                                      |
| Behind a card              | [Mesh gradient](/docs/backgrounds/mesh-gradient)         | the card is solid and the page behind it should be all colour.                                                            |
| Behind a card              | [Orbs](/docs/backgrounds/orbs)                           | you want soft colour that leaves some of the page showing.                                                                |
| Inside a card or a button  | [Grain gradient](/docs/backgrounds/grain-gradient)       | the top of a plan or a button should stand out.                                                                           |
| Inside a card or a button  | [Dither gradient](/docs/backgrounds/dither-gradient)     | a card top should take the brand colour as crisp squares, not a blur.                                                     |
| Inside a card or a button  | [Halftone](/docs/backgrounds/halftone)                   | a feature card needs a picture and you have no illustration.                                                              |
| Inside a card or a button  | [Smoke](/docs/backgrounds/smoke)                         | a card should fill with colour, and smoke, when pointed at.                                                               |
| Pricing and quiet sections | [Guilloché](/docs/backgrounds/guilloche)                 | the section needs texture, not colour.                                                                                    |
| Pricing and quiet sections | [Pin screen](/docs/backgrounds/pin-screen)               | a quiet dot grid should answer the pointer.                                                                               |
| Sections that invite play  | [Iron filings](/docs/backgrounds/iron-filings)           | the pointer should feel like a magnet over the page.                                                                      |
| Sections that invite play  | [Metaballs](/docs/backgrounds/metaballs)                 | bold blobs of colour suit the brand, and one follows the pointer.                                                         |
| Sections that invite play  | [Chladni sand](/docs/backgrounds/chladni-sand)           | you want a pattern that forms, rests and reforms.                                                                         |
| Footers and CTA bands      | [Strata](/docs/backgrounds/strata)                       | the bottom of the page needs layered hills of colour.                                                                     |
| Footers and CTA bands      | [Pillars](/docs/backgrounds/pillars)                     | light should rise from the bottom edge under a button.                                                                    |
| Footers and CTA bands      | [Particle wave](/docs/backgrounds/particle-wave)         | a sea of dots in 3D should roll under the headline or the button.                                                         |
| Footers and CTA bands      | [Gravity well](/docs/backgrounds/gravity-well)           | a 3D sheet of dots should bend under orbiting masses and the cursor.                                                      |
| Behind a hero headline     | [Spiral](/docs/backgrounds/spiral)                       | the hero needs one centrepiece: a galaxy of dots, turning.                                                                |
| Beside the copy            | [Strange attractor](/docs/backgrounds/strange-attractor) | a hero or feature section needs a picture with real maths in it.                                                          |
| Behind a hero headline     | [Particle form](/docs/backgrounds/particle-form)         | the headline should sit inside the visual: a hollow shell of dots.                                                        |
| Behind a hero headline     | [Murmuration](/docs/backgrounds/murmuration)             | the sky of the hero should hold a living flock that parts round the cursor.                                               |
| Behind a hero headline     | [Dither image](/docs/backgrounds/dither-image)           | you have a photograph and want it in the brand colour as crisp squares.                                                   |
| Footers and CTA bands      | [Pixel grid](/docs/backgrounds/pixel-grid)               | the headline should sit in an empty middle with a quiet grid of squares either side.                                      |
| Behind a hero headline     | [Grid](/docs/backgrounds/grid)                           | a hero or feature section needs a quiet line grid with light running along it, and the headline clear in the middle.      |
| Footers and CTA bands      | [Perspective grid](/docs/backgrounds/perspective-grid)   | the headline sits above a horizon and a calm grid floor should run toward it.                                             |
| Sections that invite play  | [Warp grid](/docs/backgrounds/warp-grid)                 | the lines of a quiet grid should bend round the cursor like a lens, with the headline clear in the middle.                |
| Pricing and quiet sections | [Graph paper](/docs/backgrounds/graph-paper)             | cards, code or a docs page should sit on measured paper, with rulers and a crosshair.                                     |
| Behind a hero headline     | [Isometric grid](/docs/backgrounds/isometric-grid)       | the product has an isometric or 3D look and the hero needs a lattice of cube faces, the headline clear in the middle.     |
| Behind a hero headline     | [Hex grid](/docs/backgrounds/hex-grid)                   | an AI, security or science hero needs a quiet honeycomb that lights in slow waves, with the headline clear in the middle. |
| Footers and CTA bands      | [Glass blobs](/docs/backgrounds/glass-blobs)             | you want one rich, physical picture behind a headline and a button.                                                       |
| Behind a hero headline     | [Aurora](/docs/backgrounds/aurora)                       | the top of the hero should hold the northern lights and the headline sits low.                                            |
| Behind a hero headline     | [Petals](/docs/backgrounds/petals)                       | the headline sits high and a flower of light should open below it.                                                        |
| Behind a hero headline     | [Ink](/docs/backgrounds/ink)                             | the page is light and wants real ink: sheets that roll and deepen.                                                        |
| Behind a hero headline     | [Whirl](/docs/backgrounds/whirl)                         | the headline sits to one side and the other should pull the eye to a point.                                               |
| Behind a hero headline     | [Ribbon](/docs/backgrounds/ribbon)                       | you want one object, not a wash: a two-coloured ribbon that twists and loops.                                             |

## Performance and accessibility

Each background is one WebGL canvas with no library behind it. It draws only while it is on screen, in a visible tab, and never more than 2 device pixels per CSS pixel. Dither gradient, Pixel grid, Grid, Graph paper and Dither image are the exceptions: they draw every device pixel, so their squares and lines stay exact. Dither image is also the only one that loads a picture: yours. Iron filings, Pin screen and Chladni sand stop drawing altogether when nothing is moving. Your content is ordinary HTML, rendered on the server, so it is there before the canvas has drawn anything and is read and focused as usual.

The canvas is hidden from screen readers and takes no pointer or keyboard input, so links and buttons over it work. With reduced motion a background draws one still frame. Without WebGL it shows a still picture in CSS instead. One thing is left to you: light passes behind your text, so check its contrast, or put small text on a solid card. Each page says where its background is brightest.

## Get the code

The previews and these docs are free. Pin screen, Grain gradient, Mesh gradient, Orbs, Spotlight, Dither gradient and Halftone are free to install; the rest come with a [paid plan](/pricing). Open a background's page and press Code: it has the source and its install command.

<CategoryHub as="links" path="/docs/backgrounds" />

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
