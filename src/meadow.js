// Gathering clovers, keeping track of how cleared each plot is, uncovering
// the lucky clovers buried in clumps, and the string lines that mark plots.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { PLOTS, PLOT_SIZE, plotAt } from './plots.js';

export const CLEAR_AT = 0.9;            // a plot counts as cleared at 90% gathered
export const PLOT_REWARD_PER_CLOVER = 0.25;
const HAND_SNAP = 0.1;                  // metres of slack when picking by hand
const LAYOUT = 6;                    // bump when where clovers grow changes (old saved meadows are reset)

export class Meadow {
  constructor(scene, field, lucky, events) {
    this.field = field;
    this.lucky = lucky;
    this.events = events; // { plotCleared(plot, reward), revealed(slot) }
    this.plots = PLOTS.map((p) => ({ ...p, total: 0, gathered: 0, done: false }));
    for (let i = 0; i < field.clovers.count; i++) if (field.plotOf[i] >= 0) this.plots[field.plotOf[i]].total++;
    // A plot with no clovers at all (the mowed lawn round the shed) counts as done.
    for (const p of this.plots) p.lawn = p.done = p.total === 0;
    this.foundClumps = new Set(); // clumps whose buried clover you've already picked
    this.buildMarkers(scene);
    this.buildStubble(scene);
  }

  // ---------- stubble: where a clover was picked or mowed, a pale cut patch
  // stays on the ground, so cleared ground (and mower stripes) are easy to see.
  buildStubble(scene) {
    const n = this.field.clovers.count;
    const geo = new THREE.CircleGeometry(0.06, 8).rotateX(-Math.PI / 2);
    this.stubble = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x9dbc5c }), n);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.stubble.setMatrixAt(i, zero);
    this.stubble.frustumCulled = false;
    scene.add(this.stubble);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3();
  }
  showStubble(i) {
    const f = this.field.clovers, s = (f.r[i] / 0.078) * (0.9 + ((i * 7919) % 100) / 250);
    const x = f.x[i], z = f.z[i];
    this._q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, (i * 2.39996) % 6.283);
    this.stubble.setMatrixAt(i, this._m.compose(this._p.set(x, heightAt(x, z) + 0.006, z), this._q, this._s.set(s, 1, s)));
    this.stubble.instanceMatrix.needsUpdate = true;
  }

  // ---------- gathering ----------
  // Pick ordinary clovers around (x, z). radius 0 = just the one under the dot.
  // Returns the indexes of the clovers picked (at most `max`).
  gather(x, z, radius, max) {
    const idx = this.field.clovers, out = [];
    if (max <= 0) return out;
    if (radius <= 0) {
      // By hand: the clover nearest the dot, even if the dot is a little off.
      let best = -1, bd = Infinity;
      idx.forNear(x, z, HAND_SNAP, (i) => {
        if (idx.hidden[i]) return;
        const d = Math.hypot(idx.x[i] - x, idx.z[i] - z);
        if (d < bd) { bd = d; best = i; }
      });
      if (best >= 0) out.push(best);
    } else {
      idx.forNear(x, z, radius, (i) => {
        if (idx.hidden[i]) return;
        out.push(i);
        return out.length >= max;
      });
    }
    for (const i of out) this.take(i, false);
    // Loose clover flowers in the sweep go too.
    if (radius > 0) this.field.blossoms.forNear(x, z, radius, (j) => { this.field.blossoms.gather(j); });
    return out;
  }

  // Is there anything to gather here? (for the crosshair)
  hasClover(x, z, radius) {
    const idx = this.field.clovers;
    return idx.forNear(x, z, radius > 0 ? radius : HAND_SNAP, (i) => !idx.hidden[i]);
  }

  // One clover leaves the meadow.
  take(i, loading) {
    const f = this.field;
    if (!f.clovers.gather(i)) return;
    this.showStubble(i);
    f.blossoms.forNear(f.clovers.x[i], f.clovers.z[i], 0.02, (j) => { f.blossoms.gather(j); }); // its flower goes with it
    const c = f.clumpOf[i];
    if (c >= 0) {
      const clump = f.clumps[c];
      clump.remaining--;
      if (clump.remaining === 0) this.uncover(clump);
    }
    const p = f.plotOf[i];
    if (p >= 0) {
      const plot = this.plots[p];
      plot.gathered++;
      if (!plot.done && !loading && plot.gathered >= plot.total * CLEAR_AT) this.clearPlot(plot);
    }
  }

  uncover(clump) {
    if (!clump.treasure || this.foundClumps.has(clump.id)) return;
    if (this.lucky.buried.some((s) => s.clump === clump)) return;
    const slot = this.lucky.reveal(clump);
    if (slot && this.events.revealed) this.events.revealed(slot);
  }

  clearPlot(plot, silent = false) {
    plot.done = true;
    this.showFlag(plot);
    // Bonus: any lucky clovers still buried in this plot pop up.
    for (const c of this.field.clumps) if (c.plot === plot.id && c.treasure) this.uncover(c);
    if (!silent && this.events.plotCleared) {
      this.events.plotCleared(plot, Math.round(plot.total * PLOT_REWARD_PER_CLOVER));
    }
  }

  plotProgress(plot) { return plot.total ? Math.min(1, plot.gathered / (plot.total * CLEAR_AT)) : 1; }
  allCleared() { return this.plots.every((p) => p.done); }

  // Clumps that still hide something, near a point (for Magnifying Glass glints).
  treasuresNear(pos, range) {
    return this.field.clumps.filter((c) => c.treasure && c.remaining > 0 && !this.foundClumps.has(c.id) &&
      Math.hypot(c.x - pos.x, c.z - pos.z) < range);
  }

  // Everything grows back: all clovers, all clumps, new treasure underneath.
  regrowAll(rng) {
    const f = this.field;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < f.clovers.count; i++) if (f.clovers.gone[i]) { f.clovers.regrow(i); this.stubble.setMatrixAt(i, zero); }
    this.stubble.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < f.blossoms.count; i++) if (f.blossoms.gone[i]) f.blossoms.regrow(i);
    for (const c of f.clumps) { c.remaining = c.members.length; if (c.treasure) c.leaves = rng() < 0.3 ? 5 : 4; }
    for (const p of this.plots) { p.gathered = 0; p.done = p.lawn; this.hideFlag(p); }
    this.foundClumps.clear();
  }

  // ---------- saving ----------
  serialize() {
    const n = this.field.clovers.count, bits = new Uint8Array(Math.ceil(n / 8));
    for (let i = 0; i < n; i++) if (this.field.clovers.gone[i]) bits[i >> 3] |= 1 << (i & 7);
    let s = '';
    for (let i = 0; i < bits.length; i += 8192) s += String.fromCharCode(...bits.subarray(i, i + 8192));
    return {
      layout: LAYOUT,
      count: n,
      gone: btoa(s),
      done: this.plots.filter((p) => p.done && !p.lawn).map((p) => p.id),
      found: [...this.foundClumps],
    };
  }

  load(data) {
    // Meadow layout changed since this was saved: start the meadow fresh.
    if (!data || data.layout !== LAYOUT || data.count !== this.field.clovers.count) return;
    for (const id of data.found || []) this.foundClumps.add(id);
    const s = atob(data.gone);
    for (let b = 0; b < s.length; b++) {
      const byte = s.charCodeAt(b);
      if (!byte) continue;
      for (let k = 0; k < 8; k++) if (byte & (1 << k)) this.take(b * 8 + k, true);
    }
    for (const id of data.done || []) if (this.plots[id]) this.clearPlot(this.plots[id], true);
  }

  // ---------- plot markers: string lines, corner stakes, and "cleared" flags ----------
  buildMarkers(scene) {
    const S = PLOT_SIZE;
    const edges = new Set(), posts = new Set();
    for (const p of this.plots) {
      const { cx, cz } = p;
      // Each edge once: an edge is drawn if a plot is on either side of it.
      edges.add(`h,${cx},${cz}`); edges.add(`h,${cx},${cz + 1}`);
      edges.add(`v,${cx},${cz}`); edges.add(`v,${cx + 1},${cz}`);
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) posts.add(`${cx + a},${cz + b}`);
    }
    const SEG = 1; // metres per string piece, so it follows the ground
    const strings = new THREE.InstancedMesh(new THREE.BoxGeometry(SEG, 0.012, 0.012),
      new THREE.MeshLambertMaterial({ color: 0xf2e6b8 }), edges.size * (S / SEG));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3();
    let n = 0;
    for (const key of edges) {
      const [dir, gx, gz] = key.split(',');
      const x0 = Number(gx) * S, z0 = Number(gz) * S;
      for (let k = 0; k < S / SEG; k++) {
        if (dir === 'h') { a.set(x0 + k * SEG, 0, z0); b.set(x0 + (k + 1) * SEG, 0, z0); }
        else { a.set(x0, 0, z0 + k * SEG); b.set(x0, 0, z0 + (k + 1) * SEG); }
        a.y = heightAt(a.x, a.z) + 0.16; b.y = heightAt(b.x, b.z) + 0.16;
        mid.addVectors(a, b).multiplyScalar(0.5);
        const len = a.distanceTo(b);
        const yaw = dir === 'h' ? 0 : -Math.PI / 2;
        e.set(0, yaw, Math.atan2(b.y - a.y, SEG), 'YXZ');
        strings.setMatrixAt(n++, m.compose(mid, q.setFromEuler(e), new THREE.Vector3(len / SEG, 1, 1)));
      }
    }
    strings.count = n;
    const stakes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.4, 0.05).translate(0, 0.12, 0),
      new THREE.MeshLambertMaterial({ color: 0x8a5a32, flatShading: true }), posts.size);
    n = 0;
    for (const key of posts) {
      const [gx, gz] = key.split(',').map(Number);
      const x = gx * S, z = gz * S;
      stakes.setMatrixAt(n++, m.compose(a.set(x, heightAt(x, z), z), q.identity(), one));
    }
    stakes.count = n;
    scene.add(strings, stakes);

    // A little golden flag in the middle of each cleared plot.
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 5).translate(0, 0.55, 0),
      new THREE.MeshLambertMaterial({ color: 0x8a5a32 }), this.plots.length);
    const flagGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.08, 0), new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(0.38, 0.94, 0)]);
    flagGeo.computeVertexNormals();
    const flags = new THREE.InstancedMesh(flagGeo,
      new THREE.MeshLambertMaterial({ color: 0xf2c230, side: THREE.DoubleSide }), this.plots.length);
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.plots.length; i++) { poles.setMatrixAt(i, hidden); flags.setMatrixAt(i, hidden); }
    poles.frustumCulled = flags.frustumCulled = false;
    scene.add(poles, flags);
    this.flagMeshes = { poles, flags };
  }

  showFlag(plot) {
    const x = plot.x0 + PLOT_SIZE / 2, z = plot.z0 + PLOT_SIZE / 2;
    const m = new THREE.Matrix4().makeTranslation(x, heightAt(x, z), z);
    for (const mesh of Object.values(this.flagMeshes)) { mesh.setMatrixAt(plot.id, m); mesh.instanceMatrix.needsUpdate = true; }
  }
  hideFlag(plot) {
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const mesh of Object.values(this.flagMeshes)) { mesh.setMatrixAt(plot.id, m); mesh.instanceMatrix.needsUpdate = true; }
  }
}

export { plotAt };
