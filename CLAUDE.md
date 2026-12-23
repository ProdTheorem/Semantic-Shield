# Semantic-Shield: a semantic zoom engine
Goal and pass/fail criteria: BRIEF.md. Why things are the way they are: docs/DECISIONS.md.

## Commands
- `npm run dev` start · `npm test` unit tests · `npm run e2e` browser tests · `npm run check` lint and types

## Where things live
- `src/content/` loads and checks content files · `content/` the examples
- `src/layout/` shares space between cards; never reads their text
- `src/motion/` smooths movement; knows nothing about cards
- `src/navigation/` knows where you are heading: depth and focus · `src/main.ts` connects the parts
- `src/input/` turns Safari's pinch into the events other browsers send
- `src/view/` draws to the page

## Rules
- Smooth feel beats features.
- One issue, one branch, one PR per change. Run tests and `npm run check` before calling it done; show real results, including failures.
- Never change acceptance criteria or expected answers to make something pass.
- No new dependency, framework, agent or tool until a measured failure shows we need it.
- Ask before spending money, deploying, deleting data, or touching secrets or visibility.
- Do not copy code from the reference demo. If we ever must, keep its MIT notice and record it.

## Working with ProdTheorem
- ProdTheorem makes the key design decisions: ask with clickable options and a recommendation, never a numbered list in chat.
- Keep replies short, say when you disagree, and ask when something is unclear.
- Explain the concept behind each big decision and introduce the proper term for it.
- Use subagents only for independent work such as research or review, on the cheapest model that can do it.

## Learning from mistakes
- Log a first mistake in docs/MISTAKES.md. If it happens twice, propose a rule plus a check that prevents it.
- At the end of each phase, review these rules and suggest which to delete.
- At the end of each phase, have reviewers from different fields look at the project. Check every claim before showing it to ProdTheorem.
