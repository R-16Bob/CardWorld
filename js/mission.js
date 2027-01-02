/* ================================================================
 * 13. 特殊任务「弹幕试炼」
 *   - 任务前两次幅度检定：子弹伤害检定（1 + ⌈合计/3⌉）与弹数检定（1 + ⌊合计/6⌋，上限 5）
 *   - 像素弹幕小游戏：WASD 移动、空格翻滚（无敌位移）、鼠标左键朝准星射击
 *   - 骷髅怪从四面八方涌来：出现频率与血量随时间升高，接触伤害固定为 2
 *   - 5 秒后开始出现骷髅法师：保持距离并朝玩家发射魔法弹，魔法伤害固定为 2
 *   - 总时长 60 秒：HUD 显示总长与剩余时间，第 60 秒无条件强制终止并按当前收益结算
 *   - 每存活 2 秒 +1 金币、每击杀 2 只骷髅 +1 金币；随时可「完成并撤离」通过任务，
 *     通过后 HP 恢复到进入节点前；HP 归零则任务失败
 * ================================================================ */

const MISSION = {
  W: 960, H: 600,
  DURATION: 60,             // 总时长（秒）：无论如何第 60 秒终止
  MAGE_START: 5,            // 第 5 秒开始出现骷髅法师
  MAGE_SPAWN_BASE: 6.0,     // 法师初始刷新间隔
  MAGE_SPAWN_MIN: 3.0,      // 法师刷新间隔下限
  MAGE_MAX: 10,             // 同屏法师上限
  MAGE_FIRE_BASE: 1.9,      // 法师初始施法间隔
  MAGE_FIRE_MIN: 1.05,      // 法师施法间隔下限
  MAGE_BULLET_SPEED: 215,   // 魔法弹速度
  MAGE_BULLET_LIFE: 4.5,    // 魔法弹存活时间
  MAGE_BULLET_DAMAGE: 2,    // 魔法弹伤害（固定，不随时间提高）
  CONTACT_DAMAGE: 2,
  PLAYER_SPEED: 212,
  PLAYER_RADIUS: 11,
  ROLL_SPEED: 560,
  ROLL_TIME: 0.22,
  ROLL_COOLDOWN: 1.25,
  HURT_INVULN: 0.8,
  FIRE_INTERVAL: 0.30,
  BULLET_SPEED: 580,
  BULLET_LIFE: 1.35,
  MAX_ENEMIES: 170,
};

/** 子弹伤害：1 + ⌈幅度合计 / 3⌉ */
function missionCalcDamage(raw) { return 1 + Math.ceil(Math.max(0, raw) / 3); }
/** 每发子弹数：1 + ⌊幅度合计 / 6⌋，上限 5 */
function missionCalcShots(raw) { return clamp(1 + Math.floor(Math.max(0, raw) / 6), 1, 5); }
/** 金币：每存活 2 秒 +1，每击杀 2 只骷髅 +1 */
function missionGold(t, kills) { return Math.floor(t / 2) + Math.floor(kills / 2); }

/* ---------- 任务前准备：两次幅度检定 ---------- */
function startMissionPrep() {
  G.mission = {
    preHp: G.player.hp, race: G.race, stage: 'prep',
    step: 'damage',            // damage 伤害检定 → count 弹数检定 → ready
    sel: [], roll: null, rolling: false,
    damageRaw: null, damage: null,
    shotsRaw: null, shots: null,
    elapsed: 0, kills: 0, gold: 0, result: null,
  };
  G.screen = 'mission-prep';
  log('🎯 特殊任务：弹幕试炼。先完成两次检定，再进入竞技场。', 'sys');
  render();
  if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, 0);
}

function missionCtx() {
  return { sel: G.mission ? G.mission.sel : [], allowHeal: false, attackDone: false, healDone: false, noAttack: false, maxAttack: 3, maxMod: 1, ignoreCd: true };
}

async function missionPrepRoll() {
  const m = G.mission;
  if (!m || m.stage !== 'prep' || m.rolling || m.step === 'ready') return;
  const kind = m.step;
  if (kind === 'damage' && m.damageRaw != null) return;
  if (kind === 'count' && m.shotsRaw != null) return;
  const cards = m.sel.map(findCard).filter(Boolean);
  const roll = buildCheck({ cards });
  roll.kind = 'mission';
  roll.title = kind === 'damage' ? '🎯 伤害检定 · 幅度检定' : '🎯 弹数检定 · 幅度检定';
  m.rolling = true; m.roll = roll; roll.phase = 'rolling';
  render();
  const res = await showDice(roll, {
    mode: 'amount',
    title: kind === 'damage' ? '🎯 特殊任务 · 伤害检定' : '🎯 特殊任务 · 弹数检定',
    subtitle: kind === 'damage'
      ? '幅度检定：骰子合计 + 固定加值决定「子弹伤害」（大成功额外 +2）'
      : '幅度检定：骰子合计 + 固定加值决定「每发子弹数」（大成功额外 +2）',
    stamps: { crit: '✨ 大成功！', success: '✅ 检定完成' },
    detail: r => (kind === 'damage'
      ? `子弹伤害 = 1 + ⌈${r.final} / 3⌉ = ${missionCalcDamage(r.final)}`
      : `每发子弹数 = 1 + ⌊${r.final} / 6⌋（上限 5）= ${missionCalcShots(r.final)} 发`),
    continueLabel: kind === 'damage' ? '确认伤害，进行弹数检定' : '确认弹数，准备进入竞技场',
  });
  if (!G.mission || G.mission !== m) return;   // 期间状态被重置
  const raw = res.final;
  if (kind === 'damage') { m.damageRaw = raw; m.damage = missionCalcDamage(raw); m.step = 'count'; }
  else { m.shotsRaw = raw; m.shots = missionCalcShots(raw); m.step = 'ready'; }
  m.rolling = false; m.sel = []; m.roll = null;
  render();
}

function abortMission() {
  if (!G.mission) { leaveNode(); return; }
  if (G.screen === 'mission-prep') {
    log('🎯 你放弃了特殊任务，离开了竞技场。', 'warn');
    G.mission = null;
    leaveNode();
  }
}

function viewMissionPrep() {
  const m = G.mission;
  if (!m) return '';
  const p = G.player;
  const isKat = G.race === 'katerina';
  const weaponName = isKat ? '阳伞连射' : '飞镖投掷';
  const weaponDesc = isKat
    ? '卡特琳娜撑开阳伞，从伞骨尖端朝准星方向连发魔力弹。'
    : '猫娘手腕一抖，朝准星方向连续甩出飞镖。';
  const stepIdx = m.step === 'damage' ? 0 : m.step === 'count' ? 1 : 2;
  const steps = ['① 伤害检定', '② 弹数检定', '③ 进入竞技场'].map((t, i) =>
    `<span class="ms-step ${i === stepIdx ? 'active' : ''} ${i < stepIdx ? 'done' : ''}">${i < stepIdx ? '✓ ' : ''}${t}</span>`).join('<span class="ms-step-arrow">→</span>');

  const cards = m.step !== 'ready' ? m.sel.map(findCard).filter(Boolean) : [];
  const liveRoll = m.step !== 'ready' && cards.length ? buildCheck({ cards }) : (m.step !== 'ready' && m.roll ? m.roll : null);

  const curTitle = m.step === 'damage' ? '伤害检定 · 决定子弹伤害' : '弹数检定 · 决定每发子弹数';
  const curRule = m.step === 'damage'
    ? '幅度检定（无 DC）：<b>子弹伤害 = 1 + ⌈合计 / 3⌉</b>，大成功额外 +2。'
    : '幅度检定（无 DC）：<b>每发子弹数 = 1 + ⌊合计 / 6⌋</b>（上限 5 发），大成功额外 +2。';
  const previewLine = (() => {
    if (m.step === 'ready' || !liveRoll) return '';
    const exp = liveRoll.amountExpect || 0;
    return m.step === 'damage'
      ? `按当前选牌期望估算：子弹伤害约 <b>${missionCalcDamage(exp)}</b>（幅度合计期望 ${exp.toFixed(1)}）`
      : `按当前选牌期望估算：每发约 <b>${missionCalcShots(exp)}</b> 发（幅度合计期望 ${exp.toFixed(1)}）`;
  })();

  const doneBox = (title, raw, formula, value, unit) => `<div class="ms-done">
      <div class="ms-done-head">${title}</div>
      <div class="ms-done-calc">${formula.replace('{raw}', raw).replace('{v}', value)}${unit}</div>
    </div>`;

  let checkHtml = '';
  if (m.step === 'damage') {
    checkHtml = `<div class="ms-check-panel">
      <div class="ms-check-title">${curTitle}<span class="ms-check-tag">幅度检定 · 不出牌也可进行</span></div>
      <div class="ms-rule">${curRule}</div>
      <div class="ms-formula-box">${liveRoll ? viewFormula(liveRoll) : '<div class="hint">在下方点选卡牌组合本次幅度检定；不出牌也可直接掷骰（只有基础值）。修正卡只加命中检定，对幅度合计无效。</div>'}${previewLine ? `<div class="ms-preview">${previewLine}</div>` : ''}</div>
      <div class="actions" style="margin-top:10px">
        <button class="btn primary" data-act="mission-roll" ${m.rolling ? 'disabled' : ''}>🎲 掷骰：伤害检定</button>
      </div>
    </div>
    <div class="hand-title">选择带入「伤害检定」的卡牌（最多 3 张攻击/技能卡 + 1 张修正卡；修正卡只加命中检定，对幅度合计无效；治疗卡不可用；不消耗次数）</div>
    <div class="hand">${viewHand({ ctx: missionCtx(), sel: m.sel, action: 'mission-card' })}</div>`;
  } else if (m.step === 'count') {
    checkHtml = `<div class="ms-done-row">
        ${doneBox('子弹伤害 · 已确定', m.damageRaw, '1 + ⌈{raw} / 3⌉ = <b>{v}</b>', m.damage, ' 点')}
      </div>
      <div class="ms-check-panel">
        <div class="ms-check-title">${curTitle}<span class="ms-check-tag">幅度检定 · 不出牌也可进行</span></div>
        <div class="ms-rule">${curRule}</div>
        <div class="ms-formula-box">${liveRoll ? viewFormula(liveRoll) : '<div class="hint">在下方点选卡牌组合本次幅度检定；不出牌也可直接掷骰（只有基础值）。修正卡只加命中检定，对幅度合计无效。</div>'}${previewLine ? `<div class="ms-preview">${previewLine}</div>` : ''}</div>
        <div class="actions" style="margin-top:10px">
          <button class="btn primary" data-act="mission-roll" ${m.rolling ? 'disabled' : ''}>🎲 掷骰：弹数检定</button>
        </div>
      </div>
      <div class="hand-title">选择带入「弹数检定」的卡牌（可自由重新选择；修正卡对幅度合计无效；不消耗次数）</div>
      <div class="hand">${viewHand({ ctx: missionCtx(), sel: m.sel, action: 'mission-card' })}</div>`;
  } else {
    checkHtml = `<div class="ms-done-row">
        ${doneBox('子弹伤害', m.damageRaw, '1 + ⌈{raw} / 3⌉ = <b>{v}</b>', m.damage, ' 点')}
        ${doneBox('每发子弹数', m.shotsRaw, '1 + ⌊{raw} / 6⌋ = <b>{v}</b>', m.shots, ' 发')}
      </div>
      <div class="ms-ready">
        <div class="ms-ready-text">${weaponName}准备就绪：每发 <b>${m.shots}</b> 发、每发 <b>${m.damage}</b> 点伤害。进入竞技场后 HP 继承当前 <b>${p.hp}/${p.maxHp}</b>。</div>
        <div class="actions">
          <button class="btn primary big" data-act="mission-start">🎯 进入特殊任务</button>
          <button class="btn" data-act="mission-abort">放弃任务</button>
        </div>
      </div>`;
  }

  return `<div class="panel ms-prep">
    <div class="ms-prep-head">
      <span class="ms-prep-icon">🎯</span>
      <div>
        <h2>特殊任务 · 弹幕试炼</h2>
        <div class="p-sub">像素弹幕生存 · 两次检定决定武器参数 · 活着撤离就能拿金币并回满状态</div>
      </div>
      <span class="ms-prep-weapon">${isKat ? '🌂' : '🐱'} ${weaponName}</span>
    </div>
    <div class="ms-steps-row">
      <div class="ms-steps">${steps}</div>
      <button class="btn small ms-abort" data-act="mission-abort">放弃任务并离开</button>
    </div>
    <div class="ms-brief">
      <div class="ms-brief-card">
        <h4>任务规则</h4>
        <ul class="ms-rule-list">
          <li><b>玩法彻底改变</b>：操控像素小人进入竞技场，在骷髅潮中生存。<b>总长 ${MISSION.DURATION} 秒</b>，第 ${MISSION.DURATION} 秒无论状态如何都会强制终止并结算。</li>
          <li><b>操作</b>：<code>WASD</code> 移动 · <code>空格</code> 翻滚（短暂无敌位移，冷却 1.25 秒）· <code>鼠标左键</code> 朝准星方向连续射击。</li>
          <li><b>敌人</b>：骷髅怪从四面八方涌来，出现频率与血量随时间升高；<b>接触伤害固定为 ${MISSION.CONTACT_DAMAGE}</b>，不会随时间提高。</li>
          <li><b>骷髅法师</b>：第 <b>${MISSION.MAGE_START} 秒</b>起开始出现，会保持距离并朝你发射魔法弹（伤害固定 ${MISSION.MAGE_BULLET_DAMAGE}），翻滚无敌帧同样可以躲开。</li>
          <li><b>收益</b>：每存活 2 秒 +1 金币，每击杀 2 只骷髅 +1 金币；坚持越久金币越多。</li>
          <li><b>通过任务</b>：随时点「完成并撤离」带金币离场，或坚持到 ${MISSION.DURATION} 秒自动结束，<b>生命恢复到进入节点前</b>；HP 归零则任务失败。</li>
        </ul>
      </div>
      <div class="ms-brief-card">
        <h4>武器：${weaponName}</h4>
        <p class="ms-brief-text">${weaponDesc}</p>
        <div class="ms-param-row">
          <div class="ms-param ${m.step === 'damage' ? 'current' : ''} ${m.damage != null ? 'done' : ''}">
            <span>子弹伤害</span><b>${m.damage != null ? m.damage : '？'}</b><small>伤害检定：1 + ⌈合计 / 3⌉</small>
          </div>
          <div class="ms-param ${m.step === 'count' ? 'current' : ''} ${m.shots != null ? 'done' : ''}">
            <span>每发子弹数</span><b>${m.shots != null ? m.shots : '？'}</b><small>弹数检定：1 + ⌊合计 / 6⌋（≤5）</small>
          </div>
        </div>
      </div>
    </div>
    ${checkHtml}
  </div>`;
}

/* ---------- 像素弹幕小游戏 ---------- */

let MG = null;   // 运行时状态（不进入存档）

const MISSION_SPRITES = {
  hero: {
    pal: { H: '#f3c29c', h: '#dba57e', E: '#f38fa8', S: '#ffe6d4', s: '#f0c0ac', G: '#2f9a82', W: '#ffffff', C: '#8160ab', c: '#5f4384', Y: '#ffd166', B: '#4b3850' },
    rows: [
      '..HH......HH..',
      '.HEEH....HEEH.',
      '.HHHHHHHHHHHH.',
      '.HHHHSSSSHHHH.',
      '.HHSSSSSSSSHH.',
      '.HSSGSSSSGSSH.',
      '.HSSGSSSSGSSH.',
      '.HSSSSssSSSSH.',
      '..HSSSSSSSSH..',
      '...HSSSSSSH...',
      '..CCCYYYYCCC..',
      '.CCCCYYWYYCCC.',
      '.CCcCCCCCCcCC.',
      '.CCcBBBBBBcCC.',
      '..CCcCCCCcCC..',
      '..BB......BB..',
    ],
  },
  katerina: {
    pal: { H: '#e2d3f4', h: '#baa3da', S: '#f8e7ee', s: '#d9a3b8', E: '#c23b53', C: '#4b2e5f', c: '#33203f', R: '#e05a7a', W: '#fbf5fa', G: '#e8c36a' },
    rows: [
      '...HHHHHHHH...',
      '..HHHHHHHHHH..',
      '.HHHHHHHHHHHH.',
      '.HHHHSSSSHHHH.',
      '.HHSSSSSSSSHH.',
      '.HSSESSSSESSH.',
      '.HSSESSSSESSH.',
      '.HSSSSssSSSSH.',
      '.hHSSSSSSSSHh.',
      '..hSSSSSSSSh..',
      '..CCCWWWWCCC..',
      '.CCCCWGGWCCCC.',
      '.CCcCCCCCCcCC.',
      '.CCcCCRRCCcCC.',
      '..CCcCCCCcCC..',
      '..cc......cc..',
    ],
  },
  skeleton: {
    pal: { B: '#f3eee2', b: '#c9c2b2', D: '#1a1426', R: '#ff3f5f' },
    rows: [
      '...BBBBB.....',
      '..BBBBBBB....',
      '..BBBBBBBBB..',
      '..BRBBBBBRB..',
      '..BBBBBBBBB..',
      '..BBDBDBDBB..',
      '...BBBBBBB...',
      '....BBBBB....',
      '..BBBBBBBBB..',
      'B.BbBBBBBbB.B',
      'B.BBBBBBBBB.B',
      'b..BBBBBBB..b',
      '...Bb...Bb...',
      '...BB...BB...',
      '..BB.....BB..',
    ],
  },
  skeleton_mage: {
    pal: {
      B: '#f3eee2', D: '#1a1426', P: '#7a5ad6', p: '#5236a0', L: '#b79bff',
      G: '#e9d3ff', S: '#be92ff', R: '#ff5fd2', W: '#ffffff',
    },
    rows: [
      '.....PPPP.....',
      '....PPPPPP....',
      '...PPPPPPPP...',
      '..PPDDDDDDPP..',
      '..PDRDDDDRDP..',
      '..PDDDDDDDDP..',
      '..PPBBBBBBPP..',
      '...PBDBDBBP...',
      '..PPPBBBBPPP..',
      '.PPPLPPPPPLPP.',
      'PPpPLPPPPPLPpP',
      'PpPPLPPPPPLPpP',
      '.pPPLLLLLLPPp.',
      '..PpPPPPPPpP..',
      '...pPPPPPPp...',
      '....pPPPPp....',
      '....PP..PP....',
    ],
  },
};

function missionSpawnInterval(t) { return Math.max(0.30, 1.15 * Math.exp(-t / 50)); }
function missionEnemyHp(t) { return 3 + Math.floor(t / 9); }
function missionEnemySpeed(t) { return 42 + Math.min(34, t * 0.28); }
function missionMageInterval(t) { return Math.max(MISSION.MAGE_SPAWN_MIN, MISSION.MAGE_SPAWN_BASE - (t - MISSION.MAGE_START) * 0.055); }
function missionMageFireInterval(t) { return Math.max(MISSION.MAGE_FIRE_MIN, MISSION.MAGE_FIRE_BASE - (t - MISSION.MAGE_START) * 0.015); }
function missionMageHp(t) { return Math.max(4, Math.round(missionEnemyHp(t) * 0.9)); }
function missionMageCap(t) { return Math.min(MISSION.MAGE_MAX, 2 + Math.floor((t - MISSION.MAGE_START) / 10)); }

function startMissionGame() {
  const m = G.mission;
  if (!m || m.stage !== 'prep' || m.step !== 'ready') return;
  m.stage = 'battle';
  m.elapsed = 0; m.kills = 0; m.gold = 0; m.result = null;
  G.screen = 'mission';
  render();               // 渲染完整任务界面（画布 + HUD）
  attachMissionGame();
}

function viewMission() {
  const m = G.mission, p = G.player;
  if (!m) return '';
  const isKat = G.race === 'katerina';
  const hpPct = clamp(Math.round(p.hp / p.maxHp * 100), 0, 100);
  return `<div class="mission" id="mission-root">
    <div class="ms-hud">
      <div class="ms-hud-left">
        ${portraitImg(p.img || 'hero', p.icon, 'ms-portrait', p.name)}
        <div class="ms-hud-id">
          <div class="ms-hud-name">${p.name}<small>${p.title}</small></div>
          <div class="ms-hp-row">
            <div class="ms-hp"><i id="ms-hp-fill" style="width:${hpPct}%"></i></div>
            <div class="ms-hp-num"><b id="ms-hp-text">${p.hp}</b><small>/${p.maxHp}</small></div>
          </div>
        </div>
      </div>
      <div class="ms-hud-center">
        <div class="ms-stat"><i>存活</i><b id="ms-time">00:00</b></div>
        <div class="ms-stat total"><i>总长</i><b id="ms-duration">01:00</b></div>
        <div class="ms-stat remain"><i>剩余</i><b id="ms-remain">01:00</b></div>
        <div class="ms-stat gold"><i>金币</i><b id="ms-gold">+0</b></div>
        <div class="ms-stat"><i>击杀</i><b id="ms-kills">0</b></div>
      </div>
      <div class="ms-hud-right">
        <button class="ms-extract" data-act="mission-extract">完成并撤离</button>
      </div>
    </div>
    <div class="ms-timeline"><i id="ms-timeline-fill" style="width:0%"></i><span id="ms-mage-flag">${MISSION.MAGE_START}s 后骷髅法师登场</span></div>
    <div class="ms-arena-wrap">
      <canvas id="mission-canvas" width="${MISSION.W}" height="${MISSION.H}"></canvas>
    </div>
    <div class="ms-bar">
      <span class="ms-chip weapon">${isKat ? '🌂' : '🐱'} ${isKat ? '阳伞连射' : '飞镖投掷'}</span>
      <span class="ms-chip">子弹伤害 <b>${m.damage}</b></span>
      <span class="ms-chip">每发 <b>${m.shots}</b> 发</span>
      <span class="ms-chip">翻滚 <b id="ms-roll-state">就绪</b></span>
      <span class="ms-hint">WASD 移动 · 空格翻滚 · 鼠标左键朝准星射击 · 第 ${MISSION.DURATION} 秒自动终止</span>
    </div>
  </div>`;
}

function makeMissionBg(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1c152a'); g.addColorStop(1, '#120d1c');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // 像素石砖
  const T = 48;
  for (let ty = 0; ty < H; ty += T) {
    for (let tx = 0; tx < W; tx += T) {
      const odd = ((tx / T) + (ty / T)) % 2 === 0;
      x.fillStyle = odd ? 'rgba(255,255,255,.026)' : 'rgba(0,0,0,.10)';
      x.fillRect(tx, ty, T, T);
      x.strokeStyle = 'rgba(255,255,255,.04)'; x.lineWidth = 1;
      x.strokeRect(tx + 0.5, ty + 0.5, T - 1, T - 1);
    }
  }
  // 中央法阵
  x.save(); x.translate(W / 2, H / 2);
  x.strokeStyle = 'rgba(255,126,182,.16)'; x.lineWidth = 2;
  x.beginPath(); x.arc(0, 0, 168, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(0, 0, 126, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = 'rgba(139,108,246,.15)';
  x.beginPath(); x.arc(0, 0, 72, 0, Math.PI * 2); x.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    x.save(); x.rotate(a); x.fillStyle = 'rgba(255,179,71,.20)';
    x.fillRect(136, -3, 16, 6); x.restore();
  }
  x.restore();
  // 四角烛光
  [[36, 36], [W - 36, 36], [36, H - 36], [W - 36, H - 36]].forEach(([cx, cy]) => {
    const rg = x.createRadialGradient(cx, cy, 2, cx, cy, 110);
    rg.addColorStop(0, 'rgba(255,190,110,.20)'); rg.addColorStop(1, 'rgba(255,190,110,0)');
    x.fillStyle = rg; x.fillRect(cx - 110, cy - 110, 220, 220);
    x.fillStyle = '#ffcf8a'; x.fillRect(cx - 3, cy - 6, 6, 10);
    x.fillStyle = '#fff3cf'; x.fillRect(cx - 1, cy - 4, 2, 5);
  });
  // 墙壁边框
  x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 4; x.strokeRect(6, 6, W - 12, H - 12);
  x.strokeStyle = 'rgba(255,126,182,.25)'; x.lineWidth = 1; x.strokeRect(10.5, 10.5, W - 21, H - 21);
  // 暗角
  const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(5,3,10,.72)');
  x.fillStyle = vg; x.fillRect(0, 0, W, H);
  return c;
}

function drawMissionSprite(ctx, spr, cx, cy, scale, flip, tint, alpha) {
  const rows = spr.rows, h = rows.length, w = rows[0].length;
  const ox = Math.round(cx - (w * scale) / 2), oy = Math.round(cy - (h * scale) / 2);
  if (alpha != null) ctx.globalAlpha = alpha;
  for (let r = 0; r < h; r++) {
    const row = rows[r];
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const col = tint || spr.pal[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      const x = flip ? ox + (w - 1 - c) * scale : ox + c * scale;
      ctx.fillRect(x, oy + r * scale, scale, scale);
    }
  }
  if (alpha != null) ctx.globalAlpha = 1;
}

function attachMissionGame() {
  const canvas = document.getElementById('mission-canvas');
  if (!canvas) return;
  const W = MISSION.W, H = MISSION.H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const g = G.mission, p = G.player;
  MG = {
    canvas, ctx, W, H, raf: 0, lastTs: 0, running: true, listeners: [],
    time: 0, spawnTimer: 0.7, mageTimer: 0, mageWarned: false, kills: 0, shake: 0, hurtFlash: 0,
    keys: {}, rollQueued: false,
    mouse: { x: W * 0.72, y: H * 0.5, down: false },
    player: {
      x: W / 2, y: H / 2, r: MISSION.PLAYER_RADIUS,
      facing: 0, flip: false, animT: 0, moving: false,
      roll: 0, rollCd: 0, rollDx: 1, rollDy: 0,
      invuln: 0, fireCd: 0, trail: [],
    },
    bullets: [], enemyBullets: [], enemies: [], particles: [], floats: [],
    bg: makeMissionBg(W, H),
  };
  const add = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); MG.listeners.push([target, type, fn, opts]); };

  const toLocal = e => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  };
  add(window, 'keydown', e => {
    if (!MG) return;
    const k = (e.key || '').toLowerCase();
    if (['w', 'a', 's', 'd', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    MG.keys[k] = true;
    if (k === ' ' && !e.repeat) MG.rollQueued = true;
  });
  add(window, 'keyup', e => { if (MG) MG.keys[(e.key || '').toLowerCase()] = false; });
  add(canvas, 'mousemove', e => { if (!MG) return; const q = toLocal(e); MG.mouse.x = q.x; MG.mouse.y = q.y; });
  add(canvas, 'mousedown', e => {
    if (!MG || e.button !== 0) return;
    const q = toLocal(e); MG.mouse.x = q.x; MG.mouse.y = q.y; MG.mouse.down = true;
    e.preventDefault();
  });
  add(window, 'mouseup', e => { if (MG && e.button === 0) MG.mouse.down = false; });
  add(canvas, 'contextmenu', e => e.preventDefault());
  add(window, 'blur', () => { if (MG) { MG.keys = {}; MG.mouse.down = false; } });

  MG.raf = requestAnimationFrame(missionFrame);
}

function stopMissionGame() {
  if (!MG) return;
  MG.running = false;
  if (MG.raf) cancelAnimationFrame(MG.raf);
  MG.listeners.forEach(([target, type, fn, opts]) => target.removeEventListener(type, fn, opts));
  MG = null;
}

function missionFrame(ts) {
  if (!MG || !MG.running) return;
  if (!MG.lastTs) MG.lastTs = ts;
  let dt = (ts - MG.lastTs) / 1000;
  MG.lastTs = ts;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(dt, 0.05);
  missionUpdate(dt);
  if (!MG || !MG.running) return;
  missionDraw();
  if (MG && MG.running) MG.raf = requestAnimationFrame(missionFrame);
}

function missionEdgePoint() {
  const W = MG.W, H = MG.H, side = randInt(0, 3), pad = 26;
  if (side === 0) return { x: randInt(pad, W - pad), y: -pad };
  if (side === 1) return { x: W + pad, y: randInt(pad, H - pad) };
  if (side === 2) return { x: randInt(pad, W - pad), y: H + pad };
  return { x: -pad, y: randInt(pad, H - pad) };
}

function missionSpawnEnemy(kind = 'skeleton') {
  const pos = missionEdgePoint();
  if (kind === 'mage') {
    const hp = missionMageHp(MG.time);
    MG.enemies.push({
      ...pos, kind: 'mage', hp, maxHp: hp,
      speed: missionEnemySpeed(MG.time) * (0.42 + Math.random() * 0.12),
      r: 13, flash: 0, anim: Math.random() * 8, flip: false, wob: Math.random() * Math.PI * 2,
      fireCd: 0.9 + Math.random() * 0.9, charge: 0,
    });
    return;
  }
  const hp = missionEnemyHp(MG.time);
  MG.enemies.push({
    ...pos, kind: 'skeleton', hp, maxHp: hp,
    speed: missionEnemySpeed(MG.time) * (0.85 + Math.random() * 0.3),
    r: 11, flash: 0, anim: Math.random() * 8, flip: false, wob: Math.random() * Math.PI * 2,
  });
}

/** 骷髅法师朝玩家当前位置发射一发魔法弹 */
function missionMageFire(e) {
  const pl = MG.player;
  const a = Math.atan2(pl.y - e.y, pl.x - e.x);
  const sx = e.x + Math.cos(a) * (e.r + 8), sy = e.y + Math.sin(a) * (e.r + 8);
  MG.enemyBullets.push({
    x: sx, y: sy, a,
    vx: Math.cos(a) * MISSION.MAGE_BULLET_SPEED,
    vy: Math.sin(a) * MISSION.MAGE_BULLET_SPEED,
    r: 6, dmg: MISSION.MAGE_BULLET_DAMAGE, life: MISSION.MAGE_BULLET_LIFE,
    spin: Math.random() * Math.PI * 2,
  });
  e.charge = 0.22;
  MG.particles.push({ x: sx, y: sy, vx: 0, vy: 0, life: 0.14, max: 0.14, color: '#c79bff', size: 5 });
}

function missionBurst(x, y, color, n, spd = 120) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * spd;
    MG.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.28 + Math.random() * 0.25, max: 0.5, color, size: Math.random() < 0.4 ? 4 : 3 });
  }
}

function missionFire() {
  const pl = MG.player, g = G.mission, W = MG.W, H = MG.H;
  const n = g.shots || 1, base = pl.facing;
  const spread = 0.13;
  for (let i = 0; i < n; i++) {
    const a = base + (i - (n - 1) / 2) * spread;
    const sx = pl.x + Math.cos(a) * (pl.r + 8), sy = pl.y + Math.sin(a) * (pl.r + 8);
    MG.bullets.push({
      x: sx, y: sy, vx: Math.cos(a) * MISSION.BULLET_SPEED, vy: Math.sin(a) * MISSION.BULLET_SPEED,
      a, dmg: g.damage || 1, life: MISSION.BULLET_LIFE, kind: G.race === 'katerina' ? 'orb' : 'dart',
    });
  }
  MG.particles.push({ x: pl.x + Math.cos(base) * 26, y: pl.y + Math.sin(base) * 26, vx: 0, vy: 0, life: 0.08, max: 0.08, color: '#ffe6b8', size: 5 });
}

function missionUpdate(dt) {
  if (!MG || !G.mission) return;
  const g = G.mission, p = G.player, pl = MG.player;
  const W = MG.W, H = MG.H;
  MG.time += dt;
  // —— 无论如何，第 60 秒无条件终止 ——（放在伤害判定之前，确保到时必定结算通过）
  if (MG.time >= MISSION.DURATION) {
    MG.time = MISSION.DURATION;
    g.elapsed = MG.time; g.kills = MG.kills; g.gold = missionGold(MG.time, MG.kills);
    finishMission(true, 'timeout');
    return;
  }
  g.elapsed = MG.time;
  g.kills = MG.kills;
  g.gold = missionGold(MG.time, MG.kills);

  // —— 移动输入 ——
  const k = MG.keys;
  let ix = (k['d'] || k['arrowright'] ? 1 : 0) - (k['a'] || k['arrowleft'] ? 1 : 0);
  let iy = (k['s'] || k['arrowdown'] ? 1 : 0) - (k['w'] || k['arrowup'] ? 1 : 0);
  const il = Math.hypot(ix, iy) || 1;
  ix /= il; iy /= il;
  pl.moving = !!(ix || iy);
  pl.animT += dt;

  // —— 瞄准 ——
  const mx = MG.mouse.x, my = MG.mouse.y;
  pl.facing = Math.atan2(my - pl.y, mx - pl.x);
  pl.flip = mx < pl.x;

  // —— 翻滚 ——
  if (pl.rollCd > 0) pl.rollCd = Math.max(0, pl.rollCd - dt);
  if (MG.rollQueued) {
    MG.rollQueued = false;
    if (pl.roll <= 0 && pl.rollCd <= 0) {
      pl.roll = MISSION.ROLL_TIME;
      pl.rollCd = MISSION.ROLL_COOLDOWN;
      if (pl.moving) { pl.rollDx = ix; pl.rollDy = iy; }
      else { pl.rollDx = Math.cos(pl.facing); pl.rollDy = Math.sin(pl.facing); }
      pl.invuln = Math.max(pl.invuln, MISSION.ROLL_TIME + 0.07);
      if (typeof Sound !== 'undefined' && Sound.sweep) Sound.sweep(520, 820, 0.12, 'triangle', 0.035);
      for (let i = 0; i < 6; i++) {
        MG.particles.push({ x: pl.x + randInt(-8, 8), y: pl.y + 10, vx: -pl.rollDx * 60 + randInt(-20, 20), vy: -pl.rollDy * 60 + randInt(-20, 20), life: 0.3, max: 0.3, color: '#ffb3d1', size: 3 });
      }
    }
  }
  if (pl.roll > 0) {
    pl.roll = Math.max(0, pl.roll - dt);
    pl.x += pl.rollDx * MISSION.ROLL_SPEED * dt;
    pl.y += pl.rollDy * MISSION.ROLL_SPEED * dt;
    pl.trail.push({ x: pl.x, y: pl.y, life: 0.18, max: 0.18 });
  } else {
    pl.x += ix * MISSION.PLAYER_SPEED * dt;
    pl.y += iy * MISSION.PLAYER_SPEED * dt;
  }
  pl.x = clamp(pl.x, pl.r + 12, W - pl.r - 12);
  pl.y = clamp(pl.y, pl.r + 12, H - pl.r - 12);
  pl.trail = pl.trail.filter(t => (t.life -= dt) > 0);
  if (pl.invuln > 0) pl.invuln = Math.max(0, pl.invuln - dt);

  // —— 射击 ——
  if (pl.fireCd > 0) pl.fireCd = Math.max(0, pl.fireCd - dt);
  if (MG.mouse.down && pl.roll <= 0 && pl.fireCd <= 0) {
    pl.fireCd = MISSION.FIRE_INTERVAL;
    missionFire();
  }

  // —— 刷怪：频率递增、批量递增 ——
  MG.spawnTimer -= dt;
  if (MG.spawnTimer <= 0) {
    MG.spawnTimer = missionSpawnInterval(MG.time) * (0.82 + Math.random() * 0.36);
    const batch = Math.min(3, 1 + Math.floor(MG.time / 45));
    for (let i = 0; i < batch && MG.enemies.length < MISSION.MAX_ENEMIES; i++) missionSpawnEnemy();
  }

  // —— 第 5 秒起：骷髅法师登场 ——
  if (MG.time >= MISSION.MAGE_START) {
    if (!MG.mageWarned) {
      MG.mageWarned = true;
      mMissionFloat(pl.x, pl.y - 42, '⚡ 骷髅法师出现！', '#d7b4ff');
      log('⚡ 特殊任务：骷髅法师开始出现，小心魔法弹！', 'warn');
    }
    MG.mageTimer -= dt;
    if (MG.mageTimer <= 0) {
      const mages = MG.enemies.filter(e => e.kind === 'mage').length;
      if (mages < missionMageCap(MG.time) && MG.enemies.length < MISSION.MAX_ENEMIES) {
        missionSpawnEnemy('mage');
        MG.mageTimer = missionMageInterval(MG.time) * (0.82 + Math.random() * 0.36);
      } else {
        MG.mageTimer = 0.8;
      }
    }
  }

  // —— 子弹 ——
  const bullets = [];
  for (const b of MG.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life > 0 && b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30) bullets.push(b);
    else { /* 出界 */ }
  }
  MG.bullets = bullets;

  // —— 敌人追击 / 法师走位 + 轻量分离 ——
  const enemies = MG.enemies;
  for (const e of enemies) {
    if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
    if (e.charge > 0) e.charge = Math.max(0, e.charge - dt);
    const dx = pl.x - e.x, dy = pl.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.flip = dx < 0;
    e.anim += dt;
    if (e.kind === 'mage') {
      // 法师保持中距离：太近后退、太远靠近、合适距离绕行
      let move = 0;
      if (d < 210) move = -0.85;
      else if (d > 330) move = 0.9;
      e.x += (dx / d) * e.speed * move * dt + Math.cos(e.anim * 1.5 + e.wob) * 16 * dt;
      e.y += (dy / d) * e.speed * move * dt + Math.sin(e.anim * 1.5 + e.wob) * 16 * dt;
      e.x = clamp(e.x, 18, W - 18);
      e.y = clamp(e.y, 18, H - 18);
      e.fireCd -= dt;
      if (e.fireCd <= 0 && d < 560) {
        missionMageFire(e);
        e.fireCd = missionMageFireInterval(MG.time) * (0.85 + Math.random() * 0.3);
      }
    } else {
      e.x += (dx / d) * e.speed * dt + Math.cos(e.anim * 2 + e.wob) * 4 * dt;
      e.y += (dy / d) * e.speed * dt + Math.sin(e.anim * 2 + e.wob) * 4 * dt;
    }
  }
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = (a.r + b.r) * 1.3;
      if (d2 > 0.001 && d2 < min * min) {
        const d = Math.sqrt(d2), push = (min - d) * 0.5;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  // —— 子弹命中敌人 ——
  let kills = 0;
  for (const b of MG.bullets) {
    if (b.dead) continue;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - b.x, dy = e.y - b.y;
      if (dx * dx + dy * dy <= (e.r + 5) * (e.r + 5)) {
        e.hp -= b.dmg; e.flash = 0.12; b.dead = true;
        MG.particles.push({ x: b.x, y: b.y, vx: -b.vx * 0.08, vy: -b.vy * 0.08, life: 0.16, max: 0.16, color: '#fff3d6', size: 4 });
        if (e.hp <= 0) {
          kills++;
          const isMage = e.kind === 'mage';
          missionBurst(e.x, e.y, isMage ? '#c79bff' : '#e9e2d2', isMage ? 11 : 7, isMage ? 145 : 110);
          mMissionFloat(e.x, e.y - 20, isMage ? '法师 +1' : '+1', isMage ? '#d7b4ff' : '#ffd166');
        }
        break;
      }
    }
  }
  MG.bullets = MG.bullets.filter(b => !b.dead && b.life > 0);
  if (kills) {
    MG.kills += kills;
    const dead = enemies.filter(e => e.hp <= 0).length;
    if (dead) MG.enemies = enemies.filter(e => e.hp > 0);
  }

  // —— 法师魔法弹：飞行、命中玩家 ——
  const mb = [];
  for (const b of MG.enemyBullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; b.spin += dt * 6;
    if (b.life <= 0 || b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) continue;
    const dx = pl.x - b.x, dy = pl.y - b.y, rr = b.r + pl.r - 2;
    if (dx * dx + dy * dy <= rr * rr) {
      if (pl.invuln <= 0) {
        missionBurst(b.x, b.y, '#d7b4ff', 8, 130);
        missionHitPlayer(b.dmg, '骷髅法师的魔法');
        if (G.player.hp <= 0 || !MG) { finishMission(false); return; }
      }
      continue;
    }
    mb.push(b);
  }
  MG.enemyBullets = mb;

  // —— 敌人接触玩家（固定伤害，不随时间提高） ——
  for (const e of MG.enemies) {
    const dx = pl.x - e.x, dy = pl.y - e.y;
    const rr = e.r + pl.r - 2;
    if (dx * dx + dy * dy <= rr * rr) {
      if (pl.invuln <= 0) {
        missionHitPlayer(MISSION.CONTACT_DAMAGE, e.kind === 'mage' ? '骷髅法师' : '骷髅怪');
        if (G.player.hp <= 0 || !MG) { finishMission(false); return; }
        // 受击后把贴身的骷髅推开一点
        const d = Math.hypot(dx, dy) || 1;
        e.x -= (dx / d) * 26; e.y -= (dy / d) * 26;
      }
    }
  }

  // —— 粒子与飘字 ——
  for (const pt of MG.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.94; pt.vy *= 0.94; pt.life -= dt; }
  MG.particles = MG.particles.filter(pt => pt.life > 0);
  for (const f of MG.floats) { f.y -= 26 * dt; f.life -= dt; }
  MG.floats = MG.floats.filter(f => f.life > 0);

  if (MG.shake > 0) MG.shake = Math.max(0, MG.shake - dt * 38);
  if (MG.hurtFlash > 0) MG.hurtFlash = Math.max(0, MG.hurtFlash - dt);

  updateMissionHud();
}

/** 统一的受击处理：设置无敌帧、红闪、震屏与真实扣血 */
function missionHitPlayer(dmg, source) {
  MG.player.invuln = MISSION.HURT_INVULN;
  MG.hurtFlash = 0.38;
  MG.shake = 9;
  if (typeof Sound !== 'undefined' && Sound.hit) Sound.hit();
  damagePlayer(dmg, source);
}

function mMissionFloat(x, y, text, color) {
  MG.floats.push({ x, y, text, color: color || '#fff', life: 0.7, max: 0.7 });
}

function missionClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function updateMissionHud() {
  if (!MG || !G.mission) return;
  const p = G.player;
  const remain = Math.max(0, MISSION.DURATION - MG.time);
  setMissionText('ms-time', missionClock(MG.time));
  setMissionText('ms-duration', missionClock(MISSION.DURATION));
  setMissionText('ms-remain', missionClock(Math.ceil(remain)));
  setMissionText('ms-gold', `+${missionGold(MG.time, MG.kills)}`);
  setMissionText('ms-kills', String(MG.kills));
  setMissionText('ms-hp-text', String(p.hp));
  const fill = document.getElementById('ms-hp-fill');
  if (fill) fill.style.width = `${Math.max(0, Math.min(100, p.hp / p.maxHp * 100))}%`;
  setMissionText('ms-roll-state', MG.player.roll > 0 ? '翻滚中' : MG.player.rollCd > 0 ? `冷却 ${MG.player.rollCd.toFixed(1)}s` : '就绪');
  const bar = document.getElementById('ms-timeline-fill');
  if (bar) bar.style.width = `${Math.min(100, MG.time / MISSION.DURATION * 100).toFixed(2)}%`;
  const root = document.getElementById('mission-root');
  if (root) root.classList.toggle('ms-urgent', remain <= 10);
  const flag = document.getElementById('ms-mage-flag');
  if (flag) flag.textContent = MG.time < MISSION.MAGE_START
    ? `${Math.ceil(MISSION.MAGE_START - MG.time)}s 后骷髅法师登场`
    : `⚡ 骷髅法师已登场 · 第 ${MISSION.DURATION} 秒自动终止`;
}

function setMissionText(id, text) {
  const el = document.getElementById(id);
  if (el && el.textContent !== text) el.textContent = text;
}

function missionDraw() {
  if (!MG) return;
  const ctx = MG.ctx, W = MG.W, H = MG.H, pl = MG.player;
  const g = G.mission;
  ctx.save();
  if (MG.shake > 0) ctx.translate((Math.random() - 0.5) * MG.shake, (Math.random() - 0.5) * MG.shake);
  ctx.drawImage(MG.bg, 0, 0);

  // 翻滚残影
  for (const t of pl.trail) {
    const a = (t.life / t.max) * 0.35;
    ctx.globalAlpha = a;
    ctx.fillStyle = G.race === 'katerina' ? '#c79be6' : '#ffb3c7';
    ctx.fillRect(Math.round(t.x - 12), Math.round(t.y - 16), 24, 32);
    ctx.globalAlpha = 1;
  }

  // 敌人
  for (const e of MG.enemies) {
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 18, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    const isMage = e.kind === 'mage';
    if (isMage) {
      // 法师施法前摇光环
      const pulse = 0.25 + Math.sin(e.anim * 5) * 0.08 + (e.charge > 0 ? 0.35 : 0);
      ctx.fillStyle = `rgba(186,132,255,${pulse.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(e.x, e.y - 4, 20, 0, Math.PI * 2); ctx.fill();
    }
    const bob = Math.round(Math.sin(e.anim * 6 + e.wob) * 1.5) + (isMage ? -3 : 0);
    drawMissionSprite(ctx, isMage ? MISSION_SPRITES.skeleton_mage : MISSION_SPRITES.skeleton,
      e.x, e.y + bob, 3, e.flip, e.flash > 0 ? '#ffffff' : null);
    // 血条（受伤后显示）
    if (e.hp < e.maxHp) {
      const w = isMage ? 30 : 26, h = 4, x = Math.round(e.x - w / 2), y = Math.round(e.y - (isMage ? 36 : 30));
      ctx.fillStyle = 'rgba(10,7,18,.8)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = '#ff5f7a'; ctx.fillRect(x, y, Math.max(1, Math.round(w * e.hp / e.maxHp)), h);
    }
  }

  // 玩家
  {
    const blink = pl.invuln > 0 && pl.roll <= 0 && Math.floor(MG.time * 18) % 2 === 0;
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 20, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    if (!blink) {
      const bob = pl.moving ? Math.round(Math.sin(pl.animT * 12) * 1.2) : 0;
      drawMissionSprite(ctx, MISSION_SPRITES[G.race === 'katerina' ? 'katerina' : 'hero'], pl.x, pl.y + bob, 3, pl.flip);
    }
    // 翻滚冷却环
    if (pl.rollCd > 0) {
      const ratio = pl.rollCd / MISSION.ROLL_COOLDOWN;
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pl.x, pl.y, 24, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,209,102,.75)';
      ctx.beginPath(); ctx.arc(pl.x, pl.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - ratio)); ctx.stroke();
    }
  }

  // 子弹
  for (const b of MG.bullets) {
    if (b.kind === 'orb') {
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#ff8fc0';
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#ffb3d9';
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff4fb'; ctx.fillRect(-1.5, -1.5, 3, 3);
      ctx.restore();
    } else {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
      ctx.fillStyle = '#ffe7ae'; ctx.fillRect(-8, -1.5, 10, 3);
      ctx.fillStyle = '#ff9db8'; ctx.fillRect(2, -2, 5, 4);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(4, -1, 2, 2);
      ctx.restore();
    }
  }

  // 法师魔法弹（紫色旋转符文弹）
  for (const b of MG.enemyBullets) {
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.globalAlpha = 0.32; ctx.fillStyle = '#a35bff';
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = '#c79bff';
    ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(b.spin);
    ctx.strokeStyle = '#ffb3f0'; ctx.lineWidth = 1.5;
    ctx.strokeRect(-4, -4, 8, 8);
    ctx.fillStyle = '#fff4ff'; ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }

  // 粒子
  for (const pt of MG.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  // 飘字
  ctx.textAlign = 'center'; ctx.font = 'bold 16px Georgia, serif';
  for (const f of MG.floats) {
    ctx.globalAlpha = Math.max(0, f.life / f.max);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  // 准星
  {
    const mx = MG.mouse.x, my = MG.mouse.y;
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx - 10, my); ctx.lineTo(mx - 4, my);
    ctx.moveTo(mx + 4, my); ctx.lineTo(mx + 10, my);
    ctx.moveTo(mx, my - 10); ctx.lineTo(mx, my - 4);
    ctx.moveTo(mx, my + 4); ctx.lineTo(mx, my + 10);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,126,182,.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx, my, 12, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  // 受击红闪
  if (MG.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,60,95,${(MG.hurtFlash * 0.9).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

/** 结束任务：success=true 撤离/到达总时长（通过任务，回血并结算金币）；false 阵亡失败 */
function finishMission(success, reason) {
  const m = G.mission;
  if (!m || m.stage !== 'battle') return;
  const elapsed = MG ? MG.time : m.elapsed;
  const kills = MG ? MG.kills : m.kills;
  const gold = missionGold(elapsed, kills);
  stopMissionGame();
  m.stage = 'done';
  m.elapsed = elapsed; m.kills = kills; m.gold = gold;
  if (!success) {
    m.result = { success: false, elapsed, kills, gold, reason: reason || 'dead' };
    log('💀 特殊任务失败：倒在了骷髅潮中……', 'bad');
    lose();
    if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, 0);
    return;
  }
  G.player.gold += gold;
  G.player.hp = m.preHp;              // 通过任务：生命恢复到进入节点前
  m.result = { success: true, elapsed, kills, gold, preHp: m.preHp, reason: reason || 'extract' };
  log(`🎯 特殊任务完成：${reason === 'timeout' ? `坚持满 ${MISSION.DURATION} 秒` : `存活 ${Math.floor(elapsed)} 秒`}，击杀 ${kills} 只骷髅，获得 ${gold} 金币；生命恢复至 ${m.preHp}。`, 'good');
  G.screen = 'mission-result';
  render();
  if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, 0);
}

function viewMissionResult() {
  const m = G.mission, r = m && m.result;
  if (!r) return '';
  const total = Math.floor(r.elapsed);
  const mm = Math.floor(total / 60), ss = String(total % 60).padStart(2, '0');
  const isKat = G.race === 'katerina';
  const isTimeout = r.reason === 'timeout';
  return `<div class="panel ms-result">
    <div class="ms-result-hero">
      <span class="ms-result-icon">🎯</span>
      <h2>特殊任务 · 完成</h2>
      <div class="p-sub">${isKat ? '卡特琳娜' : '猫娘'}${isTimeout ? `坚持到总时长 ${MISSION.DURATION} 秒，任务自动终止` : '从骷髅潮中安全撤离'}</div>
    </div>
    <div class="stats-grid ms-result-grid">
      <div class="stat-box"><b>${mm}:${ss}${isTimeout ? `<small> / ${missionClock(MISSION.DURATION)}</small>` : ''}</b><span>存活时间${isTimeout ? '（总长）' : ''}</span></div>
      <div class="stat-box"><b>${r.kills}</b><span>击杀骷髅</span></div>
      <div class="stat-box"><b>🪙 +${r.gold}</b><span>获得金币</span></div>
      <div class="stat-box"><b>${r.preHp}</b><span>生命恢复至（进入前）</span></div>
    </div>
    <p class="ms-result-note">${isTimeout ? `已到达任务总长 <b>${MISSION.DURATION} 秒</b>，竞技场强制关闭并按当前收益结算。` : ''}每存活 2 秒 +1 金币、每 2 只骷髅 +1 金币 —— 共获得 <b>${r.gold}</b> 金币。通过任务：生命值已恢复到进入节点前的 <b>${r.preHp}</b> 点。</p>
    <div class="actions"><button class="btn primary big" data-act="leave">继续前进</button></div>
  </div>`;
}
