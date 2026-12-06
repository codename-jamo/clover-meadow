// The Push Mower: the first machine. Press Q to take it out; it rolls in
// front of you and mows a strip as you walk, filling your carrier. It never
// cuts lucky clovers (they aren't in the ordinary-clover list at all).
import * as THREE from 'three';
import { heightAt } from './world.js';

const AHEAD = 0.95;      // metres in front of your feet where the cutter is
const WHEEL_R = 0.11;

function makeMowerModel() {
  const red = new THREE.MeshLambertMaterial({ color: 0xc8382e, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2a2a, flatShading: true });
  const metal = new THREE.MeshLambertMaterial({ color: 0xb8bcc0, flatShading: true });
  const root = new THREE.Group();

  // The deck: a low red box that we stretch to the cutting width.
  const deck = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.42), red);
  body.position.y = 0.11;
  const lip = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.03, 0.44), dark);
  lip.position.y = 0.06;
  deck.add(body, lip);
  root.add(deck);

  // Wheels on both sides (they move out as the deck gets wider).
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.05, 10), dark);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, WHEEL_R, sz * 0.17);
    w.userData.side = sx;
    root.add(w);
    wheels.push(w);
  }

  // Handle: two bars from the back of the deck up towards your hands, and a grip.
  const handle = new THREE.Group();
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 5), metal);
    bar.position.set(sx * 0.2, 0.55, 0.45);
    bar.rotation.x = 0.72; // leans back towards you
    handle.add(bar);
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 6), dark);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, 0.95, 0.8);
  handle.add(grip);
  root.add(handle);

  return { root, deck, wheels };
}

export class PushMower {
  constructor(scene) {
    const m = makeMowerModel();
    this.root = m.root; this.deck = m.deck; this.wheels = m.wheels;
    this.root.visible = false;
    scene.add(this.root);
    this.out = false;
    this.width = 0;
    this.spin = 0;
    this.cut = new THREE.Vector3(); // centre of the cutter, on the ground
    this.last = null;               // where we last mowed
  }

  setWidth(w) {
    this.width = w;
    this.deck.scale.x = Math.max(0.01, w);
    for (const wh of this.wheels) wh.position.x = wh.userData.side * (w / 2 + 0.04);
  }

  toggle(on = !this.out) {
    this.out = on && this.width > 0;
    this.root.visible = this.out;
    this.last = null;
    return this.out;
  }

  // Follow the player. Returns the point to mow at (or null if not moving).
  update(dt, player) {
    if (!this.out) return null;
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    this.cut.set(player.pos.x - sin * AHEAD, 0, player.pos.z - cos * AHEAD);
    this.cut.y = heightAt(this.cut.x, this.cut.z);
    this.root.position.copy(this.cut);
    this.root.rotation.y = player.yaw;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    this.spin += (speed * dt) / WHEEL_R;
    for (const w of this.wheels) w.rotation.x = this.spin;
    if (speed < 0.3) return null;
    // Mow whenever we've rolled a little way since last time.
    if (this.last && this.last.distanceTo(this.cut) < this.width * 0.25) return null;
    (this.last ||= new THREE.Vector3()).copy(this.cut);
    return this.cut;
  }
}
