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

/** what a test run starts with: enough to build a small fort straight away */
export function testKit(player) {
  Object.assign(player.inv, { wood: 80, stone: 80, bead: 60, wall: 12, gate: 1, firetower: 2, cannon: 1, tar: 3, cracker: 4, trap: 4, charm: 3, meat: 4 });
  player.setAxe(1);
}
