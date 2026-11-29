# Umbra

**A daily carving puzzle for Reddit.** A block of marble stands in the corner of a
room. Two shadows are painted on the walls. Chip cubes away until as little stone
as possible is left, without breaking either shadow.

One puzzle a day, the same for everyone. No timer, no way to lose, a new block
every day at 00:00 UTC.

Built for Reddit's Game of the Day hackathon with Devvit Web.

## How to play

1. **Tap a cube to chip it away.** Drag to turn the room and look from every side.
2. **Both shadows must stay whole.** Each wall shows the shadow the sculpture has
   to keep casting on it. If a cube is the last one holding a square of shadow,
   it will not come off: the square on the wall lights up to show why.
3. **The sculpture must stay in one piece that stands on the floor.** Cubes hold
   on to each other face to face, so a cube may hang sideways from its
   neighbour. If a chip would let a part fall off, the game shows you which part
   and puts the cube back.
4. **Fewest cubes wins.** Undo as often as you like. When you are happy, tap
   **Done**. That is your one answer for the day.

A small hint glows on a cube that can safely go if you have not moved for a few
seconds, and "How to play" under the buttons shows the four rules with pictures.

### Your result

- **Goal:** the fewest cubes we know of for that puzzle. Reach it for a
  **gold** medal, one or two cubes more is **silver**, three more is **bronze**.
- The best possible answer is called the **Perfect cut**. If a player finds a
  smaller sculpture than ours, theirs becomes the new goal for everyone.
- **Day streak:** finish the daily puzzle on days in a row.
- **The board:** where you stand among today's players. One sculpture stands in
  its room with both shadows on the walls, and under it a strip of small
  pictures holds everyone's sculptures. Tap a picture and that sculpture takes
  the stand; "See" on the Perfect cut puts the best known answer there. Many
  different sculptures cast the same two shadows, and seeing how others did it
  is half the fun.

## What changes every day

- A new pair of shadows with its own name (for example "House & Tree"), in a
  room painted in that weekday's colour.
- The week gets harder: Monday and Tuesday are medium, Wednesday is hard,
  Thursday and Friday are hard on a bigger block (5 x 5 x 5 instead of 4 x 4 x 4),
  Saturday and Sunday are very hard.
- Every puzzle is built and solved ahead of time by our own code, so every one
  is solvable and its goal is known.

## Made for Reddit

- **A card in the feed** that shows the game in small: five stones in a corner
  and the shadows they cast, on a slab of marble in the day's colour. For a
  player who has not started, one stone breaks off, comes softly back and breaks
  off again. The card says how many have played today and the fewest cubes so
  far, and tells a returning player where they stand: "Continue", or their
  medal, place and streak. On a wide screen the day's two shadows hang beside
  the room.
- **Make your own puzzle.** Draw two shadows on a 3 x 3, 4 x 4 or 5 x 5 grid.
  The game checks that it can be solved and is not dull, and it becomes its own
  post with your name on it for everyone to carve. No free text: a puzzle is
  only two drawings. Each one is a normal Reddit post, so it can be reported
  and removed like any other, and its maker can delete it from inside the game.
- **A badge next to your name** (user flair) in the community for your streak
  and medals.
- **Share my result**: one optional, clearly labelled button. It posts a comment
  with your result under a pinned "Results" comment.
- **Join the community**: one quiet line on the board opens the community, where
  Reddit's own Join button is, so tomorrow's block shows up in your feed. It is
  offered once. Neither sharing nor joining is ever needed to play, and the game
  never asks anyone to vote.
- **Day and night.** The game follows a light or dark Reddit: a bright gallery
  by day, a lamp-lit one with a wooden floor by night. It can also be chosen by
  hand in the settings.
- **Quiet by default.** Six short recordings of real stone, glass and gravel.
  Sound is off until the player turns it on.
- **Play tracking** with Reddit's Journeys: ready, start, progress and finish.

## For moderators: running Umbra in a community

Umbra needs no settings. After it is installed in a community:

- It makes today's post once, by itself.
- **Daily posts:** open the community's menu and choose **"Umbra: daily posts on /
  off"**. While it is on, a new Umbra post appears every day at 00:00 UTC. It is
  off until a moderator switches it on.
- **"Umbra: make today's post"** in the same menu makes today's post if it is
  missing, and opens it.
- A puzzle made by a player is a normal post from the game's account with the
  maker's name in its title. Remove it like any other post; the game then forgets
  everything it stored for it.

Good to know while the app is not yet approved by Reddit: a result shared by a
player other than the app's owner is posted from the game's account with the
player's name in front, and play tracking (Journeys) is answered but not
recorded. Both are how Reddit treats every unapproved app; nothing in the game
has to change once it is approved.

To report a problem with the game, message the moderators of the community it
runs in.

## Fair play and privacy

- The server is the referee. It checks every sculpture again before it counts
  and keeps one result per player per puzzle.
- The game calls no outside website and uses no AI service while it runs.
- What the game stores about a player (results, streak, medals, settings) is
  forgotten 30 days after they were last here.
- When a post or a shared comment is deleted, everything stored for it is removed
  at once. Reddit does not tell a game when an account is deleted, so a nightly
  check removes the puzzles of makers whose account is gone; whatever else was
  stored for that account goes with the 30 days.

## How it is built

- [Devvit Web](https://developers.reddit.com/) 0.15: `src/client` is the page
  inside the post, `src/server` answers its requests, `src/shared` holds the
  rules of the game used by both.
- [three.js](https://threejs.org/) for the room and the marble, plain HTML and
  CSS for everything around it, [Hono](https://hono.dev/) on the server, Redis
  for storage, TypeScript throughout.
- Two views: `splash.html` is the card in the feed (taps only), `game.html` is
  the full game.
- The daily post is made by a scheduled task at 00:00 UTC.
- The rules of the game (`src/shared`) are plain functions with unit tests.

### Commands

- `npm install`, then `npm run dev`: playtest live on Reddit in a test community.
- `npm run build`: build client and server.
- `npm run test:unit`, `npm run test:types`, `npm run lint`: checks.

## Credits

- Marble: "Marble 021" from [ambientCG](https://ambientcg.com/a/Marble021), CC0.
- Typeface: Figtree by the Figtree Project Authors, SIL Open Font License 1.1
  (the licence text ships with the game).
- Sounds: six recordings from Freesound, all CC0, by kevinklang, Sheyvan,
  insanity54, NistuGgner, Tairblenn and j1987.
- Every other picture in the game (the feed card, the icon, the medals, the
  small drawings) is drawn or rendered by our own code.

## Where the idea comes from

Shadow puzzles have a history: in ".projekt" (2018) you place cubes on an empty
floor to match two silhouettes. Umbra turns that around and adds what makes it a
daily game for a community: you **carve** a full block instead of building, the
sculpture must **stay standing in one piece** (which is what makes "fewest cubes"
a real puzzle), everyone gets **the same block each day**, you can see
**everyone else's sculpture**, and players **draw puzzles for each other**.
