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
  await animateRoll(roll, 'main');
  const r = resolveRoll(roll); roll.res = r; roll.phase = 'done';
  G.stats.rolls += roll.dice.length; if (r.crit) G.stats.crits++;

  const success = r.total >= ev.check.dc;
  const outcome = r.crit ? Object.assign({}, ev.success, ev.crit) : success ? ev.success : ev.fail;
  roll.verdict = {
    ok: success, crit: r.crit,
    title: r.crit ? '大成功！' : success ? '检定成功' : '检定失败',
    detail: `${r.total} vs DC ${ev.check.dc}`,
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
  await animateRoll(roll, 'main');
  const r = resolveRoll(roll); roll.res = r; roll.phase = 'done';
  const amount = r.amount + (r.crit ? 2 : 0);
  roll.verdict = { ok: true, crit: r.crit, title: r.crit ? '大成功！' : '休整完毕', detail: `回复 ${amount} 点生命${r.crit ? '（大成功额外 +2）' : ''}` };
  healPlayer(amount);
  c.done = true; c.text = `你睡了一觉，回复了生命。`;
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
function rewardPick(id) {
  const r = G.reward;
  if (!r || r.picked) return;
  r.picked = id;
  if (gainCard(id)) log(`🎁 收下战利品【${CARD_DB[id].name}】。`, 'good');
  render();
}
function replacePick(uid) {
  const rp = G.replace;
  if (!rp) return;
  const c = findCard(uid);
  if (c) { removeCardFromDeck(uid); log(`🔄 用【${CARD_DB[rp.cardId].name}】替换了【${c.name}】。`, 'warn'); }
  addCardToDeck(rp.cardId);
  G.replace = null;
  G.screen = 'map';
  render();
}
function leaveNode() {
  G.battle = null; G.event = null; G.shop = null; G.camp = null; G.reward = null;
  G.screen = G.replace ? 'replace' : 'map';
  render();
}
