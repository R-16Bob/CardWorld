/* ===== 9. UI 渲染 ===== */
/* ============ 9. UI 渲染 ============ */

function cardFormula(c) {
  if (c.kind === 'mod') return `+${c.bonus}`;
  if (c.kind === 'heal') return `${c.bonus || 0}+${c.dice}`;
  const s = [];
  if (c.dice) s.push(c.dice);
  if (c.bonus) s.push(`+${c.bonus}`);
  return s.join(' ') || '—';
}

/** 卡面：名称 / 骰子公式 / 剩余次数 / 类型标签 */
function viewCard(c, o = {}) {
  let foot;
  if (c.type === 'consumable') foot = `<span class="uses">剩余 ${c.uses}/${c.maxUses}</span>`;
  else if (c.type === 'skill') foot = `<span class="uses ${c.cdLeft > 0 ? 'cooling' : ''}">${c.cdLeft > 0 ? `冷却剩 ${c.cdLeft} 回合` : `冷却 ${c.cd} 回合`}</span>`;
  else if (c.type === 'equip') foot = `<span class="uses ${o.equipped ? 'eq-on' : ''}">${o.equipState ? (o.equipped ? '已装备' : '未装备') : '永久'}</span>`;
  else foot = `<span class="uses">无限</span>`;
  const attrs = [];
  if (o.action) attrs.push(`data-act="${o.action}"`);
  if (o.uid) attrs.push(`data-uid="${o.uid}"`);
  if (o.id) attrs.push(`data-id="${o.id}"`);
  if (o.idx != null) attrs.push(`data-idx="${o.idx}"`);
  const cls = ['card', `type-${c.type}`, `kind-${c.kind}`, o.selected ? 'selected' : '', o.disabled ? 'disabled' : '', o.small ? 'small' : '', o.equipped ? 'equipped' : ''].filter(Boolean).join(' ');
  const tip = [c.desc || '', o.reason || ''].filter(Boolean).join(' / ');
  return `<div class="${cls}" ${attrs.join(' ')} title="${tip}">
    <div class="card-top"><span class="tag">${TYPE_LABEL[c.type] || '卡牌'}</span>${c.exclusive ? '<span class="ktag ex">专属</span>' : ''}${KIND_LABEL[c.kind] ? `<span class="ktag">${KIND_LABEL[c.kind]}</span>` : ''}${c.attr && attrInfo(c.attr) ? `<span class="attr${c.attr === ATTR_ALL ? ' all' : ''}" title="${c.kind === 'mod' ? '修正卡：视为全部属性，可配合任意属性检定' : c.kind === 'heal' ? '治疗卡：体质属性（幅度检定，不加属性加值）' : '检定使用的属性'}">${attrInfo(c.attr).name}</span>` : ''}</div>
    <div class="card-art">${c.icon || '🃏'}</div>
    <div class="card-name">${c.name}</div>
    <div class="card-formula">${cardFormula(c)}</div>
    <div class="card-desc">${c.desc || ''}</div>
    <div class="card-foot">${foot}${o.price != null ? `<span class="price">🪙${o.price}</span>` : ''}</div>
  </div>`;
}

/** 手牌区：整个牌组 + 基础动作 */
function viewHand({ ctx, sel = [], action = 'card', showBasic = false }) {
  const order = { basic: 0, equip: 1, skill: 2, consumable: 3 };
  // 只有已装备的装备会进入手牌；全部技能与消耗品都会出现
  const deck = G.player.deck.filter(c => c.type !== 'equip' || c.equipped)
    .slice().sort((a, b) => (order[a.type] - order[b.type]) || a.name.localeCompare(b.name, 'zh'));
  let html = '';
  if (showBasic) {
    const b = basicCard();
    const v = canSelect(b, ctx);
    html += viewCard(b, { action, uid: b.uid, selected: sel.includes(b.uid), disabled: !v.ok, reason: v.reason });
  }
  html += deck.map(c => {
    const v = canSelect(c, ctx);
    return viewCard(c, { action, uid: c.uid, selected: sel.includes(c.uid), disabled: !v.ok, reason: v.reason,
      equipState: c.type === 'equip', equipped: c.type === 'equip' && c.equipped });
  }).join('');
  return html;
}

/** 已选卡槽（检定区顶部）：点击取消选中，也可拖回手牌 */
/** 合计骰子公式 + 期望 + 命中率；removable=true 时，点骰子/修正卡芯片取消对应卡牌 */
function viewFormula(roll, removable = false) {
  if (!roll) return `<div class="hint">点选卡牌组合检定：最多 3 张攻击/技能卡 + 1 张修正卡；治疗卡单独使用。选中魅力卡会自动切换到 💗 魅惑通道（对抗意志 DC）。</div>`;
  const chips = [];
  const groups = [];
  for (const d of roll.dice) {
    const g = groups.find(x => x.label === d.label && x.sides === d.sides);
    if (g) g.count++; else groups.push({ label: d.label, sides: d.sides, count: 1, uid: d.uid || null });
  }
  for (const g of groups) {
    const rmv = removable && g.uid ? `rmv" data-act="card" data-uid="${g.uid}" title="点击取消这张卡` : '';
    chips.push(`<span class="fchip die ${rmv}">🎲 ${g.count}d${g.sides}<small>${g.label}</small></span>`);
  }
  for (const c of (roll.cards || [])) if (c.kind === 'mod') {
    const rmv = removable ? `rmv" data-act="card" data-uid="${c.uid}" title="点击取消这张卡` : '';
    chips.push(`<span class="fchip mod ${rmv}">${c.icon || '🍀'} ${c.bonus}<small>${c.name}</small></span>`);
  }
  // 注：「取最高」只作用于伤害阶段，检定时魅力骰正常计值，这里不显示该芯片
  if (roll.attrKey) chips.push(`<span class="fchip attr">${ATTRS[roll.attrKey].icon} ${ATTRS[roll.attrKey].name} ${roll.attrBonus}<small>属性加值</small></span>`);
  for (const m of (roll.mods || [])) chips.push(`<span class="fchip mod">${m.value > 0 ? '+' : ''}${m.value}<small>${m.label}</small></span>`);
  const stats = [`合计期望 <b>${roll.expect.toFixed(1)}</b>`];
  if (roll.dc != null) {
    stats.push(`<span title="含满点加值：每颗满点骰让合计 +1">命中率 <b>${Math.round(roll.hitProb * 100)}%</b></span>`);
    stats.push(`<span title="命中且至少一颗骰子满点">暴击率 <b>${Math.round(roll.critHitProb * 100)}%</b></span>`);
  } else {
    stats.push(`<span title="任一骰子掷出满点">满点率 <b>${Math.round(roll.critProb * 100)}%</b></span>`);
  }
  stats.push(`<span${roll.charmMax ? ' title="魅力骰只取最高一颗，其他属性骰照常相加"' : ''}>效果期望 <b>${roll.amountExpect.toFixed(1)}</b>${roll.charmMax ? '（取高）' : ''}</span>`);
  return `<div class="formula">${chips.join('<span class="plus">＋</span>') || '<span class="hint">（无骰子、无加值）</span>'}</div>
    <div class="formula-stats">${stats.map(s => `<span>${s}</span>`).join('')}</div>`;
}

/** 骰子托盘 */
function viewTray(roll, trayId = 'main') {
  if (!roll) return `<div class="tray empty" id="tray-${trayId}">尚未掷骰</div>`;
  const dice = roll.dice.map((d, i) => {
    const val = roll.results ? roll.results[i] : '?';
    const landed = roll.results ? 'landed' : 'rolling';
    const crit = roll.results && roll.results[i] === d.sides ? 'crit' : '';
    return `<div class="die-wrap"><div class="die s${d.sides} ${landed} ${crit}"><span class="face">${val}</span></div><span class="die-label">${d.label} d${d.sides}</span></div>`;
  }).join('');
  return `<div class="tray" id="tray-${trayId}">${dice || '<span class="hint">（这次检定没有骰子）</span>'}</div>`;
}

/** 掷骰结果：每颗骰子、合计、与 DC 对比、成功/失败反馈 */
function viewVerdict(roll) {
  if (!roll || !roll.res) return '';
  const r = roll.res, v = roll.verdict;
  const parts = roll.dice.map((d, i) => `<span class="dres ${roll.results[i] === d.sides ? 'crit' : ''}">${d.label} ${d.sides}面骰 <b>${roll.results[i]}</b>${roll.results[i] === d.sides ? ' ✨满点' : ''}</span>`);
  let sum = `骰子合计 <b>${r.diceSum}</b>`;
  if (roll.attrKey) sum += ` ＋ ${ATTRS[roll.attrKey].name} ${roll.attrBonus}`;
  if (roll.checkFlat) sum += ` ＋ 加值 ${roll.checkFlat}`;
  if (roll.dc != null && r.critBonus) sum += ` ＋ 满点 ${r.critBonus}`;
  sum += ` ＝ <b class="big">${r.total}</b>`;
  if (roll.dc != null) sum += `<span class="vs">vs DC ${roll.dc}</span>`;
  let bar = '';
  if (roll.dc != null) {
    const max = Math.max(roll.dc * 1.4, r.total * 1.15, 1);
    const pct = Math.min(100, r.total / max * 100);
    const dcp = Math.min(100, roll.dc / max * 100);
    bar = `<div class="dcbar"><div class="fill ${r.total >= roll.dc ? 'ok' : 'ng'}" style="width:${pct}%"></div>
      <div class="mark" style="left:${dcp}%"><span>DC ${roll.dc}</span></div></div>`;
  }
  const verdict = v ? `<div class="verdict ${v.ok ? 'success' : 'fail'} ${v.crit ? 'crit' : ''}">${v.crit ? '✨ ' : ''}${v.title}<small>${v.detail || ''}</small></div>` : '';
  return `<div class="result"><div class="dres-row">${parts.join('')}</div><div class="sum">${sum}</div>${bar}${verdict}</div>`;
}

/* —— 角色立绘 —— */
/** 立绘图片：加载失败（或缺失）时自动回退到 emoji */
function portraitImg(imgKey, fallback, cls = '', alt = '') {
  if (!imgKey) return `<span class="portrait ${cls}"><span class="portrait-fallback">${fallback}</span></span>`;
  return `<span class="portrait ${cls}"><span class="portrait-fallback">${fallback}</span><img src="assets/portraits/${imgKey}.webp" alt="${alt}" onerror="this.remove()"></span>`;
}

/* —— 顶栏 —— */
function viewHeader() {
  const p = G.player;
  const pct = clamp(Math.round(p.hp / p.maxHp * 100), 0, 100);
  const attrs = ATTR_ORDER.map(k => `<span class="attr-chip" title="${ATTRS[k].name}">${ATTRS[k].icon}${ATTRS[k].name} <b>${p.attrs[k]}</b></span>`).join('');
  const passives = p.passives.map(ps => `<span class="pill passive ${ps.cdLeft > 0 ? 'cd' : ''}" title="${ps.desc}">${ps.icon} ${ps.name}：${ps.cdLeft > 0 ? `冷却 ${ps.cdLeft}` : '就绪'}</span>`).join('');
  return `<header class="topbar">
    <div class="hero">
      ${portraitImg(p.img || 'hero', p.icon, 'portrait-avatar', p.name)}
      <div>
        <div class="hero-name">${p.name}<span class="sub">${p.title}</span></div>
        <div class="hpbar"><i style="width:${pct}%"></i><span>HP ${p.hp}/${p.maxHp}</span></div>
      </div>
    </div>
    <div>${attrs}</div>
    <div class="res">
      ${passives}
      ${p.ward > 0 ? `<span class="pill ward-pill" title="护身结界：下一次受到的伤害减少 ${p.ward} 点">🛡️ 结界 -${p.ward}</span>` : ''}
      ${p.sharpen > 0 ? `<span class="pill ward-pill" title="下一场战斗首回合命中检定 +${p.sharpen}">⚔️ 磨刃 +${p.sharpen}</span>` : ''}
      <span class="pill">🪙 ${p.gold}</span>
      <span class="pill">🃏 ${deckSize()} 张</span>
      <span class="pill equip-pill" title="同时最多装备 ${EQUIP_SLOTS} 件；只有已装备的装备会进入检定与战斗手牌（可在卡组页调整）">🛡 装备 ${equippedCount()}/${EQUIP_SLOTS}</span>
      <span class="pill">🗺 第 ${G.pos.layer}/${MAP_LAYERS} 层</span>
      <button class="btn small" data-act="deck">卡组</button>
      <button class="btn small" data-act="codex">图鉴</button>
      <button class="btn small" data-act="rules">规则</button>
      <button class="btn small" data-act="toggle-sound" title="开关掷骰与战斗音效">${Sound.enabled ? '🔊 音效' : '🔇 静音'}</button>
      <button class="btn small" data-act="tut-open">🎓 教程</button>
    </div>
  </header>`;
}

function viewLog() {
  return `<aside class="log"><h4>📜 战报</h4><div class="log-list" id="log-list">
    ${G.log.map(l => `<div class="log-item ${l.cls}">${l.text}</div>`).join('')}</div></aside>`;
}

/* —— 标题页：左侧双立绘竖条 + 右侧信息面板 —— */
/** 首页选中角色的详情（切换角色时局部刷新，保留竖条过渡动画） */
function viewHomeChar(race, key) {
  const idx = Math.max(0, RACE_ORDER.indexOf(key));
  const stats = [['HP', race.hp]].concat(
    Object.entries(race.attrs || {}).filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).map(([k, v]) => [ATTRS[k].name, v])
  );
  const chips = stats.map(([k, v]) => `<span class="home-stat"><i>${k}</i><b>${v}</b></span>`).join('');
  return `<div class="home-char-head">
      <span class="home-char-num">${String(idx + 1).padStart(2, '0')} / ${String(RACE_ORDER.length).padStart(2, '0')}</span>
      <div class="home-char-name">${race.name}<small>${race.title}</small></div>
    </div>
    <div class="home-stats">${chips}</div>
    <p class="home-desc">${race.desc || ''}</p>`;
}

function viewTitle() {
  const raceKey = (G && RACES[G.race]) ? G.race : 'catgirl';
  const race = RACES[raceKey];
  const bars = RACE_ORDER.map((k, i) => {
    const r = RACES[k];
    const active = k === raceKey;
    return `<button class="home-bar ${active ? 'active' : ''}" data-act="pick-race" data-race="${k}" aria-pressed="${active}" aria-label="选择角色：${r.name}">
      ${portraitImg(r.img || 'hero', r.icon, 'portrait-home', r.name)}
      <span class="home-bar-veil" aria-hidden="true"></span>
      <span class="home-bar-top">
        <span class="home-bar-idx">${String(i + 1).padStart(2, '0')}</span>
        <span class="home-bar-tag"><span class="tag-off">选择</span><span class="tag-on">已选择</span></span>
      </span>
      <span class="home-bar-meta">
        <span class="home-bar-name">${r.name}</span>
        <span class="home-bar-title">${r.title}</span>
        <span class="home-bar-blurb">${r.blurb}</span>
      </span>
    </button>`;
  }).join('');
  return `<div class="home" data-race="${raceKey}">
    <div class="home-bars" role="group" aria-label="选择角色">${bars}</div>
    <section class="home-panel">
      <header class="home-top">
        <span class="home-brand"><i></i>骰卡物语<small>DICE &amp; CARD</small></span>
        <span class="home-vol">PROTOTYPE · 异种族奇幻</span>
      </header>
      <div class="home-main">
        <p class="home-eyebrow">ROGUELIKE CARD BUILDER · DICE CHECK RPG</p>
        <h1 class="home-title">骰卡物语</h1>
        <p class="home-lore">在剑与魔法的异种族百合世界里，<br>一切道具皆卡牌，一切随机皆骰子。</p>
        <div class="home-rule"></div>
        <div class="home-char" id="home-char">${viewHomeChar(race, raceKey)}</div>
        <div class="home-actions">
          <button class="home-cta" data-act="start">开始冒险<span class="arrow">→</span></button>
          <div class="home-links">
            <button class="home-link" data-act="tut-open">交互式教程</button>
            <button class="home-link" data-act="codex">图鉴</button>
            <button class="home-link" data-act="rules">规则速查</button>
          </div>
        </div>
      </div>
      <footer class="home-foot">
        <span>骰卡物语 · 可玩原型</span>
        <span>点击左侧立绘切换角色</span>
      </footer>
    </section>
  </div>`;
}

/** 切换首页角色：只更新 class 与右侧详情，让左侧竖条保留平滑过渡 */
function pickRace(key) {
  if (!RACES[key] || !G) return;
  if (G.race === key) return;
  if (typeof Sound !== 'undefined' && Sound.click) Sound.click();
  G.race = key;
  const home = document.querySelector('.home');
  if (!home) { render(); return; }
  home.dataset.race = key;
  home.querySelectorAll('.home-bar').forEach(b => {
    const on = b.dataset.race === key;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const box = document.getElementById('home-char');
  if (box) box.innerHTML = viewHomeChar(RACES[key], key);
}

/* —— 地图 —— */
function viewMap() {
  const m = G.map;
  const W = 700, LH = 86, PAD = 44;
  const H = m.layers.length * LH + PAD * 2;
  const posOf = (node, count) => ({ x: Math.round(W / (count + 1) * (node.idx + 1)), y: H - PAD - node.layer * LH });
  const cur = m.layers[G.pos.layer][G.pos.idx];
  let lines = '', nodes = '';
  for (const layer of m.layers) {
    for (const node of layer) {
      const p = posOf(node, layer.length);
      for (const j of node.next) {
        const nextLayer = m.layers[node.layer + 1];
        const q = posOf(nextLayer[j], nextLayer.length);
        const active = node.layer === G.pos.layer && node.idx === G.pos.idx;
        const walked = node.done && nextLayer[j].done;
        lines += `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" class="${active ? 'active' : ''} ${walked ? 'walked' : ''}"/>`;
      }
    }
  }
  for (const layer of m.layers) {
    for (const node of layer) {
      const p = posOf(node, layer.length);
      const meta = NODE_TYPES[node.type];
      const available = node.layer === G.pos.layer + 1 && cur.next.includes(node.idx);
      const isCurrent = node.layer === G.pos.layer && node.idx === G.pos.idx;
      const tip = meta.name + (node.enemy ? `：${ENEMIES[node.enemy].name}` : '') + (node.event ? `：${EVENTS[node.event].name}` : '');
      const face = node.enemy ? portraitImg(ENEMIES[node.enemy].img, meta.icon, 'portrait-node', ENEMIES[node.enemy].name) : `<span class="ni">${meta.icon}</span>`;
      nodes += `<button class="mapnode t-${node.type} ${available ? 'available' : ''} ${isCurrent ? 'current' : ''} ${node.done ? 'done' : ''}"
        style="left:${p.x}px;top:${p.y}px" data-act="map-node" data-layer="${node.layer}" data-idx="${node.idx}"
        ${available ? '' : 'disabled'} title="${tip}">${face}<span class="nt">${meta.name}</span></button>`;
    }
  }
  const legend = ['battle', 'elite', 'mission', 'shop', 'event', 'camp', 'boss'].map(t => `<span>${NODE_TYPES[t].icon} ${NODE_TYPES[t].name}</span>`).join('');
  return `<div class="map-wrap">
    <div class="map" style="width:${W}px;height:${H}px">
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${lines}</svg>
      ${nodes}
    </div>
    <div class="map-legend">${legend}</div>
  </div>`;
}

/* —— 敌人行为卡 —— */
function viewBehaviorCard(c, role) {
  const typeName = { attack: '攻击', charge: '蓄力', debuff: '减益', charm: '魅惑' }[c.type] || '行为';
  let formula = '';
  if (c.type === 'attack') formula = `${c.dice}${c.bonus ? `+${c.bonus}` : ''}`;
  else if (c.type === 'charge') formula = `蓄力 +${c.bonus}`;
  else if (c.type === 'charm') formula = `vs 意志 DC ${c.dc}`;
  else formula = '减益';
  const roleLabel = role === 'reveal' ? '本回合行动' : role === 'now' ? '即将行动' : '预览';
  return `<div class="bt-bcard b-${c.type} ${role === 'now' ? 'now' : ''} ${role === 'reveal' ? 'reveal now' : ''}">
    <div class="bt-b-top"><span class="bt-b-type">${typeName}</span><span class="bt-b-role">${roleLabel}</span></div>
    <div class="bt-b-name">${c.icon ? `<span class="bt-b-icon">${c.icon}</span>` : ''}${c.name}</div>
    <div class="bt-b-formula">${formula}</div>
    <div class="bt-b-desc">${c.desc || ''}</div>
  </div>`;
}

/* —— 战斗画面 —— */
/** 战斗手牌分组：'gear' = 基础动作 + 已装备装备 + 技能；'bag' = 消耗品（背包） */
function btHandGroup(page) {
  const order = { basic: 0, equip: 1, skill: 2, consumable: 3 };
  const deck = G.player.deck.filter(c => c.type !== 'equip' || c.equipped)
    .slice().sort((a, b) => (order[a.type] - order[b.type]) || a.name.localeCompare(b.name, 'zh'));
  if (page === 'bag') return deck.filter(c => c.type === 'consumable');
  return [basicCard()].concat(deck.filter(c => c.type !== 'consumable'));
}

/** 状态芯片（敌我统一格式）：图标 状态名 · 效果 · 剩余 */
function stChip(icon, name, effect, dur, cls) {
  return `<span class="bt-chip ${cls}"><b>${icon} ${name}</b><i>${effect}</i>${dur ? `<em>${dur}</em>` : ''}</span>`;
}
/** DC 浮窗说明：净值 + 来源明细（多行，配 #global-tip 的 pre-line 排版） */
function dcTip(label, base, key, net) {
  const src = (G.battle.enemy.statuses || []).filter(s => s.stats[key]).map(s => `${s.name} −${s.stats[key]}`);
  return `${label} ${base} → ${net}\n${src.length ? src.join('、') + '（多状态并存取最高生效）' : '暂无状态影响'}`;
}
/** 全局悬浮说明框：挂在 body 上，不受面板 overflow 裁剪；跟随 [data-tip] 元素显示 */
function ensureGlobalTip() {
  let tip = document.getElementById('global-tip');
  if (tip) return tip;
  tip = document.createElement('div');
  tip.id = 'global-tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  document.addEventListener('mouseover', e => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) return;
    tip.textContent = el.getAttribute('data-tip');
    tip.hidden = false;
    positionGlobalTip(el, tip);
  });
  document.addEventListener('mouseout', e => {
    if (e.target.closest && e.target.closest('[data-tip]')) tip.hidden = true;
  });
  window.addEventListener('scroll', () => { tip.hidden = true; }, true);
  return tip;
}
function positionGlobalTip(el, tip) {
  tip.style.left = '0px'; tip.style.top = '0px';   // 先复位再测量，避免旧位置影响宽高
  const r = el.getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = r.left + r.width / 2 - tw / 2;
  x = Math.max(8, Math.min(x, window.innerWidth - tw - 8));
  let y = r.top - th - 10;
  if (y < 8) y = r.bottom + 10;                    // 上方放不下则放到下方
  tip.style.left = Math.round(x) + 'px';
  tip.style.top = Math.round(y) + 'px';
}

function viewBattle() {
  ensureGlobalTip();
  const b = G.battle, p = G.player, e = b.enemy;
  const dodge = playerDodgeDC();
  const dc = enemyDefDC(e);
  const willDc = enemyWillDC(e);
  const ctx = battleCtx();
  const selCards = b.sel.map(findCard).filter(Boolean);
  const isHeal = selCards.some(c => c.kind === 'heal');
  const selCharm = selCards.some(c => c.kind === 'attack' && c.attr === 'cha');
  let roll = b.roll;
  if (b.phase === 'player' && selCards.length && !b.rollLive) {   // 选牌时实时预览；掷骰/结算时显示实际结果
    roll = isHeal ? buildHealCheck(selCards.find(c => c.kind === 'heal'))
      : (selCharm ? buildCharmCheck(selCards) : buildAttackCheck(selCards));
  }
  const atkCount = selCards.filter(c => c.kind === 'attack').length;
  const showCount = previewCount();
  const intents = e.draw.slice(0, showCount);

  // 玩家状态（与敌方同一格式：图标 状态名 · 效果 · 剩余）
  const pChips = [];
  if (b.player.atkBonus) pChips.push(stChip('🐾', '磨爪', `命中检定 +${b.player.atkBonus}`, '首回合', 'good'));
  for (const s of b.player.statuses) pChips.push(stChip(s.icon, s.name, `命中检定 −${s.value}`, '1回合', 'bad'));
  if (b.player.noAttack) pChips.push(stChip('💗', '被魅惑', '无法攻击', '本回合', 'bad'));
  if (!pChips.length) pChips.push(`<span class="bt-chip">状态正常</span>`);
  const passives = p.passives.map(ps => `<span class="bt-chip ${ps.cdLeft > 0 ? '' : 'good'}">${ps.name} · ${ps.cdLeft > 0 ? `冷却 ${ps.cdLeft}` : '就绪'}</span>`).join('');

  // 敌人状态（同一格式）
  const eChips = [];
  if (e.charge) eChips.push(stChip('⚡', '蓄力', `攻击 +${e.charge}`, '下次攻击', 'warn'));
  for (const s of e.statuses || []) {
    const eff = [s.stats.def ? `防御 −${s.stats.def}` : '', s.stats.will ? `意志 −${s.stats.will}` : ''].filter(Boolean).join(' / ');
    eChips.push(stChip(s.icon, s.name, eff, `${s.turns}回合`, 'good'));
  }
  if (e.daze > 0) eChips.push(stChip('🌂', '心悸', '检定 −1', '下次行动', 'good'));
  if (e.charmed > 0) eChips.push(stChip('💗', '被魅惑', '跳过行动', '下次行动', 'good'));
  if (!eChips.length) eChips.push(`<span class="bt-chip">状态正常</span>`);

  const ePct = clamp(Math.round(e.hp / e.maxHp * 100), 0, 100);
  const pPct = clamp(Math.round(p.hp / p.maxHp * 100), 0, 100);
  const revealHtml = b.reveal
    ? `<div class="bt-intents bt-reveal"><div class="bt-intents-head">本回合翻出的行为卡</div><div class="bt-intents-row">${viewBehaviorCard(b.reveal, 'reveal')}</div></div>`
    : '';
  // 敌方回合（有翻开的行为卡）时只展示翻开卡与牌堆数，避免面板溢出；平时展示预览行
  const intentHtml = !b.reveal
    ? (intents.length
        ? intents.map((c, i) => viewBehaviorCard(c, i === 0 ? 'now' : 'next')).join('')
        : `<span class="bt-pile row-inline">牌堆已空，下回合重新洗牌</span>`)
    : '';

  // 手牌：分组页签 + 握牌重叠
  const page = b.handPage === 'bag' ? 'bag' : 'gear';
  const handList = btHandGroup(page);
  const bagCount = G.player.deck.filter(c => c.type === 'consumable').length;
  const gearCount = btHandGroup('gear').length;
  // 握牌重叠量按可视宽度自适应：牌再多也全部收进手牌条内，绝不撑宽上方布局。
  // 卡宽随断点变化（2K 184 / 矮视口 140 / 标准 164），并预扣战报栏与内边距。
  const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
  const CARD_W = (vw >= 1900 && vh >= 1150) ? 184 : (vh <= 900 && vw > 1024 ? 140 : 164);
  const HAND_AVAIL = Math.min(vw, 1780) - (vw >= 1100 ? 300 : 0) - 110;
  let fanOverlap = 10;
  if (handList.length > 1) {
    const need = Math.ceil((handList.length * CARD_W - HAND_AVAIL) / (handList.length - 1));
    fanOverlap = Number.isFinite(need) ? Math.max(10, Math.min(148, need)) : 10;   // 至少露 16px 侧边，更极端时交给容器横向滚动
  }
  const fanHtml = handList.length
    ? handList.map((c, i) => {
        const v = canSelect(c, ctx);
        return `<div class="bt-fan-card" style="z-index:${i + 1};${i ? `--fan-overlap:${fanOverlap}px;` : ''}">${viewCard(c, { action: 'card', uid: c.uid, selected: b.sel.includes(c.uid), disabled: !v.ok, reason: v.reason })}</div>`;
      }).join('')
    : `<span class="bt-hand-empty">背包里没有消耗品了</span>`;

  const playerTurn = b.phase === 'player' && !G.busy;
  const phaseText = b.phase === 'player' ? '你的回合' : '敌人回合';
  return `<div class="battle" data-race="${G.race || 'catgirl'}">
    <header class="bt-head">
      <div class="bt-round">
        <span class="bt-eyebrow">BATTLE · ROUND</span>
        <span class="bt-round-num">${String(b.turn).padStart(2, '0')}</span>
        <span class="bt-phase ${b.phase === 'player' ? 'is-player' : 'is-enemy'}">${phaseText}</span>
      </div>
      <span class="bt-encounter">遭遇战 · ${e.name}<i class="bt-tier t-${e.tier}">${TIER_LABEL[e.tier]}</i></span>
    </header>

    <section class="bt-grid">
      <article class="bt-unit bt-player">
        <div class="bt-unit-main">
          ${portraitImg(p.img || 'hero', p.icon, 'bt-portrait', p.name)}
          <div class="bt-unit-id">
            <div class="bt-role">PLAYER</div>
            <div class="bt-name">${p.name}</div>
            <div class="bt-subtitle">${p.title}</div>
          </div>
        </div>
        <div class="bt-hp-row">
          <div class="bt-hpbar"><i style="width:${pPct}%"></i></div>
          <div class="bt-hp-num"><b>${p.hp}</b><small>/${p.maxHp}</small></div>
        </div>
        <div class="bt-stats">
          <span class="bt-stat" data-tip="闪避 DC ${dodge}&#10;= 6 + 敏捷 ${p.attrs.dex}；敌人的命中检定合计 ≥ 此值才能打中你"><i>闪避</i><b>DC ${dodge}</b></span>
          <span class="bt-stat"><i>感知</i><b>${p.attrs.wis}</b></span>
          <span class="bt-stat"><i>预览</i><b>${showCount} 张</b></span>
        </div>
        <div class="bt-status">${pChips.join('')}${passives}</div>
      </article>

      <section class="bt-check" id="bt-check">
        <div class="bt-check-head">
          <div>
            <div class="bt-eyebrow">CHECK · 检定</div>
            <div class="bt-check-title">${roll ? roll.title : '选择手牌，组合一次检定'}</div>
          </div>
          <div class="bt-limit">本回合 · 攻击/技能 ${atkCount}/3 · 治疗 ${b.healDone ? 1 : 0}/1${b.attackDone ? ' · 攻击已执行' : ''}</div>
        </div>
        <div class="flow-hint"><b>① 命中检定</b>（vs 防御/意志 DC）<span class="farrow">→</span><b>② 伤害幅度检定</b> · 选中魅力卡自动转入 💗 魅惑通道 · <b>点公式里的骰子可收回该卡</b></div>
        ${viewFormula(roll, playerTurn && !b.rollLive)}
        ${viewTray(roll, 'main')}
        ${viewVerdict(roll)}
        <div class="bt-actions">
          <button class="btn primary bt-act" data-act="roll-attack" ${playerTurn && !isHeal && atkCount > 0 && !selCharm ? '' : 'disabled'}><span>掷骰攻击</span><small>对抗防御 DC</small></button>
          <button class="btn charm bt-act" data-act="roll-charm" ${playerTurn && !isHeal && selCharm ? '' : 'disabled'}><span>投掷魅惑</span><small>对抗意志 DC</small></button>
          <button class="btn primary bt-act" data-act="roll-heal" ${playerTurn && isHeal ? '' : 'disabled'}><span>掷骰治疗</span><small>幅度检定</small></button>
          <button class="btn endturn bt-act" data-act="end-turn" ${playerTurn ? '' : 'disabled'}><span>结束回合</span><small>进入敌人行动</small></button>
        </div>
      </section>

      <article class="bt-unit bt-enemy">
        <div class="bt-unit-main">
          ${portraitImg(e.img, e.icon, 'bt-portrait', e.name)}
          <div class="bt-unit-id">
            <div class="bt-role">ENEMY</div>
            <div class="bt-name">${e.name}</div>
            <div class="bt-subtitle">${e.title}</div>
          </div>
        </div>
        <div class="bt-hp-row">
          <div class="bt-hpbar enemy"><i style="width:${ePct}%"></i></div>
          <div class="bt-hp-num"><b>${e.hp}</b><small>/${e.maxHp}</small></div>
        </div>
        <div class="bt-stats">
          <span class="bt-stat tip" data-tip="${dcTip('防御 DC', e.dc, 'def', dc)}"><i>防御</i><b>DC ${dc}</b>${dc < e.dc ? `<span class="dc-delta">▼${e.dc - dc}</span>` : ''}</span>
          <span class="bt-stat tip" data-tip="${dcTip('意志 DC', e.will, 'will', willDc)}"><i>意志</i><b>DC ${willDc}</b>${willDc < e.will ? `<span class="dc-delta">▼${e.will - willDc}</span>` : ''}</span>
          <span class="bt-stat"><i>${e.attr.name}</i><b>+${e.attr.value}</b></span>
        </div>
        <div class="bt-status">${eChips.join('')}</div>
        ${revealHtml}
        <div class="bt-intents">
          <div class="bt-intents-head">敌人行为牌堆<i>感知 ${p.attrs.wis} 可预览 ${showCount} 张</i></div>
          <div class="bt-intents-row">${intentHtml}</div>
          <div class="bt-pile">牌堆剩余 ${e.draw.length} 张 · 已翻出 ${e.discard.length} 张</div>
        </div>
      </article>
    </section>

    <section class="bt-hand" id="bt-hand">
      <div class="bt-hand-head">
        <div class="bt-hand-tabs">
          <button class="bt-tab ${page === 'gear' ? 'on' : ''}" data-act="bt-hand-page" data-page="gear">⚔️ 装备·技能 <i>${gearCount}</i></button>
          <button class="bt-tab ${page === 'bag' ? 'on' : ''}" data-act="bt-hand-page" data-page="bag">🎒 背包 <i>${bagCount}</i></button>
        </div>
        <div class="bt-hand-note">拖牌到检定区出牌 · 点击公式里的骰子 / 修正卡收回该卡 · 点击卡牌选中 / 取消 · 修正卡只加检定 · 选中魅力卡转入魅惑通道</div>
      </div>
      <div class="bt-hand-fan" data-page="${page}">${fanHtml}</div>
    </section>
  </div>`;
}

/* —— 事件画面 —— */
function viewEvent() {
  const ge = G.event, ev = EVENTS[ge.id];
  const opts = eventOptions(ev), opt = ge.opt ? eventOption(ev, ge.opt) : null;
  const check = (opt && opt.check) || ev.check;
  const selCards = ge.sel.map(findCard).filter(Boolean);
  const roll = ge.phase === 'check' ? (ge.roll || (selCards.length ? buildEventCheck(selCards) : null)) : null;
  const done = ge.phase === 'done';
  let body = '';
  if (done) {
    body = `<div class="outcome"><p>${ge.outcome.text}</p><ul>${ge.notes.map(n => `<li>${n}</li>`).join('')}</ul>
       <button class="btn primary" data-act="event-continue">继续前进</button></div>`;
  } else if (ge.phase === 'check' && opt) {
    body = `<div class="ev-selected-bar">
      <div><span class="ev-selected-tag">已选</span><b>${opt.label}</b><span class="ev-selected-sub">${opt.tag}</span></div>
      <button class="btn small" data-act="event-back">重选选项</button>
    </div>
    <div class="check-panel">
      <div class="check-title">${roll ? roll.title : `🎲 ${ATTRS[check.attr].name}检定 · 目标 DC ${check.dc}`}</div>
      ${viewFormula(roll)}
      ${viewTray(roll, 'main')}
      ${viewVerdict(roll)}
    </div>
    <div class="hand-title">选择带入检定的卡牌（仅已装备的装备可用；最多 3 张攻击/技能卡 + 1 张修正卡；治疗卡不可用）</div>
    <div class="hand">${viewHand({ ctx: eventCtx(), sel: ge.sel, action: 'event-card' })}</div>
    <div class="actions" style="margin-top:12px"><button class="btn primary" data-act="event-roll">🎲 掷骰检定</button></div>`;
  } else {
    body = `<div class="ev-options">${opts.map((o, i) => {
      const cost = eventCost(o), lack = cost > G.player.gold, oCheck = o.check;
      return `<button class="ev-option ${oCheck ? 'risk' : 'safe'}" data-act="event-opt" data-opt="${o.id}" ${lack ? 'disabled' : ''}>
        <div class="ev-opt-head">
          <span class="ev-opt-idx">${'AB'[i] || i + 1}</span>
          <b>${o.label}</b>
          <span class="ev-opt-tag ${oCheck ? 'check' : 'safe'}">${o.tag}</span>
        </div>
        <p class="ev-opt-desc">${o.desc}</p>
        <div class="ev-opt-foot">${lack
          ? `⚠️ 金币不足（需要 ${cost}，当前 ${G.player.gold}）`
          : oCheck
            ? `🎲 ${ATTRS[oCheck.attr].icon} ${ATTRS[oCheck.attr].name} +${G.player.attrs[oCheck.attr]} · 目标 DC ${oCheck.dc} · 可带牌提升命中`
            : '✅ 无需检定 · 结果确定'}</div>
      </button>`;
    }).join('')}</div>
    ${ev.decision ? `<div class="ev-principle">⚖️ <b>决策权衡</b>：${ev.decision}</div>` : ''}`;
  }
  return `<div class="panel">
    <div class="panel-head"><span class="p-icon">${ev.icon}</span><div><h2>${ev.name}</h2><div class="p-sub">${ev.special ? '特殊事件 · 双选项抉择' : check.label}</div></div></div>
    <p class="story">${ev.text}</p>
    ${body}
  </div>`;
}

/* —— 商店画面 —— */
function viewShop() {
  const s = G.shop, p = G.player;
  const items = s.items.map((it, i) => {
    const c = makeCard(it.id);
    const cant = p.gold < it.price;
    return `<div class="shop-item">${viewCard(c, { disabled: it.sold, price: it.price })}
      <button class="btn small ${it.sold ? '' : 'primary'}" data-act="shop-buy" data-i="${i}" ${it.sold || cant ? 'disabled' : ''}>${it.sold ? '已售出' : `购买 🪙${it.price}`}</button></div>`;
  }).join('');
  const canSell = p.deck.length > 3;
  const deck = p.deck.map(c => {
    const sp = sellPrice(c);
    const sellable = canSell && sp > 0;
    const tip = !canSell ? '牌组至少保留 3 张卡' : (c.exclusive ? '专属技能无法出售' : `出售可得 ${sp} 金币`);
    return `<div class="mini-row">${viewCard(c, { small: true, equipState: c.type === 'equip', equipped: c.type === 'equip' && c.equipped })}
      <button class="btn tiny" data-act="shop-sell" data-uid="${c.uid}" ${sellable ? '' : 'disabled'} title="${tip}">${sp > 0 ? `出售 🪙+${sp}` : '不可出售'}</button></div>`;
  }).join('');
  return `<div class="panel">
    <div class="panel-head"><span class="p-icon">🪙</span><div><h2>小商店</h2><div class="p-sub">金币 ${p.gold} · 牌组 ${deckSize()} 张（无上限）· 装备 ${equippedCount()}/${EQUIP_SLOTS}</div></div></div>
    <div class="shop-items">${items}</div>
    <h3 style="text-align:center;margin-top:8px">出售卡牌（按原价 ${Math.round(SELL_RATE * 100)}% 回收，牌组至少保留 3 张）</h3>
    <div class="hand">${deck}</div>
    <div class="actions" style="margin-top:14px"><button class="btn primary" data-act="leave">离开商店</button></div>
  </div>`;
}

/* —— 营地画面 —— */
function viewCamp() {
  const c = G.camp;
  return `<div class="panel">
    <div class="panel-head"><span class="p-icon">⛺</span><div><h2>营地</h2><div class="p-sub">篝火噼啪作响，选择如何度过这一夜</div></div></div>
    <div class="check-panel">
      <div class="check-title">${c.roll ? c.roll.title : '🎲 检定区'}</div>
      ${viewFormula(c.roll)}
      ${viewTray(c.roll, 'main')}
      ${viewVerdict(c.roll)}
    </div>
    ${c.done
      ? `<div class="outcome"><p>${c.text}</p><button class="btn primary" data-act="leave">继续前进</button></div>`
      : `<div class="camp-options">
          <div class="camp-opt" data-act="camp-rest"><div class="ci">💤</div><h3>休整</h3><p>回复 6+1d4 生命（幅度检定，大成功额外 +2）</p></div>
          <div class="camp-opt" data-act="camp-sharpen"><div class="ci">🐾</div><h3>磨爪</h3><p>下一场战斗的首回合命中检定 +3</p></div>
        </div>`}
  </div>`;
}

/* —— 战利品画面 —— */
function viewReward() {
  const r = G.reward;
  const enemyDef = r.enemyId ? ENEMIES[r.enemyId] : null;
  const maxPick = r.maxPick || 1;
  const selCount = r.sel.length;
  const isElite = maxPick > 1;
  const opts = r.options.map((id, i) => viewCard(makeCard(id), {
    action: 'reward-toggle', idx: i, selected: r.sel.includes(i),
  })).join('');
  const sub = `击败 ${r.enemyName} —— ${isElite ? `精英战利品 ${r.options.length} 选 ${maxPick}` : `${r.options.length} 选 1`}`;
  const hint = isElite
    ? `已选 ${selCount}/${maxPick} 张 · 点击卡牌选中 / 取消；选满后再点别的卡会替换最早选中的一张，确认前可随时改选`
    : `点击卡牌选中 / 取消，也可直接点另一张改选；确认前不会放入牌组`;
  return `<div class="panel">
    <div class="panel-head">${enemyDef ? portraitImg(enemyDef.img, '🎁', 'portrait-reward', enemyDef.name) : '<span class="p-icon">🎁</span>'}<div><h2>战利品</h2><div class="p-sub">${sub}</div></div></div>
    <div class="reward-gold">🪙 +${r.gold}</div>
    <div class="reward-hint">${hint}</div>
    <div class="hand">${opts}</div>
    <div class="actions" style="margin-top:14px">
      <button class="btn primary" data-act="reward-confirm" ${selCount ? '' : 'disabled'}>确认领取（已选 ${selCount}/${maxPick}）</button>
      <button class="btn" data-act="leave">放弃战利品，继续前进</button>
    </div>
  </div>`;
}

/* —— 结局 —— */
function viewEnding() {
  const win = G.ending.win, s = G.stats;
  const boxes = [['回合数', s.turns], ['击败敌人', s.kills], ['检定次数', s.checks], ['掷骰颗数', s.rolls], ['大成功', s.crits], ['探索节点', s.nodes]]
    .map(([k, v]) => `<div class="stat-box"><b>${v}</b><span>${k}</span></div>`).join('');
  return `<div class="panel ending ${win ? 'win' : 'lose'}">
    ${portraitImg(G.player.img || 'hero', win ? '🏆' : '💀', 'portrait-ending', G.player.name)}
    <h2>${win ? '通关！骰子女神为你加冕' : '冒险中止'}</h2>
    <p>${win ? `你击败了龙娘·绯炎，${G.player.name}的旅途圆满结束。` : `${G.player.name}倒在了旅途中……但骰子还会再转。`}</p>
    <div class="stats-grid">${boxes}</div>
    <button class="btn primary big" data-act="start">再来一局</button>
  </div>`;
}

function viewStage() {
  switch (G.screen) {
    case 'map': return viewMap();
    case 'battle': return viewBattle();
    case 'mission-prep': return viewMissionPrep();
    case 'mission-result': return viewMissionResult();
    case 'event': return viewEvent();
    case 'shop': return viewShop();
    case 'camp': return viewCamp();
    case 'reward': return viewReward();
    case 'ending': return viewEnding();
    default: return viewMap();
  }
}

/* —— 弹窗 —— */
const RULES_HTML = `
  <div class="tut-callout"><b>想边学边练？</b>点下方「打开交互式教程」，含 8 节带真实数值例子的分步教学、选牌/掷骰实操与实战演练。</div>
  <h3>🎲 核心规则</h3>
  <ul>
    <li><b>卡牌即骰子</b>：检定时点选卡牌组合，每张卡提供骰子（如 <code>1d4</code>）或固定加值（如 <code>+1</code>）。</li>
    <li><b>对抗检定</b>（有 DC）：攻击命中、事件、抵抗魅惑。<code>骰子合计 + 卡牌固定加值 + 修正卡 + 属性加值（一次） + 满点加值 ≥ DC</code> 即成功。</li>
    <li><b>幅度检定</b>（无 DC）：伤害、治疗、营地休整。骰子决定效果大小，不会失败，且不加属性与修正卡。</li>
    <li><b>大成功（满点）</b>：任意骰子掷出满点 → 每颗满点骰让命中检定合计 <b>+1</b>（首颗 +1、每多一颗满点骰再 +1，2 颗同满点 = +2，可把差 1~2 点的掷骰救成命中）；命中且满点即<b>暴击</b>：本次伤害 <b>×1.5</b>（向上取整）。治疗额外 +2、事件追加奖励。</li>
    <li><b>属性加值</b>：每次检定只加一次，取所选卡牌中你属性最高的那一项（事件检定由事件指定属性）。</li>
    <li><b>💗 魅力通道（投掷魅惑）</b>：选牌中包含魅力卡时，攻击按钮会变为 <b>💗 投掷魅惑</b>（含魅力卡只能走这个通道，不能打防御 DC）。检定对抗敌人 <b>意志 DC</b>，属性加值固定用<b>魅力</b>，所选全部骰子参与命中（与普通骰完全一样，<b>没有优势骰</b>）；伤害阶段<b>魅力骰只取最高一颗</b>，其他属性骰照常相加，固定加值照算；暴击同样 ×1.5。命中后触发控制效果：<b>动摇</b>（防御与意志 DC −2，2 回合）、<b>心悸</b>（下一次行动检定 −1）或<b>无法行动</b>（跳过下一次行动）。魅力卡只出现在技能卡与消耗品中。</li>
  </ul>
  <h3>🎬 掷骰演出（敌我通用）</h3>
  <ul>
    <li><b>两次检定</b>：攻击拆成 <b>① 命中检定</b>（⚔️ 攻击 vs 防御 DC ／ 💗 魅惑 vs 意志 DC）→ <b>② 伤害幅度检定</b>（无 DC，决定伤害）。敌我攻击都走这两步。</li>
    <li><b>先看动画再看结果</b>：骰子会先被抛入骰盘、逐颗翻滚、逐颗落定（带音效），落定后才显示合计、对比条与判定印章。</li>
    <li><b>确认才继续</b>：每次掷骰结束后必须点击按钮（如「继续 → 伤害幅度检定」「造成伤害」「承受伤害」）才会推进流程，不会自动跳过。</li>
    <li><b>音效</b>：顶栏「🔊 音效 / 🔇 静音」可随时开关；首次点击页面后音效解锁。</li>
  </ul>
  <h3>📐 一个完整例子</h3>
  <p>猫娘敏捷 3，打史莱姆娘（防御 DC 8），选 <b>豹爪靴 1d4 ＋ 小刀 1d2 ＋ 幸运符 +1</b>：
    基础合计 = <code>1d4 + 1d2 + 1 + 3</code>（基础期望 8.0）。每颗满点骰再让合计 +1 → 合计期望 8.75、<b>命中率 75%</b>、<b>暴击率 62.5%</b>。
    例：掷出 1d4=3、1d2=1（无满点）→ 合计 8 ≥ 8 命中（普通命中）；第 2 步伤害检定重掷这组骰子，得 2 ＋ 1 → 伤害 3。
    例：掷出 1d4=2、1d2=2 → 满点 1 颗（+1）→ 合计 9 ≥ 8，<b>暴击</b>；伤害检定重掷得 2 ＋ 2 = 4 → 4 × 1.5 = <b>6</b> 点伤害（若掷出 5 → 7.5 → 向上取整 8）。
    满点加值与暴击只看<b>命中检定</b>；伤害检定只负责决定基础伤害。
    若把「小刀」换成魅力卡「安眠曲 2d3」，则自动改走 <b>魅惑通道</b>：对抗史莱姆娘意志 DC 6（比防御 DC 8 好打），骰子与普通攻击一样只掷一次；命中后伤害里魅力骰只取最高一颗（2d3 取高，不再两颗相加），但能让它下一次行动无法行动（跳过其紧接着的敌方回合）。</p>
  <h3>🃏 三类卡牌</h3>
  <ul>
    <li><b>装备</b>（蓝）：永久存在，无限次提供骰子；同时最多装备 <b>${EQUIP_SLOTS} 件</b>，只有已装备的装备会进入手牌。可在顶栏「卡组」页调整，检定与战斗中不可更改。</li>
    <li><b>消耗品</b>（绿）：有使用次数，用完从卡组移除；敌人（尤其是普通敌人）掉落的以消耗品为主，卡组会随战斗不断轮换。修正卡只加检定、不加伤害。</li>
    <li><b>技能卡</b>（粉）：永不消失，使用后进入冷却；检定落空额外 +2 回合冷却。没有携带上限，但数量稀少——普通敌人不掉技能，只能从<b>精英专属奖励</b>或<b>商店</b>获得；猫爪连击、血之盛宴是角色专属技能。</li>
  </ul>
  <h3>⚔️ 战斗</h3>
  <ul>
    <li>每回合最多打出 <b>3 张攻击/技能卡 ＋ 1 张修正卡</b>（合成一次命中检定），以及 <b>1 张治疗卡</b>（与攻击互斥）。</li>
    <li>敌人每回合从行为牌堆翻一张执行；可预览张数 = <code>1 + ⌊感知/2⌋</code>。</li>
    <li>你的闪避 DC = <code>6 + 敏捷</code>（猫娘为 9）；敌人攻击合计 ≥ 闪避 DC 才命中，命中后再掷伤害幅度检定。</li>
    <li>治疗、营地休整与事件检定同样使用掷骰演出弹窗，点确认后生效。</li>
  </ul>
  <h3>🗺 地图</h3>
  <ul><li>分支随机生成：战斗、精英、商店、事件、营地，第七层是首领。只能沿连线前进。牌组没有张数上限；商店可按原价 ${Math.round(SELL_RATE * 100)}% 出售不需要的卡牌（向下取整，最低 1 金币；牌组至少保留 3 张）。</li>
    <li><b>战利品</b>：普通敌人三选一（敌人池 2 张 + 通用池 1 张，基本为消耗品 / 装备，<b>不掉技能</b>）；精英四选二（额外第 4 张小概率出技能，否则为稀有消耗品 / 装备）。点卡片只是暂存选中，确认前可随时改选其他卡；点「确认领取」后直接放入牌组。</li></ul>`;

function viewModal() {
  const m = G.modal;
  if (!m) return '';
  if (m.type === 'codex') return viewCodex();
  if (m.type === 'rules') {
    return `<div class="modal-mask"><div class="modal rules"><h3>📖 规则速查</h3>${RULES_HTML}
      <div class="actions" style="margin-top:14px">
        <button class="btn primary" data-act="tut-open">🎓 打开交互式教程</button>
        <button class="btn" data-act="codex">🃏 图鉴</button>
        <button class="btn" data-act="close-modal">明白了</button>
      </div></div></div>`;
  }
  if (m.type === 'deck') {
    const locked = equipLocked();
    const eq = equippedCards();
    const cards = G.player.deck.map(c => {
      const btn = c.type === 'equip'
        ? `<button class="btn tiny ${c.equipped ? '' : 'primary'}" data-act="equip-toggle" data-uid="${c.uid}" ${locked ? 'disabled' : ''} title="${locked ? '检定与战斗中不能调整装备' : ''}">${c.equipped ? '卸下' : '装备'}</button>`
        : '';
      return `<div class="deck-cell">${viewCard(c, { small: true, equipState: c.type === 'equip', equipped: c.type === 'equip' && c.equipped })}${btn}</div>`;
    }).join('');
    const eqNames = eq.length ? eq.map(c => `${c.icon} ${c.name}`).join('、') : '无';
    return `<div class="modal-mask"><div class="modal"><h3>🃏 我的牌组（${deckSize()} 张）</h3>
      <div class="deck-equip-note">🛡 装备栏 ${eq.length}/${EQUIP_SLOTS}：${eqNames} · ${locked ? '检定与战斗中不可调整装备' : '点装备卡下方按钮装备 / 卸下；只有已装备的装备会出现在手牌，检定与战斗中不可更改'}</div>
      <div class="hand">${cards}</div>
      <div class="actions" style="margin-top:14px"><button class="btn primary" data-act="close-modal">关闭</button></div></div></div>`;
  }
  if (m.type === 'check') {
    const selCards = m.sel.map(findCard).filter(Boolean);
    let roll = m.roll;
    if (!roll && selCards.length) {
      roll = buildCheck({ cards: selCards, attrKey: m.attr, attrBonus: G.player.attrs[m.attr], baseDice: m.baseDice, dc: m.dc });
      roll.title = `${m.title} · 目标 DC ${m.dc}`;
    }
    return `<div class="modal-mask"><div class="modal">
      <h3>${m.title}</h3><p class="modal-desc">${m.desc}</p>
      <div class="check-panel">
        <div class="check-title">${roll ? roll.title : `🎲 检定 · 目标 DC ${m.dc}`}</div>
        ${viewFormula(roll)}
        ${viewTray(roll, 'modal')}
        ${viewVerdict(roll)}
      </div>
      ${m.rolled
        ? `<div class="actions"><button class="btn primary" data-act="modal-continue">继续</button></div>`
        : `<div class="hand-title">可出牌抵抗（仅已装备的装备可用；最多 3 张攻击/技能卡 + 1 张修正卡）</div>
           <div class="hand">${viewHand({ ctx: modalCtx(), sel: m.sel, action: 'modal-card' })}</div>
           <div class="actions" style="margin-top:12px"><button class="btn primary" data-act="modal-roll">🎲 掷骰抵抗</button></div>`}
    </div></div>`;
  }
  return '';
}

/** 总渲染入口 */
function render() {
  if (typeof syncTutorialPractice === 'function') syncTutorialPractice();
  const app = document.getElementById('app');
  if (!app) return;
  if (T && T.active && (T.step < 7 || !T.practiceStarted)) {
    const prevMain = app.querySelector('.tut-main');
    const keepTop = (prevMain && T._renderStep === T.step) ? prevMain.scrollTop : 0;   // 同一步骤内重绘保留滚动位置
    app.innerHTML = viewTutorial();
    const nextMain = app.querySelector('.tut-main');
    if (nextMain) nextMain.scrollTop = keepTop;
    T._renderStep = T.step;
    return;
  }
  if (!G || G.screen === 'title') {
    app.innerHTML = viewTitle() + (G && G.modal ? viewModal() : '');
    return;
  }
  if (G.screen === 'mission') {          // 特殊任务：全屏像素弹幕小游戏
    app.innerHTML = viewMission();
    return;
  }
  app.innerHTML = viewHeader()
    + `<main class="layout${G.screen === 'battle' ? ' layout-battle' : ''}"><section class="stage">${viewStage()}</section>${viewLog()}</main>`
    + viewModal()
    + (T && T.active ? viewTutorialCoach() : '')
    + (G.toast ? `<div class="toast">${G.toast}</div>` : '');
  const list = document.getElementById('log-list');
  if (list) list.scrollTop = list.scrollHeight;
}
