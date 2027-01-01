/* ===== 8. 节点系统 ===== */
/* ============ 8. 节点系统 ============ */

/* —— 事件 —— */
function startEvent(id) {
  G.event = { id, phase: 'choose', sel: [], roll: null, outcome: null, notes: [] };
  G.screen = 'event';
  log(`❓ 事件：【${EVENTS[id].name}】`, 'sys');
  render();
}
function buildEventCheck(cards) {
  const ev = EVENTS[G.event.id];
  const roll = buildCheck({ cards, attrKey: ev.check.attr, attrBonus: G.player.attrs[ev.check.attr], dc: ev.check.dc });
  roll.kind = 'event';
  roll.title = `🎲 ${ATTRS[ev.check.attr].name}检定 vs DC ${ev.check.dc}`;
  return roll;
}
async function eventRoll() {
  const ge = G.event, ev = EVENTS[ge.id];
  if (G.busy || ge.phase !== 'choose') return;
  const cards = ge.sel.map(findCard).filter(Boolean);
  const roll = buildEventCheck(cards);
  G.busy = true; ge.roll = roll; roll.phase = 'rolling'; G.stats.checks++;
  render();
  const res = await showDice(roll, {
    mode: 'check', critAny: true,
    title: `🎲 ${ev.name} · ${ATTRS[ev.check.attr].name}检定`,
    subtitle: `${ev.check.label} ｜ 合计 ≥ DC ${ev.check.dc} 即成功（满点骰每颗 +1，大成功追加奖励）`,
    dcLabel: '目标 DC',
    stamps: { success: '✅ 检定成功', crit: '✨ 大成功！', fail: '❌ 检定失败' },
    detail: r => r.crit ? '满点大成功：触发追加奖励！' : r.success ? '检定通过，揭晓结果' : `合计 ${r.total}，未达到 DC ${ev.check.dc}`,
    continueLabel: '揭晓事件结果',
  });
  const success = res.success;
  const outcome = res.crit ? Object.assign({}, ev.success, ev.crit) : success ? ev.success : ev.fail;
  roll.verdict = {
    ok: success, crit: res.crit,
    title: res.crit ? '大成功！' : success ? '检定成功' : '检定失败',
    detail: `${res.total} vs DC ${ev.check.dc}`,
  };
  const notes = [];
  const p = G.player;
  if (outcome.hp) { p.hp = Math.max(1, p.hp + outcome.hp); notes.push(`生命 ${outcome.hp > 0 ? '+' : ''}${outcome.hp}`); }
  if (outcome.gold) { p.gold = Math.max(0, p.gold + outcome.gold); notes.push(`金币 ${outcome.gold > 0 ? '+' : ''}${outcome.gold}`); }
  if (outcome.heal) { const n = rollFormulaAmount(outcome.heal); p.hp = Math.min(p.maxHp, p.hp + n); notes.push(`治疗 +${n}（${outcome.heal}）`); }
  if (outcome.card) {
    const ok = gainCard(outcome.card);
    notes.push(ok ? `获得卡牌【${CARD_DB[outcome.card].name}】` : `牌组已满：需替换才能获得【${CARD_DB[outcome.card].name}】`);
  }
  consumeCards(cards, { applyCd: false });
  ge.outcome = outcome; ge.notes = notes; ge.phase = 'done';
  log(`【${ev.name}】${roll.verdict.title}：${outcome.text}`, success ? 'good' : 'bad');
  G.busy = false;
  render();
}

/* —— 商店 —— */
function startShop() {
  const heals = shuffle(SHOP_POOL.filter(id => CARD_DB[id].kind === 'heal'));
  const others = shuffle(SHOP_POOL.filter(id => CARD_DB[id].kind !== 'heal'));
  const ids = [heals[0]].concat(others.slice(0, 4));
  G.shop = { items: ids.map(id => ({ id, price: CARD_DB[id].price, sold: false })) };
  G.screen = 'shop';
  log('🪙 你来到一家小商店。', 'sys');
  render();
}
function buyItem(i) {
  const it = G.shop.items[i];
  if (!it || it.sold) return;
  if (G.player.gold < it.price) { toast('金币不足'); return; }
  if (deckSize() >= MAX_DECK) { toast(`牌组已满（${MAX_DECK} 张），可先移除卡牌`); return; }
  G.player.gold -= it.price; it.sold = true;
  addCardToDeck(it.id);
  log(`🪙 购买【${CARD_DB[it.id].name}】，花费 ${it.price} 金币。`, 'good');
  render();
}
function shopRemove(uid) {
  if (G.player.gold < SHOP_REMOVE_PRICE) { toast('金币不足'); return; }
  if (deckSize() <= 3) { toast('牌组至少保留 3 张卡'); return; }
  const c = findCard(uid); if (!c) return;
  G.player.gold -= SHOP_REMOVE_PRICE;
  removeCardFromDeck(uid);
  log(`🗑️ 移除【${c.name}】，花费 ${SHOP_REMOVE_PRICE} 金币。`, 'warn');
  render();
}

/* —— 营地 —— */
function startCamp() {
  G.camp = { done: false, roll: null, text: '' };
  G.screen = 'camp';
  log('⛺ 你在营地生起篝火。', 'sys');
  render();
}
async function campRest() {
  const c = G.camp;
  if (G.busy || c.done) return;
  const roll = buildCheck({ cards: [], baseDice: '1d4', baseFlat: 6 });   // 6+1d4 幅度检定
  roll.kind = 'heal';
  roll.title = '⛺ 休整 · 幅度检定 6+1d4';
  G.busy = true; c.roll = roll; roll.phase = 'rolling';
  render();
  const res = await showDice(roll, {
    mode: 'heal',
    title: '⛺ 营地休整 · 幅度检定',
    subtitle: '无 DC：6 + 1d4 决定回复量（满点大成功额外 +2）',
    stamps: { success: '⛺ 休整完毕', crit: '✨ 大成功！额外 +2' },
    detail: r => `回复 ${r.final} 点生命`,
    continueLabel: '确认休整',
  });
  const amount = res.final;
  roll.verdict = { ok: true, crit: res.crit, title: res.crit ? '大成功！' : '休整完毕', detail: `回复 ${amount} 点生命${res.crit ? '（大成功额外 +2）' : ''}` };
  healPlayer(amount);
  c.done = true; c.text = `你睡了一觉，回复了 ${amount} 点生命。`;
  G.busy = false;
  render();
}
function campSharpen() {
  const c = G.camp;
  if (c.done) return;
  G.player.sharpen = 3;
  c.done = true;
  c.text = '你把爪子磨得雪亮：下一场战斗的首回合攻击检定 +3。';
  log('🐾 ' + c.text, 'good');
  render();
}

/* —— 战利品 / 牌组替换 —— */
/** 战利品：点选 / 改选（仅暂存，确认前不放进牌组） */
function rewardToggle(idx) {
  const r = G.reward;
  if (!r || !r.options || r.options[idx] == null) return;
  const pos = r.sel.indexOf(idx);
  if (pos >= 0) { r.sel.splice(pos, 1); render(); return; }
  const max = r.maxPick || 1;
  if (r.sel.length >= max) {
    const dropped = r.sel.shift();
    r.sel.push(idx);
    if (max > 1) {
      toast(`最多选 ${max} 张：已用新选择替换最早选中的【${CARD_DB[r.options[dropped]].name}】`);
      return;
    }
  } else {
    r.sel.push(idx);
  }
  render();
}
/** 确认领取：把当前选中的卡牌放入牌组（牌组满则进入替换流程） */
function rewardConfirm() {
  const r = G.reward;
  if (!r) return;
  const ids = r.sel.slice().sort((a, b) => a - b).map(i => r.options[i]).filter(Boolean);
  if (!ids.length) { toast('先点选卡牌，再确认领取'); return; }
  const got = [], pending = [];
  for (const id of ids) (gainCard(id) ? got : pending).push(id);
  for (const id of got) log(`🎁 收下战利品【${CARD_DB[id].name}】。`, 'good');
  if (pending.length) {
    log(`🃏 牌组已满：【${pending.map(id => CARD_DB[id].name).join('】【')}】需替换旧卡才能获得。`, 'warn');
  }
  G.reward = null;
  G.screen = G.replace ? 'replace' : 'map';
  render();
}
function replacePick(uid) {
  const rp = G.replace;
  if (!rp || !rp.queue || !rp.queue.length) return;
  const cardId = rp.queue[0];
  const c = findCard(uid);
  if (c) { removeCardFromDeck(uid); log(`🔄 用【${CARD_DB[cardId].name}】替换了【${c.name}】。`, 'warn'); }
  addCardToDeck(cardId);
  rp.queue.shift();
  if (!rp.queue.length) { G.replace = null; G.screen = 'map'; }
  render();
}
function replaceSkip() {
  const rp = G.replace;
  if (!rp || !rp.queue || !rp.queue.length) { G.replace = null; G.screen = 'map'; render(); return; }
  const id = rp.queue.shift();
  log(`放弃新卡【${CARD_DB[id].name}】。`, 'info');
  if (!rp.queue.length) { G.replace = null; G.screen = 'map'; }
  render();
}
function leaveNode() {
  G.battle = null; G.event = null; G.shop = null; G.camp = null; G.reward = null;
  G.screen = G.replace ? 'replace' : 'map';
  render();
}
