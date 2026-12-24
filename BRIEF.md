# Brief: Semantic-Shield, a semantic zoom engine

Status: approved by ProdTheorem · 2026-12-23

## In one sentence
A zoomable interface that feels continuous: you glide from a whole topic down to its details, and space decides what you see.

## Problem
Moving between overview and detail usually means clicking, loading a new page and losing your place. I want it to feel like one unbroken movement.

## User
Me first, as the builder. Then people viewing my portfolio, who should understand it within 20 seconds without instructions.

## What we are building
- **Engine:** shows cards inside cards. The focused card grows, its neighbours give up exactly that space, and each card shows as much as fits.
- **Content:** a separate file the engine loads. Swapping the file gives a different experience.
- **Example 1:** "One second", about 20 cards, written in advance.
- **Example 2:** a recipe, to prove the engine is reusable.

The smooth feel is the main goal. When it conflicts with a feature, the feel wins.

## How it behaves
- **Input:** pinch towards a card. Scrolling with Ctrl, arrow keys, Enter and Escape do the same job.
- **Gentle pull:** the closer you get to a card, the more the view drifts to centre it. Let go partway and it settles on the nearest clear level. Pinch out to leave.
- **Look:** "Instrument": dark, thin lines, technical lettering, with switchable colour palettes.

## Out of scope for now
AI-generated content, games, a content editor, search, hand gestures, sound, accounts, mobile.

## Done when (pass/fail)
1. **Smooth.** During a scripted zoom through "One second" on my laptop, at least 95% of frames take 20 ms or less.
2. **Continuous.** Reversing or interrupting a zoom halfway carries on from where the cards are. Nothing snaps to a start or end position.
3. **Space decides detail.** A growing card shows title, summary, detail, then its inner cards; shrinking reverses it. Holding still never flickers, and the focused card's title is always visible.
4. **Reusable.** The recipe works by adding a content file, with no change to engine code.

I choose the final speed and softness myself, using sliders and comparing with the reference demo.

### Phase 2: linked cards (approved by ProdTheorem, 2026-12-23)
1. **Smooth.** While following links and returning, at least 95% of frames take 20 ms or less on my laptop.
2. **Continuous.** Turning back or pinching halfway carries on from where the cards are, and returning restores the exact view you left.
3. **Findable.** Every link of the card in focus can be followed by mouse and by keyboard, whether or not its target is in view.
4. **Checked.** A broken link in a content file is reported when loading, naming the card.
5. **Reusable.** Links need only a content file, with no engine change.

### Phase 3: a galaxy of connected cards (approved by ProdTheorem, 2026-12-24)
1. **Smooth.** Moving, zooming, opening cards and going in: at least 95% of frames take 20 ms or less on my laptop, in One second and in this engine's code.
2. **One unbroken zoom.** From the whole galaxy to furthest inside a card is a single continuous zoom towards the pointer, and back out the same way. Interrupting or turning back carries on from where things are.
3. **Readable.** Nothing covers the open card, no title is cut off, and a topic looks the same every time it is opened.
4. **Reachable.** Everything pointing does also works with the keyboard and with a tap.
5. **Any topic.** Every content file gets a galaxy with no change to the engine.

## Stop or change direction if
- After two focused attempts, I still would not choose to show the zoom to someone.
- The recipe needs the engine to be rewritten. Then it is one demo, not an engine.

## What I will be able to explain
- How motion stays smooth when it is interrupted (exponential smoothing).
- How a fixed amount of space is shared between cards.
- How thresholds avoid flicker (hysteresis).
- Why the engine and the content are separate.

## Limits
More than 10 hours a week. No deadline. $0; ask before any spending. No secrets or private data in content or logs.

Background, credit and past choices: docs/DECISIONS.md
