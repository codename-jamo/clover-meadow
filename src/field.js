// Placing the plants in the meadow, remembering where each one is, and the
// lucky clovers hidden among them.
import * as THREE from 'three';
import { heightAt, patchAt, smoothstep, insideShed, MEADOW_RADIUS, SHED, STAND, LAWN_R, rockAt } from './world.js';
import { makeCloverGeometry, makeGrassGeometry, makeBlossomGeometry, makeWindMaterial, STEM_H } from './clovers.js';
import { PLOTS, PLOT_SIZE, plotIdAt } from './plots.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export const CLOVER_R = 0.078; // how far a clover's leaves reach from its stem, at size 1
const CLUMPS_PER_PLOT = 6;     // thick bunches of clover in each plot...
const TREASURE_PER_PLOT = 2;   // ...and this many of them hide a lucky clover underneath
const CLUMP_SIZE = 8;          // clovers per clump
const SPACING = 0.8;           // 1 = leaves never touch; lower = closer together
const CLOVER_SIZE = 1.3;       // clovers are drawn a bit bigger than life: fuller field, easier to click

export function randomCloverColour(rng, target) {
  return target.setHSL(0.26 + rng() * 0.07, 0.42 + rng() * 0.2, 0.3 + rng() * 0.12);
}

// Remembers where every copy of a plant is, so we can keep clovers from
// overlapping, find the ones under your rake, and tuck plants away (and bring
// them back). The meadow is cut into small square cells so we only ever check
// a few neighbours, not all 45,000.
export class PlantIndex {
  constructor(mesh, cell = 0.3) {
    this.mesh = mesh; this.cell = cell; this.cells = new Map();
    this.x = []; this.z = []; this.r = [];
    this.hidden = [];   // not drawn right now (gathered, or under a lucky clover)
    this.gone = [];     // gathered by the player
    this.saved = new Map(); // original placement of gathered plants, for regrowing
    this.count = 0;
  }
  key(ix, iz) { return (ix + 2048) * 4096 + (iz + 2048); }
  add(i, x, z, r) {
    this.x[i] = x; this.z[i] = z; this.r[i] = r; this.hidden[i] = false; this.gone[i] = false;
    this.count = Math.max(this.count, i + 1);
    const k = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    let list = this.cells.get(k);
    if (!list) this.cells.set(k, (list = []));
    list.push(i);
  }
  // Call fn(i) for every plant whose circle overlaps the circle (x, z, r).
  // Stops early if fn returns true.
  forNear(x, z, r, fn) {
    const c = this.cell, n = Math.ceil((r + 0.15) / c);
    const ix = Math.floor(x / c), iz = Math.floor(z / c);
    for (let dx = -n; dx <= n; dx++) for (let dz = -n; dz <= n; dz++) {
      const list = this.cells.get(this.key(ix + dx, iz + dz));
      if (!list) continue;
      for (const i of list) {
        if (Math.hypot(x - this.x[i], z - this.z[i]) < r + this.r[i] && fn(i) === true) return true;
      }
    }
    return false;
  }
  overlaps(x, z, r) { return this.forNear(x, z, r, () => true); }
  // Like overlaps, but only counts it when the two are closer than `k` times
  // their combined size (k < 1 lets leaf tips touch and tuck together).
  crowded(x, z, r, k) {
    return this.forNear(x, z, r, (i) => Math.hypot(x - this.x[i], z - this.z[i]) < k * (r + this.r[i]));
  }

  // Tuck plants away for a while (to make room for a lucky clover).
  hideNear(x, z, r) {
    const hidden = [];
    this.forNear(x, z, r, (i) => {
      if (this.hidden[i]) return;
      const m = new THREE.Matrix4();
      this.mesh.getMatrixAt(i, m);
      hidden.push([i, m]);
      this.hidden[i] = true;
      this.mesh.setMatrixAt(i, HIDDEN);
    });
    if (hidden.length) this.mesh.instanceMatrix.needsUpdate = true;
    return hidden;
  }
  restore(hidden) {
    for (const [i, m] of hidden) {
      if (this.gone[i]) continue;
      this.mesh.setMatrixAt(i, m); this.hidden[i] = false;
    }
    if (hidden.length) this.mesh.instanceMatrix.needsUpdate = true;
  }

  // The player picked this plant. Returns false if it wasn't there to pick.
  gather(i) {
    if (this.hidden[i]) return false;
    const m = new THREE.Matrix4();
    this.mesh.getMatrixAt(i, m);
    this.saved.set(i, m);
    this.hidden[i] = true; this.gone[i] = true;
    this.mesh.setMatrixAt(i, HIDDEN);
    this.mesh.instanceMatrix.needsUpdate = true;
    return true;
  }
  regrow(i) {
    const m = this.saved.get(i);
    if (!m) return;
    this.saved.delete(i);
    this.hidden[i] = false; this.gone[i] = false;
    this.mesh.setMatrixAt(i, m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Clovers only grow inside the plots' string lines (and not right on a string).
function inPlots(x, z) {
  if (plotIdAt(x, z) < 0) return 0;
  const gx = x / PLOT_SIZE, gz = z / PLOT_SIZE;
  const toLine = Math.min(Math.abs(gx - Math.round(gx)), Math.abs(gz - Math.round(gz))) * PLOT_SIZE;
  return toLine > 0.06 ? 1 : 0;
}

// The grass right around the shed and stand is mowed short: no tufts there.
function onMowedLawn(x, z) {
  return Math.hypot(x - SHED.x, z - SHED.z) < LAWN_R || Math.hypot(x - STAND.x, z - STAND.z) < LAWN_R;
}

// Random spots over the meadow, denser in clover patches.
function scatter(rng, count, accept, place) {
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 30) {
    tries++;
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (MEADOW_RADIUS + 4);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (rng() > accept(x, z, r) || insideShed(x, z, 0.1) || rockAt(x, z, -0.05)) continue;
    if (place(placed, x, z) !== false) placed++;
  }
  return placed;
}

export function buildPlants(scene, rng, cloverCount) {
  const mat = makeWindMaterial();

  // --- Clumps: thick bunches of clover, a few per plot. Some hide a lucky
  // clover underneath that you only find by clearing the whole clump.
  const clumps = [];
  for (const plot of PLOTS) {
    const mine = [];
    for (let k = 0; k < CLUMPS_PER_PLOT; k++) {
      for (let t = 0; t < 40; t++) {
        const x = plot.x0 + 0.8 + rng() * (PLOT_SIZE - 1.6), z = plot.z0 + 0.8 + rng() * (PLOT_SIZE - 1.6);
        if (Math.hypot(x, z) > MEADOW_RADIUS - 2 || insideShed(x, z, 1.5) || rockAt(x, z, 0.6) || patchAt(x, z) < 0.25) continue;
        if (clumps.some((c) => Math.hypot(c.x - x, c.z - z) < 2)) continue;
        const c = { id: clumps.length, x, z, plot: plot.id, members: [], remaining: 0, treasure: false, leaves: 4 };
        clumps.push(c); mine.push(c);
        break;
      }
    }
    for (const c of mine.slice(0, TREASURE_PER_PLOT)) {
      c.treasure = true;
      c.leaves = rng() < 0.3 ? 5 : 4; // buried ones are a bit richer
    }
  }

  const capacity = clumps.length * CLUMP_SIZE + cloverCount;
  const clovers = new THREE.InstancedMesh(makeCloverGeometry(3), mat, capacity);
  const cloverIdx = new PlantIndex(clovers);
  const clumpOf = new Int32Array(capacity).fill(-1);
  let n = 0;
  for (const c of clumps) {
    for (let k = 0; k < CLUMP_SIZE; k++) {
      // A tall, dark, bushy mound: easy to spot, so you know where to dig.
      const a = (k / CLUMP_SIZE) * Math.PI * 2 + rng(), d = k === 0 ? 0 : 0.05 + rng() * 0.09;
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      const s = 1.3 + rng() * 0.35;
      _e.set((rng() - 0.5) * 0.8, rng() * Math.PI * 2, (rng() - 0.5) * 0.8);
      clovers.setMatrixAt(n, _m.compose(_p.set(x, heightAt(x, z) + k * 0.006, z), _q.setFromEuler(_e), _s.set(s, s * 1.8, s)));
      clovers.setColorAt(n, randomCloverColour(rng, _c).multiplyScalar(0.75));
      cloverIdx.add(n, x, z, CLOVER_R * s * 0.7);
      clumpOf[n] = c.id;
      c.members.push(n);
      n++;
    }
    c.remaining = CLUMP_SIZE;
  }

  // --- Ordinary three-leaf clovers. Each gets its own little space: a new
  // clover is only placed if its leaves wouldn't touch one already there.
  const start = n;
  n += scatter(rng, cloverCount,
    (x, z) => (0.45 + 0.55 * patchAt(x, z)) * inPlots(x, z),
    (i, x, z) => {
      const s = CLOVER_SIZE * (0.85 + rng() * 0.5) * (0.85 + 0.3 * patchAt(x, z));
      // Neighbours may touch leaf tips, but stems stay well apart so every
      // clover can still be told apart and counted.
      if (cloverIdx.crowded(x, z, CLOVER_R * s, SPACING)) return false;
      cloverIdx.add(start + i, x, z, CLOVER_R * s);
      _e.set((rng() - 0.5) * 0.2, rng() * Math.PI * 2, (rng() - 0.5) * 0.2);
      clovers.setMatrixAt(start + i, _m.compose(_p.set(x, heightAt(x, z), z), _q.setFromEuler(_e), _s.set(s, s, s)));
      clovers.setColorAt(start + i, randomCloverColour(rng, _c));
    });
  clovers.count = n;

  // Which plot each clover belongs to.
  const plotOf = new Int16Array(n);
  for (let i = 0; i < n; i++) plotOf[i] = plotIdAt(cloverIdx.x[i], cloverIdx.z[i]);

  // Grass tufts, everywhere but thinner inside thick clover.
  const grassN = Math.round(cloverCount * 0.2);
  const grass = new THREE.InstancedMesh(makeGrassGeometry(), mat, grassN);
  const grassIdx = new PlantIndex(grass);
  grass.count = scatter(rng, grassN,
    (x, z, r) => (onMowedLawn(x, z) ? 0 : 1) * (1 - 0.6 * patchAt(x, z)) * smoothstep(MEADOW_RADIUS + 8, MEADOW_RADIUS, r),
    (i, x, z) => {
      const s = 0.8 + rng() * 0.8;
      grassIdx.add(i, x, z, 0.03 * s);
      _e.set(0, rng() * Math.PI * 2, 0);
      grass.setMatrixAt(i, _m.compose(_p.set(x, heightAt(x, z), z), _q.setFromEuler(_e), _s.set(s, s * (0.8 + rng() * 0.5), s)));
      grass.setColorAt(i, _c.setHSL(0.2 + rng() * 0.06, 0.45, 0.32 + rng() * 0.15));
    });

  // White clover blossoms, mostly in the patches.
  const blossomN = Math.round(cloverCount * 0.035);
  const blossoms = new THREE.InstancedMesh(makeBlossomGeometry(), mat, blossomN);
  const blossomIdx = new PlantIndex(blossoms);
  blossoms.count = scatter(rng, blossomN,
    (x, z) => patchAt(x, z) * inPlots(x, z),
    (i, x, z) => {
      const s = 0.8 + rng() * 0.5;
      blossomIdx.add(i, x, z, 0.03 * s);
      _e.set((rng() - 0.5) * 0.4, rng() * 6.28, (rng() - 0.5) * 0.4);
      blossoms.setMatrixAt(i, _m.compose(_p.set(x, heightAt(x, z), z), _q.setFromEuler(_e), _s.set(s, s, s)));
      blossoms.setColorAt(i, _c.setRGB(0.97, 0.97, 0.92));
    });

  for (const m of [clovers, grass, blossoms]) { m.frustumCulled = false; scene.add(m); }
  return {
    mat, clovers,
    field: { clovers: cloverIdx, grass: grassIdx, blossoms: blossomIdx, clumps, clumpOf, plotOf },
  };
}

// ---------- the lucky ones ----------
// "Slots" are lucky clovers growing out in the open; when one is picked it
// grows again somewhere else. "Buried" lucky clovers are the ones uncovered
// by clearing a clump; once picked they're gone for good.
export class LuckyClovers {
  constructor(scene, mat, rng, field, capacity = 64) {
    this.rng = rng;
    this.field = field;
    this.capacity = capacity;
    this.geos = { 4: makeCloverGeometry(4), 5: makeCloverGeometry(5) };
    this.meshes = {
      4: new THREE.InstancedMesh(this.geos[4], mat, capacity),
      5: new THREE.InstancedMesh(this.geos[5], mat, capacity),
    };
    for (const m of Object.values(this.meshes)) {
      for (let i = 0; i < capacity; i++) { m.setColorAt(i, _c.setRGB(1, 1, 1)); m.setMatrixAt(i, HIDDEN); }
      m.frustumCulled = false; scene.add(m);
    }
    this.free = [];
    for (let i = capacity - 1; i >= 0; i--) this.free.push(i);
    this.slots = [];  // out in the open
    this.buried = []; // uncovered from clumps, waiting to be picked
  }

  newSlot() {
    return { index: this.free.pop(), leaves: 4, pos: new THREE.Vector3(), scale: 1, color: new THREE.Color(), rotY: 0 };
  }

  // Grow more lucky clovers (e.g. after buying the Seed Pouch). Never shrinks.
  setSlotCount(n, playerPos) {
    n = Math.min(n, 48);
    while (this.slots.length < n) {
      const slot = this.newSlot();
      this.slots.push(slot);
      this.respawn(slot, playerPos, 3);
    }
  }

  hide(slot) {
    for (const m of Object.values(this.meshes)) { m.setMatrixAt(slot.index, HIDDEN); m.instanceMatrix.needsUpdate = true; }
  }

  draw(slot) {
    this.hide(slot);
    const mesh = this.meshes[slot.leaves];
    _e.set(0, slot.rotY, 0);
    mesh.setMatrixAt(slot.index, _m.compose(slot.pos, _q.setFromEuler(_e), _s.setScalar(slot.scale)));
    mesh.setColorAt(slot.index, slot.color);
    mesh.instanceColor.needsUpdate = true;
  }

  // Bring back the ordinary plants a lucky clover had pushed aside.
  restore(slot) {
    if (!slot.cleared) return;
    for (const [index, hidden] of slot.cleared) index.restore(hidden);
    slot.cleared = null;
  }

  // A lucky clover grows by quietly swapping places with an ordinary clover:
  // that clover (and any grass or flower right on that spot) is tucked away,
  // and comes back when the lucky one is picked. So lucky clovers never sit
  // on top of others, and there's no tell-tale gap around them. They only
  // grow where clover is still growing, so cleared plots stay clear.
  respawn(slot, playerPos, minDist = 14) {
    const rng = this.rng, idx = this.field.clovers, clumpOf = this.field.clumpOf;
    this.restore(slot);
    const ok = (i) => !idx.hidden[i] && clumpOf[i] < 0;
    let pick = -1;
    for (let tries = 0; tries < 600 && pick < 0; tries++) {
      const i = Math.floor(rng() * idx.count);
      if (!ok(i)) continue;
      const x = idx.x[i], z = idx.z[i];
      if (Math.hypot(x, z) > MEADOW_RADIUS - 4) continue;
      if (Math.hypot(x - playerPos.x, z - playerPos.z) < minDist) continue;
      if (tries < 450 && patchAt(x, z) < 0.5) continue; // prefer thick clover
      if (insideShed(x, z, 1)) continue;
      if (this.slots.some((o) => o !== slot && !o.inactive && Math.hypot(o.pos.x - x, o.pos.z - z) < 4)) continue;
      pick = i;
    }
    if (pick < 0) { // the meadow is nearly bare: take any clover that's left
      const s0 = Math.floor(rng() * idx.count);
      for (let k = 0; k < idx.count && pick < 0; k++) if (ok((s0 + k) % idx.count)) pick = (s0 + k) % idx.count;
    }
    if (pick < 0) { slot.inactive = true; this.hide(slot); return; }
    slot.inactive = false;
    const x = idx.x[pick], z = idx.z[pick];
    slot.scale = idx.r[pick] / CLOVER_R;
    slot.cleared = [
      [idx, idx.hideNear(x, z, idx.r[pick] * 0.5)],
      [this.field.grass, this.field.grass.hideNear(x, z, idx.r[pick])],
      [this.field.blossoms, this.field.blossoms.hideNear(x, z, idx.r[pick])],
    ];
    slot.leaves = rng() < 0.12 ? 5 : 4;
    slot.rotY = rng() * Math.PI * 2;
    randomCloverColour(rng, slot.color);
    slot.pos.set(x, heightAt(x, z), z);
    this.draw(slot);
  }

  // Re-grow any slots that had nowhere to go (after the meadow regrows).
  wakeUp(playerPos) { for (const s of this.slots) if (s.inactive) this.respawn(s, playerPos, 3); }

  // A clump has been cleared and its lucky clover shows itself.
  reveal(clump) {
    if (!this.free.length) return null;
    const slot = this.newSlot();
    slot.buried = true;
    slot.clump = clump;
    slot.leaves = clump.leaves;
    slot.scale = 1.15;
    slot.rotY = this.rng() * Math.PI * 2;
    randomCloverColour(this.rng, slot.color);
    slot.pos.set(clump.x, heightAt(clump.x, clump.z), clump.z);
    this.draw(slot);
    this.buried.push(slot);
    return slot;
  }

  // After picking: open-air ones grow again elsewhere, buried ones are gone.
  picked(slot, playerPos) {
    if (slot.buried) {
      this.hide(slot);
      this.free.push(slot.index);
      this.buried.splice(this.buried.indexOf(slot), 1);
    } else {
      this.respawn(slot, playerPos);
    }
  }

  all() { return this.slots.filter((s) => !s.inactive).concat(this.buried); }

  // Which lucky clover (if any) sits under the crosshair within reach?
  findUnderRay(origin, dir, reach) {
    let best = null, bestT = Infinity;
    const v = new THREE.Vector3();
    for (const s of this.all()) {
      v.copy(s.pos).setY(s.pos.y + STEM_H * s.scale).sub(origin);
      const t = v.dot(dir);
      if (t < 0 || t > reach) continue;
      const miss = v.addScaledVector(dir, -t).length();
      // Forgiving: a bit wider than the clover itself, and more so further
      // away where it looks smaller on screen.
      if (miss < CLOVER_R * s.scale * 1.3 + 0.03 + t * 0.012 && t < bestT) { best = s; bestT = t; }
    }
    return best;
  }

  // The n closest lucky clovers within maxDist, closest first.
  nearestN(pos, maxDist, n, includeBuried = false) {
    const list = includeBuried ? this.all() : this.slots.filter((s) => !s.inactive);
    return list
      .map((s) => [s, Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z)])
      .filter(([, d]) => d < maxDist)
      .sort((a, b) => a[1] - b[1])
      .slice(0, n)
      .map(([s]) => s);
  }

  nearest(pos, maxDist = Infinity) {
    return this.nearestN(pos, maxDist, 1, true)[0] || null;
  }
}
