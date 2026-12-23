# Mistakes

First time: log it here. Second time: propose a rule plus a check that prevents it.

| Date | What went wrong | Cause | Seen |
|---|---|---|---|
| 2026-12-23 | The smoothness test passed without proving that anything moved | It measured frame times but not the cards. It now also requires movement | 1 |
| 2026-12-23 | Text was cut off: first summaries in small cards, then titles of squashed inner cards | Text was shown without checking that it fits. The first test only looked at summaries. `reach.spec.ts` now visits every card of every content file | 2 |
| 2026-12-23 | A test for jumps failed on CI although nothing jumped | It limited movement per frame without looking at how long the frame took. `links.spec.ts` now does | 1 |
