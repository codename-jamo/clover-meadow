// Little effects: a picked clover flying up to you, and hint glints.
import * as THREE from 'three';

function makeStarTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,230,1)');
  grad.addColorStop(0.25, 'rgba(255,245,170,0.6)');
  grad.addColorStop(1, 'rgba(255,240,150,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,240,0.9)';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, r = i % 2 ? 6 : 30;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.starTex = makeStarTexture();
  }

  flyToCamera(geometry, color, from, scale, rotY, camera, dur = 0.55) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
      vertexColors: true, side: THREE.DoubleSide, flatShading: true, color,
    }));
    mesh.position.copy(from);
    mesh.rotation.y = rotY;
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);
    this.items.push({ kind: 'fly', mesh, from: from.clone(), t: 0, dur, scale, camera });
  }

  glint(pos) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.starTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    sprite.position.copy(pos).add(new THREE.Vector3(0, 0.18, 0));
    this.scene.add(sprite);
    this.items.push({ kind: 'glint', mesh: sprite, t: 0, dur: 1.6 });
  }

  update(dt) {
    const target = new THREE.Vector3();
    this.items = this.items.filter((it) => {
      it.t += dt;
      const k = Math.min(1, it.t / it.dur);
      if (it.kind === 'fly') {
        // Aim at a point just below and in front of the eyes.
        it.camera.getWorldDirection(target);
        target.multiplyScalar(0.6).add(it.camera.position).add(new THREE.Vector3(0, -0.15, 0));
        const e = 1 - (1 - k) * (1 - k);
        it.mesh.position.lerpVectors(it.from, target, e);
        it.mesh.position.y += Math.sin(k * Math.PI) * 0.35;
        it.mesh.rotation.y += dt * 9;
        it.mesh.scale.setScalar(it.scale * (1 + k * 1.2) * (1 - k * k * 0.9));
      } else {
        const s = Math.sin(k * Math.PI);
        it.mesh.scale.setScalar(0.06 + s * 0.22);
        it.mesh.material.opacity = s;
        it.mesh.material.rotation = it.t * 1.5;
      }
      if (k >= 1) {
        this.scene.remove(it.mesh);
        it.mesh.material.dispose();
        return false;
      }
      return true;
    });
  }
}
