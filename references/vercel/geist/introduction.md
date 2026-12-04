# Geist Design System

Vercel's design system for building consistent web experiences. Geist provides the colors, typography, materials, layout, and React components behind Vercel's products. Components are published as `@vercel/geistcn`; icons, logos, and pixel icons as `@vercel/geistcn-assets`.

---

## Foundations

- **Colors** — A high contrast, accessible color system. See `/geist/colors`.
- **Typography** — Typeset with Geist Sans and Geist Mono. See `/geist/typography`.
- **Materials** — Presets for radii, fills, strokes, and shadows. See `/geist/materials`.
- **Grid** — A core part of the Vercel aesthetic. See `/geist/grid`.

---

## Assets

Official Vercel logotype, with transparent backgrounds:

- For light backgrounds: [Black SVG](https://vercel.com/geist/brands/assets/vercel-logotype-black.svg) · [Black PNG](https://vercel.com/geist/brands/assets/vercel-logotype-black.png).
- For dark backgrounds: [White SVG](https://vercel.com/geist/brands/assets/vercel-logotype-white.svg) · [White PNG](https://vercel.com/geist/brands/assets/vercel-logotype-white.png).

Fetch these URLs directly to save individual files. Prefer SVG for websites and scalable artwork; use PNG when an application requires a raster image. See the [complete brand asset catalog and usage requirements](https://vercel.com/geist/brands.md) for symbols, product logos, dimensions, and permitted use.

- **Icons** — An icon set tailored for developer tools. See `/geist/icons`.
- **Typeface** — Geist Sans, Geist Serif, Geist Mono, and Geist Pixel. See `/font`.

---

## Components

Building blocks for React applications, available via `@vercel/geistcn`. Import from the barrel module:

```tsx
import { Button, Modal, Toggle } from '@vercel/geistcn/components';
import { IconPencilEdit } from '@vercel/geistcn-assets/icons';
```

Browse individual components under `/geist/<component>` (for example `/geist/button`).

---

## Markdown for agents

Every docs page is available as Markdown: append `.md` to any URL (for example `/geist/colors.md`), or send an `Accept: text/markdown` header. For official Vercel-authored artifacts outside product UI and docs, such as reports, proposals, calculators, marketing pages, slide decks, and social cards, use the provider-neutral designer skill at `/design.md`.
