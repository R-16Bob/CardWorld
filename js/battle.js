/* ===== 7. 战斗系统 ===== */
/* ============ 7. 战斗系统 ============ */

function startBattle(enemyId) {
  const def = ENEMIES[enemyId];
  const enemy = {
    id: enemyId, name: def.name, title: def.title, icon: def.icon, img: def.img, tier: def.tier,
    hp: def.hp, maxHp: def.hp, dc: def.dc, will: def.will, attr: def.attr, pattern: def.pattern || 'shuffle',
    behaviors: def.behaviors.map(b => Object.assign({}, b)),
    draw: [], discard: [],
    charge: 0,          // 蓄力：下一次攻击的检定与伤害 +N
    defDownVal: 0, defDownTurns: 0,     // 破绽 / 动摇：防御 DC -N
    willDownVal: 0, willDownTurns: 0,   // 动摇 / 意志压制：意志 DC -N
    charmed: 0,          // 被魅惑：跳过下回合行动
    daze: 0,             // 心悸（阳伞等）：下回合敌方全部检定 -1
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

/** 敌人当前防御 DC（含破绽 / 动摇减益） */
function enemyDefDC(e) { return e.dc - (e.defDownTurns > 0 ? e.defDownVal : 0); }
/** 敌人当前意志 DC（含动摇减益） */
function enemyWillDC(e) { return e.will - (e.willDownTurns > 0 ? e.willDownVal : 0); }
/** 给敌人挂减益：数值取高、回合取长 */
function applyEnemyDebuff(e, stat, value, turns) {
  const valKey = stat + 'DownVal', turnKey = stat + 'DownTurns';
  if (e[turnKey] <= 0 || value >= e[valKey]) e[valKey] = value;
  e[turnKey] = Math.max(e[turnKey], turns);
}
/** 命中后结算卡牌特殊效果（expose 破绽 / weaken 动摇 / charm 魅惑不可行动） */
function applyCardEffects(cards, e) {
  const seen = new Set();
  for (const c of cards) {
    if (!c.special || seen.has(c.special)) continue;
    seen.add(c.special);
    if (c.special === 'expose') {
      applyEnemyDebuff(e, 'def', 2, 2);
      log(`🐺【${c.name}】撕开破绽：敌人防御 DC -2（2 回合）。`, 'good');
    } else if (c.special === 'weaken') {
      applyEnemyDebuff(e, 'def', 2, 2);
      applyEnemyDebuff(e, 'will', 2, 2);
      log(`💫【${c.name}】动摇心智：敌人防御与意志 DC -2（2 回合）。`, 'good');
    } else if (c.special === 'willBreak') {
      applyEnemyDebuff(e, 'will', 1, 2);
      log(`🕯️【${c.name}】侵蚀意志：敌人意志 DC -1（2 回合）。`, 'good');
    } else if (c.special === 'defBreak') {
      applyEnemyDebuff(e, 'def', 1, 2);
      log(`🌂【${c.name}】撕开防线：敌人防御 DC -1（2 回合）。`, 'good');
    } else if (c.special === 'daze') {
      e.daze = Math.max(e.daze || 0, 1);
      log(`🌂【${c.name}】连番压制：${e.name} 下回合所有检定 -1。`, 'good');
    } else if (c.special === 'charm') {
      e.charmed = Math.max(e.charmed, 1);
      log(`💗【${c.name}】生效：${e.name} 下回合无法行动！`, 'good');
    } else if (c.special === 'lifesteal') {
      // 吸血在伤害结算处处理（需要实际伤害数值）
    }
  }
}

/** 攻击检定：属性加值取所选卡牌中玩家最高的那个属性（每次检定只加一次） */
function bestAttr(cards) {
  let best = 'str', bv = -1;
  // 修正卡视为全部属性（attr='all'），只加检定、不参与「最高属性」选择
  for (const c of cards) if (c.attr && c.attr !== ATTR_ALL && G.player.attrs[c.attr] > bv) { bv = G.player.attrs[c.attr]; best = c.attr; }
  return best;
}
function buildAttackCheck(cards) {
  const b = G.battle, e = b.enemy;
  const attrKey = bestAttr(cards);
  const dc = enemyDefDC(e);
  const mods = [];
  if (b.player.atkBonus) mods.push({ label: '磨爪', value: b.player.atkBonus });
  if (b.player.atkPenalty) mods.push({ label: '黏液', value: -b.player.atkPenalty });
  const roll = buildCheck({ cards, attrKey, attrBonus: G.player.attrs[attrKey], dc, mods });
  roll.kind = 'attack';
  roll.title = `⚔️ 攻击检定 vs ${e.name} 防御 DC ${dc}`;
  return roll;
}
/** 魅力检定：固定用魅力加值，对抗敌人意志 DC（判定与普通骰完全一致；魅力骰的补偿只在伤害端取最高一颗） */
function buildCharmCheck(cards) {
  const b = G.battle, e = b.enemy;
  const dc = enemyWillDC(e);
  const roll = buildCheck({ cards, attrKey: 'cha', attrBonus: G.player.attrs.cha, dc, channel: 'charm' });
  roll.kind = 'charm';
  roll.title = `💗 魅惑检定 vs ${e.name} 意志 DC ${dc}`;
  return roll;
}
function buildHealCheck(card) {
  // 治疗卡归属体质属性，但仍走幅度检定：无 DC，不加属性加值
  const roll = buildCheck({ cards: [card] });
  roll.kind = 'heal';
  roll.title = '💚 治疗 · 体质属性 · 幅度检定（无 DC，不加属性加值）';
  return roll;
}
/** 伤害幅度检定（第 2 阶段）：只掷骰子 + 固定加值，不含属性与修正卡；extraFlat 用于蓄力等额外伤害 */
function buildDamageCheck(cards, extraFlat = 0, channel = null) {
  const roll = buildCheck({ cards, dc: null, channel });
  roll.amountFlat += extraFlat; roll.amountExpect += extraFlat;
  roll.kind = 'damage';
  roll.title = '💥 伤害幅度检定（无 DC）';
  return roll;
}

/** 战斗单位受击/回复演出：抖动 + 飘字（在 render 之后调用） */
function flashUnit(side, text, kind = 'hit') {
  const sel = side === 'enemy' ? '.unit.enemy' : '.unit.player';
  const el = document.querySelector(sel);
  if (!el) return;
  el.classList.remove('unit-hit', 'unit-heal');
  void el.offsetWidth;
  el.classList.add(kind === 'heal' ? 'unit-heal' : 'unit-hit');
  try { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* ignore */ }
  const f = document.createElement('div');
  f.className = 'dmg-float' + (kind === 'heal' ? ' heal' : '') + (kind === 'crit' ? ' crit' : '');
  f.textContent = text;
  el.appendChild(f);
  setTimeout(() => { if (f.parentNode) f.remove(); }, 1200);
}

const ATK_STEPS = ['攻击命中检定', '伤害幅度检定'];

/** 玩家攻击 / 投掷魅惑：① 命中检定（攻击 vs 防御 DC ／ 魅惑 vs 意志 DC）→ ② 伤害幅度检定 */
async function doAttack(channel = 'attack') {
  const b = G.battle;
  if (!b || G.busy || b.phase !== 'player') return;
  const e = b.enemy;
  const cards = b.sel.map(findCard).filter(Boolean);
  const isCharm = channel === 'charm';
  const hasCharmCard = cards.some(c => c.attr === 'cha');
  if (!cards.some(c => c.kind === 'attack')) { toast('先点选至少一张攻击/技能卡'); return; }
  if (isCharm && !hasCharmCard) { toast('投掷魅惑至少需要一张魅力卡'); return; }
  if (!isCharm && hasCharmCard) { toast('选中了魅力卡：请用「💗 投掷魅惑」对抗意志 DC'); return; }
  G.busy = true;
  const cardNames = cards.map(c => c.name).join('＋');
  const dcLabel = isCharm ? '意志 DC' : '防御 DC';
  const steps = isCharm ? ['魅惑命中检定', '伤害幅度检定'] : ATK_STEPS;

  // ——— ① 命中检定 ———
  const hitRoll = isCharm ? buildCharmCheck(cards) : buildAttackCheck(cards);
  const dc = hitRoll.dc;
  b.roll = hitRoll; b.rollLive = true; hitRoll.phase = 'rolling'; G.stats.checks++;
  render();
  const hitRes = await showDice(hitRoll, {
    mode: 'check', steps, stepIndex: 0,
    title: isCharm ? '💗 第一阶段 · 魅惑命中检定' : '⚔️ 第一阶段 · 攻击命中检定',
    subtitle: isCharm
      ? `你【${cardNames}】 ➜ ${e.name} ｜ 合计 ≥ 意志 DC ${dc} 即魅惑生效（满点骰每颗 +1）`
      : `你【${cardNames}】 ➜ ${e.name} ｜ 合计 ≥ 防御 DC ${dc} 即命中（满点骰每颗 +1）`,
    dcLabel,
    stamps: isCharm
      ? { success: '💗 魅惑命中！', crit: '✨ 大成功 · 暴击！', fail: '💨 魅惑未生效…' }
      : { success: '✅ 命中！', crit: '✨ 大成功 · 暴击！', fail: '💨 未命中…' },
    detail: res => res.success
      ? (res.crit ? `满点大成功（+${res.critBonus}）：进入伤害检定，暴击伤害 ×1.5！`
                  : (isCharm ? '魅惑成立，进入伤害幅度检定' : '命中成立，进入伤害幅度检定'))
      : `合计 ${res.total}，还差 ${dc - res.total} 点`,
    continueLabel: res => res.success ? '继续 → 伤害幅度检定' : '确认落空，收招',
  });

  if (!hitRes.success) {
    hitRoll.verdict = { ok: false, crit: false, title: isCharm ? '魅惑未生效…' : '未命中…', detail: `合计 ${hitRes.total} vs ${dcLabel} ${dc}` };
    log(`${isCharm ? '💗' : '💨'} 【${cardNames}】${isCharm ? '魅惑' : '命中'}检定掷出 ${hitRes.total}（${dcLabel} ${dc}），${isCharm ? '魅惑落空' : '攻击落空'}。`, 'bad');
    consumeCards(cards, { applyCd: true, fail: true });
    b.attackDone = true; b.sel = []; b.player.atkBonus = 0;
    G.busy = false;
    render();
    return;
  }

  // ——— ② 伤害幅度检定 ———
  await sleep(180);
  const dmgRoll = buildDamageCheck(cards, 0, isCharm ? 'charm' : null);
  const dmgRes = await showDice(dmgRoll, {
    mode: 'damage', steps, stepIndex: 1, crit: hitRes.crit,
    title: '💥 第二阶段 · 伤害幅度检定',
    subtitle: hitRes.crit
      ? (isCharm ? '命中触发满点大成功 · 暴击生效：魅力骰只取最高一颗，其他骰照常相加，本次伤害 ×1.5（向上取整）'
                 : '命中触发满点大成功 · 暴击生效：本次伤害 ×1.5（向上取整）')
      : (isCharm ? '魅力骰只取最高一颗，其他属性骰照常相加 + 固定加值 = 本次伤害'
                 : '无 DC 幅度检定：骰子合计 + 固定加值 = 本次伤害'),
    stamps: { success: '⚔️ 造成伤害', crit: '💥 暴击！伤害 ×1.5' },
    detail: res => `对 ${e.name} 造成 ${res.final} 点伤害`,
    continueLabel: '造成伤害',
  });
  const dmg = dmgRes.final;
  e.hp = Math.max(0, e.hp - dmg);
  hitRoll.verdict = {
    ok: true, crit: hitRes.crit,
    title: hitRes.crit ? '大成功 · 暴击！' : (isCharm ? '魅惑命中！' : '命中！'),
    detail: `伤害 ${dmg}${hitRes.crit ? '（暴击 ×1.5）' : ''}｜命中 ${hitRes.total} vs ${dcLabel} ${dc}`,
  };
  log(`${isCharm ? '💗' : '🗡️'} 【${cardNames}】${isCharm ? '魅惑' : '命中'}检定掷出 ${hitRes.total}（${dcLabel} ${dc}）→ 命中；伤害检定掷出 ${dmgRes.total}${hitRes.crit ? '，暴击 ×1.5' : ''}，造成 ${dmg} 点伤害。`, 'good');
  // 吸血：命中后回复造成伤害的一半（向下取整）
  const leech = cards.find(c => c.special === 'lifesteal');
  if (leech && dmg > 0) {
    const p = G.player, before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + Math.floor(dmg / 2));
    if (p.hp > before) log(`🩸【${leech.name}】吸血：回复 ${p.hp - before} 点生命（伤害 ${dmg} 的一半）。`, 'good');
  }
  applyCardEffects(cards, e);
  consumeCards(cards, { applyCd: true, fail: false });
  b.attackDone = true; b.sel = []; b.player.atkBonus = 0;
  Sound.hit();
  G.busy = false;
  if (e.hp <= 0) { winBattle(); return; }
  render();
  flashUnit('enemy', `-${dmg}`, hitRes.crit ? 'crit' : 'hit');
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
  const res = await showDice(roll, {
    mode: 'heal',
    title: '💚 治疗 · 体质属性 · 幅度检定',
    subtitle: `【${card.name}】无 DC：骰子合计 + 固定加值 = 回复量（满点大成功额外 +2；幅度检定不加体质加值、不吃修正卡）`,
    stamps: { success: '💚 治疗完成', crit: '✨ 大成功！额外 +2' },
    detail: r => `回复 ${r.final} 点生命`,
    continueLabel: '接受治疗',
  });
  const amount = res.final;
  roll.verdict = { ok: true, crit: res.crit, title: res.crit ? '大成功！' : '治疗完成', detail: `回复 ${amount} 点生命${res.crit ? '（大成功额外 +2）' : ''}` };
  healPlayer(amount);
  consumeCards([card], { applyCd: true });   // 技能治疗卡进入冷却；消耗品扣次数
  b.healDone = true; b.sel = [];
  G.busy = false;
  render();
  flashUnit('player', `+${amount}`, 'heal');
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
  log(`🎴 ${e.name} 翻出行为卡【${card.name}】：${card.desc}。`, 'sys');
  render();
  Sound.flip();
  await sleep(850);

  if (e.charmed > 0) {
    e.charmed--;
    log(`💗 ${e.name} 被魅惑，呆立原地无法行动。`, 'good');
  } else {
    await runEnemyCard(card);
  }
  if (e.defDownTurns > 0) { e.defDownTurns--; if (!e.defDownTurns) e.defDownVal = 0; }
  if (e.willDownTurns > 0) { e.willDownTurns--; if (!e.willDownTurns) e.willDownVal = 0; }
  if (e.daze > 0) e.daze--;
  render();
  await sleep(500);
}

async function runEnemyCard(card) {
  const b = G.battle, e = b.enemy;
  if (card.type === 'attack') {
    const charge = e.charge;
    const steps = [`${e.name} 命中检定`, `${e.name} 伤害幅度`];

    // ——— ① 敌方命中检定（对抗你的闪避 DC） ———
    const hitMods = [];
    if (charge) hitMods.push({ label: '蓄力', value: charge });
    if (e.daze > 0) hitMods.push({ label: '心悸', value: -1 });     // 阳伞压制：敌方检定 -1
    const hitRoll = buildCheck({ cards: [], attrKey: e.attr.key, attrBonus: e.attr.value,
      baseDice: card.dice, baseFlat: card.bonus || 0, dc: playerDodgeDC(), mods: hitMods });
    hitRoll.kind = 'enemy-attack';
    hitRoll.dice.forEach(d => { if (d.label === '基础') d.label = card.name; });
    hitRoll.title = `💥 ${e.name} 的【${card.name}】命中检定 vs 你的闪避 DC ${hitRoll.dc}`;
    b.roll = hitRoll; b.rollLive = true; hitRoll.phase = 'rolling'; G.stats.checks++;
    render();
    const hitRes = await showDice(hitRoll, {
      mode: 'check', steps, stepIndex: 0,
      title: `💥 敌方第一阶段 · ${e.name}【${card.name}】`,
      subtitle: `${e.name} ➜ 你 ｜ 合计 ≥ 你的闪避 DC ${hitRoll.dc} 即被命中（满点骰每颗 +1）`,
      dcLabel: '闪避 DC',
      stamps: { success: '💥 敌方命中！', crit: '💥 大成功 · 暴击！', fail: '💨 你闪开了！' },
      detail: res => res.success
        ? (res.crit ? `敌方满点暴击（+${res.critBonus}）：进入伤害检定，伤害 ×1.5！` : '被击中，进入敌方伤害幅度检定')
        : `敌方合计 ${res.total}，未达到你的闪避 DC ${hitRoll.dc}`,
      continueLabel: res => res.success ? '继续 → 敌方伤害检定' : '确认闪避',
    });

    if (!hitRes.success) {
      hitRoll.verdict = { ok: false, crit: false, title: '你闪开了！', detail: `敌方合计 ${hitRes.total} vs 闪避 DC ${hitRoll.dc}` };
      log(`💨 ${e.name} 的【${card.name}】命中检定掷出 ${hitRes.total}，未达到你的闪避 DC ${hitRoll.dc}。`, 'good');
      e.charge = 0;
    } else {
      // ——— ② 敌方伤害幅度检定 ———
      await sleep(180);
      const dmgRoll = buildCheck({ cards: [], baseDice: card.dice, baseFlat: card.bonus || 0, dc: null,
        mods: charge ? [{ label: '蓄力', value: charge, amount: true }] : [] });
      dmgRoll.kind = 'enemy-damage';
      dmgRoll.dice.forEach(d => { if (d.label === '基础') d.label = card.name; });
      dmgRoll.title = `💥 ${e.name} 的【${card.name}】伤害幅度检定`;
      const dmgRes = await showDice(dmgRoll, {
        mode: 'damage', steps, stepIndex: 1, crit: hitRes.crit,
        title: `💥 敌方第二阶段 · ${e.name}【${card.name}】伤害`,
        subtitle: hitRes.crit ? '敌方命中大成功 · 暴击生效：本次伤害 ×1.5（向上取整）' : '无 DC 幅度检定：骰子合计 + 固定加值 = 你将受到的伤害',
        stamps: { success: '🗡️ 敌方造成伤害', crit: '💥 暴击！伤害 ×1.5' },
        detail: res => `你将受到 ${res.final} 点伤害${charge ? `（含蓄力 +${charge}）` : ''}`,
        continueLabel: '承受伤害',
      });
      hitRoll.verdict = { ok: true, crit: hitRes.crit, title: hitRes.crit ? '暴击命中！' : '被命中！',
        detail: `你受到 ${dmgRes.final} 点伤害${hitRes.crit ? '（暴击 ×1.5）' : ''}` };
      damagePlayer(dmgRes.final, `${e.name} 的【${card.name}】`);
      Sound.hit();
      e.charge = 0;
      render();
      flashUnit('player', `-${dmgRes.final}`, hitRes.crit ? 'crit' : 'hit');
      await sleep(260);
    }
  } else if (card.type === 'charge') {
    e.charge += card.bonus || 0;
    log(`⚡ ${e.name}【${card.name}】蓄力！下一次攻击的检定与伤害 +${e.charge}。`, 'warn');
    Sound.charge();
  } else if (card.type === 'debuff') {
    const eff = card.effect || {};
    if (eff.atkPenalty) b.player.atkPenalty = eff.atkPenalty;
    log(`🧪 ${e.name} 使用【${card.name}】：${card.desc}。`, 'warn');
  } else if (card.type === 'charm') {
    const res = await askPlayerCheck({
      title: `💗 抵抗【${card.name}】`,
      desc: `${e.name} 对你施放魅惑。掷 1d6 + 感知 + 所选卡牌，对抗意志 DC ${card.dc}。失败则下回合无法攻击。`,
      subtitle: `${e.name} 对你施放【${card.name}】 ｜ 抵抗检定：合计 ≥ 意志 DC ${card.dc}`,
      attr: 'wis', baseDice: '1d6', dc: card.dc,
    });
    if (res.success) {
      log(`✨ 你抵抗了魅惑（${res.total} vs DC ${card.dc}）。`, 'good');
      if (res.crit) { applyEnemyDebuff(e, 'def', 2, 2); log(`${e.name} 因魅惑失败而动摇：防御 DC -2（2 回合）。`, 'good'); }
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
  const res = await showDice(roll, {
    mode: 'check',
    title: `🛡️ ${m.title}`,
    subtitle: m.subtitle || `抵抗检定 ｜ 合计 ≥ DC ${m.dc} 即抵抗成功`,
    dcLabel: '目标 DC',
    stamps: { success: '🛡️ 抵抗成功！', crit: '✨ 大成功！', fail: '💔 抵抗失败…' },
    detail: r => r.success ? (r.crit ? '大成功：额外获得有利效果！' : '成功抵挡了这次效果') : `合计 ${r.total}，还差 ${m.dc - r.total} 点`,
    continueLabel: '确认抵抗结果',
  });
  const success = res.success;
  roll.verdict = { ok: success, crit: res.crit, title: success ? (res.crit ? '大成功！' : '抵抗成功') : '抵抗失败', detail: `${res.total} vs DC ${m.dc}` };
  m.rolled = true;
  m.result = { success, crit: res.crit, total: res.total };
  consumeCards(cards, { applyCd: false });
  m.busy = false;
  modalContinue();          // 演出已确认，直接收束回敌人回合结算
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
  Sound.success();
  log(`🏆 击败了【${e.name}】！`, 'good');
  const gold = randInt(def.gold[0], def.gold[1]);
  G.player.gold += gold;
  G.battle = null;
  if (def.tier === 'boss') { G.screen = 'ending'; G.ending = { win: true }; render(); return; }
  // 战利品：敌人池 2 张（消耗品 / 装备）+ 通用池 1 张（无技能）；普通敌人不掉技能
  const opts = shuffle(def.loot || []).slice(0, 2);
  const extra = shuffle(GENERIC_LOOT.filter(id => !opts.includes(id)))[0];
  if (extra) opts.push(extra);
  // 精英第 4 张：小概率出技能（通用技能 + 当前角色专属技能），否则出稀有消耗品 / 装备
  if (def.tier === 'elite') {
    const pool = Math.random() < ELITE_SKILL_CHANCE ? rewardSkillPool(G.race) : ELITE_RARE_LOOT;
    const rare = shuffle(pool.filter(id => !opts.includes(id)))[0];
    if (rare) opts.push(rare);
  }
  const options = shuffle(Array.from(new Set(opts)));
  const maxPick = Math.min(def.tier === 'elite' ? 2 : 1, options.length);
  G.reward = { enemyId: e.id, enemyName: e.name, gold, options, maxPick, sel: [] };
  G.screen = 'reward';
  render();
}
function lose() {
  G.battle = null;
  G.screen = 'ending'; G.ending = { win: false };
  log('💀 猫娘倒下了……', 'bad');
  render();
}
