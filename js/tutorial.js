/* ================================================================
 * 11. 交互式教程（带真实数值例子与可动手操作的练习）
 *
 * 依赖：core.js（数据/骰子/检定引擎）、state.js、battle.js、ui.js
 * 教程前 7 步在独立沙盒中讲解与练习；第 8 步用隔离的真实战斗演练。
 * 通过 data-act="tut-*" 与 main.js 的事件委托对接。
 * ================================================================ */

const TUTORIAL_STEPS = [
  { icon: '🧭', title: '认识界面与目标' },
  { icon: '🃏', title: '卡牌即骰子' },
  { icon: '🎯', title: '组合一次检定' },
  { icon: '🎲', title: '两段掷骰：命中→伤害' },
  { icon: '⚖️', title: '两类检定与属性' },
  { icon: '⚔️', title: '战斗规则测验' },
  { icon: '🗺️', title: '地图与资源决策' },
  { icon: '🔥', title: '实战演练' },
];

const TUT_HOTSPOTS = [
  { k: 'header', icon: '🐱', name: '顶栏：属性与资源', text: `这里显示主角猫娘的 HP ${RACES.catgirl.hp}/${RACES.catgirl.hp}、六属性（力量1 / 敏捷3 / 体质1 / 智力1 / 感知2 / 魅力2）、被动「九命」、金币 20、牌组 6 张与当前层数。点击「卡组」可随时查看全部卡牌，「规则」可看速查表。` },
  { k: 'map', icon: '🗺️', name: '分支地图', text: '共 7 层，只能沿连线走向下一层闪烁的节点。第 1~6 层随机出现战斗、精英、商店、事件、营地，第 7 层固定是首领「龙娘·绯炎」。把鼠标悬停在节点上可看到具体内容。' },
  { k: 'check', icon: '🎲', name: '检定区', text: '游戏的核心：点选手牌后，这里实时显示骰子公式、合计期望（含满点加值）、精确命中率与暴击率、效果期望；掷骰后显示每颗骰子点数、合计与 DC 对比条。' },
  { k: 'hand', icon: '🃏', name: '手牌区', text: '这里是你当前能打出的手牌：蓝色是已装备的装备（最多 2 件，未装备的不会出现）、绿色是全部消耗品（有次数）、粉色是全部技能卡（有冷却、无携带上限）、灰色「徒手攻击」是无限次保底动作。装备可在顶栏「卡组」页调整。' },
  { k: 'log', icon: '📜', name: '战报', text: '按时间记录每次检定与结算，包括骰子结果、伤害、冷却与状态变化。卡住时翻翻战报，能看清失败原因。' },
  { k: 'intent', icon: '👁️', name: '敌人行为牌堆', text: '战斗时敌人每回合翻一张行为卡执行。感知 2 → 可预览 1 + ⌊2/2⌋ = 2 张；提前看到「蓄力」就该考虑防守或爆发。' },
];

const TUT_CARD_EXAMPLES = [
  { id: 'claw_boots', note: '永久装备 · 敏捷 1d4' },
  { id: 'knife', note: '永久装备 · 敏捷 1d2' },
  { id: 'lucky_charm', note: '消耗品 ×3 · 修正 +1' },
  { id: 'potion', note: '消耗品 ×2 · 治疗 1+1d2' },
];

const TUT_QUIZ = [
  {
    q: 'Q1. 一次命中检定中，最多能同时打出几张牌？',
    opts: [['A', '3 张攻击/技能卡 + 1 张修正卡'], ['B', '任意 5 张卡随便混搭'], ['C', '只能 1 张攻击卡 + 1 张治疗卡']],
    right: 'A',
    why: '正确。攻击/技能卡上限 3 张，修正卡上限 1 张；治疗卡单独使用且与命中检定互斥，所以不能在同一次检定里既攻击又喝药水。',
    wrongWhy: '实际规则是：最多 3 张攻击/技能卡 + 1 张修正卡，合成一次命中检定；治疗卡最多 1 张且单独检定，与攻击互斥。',
  },
  {
    q: 'Q2. 猫娘敏捷 3，闪避 DC = 6 + 敏捷 = 9。敌人攻击合计掷出 9，会命中吗？',
    opts: [['A', '命中，因为 ≥ DC 即成功'], ['B', '不命中，必须严格大于 DC'], ['C', '只有掷出满点大成功才命中']],
    right: 'A',
    why: '正确！对抗检定统一判定「合计 ≥ DC 即成功」。9 ≥ 9 命中，会按敌人行为卡的伤害公式结算；满点骰则让合计 +1/颗，命中且满点时伤害才 ×1.5。',
    wrongWhy: '所有对抗检定（攻击、敌人攻击、事件）都是「合计 ≥ DC 成功」，等于 DC 也算成功。',
  },
  {
    q: 'Q3. 技能卡「猫爪连击」冷却 3 回合。如果这次攻击落空了，冷却会变成几回合？',
    opts: [['A', '3 回合，不变'], ['B', '5 回合（3 + 2）'], ['C', '直接永久移除']],
    right: 'B',
    why: '正确。技能卡永不消失，但检定落空会额外 +2 回合冷却（3 + 2 = 5），所以别把关键爆发浪费在低命中率的检定上。',
    wrongWhy: '技能卡落空会进入更长冷却：原冷却 + 2 回合；只有消耗品用尽才会从卡组移除。',
  },
];

const TUT_SCENARIOS = [
  {
    k: 'camp', icon: '⛺', title: '去营地（⛺）',
    verdict: `当前 HP 22/${RACES.catgirl.hp}，这是最稳妥的选择。`,
    body: `「休整」是幅度检定 6+1d4，必定回复 7~10 点（期望 8.5，满点额外 +2），能把 22/${RACES.catgirl.hp} 抬到 29~32/${RACES.catgirl.hp}，大幅缓解血线压力；「磨爪」则让下一场战斗首回合命中检定 +3，适合血量尚安全时搏收益。残血时优先休整。`,
  },
  {
    k: 'shop', icon: '🪙', title: '去商店（🪙）',
    verdict: '金币 25，定位是「补强」而不是「保命」。',
    body: '牌组 8 张且没有张数上限：绷带 24 金币（1+1d4 治疗 ×3）、幸运金币 18 金币（+3 一次性保底）都在预算内；商店还固定出售 1 张技能（通用技能或你的专属技能）。不需要的旧卡可按原价 50% 出售换钱（至少保留 3 张）。若没有治疗压力，可买幸运金币为精英战攒保底，或把多余卡牌出售。',
  },
  {
    k: 'elite', icon: '💀', title: '硬闯精英（💀 蛛娘·夜歌）',
    verdict: '高风险高回报，但当前状态不太推荐。',
    body: `精英 HP ${ENEMIES.spider.hp}、防御 DC 11，还会用「魅惑 vs 意志 DC11」让你下回合无法攻击；胜利可得 32~42 金币 + 稀有战利品。你只有 22 HP，且初始合计期望约 8.8，打 DC 11 命中率偏低；建议先营地回血或商店补强后再来。`,
  },
];

let T = null;

function initTutorial() {
  T = {
    active: false, step: 0, visited: new Set([0]),
    savedGame: null,
    hotspots: new Set(), activeHotspot: 'header',
    inspect: 'claw_boots',
    comboDeck: [], comboSel: [], comboDone: false,
    rollDeck: [], rollSel: [], rollObj: null, rollResult: null, rollBusy: false, rollCount: 0,
    compareMode: 'attack',
    quiz: {},
    scenario: null,
    practice: { attacked: false, endedTurn: false, healed: false },
    practiceStarted: false,
    practiceDone: false,
  };
}
initTutorial();

function makeTutorialDeck() {
  return RACES.catgirl.deck.map(id => makeCard(id)).filter(Boolean);
}

function openTutorial() {
  initTutorial();
  T.active = true;
  T.comboDeck = makeTutorialDeck();
  T.rollDeck = makeTutorialDeck();
  if (G && G.screen && G.screen !== 'title') T.savedGame = G;
  render();
}

function closeTutorial(startAdventure = false) {
  if (!T) return;
  const saved = T.savedGame;
  T.active = false;
  T = null;
  if (startAdventure) { newGame(); return; }
  if (saved) { G = saved; render(); return; }
  G = createState();
  render();
}

function goTutorialStep(i) {
  if (!T) return;
  T.step = clamp(i, 0, TUTORIAL_STEPS.length - 1);
  T.visited.add(T.step);
  if (T.step === 3 && !T.rollSel.length) {
    T.rollDeck = T.comboDeck.slice();
    T.rollSel = T.comboDeck.filter(c => ['claw_boots', 'knife', 'lucky_charm'].includes(c.id)).map(c => c.uid);
  }
  render();
}

/** 教程卡片的选中/取消（与正式战斗同样的出牌上限规则） */
function toggleTutCard(list, uid, deck, allowHeal = false) {
  const card = deck.find(c => c.uid === uid);
  if (!card) return;
  const i = list.indexOf(uid);
  if (i >= 0) { list.splice(i, 1); return; }
  if (card.kind === 'heal' && !allowHeal) return;
  const kindOf = u => (deck.find(c => c.uid === u) || {}).kind;
  if (card.kind === 'heal') {
    for (let k = list.length - 1; k >= 0; k--) if (kindOf(list[k]) !== 'heal') list.splice(k, 1);
    list.push(uid); return;
  }
  for (let k = list.length - 1; k >= 0; k--) if (kindOf(list[k]) === 'heal') list.splice(k, 1);
  const atk = list.filter(u => kindOf(u) === 'attack').length;
  const mod = list.filter(u => kindOf(u) === 'mod').length;
  if (card.kind === 'attack' && atk >= 3) { toast('每次检定最多 3 张攻击/技能卡'); return; }
  if (card.kind === 'mod' && mod >= 1) { toast('每次检定最多 1 张修正卡'); return; }
  list.push(uid);
}

function buildTutCheck(list, deck) {
  const cards = list.map(u => deck.find(c => c.uid === u)).filter(Boolean);
  const roll = buildCheck({ cards, attrKey: 'dex', attrBonus: 3, dc: 8 });
  roll.title = '⚔️ 命中检定 vs 史莱姆娘 防御 DC 8';
  return roll;
}

const TUT_ATK_STEPS = ['攻击命中检定', '伤害幅度检定'];

/**
 * 实操掷骰：与正式战斗完全一致的「两段演出 + 确认门」
 *   ① 命中检定（vs 防御 DC，决定命中与暴击）→ 点确认
 *   ② 命中后重掷同一组骰子做伤害幅度检定（只算骰子 + 固定加值）→ 点确认
 */
async function tutDoRoll() {
  if (!T || T.rollBusy) return;
  const cards = T.rollSel.map(u => T.rollDeck.find(c => c.uid === u)).filter(Boolean);
  if (!cards.some(c => c.kind === 'attack')) { toast('先点选至少一张攻击/技能卡'); return; }
  const names = cards.map(c => c.name).join('＋');
  T.rollBusy = true; T.rollResult = null;

  // ——— ① 攻击命中检定 ———
  const hitRoll = buildTutCheck(T.rollSel, T.rollDeck);
  T.rollObj = hitRoll; hitRoll.phase = 'rolling';
  render();
  const hitRes = await showDice(hitRoll, {
    mode: 'check', steps: TUT_ATK_STEPS, stepIndex: 0,
    title: '⚔️ 第一阶段 · 攻击命中检定',
    subtitle: `你【${names}】 ➜ 史莱姆娘 ｜ 合计 ≥ 防御 DC ${hitRoll.dc} 即命中（满点骰每颗 +1）`,
    dcLabel: '防御 DC',
    stamps: { success: '✅ 命中！', crit: '✨ 大成功 · 暴击！', fail: '💨 未命中…' },
    detail: res => res.success
      ? (res.crit ? `满点大成功（+${res.critBonus}）：进入伤害检定，暴击伤害 ×1.5！` : '命中成立，进入伤害幅度检定')
      : `合计 ${res.total}，还差 ${hitRoll.dc - res.total} 点`,
    continueLabel: res => res.success ? '继续 → 伤害幅度检定' : '确认落空，收招',
  });

  if (!hitRes.success) {
    hitRoll.verdict = { ok: false, crit: false, title: '未命中…', detail: `合计 ${hitRes.total} vs DC ${hitRoll.dc}` };
    T.rollResult = { hitRes, dmgRes: null, hitRoll, dmgRoll: null, names };
    T.rollBusy = false; T.rollCount++;
    render();
    return;
  }

  // ——— ② 伤害幅度检定 ———
  await sleep(180);
  // 满点继承：与正式战斗一致，命中阶段满点的骰子在伤害阶段固定取最高值
  const carry = hitRes.rolls.map(r => (r.val === r.sides ? r.sides : null));
  const carried = carry.filter(v => v != null).length;
  const dmgRoll = buildDamageCheck(cards);
  const dmgRes = await showDice(dmgRoll, {
    mode: 'damage', steps: TUT_ATK_STEPS, stepIndex: 1, crit: hitRes.crit,
    carryResults: carry,
    title: '💥 第二阶段 · 伤害幅度检定',
    subtitle: (hitRes.crit ? '命中触发满点大成功 · 暴击生效：本次伤害 ×1.5（向上取整）' : '无 DC 幅度检定：骰子合计 + 固定加值 = 本次伤害')
      + (carried ? ' ｜ ✨ 命中阶段的满点骰固定以最高值计入伤害' : ''),
    stamps: { success: '⚔️ 造成伤害', crit: '💥 暴击！伤害 ×1.5' },
    detail: res => `本次攻击造成 ${res.final} 点伤害`,
    continueLabel: '造成伤害',
  });
  hitRoll.verdict = {
    ok: true, crit: hitRes.crit,
    title: hitRes.crit ? '大成功 · 暴击！' : '命中！',
    detail: `伤害 ${dmgRes.final}${hitRes.crit ? '（暴击 ×1.5）' : ''}｜命中 ${hitRes.total} vs DC ${hitRoll.dc}`,
  };
  T.rollResult = { hitRes, dmgRes, hitRoll, dmgRoll, names };
  T.rollBusy = false; T.rollCount++;
  render();
}

/* —— 步骤 7：隔离的真实练习战斗 —— */
function startTutorialPractice() {
  if (!T) return;
  T.savedGame = G;
  T.step = 7;
  T.visited.add(7);
  T.practice = { attacked: false, endedTurn: false, healed: false };
  T.practiceStarted = true;
  T.practiceDone = false;
  G = createState();
  const race = RACES.catgirl;
  G.player = {
    name: race.name, icon: race.icon, img: race.img, title: race.title,
    hp: race.hp, maxHp: race.hp, attrs: Object.assign({}, race.attrs),
    gold: race.gold, deck: [],
    passives: (race.passives || []).map(id => Object.assign({ id, cdLeft: 0 }, PASSIVES[id])),
    sharpen: 0,
  };
  race.deck.forEach(id => addCardToDeck(id));
  G.map = genMap();
  G.tutorialPractice = true;
  log('🎓 教程练习战：对手是史莱姆娘（防御 DC 8，练习 HP 调高至 32 以便完整演练一整轮）。按教练栏提示操作。', 'sys');
  startBattle('slime');
  G.battle.enemy.hp = 32;
  G.battle.enemy.maxHp = 32;
  render();
}

/** 每次 render 时检查练习进度（幂等） */
function syncTutorialPractice() {
  if (!T || !T.active || T.step !== 7 || !G) return;
  if (G.screen === 'reward') { T.practiceDone = true; return; }
  if (!G.battle) return;
  const b = G.battle;
  if (b.attackDone) T.practice.attacked = true;
  if (b.turn >= 2) T.practice.endedTurn = true;
  if (b.healDone) T.practice.healed = true;
  if (T.practice.attacked && T.practice.endedTurn && T.practice.healed) T.practiceDone = true;
}

/* —— 教程动作分发 —— */
function handleTutorialAction(el) {
  const a = el.dataset.act;
  const d = el.dataset;
  if (a === 'tut-open') return openTutorial();
  if (!T) return;
  if (a === 'tut-close') return closeTutorial(false);
  if (a === 'tut-start-adventure') return closeTutorial(true);
  if (a === 'tut-step') return goTutorialStep(+d.i);
  if (a === 'tut-prev') return goTutorialStep(T.step - 1);
  if (a === 'tut-next') return goTutorialStep(T.step + 1);
  if (a === 'tut-hotspot') { T.activeHotspot = d.k; T.hotspots.add(d.k); return render(); }
  if (a === 'tut-inspect') { T.inspect = d.id; return render(); }
  if (a === 'tut-combo-card') { toggleTutCard(T.comboSel, d.uid, T.comboDeck); return render(); }
  if (a === 'tut-combo-reset') { T.comboSel = []; return render(); }
  if (a === 'tut-combo-goto-roll') {
    T.rollDeck = T.comboDeck.slice();
    T.rollSel = T.comboSel.slice();
    T.rollObj = null; T.rollResult = null;
    return goTutorialStep(3);
  }
  if (a === 'tut-roll-card') { toggleTutCard(T.rollSel, d.uid, T.rollDeck); T.rollObj = null; T.rollResult = null; return render(); }
  if (a === 'tut-roll') return tutDoRoll();
  if (a === 'tut-compare') { T.compareMode = d.mode; return render(); }
  if (a === 'tut-quiz') { T.quiz[d.q] = d.a; return render(); }
  if (a === 'tut-scenario') { T.scenario = d.k; return render(); }
  if (a === 'tut-practice') return startTutorialPractice();
  if (a === 'tut-practice-skip') { T.practiceDone = true; return render(); }
}

/* —— 教程外壳 —— */
function viewTutorial() {
  const step = T.step;
  const seen = step === 7 ? Math.max(4, T.visited.size) : T.visited.size;
  const steps = TUTORIAL_STEPS.map((s, i) => `
    <button class="tut-step ${i === step ? 'active' : ''} ${T.visited.has(i) && i !== step ? 'done' : ''}" data-act="tut-step" data-i="${i}">
      <span class="sn">${T.visited.has(i) && i !== step ? '✓' : i + 1}</span><span>${s.icon} ${s.title}</span>
    </button>`).join('');
  const body = [
    viewTutStep0, viewTutStep1, viewTutStep2, viewTutStep3,
    viewTutStep4, viewTutStep5, viewTutStep6, viewTutStep7,
  ][step]();

  return `<div class="tut-shell"><div class="tut-win">
    <div class="tut-head">
      <div class="tut-logo">🎓</div>
      <div><h2>骰卡物语 · 交互式规则与操作教程</h2><div class="tut-sub">真实数值例子 · 可动手练习 · 随时可点左侧目录跳转</div></div>
      <div class="tut-head-actions">
        <span class="tut-progress">已浏览 ${seen}/${TUTORIAL_STEPS.length} 节</span>
        <button class="btn small" data-act="tut-close">退出教程 ✕</button>
      </div>
    </div>
    <div class="tut-body">
      <nav class="tut-side"><div class="tut-side-title">课程目录</div>${steps}
        <div class="tut-side-tip">💡 所有数字均来自游戏真实数据与骰子引擎；第 3、4、8 步可以直接动手操作，不会影响正式存档。</div>
      </nav>
      <div class="tut-main">${body}</div>
    </div>
    <div class="tut-foot">
      <span class="tut-goal">第 ${step + 1} / ${TUTORIAL_STEPS.length} 节 · ${TUTORIAL_STEPS[step].title}</span>
      <div class="tut-nav">
        ${step > 0 ? '<button class="btn small" data-act="tut-prev">← 上一节</button>' : ''}
        ${step < 7 ? '<button class="btn primary small" data-act="tut-next">下一节 →</button>' : '<button class="btn primary small" data-act="tut-start-adventure">开始真正冒险 🎲</button>'}
      </div>
    </div>
  </div></div>`;
}

/** 第 1 节：认识界面 */
function viewTutStep0() {
  const info = TUT_HOTSPOTS.find(h => h.k === T.activeHotspot) || TUT_HOTSPOTS[0];
  const hs = TUT_HOTSPOTS.map(h => `<button class="tut-hotspot ${T.hotspots.has(h.k) ? 'seen' : ''}" data-act="tut-hotspot" data-k="${h.k}">
    <span class="hi">${h.icon}</span>${h.name}${T.hotspots.has(h.k) ? ' ✓' : ''}</button>`).join('');
  return `<h3>🧭 欢迎来到《骰卡物语》</h3>
    <p class="tut-lead">先花一分钟认清界面，再用手上的真实例子学会整套规则。目标：沿着 7 层分支地图前进，击败第 7 层的首领「龙娘·绯炎」。</p>
    <div class="tut-task ${T.hotspots.size >= 3 ? 'ok' : ''}"><span class="tick">${T.hotspots.size >= 3 ? '✅' : '👉'}</span>
      练习：点击下面至少 3 个界面模块，查看它们各自的作用（已看 ${T.hotspots.size}/6）。</div>
    <div class="tut-map-schema"><div class="tut-hotspots">${hs}</div>
      <div class="tut-hotspot-info"><b>${info.icon} ${info.name}</b><br>${info.text}</div></div>
    <div class="tut-callout good"><b>一句话玩法</b>：点选卡牌组合成骰子公式 → 看命中率 → 掷骰对抗目标值 DC → 赢了扣血、拿战利品、一路变强。整局无行动点，规则全在「骰子 + 加值」里。</div>`;
}

/** 第 2 节：卡牌即骰子 */
function viewTutStep1() {
  const def = CARD_DB[T.inspect] || CARD_DB.claw_boots;
  const f = parseFormula(def.dice);
  const sides = [], flat = def.bonus || 0;
  f.groups.forEach(g => { for (let i = 0; i < g.count; i++) sides.push(g.sides); });
  const expect = sides.reduce((s, x) => s + (x + 1) / 2, 0) + flat;
  const crit = critProbability(sides);
  const cards = TUT_CARD_EXAMPLES.map(x => viewCard(T.comboDeck.find(c => c.id === x.id) || makeCard(x.id), {
    action: 'tut-inspect', id: x.id, selected: T.inspect === x.id, small: true,
  })).join('');
  const kindText = { equip: '永久装备：无限次使用，稳定提供骰子（同时最多装备 2 件）', consumable: '消耗品：有使用次数，用完从卡组移除', skill: '技能卡：永不消失，但使用后进入回合冷却（无携带上限，数量稀少）' }[def.type];
  return `<h3>🃏 卡牌即骰子</h3>
    <p class="tut-lead">游戏里没有"攻击力"这种固定数字：每张卡要么提供骰子（如 <span class="tut-code">1d4</span>），要么提供固定加值（如 <span class="tut-code">+1</span>）。</p>
    <div class="tut-task ${T.inspect ? 'ok' : ''}"><span class="tick">👉</span>练习：点击下列 4 张真实初始卡，查看骰子拆解（当前查看：<b>${def.name}</b>）。</div>
    <div class="tut-inline-cards">${cards}</div>
    <div class="tut-card"><h4>🔍 ${def.icon} ${def.name} 的拆解</h4>
      <div class="tut-grid">
        <div class="tut-kv">卡牌类型<b>${TYPE_LABEL[def.type]} · ${kindText}</b></div>
        <div class="tut-kv">用途分类<b>${KIND_LABEL[def.kind]}${def.attr && attrInfo(def.attr) ? ' · ' + attrInfo(def.attr).name : ''}</b></div>
        <div class="tut-kv">公式<b><span class="tut-code">${cardFormula(def)}</span></b></div>
        <div class="tut-kv">骰子期望<b>${expect.toFixed(1)} 点</b></div>
        <div class="tut-kv">掷出满点（大成功）概率<b>${Math.round(crit * 100)}%</b>（每颗满点骰让合计 +1）</div>
        <div class="tut-kv">消耗代价<b>${def.type === 'equip' ? '无，永久' : def.type === 'consumable' ? `使用 ${def.uses} 次后移除` : `冷却 ${def.cd} 回合`}</b></div>
      </div>
      <p class="tut-hint">${def.desc}</p>
    </div>
    <table class="tut-table"><tr><th>颜色 / 类型</th><th>特点</th><th>初始例子</th></tr>
      <tr><td>🔵 装备 equip</td><td>永久提供骰子，无代价；同时最多装备 2 件，只有已装备的会进入手牌</td><td>豹爪靴 1d4、小刀 1d2</td></tr>
      <tr><td>🟢 消耗品 consumable</td><td>有次数，用完从卡组消失；攻击卡按自身属性，治疗卡归<b>体质</b>，修正卡视为<b>全部属性</b>（只加检定、不加伤害）</td><td>幸运符 +1×3、飞镖 1d6×5、药水 1+1d2×2</td></tr>
      <tr><td>🩷 技能 skill</td><td>永不消失，使用后冷却；落空额外 +2 冷却；无携带上限，但普通敌人不掉，只能从精英专属奖励 / 商店获得</td><td>猫爪连击 2d4（猫娘专属）、疾风连刺 3d2（通用）</td></tr>
    </table>
    <div class="tut-callout warn"><b>为什么「小刀 1d2」值得留？</b> 期望只有 1.5，但任一骰子掷出满点就算大成功：<span class="tut-code">1d2</span> 满点率 50%，而 <span class="tut-code">1d4</span> 只有 25%。低面数骰子更常让命中检定凑上满点加值，也更容易暴击（命中且满点 → 伤害 ×1.5）。</div>`;
}

/** 第 3 节：组合一次对抗检定（可点选） */
function viewTutStep2() {
  const cards = T.comboDeck.map(c => viewCard(c, {
    action: 'tut-combo-card', uid: c.uid, selected: T.comboSel.includes(c.uid), small: true,
  })).join('');
  const roll = buildTutCheck(T.comboSel, T.comboDeck);
  const names = T.comboSel.map(u => T.comboDeck.find(c => c.uid === u).name);
  const target = names.includes('豹爪靴') && names.includes('小刀') && names.includes('幸运符');
  if (target) T.comboDone = true;
  return `<h3>🎯 动手组合一次对抗检定</h3>
    <p class="tut-lead">场景：第 1 层遭遇 <b>史莱姆娘</b>（HP ${ENEMIES.slime.hp}，防御 DC 8）。你是猫娘，<b>敏捷 3</b>。请点选手牌，凑出一次命中检定。</p>
    <div class="tut-task ${target ? 'ok' : ''}"><span class="tick">${target ? '✅' : '👉'}</span>
      ${target ? '完美！你选出了「豹爪靴 + 小刀 + 幸运符」，下面就是这次检定的完整算式。' : '练习：选出 <b>豹爪靴 1d4</b> ＋ <b>小刀 1d2</b> ＋ <b>幸运符 +1</b>（最多 3 张攻击/技能 + 1 张修正）。'}</div>
    <div class="tut-inline-cards">${cards}</div>
    <div class="tut-formula-live"><div class="check-title">${roll.title}</div>${viewFormula(roll)}
      <div class="tut-hint">公式：<span class="tut-code">1d4 + 1d2</span>（卡牌骰子）＋ <span class="tut-code">1</span>（幸运符）＋ <span class="tut-code">3</span>（敏捷加值，只加一次）</div>
    </div>
    ${target ? `<div class="tut-callout good"><b>算给我看</b>：1d4 期望 2.5，1d2 期望 1.5 → 骰子和期望 4.0；加固定 +1 与敏捷 +3 → 基础期望 8.0。
      但任一骰子掷出满点，这颗骰就让合计 <b>+1</b>（1d4 贡献 0.25、1d2 贡献 0.5）→ 合计期望 <b>8.75</b>（界面显示 8.8）。
      命中要求合计 ≥ 8：8 种等可能组合里只有 (1,1)→6 和 (2,1)→7 两种落空（(1,2) 靠 1d2 满点 +1 刚好凑到 8），6 种命中 → 命中率 <b>6/8 = 75%</b>；
      其中 5 种含满点骰 → 暴击率 <b>5/8 = 62.5%</b>（只有 (3,1) 是普通命中，且两颗同时满点的 (4,2) 能拿到 +2）。</div>
      <div style="text-align:center;margin:12px 0"><button class="btn primary" data-act="tut-combo-goto-roll">带着这组牌去掷骰 →</button>
      <button class="btn small" data-act="tut-combo-reset">重新选牌</button></div>`
      : `<div class="tut-callout">💡 <b>属性加值规则</b>：同时打多张敏捷卡时，敏捷 +3 只加一次，不是每张卡都 +3。取所选卡牌中你属性最高的那一项（事件检定则由事件指定属性）。</div>`}`;
}

/** 第 4 节：两段掷骰演出（命中检定 → 伤害幅度检定，可反复掷） */
function viewTutStep3() {
  const cards = T.rollDeck.map(c => viewCard(c, {
    action: 'tut-roll-card', uid: c.uid, selected: T.rollSel.includes(c.uid), small: true,
  })).join('');
  const hitRoll = T.rollObj || (T.rollSel.length ? buildTutCheck(T.rollSel, T.rollDeck) : null);
  const R = T.rollResult;
  const defaultHint = `<div class="tut-callout warn"><b>已为你预置推荐组合</b>：豹爪靴 + 小刀 + 幸运符；也可以取消/点选其他卡再掷。</div>`;

  let calcHtml = '';
  if (R) {
    const h = R.hitRoll, hr = R.hitRes;
    const hitParts = [`骰点 ${hr.results.join(' + ')} = ${hr.diceSum}`];
    if (h.attrKey) hitParts.push(`${ATTRS[h.attrKey].name} +${h.attrBonus}`);
    if (h.checkFlat) hitParts.push(`加值 +${h.checkFlat}`);
    if (hr.critBonus) hitParts.push(`满点 +${hr.critBonus}`);
    const hitLine = `<b>① 命中检定（对抗防御 DC ${h.dc}）</b>：${hitParts.join(' ＋ ')} ＝ <b>${hr.total}</b>，`
      + (hr.success
        ? `≥ ${h.dc} → ${hr.crit ? '<b>命中并暴击</b>（下一段伤害 ×1.5）' : '普通命中（下一段伤害不加倍）'}`
        : `< ${h.dc}，落空`);
    let dmgLine;
    if (hr.success) {
      const d = R.dmgRoll, dr = R.dmgRes;
      const dmgExpr = [`骰点 ${dr.results.join(' + ')} = ${dr.diceSum}`];
      if (d.amountFlat) dmgExpr.push(`固定加值 +${d.amountFlat}`);
      const exact = dr.total * CRIT_MULT;
      dmgLine = `<b>② 伤害幅度检定（无 DC）</b>：重掷同一组骰子，${dmgExpr.join(' ＋ ')} ＝ ${dr.total}，`
        + (hr.crit
          ? `命中暴击 → ${dr.total} × 1.5${Number.isInteger(exact) ? '' : '（向上取整）'} ＝ <b>${dr.final}</b> 点伤害`
          : `未触发暴击，直接造成 <b>${dr.final}</b> 点伤害`);
      dmgLine += `<br><b>注意：${h.attrKey ? ATTRS[h.attrKey].name + ' +' + h.attrBonus : '属性加值'}${h.checkFlat ? ' 与修正卡加值' : ''}只帮你过命中检定，不进入伤害检定。</b>`;
    } else {
      dmgLine = '<b>② 伤害幅度检定</b>：命中检定已经落空，不进行第二段（技能卡会额外 +2 回合冷却，消耗品仍照常扣次数）。';
    }
    calcHtml = `<div class="tut-callout ${hr.success ? 'good' : 'bad'}"><b>本次演算</b><br>${hitLine}<br>${dmgLine}</div>`;
  }

  const dmgChip = (R && R.hitRes.success && R.dmgRes)
    ? `<div class="tut-stage-chip">② 伤害幅度检定：骰点 ${R.dmgRes.results.join(' + ')} ＝ ${R.dmgRes.total}${R.hitRes.crit ? ` × 1.5 → <b>${R.dmgRes.final}</b>` : ` → <b>${R.dmgRes.final}</b>`} 点伤害</div>`
    : '';

  return `<h3>🎲 两段掷骰：先判定命中，再决定伤害</h3>
    <p class="tut-lead">一次攻击要掷两次骰子、点两次确认：① 与防御 DC 做对抗检定，决定<b>是否命中</b>、<b>是否暴击</b>；② 命中后重掷同一组骰子做伤害幅度检定，决定<b>打多疼</b>。骰子落定后流程会停住，点按钮才会继续——建议连掷 2~3 次体会两段的区别。</p>
    <div class="tut-task ${T.rollCount > 0 ? 'ok' : ''}"><span class="tick">${T.rollCount > 0 ? '✅' : '👉'}</span>
      练习：点「🎲 掷骰攻击」走完两段演出（已掷 ${T.rollCount} 次）。</div>
    ${!T.rollSel.length ? defaultHint : ''}
    <div class="tut-inline-cards">${cards}</div>
    <div class="tut-formula-live"><div class="check-title">${hitRoll ? hitRoll.title : '🎲 检定区'}</div>
      ${viewFormula(hitRoll)}${viewTray(hitRoll, 'tut')}${viewVerdict(hitRoll)}${dmgChip}
      <div class="actions" style="margin-top:8px"><button class="btn primary" data-act="tut-roll" ${T.rollBusy ? 'disabled' : ''}>🎲 掷骰攻击（两段检定）</button></div>
    </div>
    ${calcHtml}
    <div class="tut-card"><h4>📐 固定例子（方便对照）</h4>
      <p>一次攻击 = <b>两次掷骰 + 两次确认</b>：① 命中检定（vs 防御 DC 8）→ 点「继续 → 伤害幅度检定」；② 伤害幅度检定（无 DC）→ 点「造成伤害」。落空时只有第 ① 段。</p>
      <p>假设第 ① 段掷出 <span class="tut-code">1d4 = 3</span>、<span class="tut-code">1d2 = 1</span>（都没满点）：合计 = 3 + 1 + 1 + 3 = <b>8 ≥ 8 → 普通命中</b>（未暴击）。第 ② 段<b>重掷</b> 1d4 + 1d2，掷出多少就是多少伤害（例如 2 和 1 → 伤害 3）。</p>
      <p>假设第 ① 段掷出 <span class="tut-code">1d4 = 2</span>、<span class="tut-code">1d2 = 2</span>：1d2 满点 → 合计 <b>+1</b>，2 + 2 + 1 + 3 + 1 = <b>9 ≥ 8 → 命中并暴击</b>；第 ② 段重掷得 2 + 2 = 4 → 4 × 1.5 = <b>6</b> 点伤害（重掷得 5 → 7.5 → 向上取整 8）。两颗同时满点（1d4=4、1d2=2）则 +2，合计 12。</p>
      <p><b>满点加值</b>与<b>暴击</b>只看第 ① 段命中检定：每颗满点骰让合计 +1，命中且含满点骰才让第 ② 段伤害 ×1.5（向上取整）；第 ② 段自己掷出满点只是基础伤害高，不会再加倍。治疗与营地休整的大成功是额外 +2，事件则是追加奖励。</p>
    </div>`;
}

/** 第 5 节：两类检定与属性加值 */
function viewTutStep4() {
  const isAtk = T.compareMode === 'attack';
  const boots = T.comboDeck.find(c => c.id === 'claw_boots');
  const charm = T.comboDeck.find(c => c.id === 'lucky_charm');
  const potion = T.comboDeck.find(c => c.id === 'potion');
  const cards = isAtk ? [boots, charm] : [potion];
  const roll = isAtk
    ? buildCheck({ cards, attrKey: 'dex', attrBonus: 3, dc: 8 })
    : buildCheck({ cards });
  if (isAtk) { roll.title = '⚔️ 命中检定 vs DC 8（对抗检定）'; roll.kind = 'attack'; }
  else { roll.title = '💚 治疗 · 体质属性 · 幅度检定（无 DC）'; roll.kind = 'heal'; }
  return `<h3>⚖️ 两类检定：对抗 vs 幅度</h3>
    <p class="tut-lead">游戏里所有随机判定只分两类。切换标签对比它们的公式，注意属性加值与修正卡什么时候生效。</p>
    <div class="tut-tabs">
      <button class="tut-tab ${isAtk ? 'active' : ''}" data-act="tut-compare" data-mode="attack">⚔️ 攻击（对抗检定）</button>
      <button class="tut-tab ${!isAtk ? 'active' : ''}" data-act="tut-compare" data-mode="heal">💚 治疗（幅度检定）</button>
    </div>
    <div class="tut-formula-live"><div class="check-title">${roll.title}</div>${viewFormula(roll)}</div>
    ${isAtk ? `<div class="tut-card"><h4>对抗检定：合计 ≥ DC 才成功</h4>
      <p>例子：<b>豹爪靴 1d4</b> ＋ <b>幸运符 +1</b> ＋ 敏捷 3，对抗史莱姆娘 DC 8。</p>
      <p>公式 <span class="tut-code">1d4 + 1 + 3</span> → 基础合计 5~8，合计期望 6.75，命中率 <b>25%</b>（只有掷出满点 4，靠满点 +1 到 9 才够 DC 8，而且这一下直接是暴击）。</p>
      <p><b>伤害</b>用「幅度检定」另算：只取骰子点数 + 卡牌固定加值 = <span class="tut-code">1d4</span>（1~4），<b>不含</b>敏捷 +3 和幸运符 +1。命中且满点（暴击）时伤害 <b>×1.5</b>（向上取整）。</p>
      <div class="tut-callout warn">结论：修正卡提高的是「命中率」，不是「伤害」。想打更疼，要多叠骰子或靠暴击。</div></div>`
      : `<div class="tut-card"><h4>幅度检定：骰子决定效果大小，不会失败</h4>
      <p>例子：<b>药水 1+1d2</b>，回复 <span class="tut-code">1 + 1d2</span> = 2~3 点，期望 <b>2.5</b>；掷出 1d2 满点（2）时大成功，额外 +2 → 回复 <b>5</b> 点。</p>
      <p><b>不加属性加值、不对抗 DC、不吃修正卡</b>，也永远不存在"治疗失败"。治疗卡在属性归类上属于<b>体质</b>，但幅度检定仍不加体质加值。营地休整 <span class="tut-code">6+1d4</span> 同理（7~10，期望 8.5）。</p>
      <div class="tut-callout good">所以问题「幸运符 +1 会让药水多回 1 点血吗？」答案是<b>不会</b>：治疗卡与命中检定互斥，且修正卡不参与幅度检定。</div></div>`}
    <table class="tut-table"><tr><th>检定类型</th><th>公式</th><th>成功条件</th><th>常见场景</th></tr>
      <tr><td>对抗检定</td><td>骰子和 + 卡牌固定加值 + 修正卡 + 属性加值（一次）</td><td>合计 ≥ DC</td><td>攻击、事件、抵抗魅惑、敌人攻击你</td></tr>
      <tr><td>幅度检定</td><td>骰子和 + 公式固定加值</td><td>必定生效</td><td>伤害、治疗、营地休整</td></tr></table>`;
}

/** 第 6 节：规则小测验 */
function viewTutStep5() {
  const qs = TUT_QUIZ.map((q, i) => {
    const chosen = T.quiz[i];
    const opts = q.opts.map(([k, label]) => {
      const cls = chosen == null ? '' : (k === q.right ? 'right' : (chosen === k ? 'wrong' : ''));
      return `<button class="tut-opt ${cls}" data-act="tut-quiz" data-q="${i}" data-a="${k}">${k}. ${label}</button>`;
    }).join('');
    const fb = chosen == null ? '' : `<div class="tut-feedback ${chosen === q.right ? 'ok' : 'no'}">${chosen === q.right ? q.why : '再想想：' + q.wrongWhy}</div>`;
    return `<div class="tut-quiz"><div class="q">${q.q}</div><div class="tut-opts">${opts}</div>${fb}</div>`;
  }).join('');
  const correct = Object.keys(T.quiz).filter(k => T.quiz[k] === TUT_QUIZ[k].right).length;
  return `<h3>⚔️ 战斗规则小测验</h3>
    <p class="tut-lead">用 3 道真实情景题检验理解，答错会给出对应规则解释；可以反复试。</p>
    <div class="tut-task ${correct === 3 ? 'ok' : ''}"><span class="tick">${correct === 3 ? '✅' : '👉'}</span>
      答对 ${correct}/3 题。全部答对后即可进入地图与资源决策，或直接点右侧「下一节」。</div>
    ${qs}
    <div class="tut-callout"><b>补充：敌人行为牌堆</b> 每回合翻一张执行；感知决定预览张数（<span class="tut-code">1 + ⌊感知/2⌋</span>）。「蓄力」会让下一次攻击的检定与伤害都 +N；「黏液包裹」让你下回合命中检定 −2；「魅惑」触发一次 vs 意志检定，失败下回合无法攻击。</div>`;
}

/** 第 7 节：地图与资源决策 */
function viewTutStep6() {
  const sc = TUT_SCENARIOS.find(s => s.k === T.scenario);
  const opts = TUT_SCENARIOS.map(s => `<button class="tut-scenario-opt ${T.scenario === s.k ? 'picked' : ''}" data-act="tut-scenario" data-k="${s.k}">
    <b>${s.icon} ${s.title}</b><div class="tut-hint">${s.verdict}</div></button>`).join('');
  return `<h3>🗺️ 地图与资源决策</h3>
    <p class="tut-lead">7 层分支地图，只能沿连线前进；每局保证「倒塌石门」事件必现（敏捷 DC 9，成功得幸运符，大成功额外 +15 金币）。</p>
    <div class="tut-card"><h4>节点速查</h4>
      <table class="tut-table"><tr><th>节点</th><th>做什么</th><th>关键数值</th></tr>
        <tr><td>⚔️ 战斗 / 💀 精英</td><td>击败敌人，拿金币与战利品：普通三选一（消耗品 / 装备，不掉技能）；精英四选二（第 4 张小概率出技能，否则稀有消耗品 / 装备）；确认前可改选</td><td>普通 DC 8~10；精英蛛娘 DC 11，金币 32~42</td></tr>
        <tr><td>🪙 商店</td><td>买卡，或出售不需要的卡牌换金币</td><td>出售价 = 原价 50%（向下取整）；牌组无上限，出售时至少保留 3 张</td></tr>
        <tr><td>❓ 事件</td><td>指定属性对抗检定，成功/失败/大成功三档结果</td><td> DC 8~10；倒塌石门 DC 9</td></tr>
        <tr><td>⛺ 营地</td><td>休整回血，或磨爪为下一场首回合 +3</td><td>休整 6+1d4（7~10，期望 8.5）</td></tr>
        <tr><td>🐉 首领（第 7 层）</td><td>龙娘·绯炎，固定节奏：龙爪 → 蓄力 → 龙息</td><td>HP ${ENEMIES.dragon.hp} / 防御 DC 12</td></tr></table>
    </div>
    <div class="tut-task ${sc ? 'ok' : ''}"><span class="tick">${sc ? '✅' : '👉'}</span>
      情景练习：第 4 层，你 <b>HP 22/${RACES.catgirl.hp}</b>、<b>🪙25</b>、牌组 <b>8 张</b>，下一层可选营地 / 商店 / 精英。点一个看看分析。</div>
    <div>${opts}</div>
    ${sc ? `<div class="tut-callout ${sc.k === 'camp' ? 'good' : sc.k === 'elite' ? 'bad' : 'warn'}">
      <b>${sc.icon} ${sc.title} · ${sc.verdict}</b><br>${sc.body}</div>` : ''}`;
}

/** 第 8 节：实战演练教练栏 */
function viewTutStep7() {
  return `<h3>🔥 实战演练：打完一整轮</h3>
    <p class="tut-lead">下面会开启一场<b>隔离的练习战斗</b>（对手史莱姆娘，练习 HP 调高至 32 以便完整演练一整轮），使用真实游戏界面与规则，不影响正式进度。</p>
    <div class="tut-callout good">演练任务：① 选牌并掷骰攻击 → ② 结束回合看敌人行动 → ③ 用治疗卡回血（即使满血也可练习）。全部完成后即可开始真正冒险。</div>
    <div style="text-align:center;margin:18px 0"><button class="btn primary big" data-act="tut-practice">进入练习战斗 🎲</button></div>`;
}

function viewTutorialCoach() {
  if (!T || !T.active || T.step !== 7) return '';
  const p = T.practice;
  const cs = (ok, label) => `<span class="cc-item ${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${label}</span>`;
  const tip = (G && G.screen !== 'battle') ? '练习战已结束，点击「开始真正冒险」进入正式旅途'
    : !p.attacked ? '点选「豹爪靴 + 小刀 + 幸运符」，再点「🎲 掷骰攻击」'
    : !p.endedTurn ? '攻击结算后点「结束回合 ⏭」，观察敌人翻出的行为卡'
    : !p.healed ? '点选「药水」再点「💚 掷骰治疗」，体验幅度检定'
    : '三项全部完成！可以开始真正冒险了';
  return `<div class="tut-coach">
    <div class="cc-icon">${T.practiceDone ? '🏆' : '🎓'}</div>
    <div class="cc-body"><div class="cc-title">${T.practiceDone ? '教程完成！你已掌握核心操作' : '实战教练：' + tip}</div>
      <div class="cc-list">${cs(p.attacked, '掷骰攻击')}${cs(p.endedTurn, '结束回合')}${cs(p.healed, '掷骰治疗')}</div></div>
    <div class="cc-actions">
      <button class="btn tiny" data-act="tut-step" data-i="0">📖 回看教程</button>
      <button class="btn tiny" data-act="tut-practice-skip">跳过实操</button>
      <button class="btn primary small" data-act="tut-start-adventure">开始真正冒险 🎲</button>
    </div>
  </div>`;
}
