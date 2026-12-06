// First-person walking: mouse to look, WASD to move, Shift to run, C to crouch.
import * as THREE from 'three';
import { heightAt, WALK_RADIUS, START, ROCKS } from './world.js';
import { pushOutOfShed } from './shed.js';

const EYE = 1.6, CROUCH_EYE = 0.85;
const WALK = 3.2, RUN = 6.0, CROUCH_SPEED = 1.5;
const JUMP = 5.2, GRAVITY = 16;  // jump about 0.85 m high
const STEP_UP = 0.25;            // rocks lower than this you just step onto
const BODY_R = 0.3;              // how wide you are, for bumping into rocks

export class Player {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;
    this.pos = new THREE.Vector3(START.x, 0, START.z);
    this.vel = new THREE.Vector3();
    this.yaw = START.yaw;
    this.pitch = -0.55;
    this.keys = new Set();
    this.locked = false;   // mouse captured by pointer lock
    this.dragLook = false; // fallback when pointer lock isn't available
    this.dragging = false;
    this.crouch = 0;       // 0 standing .. 1 crouched
    this.bob = 0;
    this.enabled = false;
    this.speedMult = 1;    // raised by Lucky Boots
    this.sensitivity = 1;  // mouse speed (from the settings)
    this.invertY = false;
    this.feet = null;      // height of your feet (set on the first update)
    this.vy = 0;           // up/down speed while jumping or falling
    this.onGround = true;
    camera.rotation.order = 'YXZ';

    addEventListener('keydown', (e) => { this.keys.add(e.code); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || (this.dragLook && this.dragging)) this.look(e.movementX, e.movementY);
    });
  }

  look(dx, dy) {
    const s = 0.0022 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch = Math.max(-1.5, Math.min(0.7, this.pitch - dy * s * (this.invertY ? -1 : 1)));
  }

  // Where your feet would rest at (x, z): the ground, or a rock top you're up on.
  floorAt(x, z) {
    let h = heightAt(x, z);
    for (const rock of ROCKS) {
      if (Math.hypot(x - rock.x, z - rock.z) < rock.r * 0.85 && this.feet >= rock.top - STEP_UP) h = Math.max(h, rock.top);
    }
    return h;
  }

  // Rocks are solid: unless you're up at (or above) a rock's top, you can't walk into it.
  bumpRocks() {
    const feet = this.feet === null ? heightAt(this.pos.x, this.pos.z) : this.feet;
    for (const rock of ROCKS) {
      if (feet >= rock.top - STEP_UP) continue; // low enough to step onto, or you're on top
      const dx = this.pos.x - rock.x, dz = this.pos.z - rock.z, d = Math.hypot(dx, dz);
      const min = rock.r + BODY_R;
      if (d >= min) continue;
      const s = d > 1e-4 ? min / d : 1;
      this.pos.x = rock.x + (d > 1e-4 ? dx : min) * s;
      this.pos.z = rock.z + (d > 1e-4 ? dz : 0) * s;
    }
  }

  forward(out = new THREE.Vector3()) {
    return this.camera.getWorldDirection(out);
  }

  update(dt) {
    const k = this.keys;
    const crouching = this.enabled && (k.has('KeyC') || k.has('ControlLeft'));
    this.crouch += ((crouching ? 1 : 0) - this.crouch) * Math.min(1, dt * 10);

    let fx = 0, fz = 0;
    if (this.enabled) {
      if (k.has('KeyW') || k.has('ArrowUp')) fz += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fz -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
    }
    const len = Math.hypot(fx, fz) || 1;
    const speed = this.speedMult *
      (crouching ? CROUCH_SPEED : (k.has('ShiftLeft') || k.has('ShiftRight')) ? RUN : WALK);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const tx = ((fx * cos - fz * sin) / len) * speed;
    const tz = ((-fx * sin - fz * cos) / len) * speed;
    const accel = Math.min(1, dt * 9);
    this.vel.x += (tx - this.vel.x) * accel;
    this.vel.z += (tz - this.vel.z) * accel;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // Soft edge: gently stop at the meadow's border.
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > WALK_RADIUS) { this.pos.x *= WALK_RADIUS / r; this.pos.z *= WALK_RADIUS / r; }
    pushOutOfShed(this.pos);
    this.bumpRocks();

    // Jumping and falling. `feet` is the height of your feet; the floor is
    // the ground, or the top of a rock you're standing on.
    if (this.feet === null) this.feet = heightAt(this.pos.x, this.pos.z);
    const floor = this.floorAt(this.pos.x, this.pos.z);
    if (this.enabled && k.has('Space') && this.onGround) { this.vy = JUMP; this.onGround = false; }
    this.vy -= GRAVITY * dt;
    this.feet += this.vy * dt;
    // Walking down a slope or off a low rock: stay on the floor instead of hopping.
    if (this.onGround && this.vy <= 0 && this.feet - floor < 0.35) this.feet = floor;
    if (this.feet <= floor) { this.feet = floor; this.vy = 0; this.onGround = true; }
    else this.onGround = false;

    const moving = this.onGround ? Math.hypot(this.vel.x, this.vel.z) : 0;
    this.bob += dt * moving * 2.2;
    const eye = EYE + (CROUCH_EYE - EYE) * this.crouch;
    this.pos.y = this.feet;
    this.camera.position.set(this.pos.x, this.pos.y + eye + Math.sin(this.bob) * 0.025 * Math.min(1, moving / 3), this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
