import * as THREE from 'three';
import { tune, rules } from './config.js';
import { buildCharacter, animateCharacter, flash } from './character.js';
import { emptyInventory } from './items.js';
import { WEAPONS } from './weapons.js';
import { emptyMods } from './perks.js';

const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Player {
  constructor(scene) {
    this.rig = buildCharacter({ kind: 'hero', skin: 0xffd9b0, top: 0xf6f1e4, pants: 0x34406e, hair: 0x2a1f1a });
    scene.add(this.rig.root);
    this.pos = this.rig.root.position;
    this.vel = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.pos.set(0, 0, 2.4);
    this.vel.set(0, 0, 0);
    this.facing = Math.PI / 4;  // face the camera at the start
    this.mods = emptyMods();
    this.level = 1;
    this.xp = 0;
    this.hp = rules.playerHp;
    this.inv = emptyInventory();
    this.water = 100;
    this.food = 100;
    this.weapons = ['axe'];
    this.wlv = {};              // 무기 단련: weapon id → +level (each +10% damage)
    this.sandals = false;
    this.rod = false;
    this.fishT = 0;
    this.setWeapon('axe');
    this.setAxe(0);
    this.setArmor(0);
    this.setHelm(0);
    this.torchT = 0;
    this.attackT = -1;          // 0..1 while swinging
    this.attackHit = false;
    this.rollT = -1;
    this.rollCool = 0;
    this.rollChain = 0;         // how many rolls in the current chain
    this.rollQueued = false;    // roll pressed again mid-roll → chain into another
    this.rollDir = new THREE.Vector3();
    this.hurtT = 0;             // time since last hurt
    this.invuln = 0;
    this.knock = new THREE.Vector3();
    this.dead = false;
    this.time = 0;
    this.stats = { trees: 0, kills: 0, wood: 0, fed: 0, chests: 0, built: 0, rocks: 0 };
    this.rig.root.rotation.y = this.facing;
    this.rig.root.visible = true;
  }

  /** stone axe at the start, shiny bigger iron axe once crafted */
  setAxe(level) {
    // 0 stone, 1 iron, 2 steel (blue-white, bigger)
    level = level === true ? 1 : level === false ? 0 : level;
    this.axeLevel = level;
    const [, blade, edge] = this.rig.weapon.children;
    blade.material.color.setHex([0x8b8478, 0xc7cdd6, 0x9fc4ff][level]);
    edge.material.color.setHex([0xa69f92, 0xf6faff, 0xffffff][level]);
    const k = [1, 1.3, 1.55][level];
    blade.scale.set(1, k, k); edge.scale.set(1, k, 1);
  }
  get ironAxe() { return this.axeLevel >= 1; }

  /** show the right weapon in hand (meshes are built once, then toggled) */
  setWeapon(id) {
    this.weapon = id;
    const W = this.rig.weapon;
    if (!this.wMeshes) {
      const lam = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
      const box = (w, h, d, c, x, y, z, g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
      const mk = () => { const g = new THREE.Group(); W.add(g); return g; };
      this.axeParts = W.children.slice(0, 3);
      const spear = mk();
      box(0.06, 0.06, 1.7, 0x8a5a2b, 0, 0, 0.6, spear);
      box(0.1, 0.05, 0.3, 0xd6dde6, 0, 0, 1.55, spear);
      box(0.14, 0.06, 0.06, 0xc9413a, 0, 0, 1.35, spear);
      const sword = mk();
      box(0.08, 0.08, 0.22, 0x3a2a22, 0, 0, 0.05, sword);
      box(0.24, 0.06, 0.06, 0xd9b04a, 0, 0, 0.18, sword);
      box(0.05, 0.12, 0.85, 0xe6ecf2, 0, 0, 0.62, sword);
      const mace = mk();
      box(0.08, 0.08, 0.8, 0x5a3a22, 0, 0, 0.35, mace);
      box(0.34, 0.34, 0.34, 0x6c7480, 0, 0, 0.85, mace);
      for (const [x, y] of [[0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) box(0.1, 0.1, 0.1, 0xb0b8c4, x, y, 0.85, mace);
      const bow = mk();
      for (let i = -3; i <= 3; i++) box(0.06, 0.18, 0.06, 0x8a5a2b, 0, i * 0.15, 0.2 - Math.abs(i) * Math.abs(i) * 0.025, bow);
      box(0.015, 1.05, 0.015, 0xf2ede4, 0, 0, 0.0, bow);
      bow.rotation.x = -Math.PI / 2;
      const club = mk();
      box(0.12, 0.12, 0.55, 0x8a5a2b, 0, 0, 0.28, club);
      box(0.3, 0.3, 0.55, 0xf1c24b, 0, 0, 0.8, club);
      for (let i = 0; i < 3; i++) box(0.36, 0.06, 0.06, 0xfff0a0, 0, 0, 0.64 + i * 0.15, club);
      this.wMeshes = { spear, sword, mace, bow, club };
    }
    this.axeParts.forEach((m) => { m.visible = id === 'axe'; });
    for (const [k, g] of Object.entries(this.wMeshes)) g.visible = k === id;
  }

  /** outfits unlocked by achievements */
  setOutfit(id) {
    this.outfit = id;
    const head = this.rig.head, torso = this.rig.torso;
    if (!this.outfitParts) {
      const M = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
      const add = (parent, w, h, d, c, x, y, z, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c)); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; parent.add(m); return m; };
      const hatM = new THREE.MeshLambertMaterial({ color: 0x15151c, transparent: true, opacity: 0.92 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.04, 16), hatM); brim.position.y = 0.36; head.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.34, 12), hatM); crown.position.y = 0.54; head.add(crown);
      this.outfitParts = {
        gat: [brim, crown],
        mask: [add(head, 0.12, 0.3, 0.12, 0xe8dcc0, -0.2, 0.42, 0.05, 0.3), add(head, 0.12, 0.3, 0.12, 0xe8dcc0, 0.2, 0.42, 0.05, -0.3), add(head, 0.62, 0.12, 0.05, 0xc9413a, 0, 0.12, 0.31)],
        dragon: [add(torso, 0.86, 0.3, 0.5, 0xd9b04a, 0, 0.18, 0), add(torso, 0.3, 0.16, 0.54, 0xf1c24b, -0.42, 0.33, 0), add(torso, 0.3, 0.16, 0.54, 0xf1c24b, 0.42, 0.33, 0)],
      };
    }
    for (const [k, parts] of Object.entries(this.outfitParts)) parts.forEach((p) => { p.visible = k === id; });
    torso.material.color.setHex(id === 'redcoat' ? 0xb0303a : 0xf6f1e4);
    if (this.helm) for (const k of ['gat', 'mask']) this.outfitParts[k].forEach((p) => { p.visible = false; });   // a helmet replaces them
  }

  /** 갑옷 0–4: 가죽 → 쇠미늘 → 두정갑 → 금빛. Each looks different and takes off more damage. */
  setArmor(level) {
    this.armor = level === true ? 1 : Math.max(0, Math.min(4, level | 0));
    const t = this.rig.torso;
    if (this.armorGroup) { t.remove(this.armorGroup); this.armorGroup = null; }
    if (!this.armor) return;
    const g = new THREE.Group();
    const M = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra });
    const box = (w, h, d, mat, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    const L = this.armor;
    const main = M([0, 0x8a5a2b, 0x8a8f99, 0xa8262e, 0xe8b93a][L]);
    const trim = M([0, 0x5a3a1c, 0x5a606a, 0xf1c24b, 0xfff0a8][L]);
    // shoulders + belt (every level), chest piece grows with the level
    for (const sx of [-0.36, 0.36]) box(L >= 2 ? 0.34 : 0.3, 0.16, 0.52, main, sx, 0.33, 0);
    box(0.84, 0.12, 0.5, trim, 0, -0.3, 0);
    if (L === 1) box(0.6, 0.4, 0.06, main, 0, 0.02, 0.24);
    else {
      box(0.84, 0.62, 0.5, main, 0, 0.03, 0);   // a full vest over the jeogori
      if (L === 2) for (let r = 0; r < 3; r++) box(0.7, 0.05, 0.04, trim, 0, 0.2 - r * 0.18, 0.27);   // rows of scales
      if (L >= 3) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) box(0.06, 0.06, 0.04, trim, -0.27 + c * 0.18, 0.22 - r * 0.18, 0.27);   // studs
      if (L === 4) { const glint = box(0.16, 0.16, 0.05, M(0xffffff, { emissive: 0xfff0a8, emissiveIntensity: 0.6 }), 0, 0.04, 0.29); glint.rotation.z = Math.PI / 4; }
    }
    t.add(g);
    this.armorGroup = g;
  }
  get armorCut() { return [0, 0.35, 0.45, 0.55, 0.65][this.armor || 0]; }

  /** 투구 0–3: 머리띠 → 쇠 투구 → 금 투구 (more health; hides the 갓/탈 while worn) */
  setHelm(level) {
    this.helm = Math.max(0, Math.min(3, level | 0));
    const h = this.rig.head;
    if (this.helmGroup) { h.remove(this.helmGroup); this.helmGroup = null; }
    if (this.outfitParts) for (const k of ['gat', 'mask']) if (this.outfitParts[k]) this.outfitParts[k].forEach((p) => { p.visible = !this.helm && this.outfit === k; });
    if (!this.helm) return;
    const g = new THREE.Group();
    const M = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    const box = (w, hh, d, mat, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    if (this.helm === 1) {
      box(0.64, 0.1, 0.64, M(0xc9413a), 0, 0.12, 0);
      box(0.1, 0.24, 0.06, M(0xc9413a), 0.12, 0.02, -0.33);
    } else {
      const c = this.helm === 2 ? 0x8a8f99 : 0xe8b93a, d = this.helm === 2 ? 0x5a606a : 0xfff0a8;
      box(0.68, 0.26, 0.68, M(c), 0, 0.3, 0);
      box(0.76, 0.06, 0.76, M(d), 0, 0.18, 0);
      box(0.12, 0.22, 0.12, M(d), 0, 0.52, 0);
      if (this.helm === 3) box(0.06, 0.34, 0.22, M(0xc9413a), 0, 0.74, -0.04);   // red plume
    }
    h.add(g);
    this.helmGroup = g;
  }
  get helmHp() { return [0, 10, 25, 40][this.helm || 0]; }

  get maxHp() { return rules.playerHp + this.mods.maxHp + this.helmHp; }

  get wood() { return this.inv.wood; }
  set wood(v) { this.inv.wood = v; }

  get rolling() { return this.rollT >= 0; }
  get attacking() { return this.attackT >= 0; }

  startAttack(aimAngle) {
    if (this.attacking || this.rolling || this.dead) return false;
    this.attackT = 0;
    this.atkTime = (this.weapon === 'axe' ? tune.attackTime : WEAPONS[this.weapon].time) / (1 + this.mods.atk);
    this.attackHit = false;
    if (aimAngle !== null && aimAngle !== undefined) this.facing = aimAngle;
    return true;
  }

  startRoll(dir) {
    if (this.dead) return false;
    if (this.rolling) {
      // buffer the press; the next roll starts the moment this one lands
      if (this.rollT > 0.25 && this.rollChain < tune.rollChain + this.mods.roll) this.rollQueued = true;
      return false;
    }
    if (this.rollCool > 0) return false;
    this.rollChain = 1;
    this.beginRoll(dir);
    return true;
  }

  beginRoll(dir) {
    this.attackT = -1;
    this.rollT = 0;
    this.rollQueued = false;
    if (dir.lengthSq() < 0.01) dir.set(Math.sin(this.facing), 0, Math.cos(this.facing));
    this.rollDir.copy(dir).normalize();
    this.facing = Math.atan2(this.rollDir.x, this.rollDir.z);
    return true;
  }

  hurt(amount, fromX, fromZ) {
    if (this.invuln > 0 || this.rolling || this.dead) return false;
    if (this.armor) amount = Math.round(amount * (1 - this.armorCut));
    this.lastDamage = amount;
    this.hp = Math.max(0, this.hp - amount);
    this.hurtT = 0;
    this.invuln = rules.hurtGrace;
    flash(this.rig, 1);
    const dx = this.pos.x - fromX, dz = this.pos.z - fromZ, d = Math.hypot(dx, dz) || 1;
    this.knock.set((dx / d) * 7, 0, (dz / d) * 7);
    this.attackT = -1;
    if (this.hp <= 0) this.dead = true;
    return true;
  }

  /**
   * @param wish world-space move vector (length 0..1)
   * returns 'strike' on the frame the axe lands
   */
  update(dt, wish, world) {
    this.time += dt;
    this.hurtT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.rollCool = Math.max(0, this.rollCool - dt);
    let event = null;
    const before = this.pos.clone();

    if (this.dead) {
      this.vel.multiplyScalar(0.85);
      this.rig.spin.rotation.z = Math.min(Math.PI / 2, this.rig.spin.rotation.z + dt * 4);
      return null;
    }

    if (this.rolling) {
      this.rollT += dt / tune.rollTime;
      const s = tune.rollSpeed * (1 - this.rollT * 0.55);
      this.vel.set(this.rollDir.x * s, 0, this.rollDir.z * s);
      if (this.rollT >= 1) {
        if (this.rollQueued) {
          // chain: roll again toward wherever the stick points now
          this.rollChain += 1;
          this.beginRoll(wish.clone());
        } else {
          this.rollT = -1; this.rollChain = 0;
          this.rollCool = tune.rollCooldown; this.vel.multiplyScalar(0.45);
        }
      }
    } else {
      // slower while swinging so the chop feels planted
      const slow = this.attacking ? 0.35 : 1;
      const target = new THREE.Vector3(wish.x, 0, wish.z).multiplyScalar(tune.moveSpeed * slow * (this.sandals ? 1.15 : 1) * (1 + this.mods.speed));
      const rate = target.lengthSq() > this.vel.lengthSq() ? tune.accel : tune.decel;
      const diff = target.sub(this.vel);
      const step = rate * dt;
      if (diff.length() <= step) this.vel.add(diff); else this.vel.addScaledVector(diff.normalize(), step);
      if (!this.attacking && wish.lengthSq() > 0.0004) {
        const want = Math.atan2(wish.x, wish.z);
        this.facing += angDiff(this.facing, want) * Math.min(1, dt * tune.turnSpeed);
      }
    }

    if (this.attacking) {
      const prev = this.attackT;
      this.attackT += dt / (this.atkTime || tune.attackTime);
      if (prev < 0.45 && this.attackT >= 0.45 && !this.attackHit) { this.attackHit = true; event = 'strike'; }
      if (this.attackT >= 1) this.attackT = -1;
    }

    // knockback decays
    this.pos.addScaledVector(this.knock, dt);
    this.knock.multiplyScalar(Math.pow(0.002, dt));

    this.pos.addScaledVector(this.vel, dt);
    world.resolve(this.pos, rules.playerRadius);
    this.rig.root.rotation.y = this.facing;

    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z);
    animateCharacter(this.rig, {
      dist: this.rolling ? 0 : moved,
      speedRatio: this.rolling ? 0 : Math.min(1, Math.hypot(this.vel.x, this.vel.z) / tune.moveSpeed),
      attack: this.attackT,
      roll: this.rollT,
      windup: 0,
      time: this.time,
    }, dt);
    // blink while invulnerable after a hit
    this.rig.root.visible = this.invuln <= 0 || Math.floor(this.invuln * 20) % 2 === 0;
    return event;
  }
}
