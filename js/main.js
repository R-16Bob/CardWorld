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

/* 启动 */
G = createState();
render();
