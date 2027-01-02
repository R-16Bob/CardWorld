/* ============ 10. 主流程与事件绑定 ============ */
const ACTIONS = {
  'start': () => newGame(G && G.race ? G.race : 'catgirl'),
  'pick-race': el => pickRace(RACES[el.dataset.race] ? el.dataset.race : 'catgirl'),
  'rules': () => { G.modal = { type: 'rules' }; render(); },
  'deck': () => { G.modal = { type: 'deck' }; render(); },
  'equip-toggle': el => { Sound.click(); toggleEquip(el.dataset.uid); },
  'codex': () => { G.modal = { type: 'codex' }; render(); },
  'close-modal': () => { G.modal = null; render(); },
  'map-node': el => enterNode(+el.dataset.layer, +el.dataset.idx),

  // 战斗
  'card': el => { Sound.click(); toggleSelect(el.dataset.uid, battleCtx()); if (G.battle) G.battle.rollLive = false; render(); },
  'bt-hand-page': el => { if (G.battle && !G.busy) { G.battle.handPage = el.dataset.page === 'bag' ? 'bag' : 'gear'; Sound.click(); render(); } },
  'roll-attack': () => doAttack('attack'),
  'roll-charm': () => doAttack('charm'),
  'roll-heal': () => doHeal(),
  'end-turn': () => endTurn(),
  'toggle-sound': () => { Sound.toggle(); if (G) render(); },

  // 事件 / 商店 / 营地 / 奖励
  'event-opt': el => eventChoose(el.dataset.opt),
  'event-back': () => eventBack(),
  'event-card': el => { toggleSelect(el.dataset.uid, eventCtx()); render(); },
  'event-roll': () => eventRoll(),
  'event-continue': () => leaveNode(),
  'shop-buy': el => buyItem(+el.dataset.i),
  'shop-sell': el => shopSell(el.dataset.uid),
  'camp-rest': () => campRest(),
  'camp-sharpen': () => campSharpen(),
  'reward-toggle': el => { Sound.click(); rewardToggle(+el.dataset.idx); },
  'reward-confirm': () => rewardConfirm(),
  'leave': () => leaveNode(),

  // 特殊任务
  'mission-card': el => { Sound.click(); toggleSelect(el.dataset.uid, missionCtx()); render(); },
  'mission-roll': () => missionPrepRoll(),
  'mission-start': () => startMissionGame(),
  'mission-abort': () => abortMission(),
  'mission-extract': () => finishMission(true),

  // 防御检定弹窗
  'modal-card': el => { toggleSelect(el.dataset.uid, modalCtx()); render(); },
  'modal-roll': () => modalRoll(),
  'modal-continue': () => modalContinue(),
};

document.getElementById('app').addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.dataset.act.startsWith('tut-')) { handleTutorialAction(el); return; }
  if (el.dataset.act.startsWith('codex-')) { handleCodexAction(el); return; }
  const fn = ACTIONS[el.dataset.act];
  if (fn) fn(el);
});

/* ============ 战斗手牌拖拽出牌 ============ */
/* pointer 实现：按住卡牌拖到检定区 = 选中（出牌）；从已选槽位拖回手牌区 = 取消。
   移动距离小于阈值视为轻点，不拦截 click，点选交互完整保留。
   敌人回合 / 演出中（G.busy）拖拽禁用，此时 pointerdown 直接放行走点选。 */
(function () {
  const app = document.getElementById('app');
  let drag = null;   // { uid, from:'hand', sx, sy, started, ghost, pid, justDropped }

  function dragAllowed() {
    return G && G.screen === 'battle' && G.battle && !G.busy && G.battle.phase === 'player';
  }
  function makeGhost(el, x, y) {
    const g = el.cloneNode(true);
    g.className = 'drag-ghost ' + (el.className || '').replace(/drag-ghost/g, '');
    g.classList.add('card');
    g.style.cssText = `position:fixed;left:0;top:0;width:164px;margin:0;z-index:999;pointer-events:none;opacity:.92;transform:rotate(3deg) scale(1.04);`;
    g.style.left = (x - 82) + 'px';
    g.style.top = (y - 24) + 'px';
    document.body.appendChild(g);
    return g;
  }
  function cleanup() {
    if (drag && drag.ghost && drag.ghost.parentNode) drag.ghost.remove();
    document.querySelectorAll('.bt-drop-ok').forEach(el => el.classList.remove('bt-drop-ok'));
    document.querySelectorAll('.drag-src').forEach(el => el.classList.remove('drag-src'));
    document.body.classList.remove('bt-dragging');
    drag = null;
  }
  app.addEventListener('pointerdown', e => {
    if (!dragAllowed() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = e.target.closest('.battle .bt-fan-card .card');
    if (!el || el.dataset.act !== 'card') return;
    drag = { uid: el.dataset.uid, from: 'hand', el,
             sx: e.clientX, sy: e.clientY, started: false, ghost: null, pid: e.pointerId, justDropped: false };
  });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) return;
      drag.started = true;
      drag.ghost = makeGhost(drag.el, e.clientX, e.clientY);
      drag.el.classList.add('drag-src');
      document.body.classList.add('bt-dragging');
    }
    e.preventDefault();
    if (drag.ghost) { drag.ghost.style.left = (e.clientX - 82) + 'px'; drag.ghost.style.top = (e.clientY - 24) + 'px'; }
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const over = hit && drag.from === 'hand' ? hit.closest('.bt-check') : null;
    document.querySelectorAll('.bt-drop-ok').forEach(el => el.classList.remove('bt-drop-ok'));
    if (over) over.classList.add('bt-drop-ok');
  }, { passive: false });
  window.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.started) { cleanup(); return; }   // 轻点：放行原生 click 走点选
    drag.justDropped = true;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const toCheck = hit && hit.closest('.bt-check');
    let changed = false;
    if (drag.from === 'hand' && toCheck && !G.battle.sel.includes(drag.uid)) {
      toggleSelect(drag.uid, battleCtx()); changed = true;
    }
    const done = drag.justDropped;
    cleanup();
    if (done) {   // 吞掉拖拽后紧随的合成 click，避免把选中的卡又点回去
      const swallow = ev => { ev.stopPropagation(); ev.preventDefault(); };
      app.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => app.removeEventListener('click', swallow, { capture: true }), 60);
    }
    if (changed) { if (G.battle) G.battle.rollLive = false; render(); }
  });
  window.addEventListener('pointercancel', () => cleanup());
  // 视口尺寸变化时重算握牌重叠量（仅战斗界面；拖拽演出中跳过，防抖 150ms）
  let rsTimer = null;
  window.addEventListener('resize', () => {
    if (!G || G.screen !== 'battle' || drag) return;
    clearTimeout(rsTimer);
    rsTimer = setTimeout(() => { if (!drag && G && G.screen === 'battle') render(); }, 150);
  });
})();

/* 启动 */
G = createState();
render();
