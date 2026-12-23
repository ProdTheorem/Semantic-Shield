# Mistakes

First time: log it here. Second time: propose a rule plus a check that prevents it.

| Date | What went wrong | Cause | Seen |
|---|---|---|---|
| 2026-12-23 | The smoothness test passed without proving that anything moved | It measured frame times but not the cards. It now also requires movement | 1 |
| 2026-12-23 | Text was cut off: first summaries in small cards, then titles of squashed inner cards | Text was shown without checking that it fits. The first test only looked at summaries. `reach.spec.ts` now visits every card of every content file | 2 |
| 2026-12-23 | The debug overlay test passed on a laptop but failed in CI | It read a count after a fixed wait, while the cards were still moving on a slower machine. It now counts at the moment the overlay is switched off and waits until the cards have arrived | 1 |
