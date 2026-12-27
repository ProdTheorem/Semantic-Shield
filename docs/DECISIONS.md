# Decisions

Newest first. Each entry says what was decided and why. Do not rewrite old entries; add a new one that replaces them.

## 2026-12-27 · Find a title by typing (ProdTheorem, after the review)
- **Typing a letter anywhere opens a field with the titles that match.** "Start with a movie or a book you love" failed at its first step for someone who had one in mind. A magnifying glass in the header does the same, for the mouse and for phones. This is called **type-ahead**.
- **A title that is missing is said to be missing,** with how many there are. Nobody should have to wonder whether the app is broken.
- **Words in the summary count too, after the titles,** because that is where the author of a book is named.
- **In the galaxy the found card opens in its place,** with the cards it is linked to, and stays open until the pointer comes to another. From inside a card you travel to it, and Escape returns.
- **The D key no longer switches Debug,** because it is a letter now, and "walden" ended in the debug overlay. The button in the header is left.
- **`BRIEF.md` still lists search as out of scope.** Only ProdTheorem changes that file.

## 2026-12-27 · Your place is in the web address (ProdTheorem, after the review)
An address names the topic and the card, such as `?topic=movies-and-books#interstellar`. This is called **deep linking**. Built on 2026-12-24 on a branch of its own, before the galaxy, and now fitted to it.
- **Names, not positions.** A card is named by its `key`, or else its title without accents and symbols. A second card with the same name in the same list gets a number.
- **An old address goes as far as it can.** A name that is not found is skipped, and you end in the closest card around it.
- **`~` before the last name** means "in focus, seen from the list around it". The galaxy never has one.
- **Going into a card from the galaxy and following a link are written at once,** so Back also turns you around on the way. Everything else is written when the cards are at rest, and pointing or pinching never changes the address before that.
- **Following a link and entering or leaving a level add a history entry.** The arrow keys in a list only replace the current one.
- **Going back the way you came uses the entry that is already there,** so Escape and Back agree, and going in and out of twenty cards adds one entry, not forty.
- **Each entry remembers where Escape returns to,** so that also works after Back, Forward or a reload.
- **The list is in the address too (`&view=list`),** but switching the view is no place to go back to: Back keeps the view you are using.
- **Nothing else goes in it.** Colours and feel stay in the browser, and anything unknown in an address is dropped.

## 2026-12-27 · Linked cards lie closer together (ProdTheorem, after the review)
- **The galaxy tries every trade of places for up to 28 cards.** The limit on its work was set when 16 was the most, so Movies and books stopped after a tenth of the way. The average link became 40% shorter.
- **It costs about 0.15 seconds, once, when that topic opens** on the laptop this was built on, up from 0.05. Only linked pairs are added up now, which took a third off. Topics with up to 16 cards look the same as before. The other way was to work places out beforehand and save them, which would not help a topic of your own.

## 2026-12-27 · Cards open under a moving pointer (ProdTheorem, after the review)
- **A card opens once the pointer has been on it for 90 ms, moving slowly or not at all.** Before, every movement started the wait anew, so browsing felt dead until you held still. A fast sweep still opens nothing. This is called **hover intent**.
- **Between two cards the wait to close does start anew with every movement,** so that linked cards do not slide away while you are on your way to one.
- **A linked card opens where it has stepped aside to,** and not where it lies at rest. It used to slide out from under the pointer.

## 2026-12-27 · Linked cards say why (ProdTheorem, after a review by twelve agents)
- **A half-open card shows the reason for its link instead of its summary.** Eight of the twelve asked for this: the reasons are what makes someone want the book, and they only showed after going in. A link without a reason still shows the summary.
- **Every card keeps one half-open size,** with room for its longest reason, so nothing jumps when you move from one card to another that shares a partner.

## 2026-12-26 · The inside of a movie shows where to go next (ProdTheorem)
- **A small constellation:** the movie in the middle, its books around it, each with its reason and its line. The inside was almost empty and the names stood in a queue outside it. It grows with the card, so it opens up as you zoom in. Where it does not fit, as on a phone or in a low window, the names stay where they were.
- **A book has a colour of its own,** one for each palette, against the colour of the movies. Everything else about a book follows from that one value. The icon and the spine say the same, so colour is never the only sign.

## 2026-12-25 · Movies and books opens first (ProdTheorem)
It is the topic people can use right away, starting from something they already like. One second and this engine's own code stay in the menu.

## 2026-12-25 · The light wakes the book
From a review by a motion designer, who looked at every frame:
- **A linked card opens when the light on its line is halfway there,** not together with the card you point at. So you see where to look, and why. A card close by is reached sooner. With reduced motion everything opens at once.
- **Lines fade over from one card to the next.** Before, all of them went dark for a moment.
- **Books have a spine and movies the holes of a film strip,** so you can tell them apart without reading.
- **Following a link no longer waits in the galaxy** for something nobody could see.

## 2026-12-25 · A galaxy for upright phones
- **Below 600 px the galaxy is laid out anew,** higher than wide and with the cards close together. Shrinking the picture made for a laptop left titles of about 4 px.
- **One card opens at a time there.** Its linked cards only light up, because half-open cards covered each other.
- **In a topic without inner cards,** the names of linked cards lie in the empty lower part of the card, instead of taking room below the galaxy.

## 2026-12-25 · Movies and books (ProdTheorem)
- **A galaxy where a movie leads to a book and back,** so a reader finds a movie and a cinephile a book. This is a **recommendation graph**. The movies come from ProdTheorem's own favourites. Movies and books are equal cards, 12 and 16 of them.
- **Three sorts of link:** "Same story", "In the movie" (the book is read, named or quoted there) and "Same feeling". The first two are facts with a source, the third is our own judgement, and each has its own line: whole, dashed, dotted.
- **"Same story" and not "Based on",** because a name is read from both ends, and a novel is not based on its movie.
- **Every link leads both ways,** as ProdTheorem asked: a book has to lead to movies as easily as a movie to books. So most books got a second or third movie, with a reason written for its reader.
- **Any topic can have two or three sorts,** named on the top card in `linkSorts`. The engine only knows their order, never what they mean.
- **The galaxy is as high as the window, the list as high as its rows.** They shared one height, so 28 rows pushed the galaxy out of the window.

## 2026-12-25 · The General and Swedish pancakes are gone (ProdTheorem)
- **Two topics are left:** One second, and this engine's own code. One obscure film made nobody curious, and a recipe has little to connect. ProdTheorem had expected films linked to each other.
- **What this teaches:** a galaxy needs a subject where the links are the interesting part, and names people already know.
- **The two files live on in `tests/topics/`,** as practice material for the browser tests. One is four levels deep, the other has reasons on its links. They are only in the build the tests use.

## 2026-12-25 · The Timeline is gone again (ProdTheorem)
- **Two views: Galaxy and List.** After trying it, ProdTheorem did not want the cards on one straight axis. The view, its button, and the fields `timeline` and `time` are removed. This replaces the entry about the Timeline and "Three views" below.
- **Old addresses with `?view=timeline` open the galaxy.** A topic of your own that still has the two fields gets a message naming them.
- It can be brought back from the git history, up to PR 56.

## 2026-12-24 · Cards can be compared on dimensions
- A topic names three to six dimensions, and a scored card shows a radar chart with the most similar card dashed over it (smallest distance between scores, the earlier card on a tie).
- Every score says whether it was measured or is our own judgement, and a measured one needs a source. Only this engine's own code is scored so far, because it can be counted.
- A card with inner cards makes room above them only once they can still show their summaries. The room is given a pixel at a time, so nothing jumps.
- Windows narrower than 760 px get no chart, because the text wraps into its place.

## 2026-12-24 · After the review of phase 3 (five reviewers, every claim checked)
- **The galaxy starts with a heading** (ProdTheorem): the topic's title and one-line summary in the corner, gone as soon as you zoom in. A first-time visitor could not tell what the picture was. Opening on the list was the other option.
- **A view button also leads out of a card.** It used to light up while nothing moved.
- **A title beside its mark on the timeline has no frame,** so only what is as wide as it lasts looks like a bar.
- **A card from a line of dots opens beside the line,** so the pointer can slide along the dots.
- **What the list does not show fades instead of becoming a row,** and a card keeps its text all the way in.
- **Card titles are buttons for voice control and screen readers,** but Tab does not stop at them, since the arrow keys lead to every card.
- **"Most similar" only shows when a card is alike:** at most 0.25 apart per dimension on average.
- **The galaxy has a fixed amount of work for shortening links,** counted and not timed, so a topic of 40 linked main cards opens quickly and looks the same everywhere.

## 2026-12-24 · The Timeline (ProdTheorem chose the first two)
- **Bars on one axis** (a **Gantt chart**): a card starts where it begins and is as wide as it lasts. One too short for its title gets a mark of its true length, with the title beside it, or below it on a phone.
- **How long things last goes on a logarithmic scale:** every step is ten times the one before, or a thousand where the window is narrow, and the axis says which. On an even scale, four of the five cards in One second would be too thin to read. There a mark shows how long a card lasts, not when it happens.
- **It is a second set of places for the same far view,** not a view with rules of its own. Opening, pinching and turning back halfway are the galaxy's. Only the arrow keys differ: up and down go line by line, since the rows form a staircase that the galaxy's rule would jump down.
- **Nothing gets a made-up time.** A card without one stands below the axis, under "no time". Inner cards without one line up under their card as hollow dots. Topics with fewer than two timed main cards have no Timeline button.
- **The axis is gone before a card grows into the window,** because from then on the card no longer stands at its time.
- **Names of dots only show where they have room,** and the bar for a part of the whole is hidden, because on an axis it reads as a time.

## 2026-12-24 · How the galaxy is built (the lead session, for ProdTheorem to try)
- **The galaxy is the outermost step of the same zoom,** not a second view with its own camera. It is one more layout that gives every card a box, so links, keys, the path and turning back halfway keep working. ProdTheorem asked for one unbroken zoom.
- **Going in heads for the pointer, going out always ends in the whole galaxy.** What you point at stays under the pointer until its card starts to grow. Then it moves to the middle, because it has to fill the window.
- **Focus and context:** the card you point at opens fully, up to four connected cards open halfway, and the others step aside. They are placed one by one, the open card first, each at the closest free spot. Pushing pairs apart got stuck in a crowd.
- **Arrow keys go to the closest card in their quarter of the plane** (**spatial navigation**). A unit test checks that every card in every topic can be reached this way. Enter goes in, Escape closes. With a finger, the first tap opens and the second goes in.
- **Lines, dot names and the pulse are drawn on one canvas,** because they change on every frame and nobody clicks them.
- **The galaxy is the first screen,** as ProdTheorem decided for once its smoothness was measured: 99.7% of frames within 20 ms, against a target of 95%. The list opens with the switch in the header or `?view=list`, and another topic opens in the view you are using. The older browser tests are about the list, so they now ask for it.
- **Not solved:** on a phone the whole galaxy only fits with very small titles.

## 2026-12-24 · A galaxy of connected cards (ProdTheorem)
Inspired by what ProdTheorem liked in Helios; ideas only, no code. Chosen from a sketch that moves (`design/galaxy.html`) and pictures on the storyboard.
- **Keep the engine, build around it.** The galaxy is a new outer level for one topic at a time. Inside a card, today's cards inside cards stay.
- **From far away: main cards, with the cards inside them as small dots.** Only main cards was thin with five cards, and every card was crowded with twenty.
- **One unbroken zoom,** from the whole galaxy to furthest inside a card, towards the pointer. So the galaxy is a layout like the list is: it gives every card a box, and the same card glides from one box to the next. Two separate screens with a transition between them would have been easier, and would have had a seam.
- **Three views:** Galaxy, List and Timeline, with the same cards moving between them.
- **Pointing opens a card,** its connected cards open halfway, and a pulse runs along the lines. This is **focus and context**: the thing you look at grows, and what surrounds it stays in sight.
- **Dimensions:** a topic may name three to six, and all its scored cards use the same ones, so they can be compared in a radar chart. A score is measured with a source, or marked as our own judgement.
- **Map layout is no longer out of scope** in `BRIEF.md`, since the galaxy is one.
- **Side work that does not fit is closed:** line drawings for One second (PR 39), the guided tour, the hotel mystery, and the topic about how this was built. Their branches are kept. The web address waits until there are views to remember.

## 2026-12-24 · Near and far, and arriving (Claude, ProdTheorem away)
ProdTheorem asked for more visible progress and gave creative freedom, within Instrument and Brackets.
- **The card in focus is nearer, by light and line instead of shadow:** a whole thin frame, light from its upper edge and a ruler along the lower one. The rows at rest have dimmer summaries. This is **visual hierarchy**: what is brightest is read first. The light is faint enough for all text on it to keep a contrast of 4.5:1.
- **Every line is a scale.** The share bar runs along ten marks, and numbers beside the cards show which card in the list you are at.
- **The columns of a list are set together,** as wide as its longest label needs, so rows line up without a fixed table.
- **Movement on arrival is CSS that answers a state,** never a script per frame, and never repeats. The bars run up once their card has room for them, not when a timer says so.
- **Link lines are uncovered from the card outwards** with a clip instead of the usual dash trick, because dashed lines need their dashes. While you travel along a link a small light runs along its line, and runs the other way when you return.
- **From a design review:** the large number follows the text instead of standing at the bottom, and the label at the top fades while it shows, because both say the same. Below it is a screen of faint points. A card with a drawing keeps its number at the bottom. This replaces "at the bottom while there is room" under "What you see must be readable and true".
- **In a tiny chart every bar stands in a slot,** so an empty slot reads as "no number" and not as a glitch.
- **The controls are one strip.** Anything added to the header becomes a cell in it.

## 2026-12-24 · Reading without a mouse, or with large text (Claude, for review)
From the expert review. Three problems were measured first; `accessibility.spec.ts` failed on each before the fix.
- **A screen reader hears the text of a card, not only its name.** Moving on purpose is read out: title, label, summary and detail, and on opening a card what is inside it. A hover is not, and what was just said is left out. This is a **live region**: a hidden text the screen reader reads whenever it changes.
- **Cards you have gone through are hidden from it,** because the open one covers them. The text of closed cards stays available, although it cannot be seen: some screen readers keep the arrow keys for themselves, and then it is the only way to read ahead.
- **Text decides how much room it needs.** The sizes assumed one line of summary and three of detail. The browser now wraps all text once per window width, out of sight, and a card gets the difference. In a normal window that is 0, so nothing changes there.
- **At 720 px and narrower the names of links lie below the cards,** because beside them they covered labels. At 600 px and narrower (300% and 400% zoom) titles wrap, the header takes more lines, and only the page scrolls (**reflow**, WCAG 1.4.10).
- **Low windows are now high enough for measured lines and the source.** At 200% zoom these never appeared. A move with the keys or a click scrolls the page to the card.
- **After going back through the path, the keyboard is on the card you went to.**
- **Not changed:** the D key for Debug (WCAG 2.1.4) is ProdTheorem's to decide. Between 721 and about 1000 px the names still lie over the right edge of the cards, as decided under linked cards, but the title rows end before them, so no label is covered.

## 2026-12-24 · A topic of your own, in the browser (Claude, ProdTheorem away)
A visitor can copy the prompt, ask Claude, paste the answer and zoom through it, without a clone.
- **Pasted text is untrusted input.** It goes through the same checks as our files, is only ever put on the page as text, and is checked again each time it is read back.
- **Limits:** 500 KB, 300 cards, 40 cards inside one card and 8 levels. Our own files have none, because we test those. The numbers were chosen. Tried once near the limit (281 cards, 40 in a list) on a laptop: all of 300 frames took 20 ms or less.
- **The app finds JSON mistakes itself.** Browsers word them differently, and Safari gives no position. So after `JSON.parse` fails, a small reader in `src/content/json.ts` looks for the line and the cause. It never decides whether a file is valid.
- **Nothing is repaired silently.** Text around the JSON is left out, but a mistake inside it is shown and not guessed at.
- **A topic with the same title is replaced,** so an answer can be corrected and pasted again.
- **An own topic opens by loading the page again,** like every other topic, so there is one way in.

## 2026-12-24 · A link can say why (Claude, ProdTheorem away)
A link is a key, or `{ "to", "why" }`. The reason shows under the name, on both cards.
- **One reason per connection,** of up to 60 characters. Two cards that link to each other can each give their own.
- **When the names do not fit, the reasons give way first,** all of a card's at once, then second lines of titles, and last the list scrolls. A reason cut in half would say nothing. What is not on screen stays in the button's name for screen readers, and shows on hover.
- **In very narrow windows the reasons are left out,** because the names lie over the cards there, and the card's own text comes first.

## 2026-12-24 · Richer cards (the lead session, ProdTheorem away)
ProdTheorem chose four things seen in Helios, for every card. How they are built:
- **The tiny chart in a closed card needs no new data.** It compares the inner cards by their `share`, or shows the card's own measured lines. An inner card without a number is a dim mark, so it never looks like zero.
- **Measured lines and the source show only in cards without inner cards.** In the others, the inner cards already are the measured lines.
- **They appear only when there is room for them,** with the same slack against flickering as everything else (hysteresis).
- **Icons come from a short fixed list,** drawn for this project. A new kind needs a topic that uses it.

## 2026-12-23 · A broken content file is left out, and named (Claude, for review)
From the expert review: a misspelled `childern` made cards vanish without a word, and one broken file stopped every topic without being named. This is **fault isolation**: a fault stays in the part where it happened.
- **Unknown fields are mistakes.** The list of fields is in `src/content/fields.ts`, and a new field has to be added there. A close spelling gets a suggestion, found by counting changed letters (**edit distance**), without a dependency.
- **The files are loaded as text** (`?raw`) and parsed by the app. Tried with Vite: when it parses them itself, one trailing comma fails `vite build`, and in `vite dev` the file is refused, so the script that imports it cannot start. As text, both carry on and the app reports the file.
- **So a build now succeeds with a broken file.** The unit test that loads every file in `content/` is what stops one from being merged.
- **The notice is on the page, for everyone,** with a button to close it. There is no way to tell an author from a visitor, and a published build should have no broken files.
- **If the asked-for topic is the broken one,** another is shown and the notice says so. An empty page would need its own screen.

## 2026-12-23 · A film as the third topic: The General (the lead session, ProdTheorem away)
ProdTheorem suggested films or Claude prompts and gave creative freedom. The lead session joined the two: a prompt anyone can use to make a topic ([prompts/new-topic.md](prompts/new-topic.md)), and a film written by following it.
- **Why this film:** Buster Keaton's The General (1926) is in the public domain in the US, and it has people, scenes and costs that link to each other.
- **Its Confederate setting** is stated on the first card, not left for the reader to discover or passed over.

## 2026-12-23 · The code becomes a topic by script (Claude, for ProdTheorem to check)
`npm run code-topic` writes `content/this-engine.json` from `src/`. The exact rules are at the top of `scripts/code-topic-rules.ts`.
- **A list holds at most 7 cards:** the longest ones, and the card around them says how many are not shown. A "more" card was the alternative, but it would be a card that is not in the code.
- **A file with more than 3 imports** links to those it takes the most names from, then the longest.
- **Text is kept beside the script** and wins over doc comments. The script fails on a missing, stale or too long one, so text and code cannot drift apart unnoticed.
- **No test compares the file with the code,** while several people change `src/`. `npm run code-topic -- --check` does it on demand.

## 2026-12-23 · What you see must be readable and true
From the expert review. Chosen by Claude; ProdTheorem can change them.
- **In the path, the cards around you shorten first,** down to a stub that can still be clicked. Only then does the name of the card you are in wrap. It is never cut off.
- **The large number follows the text** in one column. When a card gets too small, its bottom edge cuts the number off. The alternative, fading it out faster, would still let the two cross.
- **The zoom cursor shows only where a click zooms in.**

## 2026-12-23 · A pinch starts from what you see (ProdTheorem)
From the expert review: pinching on one card could open another, and a small pinch just after following a link went all the way out.
- **During a journey a pinch adds to what is on screen,** not to where the journey was heading. A small pinch just after leaving keeps you at the card you came from. The test "pinching during a journey takes over" expected the whole topic; ProdTheorem chose the new outcome after seeing both.
- **Every new pinch goes by the pointer.** It forgets which inner cards an earlier visit left in focus. Within one pinch they are kept, so reversing halfway still carries on where you were.
- **The keys remember.** Enter goes back to the inner card you last had, because the keys have no pointer to go by.
- **A control keeps only the keys it needs,** and gives them all back after a mouse click.

## 2026-12-23 · The cards will be about this engine, as code (ProdTheorem)
Chosen from three mockups on the storyboard. The other two were one page load (suggested by Claude, because time gives real bars) and how the project was built.
- **Files become cards and imports become links.** The numbers come from the code itself, so no outside sources are needed.
- **Every card gets richer,** open and closed, not only the new ones: a tiny chart in closed rows, measured lines in the open card, an icon for its kind, and a source with a count of links in and out.
- **Known problem:** long lists of files do not fit today's layout. This has to be solved in the design.
- **First** the three groups of fixes from the expert review, then the design.

## 2026-12-23 · Project rules after the linked cards phase (ProdTheorem)
- **The list of folders left `CLAUDE.md`,** because the README has the same list.
- **The two rules for the end of a phase became one.**
- **New: "Test each control after the others have been used."** The arrow keys stopped working after Feel had been used, and no test tried that order.

## 2026-12-23 · How the debug overlay works
- **One canvas, only in the page while it is on.** While it is off, a frame costs one check.
- **The engine calls it after drawing the cards**, so it never runs a frame behind them. It only reads state.
- **The switching heights come from `detail.ts`**, the same place the engine gets them, so the overlay cannot show something else than what happens.
- **"Share" is a card's part of the height it divides with the cards beside it**, so those always add up to 100%. It is not the share in the content file.
- **The rulers lie over the right side of the cards** (ProdTheorem), dimmed underneath. The names of linked cards use the space beside the cards, and must stay readable and clickable. The alternative was the left margin, with the graphs and no legend along the bottom.

## 2026-12-23 · Four links in One second (ProdTheorem)
Chosen from previews on the storyboard. The first topic people see had no links, and now each of the five moments is connected to another. The links rest on facts already in `docs/SOURCES.md`.
- **Energy waits → The heart refills:** both fill up slowly and let go faster.
- **The hum → The valves close:** both are sounds made by something moving.
- **Motion freezes → Wingbeat:** a full-power flash (0.001 s) lasts about a twentieth of one wingbeat (0.02 s).
- **Reaching the wall → The brain hides it:** what you see is not quite what is there. The loosest of the four.

## 2026-12-23 · Review step, licence and release (ProdTheorem)
- **An expert review ends every phase.** Tried once, it found four real bugs that every test had missed. Each claim is checked before ProdTheorem sees it, because reviewers can be wrong.
- **MIT licence,** so other developers can reuse the engine as long as they keep the copyright notice. The licence file comes with the README.
- **The repository stays private for now.** The README and the links in One second come first; going public and a live demo are decided after that.

## 2026-12-23 · A pinch belongs to the cards only where the cards are (ProdTheorem)
Pinching worked anywhere on the page, which also blocked trackpad magnification, something people with low vision may rely on. Now a pinch or Ctrl+scroll controls the cards only on the cards, the link names and the space beside them, up to where the names end. Everywhere else, such as the header, the footer and the left margin, it belongs to the browser. The area is the same whether or not names are showing, so it never changes under the pointer.
Replaces "Pinching works anywhere on the page" under linked cards.

## 2026-12-23 · Four navigation fixes from the expert review
Five reviewers, each from one field, looked at the project after the linked cards phase (ProdTheorem's idea, tried once). Four of the bugs they reported were confirmed in the browser and fixed.
- **Ctrl+scroll always moves on.** A small pinch still falls back to the nearest level, but a step of real scrolling now settles on the next level in its direction. Browsers report both the same way, so `src/input/ctrl-key.ts` watches whether the Ctrl key is really held.
- **The trail is a way out.** Each card in it can be clicked, so a mouse can leave as well as enter (breadcrumb navigation).
- **Short windows scroll.** The cards never get lower than what a topic's inner cards need to show their titles.
- **An arrow key during a journey** stops it in the overview and keeps the way back. Pinching still takes over completely.

## 2026-12-23 · Linked cards: from a tree to a graph (ProdTheorem)
A card can point to any other card in the same topic. The cards still sit inside each other as a **tree**, which decides the layout; links add a **graph** on top, which only decides where you can travel.
Decided by ProdTheorem:
- **Lines** are drawn only for the card in focus, along the right side. If the target is inside a closed card, the line ends at the closest visible card around it. If it is out of view, its name is shown so it can still be followed.
- **Escape** returns to the card you came from. After that it goes up one level as before.

How it is built:
- **Naming targets:** a card that is linked to gets a `key` written by the author, and others list it in `links`. Position would break when cards are reordered, and titles change. Mistakes stop the content from loading, with a message naming the card.
- **The journey** is a list of stages (out, across, in) that only set targets; the existing springs do the moving. The next stage starts just before the last one ends, so it never halts, and turning back skips the stages that are already done, so it answers at once.
- **Going deeper after a link:** Escape first comes back up to where you arrived, then returns. Zooming out past that point forgets the way back. The left arrow always goes up one level.

Suggested while building and kept by ProdTheorem:
- **Backlinks:** a card also shows which cards point to it, dashed and worked out automatically.
- **At most three outgoing links** per card, so the lines stay readable.
- **Names always show**, also when the target is in view, so every link can be clicked and reached with Tab. They sit beside the card in focus, so the pointer does not cross other cards on the way.
- **You arrive in the list around the target,** with the target in focus, instead of inside it.
- **In windows narrower than 1232 px** the cards move left to leave room for the names. Below about 1000 px the names cover the right edge of the cards.
- **One extra link** in the recipe, from "If you already have lumps" to "Let it rest".

Changed while building, not discussed with ProdTheorem yet:
- **Pinching works anywhere on the page,** not only over the cards. Clicking a name leaves the pointer beside the cards, where a pinch used to zoom the whole page.

## 2026-12-23 · Safari's pinch is translated, not handled separately
Safari reports a pinch with its own gesture events. `src/input/safari-pinch.ts` converts them to the Ctrl+wheel events Chrome sends, using Chrome's formula (`deltaY = -100 × ln(scale)`), so there is one code path and one feel to tune. This is the adapter pattern.
WebKit's own test shows that Safari also sends a Ctrl+wheel copy when a gesture event is not cancelled. We cancel it, and drop any copy that still arrives, so a pinch never counts twice.

## 2026-12-23 · Brackets, with Amber, Infrared and Bone (ProdTheorem)
ProdTheorem's words: "bracket, and amber, infrared, and bone, keep amber as the main". ProdTheorem chose from `design/looks.html`. Hairline was picked first the same day and built, but never merged; this replaces it.
Brackets has no boxes, only corner marks that open up on the focused card. The palette is switched next to the topic picker, and the choice is remembered in the browser.
The engine nests deeper than the preview, so some things were adapted:
- **Inner cards** share the focused card's fill and get small corner marks. This follows the focus instead of a fixed depth, so every level looks the same.
- **Titles** are uppercase at every level, because an inner card grows into a focused one and its lettering should not change on the way.
- **The share bar** runs along the top edge, between the corner marks. The topic card has none, because it is always 100%.

## 2026-12-23 · The engine is reusable (criterion 4)
The recipe loaded as one content file, and every card could be reached without engine changes. It exposed one general bug, squashed inner cards, which also affected One second in small windows and was fixed separately.
ProdTheorem was told about this and was happy for it to simply be fixed.

## 2026-12-23 · Cut-off text gets a test, not a rule (ProdTheorem)
It happened twice, so a rule was proposed. The automatic test in `reach.spec.ts` is enough, and `CLAUDE.md` stays short.

## 2026-12-23 · Faster feel (ProdTheorem)
After trying it on a real trackpad, ProdTheorem asked for more speed. 22 was a bit too fast, so speed went from 14 to 18, pinch from 1 to 1.2, and settling starts after 115 ms instead of 140 ms.

## 2026-12-23 · How the first zoom works
- **Motion:** a critically damped spring instead of plain exponential smoothing. It also remembers its speed, so reversing a zoom bends the movement instead of breaking it.
- **Detail:** chosen in code instead of with CSS container queries, because container queries cannot do hysteresis (the slack that prevents flicker).
- **Navigation:** a fifth part that knows where you are heading, separate from how you get there.

## 2026-12-23 · Look, input, name and repository (ProdTheorem)
- Look: Instrument, with several colour palettes to choose from in the app.
- Input: pinch, with a gentle pull towards the nearest card and a settle on release.
- Name: Semantic-Shield. Repository: private now, public later.

## 2026-12-23 · Stack and structure (approved by ProdTheorem)
- **Stack:** TypeScript, Vite and plain HTML/CSS, tested with Vitest and Playwright. The browser already handles text and container queries, and no UI framework sits between us and the motion.
- **Four parts:** content, layout, motion, view. Each can change without breaking the others.
- **First layout:** a list where the focused card grows. It is the simplest layout that shows the feel.

## 2026-12-23 · Smooth feel is the main goal (ProdTheorem)
Beating a collapsible outline is no longer a requirement. The project is judged on how the zoom feels.

## 2026-12-23 · Build an engine, not one topic (ProdTheorem)
Content is loaded from a file, so a heartbeat, a recipe or a game can use the same zoom.
Limit: two small examples first, and no feature without an example that needs it.
Replaces two earlier ideas: reading an AI answer as it streams, and watching an AI agent work.

## 2026-12-23 · No constant AI generation (ProdTheorem raised it)
Generating while someone zooms is slow, costly and open to abuse. Content is prepared in advance. AI may write content files later.

## 2026-12-23 · Mistakes become rules after the second time (ProdTheorem)
Too many rules cost tokens and may be followed less well. Rules are reviewed at the end of each phase.

## Credit and earlier work
- Inspired by "Continuous UI for AI" by Chuanqi Sun (MIT): https://github.com/chuanqisun/code/tree/HEAD/continuous-ui
- Semantic zoom dates back to Pad (1993). Sensecape (2023) applied it to AI text: https://arxiv.org/html/2305.11483v2
- tldraw picks a text level from its size on screen: https://tldraw.dev/examples/zoom-into-moby-dick
- We do not claim to have invented semantic zoom.
