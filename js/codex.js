/* ================================================================
 * 12. 卡牌图鉴（全卡牌库浏览、筛选、数值拆解与获取来源）
 *
 * 依赖：core.js（CARD_DB / 骰子与检定引擎）、ui.js（viewCard）
 * 入口：标题页「🃏 卡牌图鉴」、顶栏「图鉴」
 * ================================================================ */

/* 每张卡的获取来源与实战提示（与 js/core.js 的数据表保持一致） */
const CARD_ORIGIN = {
  /* 初始卡 */
  claw_boots:    { tag: '初始', from: '猫娘初始卡组', tip: '1d4 期望 2.5、满点率 25%。和小刀、幸运符一起打史莱姆娘（DC 8）：1d4+1d2+1+3，命中率 75%、其中暴击 62.5%；单出 1d4 对 DC 8 只有掷出满点 4 才能命中（25%）。' },
  knife:         { tag: '初始', from: '猫娘初始卡组', tip: '期望只有 1.5，但 1d2 满点率高达 50%，是触发大成功暴击最便宜的拼图。' },
  lucky_charm:   { tag: '初始 / 事件', from: '猫娘初始卡组（×3）；事件「倒塌石门」成功或大成功', tip: '固定 +1，只加检定命中率，不增加伤害。每次检定最多带 1 张修正卡。' },
  potion:        { tag: '初始 / 商店', from: '猫娘初始卡组（×2）；商店（24 金币）', tip: '幅度检定 1+1d2，回复 2~3（期望 2.5）；掷出满点大成功额外 +2 → 回复 5。不加属性、不会失败。' },
  dart:          { tag: '初始 / 商店', from: '猫娘初始卡组（×5）；商店（30 金币）', tip: '1d6 期望 3.5，满点率仅 16.7%，但上限高。5 次用完即从卡组移除，适合关键回合补伤害。' },
  claw_combo:    { tag: '初始 / 稀有', from: '猫娘初始卡组；商店（70 金币）；精英稀有掉落', tip: '2d4 期望 5.0、满点率 43.75%，猫娘敏捷 +3 后打 DC 8 命中率 62.5%；落空冷却变 3+2=5 回合。' },

  /* 敌人行为卡（战利品） */
  bounce_strike: { tag: '战利品', from: '击败史莱姆娘后缴获', tip: '力量 1d4+1。猫娘力量仅 1，实际攻击检定期望 2.5+1+1=4.5，不如敏捷系卡，更适合力量型种族。' },
  slime_gel:     { tag: '战利品 / 商店', from: '击败史莱姆娘后缴获；商店（25 金币）', tip: '固定 +2 修正卡，比幸运符 +1 更强，但只有 2 次。拼高 DC（如精英 11）时很值。' },
  wolf_bite:     { tag: '战利品', from: '击败狼娘后缴获', tip: '敏捷 1d6+1，期望 4.5，满点率 16.7%。比飞镖稳定且永不消失，代价是冷却 2 回合。' },
  wolf_howl:     { tag: '战利品', from: '击败狼娘后缴获', tip: '力量 1d4，命中后敌人防御 DC -2（2 回合）。打高防精英/首领时先手开破绽收益很高。' },
  venom_fang:    { tag: '战利品', from: '击败精英「蛛娘·夜歌」后缴获', tip: '敏捷 1d6+2，期望 5.5，猫娘敏捷 +3 后合计 8~12，单卡打 DC 11 只有掷出 6 才命中（16.7%），适合与其它牌叠骰子一起打。' },
  charm_eye:     { tag: '战利品 / 稀有', from: '击败精英「蛛娘·夜歌」后缴获；精英稀有掉落', tip: '魅力 1d4，命中让敌人下回合无法行动（跳过蓄力/大招极佳）。猫娘魅力 2，期望 4.5；冷却 4。' },
  spider_silk:   { tag: '战利品 / 商店', from: '击败精英「蛛娘·夜歌」后缴获；商店（28 金币）', tip: '固定 +2 修正卡 ×3，比史莱姆凝胶次数更多，是冲击首领 DC 12 的稳健选择。' },
  dragon_breath: { tag: '战利品 / 稀有', from: '击败首领「龙娘·绯炎」后缴获；精英稀有掉落', tip: '智力 2d6+2，期望 9.0、满点率 30.6%。猫娘智力仅 1，通用卡里伤害上限最高但需智力型角色发挥。' },

  /* 商店 / 通用掉落 / 稀有掉落 */
  iron_claw:     { tag: '商店 / 掉落', from: '商店（40 金币）；通用掉落；事件「迷路的行商」大成功', tip: '力量 1d4，永久装备。猫娘力量 1 时收益一般，但可以和敏捷卡一起出，靠最高属性加值取敏捷 +3。' },
  long_sword:    { tag: '商店 / 掉落', from: '商店（55 金币）；通用掉落', tip: '力量 1d6，期望 3.5，永久装备。装备不占使用次数，牌组精简后是稳定的力量卡底盘。' },
  whetstone:     { tag: '商店 / 掉落', from: '商店（26 金币）；通用掉落', tip: '固定 +2 ×3，单次检定保底提分。适合把「差 1~2 点」的攻击变成命中。' },
  catnip_tea:    { tag: '商店 / 掉落', from: '商店（28 金币）；通用掉落', tip: '治疗 2+1d3，回复 3~5（期望 4.0），满点率 33.3%，比药水更稳。' },
  bandage:       { tag: '商店 / 掉落', from: '商店（24 金币）；通用掉落', tip: '治疗 1+1d4，回复 2~5（期望 3.5），满点率 25%，3 次。性价比较高的持续治疗。' },
  lucky_coin:    { tag: '商店 / 掉落', from: '商店（18 金币）；通用掉落', tip: '固定 +3 ×1，一次性保底。留给首领战的关键一击，能把命中率显著拉高。' },
  pounce:        { tag: '商店 / 稀有', from: '商店（80 金币）；精英稀有掉落', tip: '敏捷 1d8，期望 4.5、满点率 12.5%，上限比飞镖高。猫娘敏捷 +3 后合计期望 7.5，冷却 4。' },

  /* 扩展卡池 */
  shadow_cloak:  { tag: '商店 / 掉落 / 稀有', from: '商店（62 金币）；通用掉落；精英稀有掉落', tip: '敏捷 1d6，期望 3.5、满点率 16.7%；猫娘敏捷 +3 后单卡打 DC 8 命中率 33.3%，是稳定的永久骰子来源。' },
  holy_staff:    { tag: '商店 / 掉落', from: '商店（60 金币）；通用掉落', tip: '感知 1d6。猫娘感知 2，单卡打 DC 8 约 16.7%；与敏捷卡同出时按最高属性（敏捷 +3）结算，骰子照样叠加。' },
  rune_orb:      { tag: '商店 / 掉落', from: '商店（58 金币）；通用掉落', tip: '智力 1d6。猫娘智力 1，单卡很难命中；适合和敏捷/感知卡混搭吃最高属性加值，或留给未来的智力型种族。' },
  wolf_fang:     { tag: '战利品', from: '击败狼娘后缴获', tip: '力量 1d4+1。猫娘力量 1 单卡收益低；与敏捷卡同出时仍按敏捷 +3 结算，1d4+1 的骰子比小刀更稳。' },
  flame_flask:   { tag: '商店 / 掉落', from: '商店（38 金币）；通用掉落', tip: '智力 2d4 ×2，期望 5.0、满点率 43.75%。猫娘智力 +1 时单卡打 DC 8 约 31.3%（两颗 4 同时满点还能 +2），混搭敏捷卡后骰子池非常可观。' },
  thunder_stone: { tag: '商店 / 掉落', from: '商店（36 金币）；通用掉落', tip: '感知 1d8+1 ×2，期望 5.5；猫娘感知 +2 时单卡打 DC 8 命中率 50%，适合冲精英 DC 11。' },
  slime_acid:    { tag: '战利品', from: '击败史莱姆娘后缴获', tip: '智力 1d6 ×3。猫娘智力 1，适合混搭高属性骰子一起出，作为消耗品输出补充。' },
  moon_dew:      { tag: '商店 / 掉落', from: '商店（30 金币）；通用掉落', tip: '治疗 2+1d4，回复 3~6（期望 4.5）、满点率 25%（大成功回复 8），2 次使用，总量比绷带更高。' },
  flash_powder:  { tag: '商店 / 掉落', from: '商店（22 金币）；通用掉落', tip: '固定 +1 ×4，次数最多的修正卡；「猫影斗篷 + 小刀 + 闪光粉」打 DC 8 命中率 83.3%（两颗骰子任一颗满点还能再 +1 救场）。' },
  night_raid:    { tag: '稀有', from: '精英稀有掉落；商店（68 金币）', tip: '敏捷 1d6+1，冷却 3。猫娘敏捷 +3 后单卡打 DC 8 命中率 50%（掷出 6 即暴击）；命中后敌人防御 DC -2（2 回合），后续对 DC 6 命中率 83%。' },
  star_shot:     { tag: '稀有 / 战利品', from: '精英稀有掉落；商店（72 金币）；首领「龙娘·绯炎」战利品', tip: '智力 1d8+1，期望 5.5，冷却 3。猫娘智力 +1 时单卡打 DC 8 命中率 37.5%，混搭高属性卡后骰子池上限更高。' },
  lullaby:       { tag: '稀有 / 战利品', from: '精英「蛛娘·夜歌」战利品；精英稀有掉落；商店（78 金币）', tip: '魅力 1d4，命中使敌人下回合无法行动，冷却 4。单出（1d4+魅力 2）对 DC 8 打不中，要与敏捷卡叠骰子出；命中即可打断首领「蓄力 → 龙息」。' },
  dragon_ward:   { tag: '稀有 / 战利品', from: '首领「龙娘·绯炎」战利品；精英稀有掉落；商店（85 金币）', tip: '治疗技能卡：回复 2+1d6（3~8，期望 5.5），大成功再 +2 → 10；不消耗，每 4 回合可用一次。' },
};

let CODEX = null;

function initCodex() {
  CODEX = {
    type: 'all', kind: 'all', ownedOnly: false,
    selected: 'claw_boots',
    cards: Object.keys(CARD_DB).map(id => makeCard(id)).filter(Boolean),
  };
}
initCodex();

/** 计算一张卡在「猫娘当前属性 / 史莱姆娘 DC 8」参考场景下的数值 */
function codexStats(def) {
  const f = parseFormula(def.dice);
  const sides = [];
  f.groups.forEach(g => { for (let i = 0; i < g.count; i++) sides.push(g.sides); });
  const flat = f.flat + (def.bonus || 0);
  const expect = sides.reduce((s, x) => s + (x + 1) / 2, 0) + flat;
  const crit = critProbability(sides);
  const attrs = (G && G.player && G.player.attrs) ? G.player.attrs : RACES.catgirl.attrs;
  const attrBonus = def.attr ? (attrs[def.attr] || 0) : 0;
  const odds = (def.kind === 'attack' && sides.length)
    ? hitOdds(sides, flat + attrBonus, 8)
    : null;
  return { sides, flat, expect, crit, hitVs8: odds ? odds.hit : null, critHitVs8: odds ? odds.critHit : null, attrBonus };
}

function ownedCount(id) {
  if (!G || !G.player || !G.player.deck) return 0;
  return G.player.deck.filter(c => c.id === id).length;
}

function codexFiltered() {
  return CODEX.cards.filter(c => {
    if (CODEX.type !== 'all' && c.type !== CODEX.type) return false;
    if (CODEX.kind !== 'all' && c.kind !== CODEX.kind) return false;
    if (CODEX.ownedOnly && !ownedCount(c.id)) return false;
    return true;
  });
}

const CODEX_TYPE_TABS = [['all', '全部'], ['equip', '🔵 装备'], ['consumable', '🟢 消耗品'], ['skill', '🩷 技能']];
const CODEX_KIND_TABS = [['all', '全部用途'], ['attack', '攻击'], ['mod', '修正'], ['heal', '治疗']];

/** 图鉴弹窗（含左侧筛选网格 + 右侧详情） */
function viewCodex() {
  const list = codexFiltered();
  const total = CODEX.cards.length;
  const ownedKinds = CODEX.cards.filter(c => ownedCount(c.id) > 0).length;
  const ownedCards = G && G.player ? G.player.deck.length : 0;
  const tabs = (items, field, cur) => items.map(([v, label]) =>
    `<button class="codex-tab ${cur === v ? 'active' : ''}" data-act="codex-filter" data-field="${field}" data-v="${v}">${label}</button>`).join('');

  const grid = list.length
    ? list.map(c => `<div class="codex-cell">${viewCard(c, {
        action: 'codex-pick', id: c.id, selected: CODEX.selected === c.id, small: true,
        price: c.price,
      })}${ownedCount(c.id) ? `<span class="codex-owned">持有 ×${ownedCount(c.id)}</span>` : ''}</div>`).join('')
    : `<div class="codex-empty">没有符合条件的卡牌，试试放宽筛选。</div>`;

  return `<div class="modal-mask"><div class="modal codex-modal">
    <div class="codex-head">
      <div><h3>🃏 卡牌图鉴 <small>共 ${total} 张 · 已持有 ${ownedKinds} 种 / ${ownedCards} 张</small></h3>
        <div class="codex-sub">点击任意卡牌查看公式拆解、期望、满点率、获取途径与实战提示</div></div>
      <button class="btn small" data-act="close-modal">关闭 ✕</button>
    </div>
    <div class="codex-filters">
      <div class="codex-filter-row"><span>类型</span>${tabs(CODEX_TYPE_TABS, 'type', CODEX.type)}</div>
      <div class="codex-filter-row"><span>用途</span>${tabs(CODEX_KIND_TABS, 'kind', CODEX.kind)}</div>
      <div class="codex-filter-row"><span>显示</span>
        <button class="codex-tab ${CODEX.ownedOnly ? 'active' : ''}" data-act="codex-owned">仅看已持有</button>
        <span class="codex-count">当前显示 ${list.length} / ${total} 张</span>
      </div>
    </div>
    <div class="codex-body">
      <div class="codex-grid">${grid}</div>
      <aside class="codex-detail">${viewCodexDetail(CODEX.selected)}</aside>
    </div>
  </div></div>`;
}

function viewCodexDetail(id) {
  const def = CARD_DB[id];
  if (!def) return '<div class="hint">选择一张卡牌查看详情</div>';
  const c = CODEX.cards.find(x => x.id === id) || makeCard(id);
  const s = codexStats(def);
  const origin = CARD_ORIGIN[id] || { tag: '—', from: '—', tip: '' };
  const cost = def.type === 'equip' ? '永久，无代价'
    : def.type === 'consumable' ? `使用 ${def.uses} 次后从卡组移除`
    : `冷却 ${def.cd} 回合；落空额外 +2 冷却（永不消失）`;
  const formulaLabel = def.kind === 'mod' ? `+${def.bonus}（固定加值）`
    : def.kind === 'heal' ? `${def.bonus || 0}+${def.dice}（幅度检定）`
    : `${def.dice || '—'}${def.bonus ? `+${def.bonus}` : ''}${def.attr ? ` · ${ATTRS[def.attr].name}检定` : ''}`;
  const critText = s.sides.length
    ? `${Math.round(s.crit * 100)}%（任一骰满点：${s.sides.map(x => 'd' + x).join(' / ')} 中至少一个掷出 ${s.sides.join(' 或 ')}）`
    : '不掷骰，无大成功';
  const hitText = s.hitVs8 == null ? '—' : `${Math.round(s.hitVs8 * 100)}%`;
  const critHitText = s.critHitVs8 == null ? '—' : `${Math.round(s.critHitVs8 * 100)}%`;
  return `<div class="codex-detail-top">${viewCard(c, { small: true })}</div>
    <div class="codex-detail-info">
      <div class="codex-badge">${origin.tag}</div>
      <h4>📐 数值拆解</h4>
      <table class="tut-table">
        <tr><th>公式</th><td><span class="tut-code">${formulaLabel}</span></td></tr>
        <tr><th>骰子</th><td>${s.sides.length ? s.sides.map(x => '1d' + x).join(' + ') : '无（固定加值）'}</td></tr>
        <tr><th>期望</th><td><b>${s.expect.toFixed(1)}</b>${def.kind === 'attack' ? ' 点（不含属性加值）' : ''}</td></tr>
        <tr><th>满点率（大成功）</th><td>${critText}</td></tr>
        ${def.kind === 'attack' ? `<tr><th>参考命中率</th><td>${hitText} <small>（含满点加值，其中暴击 ${critHitText}；以 ${ATTRS[def.attr || 'str'].name} +${s.attrBonus} 对抗 DC 8 单卡计算）</small></td></tr>` : ''}
        <tr><th>代价</th><td>${cost}</td></tr>
        <tr><th>售价</th><td>🪙 ${def.price}</td></tr>
        <tr><th>获取途径</th><td>${origin.from}</td></tr>
        <tr><th>当前持有</th><td>${ownedCount(def.id) ? `<b>${ownedCount(def.id)} 张</b>` : '未持有'}</td></tr>
      </table>
      ${def.kind === 'attack' ? `<p class="codex-hitnote">⚠️ 参考命中率是<b>仅打这一张卡</b>对抗 DC 8 的结果（已含满点加值：每颗满点骰 +1）；实战通常组合多张卡，例如「豹爪靴 + 小刀 + 幸运符」合计命中率 <b>75%</b>、其中暴击 <b>62.5%</b>。</p>` : ''}
      <h4>💡 实战提示</h4>
      <p class="codex-tip">${origin.tip}</p>
      <p class="codex-desc">${def.desc}</p>
    </div>`;
}

function handleCodexAction(el) {
  if (!CODEX) initCodex();
  const a = el.dataset.act;
  if (a === 'codex-filter') {
    CODEX[el.dataset.field] = el.dataset.v;
    const list = codexFiltered();
    if (list.length && !list.some(c => c.id === CODEX.selected)) CODEX.selected = list[0].id;
    return render();
  }
  if (a === 'codex-owned') {
    CODEX.ownedOnly = !CODEX.ownedOnly;
    const list = codexFiltered();
    if (list.length && !list.some(c => c.id === CODEX.selected)) CODEX.selected = list[0].id;
    return render();
  }
  if (a === 'codex-pick') { CODEX.selected = el.dataset.id; return render(); }
}
