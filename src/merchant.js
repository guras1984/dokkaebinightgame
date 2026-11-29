// 보부상: a travelling pedlar who visits the camp every few days (morning → dusk) and sells for 도깨비 구슬.
// One offer is always 구슬 → 엽전, so beads never pile up with nothing to buy.
import * as THREE from 'three';
import { buildCharacter, animateCharacter } from './character.js';

export const MERCHANT_EVERY = 4;

// cost is in beads; give(p) hands the goods to the player (returns a short label for the popup)
const POOL = [
  { id: 'charm', icon: '📜', name: '부적 ×3', cost: 5, give: (p) => { p.inv.charm += 3; } },
  { id: 'herb', icon: '🌿', name: '약초 ×3', cost: 4, give: (p) => { p.inv.herb += 3; } },
  { id: 'stone', icon: '🪨', name: '돌 ×12', cost: 6, give: (p) => { p.inv.stone += 12; } },
  { id: 'wood', icon: '🪵', name: '나무 ×15', cost: 5, give: (p) => { p.inv.wood += 15; } },
  { id: 'cracker', icon: '🧨', name: '폭죽 함정 ×2', cost: 4, give: (p) => { p.inv.cracker += 2; } },
  { id: 'meat', icon: '🍖', name: '구운 고기 ×3', cost: 4, give: (p) => { p.inv.meat += 3; } },
  { id: 'arrow', icon: '➶', name: '화살 ×12', cost: 3, give: (p) => { p.inv.arrow += 12; } },
  { id: 'train', icon: '⚔️', name: '무기 단련 +1', cost: 15, give: (p) => { const w = p.weapon; p.wlv[w] = Math.min(10, (p.wlv[w] || 0) + 1); } },
];
export const COIN_OFFER = { id: 'coins', icon: '🪙', name: '엽전 ×2', cost: 12, coins: 2 };

function seeded(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class Merchant {
  constructor(scene) {
    this.scene = scene;
    this.rig = buildCharacter({ kind: 'hero', skin: 0xf0c9a0, top: 0x6b8a5a, pants: 0x4a3a2a, hair: 0x2a1f1a });
    // the big A-frame pack (지게) full of goods
    const M = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    const pack = new THREE.Group();
    for (const sx of [-0.28, 0.28]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.08), M(0x8a5a2b)); leg.position.set(sx, 0.2, 0); pack.add(leg); }
    const load = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.7, 0.45), M(0xc9a36a)); load.position.set(0, 0.45, -0.05); pack.add(load);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.5), M(0x3a5a9a)); cloth.position.set(0, 0.85, -0.05); pack.add(cloth);
    pack.position.set(0, 0.2, -0.42);
    this.rig.torso.add(pack);
    // straw hat
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.55, 0.22, 10), M(0xd9b04a));
    hat.position.y = 0.42; this.rig.head.add(hat);
    this.rig.root.visible = false;
    scene.add(this.rig.root);
    this.pos = this.rig.root.position;
    this.here = false;
    this.offers = [];
    this.time = 0;
  }

  /** a new day: is it a market day? place the pedlar near the fire and pick today's goods */
  arrive(day, fire) {
    this.here = day >= MERCHANT_EVERY && day % MERCHANT_EVERY === 0;
    this.rig.root.visible = this.here;
    if (!this.here) return false;
    const r = seeded(day * 7919);
    const a = r() * Math.PI * 2;
    this.pos.set(fire.x + Math.sin(a) * 3.4, 0, fire.z + Math.cos(a) * 3.4);
    this.rig.root.rotation.y = Math.atan2(fire.x - this.pos.x, fire.z - this.pos.z);
    const pool = [...POOL].sort(() => r() - 0.5);
    this.offers = [{ ...COIN_OFFER, left: 3 }, ...pool.slice(0, 2).map((o) => ({ ...o, left: 2 }))];
    return true;
  }

  leave() { this.here = false; this.rig.root.visible = false; }

  near(x, z) { return this.here && Math.hypot(this.pos.x - x, this.pos.z - z) < 2.3; }

  update(dt, playerPos) {
    if (!this.here) return;
    this.time += dt;
    // turn to look at you when you come close
    if (playerPos && Math.hypot(playerPos.x - this.pos.x, playerPos.z - this.pos.z) < 5) {
      const want = Math.atan2(playerPos.x - this.pos.x, playerPos.z - this.pos.z);
      let d = want - this.rig.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.rig.root.rotation.y += d * Math.min(1, dt * 4);
    }
    animateCharacter(this.rig, { dist: 0, speedRatio: 0, attack: -1, roll: -1, windup: 0, time: this.time }, dt);
  }
}
