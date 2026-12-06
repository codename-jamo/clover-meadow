// Clovers, grass and blossoms: shapes built in code, drawn by the thousand with
// instancing, bent by a wind program that runs on the graphics card.
import * as THREE from 'three';

// Shared wind settings. Changing these values moves every plant at once.
export const wind = {
  uTime: { value: 0 },
  uWindDir: { value: new THREE.Vector2(0.8, 0.6).normalize() },
  uWindStrength: { value: 1.0 },
};

const WIND_CHUNK = /* glsl */`
vec4 mvPosition = vec4( transformed, 1.0 );
vec3 wBase = vec3( 0.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  wBase = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
#endif
wBase = ( modelMatrix * vec4( wBase, 1.0 ) ).xyz;
{
  float hgt = max( transformed.y, 0.0 );
  float wave = 0.5 + 0.5 * sin( dot( wBase.xz, uWindDir ) * 0.16 - uTime * 1.35 );
  float gust = wave * wave * wave;
  float flutter = sin( uTime * 2.7 + wBase.x * 1.9 + wBase.z * 1.3 ) * 0.22
                + sin( uTime * 6.1 + wBase.z * 3.7 + transformed.x * 40.0 ) * 0.10;
  float amt = ( 0.2 + gust * 1.1 + flutter ) * hgt * uWindStrength * 0.45;
  mvPosition.xz += uWindDir * amt;
  mvPosition.y -= abs( amt ) * 0.35;
}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

export function makeWindMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wind);
    shader.vertexShader =
      'uniform float uTime;\nuniform vec2 uWindDir;\nuniform float uWindStrength;\n' +
      shader.vertexShader.replace('#include <project_vertex>', WIND_CHUNK);
  };
  mat.customProgramCacheKey = () => 'wind-v1';
  return mat;
}

// ---------- shapes ----------
// A tiny helper that collects triangles with a colour per corner.
class ShapeBuilder {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, ca, cb, cc) {
    this.p.push(...a, ...b, ...c);
    this.c.push(...ca, ...cb, ...cc);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}

// Heart outline: the classic clover leaflet. Tip at (0,0), lobes outward (+u).
const HEART = (() => {
  const pts = [], n = 10; // corners per leaflet: fewer = faster, more = rounder
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([(hy + 17) / 29, hx / 16]);
  }
  return pts;
})();

const STEM_H = 0.085;

function addStem(b, h, w, col) {
  b.tri([-w, 0, 0], [w, 0, 0], [0, h, 0], col, col, col);
  b.tri([0, 0, -w], [0, 0, w], [0, h, 0], col, col, col);
}

// One clover with `leaves` heart-shaped leaflets around a stem.
export function makeCloverGeometry(leaves) {
  const b = new ShapeBuilder();
  const L = 0.075, W = 0.036;
  const edge = [0.72, 0.72, 0.72], mid = [1, 1, 1], base = [0.85, 0.85, 0.85];
  addStem(b, STEM_H, 0.004, [0.55, 0.55, 0.5]);
  const lift = (u, v) => STEM_H + u * 0.12 + Math.abs(v) * 0.35;
  for (let k = 0; k < leaves; k++) {
    const a = (k / leaves) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const to3 = (u, v) => [u * ca - v * sa, lift(u, v), u * sa + v * ca];
    const centre = to3(L * 0.55, 0);
    for (let i = 0; i < HEART.length; i++) {
      const [u0, v0] = HEART[i], [u1, v1] = HEART[(i + 1) % HEART.length];
      const p0 = to3(u0 * L, v0 * W), p1 = to3(u1 * L, v1 * W);
      const c0 = u0 < 0.05 ? base : edge, c1 = u1 < 0.05 ? base : edge;
      b.tri(centre, p0, p1, mid, c0, c1);
    }
  }
  return b.build();
}

function makeGrassGeometry() {
  const b = new ShapeBuilder();
  const blades = [[0, 0.2], [2.1, 0.15], [4.2, 0.18], [1.1, 0.12]];
  for (const [a, h] of blades) {
    const dx = Math.cos(a), dz = Math.sin(a), w = 0.012;
    b.tri([-dz * w, 0, dx * w], [dz * w, 0, -dx * w], [dx * h * 0.35, h, dz * h * 0.35],
      [0.55, 0.55, 0.55], [0.55, 0.55, 0.55], [1, 1, 1]);
  }
  return b.build();
}

function makeBlossomGeometry() {
  const b = new ShapeBuilder();
  const h = 0.15;
  addStem(b, h, 0.004, [0.35, 0.55, 0.25]);
  const ball = new THREE.IcosahedronGeometry(0.024, 0).toNonIndexed();
  const p = ball.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const v = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k) * 0.85 + h + 0.015, p.getZ(i + k)]);
    const col = (y) => (y < h + 0.01 ? [1, 0.86, 0.9] : [1, 1, 1]);
    b.tri(v[0], v[1], v[2], col(v[0][1]), col(v[1][1]), col(v[2][1]));
  }
  return b.build();
}

export { makeGrassGeometry, makeBlossomGeometry, STEM_H };
// Placing the plants in the meadow lives in field.js.
