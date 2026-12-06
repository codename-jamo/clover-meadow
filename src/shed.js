// The Garden Shed (the shop, where you spend Luck) and the Clover Stand beside
// it (where you sell clovers). Little low-poly buildings made in code.
import * as THREE from 'three';
import { SHED, STAND, heightAt, siteLocal } from './world.js';

function signTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f6efd6'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#7a4a2a'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 118);
  g.fillStyle = '#5fae3e';
  for (const [dx, dy] of [[0, -16], [16, 0], [0, 16], [-16, 0]]) { g.beginPath(); g.arc(64 + dx, 64 + dy, 15, 0, 7); g.fill(); }
  g.fillStyle = '#2f5a1f'; g.font = 'bold 60px "Trebuchet MS", sans-serif'; g.textBaseline = 'middle';
  g.fillText(text, 104, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildShed(scene) {
  const g = new THREE.Group();
  const mats = new Map();
  const mat = (c) => mats.get(c) || mats.set(c, new THREE.MeshLambertMaterial({ color: c, flatShading: true })).get(c);
  const box = (w, h, d, c, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(x, y, z); g.add(m); return m;
  };
  const W = 3, D = 2.4, H = 2.2, F = 0.3; // width, depth, wall height, floor height

  box(W + 0.3, 1.0, D + 0.3, 0x9a9488, 0, F - 0.5, 0);           // stone base
  box(W, H, D, 0xc08550, 0, F + H / 2, 0);                         // walls
  for (let i = 1; i < 6; i++) box(W + 0.02, 0.03, D + 0.02, 0xa26c3e, 0, F + (i * H) / 6, 0); // plank lines
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.16, H + 0.05, 0.16, 0x8a5a32, (sx * W) / 2, F + H / 2, (sz * D) / 2);

  // Roof: a triangular prism with a little overhang.
  const over = 0.35, rh = 1.1;
  const shape = new THREE.Shape([
    new THREE.Vector2(-(D / 2 + over), 0), new THREE.Vector2(D / 2 + over, 0), new THREE.Vector2(0, rh),
  ]);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: W + 0.5, bevelEnabled: false });
  roofGeo.translate(0, 0, -(W + 0.5) / 2).rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, mat(0xa8463a));
  roof.position.y = F + H;
  g.add(roof);

  // Front: door, window with a flower box, sign.
  const front = D / 2;
  box(0.9, 1.75, 0.08, 0x7a4a2a, -0.55, F + 0.875, front + 0.03);
  box(0.06, 1.6, 0.03, 0x5e381f, -0.55, F + 0.875, front + 0.08);
  const knob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), mat(0xe0b84a));
  knob.position.set(-0.2, F + 0.9, front + 0.1); g.add(knob);
  box(0.8, 0.65, 0.06, 0xeee6d0, 0.75, F + 1.35, front + 0.03);
  box(0.66, 0.5, 0.06, 0x9fd3ea, 0.75, F + 1.35, front + 0.05);
  box(0.04, 0.5, 0.03, 0xeee6d0, 0.75, F + 1.35, front + 0.09);
  box(0.66, 0.04, 0.03, 0xeee6d0, 0.75, F + 1.35, front + 0.09);
  box(0.85, 0.16, 0.22, 0x8a5a32, 0.75, F + 0.95, front + 0.13);
  const flowerCols = [0xf2a7c3, 0xffe06a, 0xffffff, 0xd99cf0, 0xff9a6a];
  flowerCols.forEach((c, i) => {
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), mat(c));
    f.position.set(0.45 + i * 0.15, F + 1.09, front + 0.13); g.add(f);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.33),
    new THREE.MeshLambertMaterial({ map: signTexture('Garden Shed') }));
  sign.position.set(-0.1, F + H - 0.22, front + 0.07);
  g.add(sign);

  g.position.set(SHED.x, heightAt(SHED.x, SHED.z), SHED.z);
  g.rotation.y = SHED.rot;
  scene.add(g);
  return g;
}


// The Clover Stand: a market stall with a striped awning where you sell.
export function buildStand(scene) {
  const g = new THREE.Group();
  const mats = new Map();
  const mat = (c) => mats.get(c) || mats.set(c, new THREE.MeshLambertMaterial({ color: c, flatShading: true })).get(c);
  const box = (w, h, d, c, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(x, y, z); g.add(m); return m;
  };
  const W = 2.3, D = 1.3, CH = 0.95; // width, depth, counter height

  box(W, CH, D * 0.8, 0xc08550, 0, CH / 2, -0.1);                  // counter
  for (let i = 1; i < 4; i++) box(W + 0.02, 0.03, D * 0.8 + 0.02, 0xa26c3e, 0, (i * CH) / 4, -0.1);
  box(W + 0.2, 0.07, D, 0x8a5a32, 0, CH + 0.035, 0);              // counter top
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.1, 2.3, 0.1, 0x8a5a32, sx * (W / 2 + 0.05), 1.15, sz * (D / 2 - 0.05));

  // Striped awning, sloping down towards the front.
  const stripes = 8, aw = (W + 0.6) / stripes;
  for (let i = 0; i < stripes; i++) {
    const s = box(aw, 0.04, D + 0.7, i % 2 ? 0xffffff : 0x4f9e36, -(W + 0.6) / 2 + aw * (i + 0.5), 2.35, 0.2);
    s.rotation.x = 0.28;
  }
  // Scalloped edge along the front.
  for (let i = 0; i < stripes; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(aw / 2, 0.18, 4), mat(i % 2 ? 0xffffff : 0x4f9e36));
    f.rotation.x = Math.PI; f.rotation.y = Math.PI / 4;
    f.position.set(-(W + 0.6) / 2 + aw * (i + 0.5), 1.98, 0.2 + (D + 0.7) / 2 * Math.cos(0.28));
    g.add(f);
  }

  // Crates of clovers on the counter, and a little weighing scale.
  for (const x of [-0.7, 0.05]) {
    box(0.55, 0.2, 0.45, 0x9a6a3c, x, CH + 0.17, 0);
    for (let k = 0; k < 7; k++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), mat(k % 2 ? 0x5fae3e : 0x4a9a32));
      leaf.position.set(x - 0.18 + (k % 4) * 0.12, CH + 0.3, -0.1 + Math.floor(k / 4) * 0.18);
      g.add(leaf);
    }
  }
  box(0.08, 0.25, 0.08, 0xb8bcc0, 0.75, CH + 0.16, 0);
  box(0.4, 0.03, 0.3, 0xe0b84a, 0.75, CH + 0.3, 0);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.38), new THREE.MeshLambertMaterial({ map: signTexture('Clover Stand') }));
  sign.position.set(0, CH * 0.55, D * 0.4 - 0.1 + 0.02);
  g.add(sign);

  g.position.set(STAND.x, heightAt(STAND.x, STAND.z), STAND.z);
  g.rotation.y = STAND.rot;
  scene.add(g);
  return g;
}

// ---------- walking into, and using, the buildings ----------
const SITES = [SHED, STAND];

// Keep a walker (a circle of radius r) from passing through the shed or stand.
export function pushOutOfShed(pos, r = 0.35) {
  for (const site of SITES) {
    const [lx, lz] = siteLocal(site, pos.x, pos.z);
    const hx = site.hw + r, hz = site.hd + r;
    if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
    let nx = lx, nz = lz;
    if (hx - Math.abs(lx) < hz - Math.abs(lz)) nx = Math.sign(lx || 1) * hx;
    else nz = Math.sign(lz || 1) * hz;
    const c = Math.cos(site.rot), s = Math.sin(site.rot);
    pos.x = site.x + nx * c + nz * s;
    pos.z = site.z - nx * s + nz * c;
  }
}

// Close enough to a building, and looking at it, to use it?
function canUse(site, pos, forward, reach) {
  const [lx, lz] = siteLocal(site, pos.x, pos.z);
  const d = Math.hypot(Math.max(Math.abs(lx) - site.hw, 0), Math.max(Math.abs(lz) - site.hd, 0));
  if (d > reach) return false;
  const tx = site.x - pos.x, tz = site.z - pos.z, tl = Math.hypot(tx, tz) || 1;
  const fl = Math.hypot(forward.x, forward.z) || 1;
  return (tx * forward.x + tz * forward.z) / (tl * fl) > 0.35;
}
export const canUseShed = (pos, forward) => canUse(SHED, pos, forward, 2.2);
export const canUseStand = (pos, forward) => canUse(STAND, pos, forward, 2.2);

// A point just in front of the stand's counter (where ladybugs drop off clovers).
export function standCounter(out, height = 1.3) {
  const c = Math.cos(STAND.rot), s = Math.sin(STAND.rot), lz = STAND.hd + 0.3;
  out.x = STAND.x + lz * s;
  out.z = STAND.z + lz * c;
  out.y = heightAt(out.x, out.z) + height;
  return out;
}

// A point in the air just outside the shed door (where new critters fly out).
export function shedDoor(out, height = 1.2) {
  const c = Math.cos(SHED.rot), s = Math.sin(SHED.rot);
  out.x = SHED.x - 0.55 * c + 1.6 * s;
  out.z = SHED.z + 0.55 * s + 1.6 * c;
  out.y = heightAt(out.x, out.z) + height;
  return out;
}