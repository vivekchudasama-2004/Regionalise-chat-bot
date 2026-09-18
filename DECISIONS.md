# DECISIONS.md — Health-Assistance UI direction

> ui-design-toolkit planning gate. Logged before scaffold; verified at build gate.

## UI direction (production-level polish, fully responsive)

**System:** Material 3 Expressive, quiet UI + **one** bold moment per screen.
Mobile-first 375px, no AI-generic look.

### Inspirations (2, with what is borrowed + why it fits)

1. **minimal.gallery** — quiet whitespace + type-led hierarchy.
   Borrowed: flat paper surfaces (no glass), hierarchy carried by size/weight/spacing,
   generous whitespace, restrained elevation (0–2).
   Fits: health assistant = trust; calm beats decoration.
2. **mobbin** (mobile Health flows) — glanceable health surfaces.
   Borrowed: large touch targets (44px min), high-contrast readings, container shapes
   (cards lg/xl, controls md/full), shallow elevation so data stays scannable.
   Fits: 375px-first, clinical readability.
3. **Awwwards SOTD (e.g. Cerebrium, L.I.S.A.)** — layout logic, not style.
   Borrowed: asymmetric hero grid (not centered card), one large display headline with
   tight tracking, single accent moment, dense data tables with strong row rhythm.
   Fits: gives the "production-level polish" without template slop.

### Component lib + primitives
- Base: hand-rolled **M3 primitives** in `src/components/ui/m3/` (Button, Card, Input,
  IconButton, Badge, Sheet) — no new dependency (zero-install constraint).
- Excluded to protect motion budget: React Bits, Fancy Components, Motion Primitives,
  Cursify, shadcn (adds deps + default template look), Lottie.
- Kept: `NumberFlow`-style count-up (existing `components/ui/NumberFlow.tsx`) for stats.

### Fonts (max 2 families)
- Body: **Inter** (already licensed via next/font/google) — 400/500/600/700.
- Display: **Geist** (already loaded) — 700, tight tracking, hero only (the bold moment).
- Mono: Geist Mono — captions/metrics only.
- 375px scale: display 34px, headline 24px, title 18px, body 15px, label 13px, caption 11px.

### Palette (60-30-10, semantic tokens only)
- 60 paper `#FCFCF9` / ink `#0F172A`
- 30 slate surfaces + teal primary-ink `#0B6B61` (6.21:1, text-safe)
- 10 violet `#6750A4` — **one** bold moment per screen
- Contrast proof in `tokens.css` header (all ≥ 4.5:1; brand teal #0E9384 is 3.70 → graphics only)

### Motion (budget: open/confirm/expand only)
- Curve: `cubic-bezier(0.2, 0, 0, 1)` (M3 standard) + emphasized `cubic-bezier(0.05, 0.7, 0.1, 1)`
- Durations: 150 / 200 / 300 ms. No loops, no scroll-reveal, no marquee.
- `prefers-reduced-motion` → static (already handled in tokens.css + fx.css).
- Lenis: not added (no installs); native scroll + `scroll-behavior: smooth` under media query.

## Build-time gate evidence (to attach at close-out)
- [ ] token lint empty (`grep hex` outside tokens.css)
- [ ] 375px + 1280px screenshots, happy/empty/error
- [ ] motion audit (only open/confirm/expand animate)
- [ ] contrast numbers from tokens.css
- [ ] CLS 0, focus ring visible, Tab reaches primary action

## Architecture decisions (CTO sign-off, e2e Step 2)
- Deploy: **Render** backend (render.yaml, 512MB, 1 worker, NIM embeddings, no torch) +
  **Vercel** frontend (root `apps/web`). Local == prod topology via `infra/docker-compose.yml`.
- Stack: Next 16 App Router (server components first) + FastAPI + Chroma + Neon + Appwrite.
- Free-stack: NVIDIA NIM + OpenRouter `:free` only. No paid APIs.
- Persistence: Chroma 49M index → persistent disk / S3 snapshot (not in-memory).
- `uv` for Python (host has no pip), `npm ci` for web. No new npm/pip installs this pass.
