// The magnifying glass you hold in the corner of your view once you own it.
import * as THREE from 'three';

export class HeldMagnifier {
  constructor(camera) {
    const g = (this.group = new THREE.Group());
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 18),
      new THREE.MeshLambertMaterial({ color: 0xc9a44a, flatShading: true }));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.072, 18),
      new THREE.MeshLambertMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.14, 6),
      new THREE.MeshLambertMaterial({ color: 0x7a4a2a, flatShading: true }));
    handle.position.y = -0.155;
    g.add(ring, lens, handle);
    g.visible = false;
    g.scale.setScalar(0.75);
    this.base = new THREE.Vector3(0.36, -0.29, -0.62);
    g.position.copy(this.base);
    g.rotation.set(0.25, -0.55, 0.3);
    camera.add(g);
    this.dip = 0;
  }

  show(on) { this.group.visible = on; }

  // A little dip when you pick something.
  nudge() { this.dip = 1; }

  update(dt, player) {
    this.dip = Math.max(0, this.dip - dt * 4);
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const sway = Math.min(1, speed / 3);
    this.group.position.set(
      this.base.x + Math.cos(player.bob * 0.5) * 0.012 * sway,
      this.base.y + Math.abs(Math.sin(player.bob * 0.5)) * 0.014 * sway - Math.sin(this.dip * Math.PI) * 0.05 - player.crouch * 0.02,
      this.base.z,
    );
  }
}
