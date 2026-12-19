# Sarina App design styles

The look and feel for the Sarina App. Every new screen should follow this guide. It comes from the first design pass on Dec 18, 2026.

- Design canvas (editable, each screen plays): https://claude.ai/artifact/RMQSoV7hWrWvbhxpUve2BE
- Goals and idea backlog: the Notion page linked in `CLAUDE.md`

## What is in this folder

| Path | What it is |
|---|---|
| `tokens.css` | Colors, fonts, sizes and shapes as CSS variables. Use these instead of typing values by hand. |
| `characters/` | The unicorn, Eva the robot, the bunny, the fairy, the elf and the star as SVG files. Reuse them; don't redraw them. |
| `pictures/` | Smaller drawings in the same style: base-ten blocks and the Math Meadow trick badge. |
| `previews/` | A picture of each designed screen. Look here first to see what a screen should look like. |
| `screens/` | The source of each designed screen, exported from the design canvas. Reference only (see below). |

The `screens/*.dc.html` files are design canvas components. They need the canvas's own runtime, so they do not open in a browser from this repo and are not app code. Read them for exact markup, sizes and copy, then build the real screen in the app's own code.

## The idea

The app is a **unicorn world**. Sarina opens it and meets her unicorn under a rainbow. Each subject is a place she visits, and learning earns stars that she spends on her unicorn.

- Learning is the main thing. The unicorn, the bunny and the stars are the reward layer around it.
- She likes unicorns, rainbows and bunnies. Use those, not generic kids' clip art.
- Eva, a small friendly robot, is her helper on every learning screen.

## Device and language

- **iPad, landscape.** Design at 1180 x 820.
- Touch only. Nothing may depend on hover or a keyboard.
- **Buttons and instructions are in English.** Kanji practice content is Japanese, with furigana or readings shown for kanji.

## Places and their colors

Each place has its own background color so she always knows where she is.

| Place | Screen | Background | Preview |
|---|---|---|---|
| Home (unicorn world) | `screens/Main.dc.html` | `--bg-home` sky | `previews/home.png` |
| Math Meadow: lesson ("See it") | `screens/MakingTens.dc.html` | `--bg-math-lesson` lilac | `previews/making-tens.png`, `previews/trick-lesson.png` |
| Math Meadow: "Try it with hints" | (built from the drill screen) | `--bg-math-lesson` lilac | `previews/try-it.png` |
| Math Meadow: drill ("Speedy tricks", warm-up) | `screens/FactSprint.dc.html` | `--bg-math-drill` mint | `previews/speedy-facts.png` |
| Story Cottage: Story time | `screens/StoryTime.dc.html` | `--bg-story` pale blue | `previews/story-time.png` (design), `previews/story-time-built.png`, `previews/story-shelf.png` |
| Story Cottage: Word match and Fill the gap | (built from the Story time and kanji screens) | `--bg-story` pale blue | `previews/word-match.png`, `previews/fill-the-gap.png` |
| Story Cottage: Spelling bee (lists, a list, practice, test) | (designed in code) | `--bg-story` pale blue | `previews/spelling-lists.png`, `previews/spelling-list.png`, `previews/spelling-practice.png`, `previews/spelling-test.png` |
| Kanji Garden: kanji quiz | `screens/Kanji.dc.html` | `--bg-kanji` pale pink | `previews/kanji.png` |
| Unicorn Stable (rewards) | `screens/Stable.dc.html` | `--bg-stable` lilac | `previews/star-shop.png` |

## Color

- **One ink color, `--ink`, for all text and all outlines.** No grey text, no see-through text.
- Cards and tiles are `--card` (warm white) on the place's background color.
- `--primary` (deep purple, white label) is for the **one** main action on a screen. Every other button is `--card` with an ink outline.
- `--highlight` (soft yellow) marks the thing to look at: a tip box, the answer box, a spelling word.
- The rainbow colors are for pictures and progress, not for text.
- Right and wrong use `--correct` and `--wrong` fills, **always with words too** ("Yes!", "Not quite"). Never color alone.
- No gradients and no drop shadows. Depth comes from the outline.

## Type

- **Baloo 2** (`--font-display`), weight 700 to 800: headings, numbers, buttons.
- **Nunito** (`--font-body`), weight 700 to 800: everything else. Story text is weight 600 at 24px with 1.6 line height.
- **Zen Maru Gothic** (`--font-ja`): all Japanese.
- Nothing smaller than 15px. Sums in a drill are huge (`--text-hero`, 120px).
- Sentence case everywhere. Short sentences a 3rd grader can read on her own.

## Shape and layout

- Everything is rounded and outlined: `3px solid` ink, 30px corners on cards, 24px on tiles, full pills for buttons.
- Speech bubbles have one small corner (6px) pointing at whoever is talking.
- Tappable things are at least 64px tall. Number pad keys are 124px.
- Learning screens share one layout:
  1. **Top bar:** Home button on the left, place and screen title in the middle, stars or progress on the right.
  2. **Main card:** the task, big, on the left.
  3. **Side column:** Eva with a speech bubble, plus answers or the number pad.
- Home is a scene, not a menu: sky, rainbow, two hills, the unicorn in the middle, and the four places as cards along the bottom.
- **Place menus** (what a place card opens) use the learning-screen layout on the place's background: "Pick a game" with one tile per game in the main card, a small sky-and-hill scene at the bottom of the card (the bunny, or the unicorn in the Stable), and Eva on the right. A game that isn't built yet shows a "Coming soon" chip on a `--locked` tile. Math Meadow's menu uses `--bg-math-drill` (mint, a meadow).

## Characters

| Character | File | Role |
|---|---|---|
| Unicorn | `characters/unicorn.svg` | Sarina's own. Lives on Home and in the Stable. Wears what she buys with stars. |
| Eva | `characters/eva.svg` | The helper robot. Gives hints and kind feedback. On every learning screen. |
| Bunny | `characters/bunny.svg` | A friend in the world and in stories (Pip). |
| Fairy | `characters/fairy.svg` | Lulu, a tiny fairy with a star wand, in the stories. |
| Elf | `characters/elf.svg` | Tibby, an elf who fixes things, in the stories. |
| Star | `characters/star.svg` | The reward. Shown next to every star count. |

All drawings use the same style: flat fills, a thick ink outline, round shapes, dot eyes and pink cheeks. New drawings should match. No emoji and no photos.

## How Eva talks

- Short, warm and specific. "Yes! 8 + 5 = 13." not "Correct answer."
- When an answer is wrong, she never says "wrong". She points to the next step: "Not quite. Try again, or ask Eva for the trick."
- **Tap Eva to hear her.** On the Math Meadow screens, Eva is a button with a little speaker on her: a tap reads her words (and the lesson step) out loud with the iPad's voice, a second tap stops her. She wiggles while she talks.
- Hints teach the strategy, not the answer: "8 needs 2 to make 10. Take 2 from the 5, and 3 is left. So it is 10 + 3."

## Sounds

Short, soft and cute, like a music box: sine and triangle tones on the notes of a C major pentatonic scale, made in the browser with Web Audio (`public/js/sound.js`, no sound files). Nothing is loud, buzzy or longer than about a second.

- **Taps:** every button and link makes a soft "pop". Each number key plays its own note, and lesson Next and Back turn a page.
- **Right:** a rising three-note chime, then a twinkle when stars are earned, a sparkly run up the scale when a flower blooms, and a little fanfare for a badge. A right step box in "try it" is a small "ding".
- **Not quite:** a gentle falling "boop-boop", never a buzzer (like Eva, the sounds never say "wrong"). When the answer is shown, two calm notes.
- **Round done:** a short happy tune on the results screen.
- **Sound on/off:** a pill button next to the stars on Home, kept on the device. On the iPad, the ring/silent switch also silences it.
- **Eva's voice** (Spelling bee only): the Kokoro voice `af_heart` (set by `voice` in `data/spelling.json`), made on the iPad by `public/js/voice.js`, with the iPad's own voice as the fallback. It is speech, not a sound effect, so it plays even when the sounds are off.

## Learning patterns

- **Teach a trick in three stages:** see it (Eva's lesson, 3 to 5 steps with pictures), try it with hints (8 problems written as steps, with a box to fill for each number), then speedy tricks (10 problems with the number pad, no steps; "Show trick" brings the steps back and counts as a hint).
- **Show where numbers come from (ASC-183):** a row of "=" is hard to read, so a sum never just sits there. Each lesson step has an **equation path** on top (`previews/trick-lesson.png`): the line it came from, small, and arrows down to the new line, big. An arrow with a label (`--card` pill, Nunito 18px) explains the step: a split ("6 is 2 and 4": one number, two arrows), a join ("8 + 2 make 10": two arrows into one) or a change ("9 is almost 10"). Purple and pink arrows go to purple and pink numbers; thin `--ghost` arrows are numbers that just come down. Numbers sit on chips: `--tint-purple` for the first number and its parts, `--blush` for the second, `--highlight` for a new number made in the step. The text stays ink. It plays in order (arrows grow, labels pop on, the new numbers pop in at the arrow ends), and the picture moves with it: dots slide from one frame into the other, taken-away blocks or groups float off and leave a dashed spot, a new group pops in. "Show me again" (in the yellow explain box) plays it again. With "reduce motion" on, everything just shows.
- **Math pictures:** ten-frames with dots, and base-ten blocks (`pictures/base-ten-blocks.svg`: tens rods of 10 cubes and ones cubes stacked in columns of 5). Purple for the first number, pink for the second, dashed for empty spaces or what was taken away. Times tricks also use equal groups (rounded tiles with the number in them) and big number cards; a highlighted (`--highlight`) card is the new number.
- **Boxes to fill:** the box she is filling has a dashed outline on `--highlight`; a right box turns `--correct`, a miss turns `--wrong` with "Not quite" written below. After two misses Eva fills the box in.
- **Steps in "try it" (and "Show trick")** (`previews/try-it.png`): each step line is a row with its number in a circle. Numbers in the steps use the same chips as the lesson (purple and pink, matching the picture). A number she found in an earlier step is a `--correct` chip: until she finds it, it is an empty dashed spot (so a later step never gives it away), and when its step lights up, it flies down from the box where she found it. Dots she moves in the picture slide across. The step she is on is a `--highlight` card with an ink outline and a `--primary` number, and Eva's hint starts with "Step 2:" to match; a finished step's number turns `--correct` with a tick. Under the steps, a picture of that step's idea in the problem's own numbers (ten-frames, blocks, groups or cards, made by `lib/math.js`) on a `--tint-lilac` panel; before she answers, the spot for each box says "?", so it never gives the number away. **Her numbers show in the picture:** when she taps Go, her number goes into the box and into the picture's spot (`--correct` when right, `--wrong` when not quite) and the picture changes with it: 3 pink dots moved into a frame with room for 2 leave one "too many"; "38 is close to 41" shows the 3 it takes to get there. A number that was not quite stays in the box and the picture until she types again, so she can see why. A finished step stays on screen for a moment as a `--correct` card with a tick (Eva: "Step 1 done! Next comes step 2."), then the next step lights up; tapping a key moves on straight away.
- **Number pad:** 1 to 9, Clear, 0 and Go, keys 124px tall, up to 4 digits. Go turns into Next when a problem is done.
- **Stars:** 2 for a fast answer with no hint, 1 otherwise. Each trick has its own "fast" time (3 seconds for Make 10, up to 10 seconds for two-digit times). Low pressure: no countdown clock on screen.
- **Badges:** a trick's badge (`pictures/badge.svg`) is earned with 8 of 10 right and fast in one speedy round. Until then its spot is a dashed circle.
- **Daily warm-up:** six problems mixed from the tricks she has learned, offered by Eva on Home until it is done for the day. Problems she was slow on or missed come back more often.
- **Kanji:** the sentence quiz from her school tests. The sentence is written top to bottom in the main card, with furigana and one blank: a highlighted box with its reading beside it (at level 5, the underlined reading, and she picks kanji plus okurigana). Four large choice tiles sit on the right, with Eva below them and the garden strip at the bottom. A miss turns the tile `--wrong` with "Not quite", and Eva gives the hint: the reading and a part of the kanji to look for. A second miss shows the answer ("This one") and moves on. A flower blooms for a kanji answered right on the first try 3 times in a row, and stays once it has bloomed. Empty spots are dashed circles. Kanji tracing was dropped (Dec 18, 2026).
- **Stories:** a short story (120 to 200 words) with a picture on top, one question at a time on the right with 3 choices, and up to 5 story words highlighted in the text. The text scrolls inside the card; the story words are also listed as chips under the last paragraph. Tapping a word makes Eva say what it means. A right answer turns the tile `--correct` with "Yes!", and Eva quotes the sentence that shows it, which is marked `--correct` in the text. A miss turns the tile `--wrong` with "Not quite", and the paragraph to re-read gets a dashed outline on `--tint-lilac`. A second miss shows the answer ("This one") and its sentence. Stars: 2 on the first try, 1 on the second, and 3 more for finishing the story. The shelf lists the 8 stories; a locked story is a `--locked` tile that says which story to finish first.
- **Story pictures:** drawn by `public/js/story-pictures.js` from each story's `picture` in `data/stories.json`: a day, evening (`--tint-purple`) or night (`--primary`) sky, the hill, maybe a rainbow, a stream with stepping stones or the rainbow bridge, and the characters and small things (flowers, mushroom, tree, cart, blanket, sprout, carrot, moon, stars) in the character style.
- **Word match** (`previews/word-match.png`): words on the left (`--highlight` tiles), their meanings shuffled on the right. Tap a word and then a meaning (or the other way round); the picked tile gets a dashed outline on `--tint-purple`. A right pair turns `--correct` and the meaning moves next to its word. A wrong pair turns `--wrong`, the word says "Not quite", and the two tiles wiggle apart, then go back. Up to 6 words, all from stories she has finished; words she missed come first.
- **Spelling bee** (`previews/spelling-*.png`): word lists from common grade 2 and 3 spelling patterns, 10 words each, in three tabs (Grade 2, Grade 3, Story words) of `--card` tiles like the story shelf; a learned list has a star and a `--correct` number. Grade 3 tiles are `--locked` until 5 grade 2 lists are learned; each finished story adds a list of its story words. A list's page shows its words as `--highlight` tiles with a speaker: tap one to hear it, then Practice (primary) or Take the test.
  - **A word:** Eva says the word, a sentence with it, and the word again. The sentence is shown with the word as a dashed `--highlight` gap, next to a big "Say it again" speaker tile. The word is built in boxes (dashed `--highlight` for the next box), with Check as the one primary button.
  - **Practice:** one box per letter and letter tiles below: the word's letters plus 3 extras that look or sound like them. Tap a tile to fill the next box, and tap a box to send its letter back (a used tile is a dashed `--locked` spot). Eva's "First letter" hint puts the first letter in (`--tint-purple`). Check: "Yes!" turns the boxes `--correct`; "Not quite" keeps the letters in the right place (`--correct`), flashes the others `--wrong`, and sends them back. After 2 misses Eva shows the word in the boxes for 3 seconds, then clears them for one more try; after that the answer is shown.
  - **Test:** an A to Z keyboard (3 rows in alphabetical order, with Delete), boxes that grow as she types, no hints and one try. A miss marks her letters and shows the word in a `--highlight` box.
  - **Stars:** 2 on the first try with no hint, 1 later, and 5 more for a perfect test (every word right), which learns the list. Missed test words come back first in practice, and in "Practise missed words" from Eva on the lists screen, until she spells them right on the first try.
  - **Getting the voice ready:** the first time, the voice downloads (about 92 MB). A `--tint-lilac` box says "Getting my voice ready… 40%" with a progress bar and a "Use the iPad voice" button. Each word's clip is then made on the iPad, a few at a time in the background, starting on the lists screen. A word that isn't ready yet has a faded speaker; tapping it makes the tile pulse ("Getting it ready…" on the Say it again tile) and Eva says she will say it in a moment.
- **Fill the gap** (`previews/fill-the-gap.png`): after the match, up to 4 sentences with a missing word, big in the main card, with a dashed `--highlight` box for the gap, and 3 word tiles on the right. Same feedback as story questions. Before she has finished a story, Word match shows Eva sending her to Story time.

## Placeholders in the design

These are sample values, not decisions: the star counts, the shop items and prices, the "Rainbow Falls" milestone at 200 stars, and the story in the design. The six-question warm-up is now built that way (ASC-175). The unicorn has no name yet. `previews/kanji.png`, `previews/trick-lesson.png`, `previews/try-it.png`, `previews/story-time-built.png`, `previews/story-shelf.png`, `previews/word-match.png`, `previews/fill-the-gap.png` and `previews/spelling-*.png` are screenshots of the built app, not canvas exports. Word match and Fill the gap (ASC-177) and the Spelling bee (ASC-178) were designed in code, not on the canvas yet.
