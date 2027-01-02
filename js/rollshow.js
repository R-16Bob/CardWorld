/* ===== 掷骰演出层：全屏大骰子仪式（投掷动画 + 音效 + 结果确认） ===== */
/**
 * showDice(roll, opts) —— 敌我双方共用的一次「掷骰演出」。
 *   1. 骰子从上方翻滚飞入（带破空声）
 *   2. 逐颗翻滚、逐颗落定（带翻滚 tick 与落定音，满点高亮）
 *   3. 揭示明细 / 合计 / DC 对比条 / 成功失败印章
 *   4. 等待玩家点击确认按钮后才 resolve —— 流程不会自己跑掉
 *
 * opts:
 *   mode           'check' 对抗检定 | 'damage' 伤害幅度 | 'heal' 治疗幅度 | 'amount' 通用幅度
 *   title/subtitle 演出标题与副标题
 *   steps/stepIndex 阶段指示（如 ① 攻击命中检定 ➜ ② 伤害幅度检定）
 *   crit           damage 阶段由命中检定传入的暴击标记（伤害 ×1.5，向上取整）
 *   critAny        check 阶段：即使合计不足 DC，满点也按大成功展示（事件规则）
 *   dcLabel        DC 药丸文案（防御 DC / 闪避 DC / 意志 DC）
 *   stamps         { success, crit, fail } 自定义印章文案
 *   detail         (res) => 印章下方的一行说明
 *   continueLabel  确认按钮文案，或 (res) => 文案
 *   carryResults   与骰子等长的数组：非空值表示该骰固定取此点数（不重投），null/undefined 正常随机。
 *                  用于「命中阶段掷出满点的骰子，在伤害阶段固定取最高值」的奖励规则
 * 返回 { diceSum, total, crit, critBonus, success, amount, final, results }
 */
function ensureRollLayer() {
  let layer = document.getElementById('roll-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'roll-layer';
    document.body.appendChild(layer);
  }
  return layer;
}

const ROLL_STAMPS = {
  check:  { success: '✅ 检定成功！', crit: '✨ 大成功！', fail: '❌ 检定失败' },
  heal:   { success: '💚 治疗完成', crit: '✨ 大成功！额外 +2', fail: '❌ 失败' },
  amount: { success: '✨ 结果已定', crit: '✨ 大成功！额外 +2', fail: '❌ 失败' },
  damage: { success: '⚔️ 造成伤害', crit: '💥 暴击！伤害 ×1.5', fail: '❌ 失败' },
};

/** 加值来源药丸：属性 / 修正卡 / 卡牌固定加值 / 状态修正 / 固定加值 */
function rollPills(roll, mode) {
  const pills = [];
  let accounted = 0;
  for (const c of (roll.cards || [])) {
    if (c.kind === 'mod') {
      if (mode === 'check') {
        pills.push(`<span class="rpill mod">${c.icon || '🍀'} ${c.name} +${c.bonus}</span>`);
        accounted += c.bonus || 0;
      }
    } else if (c.bonus) {
      pills.push(`<span class="rpill mod">${c.icon || '🎲'} ${c.name} 固定 +${c.bonus}</span>`);
      accounted += c.bonus;
    }
  }
  for (const m of (roll.mods || [])) {
    if (m.amount && mode === 'check') continue;      // 只作用于伤害的修正留给伤害阶段
    if (!m.amount && mode !== 'check') continue;
    pills.push(`<span class="rpill ${m.value >= 0 ? 'good' : 'bad'}">${m.label} ${m.value >= 0 ? '+' : ''}${m.value}</span>`);
    accounted += m.value;
  }
  const flat = mode === 'check' ? roll.checkFlat : roll.amountFlat;
  const rest = flat - accounted;
  if (rest) pills.push(`<span class="rpill">固定加值 ${rest >= 0 ? '+' : ''}${rest}</span>`);
  return pills;
}

function viewRollShow(roll, o) {
  const stepsHtml = (o.steps && o.steps.length > 1)
    ? `<div class="rshow-steps">${o.steps.map((s, i) =>
        `${i ? '<span class="rarrow">➜</span>' : ''}<span class="rstep ${i === o.stepIndex ? 'active' : i < o.stepIndex ? 'done' : ''}"><b>${i + 1}</b>${s}</span>`
      ).join('')}</div>`
    : '';
  const diceHtml = roll.dice.length
    ? roll.dice.map((d, i) => `<div class="rdie-cell">
        <div class="rdie s${d.sides}" data-i="${i}" style="animation-delay:${i * 90}ms"><span class="rdie-face">?</span><span class="rdie-sides">d${d.sides}</span><span class="rdie-tag">满点!</span></div>
        <span class="rdie-name">${d.label || `d${d.sides}`}</span></div>`).join('')
    : `<div class="rdie-empty">本次没有投入骰子<small>仅用属性与固定加值结算</small></div>`;
  const pills = [];
  if (o.mode === 'check' && roll.attrKey) {
    pills.push(`<span class="rpill attr">${ATTRS[roll.attrKey].icon} ${ATTRS[roll.attrKey].name} +${roll.attrBonus}</span>`);
  }
  pills.push(...rollPills(roll, o.mode));
  if (o.mode !== 'check' && roll.charmMax) {
    pills.push(`<span class="rpill attr">💗 魅力骰只取最高一颗</span>`);
  }
  if (o.mode === 'check' && roll.dc != null) {
    pills.push(`<span class="rpill dc">🎯 ${o.dcLabel || '目标 DC'} ${roll.dc}</span>`);
  }
  return `<div class="rollshow-mask" data-mode="${o.mode}" data-phase="throw">
    <div class="rollshow-card">
      ${stepsHtml}
      <div class="rshow-title">${o.title || '🎲 掷骰检定'}</div>
      ${o.subtitle ? `<div class="rshow-sub">${o.subtitle}</div>` : ''}
      <div class="rshow-stage">${diceHtml}</div>
      ${pills.length ? `<div class="rshow-pills">${pills.join('')}</div>` : ''}
      <div class="rshow-summary" data-slot="summary"></div>
      <div class="rshow-foot">
        <div class="rshow-wait" data-slot="wait">🎲 投掷中……</div>
        <button class="btn primary big rshow-confirm" data-slot="confirm" hidden>继续</button>
      </div>
    </div>
  </div>`;
}

async function showDice(roll, opts = {}) {
  const mode = opts.mode || (roll.dc != null ? 'check' : 'amount');
  const layer = ensureRollLayer();
  const carry = Array.isArray(opts.carryResults) ? opts.carryResults : null;
  const results = roll.dice.map((d, i) => (carry && carry[i] != null) ? carry[i] : randInt(1, d.sides));
  roll.results = results;
  roll.phase = 'rolling';
  const r = resolveRoll(roll);
  const crit = mode === 'damage' ? !!opts.crit : r.crit;   // 攻击暴击只在命中阶段判定
  const critDice = mode !== 'damage';
  const diceSum = r.diceSum;

  let total, success, final;
  if (mode === 'check') { total = r.total; success = total >= roll.dc; final = total; }   // total 已含满点加值
  else if (mode === 'damage') { total = r.amount; success = true; final = crit ? critDamage(total) : total; }
  else { total = r.amount; success = true; final = total + (crit ? 2 : 0); }

  // 统计：掷骰颗数每次都算；大成功只在判定暴击的阶段计一次（攻击以命中检定的满点为准）
  if (G && G.stats) {
    G.stats.rolls += roll.dice.length;
    if (critDice && r.crit && (mode !== 'check' || success || opts.critAny)) G.stats.crits++;
  }

  layer.innerHTML = viewRollShow(roll, Object.assign({}, opts, { mode }));
  const mask = layer.querySelector('.rollshow-mask');
  const card = mask.querySelector('.rollshow-card');
  const summaryEl = mask.querySelector('[data-slot="summary"]');
  const waitEl = mask.querySelector('[data-slot="wait"]');
  const btn = mask.querySelector('[data-slot="confirm"]');
  const cells = Array.from(mask.querySelectorAll('.rdie-cell'));

  // ① 投掷：骰子翻滚飞入
  Sound.throwDice();
  await sleep(560 + Math.max(0, cells.length - 1) * 90);
  mask.dataset.phase = 'tumble';

  // ② 逐颗翻滚 → 逐颗落定
  for (let i = 0; i < cells.length; i++) {
    const die = cells[i].querySelector('.rdie');
    const face = die.querySelector('.rdie-face');
    const sides = roll.dice[i].sides;
    const val = results[i];
    const isMax = val === sides;
    die.classList.add('rolling');
    for (let t = 0; t < 6; t++) {
      face.textContent = randInt(1, sides);
      Sound.diceTick();
      await sleep(55);
    }
    die.classList.remove('rolling');
    die.classList.add('landed');
    face.textContent = val;
    if (isMax && critDice) {
      die.classList.add('crit');
      die.querySelector('.rdie-tag').classList.add('on');
    }
    if (carry && carry[i] != null) {          // 继承自命中阶段的满点骰：固定取满值，给可见标记
      const tag = die.querySelector('.rdie-tag');
      tag.textContent = '满点继承';
      tag.classList.add('on');
    }
    Sound.diceLand(isMax && critDice);
    await sleep(170);
  }

  // ③ 揭示结果明细（critApplied：本次大成功是否真的生效——命中失败时满点不算大成功）
  const critApplied = crit && (mode !== 'check' || success || !!opts.critAny);
  let stampKey;
  if (mode === 'check') {
    if (critApplied) stampKey = 'crit';
    else if (success) stampKey = 'success';
    else stampKey = 'fail';
  } else {
    stampKey = critApplied ? 'crit' : 'success';
  }
  const stamps = Object.assign({}, ROLL_STAMPS[mode], opts.stamps || {});
  const stampText = stamps[stampKey] || '';

  const parts = [];
  if (roll.dice.length) {
    if (mode !== 'check' && roll.charmMax) {
      // 魅惑通道伤害明细：非魅力骰点正常相加，魅力骰只计最高一颗（如「骰点 1 + 2 = 3 ＋ 魅力最高 3 = 6」）
      const charmVals = [], otherVals = [];
      roll.dice.forEach((d, i) => (d.attr === 'cha' ? charmVals : otherVals).push(results[i] || 0));
      if (charmVals.length) {
        const segs = [];
        if (otherVals.length) segs.push(`骰点 ${otherVals.join(' + ')} = ${otherVals.reduce((a, b) => a + b, 0)}`);
        segs.push(`魅力最高 ${Math.max(...charmVals)}`);
        parts.push(`${segs.join(' + ')} = ${r.amountDice}`);
      } else {
        parts.push(`骰点 ${results.join(' + ')} = ${diceSum}`);
      }
    } else {
      parts.push(`骰点 ${results.join(' + ')} = ${diceSum}`);
    }
  }
  if (mode === 'check') {
    if (roll.attrKey) parts.push(`${ATTRS[roll.attrKey].name} ${roll.attrBonus >= 0 ? '+' : ''}${roll.attrBonus}`);
    if (roll.checkFlat) parts.push(`加值 ${roll.checkFlat >= 0 ? '+' : ''}${roll.checkFlat}`);
    if (r.critBonus) parts.push(`满点 +${r.critBonus}`);
  } else if (roll.amountFlat) {
    parts.push(`加值 ${roll.amountFlat >= 0 ? '+' : ''}${roll.amountFlat}`);
  }
  const breakHtml = parts.length ? `<div class="rs-break">${parts.join(' ＋ ')}</div>` : '';
  let totalHtml = '';
  if (mode === 'check') {
    totalHtml = `<div class="rs-total"><span>合计</span><b>${total}</b><span class="vs">vs ${opts.dcLabel || 'DC'} ${roll.dc}</span>${critApplied ? `<span class="note">✨ 满点大成功 +${r.critBonus}</span>` : ''}</div>`;
  } else if (mode === 'damage') {
    const exact = total * CRIT_MULT;
    totalHtml = `<div class="rs-total"><span>伤害</span><b>${final}</b>${critApplied ? `<span class="note">= ${total} ×1.5 暴击${Number.isInteger(exact) ? '' : '（向上取整）'}</span>` : ''}</div>`;
  } else if (mode === 'heal') {
    totalHtml = `<div class="rs-total"><span>回复</span><b>${final}</b>${critApplied ? `<span class="note">= ${total} +2 大成功</span>` : ''}</div>`;
  } else {
    totalHtml = `<div class="rs-total"><span>结果</span><b>${final}</b>${critApplied ? `<span class="note">= ${total} +2 大成功</span>` : ''}</div>`;
  }
  let barHtml = '';
  if (mode === 'check') {
    const max = Math.max(roll.dc * 1.4, total * 1.15, 1);
    const pct = Math.min(100, total / max * 100);
    const dcp = Math.min(100, roll.dc / max * 100);
    barHtml = `<div class="rs-bar"><div class="fill ${success ? 'ok' : 'ng'}" data-w="${pct}"></div>
      <div class="mark" style="left:${dcp}%"><span>${opts.dcLabel || 'DC'} ${roll.dc}</span></div></div>`;
  }
  const ctx = { total, diceSum, crit, critBonus: r.critBonus, success, final, results, amount: r.amount };
  const detail = typeof opts.detail === 'function' ? opts.detail(ctx) : (opts.detail || '');
  summaryEl.innerHTML = `${breakHtml}${totalHtml}${barHtml}<div class="rs-stamp ${stampKey}">${stampText}</div>${detail ? `<div class="rs-detail">${detail}</div>` : ''}`;
  mask.dataset.phase = 'result';
  if (critApplied) card.classList.add('crit-hit');
  setTimeout(() => { const f = summaryEl.querySelector('.rs-bar .fill'); if (f) f.style.width = f.dataset.w + '%'; }, 60);

  // 判定音效
  if (mode === 'check') {
    if (critApplied) Sound.crit();
    else if (success) Sound.success();
    else Sound.fail();
  } else if (mode === 'heal') {
    critApplied ? Sound.crit() : Sound.heal();
  } else if (critApplied) {
    Sound.crit();
  } else {
    Sound.success();
  }

  roll.res = r; roll.phase = 'done';

  // ④ 等待玩家确认 —— 不点按钮流程不会继续
  if (waitEl) waitEl.hidden = true;
  btn.textContent = typeof opts.continueLabel === 'function' ? opts.continueLabel(ctx) : (opts.continueLabel || '继续');
  btn.hidden = false;
  btn.focus({ preventScroll: true });
  try {
    await new Promise(resolve => {
      btn.addEventListener('click', () => { Sound.confirm(); resolve(); }, { once: true });
    });
  } finally {
    layer.innerHTML = '';
  }
  return Object.assign({ rolls: roll.dice.map((d, i) => ({ sides: d.sides, val: results[i] })) }, ctx);
}
