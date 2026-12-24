# Sources for "Built with Claude"

Claims in [`content/built-with-claude.json`](../content/built-with-claude.json), checked on 2026-12-24 against this repository only. Claude wrote both the cards and this table, so the table is its own report, not an independent check.

## Weaker spots

- **The record is written mostly by Claude.** The decision log, the mistake log and the pull request descriptions are the sources, and no one else's account of the same events is in the repository.
- **Prompts.** The repository keeps one message ProdTheorem typed, word for word. "Asking well" therefore also quotes standing instructions and the topic prompt. That these habits caused the results is a reading, not a measurement.
- **The reviewers.** The record says there were five, each from one field, and not who or what they were.
- **The prompt for new topics.** "Not tried in a fresh chat" comes from pull request 32, whose commits are in this branch through pull request 35. It may stop being true, so the card says "when it was added".
- **Pull request 32** was not merged on its own when this was checked.

## Numbers

Counted on 2026-12-24 at commit `5e6a9c3`, before this topic was added.

| Number | How it was counted |
| --- | --- |
| 20 merged pull requests | `gh pr list --state merged --limit 100 --json number --jq length` |
| 72 commits, merges included | `git rev-list --count HEAD` |
| First commit 23 December 2026 | `git log --reverse --format=%ad --date=short`, first line |
| 119 unit tests | `npm test` (all passed) |
| 92 browser tests | `npx playwright test --list`. They include 5 window sizes for each of 4 topics, so the count grows with every topic |
| 7 rows in the mistake log | `grep -c '^| 2026' docs/MISTAKES.md` |
| 3 times (cut-off text, machine speed) | The "Seen" column of `docs/MISTAKES.md` |
| 56 claims, 49 supported, 7 corrected | First lines of `docs/SOURCES.md`; same in pull request 19 |
| 95% and 20 ms | `BRIEF.md`, "Done when" |
| 99.6% to 100% of frames | `README.md`, "Tests". Not measured again for this topic |
| Five reviewers, four bugs | `docs/DECISIONS.md`, "Four navigation fixes"; pull request 22 |
| 3 gaps not tried by hand | `README.md`, "Tests" |
| 5 habits, 4 decisions, 4 mistakes, 4 files | Cards and file names in this topic |

## Claims

| Card | Claim | Source |
| --- | --- | --- |
| Built with Claude, The project | Who decided and who wrote the code; semantic zoom is older | `README.md`, "Who did what" and "Credit" |
| Who did what | The split of work | `README.md`, "Who did what" |
| Where to read more | What each file holds | `README.md`, `CLAUDE.md` |
| A goal with a pass line | Quote; approved by ProdTheorem | `BRIEF.md`, status line and "Done when" |
| A limit | Quote | `CLAUDE.md`, "Rules" |
| A reason, Room to say "I don't know" | Quotes and why each part is there | `docs/prompts/new-topic.md` |
| Choosing from previews | Quote; another style was built first and never merged | `docs/DECISIONS.md`, "Brackets, with Amber, Infrared and Bone" |
| Decisions | Newest first, not rewritten, who is named | `docs/DECISIONS.md`, top and entry titles |
| Smooth feel beats features | ProdTheorem's decision; test skipped on the shared test server | `docs/DECISIONS.md`, `tests/e2e/zoom.spec.ts` |
| An engine, not one topic | Recipe needed no engine change and exposed squashed cards | `docs/DECISIONS.md`, "The engine is reusable"; pull request 11 |
| A pinch starts from what you see | Chosen after seeing both | `docs/DECISIONS.md`; pull request 30; `moving-around.spec.ts`, `links.spec.ts` |
| Name a broken file | Decided by Claude, for review | `docs/DECISIONS.md`; `content-errors.spec.ts` |
| Nothing had to move | The test and the fix; found while building | `docs/MISTAKES.md`; pull request 4 |
| Text was cut off | Three cases; the path came from a review; the wider rule | `docs/MISTAKES.md`; `docs/DECISIONS.md`, "What you see"; `CLAUDE.md` |
| Every test started fresh | Found by the review; the new rule | `docs/MISTAKES.md`; pull request 30; `CLAUDE.md` |
| The machine's speed | Three tests; the clock | `docs/MISTAKES.md`; `links.spec.ts` |
| See the test fail first | Failing tests before fixes; broken builds | Pull requests 20 and 22 |
| Five reviewers | Fields, confirmed bugs, claims checked | `docs/DECISIONS.md`; pull requests 22 and 30 |
| Facts before use | Counts, a correction, abstracts only | `docs/SOURCES.md`; pull request 19 |
| Expected answers stay | Quote; the one change described | `CLAUDE.md`; pull request 30 |
| When a mistake becomes a rule | Test instead of rule; rule after one time; no rule after three | `docs/DECISIONS.md`, "Cut-off text gets a test" and "Project rules"; `docs/MISTAKES.md`; `CLAUDE.md` |
| Not tried by hand | The three gaps | `README.md`, "Tests" |
