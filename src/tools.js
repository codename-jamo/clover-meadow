// Gear, carriers, tools, critters and machines you buy in the Garden Shed.
// All the balancing numbers live here.
//
// Money: ordinary clovers sell at the shed (1 Luck each in the Backyard;
// Clover Bundles raise that). Lucky clovers go straight into your pocket
// (LUCK in main.js). Clearing a plot pays a bonus.
//
// Pacing (see docs/DESIGN.md): the Backyard pays ~50,000 Luck if you clear it
// all. Everything below costs ~14,000 and unlocking the Wildflower Meadow
// costs 30,000, so you can afford both when the Backyard is mostly cleared,
// after 45-60 minutes. Higher levels of each item arrive with later meadows.
//
// Prices: a tool either lists every level's price in `costs`, or uses
//   base   = price of level 1
//   growth = each level costs this many times more than the last

// What you carry clovers in. You start with just your hand: one clover at a time.
export const CARRIERS = [
  { name: 'Your Hand',     icon: '✋', cap: 1 },
  { name: 'Pockets',       icon: '👖', cap: 3 },
  { name: 'Teacup',        icon: '☕', cap: 6 },
  { name: 'Paper Bag',     icon: '🛍️', cap: 12 },
  { name: 'Little Basket', icon: '🧺', cap: 25 },
  { name: 'Wicker Basket', icon: '🧺', cap: 50 },
  { name: 'Big Basket',    icon: '🧺', cap: 100 },
  { name: 'Wheelbarrow',   icon: '🛒', cap: 250 },
  // Later meadows: Garden Cart 600, Hay Wagon 1500.
];

// How you pick by hand, from bare hands up to a garden rake.
export const GEAR = [
  { name: 'Bare Hands',    radius: 0,    rate: 0, hold: false, desc: 'pick one clover per click' },
  { name: 'Quick Fingers', radius: 0,    rate: 2, hold: true,  desc: 'hold the button to keep picking (2 a second)' },
  { name: 'Garden Gloves', radius: 0,    rate: 4, hold: true,  desc: 'hold to keep picking (4 a second)' },
  { name: 'Both Hands',    radius: 0.15, rate: 4, hold: true,  desc: 'grab a couple at a time (0.15 m)' },
  { name: 'Hand Rake',     radius: 0.3,  rate: 4, hold: true,  desc: 'rake up clovers within 0.3 m of the dot' },
  { name: 'Garden Rake',   radius: 0.6,  rate: 5, hold: true,  desc: 'rake up clovers within 0.6 m' },
  // Later meadows: Scythe, Golden Scythe, Fairy Sickle.
];

// The push mower: mows a strip in front of you as you walk. Width per level.
export const MOWER_WIDTH = [0, 0.6, 0.8, 1.0, 1.25];
// Its grass catcher: the mower fills this, not your carrier. Clovers per level.
export const MOWER_BAG = [0, 400, 650, 1000, 1500];

// The big goal of the Backyard.
export const UNLOCK_WILDFLOWER = 30000;

const nextName = (list) => (l) => (l < list.length - 1 ? `Next: ${list[l + 1].name}` : list[l].name);

export const TOOLS = [
  {
    id: 'carrier', startsOwned: true, name: 'Something to Carry', icon: '🧺', max: CARRIERS.length - 1,
    costs: [2, 5, 12, 30, 80, 200, 600],
    blurb: 'Carry more clovers before you have to walk back and sell.',
    title: nextName(CARRIERS),
    effect: (l) => `${CARRIERS[l].name}: holds ${CARRIERS[l].cap}`,
  },
  {
    id: 'gear', startsOwned: true, name: 'Gathering Gear', icon: '🧤', max: GEAR.length - 1,
    costs: [8, 25, 60, 150, 400],
    blurb: 'Pick ordinary clovers faster by hand.',
    title: nextName(GEAR),
    effect: (l) => `${GEAR[l].name}: ${GEAR[l].desc}`,
  },
  {
    id: 'price', startsOwned: true, name: 'Clover Bundles', icon: '🎀', max: 4, base: 25, growth: 2.2,
    blurb: 'Tie your clovers into pretty bundles: they sell for more.',
    title: (l) => `level ${l} / 4`,
    effect: (l) => `${toolStats({ price: l }).sellPrice} Luck per clover`,
  },
  {
    id: 'boots', name: 'Lucky Boots', icon: '👢', max: 4, base: 10, growth: 1.6,
    blurb: 'Walk and run faster.',
    effect: (l) => `${Math.round(toolStats({ boots: l }).speed * 100)}% speed`,
  },
  {
    id: 'magnifier', name: 'Magnifying Glass', icon: '🔍', max: 4, base: 20, growth: 1.75,
    blurb: 'Lucky clovers nearby glint, even ones buried in clumps.',
    effect: (l) => {
      const s = toolStats({ magnifier: l });
      return `a glint every ~${Math.round(s.glintEvery)}s within ${s.glintRange} m` +
        (s.glintCount > 1 ? `, ${s.glintCount} at once` : '');
    },
  },
  {
    id: 'pouch', name: 'Seed Pouch', icon: '🌱', max: 2, base: 100, growth: 2.0,
    blurb: 'Scatter lucky seeds: more lucky clovers grow out in the open.',
    effect: (l) => `${toolStats({ pouch: l }).slots} lucky clovers growing`,
  },
  {
    id: 'ladybug', kind: 'critter', name: 'Ladybug', icon: '🐞', max: 3, base: 150, growth: 2.2,
    blurb: 'Munches clovers near you (she loves clumps!) and flies them to the stand to sell. Press L in a plot to send her to work it. She leaves the lucky ones for you.',
    effect: (l) => `${l} ladybug${l === 1 ? '' : 's'}`,
  },
  {
    id: 'mower', kind: 'machine', name: 'Push Mower', icon: '🌀', max: MOWER_WIDTH.length - 1,
    costs: [500, 1200, 2800, 6000],
    blurb: 'Press Q to push it. It mows a strip in front of you as you walk, into its own big grass catcher. Both hands are on the handle, so you can\'t pick ordinary clovers while mowing (lucky ones, yes). It never cuts lucky clovers.',
    title: (l) => (l ? `level ${l} / ${MOWER_WIDTH.length - 1}` : 'not owned'),
    effect: (l) => `mows a ${MOWER_WIDTH[l]} m strip · catcher holds ${MOWER_BAG[l]}`,
  },
];

export const toolCost = (tool, level) =>
  (tool.costs ? tool.costs[level] : Math.round(tool.base * tool.growth ** level));

// Turn tool levels into the numbers the game uses.
export function toolStats(levels) {
  const g = Math.min(levels.gear || 0, GEAR.length - 1);
  const c = Math.min(levels.carrier || 0, CARRIERS.length - 1);
  const m = levels.magnifier || 0, b = levels.boots || 0, p = levels.pouch || 0;
  return {
    gear: GEAR[g],
    carrier: CARRIERS[c],
    capacity: CARRIERS[c].cap,               // clovers you can carry
    sellPrice: 1 + 0.25 * (levels.price || 0), // Luck per clover at the shed
    reach: 3.2 + 0.1 * g,            // metres
    glintEvery: 16 * 0.8 ** m,       // seconds between hint glints
    glintRange: 12 + 3 * m,          // metres
    glintCount: 1 + Math.floor(m / 3),
    speed: 1 + 0.12 * b,             // walking speed multiplier
    slots: 16 + 4 * p,               // lucky clovers out in the open
    ladybugs: levels.ladybug || 0,
    mowerWidth: MOWER_WIDTH[Math.min(levels.mower || 0, MOWER_WIDTH.length - 1)],
    mowerBag: MOWER_BAG[Math.min(levels.mower || 0, MOWER_BAG.length - 1)],
  };
}
