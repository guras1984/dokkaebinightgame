// 테스트 모드 (…/dokkaebi/?test=7): start on that day with a box of materials, in a separate save
// that never touches the real one (nor the cloud copy). Imported first, before anything reads storage.
const q = new URLSearchParams(location.search);
export const TEST_DAY = Math.max(0, Math.min(100, parseInt(q.get('test') || '0', 10) || 0));

if (TEST_DAY) {
  // every "dokkaebi.*" key lives under "dkt.*" while testing: progress, coins, achievements, login — all apart
  const P = Storage.prototype, gi = P.getItem, si = P.setItem, ri = P.removeItem;
  const map = (k) => (typeof k === 'string' && k.startsWith('dokkaebi.') ? 'dkt.' + k.slice(9) : k);
  P.getItem = function (k) { return gi.call(this, map(k)); };
  P.setItem = function (k, v) { return si.call(this, map(k), v); };
  P.removeItem = function (k) { return ri.call(this, map(k)); };
}

// test runs never run out: whatever is spent comes straight back
const FULL = {
  wood: 999, stone: 999, bead: 999,
  wall: 20, gate: 4, fence: 20, watch: 4, firetower: 4, cannon: 3, tar: 6, cracker: 8, trap: 8, jangseung: 4, lantern: 4,
  charm: 9, torch: 9, herb: 9, meat: 9, arrow: 99,
};
export function testKit(player) {
  topUp(player);
  player.setAxe(1);
}
export function topUp(player) {
  for (const [k, n] of Object.entries(FULL)) if ((player.inv[k] || 0) < n) player.inv[k] = n;
}
