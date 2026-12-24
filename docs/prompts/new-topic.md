# Make a topic of your own

Copy the prompt below into Claude, replace `[SUBJECT]`, and you get a topic file for Semantic-Shield. Use a Claude that can search the web, or paste your own material under the prompt. Without either, its "facts" come from memory, and you should check every one.

```text
I want a topic file for a zoomable interface about: [SUBJECT]

HOW IT IS READ
It shows cards inside cards. The reader starts at one card for the whole subject and zooms in. A card shows its title and label first, then its summary, then its detail, then the cards inside it. So every card must make sense on its own, and going deeper must be worth it.

THE FILE
One JSON object, which is the top card. Every card has:
- title (required, at most 40 characters)
- summary (required, at most 90 characters): the one thing to know
- detail (required, at most 220 characters): more than the summary, not the summary again
- label (optional, at most 14 characters): a short measure beside the title
- share (optional, 0 to 1): part of the whole subject, drawn as a bar
- children (optional): the cards inside this one
- key (optional): a short name, unique in the file, so other cards can link to this one
- links (optional): at most 3, each { "to": the key of another card, "why": at most 60 characters }. The way back is added automatically, so write each connection once, on one side only.
- kind (optional): its icon, one of moment, step, idea, item, person, scene, number, folder, file, function
- measures (optional, only on cards with no children): 2 to 5 lines, each { "name": at most 20 characters, "value": 0 to 1, "label": at most 14 characters }. Give the largest one the value 1 and the others their part of it.
- source (optional, only on cards with no children): where the facts come from, at most 60 characters
- dimensions (optional, top card only): 3 to 6 names, at most 14 characters each, to compare cards on. Use them only if several cards really are comparable.
- scores (optional, not on the top card): { "values": one number from 0 to 1 per dimension, in order, "from": "measured" or "judged" }. "measured" means counted from a source, and needs a source on the card or a dimensionsSource (at most 60 characters) on the top card. "judged" is your own opinion. Never call a guess measured.
- timeline (optional, top card only): "minutes" if the cards happen one after another, "years" for history, or "durations" to compare how long things last. Leave it out if time is not what the subject is about.
- time (optional, not on the top card, needs a timeline): a number, or [start, end] for minutes and years. Durations are one number, in seconds. Only times your sources state: a card without one is fine, a guess is not.
Use no other fields. The app refuses a file with a field it does not know.

SHAPE
- 3 to 6 cards inside each card that has any. Never just 1.
- 2 to 3 levels below the top card. 20 to 30 cards in all.
- Each level answers the question the level above raises. If the card says "it was expensive", the cards inside say what cost so much.
- Order cards in the order they happen, or from large to small.

LABELS AND BARS
- Prefer a number with its unit: "215 feet", "1862", "6 cameras". A short plain word is fine when there is no number. Do not make up a count to have a number.
- Count the characters: 14 is very few.
- On a card with nothing inside, the label is also drawn very large, so it should be worth reading on its own.
- Use measures when a comparison says more than a sentence, and every number in it is sourced and in the same unit.
- Use share only when you know both the part and the whole from your sources, in the same unit. Say in the detail what the bar is a part of. Otherwise leave it out.

LINKS
A link should surprise: it joins two cards in different places for a reason the reader did not expect (a person to a scene they changed, a choice to what it cost). Its "why" is shown beside both cards, so it must make sense read from either end ("Both fill slowly and let go fast", not "This caused it"). The "why" is a claim like any other: the text of the two cards must support it. Do not link a card to its parent or to its neighbours just because they are related.

FACTS
- Open and read your sources. A search result summary is not a source.
- Each claim needs a source. That includes small ones: an age, a count, "the first", "the most", "without being told", and every detail of how something happened.
- Where sources disagree, use wording that is true for all of them, or leave it out. Do not pick one quietly.
- Say when you are not sure. A missing card is better than an invented one.
- Do not copy sentences from sources. Write short, plain text of your own.
- Words like "famous", "best" and "amazing" are opinions. Say who holds them or cut them.
- If the subject has a side that is painful or disputed, state it plainly and neutrally, without praising it.

WORK IN THIS ORDER
1. Show me the tree of titles and links, and wait for my OK.
2. Research.
3. Write the JSON.
4. Count every title, label, summary, detail and why against its limit, and check that every link names a key that exists.
5. Read the text once more against your notes, sentence by sentence, and fix whatever says more than the source did.
6. Give me: the JSON in one block, then a table with one row per claim (card, claim, source link, verdict), then a list of what you are unsure about or left out.
```

## Why each part is there

| Part | What it does | The idea behind it |
| --- | --- | --- |
| How it is read | Claude cannot see the app. Knowing that the summary appears before the detail stops the two from saying the same thing. | **Give context**, not only rules: a model can apply a reason to cases the rules missed. |
| The file | Exact field names and limits, because the app rejects a file that breaks them. | **Specify the output format**. |
| Shape | "Each level answers the question above" is what makes zooming feel rewarding and not like a list. | **Say what good looks like**, not only what is valid. |
| Labels and bars | Asking for numbers tempts a model to invent them ("4 jobs", "2 men"), so the prompt says what to do when there is none. | **Give a way out**. Without one, a demand gets filled with something made up. |
| Links | Without a test for a good link, you get links between cards that merely share a word. | **Set a bar**, with an example of passing it. |
| Facts | Most errors are not the big facts but small colour added to a sentence: "hid the sun", "no time to do it twice". | **Ground every claim**, and permit "I don't know". |
| Work in this order | The tree is cheap to change and the text is not. Counting and re-reading as separate steps catch what writing misses. | **Plan first, verify last** (prompt chaining and self-check). |

## Check the result

1. Save the JSON as a file in `content/`, for example `content/my-subject.json`.
2. Run the app and pick your topic from the list:

   ```bash
   npm run dev
   ```

   If something is wrong, the page names the file, the card and the mistake. Cards are named by position: `0.1` is the second card inside the topic.
3. Visit every card at several window sizes, to see that no text is cut off:

   ```bash
   npm run e2e -- reach
   ```

4. Open a few of the sources yourself, starting with the numbers. The claim table is Claude's own report, not proof.
