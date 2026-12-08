---
name: dough-design
description: Guide frontend visual design and UX for Connect Your Dots: the Artisan Bakery metaphor (ideas are dough, AI is yeast, finished posts are bread), the warm brand palette and semantic tokens, bread-format visual language (Toast/Croissant/Baguette/Bagel), Little Yeast, and mobile-first accessibility. Use before creating or changing visual UI, styles, illustrations, or component foundations.
---

# Dough Design

## 1. Product identity

- Positioning: a warm, tactile, handcrafted yet modern note tool for Chinese creators.
- Metaphor: user ideas are dough; AI is yeast that helps ideas grow and connect; finished posts are different kinds of bread. The user is always the creator, and AI is not the baker.
- Journey: Collect (capture ideas) → Ferment (connect and expand with AI) → Create (choose a direction and write a Xiaohongshu draft).

## 2. Visual design system

Brand palette:

- Flour Cream `#F8F3E9` (light base)
- Oat Beige `#E9DDC9`
- Wheat `#D7C5A9`
- Caramel `#C99B70`
- Roasted Brown `#805638`
- Espresso `#49372A`

Semantic palette:

- Success `#71836A`
- Warning `#C18B4D`
- Error `#B76555`
- Muted `#9B8D7D`

Target color balance: about 70% light base, 20% brown/caramel, 10% accents.

Typography: use an editorial serif for selected display headings and a readable sans-serif for body and controls; always keep Chinese font fallbacks. Do not claim a web font is loaded unless it is actually bundled.

Tokens: define semantic CSS variables once in `:root` (color, text, border, action, focus, feedback, shadow, spacing, radius, typography) and consume those tokens in global styles instead of scattering raw hex values.

## 3. Illustration and visual storytelling

- Style: handcrafted, warm, and consistent; rich illustrations rather than merely decorative icons.
- Bread-format visual language:
  - Toast: casual everyday sharing.
  - Croissant: nuanced stories and emotions.
  - Baguette: opinions and deeper commentary.
  - Bagel: lists, guides, and practical experience.
- Little Yeast: a small recurring character for guidance, celebration, and growth moments; use sparingly.
- Avoid: excessive bread emoji, generic AI-generated decoration, and visuals that bury content.

## 4. UX and accessibility

- Mobile-first, single-column, max width around 720px, and safe-area aware.
- Define empty, loading, error, success, and disabled states for every flow.
- Keep touch targets at least about 44px; maintain readable contrast; provide clear focus-visible; support `prefers-reduced-motion`.
- Keep long Chinese text wrappable and readable.

## 5. Implementation and review

- Inspect the actual component and `styles.css` before editing; preserve existing functionality and teammates' uncommitted work.
- Change incrementally: tokens first, then component foundations, then individual components.
- Do not modify `App.tsx`, `StyleLibrary.tsx`, `aiClient.ts`, `services/ai-relay/`, or `packages/contracts/` without explicit coordination.
- Preserve the existing `.sample-selection` CSS rules exactly.
- Verify with build, typecheck, and tests when feasible, and by inspecting rendered output when possible. Distinguish verified results from assumptions; never claim visual verification from source inspection alone.
