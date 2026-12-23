# Decisions

Newest first. Each entry says what was decided and why. Do not rewrite old entries; add a new one that replaces them.

## 2026-12-23 · How the debug overlay works
- **One canvas, only in the page while it is on.** While it is off, a frame costs one check.
- **The engine calls it after drawing the cards**, so it never runs a frame behind them. It only reads state.
- **The switching heights come from `detail.ts`**, the same place the engine gets them, so the overlay cannot show something else than what happens.
- **"Share" is a card's part of the height it divides with the cards beside it**, so those always add up to 100%. It is not the share in the content file.

## 2026-12-23 · Brackets, with Amber, Infrared and Bone (Oscar)
Oscar's words: "bracket, and amber, infrared, and bone, keep amber as the main". Oscar chose from `design/looks.html`. Hairline was picked first the same day and built, but never merged; this replaces it.
Brackets has no boxes, only corner marks that open up on the focused card. The palette is switched next to the topic picker, and the choice is remembered in the browser.
The engine nests deeper than the preview, so some things were adapted:
- **Inner cards** share the focused card's fill and get small corner marks. This follows the focus instead of a fixed depth, so every level looks the same.
- **Titles** are uppercase at every level, because an inner card grows into a focused one and its lettering should not change on the way.
- **The share bar** runs along the top edge, between the corner marks. The topic card has none, because it is always 100%.

## 2026-12-23 · The engine is reusable (criterion 4)
The recipe loaded as one content file, and every card could be reached without engine changes. It exposed one general bug, squashed inner cards, which also affected One second in small windows and was fixed separately.
Oscar was told about this and was happy for it to simply be fixed.

## 2026-12-23 · Cut-off text gets a test, not a rule (Oscar)
It happened twice, so a rule was proposed. The automatic test in `reach.spec.ts` is enough, and `CLAUDE.md` stays short.

## 2026-12-23 · Faster feel (Oscar)
After trying it on a real trackpad, Oscar asked for more speed. 22 was a bit too fast, so speed went from 14 to 18, pinch from 1 to 1.2, and settling starts after 115 ms instead of 140 ms.

## 2026-12-23 · How the first zoom works
- **Motion:** a critically damped spring instead of plain exponential smoothing. It also remembers its speed, so reversing a zoom bends the movement instead of breaking it.
- **Detail:** chosen in code instead of with CSS container queries, because container queries cannot do hysteresis (the slack that prevents flicker).
- **Navigation:** a fifth part that knows where you are heading, separate from how you get there.

## 2026-12-23 · Look, input, name and repository (Oscar)
- Look: Instrument, with several colour palettes to choose from in the app.
- Input: pinch, with a gentle pull towards the nearest card and a settle on release.
- Name: Semantic-Shield. Repository: private now, public later.

## 2026-12-23 · Stack and structure (approved by Oscar)
- **Stack:** TypeScript, Vite and plain HTML/CSS, tested with Vitest and Playwright. The browser already handles text and container queries, and no UI framework sits between us and the motion.
- **Four parts:** content, layout, motion, view. Each can change without breaking the others.
- **First layout:** a list where the focused card grows. It is the simplest layout that shows the feel.

## 2026-12-23 · Smooth feel is the main goal (Oscar)
Beating a collapsible outline is no longer a requirement. The project is judged on how the zoom feels.

## 2026-12-23 · Build an engine, not one topic (Oscar)
Content is loaded from a file, so a heartbeat, a recipe or a game can use the same zoom.
Limit: two small examples first, and no feature without an example that needs it.
Replaces two earlier ideas: reading an AI answer as it streams, and watching an AI agent work.

## 2026-12-23 · No constant AI generation (Oscar raised it)
Generating while someone zooms is slow, costly and open to abuse. Content is prepared in advance. AI may write content files later.

## 2026-12-23 · Mistakes become rules after the second time (Oscar)
Too many rules cost tokens and may be followed less well. Rules are reviewed at the end of each phase.

## Credit and earlier work
- Inspired by "Continuous UI for AI" by Chuanqi Sun (MIT): https://github.com/chuanqisun/code/tree/HEAD/continuous-ui
- Semantic zoom dates back to Pad (1993). Sensecape (2023) applied it to AI text: https://arxiv.org/html/2305.11483v2
- tldraw picks a text level from its size on screen: https://tldraw.dev/examples/zoom-into-moby-dick
- We do not claim to have invented semantic zoom.
