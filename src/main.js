// Clover Meadow — sets everything up and runs the game loop.
//
// The loop: pick ordinary clovers into your basket, carry them to the Garden
// Shed and sell them (1 Luck each), buy better gear. Lucky clovers (four- and
// five-leaf) are the rare, valuable finds: some grow out in the open, some are
// buried under thick clumps. The meadow is split into plots; clearing a plot
// pays a bonus.
import * as THREE from 'three';
import { buildWorld, heightAt, mulberry32, SHED } from './world.js';
import { Ladybugs } from './critters.js';
import { wind } from './clovers.js';
import { buildPlants, LuckyClovers } from './field.js';
import { Meadow } from './meadow.js';
import { plotIdAt } from './plots.js';
import { buildShed, buildStand, canUseShed, canUseStand, shedDoor } from './shed.js';
import { TOOLS, toolCost, toolStats, UNLOCK_WILDFLOWER } from './tools.js';
import { PushMower } from './mower.js';
import { settings, bindSettingsUI, statsReport, copyText, feedbackLink } from './settings.js';
import { HeldMagnifier } from './held.js';
import { Player } from './player.js';
import { Effects } from './fx.js';
import { Sound } from './audio.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const CLOVER_COUNT = Number(params.get('clovers')) || 28000;
const LUCK = { 4: 20, 5: 100 };   // lucky clovers pay this straight away
const SAVE_KEY = 'cloverMeadow.save.v4'; // v4: the smaller Backyard with new prices

// ---------- save ----------
const loaded = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
const save = {
  luck: loaded.luck || 0,
  basket: loaded.basket || 0,
  bag: loaded.bag || 0,          // clovers in the mower's grass catcher
  picked: loaded.picked || 0,
  found: Object.assign({ 4: 0, 5: 0 }, loaded.found),
  tools: Object.assign({ carrier: 0, gear: 0, price: 0, boots: 0, magnifier: 0, pouch: 0, ladybug: 0, mower: 0 }, loaded.tools),
  unlocked: Object.assign({ wildflower: false }, loaded.unlocked),
  meadow: loaded.meadow || null,
  ladybugSold: loaded.ladybugSold || 0,
  shopHint: loaded.shopHint || false,
  sentLadybug: loaded.sentLadybug || false,
  ladybugPlots: loaded.ladybugPlots || [], // which plot each ladybug works (-1 = with you)
  playtest: Object.assign({ sec: 0, log: [] }, loaded.playtest), // play time + a diary of milestones
};
const BUILD = '2026-12-06';
// Add a line to the playtest diary (with the play time it happened at).
function logEvent(what) { save.playtest.log.push([Math.round(save.playtest.sec), what]); markDirty(); }
let saveDirty = false, saveTimer = 0;
let startingOver = false; // set by the New game button, so nothing saves over the fresh start
function writeSave() {
  if (startingOver) return;
  save.meadow = meadow.serialize();
  save.ladybugPlots = ladybugs.assignments();
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  saveDirty = false;
}
const markDirty = () => { saveDirty = true; };
addEventListener('beforeunload', () => { if (saveDirty) writeSave(); });

// ---------- renderer, scene, camera ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.03, 1500);
scene.add(camera); // so the held magnifier (a child of the camera) is drawn
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const rng = mulberry32(20261202); // fixed, so the meadow is the same every visit
const { sky } = buildWorld(scene, rng);
const t0 = performance.now();
const { mat, clovers, field } = buildPlants(scene, rng, CLOVER_COUNT);
const buildMs = Math.round(performance.now() - t0);
buildShed(scene);
buildStand(scene);
const luckyRng = mulberry32(Date.now() & 0xffffffff);
const lucky = new LuckyClovers(scene, mat, luckyRng, field, 64);
const player = new Player(camera, canvas);
const held = new HeldMagnifier(camera);
const mower = new PushMower(scene);
const fx = new Effects(scene);
const sound = new Sound();

let loadingSave = true; // while restoring your saved meadow, stay quiet
let started = false, everLocked = false;
const meadow = new Meadow(scene, field, lucky, {
  plotCleared(plot, reward) {
    logEvent(`cleared plot ${plot.name} (${meadow.plots.filter((p) => p.done && !p.lawn).length} done)`);
    save.luck += reward;
    markDirty();
    sound.chime(true);
    toast(`Plot ${plot.name} cleared! +${reward.toLocaleString()} Luck`, 3.5);
    bumpLuck(); refreshHud();
    if (meadow.allCleared()) setTimeout(() => toast('The whole meadow is clear! Visit the shed to regrow it.', 4), 3800);
  },
  revealed(slot) {
    if (loadingSave) return;
    fx.glint(slot.pos);
    sound.chime(slot.leaves === 5);
    if (started) toast(slot.leaves === 5 ? 'A five-leaf clover was hiding in that clump!' : 'A four-leaf clover was hiding in that clump!', 2.5);
  },
});
meadow.load(save.meadow);
loadingSave = false;

// Ladybugs eat clovers near you and fly them to the shed to sell.
const ladybugs = new Ladybugs(scene, meadow, (bug, count) => {
  const earned = count * stats.sellPrice;
  save.luck += earned;
  save.ladybugSold = (save.ladybugSold || 0) + count;
  markDirty();
  bumpLuck(); refreshHud();
  const near = Math.hypot(bug.pos.x - player.pos.x, bug.pos.z - player.pos.z) < 25;
  if (near) { sound.tink(); floatText(`+${+earned.toFixed(2)} Luck`, bug.pos, 'small'); }
  if (save.ladybugSold === count) toast(`Your ladybug sold ${count} clovers at the stand: +${+earned.toFixed(2)} Luck!`, 3.5);
});

// Apply tool levels to the game (called at start and after every purchase).
// New critters appear next to you when the game loads, or fly out of the
// shed door when you buy them.
let stats;
function applyTools(fromShed = false) {
  stats = toolStats(save.tools);
  mower.setWidth(stats.mowerWidth);
  lucky.setSlotCount(stats.slots, player.pos);
  held.show(save.tools.magnifier > 0);
  ladybugs.setCount(stats.ladybugs, fromShed ? shedDoor(new THREE.Vector3()) : player.pos.clone().setY(player.pos.y + 1.2));
}
applyTools();
ladybugs.restore(save.ladybugPlots);

// ---------- sending ladybugs to plots ----------
// L while standing in a plot: send a ladybug to work it (she stays there,
// eating and selling, until it's empty). L outside the plots: call them all back.
ladybugs.onPlotDone = (bug, id) => {
  markDirty();
  toast(`Your ladybug ate everything in plot ${meadow.plots[id].name} and came back to you.`, 3);
};
function sendLadybug() {
  if (!stats.ladybugs) { toast('No ladybugs yet. Buy one at the Garden Shed.', 2); return; }
  const p = meadow.plots[plotIdAt(player.pos.x, player.pos.z)];
  if (!p) {
    const n = ladybugs.recallAll();
    toast(n ? `Called ${n} ladybug${n === 1 ? '' : 's'} back to you.` : 'Stand in a plot and press L to send a ladybug there.', 2.2);
  } else if (ladybugs.assign(p.id)) {
    const free = ladybugs.followers();
    toast(`Ladybug sent to plot ${p.name}.` + (free ? ` ${free} still with you.` : ' Press L outside the plots to call them back.'), 2.5);
    if (!save.sentLadybug) { save.sentLadybug = true; logEvent(`sent a ladybug to a plot`); }
  } else {
    toast('All your ladybugs are busy in plots. Press L outside the plots to call them back.', 2.8);
  }
  markDirty(); refreshPlot();
}

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const luckEl = $('luck'), luckVal = $('luck-value'), basketEl = $('basket'), plotEl = $('plot'), goalEl = $('goal');
const toastEl = $('toast'), promptEl = $('prompt'), crosshairEl = $('crosshair');
const floats = [];
function refreshHud() {
  luckVal.textContent = Math.floor(save.luck).toLocaleString();
  basketEl.innerHTML = `<span class="ico">${stats.carrier.icon}</span>${save.basket} / ${stats.capacity}`;
  basketEl.title = stats.carrier.name;
  basketEl.classList.toggle('full', save.basket >= stats.capacity);
  // The mower's catcher, shown once you own a mower.
  if (stats.mowerBag) {
    basketEl.innerHTML += ` &nbsp;<span class="ico">🌀</span>${save.bag} / ${stats.mowerBag}`;
    if (mower.out) basketEl.classList.toggle('full', save.bag >= stats.mowerBag);
  }
  goalEl.textContent = save.unlocked.wildflower || !save.picked ? ''
    : `🌼 Goal: Wildflower Meadow · ${Math.min(100, Math.floor((save.luck / UNLOCK_WILDFLOWER) * 100))}%`;
}
let toastTimer = 0;
function toast(msg, secs = 1.8) { toastEl.textContent = msg; toastEl.classList.add('show'); toastTimer = secs; }
function floatText(text, pos, cls = '') {
  const el = document.createElement('div');
  el.className = 'float ' + cls;
  el.textContent = text;
  $('hud').appendChild(el);
  floats.push({ el, pos: pos.clone(), t: 0 });
}
function bumpLuck() { luckEl.classList.remove('bump'); void luckEl.offsetWidth; luckEl.classList.add('bump'); }
let lastPlot = -2;
function refreshPlot() {
  const id = plotIdAt(player.pos.x, player.pos.z);
  const p = meadow.plots[id];
  if (!p) { plotEl.textContent = ''; lastPlot = id; return; }
  const bugs = ladybugs.onPlot(id);
  plotEl.textContent = (p.lawn ? 'The shed lawn' : p.done ? `Plot ${p.name} · cleared ✓` : `Plot ${p.name} · ${Math.floor(meadow.plotProgress(p) * 100)}% cleared`)
    + (bugs ? ` · 🐞${bugs > 1 ? '×' + bugs : ''} working` : '');
  plotEl.classList.toggle('done', p.done);
  lastPlot = id;
}
refreshHud();

// ---------- picking and gathering ----------
const tmpDir = new THREE.Vector3();

// Where on the clover tops is the crosshair pointing (within reach)?
function aimPoint() {
  const origin = camera.position, dir = player.forward(tmpDir);
  const p = new THREE.Vector3();
  for (let t = 0; t < stats.reach; t += 0.03) {
    p.copy(origin).addScaledVector(dir, t);
    if (p.y <= heightAt(p.x, p.z) + 0.09) return p;
  }
  return null;
}

function pickLucky(slot) {
  const gain = LUCK[slot.leaves];
  save.luck += gain;
  save.found[slot.leaves] = (save.found[slot.leaves] || 0) + 1;
  if (slot.buried) meadow.foundClumps.add(slot.clump.id);
  markDirty();
  fx.flyToCamera(lucky.geos[slot.leaves], slot.color, slot.pos, slot.scale, slot.rotY, camera);
  floatText(`+${gain} Luck`, slot.pos.clone().setY(slot.pos.y + 0.3), slot.leaves === 5 ? 'five' : 'lucky');
  sound.chime(slot.leaves === 5);
  held.nudge();
  toast(slot.leaves === 5 ? 'A five-leaf clover! Very lucky.' : 'A four-leaf clover!');
  bumpLuck();
  lucky.picked(slot, player.pos);
  refreshHud();
}

// One "pick": a lucky clover under the dot always comes first; otherwise
// gather ordinary clovers into the basket. `fresh` = a new click (not a
// repeat from holding the button).
function gatherTick(fresh) {
  const slot = lucky.findUnderRay(camera.position, player.forward(tmpDir), stats.reach);
  if (slot) { pickLucky(slot); return 'lucky'; }
  if (fresh && nearShed) { openShop(); return 'shed'; }
  if (fresh && nearStand) { sellAtStand(); return 'stand'; }
  // Both hands on the mower: no picking ordinary clovers (lucky ones still work, above).
  if (mower.out) {
    if (fresh) toast('Your hands are on the mower. Press Q to put it away and pick by hand.', 2.2);
    return null;
  }
  const room = stats.capacity - save.basket;
  if (room <= 0) {
    if (fresh || basketWarnIn <= 0) { toast(fullMessage(), 2.2); sound.thud(); basketWarnIn = 2; }
    return 'full';
  }
  const aim = aimPoint();
  if (!aim) return null;
  const got = meadow.gather(aim.x, aim.z, stats.gear.radius, room);
  if (!got.length) return null;
  intoBasket(got, aim, 3);
  held.nudge();
  return got.length;
}

// Clovers you (or your mower) just gathered go into your carrier.
// `flies` = how many of them to show flying up to you.
function intoBasket(got, at, flies, toBag = false) {
  if (toBag) save.bag += got.length; else save.basket += got.length;
  save.picked += got.length;
  markDirty();
  const idx = field.clovers, col = new THREE.Color();
  for (const i of got.slice(0, flies)) {
    clovers.getColorAt(i, col);
    const from = new THREE.Vector3(idx.x[i], heightAt(idx.x[i], idx.z[i]), idx.z[i]);
    fx.flyToCamera(clovers.geometry, col.clone(), from, idx.r[i] / 0.078, Math.random() * 6.28, camera, 0.35);
  }
  if (at && got.length > 1) floatText(`+${got.length}`, at.clone().setY(at.y + 0.2), 'small');
  const now = performance.now();
  if (now - lastPluck > 90) { sound.pluck(got.length); lastPluck = now; }
  if (toBag ? save.bag >= stats.mowerBag : save.basket >= stats.capacity) toast(toBag ? bagFullMessage() : fullMessage(), 2.5);
  refreshHud();
}

// The push mower mows wherever it rolls, into its own grass catcher, until that's full.
function mowAt(p) {
  const room = stats.mowerBag - save.bag;
  if (room <= 0) {
    if (basketWarnIn <= 0) { toast(bagFullMessage(), 2.2); sound.thud(); basketWarnIn = 3; }
    return;
  }
  const got = meadow.gather(p.x, p.z, stats.mowerWidth / 2, room);
  if (got.length) intoBasket(got, null, Math.random() < 0.15 ? 1 : 0, true);
}
const bagFullMessage = () => 'The mower\'s grass catcher is full! Push it to the Clover Stand and press E to sell.';
let lastPluck = 0;

function toggleMower() {
  if (!save.tools.mower) return;
  const on = mower.toggle();
  toast(on ? 'Push mower out: walk to mow. Q to put it away.' : 'Mower put away: you can pick by hand again.', 2);
  refreshHud();
}

function fullMessage() {
  if (stats.capacity === 1) return 'Your hand is full! Carry it to the Clover Stand and press E to sell.';
  return `Your ${stats.carrier.name.toLowerCase()} is full! Press E at the Clover Stand to sell.`;
}

// ---------- the shed shop ----------
const shopEl = $('shop'), shopList = $('shop-list');
let shopOpen = false, nearShed = false, nearStand = false;

// Everything you have to sell: your carrier plus the mower's catcher.
const toSell = () => save.basket + save.bag;
function sellBasket() {
  if (toSell() <= 0) return 0;
  const n = toSell(), earned = n * stats.sellPrice;
  save.luck += earned;
  save.basket = 0; save.bag = 0;
  markDirty();
  sound.chime(n > 5);
  bumpLuck();
  refreshHud();
  return earned;
}

// Press E at the Clover Stand: sell everything you're carrying.
function sellAtStand() {
  const n = toSell();
  if (!n) { toast('Nothing to sell yet. Gather some clovers first!', 2); return; }
  const earned = sellBasket();
  writeSave();
  toast(`Sold ${n.toLocaleString()} clover${n === 1 ? '' : 's'} for ${(+earned.toFixed(2)).toLocaleString()} Luck`, 2);
  if (!save.shopHint) { save.shopHint = true; logEvent('first sale'); setTimeout(() => toast('Spend your Luck in the Garden Shed next door (press E there).', 3.5), 2100); }
}

function renderShop(soldFor = 0) {
  $('shop-luck').textContent = Math.floor(save.luck).toLocaleString();
  $('shop-sold').textContent = soldFor ? `Sold what you were carrying for ${(+soldFor.toFixed(2)).toLocaleString()} Luck!` : '';
  shopList.innerHTML = '';
  let lastKind = null;
  for (const t of TOOLS) {
    const kind = t.kind || 'tool';
    if (kind !== lastKind) {
      const h = document.createElement('h3');
      h.textContent = { critter: 'Critter helpers', machine: 'Machines', tool: 'Gear and tools' }[kind];
      shopList.appendChild(h);
      lastKind = kind;
    }
    const lvl = save.tools[t.id];
    const maxed = lvl >= t.max;
    const cost = toolCost(t, lvl);
    const row = document.createElement('div');
    row.className = 'tool';
    const lvlText = t.title ? t.title(lvl) : (lvl ? `level ${lvl} / ${t.max}` : 'not owned');
    row.innerHTML = `
      <div class="icon">${t.icon}</div>
      <div class="name">${t.name}<span class="lvl">${lvlText}</span></div>
      <div class="what">${t.blurb}</div>
      <div class="now">${maxed ? `Now: ${t.effect(lvl)} (max)` : `${lvl || t.startsOwned ? 'Now: ' + t.effect(lvl) + ' → ' : 'Gives: '}${t.effect(lvl + 1)}`}</div>
      <button ${maxed || save.luck < cost ? 'disabled' : ''}>${maxed ? 'Maxed' : `${cost.toLocaleString()} Luck`}</button>`;
    row.querySelector('button').addEventListener('click', () => buyTool(t));
    shopList.appendChild(row);
  }
  // The big goal: the next meadow.
  {
    const row = document.createElement('div');
    row.className = 'tool goal';
    const have = save.unlocked.wildflower;
    row.innerHTML = `<div class="icon">🌼</div>
      <div class="name">Wildflower Meadow<span class="lvl">${have ? 'unlocked' : 'the next meadow'}</span></div>
      <div class="what">${have
        ? 'Unlocked! The Wildflower Meadow arrives in the next update. Thanks for playing the Backyard.'
        : 'Flowers hide the clovers, and each one sells for 5 times as much. Your gear comes with you.'}</div>
      <div class="now">${have ? '' : `${Math.floor(save.luck).toLocaleString()} / ${UNLOCK_WILDFLOWER.toLocaleString()} Luck`}</div>
      <button ${have || save.luck < UNLOCK_WILDFLOWER ? 'disabled' : ''}>${have ? 'Unlocked' : `${UNLOCK_WILDFLOWER.toLocaleString()} Luck`}</button>`;
    row.querySelector('button').addEventListener('click', () => {
      if (have || save.luck < UNLOCK_WILDFLOWER) return;
      save.luck -= UNLOCK_WILDFLOWER;
      save.unlocked.wildflower = true;
      logEvent('unlocked the Wildflower Meadow');
      writeSave();
      sound.chime(true);
      refreshHud();
      renderShop();
      toast('You unlocked the Wildflower Meadow! It arrives in the next update.', 5);
    });
    shopList.prepend(row);
  }
  if (meadow.allCleared()) {
    const row = document.createElement('div');
    row.className = 'tool';
    row.innerHTML = `<div class="icon">🌱</div><div class="name">Regrow the meadow</div>
      <div class="what">Every plot is cleared. Let it all grow back, with new lucky clovers hiding in the clumps.</div>
      <div class="now">Free</div><button>Regrow</button>`;
    row.querySelector('button').addEventListener('click', () => {
      meadow.regrowAll(luckyRng);
      logEvent('regrew the meadow');
      lucky.wakeUp(player.pos);
      writeSave();
      closeShop();
      toast('The meadow has grown back!', 3);
    });
    shopList.prepend(row);
  }
}

function buyTool(t) {
  const lvl = save.tools[t.id];
  const cost = toolCost(t, lvl);
  if (lvl >= t.max || save.luck < cost) return;
  save.luck -= cost;
  save.tools[t.id] = lvl + 1;
  applyTools(true);
  logEvent(`bought ${t.id === 'carrier' ? stats.carrier.name : t.id === 'gear' ? stats.gear.name : `${t.name} ${lvl + 1}`} (${cost.toLocaleString()} Luck)`);
  writeSave();
  sound.chime(true);
  if (t.id === 'ladybug') setTimeout(() => toast(lvl === 0 ? 'A ladybug flew out of the shed to help you! Stand in a plot and press L to put her to work there.'
    : 'Another ladybug! Press L in a plot to send her there.', 4), 300);
  if (t.id === 'gear') setTimeout(() => toast(`New gear: ${stats.gear.name}! ${stats.gear.hold ? 'Hold the mouse button to gather.' : ''}`, 3), 300);
  if (t.id === 'mower') {
    if (lvl === 0) mower.toggle(true);
    setTimeout(() => toast(lvl === 0 ? 'Your Push Mower! Walk to mow. Press Q to put it away or take it out.'
      : `Wider mower: ${stats.mowerWidth} m!`, 4), 300);
  }
  if (t.id === 'carrier') setTimeout(() => toast(`New: ${stats.carrier.name}! Carry ${stats.capacity} clovers at a time.`, 3), 300);
  refreshHud();
  renderShop();
}

function openShop() {
  shopOpen = true;
  gathering = false;
  player.enabled = false;
  player.keys.clear();
  promptEl.classList.remove('show');
  renderShop();
  shopEl.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

function closeShop(relock = true) {
  shopOpen = false;
  shopEl.classList.add('hidden');
  if (player.dragLook) { player.enabled = true; return; }
  if (relock) begin();
  else showPause();
}
$('shop-close').addEventListener('click', () => closeShop());

// ---------- start / pause ----------
const overlay = $('overlay'), startBtn = $('start');
function showPause() {
  player.enabled = false;
  gathering = false;
  overlay.classList.remove('hidden');
  startBtn.textContent = 'Click to keep walking';
  $('pause-extra').classList.remove('hidden');
  $('copy-note').textContent = '';
}
function begin() {
  sound.start();
  overlay.classList.add('hidden');
  player.enabled = true;
  if (!started) {
    started = true;
    toast(save.picked ? 'Welcome back to the meadow.' : 'Pick a clover, then carry it back to the Clover Stand behind you and press E to sell it.', 4);
  }
  if (player.dragLook) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(lockFailed);
  } catch { lockFailed(); }
}
// If the mouse can't be captured: the first time, switch to drag-to-look
// (with the right mouse button); after it has worked before, just show the
// pause card so a click retries.
function lockFailed() {
  if (everLocked) { showPause(); return; }
  if (player.dragLook) return;
  player.dragLook = true;
  toast('Drag with the right mouse button to look around.', 3);
}
startBtn.addEventListener('click', begin);

// Settings on the start/pause card, and the playtest stats button.
function applySettings() {
  player.sensitivity = settings.sensitivity;
  player.invertY = settings.invertY;
  sound.setVolume(settings.volume);
}
bindSettingsUI(applySettings);
applySettings();
const playtestReport = () => statsReport(save, { build: BUILD, plotsDone: meadow.plots.filter((p) => p.done && !p.lawn).length,
  plotsTotal: meadow.plots.filter((p) => !p.lawn).length });
$('send-feedback').addEventListener('click', () => {
  writeSave();
  window.open(feedbackLink(playtestReport()), '_blank', 'noopener');
});
// New game: click once, then again to confirm (within a few seconds).
// Wipes the save (not your settings) and reloads the page.
let newGameArmed = 0;
$('new-game').addEventListener('click', () => {
  const btn = $('new-game');
  if (performance.now() < newGameArmed) {
    startingOver = true;
    localStorage.removeItem(SAVE_KEY);
    location.reload();
    return;
  }
  newGameArmed = performance.now() + 4000;
  btn.textContent = 'Erase all progress? Click again';
  btn.classList.add('danger');
  setTimeout(() => { btn.textContent = '🌱 New game'; btn.classList.remove('danger'); }, 4000);
});
$('copy-stats').addEventListener('click', () => {
  const report = statsReport(save, { build: BUILD, plotsDone: meadow.plots.filter((p) => p.done && !p.lawn).length,
    plotsTotal: meadow.plots.filter((p) => !p.lawn).length });
  copyText(report, $('copy-note'));
});
document.addEventListener('pointerlockerror', lockFailed);
document.addEventListener('pointerlockchange', () => {
  player.locked = document.pointerLockElement === canvas;
  if (player.locked) everLocked = true;
  if (!player.locked && started && !player.dragLook && !shopOpen) showPause();
});
addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && !e.repeat) {
    if (shopOpen) closeShop();
    else if (nearShed && player.enabled) openShop();
    else if (nearStand && player.enabled) sellAtStand();
  } else if (e.code === 'KeyQ' && !e.repeat && player.enabled) {
    toggleMower();
  } else if (e.code === 'KeyL' && !e.repeat && player.enabled) {
    sendLadybug();
  } else if (e.code === 'Escape' && shopOpen) {
    closeShop(false);
  }
});

// Left button: pick / gather (hold to keep going once you have gloves).
// Right button: look around, only when the mouse can't be captured.
let gathering = false, gatherIn = 0, basketWarnIn = 0;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (!player.enabled) return;
  if (e.button === 2 && player.dragLook) { player.dragging = true; return; }
  if (e.button !== 0 || !(player.locked || player.dragLook)) return;
  gatherTick(true);
  gathering = stats.gear.hold;
  gatherIn = stats.gear.hold ? 1 / stats.gear.rate : 0;
});
addEventListener('mouseup', (e) => {
  if (e.button === 2) player.dragging = false;
  if (e.button === 0) gathering = false;
});

// ---------- loop ----------
const clock = new THREE.Clock();
let glintIn = 6, fpsFrames = 0, fpsTime = 0;
const tmp = new THREE.Vector3();

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = (wind.uTime.value += dt);
  // Wind strength drifts slowly so some moments are calm and some gusty.
  const w = 0.75 + 0.35 * Math.sin(t * 0.13) + 0.15 * Math.sin(t * 0.37);
  wind.uWindStrength.value = w;
  sound.setWind(w - 0.4);
  if (player.enabled) save.playtest.sec += dt; // play time (paused time doesn't count)
  sound.setMower(mower.out && player.enabled ? Math.min(1, Math.hypot(player.vel.x, player.vel.z) / 2.5) : 0);

  player.speedMult = stats.speed * (mower.out ? 0.85 : 1); // pushing the mower slows you a little
  player.update(dt);
  const mowHere = player.enabled ? mower.update(dt, player) : null;
  if (mowHere) mowAt(mowHere);
  held.update(dt, player);
  ladybugs.update(dt, player, camera);
  sky.position.copy(camera.position);
  fx.update(dt);

  // Holding the button with gloves or better keeps gathering.
  basketWarnIn -= dt;
  if (gathering && player.enabled) {
    gatherIn -= dt;
    while (gatherIn <= 0) { gatherTick(false); gatherIn += 1 / stats.gear.rate; }
  }

  nearShed = player.enabled && canUseShed(player.pos, player.forward(tmp));
  nearStand = player.enabled && !nearShed && canUseStand(player.pos, tmp);

  // The dot opens into a ring when there's a clover you can pick under it.
  let onTarget = false;
  if (player.enabled && !nearShed && !nearStand) {
    onTarget = !!lucky.findUnderRay(camera.position, player.forward(tmp), stats.reach);
    if (!onTarget && !mower.out) { const a = aimPoint(); onTarget = !!a && meadow.hasClover(a.x, a.z, stats.gear.radius); }
  }
  crosshairEl.classList.toggle('on', onTarget);
  promptEl.innerHTML = nearShed ? `<b>E</b> Open the Garden Shed` : toSell() > 0
    ? `<b>E</b> Sell ${toSell()} clover${toSell() === 1 ? '' : 's'} at the Clover Stand`
    : `<b>E</b> Clover Stand: nothing to sell yet`;
  promptEl.classList.toggle('show', nearShed || nearStand);
  refreshPlot();

  // Hint glints (the Magnifying Glass makes these more frequent and wider).
  if (player.enabled && (glintIn -= dt) <= 0) {
    glintIn = stats.glintEvery * (0.75 + Math.random() * 0.5);
    const spots = lucky.nearestN(player.pos, stats.glintRange, stats.glintCount, true).map((s) => s.pos);
    if (save.tools.magnifier > 0) {
      for (const c of meadow.treasuresNear(player.pos, stats.glintRange)) spots.push(new THREE.Vector3(c.x, heightAt(c.x, c.z) + 0.1, c.z));
    }
    spots.sort((a, b) => a.distanceTo(player.pos) - b.distanceTo(player.pos));
    for (const p of spots.slice(0, stats.glintCount)) fx.glint(p);
  }

  if ((saveTimer -= dt) <= 0) { saveTimer = 3; if (saveDirty) writeSave(); }

  if (toastTimer > 0 && (toastTimer -= dt) <= 0) toastEl.classList.remove('show');
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.t += dt;
    tmp.copy(f.pos).setY(f.pos.y + f.t * 0.5).project(camera);
    f.el.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`;
    f.el.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight}px`;
    f.el.style.opacity = String(Math.max(0, 1 - f.t / 1.3));
    if (f.t > 1.3 || tmp.z > 1) { f.el.remove(); floats.splice(i, 1); }
  }

  renderer.render(scene, camera);

  if (DEBUG) {
    fpsFrames++; fpsTime += dt;
    if (fpsTime > 0.5) {
      $('fps').textContent = `${Math.round(fpsFrames / fpsTime)} fps · ${renderer.info.render.triangles.toLocaleString()} tris`;
      fpsFrames = 0; fpsTime = 0;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy hooks for testing from the browser console.
window.game = {
  save, player, lucky, ladybugs, mower, mowAt, camera, meadow, field, buildMs, gatherTick, openShop, closeShop, buyTool, writeSave, TOOLS,
  cloverCount: clovers.count,
  get stats() { return stats; },
  get nearShed() { return nearShed; },
  get nearStand() { return nearStand; },
  start: () => { overlay.classList.add('hidden'); player.enabled = true; started = true; },
  addLuck(n) { save.luck += n; markDirty(); refreshHud(); },
  teleport(x, z) { player.pos.set(x, 0, z); player.vel.set(0, 0, 0); player.feet = null; player.vy = 0; player.update(0); },
  lookAt(target) {
    const d = target.clone().sub(camera.position);
    player.yaw = Math.atan2(-d.x, -d.z);
    player.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    player.update(0);
  },
  // Walk up to the nearest lucky clover and look straight at it.
  goToNearestLucky() {
    const s = lucky.nearest(player.pos);
    const away = new THREE.Vector3(player.pos.x - s.pos.x, 0, player.pos.z - s.pos.z).normalize().multiplyScalar(1.6);
    this.teleport(s.pos.x + away.x, s.pos.z + away.z);
    this.lookAt(s.pos.clone().setY(s.pos.y + 0.09 * s.scale));
    return s;
  },
};
