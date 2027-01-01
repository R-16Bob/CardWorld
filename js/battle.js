/* ===== 7. 战斗系统 ===== */
/* ============ 7. 战斗系统 ============ */

function startBattle(enemyId) {
  const def = ENEMIES[enemyId];
  const enemy = {
    id: enemyId, name: def.name, title: def.title, icon: def.icon, img: def.img, tier: def.tier,
    hp: def.hp, maxHp: def.hp, dc: def.dc, attr: def.attr, pattern: def.pattern || 'shuffle',
    behaviors: def.behaviors.map(b => Object.assign({}, b)),
    draw: [], discard: [],
    charge: 0,          // 蓄力：下一次攻击的检定与伤害 +N
    exposedTurns: 0,     // 破绽：防御 DC -2
    charmed: 0,          // 被魅惑：跳过下回合行动
  };
  G.battle = {
    enemy, turn: 0, phase: 'player', sel: [], attackDone: false, healDone: false,
    player: { atkBonus: G.player.sharpen, atkPenalty: 0, noAttack: false },
    roll: null, rollLive: false, reveal: null,
  };
  G.player.sharpen = 0;
  refillEnemyDraw(enemy);
  G.screen = 'battle';
  log(`⚔️ 遭遇【${enemy.name}】！`, 'sys');
  playerTurnStart();
}

/** 敌人行为牌堆：抽空后重新洗入（cycle 模式保持固定节奏） */
function refillEnemyDraw(e) {
  if (e.draw.length) return;
  e.draw = e.pattern === 'cycle' ? e.behaviors.slice() : shuffle(e.behaviors);
  e.discard = [];
}

/** 玩家回合开始：冷却递减、重置行动限制 */
function playerTurnStart() {
  const b = G.battle;
  b.turn++; G.stats.turns++;
  b.phase = 'player'; b.sel = []; b.attackDone = false; b.healDone = false; b.roll = null; b.rollLive = false; b.reveal = null;
  for (const c of G.player.deck) if (c.cdLeft > 0) c.cdLeft--;
  for (const ps of G.player.passives) if (ps.cdLeft > 0) ps.cdLeft--;
  if (b.player.noAttack) log('💗 你被魅惑了：本回合无法攻击。', 'warn');
  if (b.player.atkPenalty) log(`🧪 黏液缠身：本回合攻击检定 ${b.player.atkPenalty}。`, 'warn');
  if (b.turn === 1 && b.player.atkBonus) log(`🐾 磨爪生效：首回合攻击检定 +${b.player.atkBonus}。`, 'good');
  refillEnemyDraw(b.enemy);
  render();
}

/* —— 出牌选择 —— */
function battleCtx() {
  const b = G.battle;
  return { sel: b.sel, allowHeal: true, attackDone: b.attackDone || b.phase !== 'player', healDone: b.healDone,
           noAttack: b.player.noAttack, maxAttack: 3, maxMod: 1, ignoreCd: false };
}
function eventCtx() {
  return { sel: G.event.sel, allowHeal: false, attackDone: false, healDone: false, noAttack: false,
           maxAttack: 3, maxMod: 1, ignoreCd: true };
}
function modalCtx() {
  return { sel: G.modal.sel, allowHeal: false, attackDone: false, healDone: false, noAttack: false,
           maxAttack: 3, maxMod: 1, ignoreCd: false };
}

/** 这张卡当前能否加入检定 */
function canSelect(card, ctx) {
  if (card.kind === 'heal') {
    if (!ctx.allowHeal) return { ok: false, reason: '治疗卡不能用于这个检定' };
    if (ctx.healDone) return { ok: false, reason: '本回合已经使用过治疗' };
  } else {
    if (ctx.noAttack) return { ok: false, reason: '被魅惑：本回合无法攻击' };
    if (ctx.attackDone) return { ok: false, reason: '本回合攻击检定已执行' };
  }
  if (card.cdLeft > 0 && !ctx.ignoreCd) return { ok: false, reason: `冷却中（剩 ${card.cdLeft} 回合）` };
  return { ok: true };
}

/** 选中 / 取消一张卡，并执行出牌限制（最多 3 张攻击/技能卡 + 1 张修正卡 + 1 张治疗卡） */
function toggleSelect(uid, ctx) {
  const list = ctx.sel;
  const card = findCard(uid);
  if (!card) return;
  const i = list.indexOf(uid);
  if (i >= 0) { list.splice(i, 1); return; }
  const v = canSelect(card, ctx);
  if (!v.ok) { toast(v.reason); return; }
  const kindOf = u => (findCard(u) || {}).kind;
  if (card.kind === 'heal') {                       // 治疗卡与攻击卡互斥
    for (let k = list.length - 1; k >= 0; k--) if (kindOf(list[k]) !== 'heal') list.splice(k, 1);
    list.push(uid); return;
  }
  for (let k = list.length - 1; k >= 0; k--) if (kindOf(list[k]) === 'heal') list.splice(k, 1);
  const atk = list.filter(u => kindOf(u) === 'attack').length;
  const mod = list.filter(u => kindOf(u) === 'mod').length;
  if (card.kind === 'attack' && atk >= ctx.maxAttack) { toast(`每次检定最多 ${ctx.maxAttack} 张攻击/技能卡`); return; }
  if (card.kind === 'mod' && mod >= ctx.maxMod) { toast(`每次检定最多 ${ctx.maxMod} 张修正卡`); return; }
  list.push(uid);
}

/** 攻击检定：属性加值取所选卡牌中玩家最高的那个属性（每次检定只加一次） */
function bestAttr(cards) {
  let best = 'str', bv = -1;
  for (const c of cards) if (c.attr && G.player.attrs[c.attr] > bv) { bv = G.player.attrs[c.attr]; best = c.attr; }
  return best;
}
function buildAttackCheck(cards) {
  const b = G.battle, e = b.enemy;
  const attrKey = bestAttr(cards);
  const dc = e.dc - (e.exposedTurns > 0 ? 2 : 0);
  const mods = [];
  if (b.player.atkBonus) mods.push({ label: '磨爪', value: b.player.atkBonus });
  if (b.player.atkPenalty) mods.push({ label: '黏液', value: -b.player.atkPenalty });
  const roll = buildCheck({ cards, attrKey, attrBonus: G.player.attrs[attrKey], dc, mods });
  roll.kind = 'attack';
  roll.title = `⚔️ 攻击检定 vs ${e.name} 防御 DC ${dc}`;
  return roll;
}
function buildHealCheck(card) {
  const roll = buildCheck({ cards: [card] });       // 幅度检定：无 DC，不加属性
  roll.kind = 'heal';
  roll.title = '💚 治疗 · 幅度检定（无 DC）';
  return roll;
}

/** 玩家攻击：对抗检定（命中）→ 幅度检定（伤害） */
async function doAttack() {
  const b = G.battle, e = b.enemy;
  if (!b || G.busy || b.phase !== 'player') return;
  const cards = b.sel.map(findCard).filter(Boolean);
  if (!cards.some(c => c.kind === 'attack')) { toast('先点选至少一张攻击/技能卡'); return; }
  const roll = buildAttackCheck(cards);
  G.busy = true; b.roll = roll; b.rollLive = true; roll.phase = 'rolling'; G.stats.checks++;
  render();
  await animateRoll(roll, 'main');
  const r = resolveRoll(roll); roll.res = r; roll.phase = 'done';
  G.stats.rolls += roll.dice.length; if (r.crit) G.stats.crits++;

  const hit = r.total >= roll.dc;
  const dmg = hit ? r.amount * (r.crit ? 2 : 1) : 0;
  roll.verdict = {
    ok: hit, crit: r.crit,
    title: hit ? (r.crit ? '大成功 · 暴击！' : '命中！') : '未命中…',
    detail: hit ? `伤害 ${dmg}${r.crit ? '（暴击 ×2）' : ''}` : '攻击被躲开 / 挡下',
  };
  render();
  await sleep(950);

  if (hit) {
    e.hp = Math.max(0, e.hp - dmg);
    log(`🗡️ 【${cards.map(c => c.name).join('＋')}】掷出 ${r.total}（DC ${roll.dc}）→ 命中，造成 ${dmg} 点伤害${r.crit ? '（大成功·暴击）' : ''}。`, 'good');
    for (const c of cards) {
      if (c.special === 'expose' && e.exposedTurns <= 0) { e.exposedTurns = 2; log(`🐺【${c.name}】撕开破绽：敌人防御 DC -2（2 回合）。`, 'good'); }
      if (c.special === 'charm' && e.charmed <= 0) { e.charmed = 1; log(`💗【${c.name}】生效：${e.name} 下回合无法行动！`, 'good'); }
    }
  } else {
    log(`💨 攻击掷出 ${r.total}，未达到 DC ${roll.dc}，落空了。`, 'bad');
  }
  consumeCards(cards, { applyCd: true, fail: !hit });
  b.attackDone = true; b.sel = []; b.player.atkBonus = 0;
  G.busy = false;
  if (e.hp <= 0) { winBattle(); return; }
  render();
}

/** 玩家治疗：幅度检定（1+1d2 之类），大成功额外 +2 */
async function doHeal() {
  const b = G.battle;
  if (!b || G.busy || b.phase !== 'player') return;
  const card = b.sel.map(findCard).filter(c => c && c.kind === 'heal')[0];
  if (!card) { toast('先点选一张治疗卡'); return; }
  const roll = buildHealCheck(card);
  G.busy = true; b.roll = roll; b.rollLive = true; roll.phase = 'rolling'; G.stats.checks++;
  render();
  await animateRoll(roll, 'main');
  const r = resolveRoll(roll); roll.res = r; roll.phase = 'done';
  G.stats.rolls += roll.dice.length; if (r.crit) G.stats.crits++;
  const amount = r.amount + (r.crit ? 2 : 0);
  roll.verdict = { ok: true, crit: r.crit, title: r.crit ? '大成功！' : '治疗完成', detail: `回复 ${amount} 点生命${r.crit ? '（大成功额外 +2）' : ''}` };
  healPlayer(amount);
  consumeCards([card], { applyCd: true });   // 技能治疗卡进入冷却；消耗品扣次数
  b.healDone = true; b.sel = [];
  G.busy = false;
  render();
}

/** 结束玩家回合 → 敌人回合 */
async function endTurn() {
  const b = G.battle;
  if (!b || G.busy || b.phase !== 'player') return;
  G.busy = true;
  b.player.atkPenalty = 0; b.player.noAttack = false;   // 本回合的临时状态到期
  b.sel = []; b.phase = 'enemy';
  render();
  await enemyTurn();
  G.busy = false;
  if (G.player.hp <= 0) { lose(); return; }
  playerTurnStart();
}

/** 敌人回合：翻一张行为卡并演出 */
async function enemyTurn() {
  const b = G.battle, e = b.enemy;
  refillEnemyDraw(e);
  const card = e.draw.shift();
  e.discard.push(card);
  b.reveal = card; b.roll = null;
  render();
  await sleep(850);

  if (e.charmed > 0) {
    e.charmed--;
    log(`💗 ${e.name} 被魅惑，呆立原地无法行动。`, 'good');
  } else {
    await runEnemyCard(card);
  }
  if (e.exposedTurns > 0) e.exposedTurns--;
  render();
  await sleep(500);
}

async function runEnemyCard(card) {
  const b = G.battle, e = b.enemy;
  if (card.type === 'attack') {
    const mods = [];
    if (e.charge) mods.push({ label: '蓄力', value: e.charge, amount: true });
    const roll = buildCheck({ cards: [], attrKey: e.attr.key, attrBonus: e.attr.value,
                              baseDice: card.dice, baseFlat: card.bonus || 0, dc: playerDodgeDC(), mods });
    roll.kind = 'enemy-attack';
    roll.title = `💥 ${e.name} 的【${card.name}】 vs 你的闪避 DC ${roll.dc}`;
    b.roll = roll; b.rollLive = true; roll.phase = 'rolling'; G.stats.checks++;
    render();
    await animateRoll(roll, 'main');
    const r = resolveRoll(roll); roll.res = r; roll.phase = 'done';
    G.stats.rolls += roll.dice.length; if (r.crit) G.stats.crits++;
    const hit = r.total >= roll.dc;
    const dmg = hit ? r.amount * (r.crit ? 2 : 1) : 0;
    roll.verdict = {
      ok: hit, crit: r.crit,
      title: hit ? (r.crit ? '大成功 · 暴击！' : '命中！') : '你闪开了！',
      detail: hit ? `你受到 ${dmg} 点伤害` : '毫发无伤',
    };
    render();
    await sleep(900);
    if (hit) damagePlayer(dmg, `${e.name} 的【${card.name}】`);
    else log(`💨 ${e.name} 的【${card.name}】掷出 ${r.total}，未达到你的闪避 DC ${roll.dc}。`, 'good');
    e.charge = 0;
  } else if (card.type === 'charge') {
    e.charge += card.bonus || 0;
    log(`⚡ ${e.name}【${card.name}】蓄力！下一次攻击的检定与伤害 +${e.charge}。`, 'warn');
  } else if (card.type === 'debuff') {
    const eff = card.effect || {};
    if (eff.atkPenalty) b.player.atkPenalty = eff.atkPenalty;
    log(`🧪 ${e.name} 使用【${card.name}】：${card.desc}。`, 'warn');
  } else if (card.type === 'charm') {
    const res = await askPlayerCheck({
      title: `💗 抵抗【${card.name}】`,
      desc: `${e.name} 对你施放魅惑。掷 1d6 + 感知 + 所选卡牌，对抗意志 DC ${card.dc}。失败则下回合无法攻击。`,
      attr: 'wis', baseDice: '1d6', dc: card.dc,
    });
    if (res.success) {
      log(`✨ 你抵抗了魅惑（${res.total} vs DC ${card.dc}）。`, 'good');
      if (res.crit) { e.exposedTurns = 2; log(`${e.name} 因魅惑失败而动摇：防御 DC -2（2 回合）。`, 'good'); }
    } else {
      b.player.noAttack = true;
      log(`💗 你被魅惑了（${res.total} vs DC ${card.dc}）：下回合无法攻击。`, 'bad');
    }
  }
  render();
}

/** 防御检定弹窗：让玩家出牌抵抗（返回 Promise） */
function askPlayerCheck(opts) {
  return new Promise(resolve => {
    G.modal = Object.assign({ type: 'check', sel: [], roll: null, verdict: null, rolled: false, busy: false, resolve }, opts);
    render();
  });
}
async function modalRoll() {
  const m = G.modal;
  if (!m || m.busy || m.rolled) return;
  const cards = m.sel.map(findCard).filter(Boolean);
  const roll = buildCheck({ cards, attrKey: m.attr, attrBonus: G.player.attrs[m.attr], baseDice: m.baseDice, dc: m.dc });
  roll.kind = 'modal';
  roll.title = `${m.title} · 目标 DC ${m.dc}`;
  m.busy = true; m.roll = roll; roll.phase = 'rolling'; G.stats.checks++;
  render();
  await animateRoll(roll, 'modal');
  const r = resolveRoll(roll); roll.res = r; roll.phase = 'done';
  G.stats.rolls += roll.dice.length; if (r.crit) G.stats.crits++;
  const success = r.total >= m.dc;
  roll.verdict = { ok: success, crit: r.crit, title: success ? (r.crit ? '大成功！' : '抵抗成功') : '抵抗失败', detail: `${r.total} vs DC ${m.dc}` };
  m.rolled = true;
  m.result = { success, crit: r.crit, total: r.total };
  consumeCards(cards, { applyCd: false });
  m.busy = false;
  render();
}
function modalContinue() {
  const m = G.modal;
  if (!m || !m.rolled) return;
  G.modal = null;
  render();
  m.resolve(m.result);
}

function winBattle() {
  const e = G.battle.enemy;
  const def = ENEMIES[e.id];
  G.stats.kills++;
  log(`🏆 击败了【${e.name}】！`, 'good');
  const gold = randInt(def.gold[0], def.gold[1]);
  G.player.gold += gold;
  G.battle = null;
  if (def.tier === 'boss') { G.screen = 'ending'; G.ending = { win: true }; render(); return; }
  // 战利品：2 张缴获的行为卡 + 1 张通用卡（精英额外再给 1 张稀有）
  const opts = shuffle(def.loot || []).slice(0, 2);
  const extra = shuffle(GENERIC_LOOT.filter(id => !opts.includes(id)))[0];
  if (extra) opts.push(extra);
  if (def.tier === 'elite') {
    const rare = shuffle(RARE_LOOT.concat(def.loot || []).filter(id => !opts.includes(id)))[0];
    if (rare) opts.push(rare);
  }
  G.reward = { enemyId: e.id, enemyName: e.name, gold, options: shuffle(opts), picked: null };
  G.screen = 'reward';
  render();
}
function lose() {
  G.battle = null;
  G.screen = 'ending'; G.ending = { win: false };
  log('💀 猫娘倒下了……', 'bad');
  render();
}
