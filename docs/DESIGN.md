# Clover Meadow (working title) — 3D design doc

A cozy first-person game about walking through big, wind-swept clover fields
and finding the lucky ones. Spotting a four-leaf clover among thousands of
three-leaf ones is the core skill; Luck, upgrades, critter helpers, new
meadows and a collection book turn that into a long-term progression that
ends with the legendary Hundred-Leaf Clover.

This is a separate project from the 2D phone game "Lucky Patch"
(`Desktop\Clover Patch`). It reuses that game's ideas, not its code.

Target: **Steam (Windows first)**.

## Decisions so far (from the design interview)

| Topic | Decision | Why |
|---|---|---|
| Camera | First person | Feels like really searching a field; makes each find personal. |
| Picking | Crosshair dot + click | Simple and fast. You must spot the clover yourself; nothing outlines it. |
| Engine | Web 3D (Three.js), wrapped as a desktop app for Steam | Claude can run and play-test it directly. Port to Unity only if a real need appears (consoles, performance). |
| Art | Stylized low-poly, soft colors | Runs well with tens of thousands of clovers; all art can be made in code. |
| Upgrades & helpers | Visible critters and held/worn tools | You *see* the ladybug, bunny and bees working; upgrades are things you carry. |
| Sessions | Long sit-down sessions | Active play is the main source of Luck. Offline progress is small (a "welcome back" bonus, not the main engine). |
| Machines | **Cut** (Dec 2026) | The Push Mower turned it into a lawn-mower simulator. Critters you feed do the bulk clearing instead. See "Progression rework". |
| Hand tools | A **switchable set** (keys 1–5); each bought once, then upgraded | Every tool does a different job and is visible in your hand. No sprint-and-vacuum. |

## Core loop: gather, sell, clear plots (built)

Inspired by "dig through the haystack, sell the hay, hunt the needles" games:

1. **Gather** ordinary three-leaf clovers. You start with **just your hand:
   one clover at a time**, picked with a click. Better **Gathering Gear**
   lets you hold the button, then grab or rake up everything around the
   dot. Soon the **Push Mower** (Q) and the **Ladybug** do most of the
   clearing.
2. **Sell** at the **Clover Stand**, a striped market stall beside the
   Garden Shed: walk up, face it and press **E** to sell what you're
   carrying (1 Luck per clover to start). Nothing sells by itself. The shed
   next door is only the shop (press E there to spend Luck). Both stand on a
   small mowed lawn (4.5 m around each, lighter green, no tall grass) just
   outside the plot grid, so every trip to sell is a real walk.
   **Something to Carry** upgrades your hand to pockets, a teacup, a paper
   bag, baskets and a wheelbarrow.
3. **Lucky clovers are the needles.** Four-leaf = 20 Luck, five-leaf = 100,
   paid straight away (they don't take basket space). Some grow out in the
   open; others are **buried under clumps**: tall, dark, bushy mounds. Clear
   the whole clump to uncover what's beneath. Each plot has 6 clumps, and 2
   of them hide a lucky clover (the other 4 are just clumps).
4. **Plots.** The Backyard is a 40 m × 40 m square of 16 plots (10 m × 10 m);
   clovers grow only inside the string lines, with rough grass outside them.
   The plots are marked with string and stakes and named like a map (B2, C4…). The top of
   the screen shows which plot you're in and how cleared it is. Gather 90% of
   a plot's clovers to clear it: you get a bonus of 0.25 Luck per clover in
   the plot, a golden flag goes up in the middle, and any lucky clovers still
   buried there pop up.
5. Cleared ground stays cleared. When every plot is cleared, the shed offers
   **Regrow the meadow** (free) with fresh lucky clovers in the clumps. This
   is a stand-in until Replant/prestige is designed.

6. **The goal:** unlock the next meadow. The shed's top row is "Wildflower
   Meadow: 30,000 Luck", and a small HUD pill shows how close you are.
   (Unlocking works; the meadow itself comes in a later update.)

**Backyard numbers (Dec 2026, first guess, to tune by playing):** ~28,700
clovers in a 26 m radius. Selling them all pays ~28,700–57,000 Luck
depending on Clover Bundles, plus ~7,000 in plot bonuses and a few thousand
from lucky clovers. The shed sells ~14,000 Luck of upgrades and the unlock
costs 30,000, so you can afford both when the Backyard is mostly cleared.
Measured: the first Push Mower (0.6 m) mows ~12 clovers per metre walked,
about 30 a second, so the carrier and the walk back to the stand set the pace.

**Feel:** clovers are drawn 1.3× life size and packed so leaf tips may touch
(stems stay apart). Picking by hand snaps to the clover nearest the dot
(10 cm of slack), lucky clovers have a generous click area, and the dot
opens into a ring whenever something pickable is under it.

## Progression rework (agreed Dec 2026, not built yet)

Playtesting showed two problems: once the Push Mower arrives the game
becomes "mow, walk back, sell, buy a wider mower" for 40 minutes, and lucky
clovers (20 Luck) are pocket change next to a mower catcher (1,500+). This
rework replaces the machines with **hand tools you switch between** and
**critters you feed from gardens grown in cleared plots**. It supersedes the
"Automation ladder" and "Push Mower" sections below.

### 1. Hand tools: a switchable set

You carry a tool belt and switch with the number keys. Each tool is bought
once in the shed, then has 2–3 upgrades that make it better at its own job
(not a different tool). The one you hold is drawn in your hand with its own
little animation, like the Magnifying Glass. Every tool has a catch, so you
choose by situation rather than always using the newest.

| Tool | How it works | The catch | Good for | Upgrades improve |
|---|---|---|---|---|
| **Hands** (free) | Click one clover, exact | Slow | Lucky clovers, tight spots between rocks | (none) |
| **Garden Gloves** | Hold to pluck a steady stream where you aim | Can't run while plucking | Tidying a plot's edges | Pluck rate |
| **Hand Rake** | Drag in short strokes; clovers gather into a small **pile**; one click scoops the pile into your carrier | Two steps, short reach | Small patches | Reach, pile size |
| **Garden Rake** | Hold to draw back, release to sweep a wide arc in front of you, leaving a big pile | Must stand still to swing; short recovery after each swing | Open ground | Arc width, recovery time |
| **Trowel** | Dig at a clump: a few clicks, dirt flies, what's buried pops up | Only works on clumps | Clumps become a little dig, not something you run over | Clicks per clump |
| **Shears** (Wildflower) | Snip flowers / tall grass hiding clovers | Gathers nothing itself | Revealing hidden spots | Snip size |

Notes:
- Raking means stopping: you stand, sweep, scoop. Piles let you see the
  haystack heap up, and give critters something to fly to.
- No tool ever takes a lucky clover. Any tool can still click one.
- Carriers ("Something to Carry") stay as they are.
- Later meadows add new tools to the belt rather than replacing old ones
  (Scythe, Golden Scythe, Fairy Sickle are open to the same treatment).

### 2. Critters need food, and food grows in cleared plots

Critters are the automation, but you manage them instead of driving a
machine. Each has an **energy meter**: working uses it up, feeding fills it.

- **Clearing a plot turns it into ground you can use.** In a cleared plot
  you can plant a **garden bed** (seeds bought in the shed with Luck).
- **Crops grow while you hunt.** Plant, go look for lucky clovers, come back
  to harvest, feed. The wait is the time you spend spotting.
- **Each critter eats its own food:**

  | Critter | Food | Meadow |
  |---|---|---|
  | Ladybug | Dandelions / marigolds (nectar) | Backyard |
  | Bunny | Carrots, lettuce | Wildflower |
  | Bees | Flower beds; they work near where you plant them | Hillside |
  | Hedgehog | Berries or mushrooms | Moonlit |
  | Fairies | Moonflowers | Fairy Ring |

Keeping it from becoming a chore:
- One feeding lasts several minutes of work, not seconds.
- Running out is a gentle nudge (she gets sleepy and rides on your
  shoulder, still nibbling a little), never a punishment.
- Feeding feels good: the critter perks up, munches, does a happy hop.
- Cut a step: a **trough / hutch** beside a garden that critters eat from on
  their own, so you stock it instead of hand-feeding each one (to decide).

### 3. Lucky clovers drive progression

Ordinary clovers (sold at the stand) pay for basics: seeds, carriers, tool
upgrades. **Lucky clovers** pay for what matters: new critters, rare seeds,
new tools and the next meadow. Spotting stays essential however much the
critters clear. (Exact form to decide: Luck from lucky clovers only, a
separate currency, or Clover Book milestones.)

### 4. Plots matter (ideas, to decide)

- Plots open in stages (overgrown or fenced until you open them).
- Some plots hide something special: a five-leaf patch, a critter's home,
  a buried item.
- A meadow's goal becomes "find / clear these" rather than a Luck total.

### Removing what's built

- **Push Mower**: delete `src/mower.js`, the Q key, its shop entry, the
  catcher in the HUD and its save field.
- **Gathering Gear** ladder (Quick Fingers → Garden Rake as radius/rate
  numbers): replaced by the tool belt above.
- **Ladybug**: stays; gains an energy meter and nectar food.
- Prices and the 30,000 unlock need retuning once the above is in.

## Pillars

1. **The joy of spotting.** Finding a four-leaf should always feel like a
   little win. Upgrades and automation clear the ordinary clovers, but
   spotting and picking the lucky ones always stays with the player.
2. **A living meadow.** Wind rolls across the field in waves, critters
   wander, light changes. Walking around should feel nice on its own.
3. **Steady, visible growth.** Every upgrade changes something you can see
   or feel (speed, glints, helpers, new places).

## Clovers

| Kind | Base Luck | Notes |
|---|---|---|
| Three-leaf | 1 (when sold) | The haystack. Gather into your basket, sell at the Clover Stand. |
| Four-leaf | 20 | The main find. |
| Five-leaf | 100 | Rarer. |
| Six-leaf | 500 | Unlocked by later meadows. |
| Seven-leaf | 3,000 | Very rare. |
| Shiny (any) | ×3 | Faint shimmer on the leaves. |
| Golden (any) | ×20 | Glows softly; rare event. |

**Decoys** (later meadows): a torn leaflet that makes a three-leaf *look* like
four, and a neighbour's stray leaf lying on top of a three-leaf. Picking a
decoy costs nothing but time and gives a funny line.

## Tools (held / worn upgrades, bought with Luck)

- **Magnifying Glass** — occasional *glints* above nearby lucky clovers.
  Higher levels: more often, wider range. (The first slice has a free,
  weak version so new players get a hint.)
- **Lucky Boots** — walk faster.
- **Kneeling Pad** — crouching (C) is faster and lets you see further down.
- **Gathering Gear** and **Bigger Basket** — see the core loop above.
- **Lantern** — needed in the Moonlit Field; lucky clovers faintly glow in its light.
- **Seed Pouch** — more lucky clovers growing in each meadow at once.

## Progression across meadows (agreed Dec 2026)

Decisions:

1. **Meadow lengths** for a ~10 h game: Backyard 45–60 min, Wildflower
   Meadow ~1.5 h, Windy Hillside ~2 h, Moonlit Field ~2.5 h, Fairy Ring
   ~3 h. The Backyard shrinks from ~87,000 clovers to roughly 20–30,000;
   later meadows get bigger.
2. **You keep everything** when you move on (gear, critters, machines), and
   each meadow pays more per clover (Backyard 1, Wildflower 5, Hillside 25,
   Moonlit 125, Fairy Ring 625), so old gear stays useful. **Plus**
   meadow-specific gear that only matters in one place (e.g. Lantern at
   night).
3. **Old meadows regrow** and you can go back anytime (their lucky clovers
   still count for the Clover Book).
4. **Leaving a meadow costs Luck**: "Unlock the Wildflower Meadow: N Luck"
   is the big goal of each meadow. Tuned so you can afford it at about the
   time the meadow is mostly cleared.
5. **Replant is New Game+**, only after the ending.
6. **Hand-clearing becomes obsolete.** Picking by hand is only how you
   start. The haystack is cleared mostly by **automation**: tools you use,
   critters that work near you, and vehicles/machines. *Your* job shifts to
   spotting and picking the lucky clovers that the automation uncovers
   (automation never takes a lucky clover): automate the haystack, never
   the needles. The first pillar above says the same.

### Automation ladder (superseded by "Progression rework" above: no machines)

| Meadow | Tools (you use) | Critters (work near you) | Machines / vehicles (work on their own) |
|---|---|---|---|
| Backyard | hands → gloves → rakes | Ladybug (eats clovers, digs clumps, sells) | Push Mower: clears a strip as you walk |
| Wildflower | Scythe, Flower Shears (cut away flowers hiding clovers) | Bunny: bigger appetite, roams a whole plot | Robo-Mower: mows one plot at a time by itself |
| Windy Hillside | Golden Scythe | Bee swarm: sweeps a circle, flies to its hive | Riding Mower you drive; Wind Net (hillside gear) |
| Moonlit Field | Lantern (night gear) | Hedgehog: works only at night | Tractor + Hay Wagon: clears and hauls whole plots |
| Fairy Ring | Fairy Sickle | Fairies: whole meadow, slowly | Combine Harvester: the final machine |

Selling also automates: a **Delivery Cart** upgrade (Wildflower) carries
what critters and machines collect to the Clover Stand, so you only walk back to
spend Luck.

## Critters (visible helpers)

- **Ladybug** (built) — eats clovers near you, clumps first, and flies them
  to the Clover Stand to sell. Leaves lucky clovers for you.
- **Bunny**, **Bees**, **Hedgehog**, **Fairies** — see the ladder above.

Critters work while you play, plus a small offline "welcome back" bonus.

## Meadows

1. **Backyard** — small, sunny, a fence and a garden shed (the upgrade shop).
2. **Wildflower Meadow** — flowers hide clovers; first decoys.
3. **Windy Hillside** — strong gusts flatten the clovers in waves; leaves flip.
4. **Moonlit Field** — night; Lantern required.
5. **Fairy Ring** — mushrooms, magic, six/seven-leaf clovers; leads to the ending.

## Clover Book

A collection book with pages per meadow and per clover type (plus shiny and
golden variants). Completing pages gives permanent bonuses (e.g. +5% Luck).

## Replant (prestige)

A **New Game+** after the ending (agreed): **Replant** the meadows, Luck and
tools reset, you earn **Seeds** based on what you found. Seeds buy permanent perks (more lucky
clovers per field, critters start sooner, golden chance).

## Ending

After roughly 10–12 hours, the Fairy Ring reveals the **Hundred-Leaf Clover**:
a final, special walk to find it, then credits and an endless "keep playing" mode.

## Technical notes (plain language)

- **Instancing**: the thousands of clovers are one shape drawn many times by the
  graphics card in a single go, each copy with its own position, size, turn and
  shade. That's why 50,000 clovers can run smoothly.
- **Wind**: a tiny program on the graphics card bends each clover a little
  based on where it is and the time, so gusts roll across the field as waves.
- **Picking**: when you click, the game checks which lucky clover is closest
  to the line from your eye through the crosshair, within arm's reach. The
  dot has to be on the lucky clover's own leaves; aiming at a neighbour misses.
- **No overlapping**: every clover gets its own little space (its leaves
  never touch another clover's). A lucky clover takes the place of an
  ordinary clover, which is tucked away and comes back when the lucky one is
  picked, so you can always count the leaves.
- **Running it**: double-click `Play.bat` (uses Python, already installed) or,
  for Claude, the `meadow` server in `.claude/launch.json`.
- **Steam later**: the game will be wrapped into a normal Windows app
  (Electron, NW.js or Tauri — decided later) and Three.js will be copied into
  the project so it works fully offline. Right now Three.js loads from the internet.

## First playable slice (built)

- One meadow (the Backyard, ~50 m across) ringed by low-poly trees and hills.
- ~28,700 three-leaf clovers, grass tufts and white clover blossoms, all
  swaying in rolling wind.
- 16 hidden lucky clovers at a time (24 with the Seed Pouch) (mostly four-leaf, some five-leaf).
  Picking one respawns another elsewhere.
- Luck counter (saved in the browser), pick sound, gentle wind sound,
  occasional glint hint.
- Controls: mouse to look, WASD to walk, Shift to run, Space to jump (about
  0.8 m), C to crouch, click to pick, E at the stand/shed, Q for the mower.
- Start/pause card has **settings** (mouse speed, invert up/down, volume;
  kept separately from the save) and, once paused, a **Copy my playtest
  stats** button: play time, Luck, finds, plots cleared and a timeline of
  every purchase / plot clear, for testers to paste back to us.
- Picked or mowed clovers leave pale cut **stubble** on the ground, so
  cleared ground and mower stripes are easy to see. The mower whirrs.
- Rocks are solid: you bump into them, step onto low ones, and can jump up
  and stand on the rest. No clovers grow under rocks.

## Garden Shed (built)

A little red-roofed shed at the edge of the Backyard, behind where you
start, with the Clover Stand (where you sell) right beside it. Walk up to
the shed, face it, press **E** to open the shop. Prices and
effects live in `src/tools.js`. These are the Backyard levels; higher levels
of each item come with later meadows.

| Item | Levels | Prices | Effect |
|---|---|---|---|
| **Wildflower Meadow** (goal) | 1 | 30,000 | Unlocks the next meadow (coming in a later update) |
| Something to Carry | 7 | 2, 5, 12, 30, 80, 200, 600 | Your Hand 1 → Pockets 3 → Teacup 6 → Paper Bag 12 → Little Basket 25 → Wicker Basket 50 → Big Basket 100 → Wheelbarrow 250 |
| Gathering Gear | 5 | 8, 25, 60, 150, 400 | Bare Hands (1 per click) → Quick Fingers (hold, 2/s) → Garden Gloves (4/s) → Both Hands (0.15 m) → Hand Rake (0.3 m) → Garden Rake (0.6 m) |
| Clover Bundles | 4 | 25 then ×2.2 | +0.25 Luck per clover sold (1 → 2) |
| Lucky Boots | 4 | 10 then ×1.6 | +12% speed |
| Magnifying Glass | 4 | 20 then ×1.75 | more frequent, wider glints (also over clumps hiding a lucky clover) |
| Seed Pouch | 2 | 100, 200 | +4 lucky clovers in the open (16 → 24) |
| Ladybug (critter) | 3 | 150 then ×2.2 | +1 ladybug |
| Push Mower (machine) | 4 | 500, 1,200, 2,800, 6,000 | mows a strip 0.6 → 0.8 → 1.0 → 1.25 m wide; catcher 400 → 650 → 1,000 → 1,500 |

Everything except the goal adds up to ~14,000 Luck.

The first minutes: pick one clover, walk it back to the Clover Stand, press E to
sell it for 1 Luck; two trips buys Pockets, then Quick Fingers, Teacup, and
so on. Around 500 Luck the Push Mower takes over from picking by hand.

## Push Mower (built; to be removed, see "Progression rework")

The first machine (`src/mower.js`). Once bought, **Q** takes it out or puts
it away. It rolls about a metre in front of you and mows a strip as you
walk, into its own **grass catcher** (holds 400 → 650 → 1,000 → 1,500 by
level, shown next to your carrier in the HUD). When the catcher is full it
stops mowing until you sell; E at the stand sells the carrier and the
catcher together. You walk 15% slower while pushing it. It never cuts lucky
clovers, and mowing a clump uncovers what's buried there.

**One or the other:** while the mower is out, both hands are on the handle,
so clicking doesn't pick ordinary clovers (no double-dipping with a rake).
Lucky clovers can still be clicked. Put it away (Q) to pick by hand.
(Changed after playtest feedback, Dec 2026.)

## Ladybug (built)

Bought in the shed under "Critter helpers" (3 levels in the Backyard, 150 Luck
then ×2.2; each level adds one ladybug). She is a little worker that eats the
haystack (`src/critters.js`):

1. She flies to clovers within 12 m of you and munches them, one every
   0.8 s, hopping from clover to clover. She heads for **clumps** first, so
   she digs out buried lucky clovers for you to spot and pick.
2. She never eats lucky clovers; those are always yours to find.
3. After 20 clovers her tummy is full: she flies to the Clover Stand and sells them
   (at your Clover Bundles price), a "+Luck" pops up and she comes back.
4. Eaten clovers count toward clearing plots, just like yours.
5. If you wander more than 25 m away, she stops and comes back to you.
6. **Plot jobs:** stand in a plot and press **L** to send one of the
   ladybugs that are with you to work that plot. She eats only inside it,
   however far away you go, flies her full tummy to the stand and returns to
   the plot. When the plot has nothing left she comes back to you (with a
   toast). L outside the plots calls all of them back. The plot label shows
   "🐞 working", and assignments are saved.

Measured: about 30 clovers a minute per ladybug including the trips to the
shed (2 ladybugs: 133 eaten in 2 minutes, 6 clumps opened).

## Next milestones

1. ~~Garden shed + first tools~~ (done).
2. ~~Ladybug critter~~ (done, reworked into a clover-eater).
3. ~~Smaller Backyard, new prices, Push Mower, Wildflower unlock goal~~ (done).
4. **Progression rework** (see that section): cut the mower, build the
   tool belt with visible tools, garden beds in cleared plots, ladybug
   energy + nectar, lucky clovers as the key currency.
5. Play-test and tune the Backyard's pacing (45–60 min).
6. Wildflower Meadow + travel between meadows (Bunny + carrots, Shears).
7. Clover Book screen.
8. Shiny / golden variants, decoys.
9. Replant + Seeds (New Game+).
10. Desktop wrapper, settings menu, Steam page assets.
