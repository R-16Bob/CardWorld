/* 临时渲染冒烟测试：桩 DOM 环境里跑真实脚本，检查 viewBattle 输出 */
const fs = require('fs'), vm = require('vm');

const appEl = {
  _html: '',
  set innerHTML(v) { this._html = v; },
  get innerHTML() { return this._html; },
  addEventListener() {}, removeEventListener() {},
  querySelector() { return null; },
};
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  document: {
    getElementById: id => (id === 'app' ? appEl : null),
    querySelectorAll: () => [], querySelector: () => null,
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {}, remove() {}, setAttribute() {} }),
    addEventListener() {}, body: { classList: { add() {}, remove() {} }, appendChild() {} },
  },
  window: { addEventListener() {}, matchMedia: () => ({ matches: false }) },
  navigator: { userAgent: 'node' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
};
sandbox.window = sandbox; // 脚本里 window/document 混用，统一指向 sandbox
sandbox.addEventListener = () => {};
sandbox.removeEventListener = () => {};
sandbox.globalThis = sandbox;

const ctx = vm.createContext(sandbox);
for (const f of ['core.js','sfx.js','state.js','battle.js','nodes.js','ui.js','rollshow.js','tutorial.js','codex.js','mission.js','main.js']) {
  vm.runInContext(fs.readFileSync(`js/${f}`, 'utf8'), ctx, { filename: f });
}
vm.runInContext(`
  newGame('catgirl');
  ['lucky_charm','flash_powder','bounce_strike','charm_sachet','apprentice_staff',
   'flash_powder','charm_sachet','apprentice_staff','lucky_charm','dragon_breath','caravan_ledger']
    .forEach(id => addCardToDeck(id));
  startBattle(Object.keys(ENEMIES)[0]);
`, ctx);

const html = appEl._html;
const checks = [
  ['layout-battle 放宽限宽', html.includes('layout-battle')],
  ['紧凑顶栏 bt-head', html.includes('class="bt-head"')],
  ['三栏 bt-grid', html.includes('class="bt-grid"')],
  ['中央检定区 id=bt-check', html.includes('id="bt-check"')],
  ['已选槽位行已移除', !html.includes('bt-slots') && !html.includes('bt-slot')],
  ['手牌条 id=bt-hand', html.includes('id="bt-hand"')],
  ['分页页签（装备·技能）', html.includes('data-page="gear"')],
  ['分页页签（背包）', html.includes('data-page="bag"')],
  ['握牌扇形容器', html.includes('bt-hand-fan')],
  ['旧 bt-arena 已移除', !html.includes('bt-arena')],
  ['手牌未走旧 .hand 通用组件', !html.includes('class="hand"')],
  ['敌人行为预览（紧凑）', html.includes('bt-intents-row')],
];
let pass = 0;
for (const [name, ok] of checks) { console.log((ok ? 'PASS' : 'FAIL') + '  ' + name); if (ok) pass++; }
const fanCount = (html.match(/bt-fan-card/g) || []).length;
console.log(`INFO  装备·技能页扇形卡数: ${fanCount}`);

// 第二阶段：选中基础卡后，公式骰子芯片应可点击收回该卡
vm.runInContext(`toggleSelect('basic', battleCtx()); if (G.battle) G.battle.rollLive = false; render();`, ctx);
const html2 = appEl._html;
const checks2 = [
  ['已选槽位行已移除', !html2.includes('bt-slots') && !html2.includes('bt-slot')],
  ['公式骰子芯片带收回动作', /class="fchip die rmv" data-act="card" data-uid="basic"/.test(html2)],
  ['芯片提示「点击取消这张卡」', html2.includes('title="点击取消这张卡"')],
];
let pass2 = 0;
for (const [name, ok] of checks2) { console.log((ok ? 'PASS' : 'FAIL') + '  ' + name); if (ok) pass2++; }
console.log(`SUMMARY ${pass + pass2}/${checks.length + checks2.length}`);
