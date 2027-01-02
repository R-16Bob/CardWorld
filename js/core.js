/* ===== 1. 工具函数  2. 数据定义  3. 骰子引擎  4. 检定引擎 ===== */
/* ============ 1. 工具函数 ============ */
const $ = (sel, root = document) => root.querySelector(sel);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));   // 骰子随机源
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function weightedPick(pairs) {                 // pairs: [[值, 权重], ...]
  const total = pairs.reduce((s, p) => s + p[1], 0);
  let r = Math.random() * total;
  for (const [v, w] of pairs) { if ((r -= w) < 0) return v; }
  return pairs[pairs.length - 1][0];
}

/* ============ 2. 数据定义 ============ */

/* 六属性 */
const ATTRS = {
  str: { name: '力量', icon: '💪' },
  dex: { name: '敏捷', icon: '🐾' },
  con: { name: '体质', icon: '🛡️' },
  int: { name: '智力', icon: '📘' },
  wis: { name: '感知', icon: '👁️' },
  cha: { name: '魅力', icon: '💗' },
};
const ATTR_ORDER = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const ATTR_ALL = 'all';                                // 修正卡：视为全部属性
const ATTR_ALL_INFO = { name: '全属性', icon: '✨' };
/** 卡牌属性展示：普通卡返回六属性之一；修正卡返回「全属性」 */
function attrInfo(attr) { return attr === ATTR_ALL ? ATTR_ALL_INFO : (ATTRS[attr] || null); }

const TYPE_LABEL = { equip: '装备', consumable: '消耗品', skill: '技能', basic: '基础动作' };
const KIND_LABEL = { attack: '攻击', heal: '治疗', mod: '修正', passive: '被动' };

/* 卡牌库
 * type : equip 永久装备（同时最多装备 EQUIP_SLOTS 件，只有已装备的会出现在手牌）
 *      | consumable 消耗品（有使用次数，无携带上限；敌人掉落以消耗品为主）
 *      | skill 技能卡（冷却，永不消失；无携带上限，但数量稀少，是角色的稳定输出手段）
 * kind : attack 攻击/技能骰 | heal 治疗（幅度检定，归属体质 con）| mod 修正卡（只加检定，不加伤害，视为全部属性 all）
 * dice : 提供的骰子公式（如 '2d4'）；bonus : 固定加值
 * uses : 消耗品使用次数；cd : 技能冷却回合数
 * special : 命中后的额外效果（expose 破绽 / weaken 动摇 / charm 魅惑）
 * exclusive : 角色专属（'catgirl' / 'katerina'）：不进通用池，只在精英专属奖励与商店出现
 * 通用技能规范：必须符合 GDD 4.1 / 4.2 的属性特性——敏捷走多骰轴、智力走单颗大骰面轴、魅力走魅力通道；
 * 不符合的旧技能一律转为消耗品（敌人招式 = 一次性道具）。
 * 魅力卡（attr: 'cha'）只允许出现在技能卡与消耗品中（特殊初始装备除外）；
 * 它们有更大的骰面（1d6 / 2d3），但走魅惑通道时伤害只计最高一颗魅力骰。
 */
const CARD_DB = {
  /* —— 猫娘初始卡 —— */
  claw_boots:  { name: '豹爪靴',   type: 'equip',      kind: 'attack', attr: 'dex', dice: '1d4', icon: '🥾', price: 45, desc: '敏捷检定 1d4。永久装备。' },
  knife:       { name: '小刀',     type: 'equip',      kind: 'attack', attr: 'dex', dice: '1d2', icon: '🔪', price: 25, desc: '敏捷检定 1d2。面数小，满点（大成功）概率高。' },
  lucky_charm: { name: '幸运符',   type: 'consumable', kind: 'mod', attr: 'all',    bonus: 1, uses: 3, icon: '🍀', price: 20, desc: '检定 +1（只加检定，不加伤害）。' },
  potion:      { name: '药水',     type: 'consumable', kind: 'heal', attr: 'con',   dice: '1d2', bonus: 1, uses: 2, icon: '🧪', price: 22, desc: '回复 1+1d2 生命（幅度检定）。' },
  dart:        { name: '飞镖',     type: 'consumable', kind: 'attack', attr: 'dex', dice: '1d6', uses: 5, icon: '🎯', price: 30, desc: '敏捷检定 1d6。' },
  claw_combo:  { name: '猫爪连击', type: 'skill',      kind: 'attack', attr: 'dex', dice: '2d4', cd: 3, icon: '🐾', price: 70, exclusive: 'catgirl', desc: '敏捷检定 2d4。猫娘专属技能，冷却 3 回合，永不消失。' },

  /* —— 战利品（敌人掉落：以消耗品为主，敌人招式被做成一次性道具） —— */
  bounce_strike: { name: '弹跳黏液球', type: 'consumable', kind: 'attack', attr: 'str', dice: '1d4', bonus: 1, uses: 3, icon: '🟢', price: 30, desc: '把史莱姆的黏液团成弹力球，砸出去会弹跳撞击。力量检定 1d4+1，可用 3 次。' },
  slime_gel:     { name: '史莱姆凝胶', type: 'consumable', kind: 'mod', attr: 'all',    bonus: 2, uses: 2, icon: '🧴', price: 25, desc: '检定 +2（只加检定）。' },
  wolf_bite:     { name: '狼牙匕首',   type: 'consumable', kind: 'attack', attr: 'dex', dice: '1d6', bonus: 1, uses: 2, icon: '🗡️', price: 40, desc: '用狼娘的獠牙磨成的匕首，锋利却容易崩口。敏捷检定 1d6+1，可用 2 次。' },
  wolf_howl:     { name: '狼魂',       type: 'consumable', kind: 'attack', attr: 'str', dice: '1d4', uses: 2, icon: '🐺', price: 35, special: 'expose', desc: '封存了狼娘战意的一次性魂火，掷出时仿佛响起震慑林间的咆哮。力量检定 1d4，命中后敌人防御 DC -2（2 回合），可用 2 次。' },
  venom_fang:    { name: '毒牙',       type: 'consumable', kind: 'attack', attr: 'dex', dice: '1d6', bonus: 2, uses: 2, icon: '🕷️', price: 50, desc: '从蛛娘身上取下的淬毒獠牙，一击致命却容易碎裂。敏捷检定 1d6+2，可用 2 次。' },
  charm_eye:     { name: '魅惑之瞳',   type: 'skill',      kind: 'attack', attr: 'cha', dice: '1d6', cd: 3, icon: '💗', price: 75, special: 'weaken', desc: '魅力检定 1d6。通用技能：命中后敌人动摇——防御 DC -2、意志 DC -2（2 回合）。冷却 3 回合。' },
  spider_silk:   { name: '蛛丝',       type: 'consumable', kind: 'mod', attr: 'all',    bonus: 2, uses: 3, icon: '🕸️', price: 28, desc: '检定 +2（只加检定）。' },
  charm_silk:    { name: '迷情蛛丝',   type: 'consumable', kind: 'attack', attr: 'cha', dice: '1d6', uses: 2, icon: '🪢', price: 32, desc: '蛛娘吐出的迷情丝团，掷出时散成惑人的香雾。魅力检定 1d6，可用 2 次。' },
  dragon_breath: { name: '龙息结晶',   type: 'consumable', kind: 'attack', attr: 'int', dice: '2d6', bonus: 2, uses: 1, icon: '🔥', price: 65, desc: '封存了龙娘吐息的一枚赤红结晶，砸碎时炸出烈焰。智力检定 2d6+2，仅可用 1 次。' },

  /* —— 商店 / 通用掉落 —— */
  iron_claw:   { name: '铁爪手套', type: 'equip',      kind: 'attack', attr: 'str', dice: '1d4', icon: '🧤', price: 40, desc: '力量检定 1d4。永久装备。' },
  long_sword:  { name: '长剑',     type: 'equip',      kind: 'attack', attr: 'str', dice: '1d6', icon: '⚔️', price: 55, desc: '力量检定 1d6。永久装备。' },
  whetstone:   { name: '磨刀石',   type: 'consumable', kind: 'mod', attr: 'all',    bonus: 2, uses: 3, icon: '🪨', price: 26, desc: '检定 +2（只加检定）。' },
  catnip_tea:  { name: '猫薄荷茶', type: 'consumable', kind: 'heal', attr: 'con',   dice: '1d3', bonus: 2, uses: 2, icon: '🍵', price: 28, desc: '回复 2+1d3 生命。' },
  bandage:     { name: '绷带',     type: 'consumable', kind: 'heal', attr: 'con',   dice: '1d4', bonus: 1, uses: 3, icon: '🩹', price: 24, desc: '回复 1+1d4 生命。' },
  lucky_coin:  { name: '幸运金币', type: 'consumable', kind: 'mod', attr: 'all',    bonus: 3, uses: 1, icon: '🪙', price: 18, desc: '检定 +3（只加检定）。' },
  pounce:      { name: '猎豹爪套', type: 'consumable', kind: 'attack', attr: 'dex', dice: '1d8', uses: 2, icon: '🐆', price: 45, desc: '浸过猎豹气息的爪套，扑击时爆发出惊人的速度。敏捷检定 1d8，可用 2 次。' },

  /* —— 扩展卡池：装备 —— */
  shadow_cloak: { name: '猫影斗篷', type: 'equip', kind: 'attack', attr: 'dex', dice: '1d6', icon: '🧥', price: 62, desc: '敏捷检定 1d6。永久装备，行动时悄无声息。' },
  holy_staff:   { name: '圣光法杖', type: 'equip', kind: 'attack', attr: 'wis', dice: '1d6', icon: '🪄', price: 60, desc: '感知检定 1d6。永久装备。' },
  rune_orb:     { name: '符文宝珠', type: 'equip', kind: 'attack', attr: 'int', dice: '1d6', icon: '🔮', price: 58, desc: '智力检定 1d6。永久装备。' },
  wolf_fang:    { name: '狼牙护符', type: 'equip', kind: 'attack', attr: 'str', dice: '1d4', bonus: 1, icon: '📿', price: 52, desc: '力量检定 1d4+1。永久装备，狼娘的战利品。' },

  /* —— 扩展卡池：消耗品 —— */
  flame_flask:  { name: '火焰瓶',   type: 'consumable', kind: 'attack', attr: 'int', dice: '2d4', uses: 2, icon: '🔥', price: 38, desc: '智力检定 2d4。投出后炸开一团火焰。' },
  thunder_stone:{ name: '雷击石',   type: 'consumable', kind: 'attack', attr: 'wis', dice: '1d8', bonus: 1, uses: 2, icon: '⚡', price: 36, desc: '感知检定 1d8+1。' },
  slime_acid:   { name: '黏液酸弹', type: 'consumable', kind: 'attack', attr: 'int', dice: '1d6', uses: 3, icon: '🫧', price: 30, desc: '智力检定 1d6。史莱姆娘黏糊糊的酸液弹。' },
  moon_dew:     { name: '月露',     type: 'consumable', kind: 'heal', attr: 'con', dice: '1d4', bonus: 2, uses: 2, icon: '🌙', price: 30, desc: '回复 2+1d4 生命（幅度检定）。' },
  flash_powder: { name: '闪光粉',   type: 'consumable', kind: 'mod', attr: 'all', bonus: 1, uses: 4, icon: '✨', price: 22, desc: '检定 +1（只加检定，4 次）。' },

  /* —— 魅力消耗品：非魅力开局角色也能把魅惑当补充手段 —— */
  charm_sachet: { name: '迷情香囊', type: 'consumable', kind: 'attack', attr: 'cha', dice: '1d6', uses: 2, icon: '🎀', price: 30, desc: '魅力检定 1d6。无附加效果——点数大，纯粹的魅惑补充手段。可用 2 次。' },
  dream_incense:{ name: '梦境薰香', type: 'consumable', kind: 'attack', attr: 'cha', dice: '2d3', uses: 1, icon: '🕯️', price: 42, special: 'willBreak', desc: '魅力检定 2d3。命中后敌人意志 DC -1（2 回合）。仅 1 次。' },
  blood_rose:   { name: '血色蔷薇', type: 'consumable', kind: 'attack', attr: 'cha', dice: '2d3', uses: 2, icon: '🌹', price: 38, desc: '魅力检定 2d3。无附加效果——点数大、纯粹的魅惑伤害。可用 2 次。' },

  /* —— 卡特琳娜专属初始卡（不进商店 / 掉落池） —— */
  parasol:      { name: '阳伞',   type: 'equip', kind: 'attack', attr: 'cha', dice: '1d5', icon: '🌂', price: 60, special: 'daze', exclusive: 'katerina', desc: '魅力检定 1d5。命中后目标心悸——下一次行动所有检定 -1。永久装备（卡特琳娜专属初始装备）。' },
  blood_feast:  { name: '血之盛宴', type: 'skill', kind: 'attack', attr: 'dex', dice: '2d3', bonus: 2, cd: 4, icon: '🩸', price: 80, special: 'lifesteal', exclusive: 'katerina', desc: '敏捷检定 2d3+2。命中后回复造成伤害一半的生命（向下取整）。冷却 4 回合（卡特琳娜专属技能）。' },

  /* —— 智力消耗法杖：越强次数越少 —— */
  apprentice_staff: { name: '学徒法杖', type: 'consumable', kind: 'attack', attr: 'int', dice: '1d8',  uses: 4, icon: '🪄', price: 45, desc: '智力检定 1d8，可用 4 次。次数最多的入门法杖。' },
  chant_staff:      { name: '咏唱法杖', type: 'consumable', kind: 'attack', attr: 'int', dice: '1d10', uses: 3, icon: '🪄', price: 50, desc: '智力检定 1d10，可用 3 次。' },
  starlight_staff:  { name: '星辉法杖', type: 'consumable', kind: 'attack', attr: 'int', dice: '1d12', uses: 2, icon: '🪄', price: 56, desc: '智力检定 1d12，可用 2 次。上限高，满点率低。' },
  dragonword_staff: { name: '龙语法杖', type: 'consumable', kind: 'attack', attr: 'int', dice: '2d6', bonus: 2, uses: 1, icon: '🪄', price: 60, desc: '智力检定 2d6+2，仅可用 1 次。一次性大法术。' },

  /* —— 扩展卡池：通用技能（仅精英专属奖励 / 商店；必须符合属性特性 4.1 / 4.2） —— */
  night_raid:   { name: '夜行飞刃', type: 'consumable', kind: 'attack', attr: 'dex', dice: '1d6', bonus: 1, uses: 2, icon: '🌒', price: 42, special: 'expose', desc: '淬了夜色的薄刃，出手无声。敏捷检定 1d6+1，命中后敌人防御 DC -2（2 回合），可用 2 次。' },
  star_shot:    { name: '星屑连射', type: 'skill', kind: 'attack', attr: 'int', dice: '1d10', cd: 3, icon: '🌟', price: 72, desc: '智力检定 1d10。通用技能：单颗大骰面、不加固定值，是智力型的稳定输出手段。冷却 3 回合。' },
  gale_flurry:  { name: '疾风连刺', type: 'skill', kind: 'attack', attr: 'dex', dice: '3d2', cd: 3, icon: '🌪️', price: 68, desc: '敏捷检定 3d2。通用技能：三颗低面骰、满点率高，是最容易打出暴击的敏捷输出手段。冷却 3 回合。' },
  lullaby:      { name: '安眠曲',   type: 'skill', kind: 'attack', attr: 'cha', dice: '2d3', cd: 5, icon: '🎵', price: 78, special: 'charm', desc: '魅力检定 2d3。通用技能：命中则敌人下一次行动无法行动（跳过其紧接着的敌方回合）。冷却 5 回合。' },
  dragon_ward:  { name: '龙鳞护石', type: 'consumable', kind: 'heal', attr: 'con', dice: '1d6', bonus: 2, uses: 2, icon: '🛡️', price: 48, desc: '龙娘褪下的鳞片磨成护石，握紧时暖流涌遍全身。回复 2+1d6 生命，可用 2 次。' },

  /* —— 特殊事件专属卡（只由对应事件的检定分支获得，不进商店 / 常规掉落池） —— */
  caravan_ledger: { name: '商队账本', type: 'consumable', kind: 'mod', attr: 'all', bonus: 2, uses: 3, icon: '📒', price: 28, desc: '裂隙商队记满暗号的账本。检定 +2（只加检定，不加伤害），可用 3 次。事件「裂隙商队」专属。' },
  rune_lockblade: { name: '符文锁刃', type: 'equip', kind: 'attack', attr: 'wis', dice: '1d8', icon: '🗝️', price: 68, desc: '从封印兵器库解下的符纹短刃，刃脊刻着旧时代的锁印。感知检定 1d8。永久装备，事件「封印兵器库」专属。' },
  ash_elixir:     { name: '灰烬秘药', type: 'consumable', kind: 'attack', attr: 'str', dice: '1d8', bonus: 1, uses: 2, icon: '⚗️', price: 48, desc: '以鲜血催化的炼金秘药，掷出时炸开灰烬热浪。力量检定 1d8+1，可用 2 次。事件「灰烬炼金锅」专属。' },
};

/* 种族被动（不占牌组，带冷却） */
const PASSIVES = {
  nine_lives: { name: '九命', icon: '🐾', cd: 8, desc: '受到致命伤害时免死一次（保留 1 点生命），冷却 8 回合。' },
};

/* 种族（扩展新种族：加一条数据即可） */
const RACES = {
  catgirl: {
    name: '猫娘', icon: '🐱', img: 'hero', title: '流浪的猫族剑士',
    hp: 36,
    attrs: { str: 1, dex: 3, con: 1, int: 1, wis: 2, cha: 2 },
    gold: 20,
    deck: ['claw_boots', 'knife', 'lucky_charm', 'potion', 'dart', 'claw_combo'],
    passives: ['nine_lives'],
    blurb: '敏捷连击 · 小刀暴击',
    preview: '敏捷 3 / 感知 2 / 魅力 2 / 其余 1',
    desc: '流派：敏捷多骰暴击。<br>初始牌组：豹爪靴、小刀、幸运符 ×3、药水 ×2、飞镖 ×5、猫爪连击。被动「九命」：致命伤害免死一次（冷却 8 回合）。',
  },
  katerina: {
    name: '卡特琳娜', icon: '🌂', img: 'katerina', title: '撑阳伞的吸血鬼千金',
    hp: 34,
    attrs: { str: 1, dex: 2, con: 1, int: 1, wis: 2, cha: 3 },
    gold: 20,
    deck: ['parasol', 'charm_eye', 'blood_feast', 'dart', 'blood_rose', 'potion'],
    passives: [],
    blurb: '高魅力 · 阳伞压制 · 吸血',
    preview: '魅力 3 / 敏捷 2 / 感知 2 / 其余 1',
    desc: '流派：魅力魅惑与吸血续航。<br>初始牌组：阳伞（魅力 1d5，命中使对方下一次行动检定 -1）、魅惑之瞳、血之盛宴（敏捷 2d3+2，命中回复伤害一半生命）、飞镖 ×5、血色蔷薇 ×2、药水 ×2。',
  },
};
const RACE_ORDER = ['catgirl', 'katerina'];

/* 敌人
 * hp / dc（防御 DC） / will（意志 DC，魅力抗性） / attr（命中检定使用的属性加值）
 * 意志 DC 设计：普通敌人略占便宜（低于防御）、会用魅惑的敌人更高、首领最高
 * behaviors : 3~6 张行为卡，每回合翻一张；pattern: 'shuffle' 洗牌 | 'cycle' 固定节奏
 * loot      : 击败后可缴获的卡牌（普通敌人只掉消耗品 / 装备；技能只在精英专属奖励与商店出现）
 */
const ENEMIES = {
  slime: {
    name: '史莱姆娘', title: '黏糊糊的通道守卫', icon: '🟢', img: 'slime', tier: 'normal',
    hp: 20, dc: 8, will: 6, attr: { key: 'str', name: '力量', value: 5 },
    behaviors: [
      { name: '弹跳撞击', type: 'attack', dice: '1d4', bonus: 1, icon: '🟢', desc: '命中检定 vs 你的闪避 DC' },
      { name: '黏液包裹', type: 'debuff', effect: { atkPenalty: 2 }, icon: '🧪', desc: '你下一次行动的命中检定 -2' },
      { name: '弹跳撞击', type: 'attack', dice: '1d4', bonus: 1, icon: '🟢', desc: '命中检定 vs 你的闪避 DC' },
      { name: '黏液包裹', type: 'debuff', effect: { atkPenalty: 2 }, icon: '🧪', desc: '你下一次行动的命中检定 -2' },
    ],
    loot: ['bounce_strike', 'slime_gel', 'slime_acid'], gold: [10, 16],
  },
  wolf: {
    name: '狼娘', title: '林间的猎手', icon: '🐺', img: 'wolf', tier: 'normal',
    hp: 28, dc: 10, will: 9, attr: { key: 'str', name: '力量', value: 5 },
    behaviors: [
      { name: '撕咬',     type: 'attack', dice: '1d6', bonus: 1, icon: '🦷', desc: '命中检定 vs 你的闪避 DC' },
      { name: '咆哮蓄力', type: 'charge', bonus: 3, icon: '🐺', desc: '下一次行动的命中检定与伤害 +3' },
      { name: '撕咬',     type: 'attack', dice: '1d6', bonus: 1, icon: '🦷', desc: '命中检定 vs 你的闪避 DC' },
      { name: '撕咬',     type: 'attack', dice: '1d6', bonus: 1, icon: '🦷', desc: '命中检定 vs 你的闪避 DC' },
    ],
    loot: ['wolf_bite', 'wolf_howl', 'wolf_fang'], gold: [14, 20],
  },
  spider: {
    name: '蛛娘·夜歌', title: '精英 · 盘丝洞的主人', icon: '🕷️', img: 'spider', tier: 'elite',
    hp: 40, dc: 11, will: 12, attr: { key: 'str', name: '力量', value: 5 },
    behaviors: [
      { name: '毒牙',     type: 'attack', dice: '1d4', bonus: 2, icon: '🕷️', desc: '命中检定 vs 你的闪避 DC' },
      { name: '魅惑',     type: 'charm',  dc: 11, icon: '💗', desc: 'vs 意志 DC11：失败则你下回合无法攻击' },
      { name: '蛛丝束缚', type: 'debuff', effect: { atkPenalty: 2 }, icon: '🕸️', desc: '你下一次行动的命中检定 -2' },
      { name: '毒牙',     type: 'attack', dice: '1d4', bonus: 2, icon: '🕷️', desc: '命中检定 vs 你的闪避 DC' },
      { name: '毒牙',     type: 'attack', dice: '1d4', bonus: 2, icon: '🕷️', desc: '命中检定 vs 你的闪避 DC' },
    ],
    loot: ['venom_fang', 'spider_silk', 'charm_silk'], gold: [32, 42],
  },
  dragon: {
    name: '龙娘·绯炎', title: '首领 · 绯红之鳞', icon: '🐉', img: 'dragon', tier: 'boss', pattern: 'cycle',
    hp: 52, dc: 12, will: 13, attr: { key: 'str', name: '力量', value: 5 },
    behaviors: [
      { name: '龙爪',     type: 'attack', dice: '1d6', bonus: 1, icon: '🐉', desc: '命中检定 vs 你的闪避 DC' },
      { name: '龙威蓄力', type: 'charge', bonus: 3, icon: '🔥', desc: '下一次行动的命中检定与伤害 +3' },
      { name: '龙息',     type: 'attack', dice: '2d4', bonus: 2, icon: '🔥', desc: '蓄力后的大招' },
      { name: '龙爪',     type: 'attack', dice: '1d6', bonus: 1, icon: '🐉', desc: '命中检定 vs 你的闪避 DC' },
      { name: '摆尾',     type: 'attack', dice: '1d4', bonus: 3, icon: '🐲', desc: '命中检定 vs 你的闪避 DC' },
    ],
    loot: ['dragon_breath', 'dragon_ward'], gold: [80, 100],   // 首领击败后直接进入结局，不掉落
  },
};
const TIER_LABEL = { normal: '普通', elite: '精英', boss: '首领' };

/* 随机事件
 * check  : 对抗检定（属性 + DC）；success / fail / crit（crit 会覆盖 success 同名字段并追加奖励）
 * 奖励字段：card 卡牌 id、gold 金币（可为负）、hp 生命变化、heal 幅度检定治疗公式
 */
const EVENTS = {
  stone_gate: {
    name: '倒塌石门', icon: '🚪',
    text: '通道被一扇倒塌的石门堵死，只留下一道狭窄的缝隙。只有身手足够灵活的人才能钻过去。',
    check: { attr: 'dex', dc: 9, label: '敏捷检定 DC 9' },
    success: { text: '你轻盈地钻过缝隙，在门后捡到一枚幸运符。', card: 'lucky_charm' },
    fail:    { text: '你被卡在半路，蹭破了皮。', hp: -1 },
    crit:    { text: '大成功！你行云流水般钻了过去，还顺手摸走了门后的钱袋。', card: 'lucky_charm', gold: 15 },
  },
  spring: {
    name: '清泉', icon: '💧',
    text: '路边有一眼泛着微光的清泉，泉水看起来很干净。',
    check: { attr: 'con', dc: 8, label: '体质检定 DC 8' },
    success: { text: '泉水清甜，你喝了个饱。', heal: '2+1d4' },
    fail:    { text: '水太凉了，你打了个喷嚏，有点着凉。', hp: -1 },
    crit:    { text: '大成功！泉水似乎有奇效，你浑身舒畅。', heal: '4+1d4' },
  },
  merchant: {
    name: '迷路的行商', icon: '🧳',
    text: '一位迷路的行商向你问路。指对了有谢礼，指错了嘛……',
    check: { attr: 'cha', dc: 10, label: '魅力检定 DC 10' },
    success: { text: '你热情地指了路，行商感激地塞给你一袋金币。', gold: 30 },
    fail:    { text: '你指错了方向，行商骂骂咧咧地走了，还顺走了你几枚金币。', gold: -10 },
    crit:    { text: '大成功！行商把你当成知己，硬塞给你一件装备。', card: 'iron_claw', gold: 30 },
  },

  /* —— 3 个双选项特殊事件 ——
   * 设计原则（第一性原理）：不设置「全状态严格占优」的选项。确定性选项以金币/生命换稳定收益，
   * 检定选项以方差搏上限；两者的相对价值随当前 HP、金币、装备槽、牌组强度和属性而交叉。
   * options[] : { id, label, tag, desc, cost:{gold}, check?, immediate?, success?, fail?, crit? }
   */
  caravan: {
    name: '裂隙商队', icon: '🛒', special: true,
    text: '一支穿行于裂隙的商队停在路边。队长一手掂着沉甸甸的钱袋，一手拍了拍车厢里刻满护符的木箱：「要么按价买，要么替我们走一趟，自己掂量。」',
    decision: '残血且金币充裕时，确定性的 14 点回血与上限 +4 更值；满血时治疗被浪费，或缺钱买不起，护送委托的正期望金币更划算。',
    options: [
      {
        id: 'buy', label: '买下「商队护符」', tag: '无需检定 · 花 30 金币',
        desc: '确定收益：立即回复 14 点生命（不超上限），并永久提升生命上限 +4。满血时治疗会浪费，残血时则能救命。金币不足时不可选择。',
        cost: { gold: 30 },
        immediate: { text: '你付了 30 金币，把护符系在腕上。温厚的力气沉进四肢，伤处的灼痛迅速平复。', maxHp: 4, hp: 14 },
      },
      {
        id: 'escort', label: '接下护送委托', tag: '智力检定 DC 12',
        desc: '成功 +40 金币；大成功额外获得事件专属「商队账本」；失败遭伏击 −12 金币。',
        check: { attr: 'int', dc: 12, label: '智力检定 DC 12' },
        success: { text: '你识破了沿途两处塌方与暗号，商队平安抵达，队长如约付了酬金。', gold: 40 },
        fail:    { text: '你判错了岔路，商队撞上劫匪。混乱中你赔了钱袋里的一小笔钱。', gold: -12 },
        crit:    { text: '大成功！你不仅避开伏击，还帮队长找回失窃的暗号账本，他顺便把它送给了你。', card: 'caravan_ledger' },
      },
    ],
  },
  armory: {
    name: '封印兵器库', icon: '🗝️', special: true,
    text: '走廊尽头是一间被符纹锁封死的兵器库。锁孔旁搁着一只无人认领的旧钱箱，箱盖半开，金币在暗处泛着光。',
    decision: '装备槽有空、感知骰充足且血量安全时值得赌锁刃；装备已满或残血时，落袋 20 金币才是理性解。',
    options: [
      {
        id: 'box', label: '搬走门口的钱箱', tag: '无需检定 · 零风险',
        desc: '确定收益：+20 金币。不触发符纹，也不消耗任何资源。',
        immediate: { text: '你没碰那道锁，拎起钱箱便走。20 枚金币叮当作响，稳妥落袋。', gold: 20 },
      },
      {
        id: 'unlock', label: '解开符纹锁', tag: '感知检定 DC 13',
        desc: '成功获得事件专属装备「符文锁刃」；大成功再 +18 金币；失败遭符纹反噬 −4 生命，且钱箱被震飞（无法再拿）。',
        check: { attr: 'wis', dc: 13, label: '感知检定 DC 13' },
        success: { text: '你顺着符纹的走向拨动三枚铜榫，锁芯「咔」地弹开。架上只剩一柄仍带余温的锁刃。', card: 'rune_lockblade' },
        fail:    { text: '符纹骤然反噬，电弧顺着指尖炸开。冲击波把门口的钱箱掀进裂隙，你只来得及捂住发麻的手。', hp: -4 },
        crit:    { text: '大成功！你一次读懂整组符纹，不仅取走锁刃，还从暗格里扫出一小袋金币。', card: 'rune_lockblade', gold: 18 },
      },
    ],
  },
  cauldron: {
    name: '灰烬炼金锅', icon: '⚗️', special: true,
    text: '废墟深处一口炼金锅仍在咕嘟作响，锅底沉着暗红的余烬。两张配方摊在石台上：一张以血为引，一张以金催化。',
    decision: '血量健康或体质牌组强时可免费搏秘药；即将迎战强敌、血量偏低且金币有余，用 25 金币换 10 点回血与 −4 护盾更稳。',
    options: [
      {
        id: 'brew', label: '以血催化，徒手配制', tag: '体质检定 DC 13 · 免费',
        desc: '成功获得事件专属「灰烬秘药」；大成功再 +15 金币；失败炸锅 −3 生命。',
        check: { attr: 'con', dc: 13, label: '体质检定 DC 13' },
        success: { text: '你划开掌心滴入两滴血，锅里的灰烬凝成两枚温热的秘药瓶。', card: 'ash_elixir' },
        fail:    { text: '火候差了一线，蒸汽猛地炸开，滚烫的灰烬烫了你一手。', hp: -3 },
        crit:    { text: '大成功！药液完美结晶，锅底还浮出炼金师遗留的一小袋金币。', card: 'ash_elixir', gold: 15 },
      },
      {
        id: 'pay', label: '投金稳炼「护身药剂」', tag: '无需检定 · 花 25 金币',
        desc: '确定收益：获得护盾「下次受到的伤害 −4」，并立即回复 10 点生命（不超上限）。残血临战时价值最高，满血时治疗会浪费。金币不足时不可选择。',
        cost: { gold: 25 },
        immediate: { text: '你投进 25 金币作催化，药汤缓缓裹上一层金膜。饮下后周身结起护盾，伤口也迅速愈合。', ward: 4, hp: 10 },
      },
    ],
  },
};

/* 地图节点类型 */
const NODE_TYPES = {
  start:   { name: '起点', icon: '🏠' },
  battle:  { name: '战斗', icon: '⚔️' },
  elite:   { name: '精英', icon: '💀' },
  mission: { name: '特殊任务', icon: '🎯' },
  shop:    { name: '商店', icon: '🪙' },
  event:   { name: '事件', icon: '❓' },
  camp:    { name: '营地', icon: '⛺' },
  boss:    { name: '首领', icon: '🐉' },
};

const GENERIC_LOOT = ['whetstone', 'bandage', 'catnip_tea', 'iron_claw', 'lucky_coin', 'long_sword',
                      'moon_dew', 'flash_powder', 'flame_flask', 'thunder_stone', 'holy_staff', 'charm_sachet',
                      'blood_rose'];
// 精英专属奖励（第 4 张）里的稀有消耗品 / 装备（不含技能）
const ELITE_RARE_LOOT = ['shadow_cloak', 'starlight_staff', 'dragonword_staff', 'dream_incense',
                         'pounce', 'night_raid', 'dragon_breath', 'dragon_ward'];
// 通用技能池：只出现在精英专属奖励与商店；角色专属技能按当前角色额外并入
const SKILL_POOL = ['charm_eye', 'lullaby', 'gale_flurry', 'star_shot'];
const ELITE_SKILL_CHANCE = 0.35;  // 精英第 4 张为技能的概率（其余为稀有消耗品 / 装备）
const SHOP_POOL = ['potion', 'bandage', 'catnip_tea', 'moon_dew', 'whetstone', 'lucky_coin', 'flash_powder',
                   'slime_gel', 'spider_silk', 'charm_silk', 'dart', 'iron_claw', 'long_sword', 'shadow_cloak', 'holy_staff',
                   'rune_orb', 'wolf_fang', 'flame_flask', 'thunder_stone',
                   'apprentice_staff', 'chant_staff', 'starlight_staff', 'dragonword_staff',
                   'charm_sachet', 'dream_incense', 'blood_rose'];
const EQUIP_SLOTS = 2;          // 同时可装备的装备卡数量（只有已装备的会进入检定/战斗手牌）
const SELL_RATE = 0.5;          // 商店出售卡牌的回收比例（原价 50%）

/** 某角色的专属技能 id 列表（不进通用池；只在精英专属奖励与商店出现） */
function exclusiveSkills(raceKey) {
  return Object.keys(CARD_DB).filter(id => CARD_DB[id].type === 'skill' && CARD_DB[id].exclusive === raceKey);
}
/** 商店 / 精英专属奖励可出的技能池 = 通用技能 + 当前角色专属技能 */
function rewardSkillPool(raceKey) {
  return Array.from(new Set(SKILL_POOL.concat(exclusiveSkills(raceKey))));
}

/* ============ 3. 骰子引擎 ============ */

/** 解析骰子公式，如 '2d4'、'1+1d2' → { groups:[{count,sides}], flat } */
function parseFormula(str) {
  const groups = []; let flat = 0;
  if (!str) return { groups, flat };
  const parts = String(str).match(/[+-]?[^+-]+/g) || [];
  for (const part of parts) {
    const m = part.trim().match(/^([+-]?)(\d*)d(\d+)$/i);
    if (m) groups.push({ count: parseInt(m[2] || '1', 10), sides: parseInt(m[3], 10) });
    else { const n = parseInt(part, 10); if (!isNaN(n)) flat += n; }
  }
  return { groups, flat };
}

/** 多个骰子点数和的概率分布（卷积），dist[k] = 点数和为 k 的概率 */
function convolveDists(sidesList) {
  let dist = [1];
  for (const s of sidesList) {
    const next = new Array(dist.length + s).fill(0);
    for (let i = 0; i < dist.length; i++) {
      if (!dist[i]) continue;
      for (let v = 1; v <= s; v++) next[i + v] += dist[i] / s;
    }
    dist = next;
  }
  return dist;
}
/** 合计 ≥ dc 的概率（offset = 固定加值 + 属性加值；含满点加值） */
function hitProbability(sidesList, offset, dc) {
  return hitOdds(sidesList, offset, dc).hit;
}

/**
 * 暴击（大成功）规则：
 *  - 满点：任意一颗骰子掷出满点 → 该骰让「检定合计」+1（首颗 +1，每多一颗满点骰再 +1，即满点加值 = 满点骰数）
 *  - 暴击：命中检定命中且含满点骰 → 本次伤害 ×1.5（向上取整）
 */
const CRIT_BONUS_PER_DIE = 1;
const CRIT_MULT = 1.5;
function critBonusOf(maxCount) { return maxCount * CRIT_BONUS_PER_DIE; }
function critDamage(amount) { return Math.ceil(amount * CRIT_MULT); }

/**
 * 单颗骰子的概率工具（无优势骰：魅力骰的补偿只在伤害端「只取最高一颗」，判定端与普通骰完全一致）
 *  - 取值 v 的概率：1/s
 *  - 期望：(s+1)/2
 *  - 满点概率：1/s
 */
function dieValueProb(sides, v) { return 1 / sides; }
function dieExpect(sides) { return (sides + 1) / 2; }
function dieMaxProb(sides) { return 1 / sides; }

/**
 * 一次掷骰的命中概率（含满点加值）：
 *  - dice    : [{ sides }]
 *  - hit     : P(骰点和 + offset + 满点加值 ≥ dc)
 *  - critHit : 其中含满点骰（即「命中且暴击」）的概率
 */
function hitOddsDice(dice, offset, dc) {
  if (!dice.length) return { hit: offset >= dc ? 1 : 0, critHit: 0 };
  let states = new Map([['0:0', 1]]);                 // key = 骰点和:满点骰数 → 概率
  for (const d of dice) {
    const next = new Map();
    for (const [key, p] of states) {
      const [sum, cnt] = key.split(':').map(Number);
      for (let v = 1; v <= d.sides; v++) {
        const k = (sum + v) + ':' + (cnt + (v === d.sides ? 1 : 0));
        next.set(k, (next.get(k) || 0) + p * dieValueProb(d.sides, v));
      }
    }
    states = next;
  }
  let hit = 0, critHit = 0;
  for (const [key, p] of states) {
    const [sum, cnt] = key.split(':').map(Number);
    if (sum + offset + critBonusOf(cnt) >= dc) { hit += p; if (cnt > 0) critHit += p; }
  }
  return { hit, critHit };
}
/** 兼容旧接口：数字数组视为普通骰 */
function hitOdds(sidesList, offset, dc) {
  return hitOddsDice(sidesList.map(s => ({ sides: s })), offset, dc);
}

/** 满点概率：任意一颗骰子掷出满点 */
function critProbabilityDice(dice) {
  return dice.length ? 1 - dice.reduce((acc, d) => acc * (1 - dieMaxProb(d.sides)), 1) : 0;
}
function critProbability(sidesList) {
  return critProbabilityDice(sidesList.map(s => ({ sides: s })));
}

/** 多颗骰子「只取最大一颗」的期望（魅力通道伤害预估用） */
function maxDiceExpect(sidesList) {
  if (!sidesList.length) return 0;
  const maxS = Math.max.apply(null, sidesList);
  let e = 0;
  for (let k = 1; k <= maxS; k++) {
    const allBelow = sidesList.reduce((acc, s) => acc * (Math.min(k - 1, s) / s), 1);
    e += 1 - allBelow;
  }
  return e;
}
/** 直接按公式掷出数值（用于事件治疗等无需动画的幅度检定） */
function rollFormulaAmount(str) {
  const f = parseFormula(str); let sum = f.flat;
  for (const g of f.groups) for (let i = 0; i < g.count; i++) sum += randInt(1, g.sides);
  return sum;
}

/** 逐颗掷骰动画（教程页内联骰盘用）：把结果写进 roll.results，并给满点骰子加高亮 */
async function animateRoll(roll, trayId = 'main') {
  const results = roll.dice.map(d => randInt(1, d.sides));
  const tray = document.getElementById('tray-' + trayId);
  if (!tray || !roll.dice.length) { roll.results = results; await sleep(320); return results; }
  const els = Array.from(tray.querySelectorAll('.die'));
  const sfx = typeof Sound !== 'undefined';
  if (sfx) Sound.throwDice();
  els.forEach(el => el.classList.add('rolling'));
  const timer = setInterval(() => {
    if (sfx) Sound.diceTick();
    els.forEach((el, i) => {
      if (!el.classList.contains('landed')) el.querySelector('.face').textContent = randInt(1, roll.dice[i].sides);
    });
  }, 65);
  for (let i = 0; i < els.length; i++) {              // 一颗一颗落定
    await sleep(380 + Math.random() * 160);
    const el = els[i];
    el.classList.remove('rolling');
    el.classList.add('landed');
    el.querySelector('.face').textContent = results[i];
    const isMax = results[i] === roll.dice[i].sides;
    if (isMax) el.classList.add('crit');
    if (sfx) Sound.diceLand(isMax);
  }
  clearInterval(timer);
  roll.results = results;
  return results;
}

/* ============ 4. 检定引擎 ============ */

/**
 * 组合一次检定。
 * 规则：所有卡牌的骰子 + 固定加值 + 属性加值（每次检定只加一次）→ 合计。
 *  - 对抗检定：合计 vs dc（命中率可精确计算）
 *  - 幅度检定：dc = null，效果大小 = 骰子点数 + amountFlat（不含属性加值与修正卡）
 *  - channel = 'charm'：魅力通道。charmMax=true 时伤害只计最高一颗魅力骰
 * mods: 额外状态修正 [{label, value, amount}]，amount=true 时同时计入效果大小
 */
function buildCheck({ cards = [], attrKey = null, attrBonus = 0, baseDice = null, baseFlat = 0, dc = null, mods = [], channel = null }) {
  const dice = [];
  let checkFlat = baseFlat, amountFlat = baseFlat;
  const isCharm = channel === 'charm';

  if (baseDice) {
    const f = parseFormula(baseDice);
    f.groups.forEach(g => { for (let i = 0; i < g.count; i++) dice.push({ sides: g.sides, label: '基础' }); });
    checkFlat += f.flat; amountFlat += f.flat;
  }
  for (const c of cards) {
    if (c.kind === 'mod') { checkFlat += c.bonus || 0; continue; }   // 修正卡：只加检定
    const f = parseFormula(c.dice);
    f.groups.forEach(g => { for (let i = 0; i < g.count; i++) dice.push({ sides: g.sides, label: c.name, uid: c.uid, attr: c.attr }); });
    checkFlat += f.flat + (c.bonus || 0);
    amountFlat += f.flat + (c.bonus || 0);
  }
  for (const m of mods) { checkFlat += m.value; if (m.amount) amountFlat += m.value; }

  const diceExpect = dice.reduce((s, d) => s + dieExpect(d.sides), 0);
  const critExpect = dice.reduce((s, d) => s + dieMaxProb(d.sides), 0) * CRIT_BONUS_PER_DIE;   // 满点加值期望
  // 魅力通道伤害：魅力骰只取最高一颗，其他骰子照常相加
  const charmSides = dice.filter(d => d.attr === 'cha').map(d => d.sides);
  const otherExpect = dice.filter(d => d.attr !== 'cha').reduce((s, d) => s + dieExpect(d.sides), 0);
  const amountDiceExpect = isCharm && charmSides.length ? maxDiceExpect(charmSides) + otherExpect : diceExpect;
  const odds = dc == null ? null : hitOddsDice(dice, checkFlat + attrBonus, dc);
  return {
    dice, cards, checkFlat, amountFlat, attrKey, attrBonus, dc, mods, channel, charmMax: isCharm,
    expect: diceExpect + checkFlat + attrBonus + (dc == null ? 0 : critExpect),   // 合计期望（对抗检定含满点加值）
    amountExpect: amountDiceExpect + amountFlat,                                  // 效果（伤害/治疗）期望
    hitProb: odds ? odds.hit : null,                                              // 命中率（含满点加值）
    critHitProb: odds ? odds.critHit : null,                                      // 暴击率（命中且含满点骰）
    critProb: critProbabilityDice(dice),                                          // 满点率（任一骰满点）
    results: null, res: null, verdict: null, phase: 'preview',
  };
}

/** 结算一次已掷出的检定（满点骰让合计 +1/颗；暴击伤害 ×1.5 向上取整，是否暴击由命中阶段决定） */
function resolveRoll(roll) {
  const results = roll.results || [];
  const diceSum = results.reduce((a, b) => a + b, 0);
  const maxCount = results.filter((v, i) => v === roll.dice[i].sides).length;
  const critBonus = critBonusOf(maxCount);
  const total = diceSum + roll.checkFlat + roll.attrBonus + critBonus;      // 对抗检定的合计（含满点加值）
  let amountDice = diceSum;                                                 // 幅度检定的骰子部分（魅力通道会折算为取高）
  if (roll.charmMax) {
    let rest = 0, best = 0;
    roll.dice.forEach((d, i) => {
      if (d.attr === 'cha') best = Math.max(best, results[i] || 0);
      else rest += results[i] || 0;
    });
    amountDice = rest + best;
  }
  const amount = amountDice + roll.amountFlat;                              // 幅度检定的效果大小
  return { diceSum, total, crit: maxCount > 0, maxCount, critBonus, amountDice, amount, amountCrit: critDamage(amount) };
}
