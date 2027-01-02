/* ===== 8. 节点系统 ===== */
/* ============ 8. 节点系统 ============ */

/* —— 事件 ——
 * 旧事件为单检定结构，新特殊事件带 options[]（无检定 / 有检定混合）。
 * 统一通过 eventOptions() 规范化，再由 eventChoose() 分流。
 */
function eventOptions(ev) {
  if (ev && Array.isArray(ev.options)) return ev.options;
  return [{ id: 'default', label: '进行检定', tag: ev.check.label, check: ev.check,
            success: ev.success, fail: ev.fail, crit: ev.crit }];
}
function eventOption(ev, optId) {
  return eventOptions(ev).find(o => o.id === optId) || null;
}
function eventCurrentOption() {
  if (!G.event) return null;
  const ev = EVENTS[G.event.id];
  return eventOption(ev, G.event.opt) || eventOptions(ev)[0];
}
function eventCost(opt) { return (opt && opt.cost && opt.cost.gold) || 0; }

function startEvent(id) {
  G.event = { id, phase: 'choose', opt: null, sel: [], roll: null, outcome: null, notes: [] };
  G.screen = 'event';
  log(`❓ 事件：【${EVENTS[id].name}】`, 'sys');
  render();
}

function buildEventCheck(cards) {
  const ev = EVENTS[G.event.id], opt = eventCurrentOption();
  const check = (opt && opt.check) || ev.check;
  const roll = buildCheck({ cards, attrKey: check.attr, attrBonus: G.player.attrs[check.attr], dc: check.dc });
  roll.kind = 'event';
  roll.title = `🎲 ${ATTRS[check.attr].name}检定 vs DC ${check.dc}`;
  return roll;
}

/** 统一结算一次事件结果（含选择代价、生命上限、护盾、治疗、金币与卡牌） */
function applyEventOutcome(outcome, cost, notes) {
  const p = G.player;
  if (cost > 0) { p.gold -= cost; notes.push(`花费 🪙${cost}`); }
  if (outcome.maxHp) {
    p.maxHp += outcome.maxHp; p.hp += outcome.maxHp;
    notes.push(`生命上限 +${outcome.maxHp}（当前生命同步 +${outcome.maxHp}）`);
  }
  if (outcome.hp) {
    if (outcome.hp > 0) { healPlayer(outcome.hp); notes.push(`生命 +${outcome.hp}`); }
    else {
      let dmg = -outcome.hp;
      if (p.ward > 0) {
        const abs = Math.min(dmg, p.ward); dmg -= abs; p.ward -= abs;
        notes.push(`护身结界吸收 ${abs} 点伤害（剩余 ${p.ward}）`);
        log(`🛡️ 护身结界吸收了 ${abs} 点伤害（剩余 ${p.ward}）。`, 'good');
      }
      if (dmg > 0) {
        const before = p.hp;
        p.hp = Math.max(1, before - dmg);
        notes.push(`生命 -${before - p.hp}`);
      }
    }
  }
  if (outcome.ward) {
    p.ward += outcome.ward;
    notes.push(`🛡️ 护身结界 +${outcome.ward}（下次受到的伤害减少 ${outcome.ward}）`);
  }
  if (outcome.gold) { p.gold = Math.max(0, p.gold + outcome.gold); notes.push(`金币 ${outcome.gold > 0 ? '+' : ''}${outcome.gold}`); }
  if (outcome.heal) { const n = rollFormulaAmount(outcome.heal); p.hp = Math.min(p.maxHp, p.hp + n); notes.push(`治疗 +${n}（${outcome.heal}）`); }
  if (outcome.card) {
    gainCard(outcome.card);
    notes.push(`获得卡牌【${CARD_DB[outcome.card].name}】`);
  }
}

/** 选定一个事件选项：有检定则进入选牌，无检定立即结算 */
function eventChoose(optId) {
  const ge = G.event;
  if (!ge || ge.phase !== 'choose' || G.busy) return;
  const ev = EVENTS[ge.id], opt = eventOption(ev, optId);
  if (!opt) return;
  Sound.click();
  const cost = eventCost(opt);
  if (cost > G.player.gold) { toast(`金币不足（需要 ${cost} 金币）`); return; }
  ge.opt = optId; ge.sel = []; ge.roll = null; ge.outcome = null; ge.notes = [];
  if (opt.check) { ge.phase = 'check'; render(); return; }
  const outcome = opt.immediate || { text: opt.desc };
  const notes = [];
  applyEventOutcome(outcome, cost, notes);
  ge.outcome = outcome; ge.notes = notes; ge.phase = 'done';
  log(`【${ev.name}】${opt.label}：${outcome.text}`, 'good');
  render();
}

/** 掷骰前允许反悔、重选另一个选项 */
function eventBack() {
  const ge = G.event;
  if (!ge || ge.phase !== 'check' || G.busy) return;
  ge.phase = 'choose'; ge.opt = null; ge.sel = []; ge.roll = null;
  render();
}

async function eventRoll() {
  const ge = G.event, ev = EVENTS[ge.id], opt = eventCurrentOption();
  if (G.busy || ge.phase !== 'check' || !opt || !opt.check) return;
  const check = opt.check;
  const cards = ge.sel.map(findCard).filter(Boolean);
  const roll = buildEventCheck(cards);
  G.busy = true; ge.roll = roll; roll.phase = 'rolling'; G.stats.checks++;
  render();
  const res = await showDice(roll, {
    mode: 'check', critAny: true,
    title: `🎲 ${ev.name} · ${ATTRS[check.attr].name}检定`,
    subtitle: `${check.label} ｜ 合计 ≥ DC ${check.dc} 即成功（满点骰每颗 +1，大成功追加奖励）`,
    dcLabel: '目标 DC',
    stamps: { success: '✅ 检定成功', crit: '✨ 大成功！', fail: '❌ 检定失败' },
    detail: r => r.crit ? '满点大成功：触发追加奖励！' : r.success ? '检定通过，揭晓结果' : `合计 ${r.total}，未达到 DC ${check.dc}`,
    continueLabel: '揭晓事件结果',
  });
  const success = res.success;
  const outcome = res.crit ? Object.assign({}, opt.success, opt.crit) : success ? opt.success : opt.fail;
  roll.verdict = {
    ok: success, crit: res.crit,
    title: res.crit ? '大成功！' : success ? '检定成功' : '检定失败',
    detail: `${res.total} vs DC ${check.dc}`,
  };
  const notes = [];
  applyEventOutcome(outcome, eventCost(opt), notes);
  consumeCards(cards, { applyCd: false });
  ge.outcome = outcome; ge.notes = notes; ge.phase = 'done';
  log(`【${ev.name}】${opt.label} · ${roll.verdict.title}：${outcome.text}`, success ? 'good' : 'bad');
  G.busy = false;
  render();
}

/* —— 商店 —— */
function startShop() {
  const heals = shuffle(SHOP_POOL.filter(id => CARD_DB[id].kind === 'heal'));
  const others = shuffle(SHOP_POOL.filter(id => CARD_DB[id].kind !== 'heal'));
  // 技能（通用 + 当前角色专属）固定占 1 格；其余为治疗 1 格 + 装备 / 消耗品 3 格
  const skill = pick(rewardSkillPool(G.race));
  const ids = [heals[0], skill].concat(others.slice(0, 3));
  G.shop = { items: ids.map(id => ({ id, price: CARD_DB[id].price, sold: false })) };
  G.screen = 'shop';
  log('🪙 你来到一家小商店。', 'sys');
  render();
}
function buyItem(i) {
  const it = G.shop.items[i];
  if (!it || it.sold) return;
  if (G.player.gold < it.price) { toast('金币不足'); return; }
  G.player.gold -= it.price; it.sold = true;
  addCardToDeck(it.id);
  log(`🪙 购买【${CARD_DB[it.id].name}】，花费 ${it.price} 金币。`, 'good');
  render();
}
function shopSell(uid) {
  if (!G.shop) return;
  if (deckSize() <= 3) { toast('牌组至少保留 3 张卡'); return; }
  const c = findCard(uid); if (!c) return;
  if (c.exclusive) { toast('专属技能无法出售'); return; }
  const price = sellPrice(c);
  if (price <= 0) { toast('这张卡无法出售'); return; }
  removeCardFromDeck(uid);
  G.player.gold += price;
  log(`🪙 出售【${c.name}】，获得 ${price} 金币。`, 'good');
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
  roll.title = '⛺ 休整 · 幅度检定 6+1d4（不加属性）';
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

/* —— 战利品 / 商店出售 —— */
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
/** 确认领取：把当前选中的卡牌放入牌组（牌组无张数上限） */
function rewardConfirm() {
  const r = G.reward;
  if (!r) return;
  const ids = r.sel.slice().sort((a, b) => a - b).map(i => r.options[i]).filter(Boolean);
  if (!ids.length) { toast('先点选卡牌，再确认领取'); return; }
  for (const id of ids) {
    gainCard(id);
    log(`🎁 收下战利品【${CARD_DB[id].name}】。`, 'good');
  }
  G.reward = null;
  G.screen = 'map';
  render();
}
function leaveNode() {
  if (G.screen === 'mission' && typeof stopMissionGame === 'function') stopMissionGame();
  G.battle = null; G.event = null; G.shop = null; G.camp = null; G.reward = null; G.mission = null;
  G.screen = 'map';
  render();
}
