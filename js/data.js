// 殭屍之王 — 數值表（平衡都調這裡）
window.Z = window.Z || {};
(function () {
  const Z = window.Z;
  Z.rnd = (a, b) => a + Math.random() * (b - a);
  Z.pick = a => a[Math.floor(Math.random() * a.length)];

  // ---- 殭屍種類 ----（血都很厚，不會兩三槍就倒）
  Z.ZTYPES = {
    walker: { name: '行屍', hp: 420, speed: 1.6, bite: 20, barrier: 16, color: 0x6f9a52, cloth: 0x5a6b7a, scale: 1.0, cost: 20, weight: 50, desc: '基本款，便宜耐打，數量就是力量' },
    runner: { name: '狂奔屍', hp: 240, speed: 4.0, bite: 16, barrier: 8, color: 0xa8c46a, cloth: 0xb0433a, scale: 0.92, cost: 40, weight: 20, desc: '跑超快，適合繞到後門、衝進去咬人' },
    tank: { name: '肉盾屍', hp: 1500, speed: 1.1, bite: 26, barrier: 50, color: 0x4f6b3a, cloth: 0x3a3f4a, scale: 1.45, cost: 90, weight: 12, desc: '血超厚、拆門很快，走前面幫大家擋子彈' },
    bomber: { name: '爆破屍', hp: 280, speed: 2.3, bite: 10, barrier: 12, color: 0x8f8a45, cloth: 0x6b5a3a, scale: 1.05, cost: 60, weight: 10, blast: 750, blastR: 3, desc: '自動衝去炸門（沒門就炸窗），範圍爆炸也會傷人' },
    spitter: { name: '噴吐屍', hp: 300, speed: 1.5, bite: 10, barrier: 8, color: 0x5fb070, cloth: 0x4a5a3a, scale: 1.0, cost: 70, weight: 8, range: 9, spit: 35, spitCd: 2.5, desc: '遠距離吐感染酸液，可以隔著窗戶感染人類' },
  };
  Z.ZORDER = ['walker', 'runner', 'tank', 'bomber', 'spitter'];
  // 被咬轉化的人類 → 行屍
  Z.INFECTED = 'walker';

  // ---- 殭屍王職業 ----
  Z.KINGS = {
    brute: { name: '狂暴屍王', desc: '近戰坦克：血最厚、咬最痛，可以衝第一個扛子彈', hp: 3600, speed: 2.6, bite: 55, barrier: 70 },
    toxic: { name: '劇毒屍王', desc: '遠程職業：射程 11 的強力感染酸液，躲在後面也能感染', hp: 2200, speed: 2.4, bite: 35, barrier: 30, range: 11, spit: 70, spitCd: 1.6 },
    herald: { name: '號令屍王', desc: '光環：附近 6 格殭屍攻擊 +30%、每秒回血 2%', hp: 2600, speed: 2.5, bite: 45, barrier: 40, aura: 6 },
    breaker: { name: '破牆者', desc: '一拳拆門：門窗打一下就破（蓄力 0.5 秒），但血量、速度、咬人都偏弱', hp: 1700, speed: 2.3, bite: 24, barrier: 0, breaker: 0.5 },
  };
  Z.KING_ORDER = ['brute', 'toxic', 'herald', 'breaker'];
  // 殭屍王等級：出征拿經驗，也可以花血肉餵食；每級能力微幅提升
  Z.KING_MAX = 30;
  Z.kingXpNeed = lv => 60 + 40 * lv;
  Z.KING_LV = { hp: 0.03, dmg: 0.02, speed: 0.005 };   // 每升 1 級：HP +3%、咬人／拆門／酸液 +2%、速度 +0.5%
  Z.KING_FEED = { cost: 60, xp: 50 };                   // 餵食一次
  // 出征經驗：有帶殭屍王才拿得到
  Z.kingXpGain = (r, levelIdx) => 20 + r.conv * 6 + r.kingConv * 10 + (r.win ? 40 * (levelIdx + 1) : 0);

  // ---- 人類槍械 ----（彈夾、換彈時間、命中率、卡彈機率）
  Z.WEAPONS = {
    pistol: { name: '手槍', dmg: 28, rate: 2.2, mag: 12, reload: 1.6, acc: 0.72, jam: 0.02, range: 13, pellets: 1 },
    shotgun: { name: '霰彈槍', dmg: 22, rate: 0.9, mag: 6, reload: 3.2, acc: 0.55, jam: 0.03, range: 8, pellets: 6 },
    rifle: { name: '步槍', dmg: 70, rate: 1.0, mag: 8, reload: 2.4, acc: 0.85, jam: 0.015, range: 22, pellets: 1 },
    smg: { name: '衝鋒槍', dmg: 17, rate: 8, mag: 30, reload: 2.2, acc: 0.45, jam: 0.04, range: 11, pellets: 1 },
    sniper: { name: '狙擊槍', dmg: 200, rate: 0.4, mag: 5, reload: 3.5, acc: 0.92, jam: 0.01, range: 30, pellets: 1 },
  };
  Z.UNJAM = 1.8;           // 排除卡彈要幾秒
  Z.HUMAN_RESIST = { gunner: 220, civ: 110 }; // 人類抵抗力（被咬／被吐到 0 就變殭屍）
  Z.TURN_TIME = 1.2;       // 變身時間
  Z.CLIMB = 0.85;          // 翻破窗時的速度倍率
  Z.BODY_R = 0.22;         // 殭屍身體半徑（撞牆、擠門用）

  // ---- 巢穴建設 ----
  Z.LAIR = {
    treadmill: { name: '殭屍跑步機', desc: '所有殭屍速度 +6%／級', max: 5, base: 80 },
    gym: { name: '殭屍健身房 GYM', desc: '所有殭屍 HP +12%／級', max: 5, base: 90 },
    teeth: { name: '磨牙石', desc: '咬人、拆門傷害 +10%／級', max: 5, base: 90 },
    bombshop: { name: '爆破工坊', desc: '爆破屍爆炸威力 +20%、範圍 +0.3／級', max: 5, base: 70 },
    acid: { name: '酸液池', desc: '噴吐屍（含劇毒屍王）射程 +0.8、感染力 +12%／級', max: 5, base: 70 },
    hatchery: { name: '孵化場', desc: '每次出征後，免費孵出 1 隻行屍／級', max: 5, base: 100 },
    jobcenter: { name: '職訓局', desc: '把行屍送去轉職：Lv1 狂奔屍、爆破屍／Lv2 噴吐屍／Lv3 肉盾屍／Lv4 學費 -30%', max: 4, base: 120 },
  };
  Z.LAIR_ORDER = ['treadmill', 'gym', 'teeth', 'bombshop', 'acid', 'hatchery', 'jobcenter'];
  // 職訓局：行屍轉職（要幾級才能轉）
  Z.JOBS = { runner: 1, bomber: 1, spitter: 2, tank: 3 };
  Z.jobFee = (t, lv) => Math.round((Z.ZTYPES[t].cost - Z.ZTYPES.walker.cost) * 0.75 * (lv >= 4 ? 0.7 : 1));
  Z.lairCost = (k, lv) => Z.LAIR[k].base * (lv + 1);

  // ---- 召喚 ----
  // ---- 爆破 ----
  Z.WALL_HITS = 2;   // 牆壁要炸幾次才會破（門窗一炸就開）
  Z.WALL_BLAST_R = 1.35; // 爆炸波及牆壁的距離（爆破工坊每級 +0.15）

  Z.GACHA_COST = 50; // 隨機召喚：1~3 隻，依權重抽種類

  // ---- 關卡（人類據點）----
  // 槍手位置名稱見 world.js 的 POSTS
  Z.LEVELS = [
    {
      name: '社區便利商店', desc: '3 個拿手槍的店員守著，門窗都很普通。', reward: 120, bar: 1.0, armor: 1.0, civ: 4,
      gunners: [['pistol', 'counter'], ['pistol', 'winF1'], ['pistol', 'balc1']],
    },
    {
      name: '加油站便利店', desc: '店長拿霰彈槍守後門，陽台有步槍，門窗加固過。', reward: 220, bar: 1.1, armor: 1.5, civ: 5,
      gunners: [['pistol', 'winF1'], ['shotgun', 'counter'], ['pistol', 'winB1'], ['rifle', 'balc1'], ['shotgun', 'backdoor'], ['pistol', 'winR']],
    },
    {
      name: '警察駐守便利店', desc: '警察進駐（穿防彈背心，很難感染）：陽台狙擊、衝鋒槍守前窗，門窗很硬。', reward: 400, bar: 2.0, armor: 2.0, civ: 4,
      gunners: [['rifle', 'balc1'], ['sniper', 'balc2'], ['smg', 'winF1'], ['smg', 'winF2'], ['shotgun', 'backdoor'], ['pistol', 'winL'], ['rifle', 'up1'], ['smg', 'winR'], ['shotgun', 'winB1']],
    },
  ];

  Z.DONATE_URL = 'https://www.paypal.com/paypalme/doge9687';
  Z.SECRET = { '7777777': 99999 };  // 神秘模式：密碼 → 血肉

  Z.START = { flesh: 150, army: { walker: 10, runner: 3, tank: 1, bomber: 2, spitter: 1 }, king: 'brute' };
  Z.TIME_LIMIT = 300; // 每場進攻最多幾秒
})();
