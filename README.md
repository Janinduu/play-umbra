<div align="center">

<a href="https://youtu.be/8ZN1TvRRoNg"><img src="docs/media/hero.webp" width="760" alt="Umbra's card in the Reddit feed: five marble stones in a green corner, with a chair and a cup painted as shadows on the walls. One stone breaks off, the game opens, and cubes are chipped away from the block."></a>

# Umbra

**A daily carving puzzle on Reddit.**<br>
Chip a block of marble down to the fewest cubes that still cast both shadows.<br>
A new block every day at 00:00 UTC, the same for everyone.

[**Play it on Reddit**](https://www.reddit.com/r/play_umbra_dev/) &nbsp;·&nbsp; [**Watch the video** (54 s)](https://youtu.be/8ZN1TvRRoNg) &nbsp;·&nbsp; [The app on Reddit](https://developers.reddit.com/apps/play-umbra) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Run it yourself](#run-it-yourself)

![Devvit Web 0.15](https://img.shields.io/badge/Devvit_Web-0.15-dedad2?style=flat-square&labelColor=25282a)
![three.js 0.187](https://img.shields.io/badge/three.js-0.187-dedad2?style=flat-square&labelColor=25282a)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6.0-dedad2?style=flat-square&labelColor=25282a)
![59 tests passing](https://img.shields.io/badge/tests-59_passing-dedad2?style=flat-square&labelColor=25282a)
![Reddit's Game of the Day Hackathon 2026](https://img.shields.io/badge/Reddit-Game_of_the_Day_Hackathon_2026-f8bd35?style=flat-square&labelColor=25282a)

</div>

## The idea

Shadow puzzles are an old idea: one object, two silhouettes. Umbra turns that idea around and makes it a daily game for a community. A full block of marble stands in the corner of a room, and two shadows are painted on its walls. Everyone gets the same block, and everyone carves it down to as few cubes as they can while it still casts both shadows.

Many different sculptures cast exactly the same two shadows. So no two players end up with the same one, and after you finish you walk through a small gallery of how everyone else carved it.

## How to play

<table>
<tr>
<td width="50%" align="center"><img src="docs/media/carve.webp" width="300" alt="Cubes are tapped and break off the block with crumbs; a finger turns the room."><br><b>Tap a cube to chip it away.</b><br>Drag to turn the room.</td>
<td width="50%" align="center"><img src="docs/media/rules.webp" width="300" alt="A tapped cube turns red and a red square lights up on the wall: a shadow needs this cube. Then a tap that would break the sculpture shows the loose part in grey."><br><b>Two rules, shown, not told.</b><br>A refused tap shows you why.</td>
</tr>
</table>

1. **Tap a cube to chip it away.** Drag to turn the room and look from every side.
2. **Both shadows must stay whole.** If a cube is the last one holding a square of shadow, it will not come off, and that square lights up red on the wall.
3. **The sculpture must stay in one piece that stands on the floor.** Cubes hold on to each other face to face, sideways too, like an arch. If a chip would let a part fall off, you see which part, and the cube stays.
4. **Fewest cubes wins.** No timer, no way to lose, undo as often as you like. When you are happy, tap **Done**: that is your one answer for the day.

There is no tutorial screen. The first tap teaches the chip, and a refused tap shows its own reason. If you pause, a soft glow suggests a cube that can safely go, and "How to play" under the buttons shows the rules with small drawings.

## After Done

<table>
<tr>
<td width="50%" align="center"><img src="docs/media/gold.webp" width="300" alt="Done is tapped, and a gold medal for the Perfect cut arrives with four bursts of paper."><br><b>Gold for the Perfect cut.</b><br>Silver one cube above, bronze two.</td>
<td width="50%" align="center"><img src="docs/media/gallery.webp" width="300" alt="The board: tapping small pictures puts other players' sculptures on the stand, then the Perfect cut."><br><b>Same block. Everyone's own sculpture.</b><br>Tap any picture to put it on the stand.</td>
</tr>
</table>

- **The goal** is the fewest cubes the puzzle can be carved down to, found and proven by our own search. Reach it for **gold**, the **Perfect cut**. One cube more is **silver**, two more is **bronze**.
- **Every medal has its own moment**, and more means better: a burst of paper for bronze; two bursts and a second tap of a wine glass for silver; four bursts with firecrackers for gold. A finish without a medal stays quiet and kind.
- **The board is a small gallery.** One sculpture stands in its room with both shadows on the walls, and a strip of small pictures holds every player's sculpture with their place. Tap one and it takes the stand; "See" puts the Perfect cut there.
- **Your place** stands in the result line: "14 cubes · goal 13 · 5th of 15". Equal cubes share a place, so nobody has to hurry.

## A new block every day

<table>
<tr>
<td width="58%">

**A day streak**, your longest one and your golds, with the week as a path of marble stones and small milestones at 7, 30 and 100 days.

**A countdown** to the next block, and earlier days stay playable.

**More puzzles** below the streak: puzzles drawn by other players, ready to carve.

**The week has a shape**, measured, not guessed (see the table below). Each weekday also has its own room color, with the shadows in a deeper tone of it.

</td>
<td width="42%" align="center"><img src="docs/media/streak.png" width="300" alt="The board scrolled down: an 8-day streak, longest 8, one gold, the week as a path, and the list of puzzles made by players."></td>
</tr>
</table>

| Day | Block | Level |
|---|---|---|
| Monday, Tuesday | 4 × 4 × 4 | medium |
| Wednesday | 4 × 4 × 4 | hard |
| Thursday, Friday | 5 × 5 × 5 | hard |
| Saturday, Sunday | 5 × 5 × 5 | very hard |

## Puzzles made by players

<table>
<tr>
<td width="42%" align="center"><img src="docs/media/make.webp" width="300" alt="Painting the two shadows square by square on two grids, then Post my puzzle, and the new post in the community with its maker's name."></td>
<td width="58%">

**Make your own.** Paint two shadows on a 3 × 3, 4 × 4 or 5 × 5 grid. The game checks at once that the puzzle can be carved and is not dull, and works out its goal.

**It becomes its own post** in the community, with your name on it, for everyone to carve. "More puzzles" on the board lists the newest ones.

**No free text anywhere.** A puzzle is only two drawings. Each one is a normal Reddit post, so it can be reported and removed like any other, and its maker can delete it from inside the game.

</td>
</tr>
</table>

## Made for Reddit

<table>
<tr>
<td width="58%">

**The feed card is a small piece of the game.** Five marble stones in a corner cast the day's two shadows, on a slab of marble in the day's color. For someone who has not played yet, one stone breaks off, floats back and breaks off again. The card says how many have played and the fewest cubes so far; a returning player sees "Continue", or their medal, place and streak. It is whole the moment it arrives: its first look needs no code at all.

**Share, never required.** One clearly labeled button posts your result as a reply under the post's pinned "Results" comment, where players also tell each other how they carved it, behind spoiler tags.

**A badge next to your name** (user flair) in the community, for your streak and medals.

**Join, offered once.** A quiet line on the board opens the community, where Reddit's own Join button is, so tomorrow's block shows up in your feed. Nothing is ever required to play, and the game never asks for votes.

</td>
<td width="42%" align="center"><img src="docs/media/feed-card.png" width="340" alt="The feed card of Umbra #22, Chair and Cup, with its Play button."></td>
</tr>
<tr>
<td width="58%">

**Day and night.** A bright gallery by day, and a lamp-lit one with a wooden floor that follows a dark Reddit. Auto, Day or Night in the settings, next to Less motion, Gentle nudges and Sound. Sound is off until you turn it on: six real recordings of stone, gravel and glass.

**Play tracking** with Reddit's Journeys: ready, start, progress and finish.

</td>
<td width="42%" align="center"><img src="docs/media/night.webp" width="300" alt="The settings sheet: Night is chosen, and the board turns into the night gallery with a lamp and a wooden floor."></td>
</tr>
</table>

## How it works

```mermaid
flowchart LR
    subgraph reddit [On Reddit]
        card["Feed card<br/>splash.html"]
        game["The game<br/>game.html · three.js"]
        cron["Scheduler<br/>00:00 UTC"]
        menu["Moderator menu"]
    end
    server["Server<br/>Hono"]
    redis[("Redis")]
    shared["src/shared<br/>the rules · the puzzles"]

    card -- "tap Play" --> game
    card -- "/api" --> server
    game -- "/api" --> server
    cron -- "/internal" --> server
    menu -- "/internal" --> server
    server <--> redis
    shared -.- game
    shared -.- server
```

- **Devvit Web 0.15**, from Reddit's three.js template: **three.js** for the room and the marble, plain **HTML and CSS** for everything around it, **Hono** on the server, **Redis** for storage, **TypeScript** throughout.
- **Two views.** `splash.html` is the light card in the feed, which only answers taps; `game.html` is the full game when the post is expanded.
- **The rules are shared code.** `src/shared` holds the game's rules as plain functions with unit tests, used by the page and the server alike.
- **The server is the referee.** It checks every sculpture again before it counts and keeps one result per player per puzzle. The day's best answer stays on the server: a player only gets it after Done.
- **The daily post** is made by Reddit's scheduler at 00:00 UTC. Two backup timers look again the same night, every run writes one line to the log, and the on/off switch needs two taps to turn off.
- **Storage** is Redis, and every key the game uses is listed in one place, with how it is cleaned up: `src/server/core/keys.ts`.

### How a day goes

```mermaid
sequenceDiagram
    participant S as Scheduler
    participant R as Server
    participant P as Player
    S->>R: 00:00 UTC
    R->>R: make today's post
    P->>R: opens the card, taps Play
    R-->>P: today's block, its goal and the board
    P->>P: chips, undoes, chips again
    P->>R: Done, with the sculpture
    R->>R: checks it again, stores the result
    R-->>P: medal, place, streak and everyone's sculptures
    P-->>R: Share (only if they want to)
```

### How the puzzles are made

Every puzzle is made ahead of time, by our own code on our own computer. Nothing is generated while the game runs, and no AI service is used.

```mermaid
flowchart LR
    shapes["61 hand-drawn<br/>shadow shapes"] --> pairs["Pairs of shapes,<br/>dull ones thrown out"]
    pairs --> best["The smallest sculpture,<br/>found and proven"]
    best --> level["How hard it is:<br/>200 careless plays"]
    level --> days["The weekday<br/>for its level"]
```

- `tools/shapes.ts` is our library of 61 shadow shapes: arch, key, heart, rocket, castle, chair, cup and more.
- `tools/solver.ts` is the search. A quick carver plays each puzzle thousands of times and keeps its best sculpture; a complete search then proves that nothing smaller exists. It grows the sculpture one touching cube at a time, so it is always in one piece. Every daily goal of the contest is proven.
- `tools/difficulty.ts` measures how hard a puzzle is. "Careless play" chips any cube that can go until nothing can, 200 times; how far above the goal that ends sets the level: under 1 is too easy, 1 to 2 medium, 2 to 3.5 hard, more is very hard.
- `tools/build-puzzles.ts` writes the daily list; `tools/build-answers.ts` writes one best sculpture per day for the server.

## Tested like a product

- **Before anyone saw a change**, our own checks ran in a hidden browser (`tools/preview/`): pictures of every screen by day and by night; a moment-by-moment film of a first opening on a slow connection (`first-look.mjs`); a check that a normal opening never blinks (`blink-check.mjs`); a check that sound only starts after the speaker button (`sound-check.mjs`); the card's speed (`speed.mjs`, Reddit asks for under a second); and every odd situation on purpose: no connection, not logged in, a phone that cannot draw 3D, an old post.
- **59 unit tests** on the rules, the medals, the streak, the board, the stored keys and the daily list.
- **On real phones after every step**, iPhone and Android, inside the Reddit app.
- **A week of real daily posts**, 30 Nov to 7 Dec 2026, played every day by the team and by friends who had never seen the game before.

### What the players changed

The final version is shaped by their notes:

- Medals exactly one cube apart: gold at the goal, silver one above, bronze two.
- A celebration of their own for silver and bronze, not only for gold.
- The two shadows named in the order of the walls, left first, so phone and desktop agree.
- A speaker button that stays silent when you switch sound on.
- Small pictures on the board that keep room around even a whole block.
- A loading screen in the color of the day.
- A pinned Results comment that invites players to say how they carved theirs.

Earlier rounds of play brought messages that fade by themselves, shorter words everywhere, an explanation for cubes that hang sideways, no yellow on a touched cube, and a feed card that is never empty on a first opening.

## Fair play and privacy

- The server checks every sculpture again before it counts, and keeps one result per player per puzzle.
- The game calls no outside website and uses no AI service while it runs.
- What the game stores about a player (results, streak, medals, settings) is forgotten 30 days after they were last here.
- When a post or a shared comment is deleted, everything stored for it is removed at once. Reddit does not tell a game when an account is deleted, so a nightly check removes the puzzles of makers whose account is gone; whatever else was stored for that account goes with the 30 days.
- The best answer of every day is not in this repository, the same way it is not in the page. `tools/build-answers.ts` makes it again in a few seconds (see below).

## For moderators

Umbra needs no settings. Once it is installed in a community:

- It makes today's post once, by itself.
- **"Umbra: daily posts on / off"** in the community's menu: while it is on, a new post appears every day at 00:00 UTC. Turning it off takes two taps within a minute, so a stray tap cannot stop the daily posts.
- **"Umbra: make today's post"** makes today's post if it is missing, and opens it.
- A puzzle made by a player is a normal post from the game's account with the maker's name in its title. Remove it like any other post, and the game forgets everything it stored for it.

## Run it yourself

You need [Node.js](https://nodejs.org/) 24 or newer.

```bash
npm install

# The best answer of every day is kept out of this repository, the same way it is
# kept off the page. Our own search makes it again, exactly, in about 5 seconds:
node --import ./tools/resolve-ts.mjs tools/build-answers.ts

npm run test:unit    # the 59 tests
npm run test:types   # TypeScript
npm run lint
npm run build        # the page and the server, into dist/
```

To play it on Reddit you need a Reddit account and a Devvit app of your own (see [Reddit's developer docs](https://developers.reddit.com/docs/)). Put your app's name in `devvit.json` in place of `play-umbra`, then `npx devvit login` and `npm run dev` to playtest it in your own test community.

To build the daily puzzles again from the shape library (slow: proving the goals takes time):

```bash
node tools/build-puzzles.ts
node --import ./tools/resolve-ts.mjs tools/build-answers.ts
```

<details>
<summary><b>Where everything is</b></summary>

```text
src/
  client/              the page inside the post
    splash.html, .ts     the card in the feed
    game.html, .ts       the game: the room, the marble, the board
    make.ts              drawing a puzzle of your own
    thumb.ts             the small pictures on the board
    medal.ts             the medals
    theme.css            every color by name, by day and by night
    card/ fonts/ sounds/ textures/
  server/              answers the page's requests
    index.ts             the server (Hono)
    routes/              api, cron (the daily post), menu, make, triggers, track
    core/                keys (all storage in one place), post, tidy, forget
  shared/              the rules, used by page and server, each with its tests
    puzzle, carver, result, board, streak, flair, share, daily, dailyPuzzles, ...
tools/
  shapes.ts            61 hand-drawn shadow shapes
  solver.ts            the search and the proof
  difficulty.ts        careless play, to measure how hard a puzzle is
  build-puzzles.ts     the daily list
  build-answers.ts     one best sculpture per day, for the server
  preview/             our checks in a hidden browser
  design/              renders the feed card, the icon and the loading stones from the game's own scene
assets/icon.png        the app's icon
devvit.json            the app's settings on Reddit
```

</details>

## Credits

- Marble: "Marble 021" from [ambientCG](https://ambientcg.com/a/Marble021), CC0.
- Typeface: [Figtree](https://github.com/erikdkennedy/figtree) by the Figtree Project Authors, SIL Open Font License 1.1 (the licence text ships with the game).
- Sounds: six recordings from [Freesound](https://freesound.org/), all CC0, by kevinklang, Sheyvan, insanity54, NistuGgner, Tairblenn and j1987.
- Music in [the video](https://youtu.be/8ZN1TvRRoNg): "Pease Porridge Hot", from YouTube's Audio Library (no attribution required).
- Everything else in the game, the feed card, the icon, the medals and the small drawings, is drawn or rendered by our own code.
- Started from Reddit's three.js template for Devvit Web.

Shadow puzzles have a history: in ".projekt" (2018) you place cubes on an empty floor to match two silhouettes. Umbra turns that around: you **carve** a full block instead of building, the sculpture must **stay standing in one piece** (which is what makes "fewest cubes" a real puzzle), everyone gets **the same block each day**, you see **everyone else's sculpture**, and players **draw puzzles for each other**.

## License

© 2026 the Umbra authors. All rights reserved: the code is here to be read. See [LICENSE](LICENSE). The parts that come from Reddit's template are under the BSD 3-Clause licence: [LICENSE-devvit-template.md](LICENSE-devvit-template.md).

<div align="center">
<br>
<sub>Made for Reddit's Game of the Day Hackathon, November and December 2026.</sub>
</div>
