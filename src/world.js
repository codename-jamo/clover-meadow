// The meadow itself: noise helpers, ground shape, sky, light, trees and rocks.
import * as THREE from 'three';

// The Backyard: a small meadow, about 50 m across.
export const MEADOW_RADIUS = 26; // clovers grow inside this circle (metres)
export const WALK_RADIUS = 31;   // the player can't walk further than this from the centre

// The garden shed stands at the edge of the meadow, its door facing the middle.
// Its half-size includes the stone base.
export const SHED = { x: 3, z: -25, rot: Math.atan2(-3, 25), hw: 1.65, hd: 1.35 };
// The Clover Stand, where you sell: right beside the shed, facing the same way.
export const STAND = (() => {
  const c = Math.cos(SHED.rot), s = Math.sin(SHED.rot), lx = 4.3, lz = 0.6; // spot in the shed's own coordinates
  return { x: SHED.x + lx * c + lz * s, z: SHED.z - lx * s + lz * c, rot: SHED.rot, hw: 1.25, hd: 0.75 };
})();
// The grass within this many metres of the shed or stand is a mowed lawn.
export const LAWN_R = 4.5;
// Where you start: in front of the shed and stand, looking out over the meadow.
export const START = { x: 4.5, z: -20, yaw: Math.PI };

// Convert a world point into a building's own coordinates (x along its front, +z out of the front).
export function siteLocal(site, x, z) {
  const dx = x - site.x, dz = z - site.z, c = Math.cos(site.rot), s = Math.sin(site.rot);
  return [dx * c - dz * s, dx * s + dz * c];
}
export const shedLocal = (x, z) => siteLocal(SHED, x, z);
// Is a point inside the shed or the stand (plus a margin)? Nothing grows there.
export function insideShed(x, z, margin = 0) {
  return [SHED, STAND].some((site) => {
    const [lx, lz] = siteLocal(site, x, z);
    return Math.abs(lx) < site.hw + margin && Math.abs(lz) < site.hd + margin;
  });
}

// ---------- small math helpers ----------
export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export function fbm(x, y, seed = 0, octaves = 4) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, y * freq, seed + i * 17);
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
}

// Ground height at any point: gentle rolls in the meadow, hills beyond it.
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  let h = (fbm(x * 0.035, z * 0.035, 11, 3) - 0.5) * 2.4;
  h += smoothstep(MEADOW_RADIUS + 5, MEADOW_RADIUS + 70, r) * (4 + fbm(x * 0.015, z * 0.015, 5, 3) * 26);
  return h;
}

// How lush the clover is at a point (0 = bare grass, 1 = thick clover patch).
export function patchAt(x, z) {
  return smoothstep(0.38, 0.62, fbm(x * 0.09, z * 0.09, 23, 3));
}

// ---------- building the scene ----------
export function buildWorld(scene, rng) {
  const horizon = new THREE.Color(0xdcefff);
  const sunDir = new THREE.Vector3(0.45, 0.62, 0.35).normalize();

  scene.background = horizon.clone();
  scene.fog = new THREE.Fog(horizon, 28, 170);

  // Lights: soft sky/ground fill plus warm sun.
  scene.add(new THREE.HemisphereLight(0xd8ecff, 0x557a2c, 1.9));
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.4);
  sun.position.copy(sunDir).multiplyScalar(100);
  scene.add(sun);

  // Sky dome with a gradient and a soft sun.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x63a9ea) },
        horizon: { value: horizon },
        sunDir: { value: sunDir },
      },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 c = mix(horizon, top, pow(h, 0.55));
          float s = max(dot(d, sunDir), 0.0);
          c += vec3(1.0, 0.92, 0.75) * (pow(s, 900.0) * 2.0 + pow(s, 12.0) * 0.18);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = -1;
  scene.add(sky);

  // Ground.
  const ground = new THREE.PlaneGeometry(320, 320, 160, 160);
  ground.rotateX(-Math.PI / 2);
  const pos = ground.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const deep = new THREE.Color(0x3f6a24), light = new THREE.Color(0x6a9636), dry = new THREE.Color(0x8c9a4c);
  const c = new THREE.Color();
  const lawnA = new THREE.Color(0x78b043), lawnB = new THREE.Color(0x6ca23b);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    c.copy(deep).lerp(light, fbm(x * 0.06, z * 0.06, 41, 3));
    c.lerp(dry, smoothstep(0.55, 0.8, fbm(x * 0.02, z * 0.02, 43, 2)) * 0.6);
    // Mowed lawn round the shed and stand: a fresh, even green with soft mowing stripes.
    const toLawn = Math.min(Math.hypot(x - SHED.x, z - SHED.z), Math.hypot(x - STAND.x, z - STAND.z));
    const mown = smoothstep(LAWN_R + 1, LAWN_R - 0.5, toLawn);
    if (mown > 0) c.lerp((Math.floor(x / 4) & 1) ? lawnA : lawnB, mown * 0.85);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  ground.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  scene.add(new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));

  addTrees(scene, rng);
  addRocks(scene, rng);

  return { sky, sunDir };
}

function addTrees(scene, rng) {
  const N = 110;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 6).translate(0, 0.5, 0);
  const roundGeo = new THREE.IcosahedronGeometry(1, 0);
  const pineGeo = new THREE.ConeGeometry(1, 2.4, 7).translate(0, 1.2, 0);
  const mat = new THREE.MeshLambertMaterial({ flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, mat, N);
  const rounds = new THREE.InstancedMesh(roundGeo, mat, N);
  const pines = new THREE.InstancedMesh(pineGeo, mat, N);
  let nr = 0, np = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = rng() * Math.PI * 2;
    const r = WALK_RADIUS + 2 + rng() * 45;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = heightAt(x, z) - 0.15;
    const H = 2.6 + rng() * 3.2;
    q.setFromEuler(new THREE.Euler(0, rng() * 6.28, 0));
    trunks.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.set(1, H * 0.5, 1)));
    trunks.setColorAt(i, col.setHSL(0.07, 0.35, 0.28 + rng() * 0.08));
    if (rng() < 0.6) {
      const R = 1.3 + rng() * 1.1;
      rounds.setMatrixAt(nr, m.compose(p.set(x, y + H * 0.5 + R * 0.55, z), q, s.set(R, R * 1.1, R)));
      rounds.setColorAt(nr++, col.setHSL(0.22 + rng() * 0.08, 0.45, 0.32 + rng() * 0.1));
    } else {
      const S = 1.0 + rng() * 0.6;
      pines.setMatrixAt(np, m.compose(p.set(x, y + H * 0.25, z), q, s.set(S, S * 1.3, S)));
      pines.setColorAt(np++, col.setHSL(0.3 + rng() * 0.05, 0.4, 0.22 + rng() * 0.07));
    }
  }
  rounds.count = nr; pines.count = np;
  scene.add(trunks, rounds, pines);
}

// Rocks are solid. Each is { x, z, r (radius), top (height of its top) }.
export const ROCKS = [];
export function rockAt(x, z, margin = 0) {
  return ROCKS.find((k) => Math.hypot(x - k.x, z - k.z) < k.r + margin) || null;
}

function addRocks(scene, rng) {
  const N = 16;
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ flatShading: true }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = rng() * Math.PI * 2, r = 4 + rng() * (MEADOW_RADIUS - 4);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const k = 0.3 + rng() * 0.6;
    if (insideShed(x, z, 1.5) || Math.hypot(x - START.x, z - START.z) < 2) { rocks.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
    q.setFromEuler(new THREE.Euler(rng(), rng() * 6.28, rng()));
    rocks.setMatrixAt(i, m.compose(p.set(x, heightAt(x, z) + k * 0.1, z), q, s.set(k * 1.3, k * 0.6, k)));
    // For bumping into and standing on: a rough cylinder around the rock.
    ROCKS.push({ x, z, r: k * 1.1, top: heightAt(x, z) + k * 0.65 });
    rocks.setColorAt(i, col.setHSL(0.1, 0.06, 0.5 + rng() * 0.12));
  }
  scene.add(rocks);
}
