// headless: a 공성의 밤 against a small fort (walls, gate, towers, traps) with 2 players at the fire
// usage: node scripts/siege-test.mjs $PWD [day]
const { Sim } = await import(process.argv[2] + '/server/src/sim.js');
const day = +(process.argv[3] || 7);
const real = Date.now;
let fake = real(); Date.now = () => fake;
// start at dusk of `day` (room clock runs 1.5x)
const s = new Sim({ seed: 4242, start: fake - (85 / 1.5) * 1000, startDay: day }, null);
console.log('tonight =', s.tonight);
const fx = s.world.fire.x, fz = s.world.fire.z;
const R = 9;
for (let i = 0; i < 16; i++) {
  const a = (i / 16) * Math.PI * 2;
  s.addStruct(i === 0 ? 'gate' : 'wall', fx + Math.sin(a) * R, fz + Math.cos(a) * R, a + Math.PI / 2);
}
s.addStruct('watch', fx + 5, fz, 0); s.addStruct('firetower', fx - 5, fz, 0); s.addStruct('cannon', fx, fz + 5, 0);
for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; s.addStruct('tar', fx + Math.sin(a) * 12, fz + Math.cos(a) * 12, 0); s.addStruct('cracker', fx + Math.sin(a + 0.3) * 11, fz + Math.cos(a + 0.3) * 11, 0); }
const startCount = s.camp.structs.length;
const players = [{ id: 'a', x: fx + 1, z: fz + 2, f: 0, a: 0 }, { id: 'b', x: fx - 1, z: fz + 2, f: 0, a: 0 }];
const seen = {}, events = {}, kills = {}; let errs = 0, worst = 0, hurt = 0;
for (let i = 0; i < 1100; i++) {
  fake += 100;
  // players walk to the nearest attacker and swing (about 2 hits a second, 18 damage — a 쇠도끼)
  if (i % 5 === 0) for (const p of players) {
    let best = null, bd = 1e9;
    for (const m of s.monsters.alive) { const d = Math.hypot(m.pos.x - p.x, m.pos.z - p.z); if (d < bd) { bd = d; best = m; } }
    if (!best) continue;
    if (bd > 1.8) { const k = Math.min(1, 2.5 / bd); p.x += (best.pos.x - p.x) * k; p.z += (best.pos.z - p.z) * k; }
    else s.handle(p.id, { t: 'hit', sid: best.sid, dmg: 18, kb: 1, x: p.x, z: p.z });
  }
  const t0 = performance.now();
  try { s.step(0.1, players); } catch (e) { errs++; if (errs < 4) console.log('ERR', e.stack.split('\n').slice(0, 4).join(' | ')); }
  worst = Math.max(worst, performance.now() - t0);
  for (const m of s.monsters.list) seen[m.type] = (seen[m.type] || 0) + (m._c ? 0 : (m._c = 1));
  const { all, direct } = s.drain();
  for (const e of all) {
    const k = e.t === 'event' ? 'event:' + e.k : e.t === 'fx' ? 'fx:' + e.k : e.t === 'shot' ? 'shot:' + (e.k || 'arrow') : e.t;
    events[k] = (events[k] || 0) + 1;
    if (e.t === 'die' && e.by) kills[e.by] = (kills[e.by] || 0) + 1;
    if (e.t === 'event' && /siege/.test(e.k)) console.log(`  ${(i / 10).toFixed(0).padStart(3)}s real · ${e.k}${e.wave ? ' ' + e.wave : ''} · game time ${s.clock().time.toFixed(0)}`);
  }
  for (const d of direct) if (d.msg.t === 'hurt') hurt++;
  if (events['event:siege-won']) { console.log('  → held until', (i / 10).toFixed(0) + 's'); break; }
}
Date.now = real;
const pick = (o, re) => Object.fromEntries(Object.entries(o).filter(([k]) => re.test(k)));
console.log('monsters:', seen);
console.log('siege:', pick(events, /siege/), '| shots:', pick(events, /shot/), '| fx:', pick(events, /fx/));
console.log('buildings broken:', events.sdel || 0, 'of', startCount, '| still standing:', s.camp.structs.length, '| player hits:', hurt);
console.log('kills by:', kills, '| errors:', errs, '| worst step', worst.toFixed(1) + 'ms');
