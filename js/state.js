/* ===== 5. 游戏状态与卡组操作  6. 地图生成 ===== */
/* ============ 5. 游戏状态与卡组操作 ============ */
let G = null;          // 全局游戏状态
let UID = 1;           // 卡牌实例 id 计数器

/** 由卡牌库生成一张卡牌实例 */
function makeCard(id) {
  const t = CARD_DB[id];
  if (!t) { console.warn('未知卡牌：', id); return null; }
  const card = Object.assign({ uid: 'c' + (UID++), id }, t, {
    uses: t.uses != null ? t.uses : null,
    maxUses: t.uses != null ? t.uses : null,
    cd: t.cd || 0,
    cdLeft: 0,
  });
  if (card.type === 'equip') card.equipped = false;
  return card;
}
/** 基础动作：不占牌组、无限次的保底攻击 */
function basicCard() {
  return { uid: 'basic', id: 'basic', name: '徒手攻击', type: 'basic', kind: 'attack', attr: 'str',
           dice: '1d2', bonus: 0, icon: '✊', desc: '力量检定 1d2。基础动作，不占牌组。' };
}
function findCard(uid) {
  if (uid === 'basic') return basicCard();
  return G.player.deck.find(c => c.uid === uid) || null;
}
function deckSize() { return G.player.deck.length; }
/** 已装备的装备卡（只有它们会进入检定与战斗手牌） */
function equippedCards() { return G.player.deck.filter(c => c.type === 'equip' && c.equipped); }
function equippedCount() { return equippedCards().length; }
/** 获得卡牌并放入牌组：装备在空槽时自动装备 */
function addCardToDeck(id) {
  const c = makeCard(id);
  if (!c) return c;
  if (c.type === 'equip' && equippedCount() < EQUIP_SLOTS) c.equipped = true;
  G.player.deck.push(c);
  return c;
}
function removeCardFromDeck(uid) {
  const i = G.player.deck.findIndex(c => c.uid === uid);
  if (i >= 0) G.player.deck.splice(i, 1);
}
/** 获得新卡：牌组无张数上限，直接加入 */
function gainCard(cardId) { addCardToDeck(cardId); return true; }

/** 当前是否处于检定 / 战斗，不能调整装备 */
function equipLocked() {
  return !!(G && (G.screen === 'battle' || G.screen === 'event' || (G.modal && G.modal.type === 'check')));
}
/** 在卡组页面装备 / 卸下装备（检定与战斗中禁止调整） */
function toggleEquip(uid) {
  if (!G || !G.player) return;
  if (equipLocked()) { toast('检定与战斗中不能调整装备'); return; }
  const c = findCard(uid);
  if (!c || c.type !== 'equip') return;
  if (c.equipped) {
    c.equipped = false;
    log(`🔵 卸下【${c.name}】。`, 'info');
  } else {
    if (equippedCount() >= EQUIP_SLOTS) { toast(`装备栏已满（最多 ${EQUIP_SLOTS} 件），先卸下一件`); return; }
    c.equipped = true;
    log(`🔵 装备【${c.name}】。`, 'info');
  }
  render();
}

/** 卡牌出售价：原价 50%（向下取整，最低 1 金币）；专属技能不可出售 */
function sellPrice(card) {
  if (!card || card.type === 'basic' || card.exclusive) return 0;
  return Math.max(1, Math.floor((card.price || 0) * SELL_RATE));
}

/** 结算卡牌代价：消耗品扣次数（用完移除）、技能卡进入冷却（检定失败冷却更长） */
function consumeCards(cards, { applyCd = false, fail = false } = {}) {
  for (const c of cards) {
    if (!c || c.type === 'basic') continue;
    const real = G.player.deck.find(x => x.uid === c.uid);
    if (!real) continue;
    if (real.type === 'consumable') {
      real.uses -= 1;
      if (real.uses <= 0) { removeCardFromDeck(real.uid); log(`【${real.name}】用尽，从卡组移除。`, 'warn'); }
    } else if (real.type === 'skill' && applyCd) {
      real.cdLeft = real.cd + (fail ? 2 : 0);
      log(fail ? `【${real.name}】落空，进入更长冷却（${real.cdLeft} 回合）。` : `【${real.name}】进入冷却（${real.cdLeft} 回合）。`, 'info');
    }
  }
}

function log(text, cls = 'info') {
  G.log.push({ text, cls });
  if (G.log.length > 90) G.log.shift();
}
let toastTimer = null;
function toast(msg) {
  G.toast = msg; render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (G && G.toast === msg) { G.toast = null; if (!G.busy) render(); } }, 2200);
}

function healPlayer(n) {
  const p = G.player;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + n);
  log(`💚 恢复 ${p.hp - before} 点生命（掷出 ${n}）。`, 'good');
}
/** 玩家受到伤害；先消耗护盾，致命时尝试触发「九命」 */
function damagePlayer(n, source) {
  const p = G.player;
  if (p.ward > 0) {
    const absorbed = Math.min(n, p.ward);
    n -= absorbed; p.ward -= absorbed;
    log(`🛡️ 护身结界吸收了 ${absorbed} 点伤害（剩余 ${p.ward}）。`, 'good');
    if (n <= 0) return;
  }
  p.hp -= n;
  log(`💥 ${source} 造成 ${n} 点伤害。`, 'bad');
  if (p.hp <= 0) {
    const nine = p.passives.find(x => x.id === 'nine_lives');
    if (nine && nine.cdLeft <= 0) {
      p.hp = 1; nine.cdLeft = nine.cd;
      log('✨【九命】触发！你从致命一击中逃生（保留 1 点生命）。', 'good');
    } else p.hp = 0;
  }
}
/** 玩家闪避 DC：基础 6 + 敏捷加值 */
function playerDodgeDC() { return 6 + G.player.attrs.dex; }
/** 高感知可预览更多敌人行为卡 */
function previewCount() { return 1 + Math.floor(G.player.attrs.wis / 2); }

function createState() {
  return {
    screen: 'title', race: 'catgirl',
    player: null, map: null, pos: { layer: 0, idx: 0 },
    battle: null, event: null, shop: null, camp: null, reward: null, ending: null, mission: null,
    modal: null, toast: null, log: [], busy: false,
    stats: { turns: 0, kills: 0, checks: 0, rolls: 0, crits: 0, nodes: 0 },
  };
}

/** 开局：按种族数据生成主角与初始卡组，并生成地图 */
function newGame(raceKey = 'catgirl') {
  UID = 1;
  const key = RACES[raceKey] ? raceKey : 'catgirl';
  G = createState();
  G.race = key;
  const race = RACES[key];
  G.player = {
    name: race.name, icon: race.icon, img: race.img, title: race.title,
    hp: race.hp, maxHp: race.hp,
    attrs: Object.assign({}, race.attrs),
    gold: race.gold,
    deck: [],
    passives: (race.passives || []).map(id => Object.assign({ id, cdLeft: 0 }, PASSIVES[id])),
    sharpen: 0,                       // 营地「磨爪」：下一场战斗首回合攻击 +3
    ward: 0,                          // 事件「灰烬炼金锅」：护身结界，下次受到的伤害减少该值
  };
  race.deck.forEach(id => addCardToDeck(id));
  G.map = genMap();
  G.screen = 'map';
  log(`🎲 ${race.name}踏上了旅途。点击地图上闪烁的节点前进。`, 'sys');
  render();
}

/* ============ 6. 地图生成（分支随机） ============ */
const MAP_LAYERS = 7;   // 第 1~6 层为普通节点，第 7 层为首领

function genMap() {
  const layers = [[{ layer: 0, idx: 0, type: 'start', next: [], done: true }]];
  // 每层允许出现的节点类型与权重
  const allowed = {
    1: [['battle', 5], ['event', 3]],
    2: [['battle', 4], ['event', 3], ['shop', 2], ['mission', 1]],
    3: [['battle', 4], ['elite', 2], ['event', 2], ['camp', 2], ['mission', 1]],
    4: [['battle', 3], ['elite', 3], ['shop', 2], ['event', 2], ['camp', 1], ['mission', 1]],
    5: [['battle', 3], ['elite', 3], ['camp', 2], ['shop', 1], ['event', 2], ['mission', 1]],
    6: [['camp', 4], ['shop', 3], ['battle', 2]],
  };
  for (let L = 1; L < MAP_LAYERS; L++) {
    const count = L === 1 ? 3 : randInt(2, 4);
    const nodes = [];
    for (let i = 0; i < count; i++) nodes.push({ layer: L, idx: i, type: weightedPick(allowed[L]), next: [], done: false });
    layers.push(nodes);
  }
  layers.push([{ layer: MAP_LAYERS, idx: 0, type: 'boss', next: [], done: false }]);

  // 保证各类节点至少出现一次（把多余的战斗节点改掉）
  const ensure = (type, range, min) => {
    const count = layers.flat().filter(n => n.type === type).length;
    const cands = layers.flat().filter(n => range.includes(n.layer) && n.type === 'battle');
    for (let i = count; i < min && cands.length; i++) cands.splice(Math.floor(Math.random() * cands.length), 1)[0].type = type;
  };
  ensure('battle', [1, 2, 3, 4, 5], 3);
  ensure('elite', [3, 4, 5], 1);
  ensure('shop', [2, 3, 4, 5, 6], 1);
  ensure('camp', [3, 5, 6], 2);
  ensure('event', [1, 2, 3, 4, 5], 1);
  ensure('mission', [2, 3, 4, 5], 1);   // 特殊任务：每局至少 1 个
  // 兜底：若第 2~5 层没有战斗节点可转换，则牺牲一个非唯一的普通节点改为特殊任务
  if (!layers.flat().some(n => n.type === 'mission')) {
    const flat = layers.flat();
    const count = t => flat.filter(n => n.type === t).length;
    const inRange = flat.filter(n => n.layer >= 2 && n.layer <= 5);
    let pool = inRange.filter(n => n.type === 'battle');
    if (!pool.length) pool = inRange.filter(n => n.type === 'camp' && count('camp') > 1);
    if (!pool.length) pool = inRange.filter(n => n.type !== 'event' || count('event') > 1);
    if (!pool.length) pool = inRange.filter(n => n.type !== 'event');
    if (pool.length) pool[Math.floor(Math.random() * pool.length)].type = 'mission';
  }

  // 分配敌人与事件内容（「倒塌石门」必定出现）
  const eventNodes = layers.flat().filter(n => n.type === 'event');
  const eventOrder = shuffle(Object.keys(EVENTS).filter(id => id !== 'stone_gate'));
  eventNodes.forEach((n, i) => { n.event = i === 0 ? 'stone_gate' : eventOrder[(i - 1) % eventOrder.length]; });
  layers.flat().forEach(n => {
    if (n.type === 'battle') n.enemy = n.layer <= 2 ? pick(['slime', 'slime', 'wolf']) : pick(['slime', 'wolf', 'wolf']);
    if (n.type === 'elite') n.enemy = 'spider';
    if (n.type === 'boss') n.enemy = 'dragon';
  });

  // 连边：每个节点至少一条出边，下一层每个节点至少一条入边，尽量不交叉
  for (let L = 0; L < layers.length - 1; L++) {
    const cur = layers[L], nxt = layers[L + 1];
    const m = cur.length, n = nxt.length;
    const base = i => (m === 1 ? 0 : Math.round(i * (n - 1) / (m - 1)));
    cur.forEach((node, i) => { node.next = [base(i)]; });
    for (let i = 0; i < m; i++) {
      if (Math.random() > 0.45) continue;
      const b = base(i);
      const leftMax = i > 0 ? Math.max.apply(null, cur[i - 1].next) : -1;
      const rightMin = i < m - 1 ? Math.min.apply(null, cur[i + 1].next) : n;
      const cand = [b + 1, b - 1].filter(j => j >= 0 && j < n && j > leftMax && j < rightMin && !cur[i].next.includes(j));
      if (cand.length) cur[i].next.push(cand[0]);
    }
    nxt.forEach((_, j) => {
      if (cur.some(node => node.next.includes(j))) return;
      const i = n === 1 ? 0 : Math.round(j * (m - 1) / Math.max(1, n - 1));
      if (!cur[i].next.includes(j)) cur[i].next.push(j);
    });
    cur.forEach(node => node.next.sort((a, b) => a - b));
  }
  return { layers };
}

/** 进入地图节点 */
function enterNode(layer, idx) {
  const node = G.map.layers[layer] && G.map.layers[layer][idx];
  if (!node || layer !== G.pos.layer + 1) return;
  const cur = G.map.layers[G.pos.layer][G.pos.idx];
  if (!cur.next.includes(idx)) return;                 // 只能走连线
  G.pos = { layer, idx };
  node.done = true;
  G.stats.nodes++;
  log(`🗺 第 ${layer} 层：${NODE_TYPES[node.type].name}`, 'sys');
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') startBattle(node.enemy);
  else if (node.type === 'event') startEvent(node.event);
  else if (node.type === 'shop') startShop();
  else if (node.type === 'camp') startCamp();
  else if (node.type === 'mission') startMissionPrep();
}
