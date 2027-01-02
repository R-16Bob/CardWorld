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
  claw_combo:    { tag: '专属技能 / 初始', from: '猫娘初始卡组；精英专属奖励、商店（70 金币，仅猫娘可购）', tip: '猫娘专属技能，不进通用池。2d4 期望 5.0、满点率 43.75%，猫娘敏捷 +3 后打 DC 8 命中率 62.5%；落空冷却变 3+2=5 回合。' },

  /* 敌人行为卡（战利品） */
  bounce_strike: { tag: '战利品', from: '击败史莱姆娘后缴获', tip: '消耗品武器：力量 1d4+1，可用 3 次。把史莱姆的弹跳撞击做成一次性黏液球；和敏捷装备一起打时按最高属性（敏捷）结算。' },
  slime_gel:     { tag: '战利品 / 商店', from: '击败史莱姆娘后缴获；商店（25 金币）', tip: '固定 +2 修正卡，比幸运符 +1 更强，但只有 2 次。拼高 DC（如精英 11）时很值。' },
  wolf_bite:     { tag: '战利品', from: '击败狼娘后缴获', tip: '消耗品武器「狼牙匕首」：敏捷 1d6+1，可用 2 次，期望 4.5。比飞镖（1d6×5）爆发高但次数少，适合开头几场战斗补输出。' },
  wolf_howl:     { tag: '战利品', from: '击败狼娘后缴获', tip: '消耗品物品「狼魂」：力量 1d4，命中后敌人防御 DC -2（2 回合），可用 2 次。打高防精英/首领时先手开破绽。' },
  venom_fang:    { tag: '战利品', from: '击败精英「蛛娘·夜歌」后缴获', tip: '消耗品武器「毒牙」：敏捷 1d6+2，可用 2 次，期望 5.5。猫娘敏捷 +3 后合计 8~12，单卡打 DC 11 需掷出 6 才命中（16.7%），适合和其他牌叠骰子一起打。' },
  charm_eye:     { tag: '通用技能 / 精英 / 商店', from: '精英专属奖励（第 4 张）；商店（75 金币）', tip: '通用技能，符合魅力通道规范：魅力 1d6、冷却 3。走魅惑通道 vs 敌人意志 DC 6~13；命中让敌人动摇：防御与意志 DC -2（2 回合）。猫娘魅力 2，单卡对史莱姆娘（意志 6）命中率 50%、其中暴击 16.7%，伤害期望仅 3.5——让猫娘多一种控制/魅惑手段，不是主输出。' },
  spider_silk:   { tag: '战利品 / 商店', from: '击败精英「蛛娘·夜歌」后缴获；商店（28 金币）', tip: '固定 +2 修正卡 ×3，比史莱姆凝胶次数更多，是冲击首领 DC 12 的稳健选择。' },
  charm_silk:    { tag: '战利品 / 商店', from: '击败精英「蛛娘·夜歌」后缴获；商店（32 金币）', tip: '消耗品魅力卡：魅力 1d6，可用 2 次，无附加效果。给非魅力角色补一张魅惑骰子；两颗以上魅力骰伤害只取最高一颗。' },
  dragon_breath: { tag: '稀有消耗品', from: '精英稀有奖励（第 4 张）', tip: '消耗品「龙息结晶」：智力 2d6+2，仅可用 1 次，期望 9.0、满点率 30.6%。一次性的高爆发道具，用完即离场。' },

  /* 商店 / 通用掉落 / 稀有掉落 */
  iron_claw:     { tag: '商店 / 掉落', from: '商店（40 金币）；通用掉落；事件「迷路的行商」大成功', tip: '力量 1d4，永久装备。猫娘力量 1 时收益一般，但可以和敏捷卡一起出，靠最高属性加值取敏捷 +3。' },
  long_sword:    { tag: '商店 / 掉落', from: '商店（55 金币）；通用掉落', tip: '力量 1d6，期望 3.5，永久装备。装备不占使用次数，牌组精简后是稳定的力量卡底盘。' },
  whetstone:     { tag: '商店 / 掉落', from: '商店（26 金币）；通用掉落', tip: '固定 +2 ×3，单次检定保底提分。适合把「差 1~2 点」的攻击变成命中。' },
  catnip_tea:    { tag: '商店 / 掉落', from: '商店（28 金币）；通用掉落', tip: '治疗 2+1d3，回复 3~5（期望 4.0），满点率 33.3%，比药水更稳。' },
  bandage:       { tag: '商店 / 掉落', from: '商店（24 金币）；通用掉落', tip: '治疗 1+1d4，回复 2~5（期望 3.5），满点率 25%，3 次。性价比较高的持续治疗。' },
  lucky_coin:    { tag: '商店 / 掉落', from: '商店（18 金币）；通用掉落', tip: '固定 +3 ×1，一次性保底。留给首领战的关键一击，能把命中率显著拉高。' },
  pounce:        { tag: '稀有消耗品', from: '精英稀有奖励（第 4 张）', tip: '消耗品武器「猎豹爪套」：敏捷 1d8，可用 2 次，期望 4.5、满点率 12.5%。上限比飞镖高，但只有 2 次。' },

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
  apprentice_staff: { tag: '商店', from: '商店（45 金币）', tip: '智力 1d8 ×4，期望 4.5、满点率 12.5%。次数最多的法杖，靠续航取胜；猫娘智力 +1，单卡偏看运气，适合与敏捷卡叠骰子。' },
  chant_staff:      { tag: '商店', from: '商店（50 金币）', tip: '智力 1d10 ×3，期望 5.5、满点率 10%。中段法杖，三次机会里赌一次高点。' },
  starlight_staff:  { tag: '商店', from: '商店（56 金币）', tip: '智力 1d12 ×2，期望 6.5、满点率 8.3%。上限最高的法杖，但满点极少、掷出 1 也很伤，留给关键回合。' },
  dragonword_staff: { tag: '商店', from: '商店（60 金币）', tip: '智力 2d6+2 ×1，期望 9.0、满点率 30.6%。一次性大法术：全游戏单卡最高期望之一，但只有一发。' },
  night_raid:    { tag: '稀有消耗品', from: '精英稀有奖励（第 4 张）', tip: '消耗品武器「夜行飞刃」：敏捷 1d6+1，可用 2 次，命中后敌人防御 DC -2（2 回合）。猫娘敏捷 +3 后单卡打 DC 8 命中率 50%，先手破绽后后续攻击更好中。' },
  star_shot:     { tag: '通用技能 / 精英 / 商店', from: '精英专属奖励（第 4 张）；商店（72 金币）', tip: '通用技能，按 GDD 4.1 智力轴（单颗、只加骰面）重塑：智力 1d10，无固定加值，冷却 3。期望 5.5；混搭敏捷装备时按最高属性结算，骰子池照样叠加。' },
  gale_flurry:   { tag: '通用技能 / 精英 / 商店', from: '精英专属奖励（第 4 张）；商店（68 金币）', tip: '通用技能，按 GDD 4.1 敏捷轴（降面加颗）：敏捷 3d2，冷却 3。期望 4.5，三颗骰子让满点率高达 87.5%——是卡特琳娜也能学的多骰高暴击输出手段。' },
  lullaby:       { tag: '通用技能 / 精英 / 商店', from: '精英专属奖励（第 4 张）；商店（78 金币）', tip: '通用技能（GDD 4.2 稀有强控例外）：魅力 2d3、冷却 5。单卡对意志 6 命中 88.9%；伤害只取最高一颗（期望约 2.4），换来命中后敌人下一次行动无法行动——可打断首领「蓄力 → 龙息」。' },
  charm_sachet:  { tag: '商店 / 掉落', from: '商店（30 金币）；通用掉落', tip: '魅力 1d6 ×2，无附加效果。骰面大所以不配控制：伤害只取最高一颗（期望 3.5），定位是给非魅力开局角色补一张稳定的魅惑骰子。' },
  dream_incense: { tag: '商店', from: '商店（42 金币）', tip: '魅力 2d3 ×1，命中后敌人意志 DC -1（2 回合）。点数大所以控制克制：只削意志、且只有 -1，用来给后续魅惑检定铺路。' },
  blood_rose:    { tag: '商店 / 掉落 / 初始', from: '卡特琳娜初始卡组（×2）；商店（38 金币）；通用掉落', tip: '魅力 2d3 ×2，无附加效果。骰面大、两颗骰子满点率高（55.6%），但魅力骰伤害只取最高一颗（期望约 2.4），是纯粹的魅惑伤害补充。' },
  parasol:       { tag: '专属初始装备', from: '卡特琳娜初始装备（唯一；魅力卡的装备例外，不进商店 / 掉落池）', tip: '魅力 1d5 永久装备（原本 1d6，前期命中太强已削）。卡特琳娜魅力 3 时对史莱姆娘（意志 6）命中 60%、其中暴击 20%；命中后目标下一次行动所有检定 -1（心悸）：敌方命中检定 -1，等于变相 +1 闪避；点数不大，控制也克制。' },
  blood_feast:   { tag: '专属技能', from: '卡特琳娜初始技能（不进通用池；精英专属奖励、商店仅卡特琳娜可见）', tip: '敏捷 2d3+2（原为 1d6，方差偏大改为 2+2d3），冷却 4（原为魅力、冷却 3）。走普通攻击通道 vs 防御 DC，期望伤害 6.0（4~8）、满点率 55.6%；卡特琳娜敏捷 +2 时打史莱姆娘（防御 8）命中 66.7%、狼娘（防御 10）33.3%、精英 / 首领（11 / 12）11.1%。命中后回复造成伤害一半的生命（向下取整）：伤害 6 回 3、暴击 9 回 4、暴击 12 回 6。与阳伞的魅惑控制搭配，一张走防御、一张走意志，是卡特琳娜的续航核心。' },
  dragon_ward:   { tag: '稀有消耗品', from: '精英稀有奖励（第 4 张）', tip: '消耗品治疗「龙鳞护石」：回复 2+1d6（3~8，期望 5.5），可用 2 次；大成功再 +2 → 10。技能只做为输出手段，治疗改为一次性道具。' },

  /* 特殊事件专属卡 */
  caravan_ledger: { tag: '事件专属', from: '特殊事件「裂隙商队」· 护送委托大成功', tip: '固定 +2 ×3 的修正卡，只加检定命中、不加伤害。比磨刀石（+2 ×3）来源更稳定，适合留给首领 DC 12 的关键检定；每次检定最多带 1 张修正卡。' },
  rune_lockblade: { tag: '事件专属装备', from: '特殊事件「封印兵器库」· 解开符纹锁成功 / 大成功', tip: '感知 1d8 永久装备，期望 4.5、满点率 12.5%。比商店的圣光法杖（感知 1d6）强一档，但需通过感知 DC 13 检定且失败反噬 −4 生命；注意装备槽只有 2 个，换装前先权衡现有装备。' },
  ash_elixir:     { tag: '事件专属', from: '特殊事件「灰烬炼金锅」· 以血催化成功 / 大成功', tip: '力量 1d8+1 消耗品 ×2，期望 5.5、满点率 12.5%。单卡爆发接近毒牙（1d6+2 ×2），可与高属性卡同出吃最高属性加值；免费检定但失败会 −3 生命。' },
};

let CODEX = null;

function initCodex() {
  CODEX = {
    tab: 'cards',                                 // 'cards' 卡牌图鉴 | 'events' 事件图鉴
    type: 'all', kind: 'all', attrs: [], ownedOnly: false,   // attrs 可多选；空数组 = 不按属性筛选
    selected: 'claw_boots',
    event: 'stone_gate',
    cards: Object.keys(CARD_DB).map(id => makeCard(id)).filter(Boolean),
    refDeck: {},
  };
}
initCodex();

/* —— 事件图鉴：出现规则与实战提示 —— */
const EVENT_META = {
  stone_gate: {
    tag: '必现事件',
    appear: '每局地图的第 1 个事件节点固定为「倒塌石门」，其余事件节点随机分配其他事件。',
    tip: '稳定获取幸运符（+1 修正卡）的渠道：成功得 1 张，大成功再追加 15 金币。不出牌仅靠属性（猫娘敏捷 3 / 卡特琳娜敏捷 2）都不足以通过 DC 9，记得先点选骰子牌再掷骰；牌组里有多张高期望攻击牌时，命中率非常可观。',
  },
  spring: {
    tag: '随机事件',
    appear: '随机出现在「倒塌石门」之外的事件节点。',
    tip: '体质 DC 8。失败只损失 1 点生命，风险很低；成功按幅度检定回复 2+1d4 生命，大成功回复 4+1d4。血量健康时收益一般，但白嫖一次恢复总是不亏，也可当作练手检定。',
  },
  merchant: {
    tag: '随机事件',
    appear: '随机出现在「倒塌石门」之外的事件节点。',
    tip: '魅力 DC 10：成功 +30 金币，失败 −10 金币；大成功额外送一张铁爪手套。卡特琳娜初始魅力 3 且自带多张魅力骰，最适合这个事件；猫娘魅力 2，可带 3 张高期望攻击牌 + 幸运符提高成功率。',
  },
  caravan: {
    tag: '特殊事件 · 双选项',
    appear: '随机出现在「倒塌石门」之外的事件节点（与其他事件共同洗牌分配）。',
    tip: '「买护符」无检定但要先有 30 金币，换立即回 14 血 + 永久生命上限 +4——残血时等于一次救命，满血时回血全部浪费（净亏）；「护送委托」智力 DC 12，成功 +40 金币、大成功再送事件专属「商队账本」，失败 −12 金币。金币 <30 时只能走检定；满血且缺钱时护送的正期望更优。',
  },
  armory: {
    tag: '特殊事件 · 双选项',
    appear: '随机出现在「倒塌石门」之外的事件节点（与其他事件共同洗牌分配）。',
    tip: '「搬钱箱」无检定、零风险 +20 金币；「解符纹锁」感知 DC 13，成功拿事件专属装备「符文锁刃」（感知 1d8，永久），大成功再 +18 金币，失败 −4 生命且钱箱被震飞。装备槽只有 2 个：若已装满更优装备，或当前血量偏低、感知骰不足，拿钱箱才是理性解；反之锁刃的长期价值远高于 20 金币。',
  },
  cauldron: {
    tag: '特殊事件 · 双选项',
    appear: '随机出现在「倒塌石门」之外的事件节点（与其他事件共同洗牌分配）。',
    tip: '「以血催化」体质 DC 13 且免费：成功得事件专属「灰烬秘药」（力量 1d8+1 ×2），大成功再 +15 金币，失败 −3 生命；「投金稳炼」无检定，花 25 金币换护盾「下次受伤 −4」+ 回复 10 血。血量健康或体质牌强时搏秘药；即将打精英/首领且残血、金币充裕时，护盾与即时回血能直接改变存活率。',
  },
};

/** 事件奖励格式化：卡牌可点击跳转到卡牌图鉴 */
function eventRewardHtml(outcome) {
  const chips = [];
  if (outcome.maxHp) chips.push(`<span class="codex-reward good">💚 生命上限 +${outcome.maxHp}</span>`);
  if (outcome.ward) chips.push(`<span class="codex-reward good">🛡️ 护身结界 −${outcome.ward} 伤害</span>`);
  if (outcome.card && CARD_DB[outcome.card]) {
    const c = CARD_DB[outcome.card];
    chips.push(`<button class="codex-reward link" data-act="codex-open-card" data-id="${outcome.card}" title="在卡牌图鉴中查看 ${c.name}">${c.icon || '🃏'} ${c.name}</button>`);
  }
  if (outcome.gold) chips.push(`<span class="codex-reward ${outcome.gold > 0 ? 'good' : 'bad'}">🪙 金币 ${outcome.gold > 0 ? '+' : ''}${outcome.gold}</span>`);
  if (outcome.hp) chips.push(`<span class="codex-reward ${outcome.hp > 0 ? 'good' : 'bad'}">❤️ 生命 ${outcome.hp > 0 ? '+' : ''}${outcome.hp}</span>`);
  if (outcome.heal) chips.push(`<span class="codex-reward good">💚 治疗 ${outcome.heal}（幅度检定）</span>`);
  return chips.length ? `<div class="ev-rewards">${chips.join('')}</div>` : '';
}

/** 事件参考成功率：取该角色初始卡组中期望最高的 3 张攻击牌 + 1 张修正牌（符合事件出牌上限） */
function eventRefOdds(evId, raceKey, check) {
  const race = RACES[raceKey];
  if (!CODEX.refDeck[raceKey]) {
    CODEX.refDeck[raceKey] = race.deck.map(id => Object.assign({}, CARD_DB[id], {
      id, uid: 'ref_' + raceKey + '_' + id, cdLeft: 0, equipped: true,
      uses: CARD_DB[id].uses != null ? CARD_DB[id].uses : null,
    }));
  }
  const cards = CODEX.refDeck[raceKey];
  const expectOf = c => {
    const f = parseFormula(c.dice);
    return f.groups.reduce((s, g) => s + g.count * dieExpect(g.sides), 0) + (c.bonus || 0) + f.flat;
  };
  const sel = cards.filter(c => c.kind === 'attack').sort((a, b) => expectOf(b) - expectOf(a)).slice(0, 3)
    .concat(cards.filter(c => c.kind === 'mod').sort((a, b) => (b.bonus || 0) - (a.bonus || 0)).slice(0, 1));
  const roll = buildCheck({ cards: sel, attrKey: check.attr, attrBonus: race.attrs[check.attr], dc: check.dc });
  return {
    key: raceKey, name: race.name, icon: race.icon, race,
    combo: sel.map(c => c.name).join(' + '), attrBonus: race.attrs[check.attr],
    hit: roll.hitProb, critHit: roll.critHitProb,
  };
}

/** 单个检定选项的详情（要求、分支、参考成功率） */
function viewCodexCheckBlock(check, success, crit, fail) {
  const attr = ATTRS[check.attr];
  const raceRefs = RACE_ORDER.filter(k => RACES[k]).map(k => eventRefOdds(null, k, check));
  const branch = (cls, label, outcome, extra = '') => `<div class="ev-branch ${cls}">
      <div class="ev-branch-head"><span class="ev-branch-label">${label}</span>${extra}</div>
      <p class="ev-branch-text">${outcome.text || ''}</p>
      ${eventRewardHtml(outcome)}
    </div>`;
  return `<h4>📐 检定要求</h4>
    <table class="tut-table">
      <tr><th>检定属性</th><td>${attr.icon} ${attr.name}（属性加值取角色该属性）</td></tr>
      <tr><th>目标值</th><td>DC <b>${check.dc}</b>，合计 ≥ DC 即成功（满点骰每颗 +1）</td></tr>
      <tr><th>出牌规则</th><td>最多 3 张攻击/技能卡 + 1 张修正卡；治疗卡不可用</td></tr>
    </table>
    <h4>🎯 结果分支</h4>
    ${branch('success', '成功', success)}
    ${branch('crit', '大成功', crit || success, '<span class="ev-branch-note">检定命中且至少一颗骰子掷出满点 · 覆盖成功并追加</span>')}
    ${branch('fail', '失败', fail)}
    <h4>📊 参考成功率（初始卡组）</h4>
    <div class="ev-ref-note">按事件出牌上限，自动选取该角色初始卡组期望最高的 3 张攻击牌 + 1 张修正牌计算：</div>
    ${raceRefs.map(r => `<div class="ev-ref-row">
      <div class="ev-ref-head">${r.icon} ${r.name} <small>${attr.name} +${r.attrBonus}</small></div>
      <div class="ev-ref-combo">${r.combo || '（无可出攻击牌）'}</div>
      <div class="ev-ref-odds">命中 <b>${(r.hit * 100).toFixed(1)}%</b><span>其中大成功 <b>${(r.critHit * 100).toFixed(1)}%</b></span></div>
    </div>`).join('')}
    <div class="ev-ref-warn">⚠️ 参考值假设可自由使用初始卡组中的全部牌（含未装备的装备）；实战中装备需先占用装备槽。不出牌仅靠属性对抗 DC ${check.dc}：${raceRefs.map(r => `${r.name} ${r.attrBonus >= check.dc ? '必定成功' : '必定失败（' + r.attrBonus + ' < ' + check.dc + '）'}`).join('；')}。</div>`;
}

/** 事件详情面板（兼容单检定旧事件与双选项特殊事件） */
function viewCodexEventDetail(id) {
  const ev = EVENTS[id];
  if (!ev) return '<div class="hint">选择一个事件查看详情</div>';
  const meta = EVENT_META[id] || { tag: '随机事件', appear: '', tip: '' };
  const opts = ev.options || [{ id: 'default', label: '进行检定', tag: ev.check.label, check: ev.check,
                                success: ev.success, fail: ev.fail, crit: ev.crit }];
  const parts = [`<div class="codex-detail-top ev-hero">
      <span class="ev-hero-icon">${ev.icon}</span>
      <div><div class="ev-hero-name">${ev.name}</div><div class="ev-hero-sub">${ev.special ? '特殊事件 · 二选一' : ev.check.label}</div></div>
    </div>
    <div class="codex-detail-info">
      <div class="codex-badge">${meta.tag}</div>
      <p class="ev-story">${ev.text}</p>
      <table class="tut-table"><tr><th>出现规则</th><td>${meta.appear}</td></tr></table>`];
  if (ev.decision) parts.push(`<div class="ev-decision">⚖️ <b>决策逻辑</b>：${ev.decision}</div>`);
  opts.forEach((o, i) => {
    const cost = (o.cost && o.cost.gold) || 0;
    parts.push(`<h4 class="ev-opt-heading">${'AB'[i] || i + 1} · ${o.label}<span class="ev-opt-tag ${o.check ? 'check' : 'safe'}">${o.tag}</span></h4>`);
    parts.push(`<p class="ev-branch-text">${o.desc}</p>`);
    if (cost) parts.push(`<div class="ev-cost">💰 代价：花费 ${cost} 金币（不足时该选项不可选）</div>`);
    if (o.check) parts.push(viewCodexCheckBlock(o.check, o.success, o.crit, o.fail));
    else parts.push(`<div class="ev-branch success"><div class="ev-branch-head"><span class="ev-branch-label">确定结果 · 无需检定</span></div>
      <p class="ev-branch-text">${o.immediate ? o.immediate.text : ''}</p>${eventRewardHtml(o.immediate || {})}</div>`);
  });
  parts.push(`<h4>💡 实战提示</h4><p class="codex-tip">${meta.tip}</p></div>`);
  return parts.join('');
}

/** 事件图鉴页 */
function viewCodexEvents() {
  const ids = Object.keys(EVENTS);
  const total = ids.length;
  const list = ids.map(id => {
    const ev = EVENTS[id];
    const meta = EVENT_META[id] || { tag: '随机事件' };
    const checkLabel = ev.options ? ev.options.map(o => o.check ? o.check.label : '无检定').join(' / ') : ev.check.label;
    return `<button class="codex-event-btn ${CODEX.event === id ? 'active' : ''}" data-act="codex-pick-event" data-id="${id}">
      <span class="ce-icon">${ev.icon}</span>
      <span class="ce-main">
        <span class="ce-top"><b>${ev.name}</b><i class="ce-tag">${meta.tag}</i></span>
        <span class="ce-check">${checkLabel}</span>
        <span class="ce-text">${ev.text}</span>
      </span>
      <span class="ce-arrow">→</span>
    </button>`;
  }).join('');
  return `<div class="codex-body codex-events-body">
    <div class="codex-events">
      <div class="codex-events-tip">每局地图会生成若干事件节点：第 1 个固定为「倒塌石门」，其余事件随机分配。特殊事件提供两个各有代价与上限的选项，点击查看详情与参考成功率。</div>
      ${list}
      <div class="codex-events-count">共 ${total} 个事件</div>
    </div>
    <aside class="codex-detail ev-detail">${viewCodexEventDetail(CODEX.event)}</aside>
  </div>`;
}

/** 卡牌图鉴页（原筛选 + 网格 + 详情） */
function viewCodexCards() {
  const list = codexFiltered();
  const total = CODEX.cards.length;
  const ownedKinds = CODEX.cards.filter(c => ownedCount(c.id) > 0).length;
  const ownedCards = G && G.player ? G.player.deck.length : 0;
  const tabs = (items, field, cur) => items.map(([v, label]) =>
    `<button class="codex-tab ${cur === v ? 'active' : ''}" data-act="codex-filter" data-field="${field}" data-v="${v}">${label}</button>`).join('');

  const attrTabs = CODEX_ATTR_TABS.map(([v, label]) =>
    `<button class="codex-tab ${CODEX.attrs.includes(v) ? 'active' : ''}" data-act="codex-attr" data-v="${v}">${label}</button>`).join('');
  const grid = list.length
    ? list.map(c => `<div class="codex-cell">${viewCard(c, {
        action: 'codex-pick', id: c.id, selected: CODEX.selected === c.id, small: true,
        price: c.price,
      })}${ownedCount(c.id) ? `<span class="codex-owned">持有 ×${ownedCount(c.id)}</span>` : ''}</div>`).join('')
    : `<div class="codex-empty">没有符合条件的卡牌，试试放宽筛选。</div>`;

  return `<div class="codex-filters">
      <div class="codex-filter-row"><span>类型</span>${tabs(CODEX_TYPE_TABS, 'type', CODEX.type)}</div>
      <div class="codex-filter-row"><span>用途</span>${tabs(CODEX_KIND_TABS, 'kind', CODEX.kind)}</div>
      <div class="codex-filter-row"><span title="可多选，按「或」匹配；未选任何属性 = 全部；修正卡归「全属性」，只在选中全属性时显示">属性</span>${attrTabs}${CODEX.attrs.length ? '<button class="codex-tab codex-attr-clear" data-act="codex-attr-clear">清除属性筛选</button>' : ''}</div>
      <div class="codex-filter-row"><span>显示</span>
        <button class="codex-tab ${CODEX.ownedOnly ? 'active' : ''}" data-act="codex-owned">仅看已持有</button>
        <span class="codex-count">当前显示 ${list.length} / ${total} 张</span>
      </div>
    </div>
    <div class="codex-body">
      <div class="codex-grid">${grid}</div>
      <aside class="codex-detail">${viewCodexDetail(CODEX.selected)}</aside>
    </div>`;
}

/** 计算一张卡在「猫娘当前属性 / 史莱姆娘参考 DC」场景下的数值 */
function codexStats(def) {
  const f = parseFormula(def.dice);
  const sides = [];
  f.groups.forEach(g => { for (let i = 0; i < g.count; i++) sides.push(g.sides); });
  const flat = f.flat + (def.bonus || 0);
  const isCharm = def.kind === 'attack' && def.attr === 'cha';
  const dice = sides.map(s => ({ sides: s }));                     // 判定与普通骰一致，无优势骰
  const expect = dice.reduce((s, d) => s + dieExpect(d.sides), 0) + flat;
  const damageExpect = isCharm ? maxDiceExpect(sides) + flat : expect;   // 魅力伤害：只取最高一颗
  const crit = critProbabilityDice(dice);
  const attrs = (G && G.player && G.player.attrs) ? G.player.attrs : (RACES[(G && G.race) || 'catgirl'] || RACES.catgirl).attrs;
  const attrBonus = def.attr && def.attr !== ATTR_ALL ? (attrs[def.attr] || 0) : 0;
  const refDC = isCharm ? ENEMIES.slime.will : 8;                   // 魅力卡参考意志 DC 6，其他卡参考防御 DC 8
  const odds = (def.kind === 'attack' && sides.length)
    ? hitOddsDice(dice, flat + attrBonus, refDC)
    : null;
  const sideCount = {};
  sides.forEach(x => { sideCount[x] = (sideCount[x] || 0) + 1; });
  const maxSides = Object.keys(sideCount).map(Number).sort((a, b) => b - a);
  const diceLabel = maxSides.map(k => `${sideCount[k]}d${k}`).join(' + ');
  return { sides, flat, expect, damageExpect, crit, hitVsRef: odds ? odds.hit : null, critHitVsRef: odds ? odds.critHit : null, attrBonus, isCharm, refDC, diceLabel, maxSides };
}

function ownedCount(id) {
  if (!G || !G.player || !G.player.deck) return 0;
  return G.player.deck.filter(c => c.id === id).length;
}

function codexFiltered() {
  return CODEX.cards.filter(c => {
    if (CODEX.type !== 'all' && c.type !== CODEX.type) return false;
    if (CODEX.kind !== 'all' && c.kind !== CODEX.kind) return false;
    if (CODEX.attrs.length) {
      // 多选按「或」精确匹配：选了力量就只出力量卡；修正卡只在校验选中「全属性」时出现
      if (!CODEX.attrs.includes(c.attr)) return false;
    }
    if (CODEX.ownedOnly && !ownedCount(c.id)) return false;
    return true;
  });
}

const CODEX_TYPE_TABS = [['all', '全部'], ['equip', '🔵 装备'], ['consumable', '🟢 消耗品'], ['skill', '🩷 技能']];
const CODEX_KIND_TABS = [['all', '全部用途'], ['attack', '攻击'], ['mod', '修正'], ['heal', '治疗']];
const CODEX_ATTR_TABS = ATTR_ORDER.map(k => [k, `${ATTRS[k].icon} ${ATTRS[k].name}`])
  .concat([[ATTR_ALL, `${ATTR_ALL_INFO.icon} ${ATTR_ALL_INFO.name}`]]);

/** 图鉴弹窗：卡牌 / 事件双页签 + 左侧列表 + 右侧详情 */
function viewCodex() {
  const tab = CODEX.tab === 'events' ? 'events' : 'cards';
  const cardTotal = CODEX.cards.length;
  const eventTotal = Object.keys(EVENTS).length;
  const ownedKinds = CODEX.cards.filter(c => ownedCount(c.id) > 0).length;
  const ownedCards = G && G.player ? G.player.deck.length : 0;
  const headTitle = tab === 'events'
    ? `❓ 事件图鉴 <small>共 ${eventTotal} 个 · 1 个必现 + ${eventTotal - 1} 个随机事件</small>`
    : `🃏 卡牌图鉴 <small>共 ${cardTotal} 张 · 已持有 ${ownedKinds} 种 / ${ownedCards} 张</small>`;
  const headSub = tab === 'events'
    ? '点击任意事件查看检定要求、成功 / 大成功 / 失败结果与初始卡组参考成功率'
    : '点击任意卡牌查看公式拆解、期望、满点率、获取途径与实战提示';
  return `<div class="modal-mask"><div class="modal codex-modal">
    <div class="codex-head">
      <div><h3>${headTitle}</h3>
        <div class="codex-sub">${headSub}</div></div>
      <button class="btn small" data-act="close-modal">关闭 ✕</button>
    </div>
    <div class="codex-modes" role="tablist">
      <button class="codex-mode ${tab === 'cards' ? 'active' : ''}" data-act="codex-tab" data-tab="cards" role="tab" aria-selected="${tab === 'cards'}">🃏 卡牌图鉴<small>${cardTotal} 张</small></button>
      <button class="codex-mode ${tab === 'events' ? 'active' : ''}" data-act="codex-tab" data-tab="events" role="tab" aria-selected="${tab === 'events'}">❓ 事件图鉴<small>${eventTotal} 个</small></button>
    </div>
    ${tab === 'events' ? viewCodexEvents() : viewCodexCards()}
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
  const attrName = def.attr && attrInfo(def.attr) ? attrInfo(def.attr).name : '';
  const formulaLabel = def.kind === 'mod' ? `+${def.bonus}（固定加值 · 视为${attrName}）`
    : def.kind === 'heal' ? `${def.bonus || 0}+${def.dice}（幅度检定 · ${attrName}）`
    : `${def.dice || '—'}${def.bonus ? `+${def.bonus}` : ''}${attrName ? ` · ${attrName}检定` : ''}${s.isCharm ? '（魅力通道）' : ''}`;
  const critText = s.sides.length
    ? `${Math.round(s.crit * 100)}%（任一骰满点：${s.diceLabel} 中至少一颗掷出 ${s.maxSides.join(' 或 ')}）`
    : '不掷骰，无大成功';
  const hitText = s.hitVsRef == null ? '—' : `${Math.round(s.hitVsRef * 100)}%`;
  const critHitText = s.critHitVsRef == null ? '—' : `${Math.round(s.critHitVsRef * 100)}%`;
  return `<div class="codex-detail-top">${viewCard(c, { small: true })}</div>
    <div class="codex-detail-info">
      <div class="codex-badge">${origin.tag}</div>
      <h4>📐 数值拆解</h4>
      <table class="tut-table">
        <tr><th>公式</th><td><span class="tut-code">${formulaLabel}</span></td></tr>
        <tr><th>骰子</th><td>${s.sides.length ? (s.diceLabel + (s.isCharm ? '（判定无优势；伤害只取最高一颗）' : '')) : '无（固定加值）'}</td></tr>
        <tr><th>期望</th><td>${s.isCharm
          ? `<b>${s.expect.toFixed(1)}</b> 点（命中检定骰子期望，不含属性加值）<br><b>${s.damageExpect.toFixed(1)}</b> 点（伤害，魅力骰只取最高一颗）`
          : `<b>${s.expect.toFixed(1)}</b>${def.kind === 'attack' ? ' 点（不含属性加值）' : ''}`}</td></tr>
        <tr><th>满点率（大成功）</th><td>${critText}</td></tr>
        ${def.kind === 'attack' ? `<tr><th>参考命中率</th><td>${hitText} <small>（含满点加值，其中暴击 ${critHitText}；以 ${ATTRS[def.attr || 'str'].name} +${s.attrBonus} 对抗${s.isCharm ? '意志' : '防御'} DC ${s.refDC} 单卡计算）</small></td></tr>` : ''}
        <tr><th>代价</th><td>${cost}</td></tr>
        <tr><th>售价</th><td>🪙 ${def.price}</td></tr>
        <tr><th>获取途径</th><td>${origin.from}</td></tr>
        <tr><th>当前持有</th><td>${ownedCount(def.id) ? `<b>${ownedCount(def.id)} 张</b>` : '未持有'}</td></tr>
      </table>
      ${def.kind === 'attack' ? `<p class="codex-hitnote">⚠️ 参考命中率是<b>仅打这一张卡</b>${s.isCharm ? '对抗史莱姆娘意志 DC 6' : '对抗 DC 8'}的结果（已含满点加值：每颗满点骰 +1）；实战通常组合多张卡，例如「豹爪靴 + 小刀 + 幸运符」合计命中率 <b>75%</b>、其中暴击 <b>62.5%</b>。${s.isCharm ? '<br>💗 魅力通道规则：选中任意魅力卡后只能对抗敌人<b>意志 DC</b>，属性加值固定用<b>魅力</b>；所有所选骰子参与命中（<b>没有优势骰</b>），但伤害阶段<b>魅力骰只计最高一颗</b>，其他属性骰照常相加。' : ''}</p>` : ''}
      <h4>💡 实战提示</h4>
      <p class="codex-tip">${origin.tip}</p>
      <p class="codex-desc">${def.desc}</p>
    </div>`;
}

function handleCodexAction(el) {
  if (!CODEX) initCodex();
  const a = el.dataset.act;
  if (a === 'codex-tab') {
    CODEX.tab = el.dataset.tab === 'events' ? 'events' : 'cards';
    return render();
  }
  if (a === 'codex-pick-event') { CODEX.event = el.dataset.id; return render(); }
  if (a === 'codex-open-card') {
    const id = el.dataset.id;
    if (!CARD_DB[id]) return;
    CODEX.tab = 'cards';
    CODEX.type = 'all'; CODEX.kind = 'all'; CODEX.attrs = []; CODEX.ownedOnly = false;
    CODEX.selected = id;
    return render();
  }
  if (a === 'codex-filter') {
    CODEX[el.dataset.field] = el.dataset.v;
    const list = codexFiltered();
    if (list.length && !list.some(c => c.id === CODEX.selected)) CODEX.selected = list[0].id;
    return render();
  }
  if (a === 'codex-attr') {
    const v = el.dataset.v;
    const i = CODEX.attrs.indexOf(v);
    if (i >= 0) CODEX.attrs.splice(i, 1); else CODEX.attrs.push(v);
    const list = codexFiltered();
    if (list.length && !list.some(c => c.id === CODEX.selected)) CODEX.selected = list[0].id;
    return render();
  }
  if (a === 'codex-attr-clear') {
    CODEX.attrs = [];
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
