// Critter helpers. First up: the ladybug. She munches ordinary three-leaf
// clovers near you (clearing the ground and digging into clumps, so buried
// lucky clovers pop up), and when her tummy is full she flies to the Clover
// Stand and sells what she ate. Lucky clovers she leaves for you.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { STEM_H } from './clovers.js';
import { CLOVER_R } from './field.js';
import { standCounter } from './shed.js';
import { PLOT_SIZE } from './plots.js';

export const LADYBUG = {
  EAT_TIME: 0.8,   // seconds to munch one clover
  TUMMY: 20,       // clovers she eats before flying off to sell them
};
const GRAZE_RANGE = 12;  // she eats clovers within this many metres of you
const NIBBLE_REACH = 0.9; // next clover must be this close to hop to it; otherwise she flies to a new spot
const GIVE_UP = 25;      // if you wander this far away, she comes back to you
const SIZE = 1.25;       // ladybugs are a bit bigger than life so you can see them

// ---------- the model ----------
function makeLadybugModel() {
  const red = new THREE.MeshLambertMaterial({ color: 0xd8262a, flatShading: true });
  const black = new THREE.MeshLambertMaterial({ color: 0x1b1b1b, flatShading: true });
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const wingMat = new THREE.MeshLambertMaterial({
    color: 0xe8f2ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false,
  });
  const R = 0.035;
  const root = new THREE.Group();

  const belly = new THREE.Mesh(new THREE.SphereGeometry(R * 0.85, 8, 5), black);
  belly.scale.set(0.85, 0.35, 1.05); belly.position.y = 0.008;
  const head = new THREE.Mesh(new THREE.SphereGeometry(R * 0.42, 8, 5), black);
  head.position.set(0, 0.01, R * 1.05);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(R * 0.11, 5, 4), white);
    eye.position.set(sx * R * 0.2, 0.018, R * 1.35);
    root.add(eye);
  }
  root.add(belly, head);

  // Hind wings: see-through, only out while flying.
  const wings = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    const w = new THREE.Mesh(new THREE.CircleGeometry(R, 10), wingMat);
    w.rotation.x = -Math.PI / 2;
    w.scale.set(0.7, 1.5, 1);
    w.position.set(sx * R * 0.75, 0, -R * 0.5);
    pivot.add(w);
    pivot.position.set(0, 0.022, R * 0.3);
    pivot.visible = false;
    root.add(pivot);
    wings.push(pivot);
  }

  // Wing cases (the red spotted shell), in two halves that open for flight.
  const shells = [];
  for (const sx of [-1, 1]) {
    // Hinged along the top seam, so the outer edges swing up like little doors.
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.006 + R * 0.75, 0);
    const half = new THREE.Mesh(
      new THREE.SphereGeometry(R, 10, 6, sx > 0 ? Math.PI / 2 : (3 * Math.PI) / 2, Math.PI, 0, Math.PI / 2), red);
    half.scale.set(0.9, 0.75, 1.1);
    half.position.y = -R * 0.75;
    // Spots, placed on the dome surface.
    for (const [theta, phi] of [[0.55, 0.0], [1.05, 0.45], [1.05, -0.5]]) {
      const ph = (sx > 0 ? Math.PI : 0) + phi;
      const dir = new THREE.Vector3(-Math.cos(ph) * Math.sin(theta), Math.cos(theta), Math.sin(ph) * Math.sin(theta));
      const spot = new THREE.Mesh(new THREE.SphereGeometry(R * 0.2, 6, 4), black);
      spot.position.copy(dir).multiplyScalar(R * 0.96);
      spot.lookAt(dir.clone().multiplyScalar(2));
      spot.scale.set(1, 1, 0.35);
      half.add(spot);
    }
    pivot.add(half);
    root.add(pivot);
    shells.push(pivot);
  }
  // A spot on the shoulders, shared by both halves.
  const neck = new THREE.Mesh(new THREE.SphereGeometry(R * 0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), black);
  neck.scale.set(1, 0.5, 0.6); neck.position.set(0, 0.006, R * 0.75);
  root.add(neck);

  root.scale.setScalar(SIZE);
  return { root, wings, shells };
}

// ---------- behaviour ----------
const _to = new THREE.Vector3(), _want = new THREE.Vector3(), _fwd = new THREE.Vector3(), _center = new THREE.Vector3();

class Ladybug {
  constructor(scene, from, phase) {
    const m = makeLadybugModel();
    this.root = m.root; this.wings = m.wings; this.shells = m.shells;
    scene.add(this.root);
    this.pos = from.clone();
    this.vel = new THREE.Vector3();
    this.phase = phase;   // spreads several ladybugs around you
    this.state = 'follow'; // follow → seek (fly to a clover) → eat → … → deliver (to the stand) → follow
    this.timer = 2;
    this.target = -1;      // index of the clover she's heading to / eating
    this.tummy = 0;        // clovers eaten since she last sold
    this.farTime = 0;
    this.plot = -1;        // plot she's been sent to work (-1 = she stays with you)
    this.t = Math.random() * 10;
  }

  // Where she grazes around: her plot's middle, or you.
  anchor(owner, player) { return this.plot >= 0 ? owner.plotCenter(this.plot) : player.pos; }

  fly(dest, maxSpeed, dt) {
    _to.subVectors(dest, this.pos);
    const d = _to.length();
    const speed = Math.min(maxSpeed, d * 3);
    _want.copy(_to).multiplyScalar(d > 1e-4 ? speed / d : 0);
    this.vel.lerp(_want, Math.min(1, dt * 4));
    this.pos.addScaledVector(this.vel, dt);
    return d;
  }

  update(dt, player, camera, owner) {
    this.t += dt;
    const flying = this.state !== 'eat';

    if (this.state === 'follow') {
      const a = this.t * 1.1 + this.phase;
      if (this.plot >= 0) {
        // Working a plot: circle over the middle of it.
        const c = owner.plotCenter(this.plot);
        _want.set(c.x + Math.cos(a) * 1.2, 0, c.z + Math.sin(a) * 1.2);
        _want.y = heightAt(_want.x, _want.z) + 1.4 + Math.sin(this.t * 2.3 + this.phase) * 0.15;
        this.fly(_want.clone(), 6, dt);
      } else {
        // Hover in front of you, circling a little.
        camera.getWorldDirection(_fwd); _fwd.y = 0; _fwd.normalize();
        _want.set(player.pos.x + _fwd.x * 1.9 + Math.cos(a) * 0.6, 0, player.pos.z + _fwd.z * 1.9 + Math.sin(a) * 0.6);
        _want.y = heightAt(_want.x, _want.z) + 1.0 + Math.sin(this.t * 2.3 + this.phase) * 0.15;
        const playerSpeed = Math.hypot(player.vel.x, player.vel.z);
        this.fly(_want.clone(), Math.max(4, playerSpeed * 1.4), dt);
      }
      if ((this.timer -= dt) <= 0) {
        if (this.tummy >= LADYBUG.TUMMY) { this.state = 'deliver'; }
        else {
          const i = owner.findSpot(this.anchor(owner, player), this);
          if (i >= 0) { this.target = i; this.state = 'seek'; }
          else if (this.plot >= 0) owner.plotFinished(this); // nothing left: back to you
          else this.timer = 2;
        }
      }
    } else if (this.state === 'seek') {
      // Fly (or hop) over, then drop down onto the clover.
      if (!owner.edible(this.target)) { this.nextBite(owner, player); return this.pose(dt, true); }
      const sit = owner.sitPoint(this.target, new THREE.Vector3());
      const flat = Math.hypot(sit.x - this.pos.x, sit.z - this.pos.z);
      const dest = sit.clone(); dest.y += Math.min(1.2, flat * 0.35);
      const d = this.fly(dest, 4.5, dt);
      if (flat < 0.06 && d < 0.04) {
        this.state = 'eat';
        this.timer = LADYBUG.EAT_TIME;
        this.pos.copy(sit);
        this.vel.set(0, 0, 0);
      }
    } else if (this.state === 'eat') {
      // Munch, munch. Then the clover is gone and she looks for the next one.
      this.root.rotation.y += Math.sin(this.t * 6) * dt * 1.5; // little wiggle while eating
      if ((this.timer -= dt) <= 0) {
        if (owner.edible(this.target)) { owner.eat(this.target, this); this.tummy++; }
        this.nextBite(owner, player);
      }
      // Wander too far from her and she comes back to you (unless she's working a plot).
      const far = this.plot < 0 && Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) > GIVE_UP;
      if (far && this.state === 'eat') this.goHome(1);
    } else if (this.state === 'deliver') {
      // Full: off to the Clover Stand to sell, then back to you.
      const door = standCounter(new THREE.Vector3(), 1.2);
      if (this.fly(door, 6, dt) < 0.3) {
        owner.sell(this, this.tummy);
        this.tummy = 0;
        this.goHome(0.5);
      }
    }
    this.pose(dt, flying);
  }

  // After a bite: full → go sell; otherwise hop to the next clover close by,
  // or fly to a fresh spot near you (or in her plot).
  nextBite(owner, player) {
    if (this.tummy >= LADYBUG.TUMMY) { this.target = -1; this.state = 'deliver'; return; }
    const far = this.plot < 0 && Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) > GRAZE_RANGE + 3;
    let i = far ? -1 : owner.nearestEdible(this.pos, NIBBLE_REACH, this);
    if (i < 0) i = owner.findSpot(this.anchor(owner, player), this);
    if (i >= 0) { this.target = i; this.state = 'seek'; }
    else if (this.plot >= 0) owner.plotFinished(this);
    else this.goHome(2);
  }

  pose(dt, flying) {

    // Pose: face where she's flying; wings out and buzzing in the air.
    this.root.position.copy(this.pos);
    if (flying) {
      this.root.position.y += Math.sin(this.t * 9) * 0.01;
      if (Math.hypot(this.vel.x, this.vel.z) > 0.05) {
        const yaw = Math.atan2(this.vel.x, this.vel.z);
        let dy = yaw - this.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.root.rotation.y += dy * Math.min(1, dt * 8);
      }
    }
    const flap = Math.sin(this.t * 70) * 0.7;
    this.shells.forEach((s, i) => {
      const sx = i ? 1 : -1;
      const open = flying ? 0.75 : 0;
      s.rotation.z += (sx * open - s.rotation.z) * Math.min(1, dt * 12);
      s.rotation.x += ((flying ? -0.25 : 0) - s.rotation.x) * Math.min(1, dt * 12);
    });
    this.wings.forEach((w, i) => {
      w.visible = flying;
      w.rotation.z = (i ? -1 : 1) * (0.25 + flap);
    });
  }

  // Come back and hover by you; look for food again after `rest` seconds.
  goHome(rest) {
    this.target = -1;
    this.state = 'follow';
    this.timer = rest;
  }
}

export class Ladybugs {
  // meadow: to eat clovers. onSell(bug, count): she reached the Clover Stand with a full tummy.
  constructor(scene, meadow, onSell) {
    this.scene = scene;
    this.meadow = meadow;
    this.idx = meadow.field.clovers;
    this.clumpOf = meadow.field.clumpOf;
    this.clumps = meadow.field.clumps;
    this.plotOf = meadow.field.plotOf;
    this.onSell = onSell;
    this.onPlotDone = null; // (bug, plotId): she ate everything in her plot and came back
    this.bugs = [];
  }

  edible(i) { return i >= 0 && !this.idx.hidden[i]; }

  // Where she sits on clover i: on top of its leaves.
  sitPoint(i, out) {
    const x = this.idx.x[i], z = this.idx.z[i], r = this.idx.r[i];
    const top = this.clumpOf[i] >= 0 ? STEM_H * (r / (CLOVER_R * 0.7)) * 1.8 : STEM_H * (r / CLOVER_R);
    return out.set(x, heightAt(x, z) + top + 0.01, z);
  }

  claimed(i, bug) { return this.bugs.some((b) => b !== bug && b.target === i); }

  // Can this ladybug eat clover i? Not if it's gone, another ladybug is on it,
  // or she's been sent to a plot and it's outside that plot.
  canEat(i, bug) {
    return !this.idx.hidden[i] && !this.claimed(i, bug) && (bug.plot < 0 || this.plotOf[i] === bug.plot);
  }

  // The nearest clover she can eat within `reach` of a point.
  nearestEdible(pos, reach, bug) {
    let best = -1, bd = Infinity;
    this.idx.forNear(pos.x, pos.z, reach, (i) => {
      if (!this.canEat(i, bug)) return;
      const d = Math.hypot(this.idx.x[i] - pos.x, this.idx.z[i] - pos.z);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  // Somewhere new to eat, near `around` (you, or the middle of her plot).
  // Clumps first (she loves the thick stuff, and eating one down uncovers
  // whatever is buried there), then any clovers.
  findSpot(around, bug) {
    let best = -1, bd = Infinity;
    for (const c of this.clumps) {
      if (c.remaining <= 0) continue;
      const d = Math.hypot(c.x - around.x, c.z - around.z);
      if (d > GRAZE_RANGE || d >= bd) continue;
      if (this.bugs.some((b) => b !== bug && b.target >= 0 && this.clumpOf[b.target] === c.id)) continue;
      const m = c.members.find((i) => this.canEat(i, bug));
      if (m !== undefined) { best = m; bd = d; }
    }
    if (best >= 0) return best;
    // No clumps: try a few random spots, away from the other ladybugs.
    const p = new THREE.Vector3();
    const plot = bug.plot >= 0 ? this.meadow.plots[bug.plot] : null;
    for (let k = 0; k < 16; k++) {
      if (plot) p.set(plot.x0 + 0.5 + Math.random() * (PLOT_SIZE - 1), 0, plot.z0 + 0.5 + Math.random() * (PLOT_SIZE - 1));
      else {
        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * (GRAZE_RANGE - 2);
        p.set(around.x + Math.cos(a) * r, 0, around.z + Math.sin(a) * r);
      }
      if (this.bugs.some((b) => b !== bug && b.target >= 0 &&
        Math.hypot(this.idx.x[b.target] - p.x, this.idx.z[b.target] - p.z) < 3)) continue;
      const i = this.nearestEdible(p, 1.5, bug);
      if (i >= 0) return i;
    }
    // In a plot, hunt down the last few stragglers too.
    if (plot) return this.nearestEdible(bug.pos, PLOT_SIZE * 1.5, bug);
    return -1;
  }

  // ---------- sending ladybugs to plots ----------
  plotCenter(id) {
    const p = this.meadow.plots[id];
    return _center.set(p.x0 + PLOT_SIZE / 2, 0, p.z0 + PLOT_SIZE / 2);
  }
  onPlot(id) { return this.bugs.filter((b) => b.plot === id).length; }
  followers() { return this.bugs.filter((b) => b.plot < 0).length; }

  // Send one of the ladybugs that are with you to work plot `id`.
  // Returns false if none are free.
  assign(id) {
    const b = this.bugs.find((x) => x.plot < 0);
    if (!b) return false;
    b.plot = id;
    if (b.state !== 'deliver') b.goHome(0.3); // drop what she's doing and fly over
    return true;
  }
  // Call every ladybug back to you. Returns how many came.
  recallAll() {
    let n = 0;
    for (const b of this.bugs) if (b.plot >= 0) { b.plot = -1; if (b.state !== 'deliver') b.goHome(0.5); n++; }
    return n;
  }
  // Her plot has nothing left to eat: back to you.
  plotFinished(bug) {
    const id = bug.plot;
    bug.plot = -1;
    bug.goHome(1);
    if (this.onPlotDone) this.onPlotDone(bug, id);
  }
  assignments() { return this.bugs.map((b) => b.plot); }
  restore(list) { (list || []).forEach((id, k) => { if (this.bugs[k] && this.meadow.plots[id]) this.bugs[k].plot = id; }); }

  eat(i) { this.meadow.take(i, false); }

  sell(bug, count) { if (count > 0 && this.onSell) this.onSell(bug, count); }

  // Make sure there are n ladybugs; new ones start at `from`.
  setCount(n, from) {
    while (this.bugs.length < n) {
      const b = new Ladybug(this.scene, from, this.bugs.length * 2.4);
      b.timer = 1.5 + this.bugs.length * 1.5;
      this.bugs.push(b);
    }
  }

  update(dt, player, camera) {
    for (const b of this.bugs) b.update(dt, player, camera, this);
  }
}
