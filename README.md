# Semantic-Shield

A zoomable interface where you glide from a whole topic down to its details in one unbroken movement, and the space a card gets decides how much it shows.

![Zooming from "One second" into a heartbeat, on to its first sound, and back out](docs/images/zoom.gif)

It suits anything where people need the overview and the details in one place, such as a codebase or a subject with many connections.

This is called semantic zoom: moving closer does not make things bigger, it makes them say more. A growing card shows its title, then a summary, then details, then the cards inside it. Its neighbours give up exactly the space it takes.

You start in a galaxy: every card of the topic, with lines between the related ones. Point at a card and it opens, together with the cards it is connected to. Zoom in and you glide into it. The switch in the header shows the same cards as a list.

## Try it

You need Node 22 or newer.

```bash
npm install
npm run dev
```

There are three topics, all with linked cards: **Movies and books** (which book fits which movie, [with sources](docs/SOURCES-movies-and-books.md)), **One second** (what fits inside a second) and **Semantic-Shield** (this engine's own code). It is made for a computer, not for phones.

In the galaxy the four arrows go to the closest card, Enter goes in and Esc closes the open card. In the list and inside a card:

| To | Do this |
|---|---|
| Move closer | Pinch on a trackpad, Ctrl + scroll, click, Enter or → |
| Move out | Pinch or scroll the other way, ←, or click the path at the top |
| Choose a card | Move the pointer, or ↑ and ↓ |
| Find a title | Start to type, or use the magnifying glass. An author works too |
| Follow a link to another card | Click its name beside the cards, or Tab and Enter |
| Go back after a link | Esc. Without a link to return from, Esc moves out |
| Share where you are | Copy the web address. The browser's Back and Forward work too |
| Tune the movement | **Feel**, top right |
| See the engine at work | **Debug**, top right |

## Add your own topic

**In the app:** choose **Your own…**, last in the topic menu. It copies a prompt for Claude and takes the answer, or you can drop a `.json` file anywhere on the page. The topic is kept in your browser only and nothing is sent anywhere. It can have up to 300 cards, 40 inside one card, 8 levels and 500 KB.

**In the project:** put a JSON file in `content/`. It appears in the topic list, with no change to the code. To have Claude write one, use [this prompt](docs/prompts/new-topic.md). This is a complete one:

```json
{
  "title": "Tea",
  "label": "5 min",
  "summary": "A cup of black tea.",
  "detail": "Two steps, and the second one is mostly waiting.",
  "children": [
    {
      "title": "Boil the water",
      "label": "2 min",
      "share": 0.4,
      "summary": "Use fresh water.",
      "detail": "Pour it as soon as it boils.",
      "links": [{ "to": "steep", "why": "The hot water is what draws out the taste" }]
    },
    {
      "key": "steep",
      "title": "Let it steep",
      "label": "3 min",
      "share": 0.6,
      "summary": "Longer makes it stronger.",
      "detail": "Take the leaves out when you like the taste."
    }
  ]
}
```

| Field | | What it is |
|---|---|---|
| `title` | required | Up to 40 characters |
| `summary` | required | Up to 90 characters |
| `detail` | required | Up to 220 characters |
| `label` | optional | A short measure beside the title, up to 14 characters |
| `share` | optional | Part of the whole topic, from 0 to 1, drawn as a bar |
| `children` | optional | The cards inside this one, to any depth |
| `key` | optional | A name for links and the web address, unique in the file |
| `links` | optional | Up to three related cards, each a key or `{ "to": key, "why": reason }`. The reason, up to 60 characters, shows under the name when there is room. The way back is added for you |
| `linkSorts` | optional | Two or three names, up to 14 characters each, for the sorts of link this topic has, such as `["Same story", "Same feeling"]`. Each gets its own line: whole, dashed or dotted. Top card only. Then every link is `{ "to", "why", "sort" }` |
| `kind` | optional | Its icon: `moment`, `step`, `idea`, `item`, `person`, `scene`, `movie`, `book`, `number`, `folder`, `file` or `function` |
| `measures` | optional | Two to five measured lines, each with a `name` (up to 20 characters), a `value` from 0 to 1 and a `label` (up to 14). Only for cards without inner cards |
| `source` | optional | Where the facts come from, up to 60 characters. Only for cards without inner cards |
| `dimensions` | optional | Three to six names, up to 14 characters each, to compare cards on. Top card only |
| `dimensionsSource` | optional | Where the measured scores of the topic come from, up to 60 characters. Top card only |
| `scores` | optional | A card inside, as `{ "values": [0 to 1, one per dimension], "from": "measured" or "judged" }`. Measured needs a `source` or a `dimensionsSource`. Drawn as a radar chart beside the most similar card, where there is room |

A file with a mistake, such as a misspelled field, a link to a card that does not exist or text that is not valid JSON, is left out, and the other topics still work. The page and the browser console name the file and say what is wrong. A card is named by its title and its position: `0.1` is the second card inside the topic.

## How it works

| Part | Job |
|---|---|
| `src/content/` | Loads and checks the content files |
| `src/layout/` | Shares the space between cards, without reading their text |
| `src/motion/` | Smooths movement, without knowing what a card is |
| `src/navigation/` | Knows where you are heading |
| `src/input/` | Makes pinches from different browsers look the same |
| `src/view/` | Draws the page |
| `src/main.ts` | Connects the parts and runs every frame. Start reading here |
| `scripts/` | Builds the topic about this code |

Three ideas do most of the work:

- **Springs that can be interrupted.** Every movement is a critically damped spring that remembers its speed, so turning around halfway bends the movement instead of restarting it.
- **Slack around every threshold (hysteresis).** A card needs a little more height to gain a detail level than to keep it, so nothing flickers at the edge.
- **A tree for layout, a graph for travel.** Cards sit inside each other, which decides the space. Links only decide where you can go.

The reasons behind these choices are in [docs/DECISIONS.md](docs/DECISIONS.md), and what went wrong on the way in [docs/MISTAKES.md](docs/MISTAKES.md).

## Tests

```bash
npm test         # unit tests
npm run e2e      # browser tests, needs Google Chrome
npm run speed    # frame times with 21 to 500 generated cards (SPEED_SLOW=1 adds a 4x slower processor)
npm run check    # types and lint
npm run code-topic   # rebuild the topic about this code (scripts/code-topic.ts)
```

The goal was that at least 95% of frames take 20 ms or less. On the laptop it was built on, the last run before this was written gave 99.6% to 100%.

Not tried by hand yet: pinching in real Safari, a real mouse wheel with Ctrl, and a screen reader.

## Who did what

ProdTheorem decided what to build and what counts as done, chose the look, the speed and how links behave, and tried it by hand. Claude, an AI by Anthropic, wrote the code, the tests and most of the text, and suggested many of the solutions. The choices and the reasons for them are in [docs/DECISIONS.md](docs/DECISIONS.md).

## Credit

- Inspired by [Continuous UI for AI](https://github.com/chuanqisun/code/tree/HEAD/continuous-ui) by Chuanqi Sun. No code was copied from it.
- Semantic zoom is not a new idea. It goes back to Pad (1993).
- The facts in One second are sourced in [docs/SOURCES.md](docs/SOURCES.md).

## Licence

[MIT](LICENSE)
