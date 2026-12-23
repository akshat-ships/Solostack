---
name: stackivo-design
description: Stackivo's design system. Use whenever building, restyling or reviewing any UI in this repo, including pages, components, colours, typography, spacing, motion, dark mode and adapted outside components.
---

# Stackivo design

`design-system/MASTER.md` is the only authority. `DESIGN.md` is the short
version. Files named `MASTER.v*.md` are archived.

1. Read both files before writing markup.
2. Reuse `src/components/ui/`, the `figure` class for money and
   `src/features/crew/` for characters.
3. Name roles (`bg-card`, `text-crew-collectant-ink`), never palette colours or hex.
4. Run `npm run verify:design` and check light, dark, 390px and 320px.
