# Mistakes

First time: log it here. Second time: propose a rule plus a check that prevents it.

| Date | What went wrong | Cause | Seen |
|---|---|---|---|
| 2026-12-23 | The smoothness test passed without proving that anything moved | It measured frame times but not the cards. It now also requires movement | 1 |
| 2026-12-23 | Text was cut off: first summaries in small cards, then titles of squashed inner cards | Text was shown without checking that it fits. The first test only looked at summaries. `reach.spec.ts` now visits every card of every content file. Third time: the path at the top cut off the card you were in, and `reach.spec.ts` only looked inside cards. Proposed rule: every place that shows a name from a content file is tested with a name of full length (`what-you-see.spec.ts` does it for the path) | 3 |
| 2026-12-23 | The debug overlay test passed on a laptop but failed in CI | It read a count after a fixed wait, while the cards were still moving on a slower machine. It now counts at the moment the overlay is switched off and waits until the cards have arrived | 1 |
| 2026-12-23 | A test for jumps failed on a slow CI machine although nothing jumped, and its first fix would have missed real jumps | It measured movement per frame on a machine whose frames vary, and was not tried against a real jump. `links.spec.ts` now controls the clock and was tried against broken builds | 1 |
| 2026-12-23 | Slow scrolling, leaving with a mouse and short windows were broken while every test passed | The tests used fast pinches, the keyboard and tall windows only. `way-out.spec.ts` and two smaller windows in `reach.spec.ts` now cover them | 1 |
| 2026-12-23 | A pinch opened a card visited earlier, and the arrow keys stopped after Feel, while every test passed | The tests always started fresh: one visit, one control. `moving-around.spec.ts` now visits a card first and uses each control before the keys | 1 |
| 2026-12-23 | The test for a pinch during a journey passed on a laptop but failed in CI | It pinched "right after" a click in real time, and on a slow machine the cards had already come most of the way. It now controls the clock. Third test that depended on the speed of the machine | 3 |
| 2026-12-24 | Two cards named a source that does not say what the card says | The short sources were filled in afterwards from the first name in the log, without opening the page. A fact-checking reviewer found it. Sources are now checked per card | 1 |
| 2026-12-24 | Escape sometimes left the panel open after it was closed and opened again, and sliders failed when the browser kept nothing | A late `close` event took the focus from the reopened panel, and two storage writes had no guard. The tests paused between steps and always had storage. `own-topic.spec.ts` now opens again in the same step, and blocks the storage | 1 |
