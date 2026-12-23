# Mistakes

First time: log it here. Second time: propose a rule plus a check that prevents it.

| Date | What went wrong | Cause | Seen |
|---|---|---|---|
| 2026-12-23 | The smoothness test passed without proving that anything moved | It measured frame times but not the cards. It now also requires movement | 1 |
| 2026-12-23 | Summaries were cut in half in small cards | The flicker protection kept text below the height it needs. A test now looks for cut-off text | 1 |
