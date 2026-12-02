// 介面：巢穴整備、進攻部署、戰鬥、結算、系統設定、存檔、主迴圈（文字都走 Z.t 多語系）
(function () {
  const Z = window.Z, R = Z.R, Bt = Z.battle, t = Z.t;
  const $ = s => document.querySelector(s);
  const SAVE_KEY = 'zombie-king-save-v1';
  const UI = Z.UI = { screen: 'lair', tab: 'lair', sel: null, level: 0, placing: null, speed: 1, paused: false };
  let S = null, B = null, toastT = null, panelT = 0;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------- 存檔 ----------------
  function newSave() { return { v: 1, name: '', flesh: Z.START.flesh, army: Object.assign({}, Z.START.army), lair: {}, king: Z.START.king, kingLv: 1, kingXp: 0, unlocked: 1, plans: {}, savedPlans: {}, free: false, stats: { wins: 0, conv: 0, raids: 0 } }; }
  let noSave = false; // 匯入存檔、重新載入前停止自動存檔，免得被舊進度蓋回去
  function save() { if (noSave) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 無痕模式 */ } }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1) return Object.assign(newSave(), s); } catch (e) { /* 壞檔 */ } return newSave(); }
  function toast(msg, kind) {
    const el = $('#toast'); el.textContent = msg; el.className = kind || ''; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2200);
  }
  const mods = () => Z.mods(S);
  // 殭屍王經驗：升級時回傳升了幾級
  function addKingXp(xp) {
    let up = 0;
    S.kingXp += xp;
    while (S.kingLv < Z.KING_MAX && S.kingXp >= Z.kingXpNeed(S.kingLv)) { S.kingXp -= Z.kingXpNeed(S.kingLv); S.kingLv++; up++; }
    if (S.kingLv >= Z.KING_MAX) S.kingXp = 0;
    return up;
  }

  // ---------------- 墓地自然復甦（第 8 輪）----------------
  const armyTotal = () => Object.values(S.army).reduce((a, b) => a + b, 0);
  function regen() {
    const now = Date.now(), ms = Z.REGEN.sec * 1000, tot = armyTotal();
    if (!S.regenAt || tot >= Z.REGEN.cap) { S.regenAt = now; return 0; }
    const n = Math.min(Z.REGEN.cap - tot, Math.floor((now - S.regenAt) / ms));
    if (n <= 0) return 0;
    S.army.walker = (S.army.walker || 0) + n;
    S.regenAt = tot + n >= Z.REGEN.cap ? now : S.regenAt + n * ms;
    save(); return n;
  }
  function regenText() {
    if (armyTotal() >= Z.REGEN.cap) return '';
    const left = Math.max(0, Math.ceil((S.regenAt + Z.REGEN.sec * 1000 - Date.now()) / 1000));
    return t('top.regen', { t: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });
  }
  // ---------------- 血肉工廠（第 9 輪）：每分鐘產 等級×1 血肉，離線最多算 12 小時 ----------------
  function factory() {
    const lv = S.lair.factory || 0, now = Date.now(), F = Z.FACTORY, ms = lv ? 86400000 / (F.perDay * lv) : 0, cap = F.capH * 3600 * 1000;
    if (!lv || !S.factAt) { S.factAt = now; return 0; }
    const el = now - S.factAt, n = Math.floor(Math.min(el, cap) / ms);
    if (n <= 0) return 0;
    const got = n;   // 每 ms 毫秒 1 血肉
    S.flesh += got;
    S.factAt = el > cap ? now : S.factAt + n * ms;
    save(); return got;
  }
  function factText() {
    const lv = S.lair.factory || 0; if (!lv) return '';
    const left = Math.max(0, Math.ceil((S.factAt + 86400000 / (Z.FACTORY.perDay * lv) - Date.now()) / 1000));
    return t('top.factory', { n: lv * Z.FACTORY.perDay, t: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });   // 第 16 輪：每天產量＋下一個倒數
  }
  function regenTick() {
    const got = factory();
    if (got) { topbar(); if (UI.screen === 'lair' && !document.querySelector('#panel :focus')) renderPanel(); }   // 第 16 輪：最快 54 秒才 1 個，進帳時整個刷新
    else { const fe = $('#fact'); if (fe) fe.textContent = factText(); }
    const n = regen();
    if (n) { toast(t('toast.regen', { n }), 'good'); topbar(); if (UI.screen === 'lair') { refreshLair(); renderPanel(); } else if (UI.screen === 'deploy') renderPanel(); return; }
    const el = $('#regen'); if (el) el.textContent = regenText();
  }

  // 作者其他遊戲（設定的支持作者區＋點玩家名稱的斗內視窗）
  const otherGames = () => `<div class="ogames"><div class="oglabel">🎮 ${t('og.title')}</div><div class="oglist"><a class="oglink" href="https://meowoof-knights.vercel.app" target="_blank" rel="noopener noreferrer">🛡️ ${t('og.armor')}</a><a class="oglink" href="https://meowoof-shop-2.vercel.app" target="_blank" rel="noopener noreferrer">🐱 ${t('og.cat')}</a><a class="oglink" href="https://star-freight-game.vercel.app" target="_blank" rel="noopener noreferrer">🚀 ${t('og.star')}</a><a class="oglink" href="https://maldives-before-i-die.vercel.app" target="_blank" rel="noopener noreferrer">🏝️ ${t('og.mal')}</a><a class="oglink" href="https://sky-rift-idle.vercel.app" target="_blank" rel="noopener noreferrer">☁️ ${t('og.sky')}</a><a class="oglink" href="https://floating-kingdom.vercel.app" target="_blank" rel="noopener noreferrer">🚢 ${t('og.air')}</a></div></div>`;
  // ---------------- 頂部 ----------------
  function topbar() {
    document.title = t('title');
    $('#brand').innerHTML = t('title') + (Z.settings.lang === 'en' ? '' : ' <small>ZOMBIE KING</small>')
      + (S.name ? `<button class="pname" data-donatebox title="${esc(t('set.support'))}">${esc(S.name)}</button>` : '');   // 第 7 輪：玩家名稱，點了開斗內
    $('#res').innerHTML = `<span class="flesh">${t('top.flesh')} <b id="flesh">${S.flesh}</b></span><span>${t('top.army', { n: `<b id="armyCount">${armyTotal()}</b>` })}</span><span id="regen" class="muted">${regenText()}</span><span id="fact" class="muted">${factText()}</span>`;
    $('#btnLair').textContent = t('top.lair');
    $('#btnSet').textContent = '⚙ ' + t('top.settings');
    $('#btnLair').classList.toggle('on', UI.screen === 'lair');
  }

  // ---------------- 巢穴整備 ----------------
  const TABS = ['levels', 'lair', 'army', 'gacha', 'king'];   // 第 19 輪：進攻據點放最左邊
  function lairPanel() {
    const tabs = `<nav class="tabs">${TABS.map(k => `<button data-tab="${k}" class="${UI.tab === k ? 'on' : ''}${k === 'levels' && !S.stats.raids ? ' blinkgo' : ''}">${t('tab.' + k)}</button>`).join('')}</nav>`;
    return tabs + ({ army: armyTab, gacha: gachaTab, lair: lairTab, king: kingTab, levels: levelsTab }[UI.tab])();
  }
  function statLine(s) {
    const it = (k, v) => `<span>${t('stat.' + k)} <b>${v}</b></span>`;
    return `<div class="st">${it('hp', s.hp)}${it('speed', s.speed)}${it('bite', t('stat.perSec', { v: s.bite }))}${s.breaker ? it('barrier', t('stat.oneHit')) : it('barrier', t('stat.perSec', { v: s.barrier }))}${s.range ? it('range', s.range) + it('spit', s.spit) : ''}${s.blast ? it('blast', s.blast) + it('blastR', s.blastR) : ''}${s.aura ? it('aura', s.aura) : ''}</div>`;
  }
  function armyTab() {
    const m = mods();
    return `<section class="card"><h3>${t('army.title')}</h3><p class="muted">${t('army.note')}</p>
      ${Z.ZORDER.map(k => `<div class="unit"><div class="uhead"><b>${Z.zn(k)}</b><span class="cnt">× ${S.army[k] || 0}</span></div>
        <p class="muted">${t(`zt.${k}.desc`)}</p>${statLine(Z.zStats(k, m))}</div>`).join('')}</section>`;
  }
  const totalWeight = () => Z.ZORDER.reduce((a, k) => a + Z.ZTYPES[k].weight, 0);
  function gachaTab() {
    return `<section class="card"><h3>${t('gacha.title')}</h3><p class="muted">${t('gacha.note', { c: Z.GACHA_COST })}</p>
        <button class="primary big" data-gacha ${S.flesh < Z.GACHA_COST ? 'disabled' : ''}>${t('gacha.btn', { c: Z.GACHA_COST })}</button>
        <div class="odds">${Z.ZORDER.map(k => `<span>${Z.zn(k)} ${+(Z.ZTYPES[k].weight / totalWeight() * 100).toFixed(1)}%</span>`).join('')}</div></section>
      <section class="card"><h3>${t('buy.title')}</h3><p class="muted">${t('buy.note')}</p>
        ${Z.ZORDER.map(k => `<div class="buy"><b>${Z.zn(k)}</b><span class="muted">${t('buy.have', { n: S.army[k] || 0 })}</span><button data-buy="${k}" ${S.flesh < Z.ZTYPES[k].cost ? 'disabled' : ''}>${t('common.flesh', { n: Z.ZTYPES[k].cost })}</button><button data-buy="${k}" data-n="10" ${S.flesh < Z.ZTYPES[k].cost * 10 ? 'disabled' : ''}>×10・${t('common.flesh', { n: Z.ZTYPES[k].cost * 10 })}</button></div>`).join('')}</section>`;
  }
  function lairTab() {
    return `<section class="card"><h3>${t('lair.title')}</h3><p class="muted">${t('lair.note')}</p>
      ${Z.LAIR_ORDER.map(k => {
        const L = Z.LAIR[k], lv = S.lair[k] || 0, max = lv >= L.max, cost = Z.lairCost(k, lv);
        return `<div class="bld ${UI.sel === k ? 'sel' : ''}" data-selb="${k}" id="bld-${k}"><div><b>${Z.ln(k)}</b> <span class="lv">${lv ? `Lv${lv}/${L.max}` : t('lair.empty')}</span><p class="muted">${t(`lair.${k}.desc`)}</p>
          <div class="pips">${Array.from({ length: L.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>
          ${k === 'jobcenter' ? jobBox(lv) : ''}</div>
          <button data-build="${k}" ${max || S.flesh < cost ? 'disabled' : ''}>${max ? t('lair.max') : lv ? t('lair.up', { c: cost }) : t('lair.build', { c: cost })}</button></div>`;
      }).join('')}</section>`;
  }
  // 職訓局：行屍轉職
  function jobBox(lv) {
    if (!lv) return `<p class="muted small">${t('job.needBuild')}</p>`;
    const w = S.army.walker || 0;
    return `<div class="jobs"><p class="small">${t('job.waiting', { n: `<b>${w}</b>` })}</p>${Object.keys(Z.JOBS).map(k => {
      const need = Z.JOBS[k], fee = Z.jobFee(k, lv);
      if (lv < need) return `<div class="job lock"><span>${Z.zn('walker')} → ${Z.zn(k)}</span><span class="muted">${t('job.unlock', { lv: need })}</span></div>`;
      return `<div class="job"><span>${Z.zn('walker')} → <b>${Z.zn(k)}</b></span><span class="muted">${t('job.fee', { c: fee })}</span>
        <button class="sm" data-job="${k}" data-n="1" ${w < 1 || S.flesh < fee ? 'disabled' : ''}>×1</button>
        <button class="sm" data-job="${k}" data-n="5" ${w < 5 || S.flesh < fee * 5 ? 'disabled' : ''}>×5</button></div>`;
    }).join('')}</div>`;
  }
  function kingTab() {
    const m = mods(), lv = S.kingLv, maxed = lv >= Z.KING_MAX, need = Z.kingXpNeed(lv), F = Z.KING_FEED;
    const L = lv - 1, bonus = t('king.bonus', { hp: Math.round(Z.KING_LV.hp * L * 100), dmg: Math.round(Z.KING_LV.dmg * L * 100), sp: +(Z.KING_LV.speed * L * 100).toFixed(1) });
    return `<section class="card"><h3>${t('king.lvTitle')}${S.name ? `・<span class="kname">${esc(S.name)}</span>` : ''}</h3>
        <div class="klv"><b class="big">Lv ${lv}</b><span class="muted">/ ${Z.KING_MAX}</span>
          <div class="xp"><i style="width:${maxed ? 100 : Math.round(S.kingXp / need * 100)}%"></i></div>
          <span class="small">${maxed ? t('king.maxLv') : `${S.kingXp} / ${need} XP`}</span></div>
        <p class="muted">${bonus}</p><p class="muted small">${t('king.lvNote')}</p>
        <button class="primary" data-feed ${maxed || S.flesh < F.cost ? 'disabled' : ''}>${t('king.feed', { c: F.cost, xp: F.xp })}</button></section>
      <section class="card"><h3>${t('king.title')}</h3><p class="muted">${t('king.note')}</p>
      ${Z.KING_ORDER.map(k => `<button class="kcard ${S.king === k ? 'on' : ''}" data-king="${k}"><b>${Z.kn(k)}</b><small>${t(`king.${k}.desc`)}</small>${statLine(Z.kingStats(k, m, lv))}</button>`).join('')}</section>`;
  }
  function gunSummary(lv) {
    const c = {}; Z.levelGuns(lv).forEach(g => { c[g.wp] = (c[g.wp] || 0) + 1; });
    return Object.entries(c).map(([wp, n]) => `${Z.wn(wp)}×${n}`).join(t('common.sep'));
  }
  function levelsTab() {
    return `${S.free ? `<section class="card free"><h3>👑 ${t('free.title')}</h3><p class="muted">${t('free.note')}</p><button class="sm" data-ending>📖 ${t('free.replay')}</button></section>` : ''}
      <section class="card"><h3>${t('levels.title')}</h3>
      ${Z.LEVELS.map((lv, i) => {
        if (lv.hidden && i >= S.unlocked) return '';   // 第 10 輪：隱藏關卡解鎖前不顯示
        const lock = i >= S.unlocked;
        return `<div class="lvl ${lock ? 'lock' : ''}"><div><b>${i + 1}. ${Z.lvn(i)}</b>${i < S.unlocked - 1 || (lv.hidden && S.cowDone) ? `<span class="done">${t('levels.done')}</span>` : ''}${lv.hidden ? `<span class="hid">${t('levels.hidden')}</span>` : ''}<p class="muted">${t(`lv.${i}.desc`)}</p>
          <p class="muted">${t('levels.info', { guns: gunSummary(lv), civ: lv.civ, bar: lv.bar, armor: lv.armor, fire: lv.fire || 1, reward: lv.reward })}</p></div>
          <button class="primary" data-deploy="${i}" ${lock ? 'disabled' : ''}>${lock ? t('levels.locked') : t('levels.go')}</button></div>`;
      }).join('')}</section>
      <section class="card"><p class="muted">${t('levels.stats', { r: S.stats.raids, w: S.stats.wins, c: S.stats.conv })}</p><button class="danger sm" data-reset>${t('levels.reset')}</button></section>`;
  }

  // ---------------- 進攻部署 ----------------
  // 每關的預設出生點（依地圖算）
  const worldFor = i => (Z.lastWorld && Z.lastWorld.lv === Z.LEVELS[i] ? Z.lastWorld : Z.buildWorld(Z.LEVELS[i]));
  const presets = i => Z.spawnPresets(worldFor(i));
  const PRESET_ORDER = ['front', 'frontL', 'back', 'left', 'right', 'frontR'];
  function defaultPlan(i) {
    const a = S.army, waves = [], P = presets(i);
    const add = (type, count, pos) => { if (count > 0) waves.push({ type, count, gx: P[pos][0], gz: P[pos][1] }); };
    add('pm', a.pm || 0, 'front');
    add('tank', a.tank || 0, 'front');
    add('walker', Math.ceil((a.walker || 0) * 0.6), 'front');
    add('bomber', a.bomber || 0, 'front');
    add('engineer', a.engineer || 0, 'front');
    add('spitter', a.spitter || 0, 'frontL');
    add('runner', a.runner || 0, 'back');
    add('uiux', a.uiux || 0, 'back');
    add('walker', (a.walker || 0) - Math.ceil((a.walker || 0) * 0.6), 'left');
    return spreadOut({ waves, king: { on: true, gx: P.front[0], gz: P.front[1] }, spread: 1 }, i);
  }
  // 第 19 輪：部署圈圈散開不重疊（圈半徑：一般 1.6、殭屍王 2，中間留 0.4）；mv＝只挪這幾個（其他不動）
  function spreadOut(p, li, mv) {
    const w = worldFor(li), placed = [], items = [];
    if (p.king && p.king.on && p.king.gx != null) items.push({ o: p.king, r: 2, k: 'king' });
    p.waves.forEach((v, i) => { if (v.gx != null) items.push({ o: v, r: 1.6, k: i }); });
    const moving = it => mv == null || mv.includes(it.k);
    items.sort((a, b) => moving(a) - moving(b));
    const fits = (x, z, r) => placed.every(q => Math.hypot(q.o.gx - x, q.o.gz - z) >= q.r + r + 0.4);
    items.forEach(it => {
      if (moving(it) && !fits(it.o.gx, it.o.gz, it.r)) {
        let best = null, bd = Infinity;
        for (let dz = -16; dz <= 16; dz++) for (let dx = -16; dx <= 16; dx++) {
          const x = it.o.gx + dx, z = it.o.gz + dz, d = dx * dx + dz * dz;
          if (d < bd && Z.spawnOK(x, z, w) && fits(x, z, it.r)) { bd = d; best = [x, z]; }
        }
        if (best) { it.o.gx = best[0]; it.o.gz = best[1]; }
      }
      placed.push(it);
    });
    return p;
  }
  Z.defaultPlan = (save, i) => { const s0 = S; S = save; const p = defaultPlan(i); S = s0; return p; }; // 給模擬測試用
  function plan() {
    if (!S.plans[UI.level]) S.plans[UI.level] = defaultPlan(UI.level);
    const p = S.plans[UI.level];
    // 地圖改版後舊的出生點可能不合法 → 換成預設點
    const w = worldFor(UI.level), P = presets(UI.level);
    p.waves.forEach((v, i) => { if (v.gx != null && !Z.spawnOK(v.gx, v.gz, w)) { const q = P[PRESET_ORDER[i % PRESET_ORDER.length]]; v.gx = q[0]; v.gz = q[1]; } });
    if (p.king.gx != null && !Z.spawnOK(p.king.gx, p.king.gz, w)) { p.king.gx = P.front[0]; p.king.gz = P.front[1]; }
    if (!p.spread) { spreadOut(p, UI.level); p.spread = 1; }   // 舊存檔疊在一起的圈圈散開一次
    // 軍隊數量變少時自動修正
    Z.ZORDER.forEach(k => {
      let over = p.waves.filter(v => v.type === k).reduce((s, v) => s + v.count, 0) - (S.army[k] || 0);
      for (let i = p.waves.length - 1; i >= 0 && over > 0; i--) { const v = p.waves[i]; if (v.type !== k) continue; const d = Math.min(over, v.count); v.count -= d; over -= d; }
    });
    return p;
  }
  const usedOf = (p, k, except) => p.waves.reduce((s, v, i) => s + (v.type === k && i !== except ? v.count : 0), 0);
  function deployPanel() {
    const lv = Z.LEVELS[UI.level], p = plan();
    const waves = p.waves.map((v, i) => {
      const avail = (S.army[v.type] || 0) - usedOf(p, v.type, i);
      return `<div class="wave" style="border-left-color:${R.waveColor(i)}">
        <div class="wrow"><b style="color:${R.waveColor(i)}">${t('dep.wave', { n: i + 1 })}</b>
          <select data-wtype="${i}">${Z.ZORDER.map(k => `<option value="${k}" ${k === v.type ? 'selected' : ''}>${t('dep.have', { name: Z.zn(k), n: S.army[k] || 0 })}</option>`).join('')}</select>
          <button class="sm" data-wsplit="${i}" ${v.count < 2 ? 'disabled' : ''}>${t('dep.split')}</button><button class="sm" data-wdel="${i}">${t('common.delete')}</button></div>
        <div class="wrow"><span>${t('dep.count')}</span><button class="sm" data-wcnt="${i}" data-d="-10" ${v.count <= 0 ? 'disabled' : ''}>－10</button><button class="sm" data-wcnt="${i}" data-d="-1" ${v.count <= 0 ? 'disabled' : ''}>－</button><b class="num">${v.count}</b><button class="sm" data-wcnt="${i}" data-d="1" ${v.count >= avail ? 'disabled' : ''}>＋</button><button class="sm" data-wcnt="${i}" data-d="10" ${v.count >= avail ? 'disabled' : ''}>＋10</button><span class="muted">／${avail}</span></div>
        <button class="place ${UI.placing === i ? 'on' : ''}" data-wplace="${i}">${UI.placing === i ? t('dep.placing') : v.gx == null ? t('dep.placeFirst') : t('dep.dragFlag', { n: i + 1 })}</button></div>`;
    }).join('');
    const k = p.king;
    const totalUsed = Z.ZORDER.map(x => `${Z.zn(x)} ${usedOf(p, x, -1)}/${S.army[x] || 0}`).join('・');
    // 槍手依槍種分組：幾把、在一樓／二樓
    const guns = {}; Z.levelGuns(lv).forEach(g => { const o = guns[g.wp] = guns[g.wp] || [0, 0]; o[g.f]++; });
    const order = ['pistol', 'shotgun', 'smg', 'rifle', 'sniper', 'lmg', 'hmg', 'rocket', 'impshotgun', 'ak87', 'barrett'].filter(x => guns[x]);
    return `<section class="card"><h3>${Z.lvn(UI.level)}</h3><p class="muted">${t(`lv.${UI.level}.desc`)}</p>
        <div class="tbl"><table class="guns"><tr><th>${t('gun.weapon')}</th><th>${t('gun.count')}</th><th>${t('gun.dmg')}</th><th>${t('gun.mag')}</th><th>${t('gun.reload')}</th><th>${t('gun.acc')}</th><th>${t('gun.jam')}</th><th>${t('gun.range')}</th></tr>
        ${order.map(wp => { const W = Z.WEAPONS[wp], g = guns[wp]; return `<tr><td>${Z.wn(wp)}<small>${g[1] ? t('dep.floorSplit', { a: g[0], b: g[1] }) : ''}</small></td><td>×${g[0] + g[1]}</td><td>${Math.round(W.dmg * (lv.fire || 1))}${W.pellets > 1 ? '×' + W.pellets : ''}</td><td>${W.mag}</td><td>${W.reload}s</td><td>${Math.round(W.acc * 100)}%</td><td>${(W.jam * 100).toFixed(1)}%</td><td>${W.range}</td></tr>`; }).join('')}</table></div>
        <p class="muted">${t('dep.bldNote', { civ: lv.civ, guns: Z.levelGuns(lv).length, time: lv.time })}</p></section>
      <section class="card"><h3>${t('dep.waves')}</h3><p class="muted">${t('dep.wavesNote')}</p>
        <p class="tip">${t('dep.dragTip')}</p>
        ${waves || `<p class="muted">${t('dep.noWave')}</p>`}
        <div class="brow"><button data-wadd>${t('dep.add')}</button><button data-wauto>${t('dep.auto')}</button><button class="danger" data-wclear ${p.waves.length ? '' : 'disabled'}>${t('dep.clear')}</button></div>
        <div class="brow"><button data-wsave>💾 ${t('dep.save')}</button><button data-wload ${S.savedPlans && S.savedPlans[UI.level] ? '' : 'disabled'}>📂 ${t('dep.load')}</button></div>
        <p class="muted small">${S.savedPlans && S.savedPlans[UI.level] ? t('dep.savedInfo', { n: S.savedPlans[UI.level].waves.length, c: S.savedPlans[UI.level].waves.reduce((a, v) => a + v.count, 0) }) : t('dep.saveNote')}</p>
        <p class="muted small">${t('dep.used', { s: totalUsed })}</p></section>
      <section class="card"><h3>${t('dep.king', { name: Z.kn(S.king), lv: S.kingLv })}</h3>
        <p class="muted">${t('dep.kingAlways')}</p>
        <button class="place ${UI.placing === 'king' ? 'on' : ''}" data-kplace>${UI.placing === 'king' ? t('dep.placing') : k.gx == null ? t('dep.kingPlace') : t('dep.kingDrag')}</button>
        <p class="muted">${t('dep.kingNote')}</p></section>
      <section class="card"><button class="primary big" data-go>${t('dep.go')}</button><button class="big2" data-screen="lair">${t('dep.back')}</button></section>`;
  }

  // ---------------- 戰鬥 ----------------
  function battlePanel() {
    if (!B) return '';
    return `<section class="card"><h3>${t('bt.title', { lv: Z.lvn(B.levelIdx) })}</h3>
        <div class="brow">${[1, 2, 3].map(v => `<button data-bspeed="${v}">${v}×</button>`).join('')}<button data-bpause>${t('bt.pause')}</button><button class="danger" data-retreat>${t('bt.retreat')}</button></div>
        <p class="muted" id="bking"></p></section>
      <section class="card"><h3>${t('bt.waves')}</h3><div class="wvs" id="bwaves"></div></section>
      <section class="card"><h3 id="bguntitle"></h3><div id="bguns"></div></section>
      <section class="card"><h3>${t('bt.log')}</h3><ul class="log" id="blog"></ul></section>`;
  }
  // 只更新會變的部分，按鈕不重建（避免點不到）
  function updBattle() {
    if (!B || UI.screen !== 'battle') return;
    const set = (id, html) => { const el = document.getElementById(id); if (el && el.innerHTML !== html) el.innerHTML = html; };
    document.querySelectorAll('[data-bspeed]').forEach(b => b.classList.toggle('on', +b.dataset.bspeed === UI.speed && !UI.paused));
    const pb = document.querySelector('[data-bpause]'); if (pb) pb.classList.toggle('on', UI.paused);
    const rb = document.querySelector('[data-retreat]'); if (rb) rb.disabled = !!B.result;
    const king = B.zombies.find(z => z.isKing);
    set('bking', king ? (king.hp > 0 ? t('bt.kingHp', { hp: Math.ceil(king.hp), max: king.maxHp }) : t('bt.kingDown')) : t('bt.noKing'));
    set('bwaves', B.waves.map(v => `<span class="wv" style="border-color:${R.waveColor(v.n - 1)}">${v.n}. ${Z.zn(v.type)}×${v.count}</span>`).join('') || `<span class="muted">${t('bt.noWave')}</span>`);
    set('bguntitle', t('bt.humans', { n: B.humans.filter(h => h.kind === 'civ' && !h.turning).length }));
    set('bguns', B.humans.filter(h => h.kind === 'gunner').map(h => {
      const W = Z.WEAPONS[h.weapon], st = h.turning ? `<span class="conv">${t('st.turn')}</span>` : h.fearT > 0 && !(h.jam > 0) && !(h.reload > 0) ? `<span class="fear">${t('st.fear')}</span>` : h.jam > 0 ? `<span class="bad">${t('st.jam')}</span>` : h.reload > 0 ? `<span class="warn">${t('st.reload')}</span>` : `${h.mag}/${W.mag}`;
      return `<div class="hrow ${h.boss ? 'boss' : ''}"><b>${t(h.nameKey, h.nameP)}</b><span>${st}</span><div class="mini"><i style="width:${Math.max(0, h.resist / h.maxResist * 100)}%"></i></div></div>`;
    }).join('') || `<p class="muted">${t('bt.allGunTurned')}</p>`);
    set('blog', B.log.slice(0, 18).map(l => `<li class="${l.kind}"><span>${Math.floor(l.t)}s</span>${t(l.k, l.p)}</li>`).join(''));
  }
  function hudBattle() {
    if (!B) return;
    const alive = B.zombies.filter(z => z.hp > 0).length;
    $('#hud').innerHTML = `<span>${t('hud.time')} <b>${Math.floor(B.t)}</b>/${B.timeLimit}s</span><span>${t('hud.humans')} <b>${B.humans.filter(h => !h.turning).length}</b>/${B.totalHumans}</span><span>${t('hud.zombies')} <b>${alive}</b></span><span class="conv">${t('hud.conv')} <b>${B.conv}</b></span>`;
  }
  function startBattle() {
    const p = plan();
    const valid = p.waves.filter(v => v.count > 0 && v.gx != null);
    if (!valid.length && !(p.king.on && p.king.gx != null)) { toast(t('toast.needWave'), 'bad'); return; }
    if (p.waves.some(v => v.count > 0 && v.gx == null)) { toast(t('toast.needPos'), 'bad'); return; }
    // 出征的殭屍先從軍團扣掉
    valid.forEach(v => { S.army[v.type] -= v.count; });
    UI.sent = {}; valid.forEach(v => { UI.sent[v.type] = (UI.sent[v.type] || 0) + v.count; });   // 結算算損失用
    R.kingName = S.name || '';
    S.stats.raids++;
    save();
    B = Bt.start(S, UI.level, p);
    UI.screen = 'battle'; UI.placing = null; UI.paused = false; R.dragOn = false;
    R.clearUnits(); R.clearMarkers(); R.buildLevel(B.w);
    R.maxDist = Math.max(70, B.w.W * 1.5);
    Object.assign(R.cam, { pitch: 0.92, dist: Math.round(B.w.W * 0.85), tx: 0, tz: 1.5 });
    $('#hud').hidden = false; hint(t('hint.battle'));
    window.scrollTo({ top: 0, behavior: 'smooth' });   // 手機：按下進攻後回到上面看戰場
    renderPanel();
  }
  function showResult() {
    const r = B.result, hatch = S.lair.hatchery || 0;
    Object.entries(r.survivors).forEach(([k, n]) => { S.army[k] = (S.army[k] || 0) + n; });
    S.army.walker = (S.army.walker || 0) + r.convAlive + hatch;
    S.flesh += r.flesh;
    S.stats.conv += r.conv;
    const up = r.kingXp ? addKingXp(r.kingXp) : 0;
    if (r.win && r.hidden) S.cowDone = true;
    if (r.win) { S.stats.wins++; if (UI.level + 1 >= S.unlocked && S.unlocked < Z.LEVELS.length) S.unlocked = UI.level + 2; }
    // 第 9 輪：警察局（含）以後打贏，隨機送 3 隻 UIUX／PM／工程師殭屍
    const drop = {};
    if (r.win && UI.level >= Z.SPECIAL_DROP.from) for (let i = 0; i < Z.SPECIAL_DROP.n; i++) { const k = Z.pick(Z.SPECIAL_DROP.pool); drop[k] = (drop[k] || 0) + 1; S.army[k] = (S.army[k] || 0) + 1; }
    const dropTxt = Object.entries(drop).map(([k, n]) => `${Z.zn(k)}×${n}`).join(t('common.sep'));
    save();
    const surv = Object.entries(r.survivors).map(([k, n]) => `${Z.zn(k)}×${n}`).join(t('common.sep')) || t('res.none');
    const lostList = Object.entries(UI.sent || {}).map(([k, n]) => [k, n - (r.survivors[k] || 0)]).filter(([, n]) => n > 0);
    const lost = lostList.map(([k, n]) => `${Z.zn(k)}×${n}`).join(t('common.sep')) || t('res.none');
    $('#modalBody').innerHTML = `<h2 class="${r.win ? 'win' : 'lose'}">${t(r.win ? 'res.win' : 'res.lose')}</h2>
      <p class="muted">${r.win ? t('res.winNote') : t(r.why)}・${t('res.time', { s: Math.floor(r.time) })}</p>
      <div class="sum"><span>${t('res.conv')}</span><b>${t('res.people', { n: r.conv })}</b><span>${t('res.flesh')}</span><b class="good">+${r.flesh}</b>
        <span>${t('res.surv')}</span><b>${surv}</b><span>${t('res.lost')}</span><b class="${lostList.length ? 'bad' : ''}">${lost}</b><span>${t('res.newWalker')}</span><b>${t('res.newWalkerN', { n: r.convAlive })}</b>${hatch ? `<span>${Z.ln('hatchery')}</span><b>${t('res.hatch', { n: hatch })}</b>` : ''}
        ${dropTxt ? `<span>${t('res.special')}</span><b class="good">${dropTxt}</b>` : ''}
        ${r.kingWent ? `<span>${t('res.kingXp')}</span><b class="good">+${r.kingXp} XP${up ? `　${t('res.kingUp', { lv: S.kingLv })}` : ''}</b>` : ''}</div>
      ${r.win && UI.level + 1 < Z.LEVELS.length ? `<p class="good">${t(Z.LEVELS[UI.level + 1].hidden ? 'res.hiddenUnlock' : 'res.unlock', { lv: Z.lvn(UI.level + 1) })}</p>` : ''}
      ${r.win && r.hidden ? `<p class="good">🐄 ${t('res.cowWin')}</p>` : ''}
      ${r.ending ? `<button class="primary big" data-ending>📖 ${t('res.ending')}</button>` : ''}
      <div class="brow"><button class="primary" data-screen="lair">${t('res.toLair')}</button><button data-deploy="${UI.level}">${t('res.again')}</button></div>`;
    $('#modal').hidden = false;
  }

  // ---------------- 名字與劇情（重生復仇）----------------
  // 名字規則同天空裂洞物語：中日韓全形字算 2、其他算 1，上限 20（＝10 個中文字或 20 個英文字）
  const NAME_MAX = 20;
  const WIDE = [[0x1100, 0x115f], [0x2e80, 0xa4cf], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe30, 0xfe4f], [0xff00, 0xff60], [0xffe0, 0xffe6], [0x20000, 0x3fffd]];
  const BAD = [[0x0, 0x1f], [0x7f, 0x9f], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff], [0x3c, 0x3c], [0x3e, 0x3e]];
  const inRanges = (cp, r) => r.some(([a, b]) => cp >= a && cp <= b);
  const nameWidth = n => Array.from(n).reduce((w, ch) => w + (inRanges(ch.codePointAt(0), WIDE) ? 2 : 1), 0);
  const cleanName = raw => Array.from(String(raw || '').normalize('NFC')).filter(ch => !inRanges(ch.codePointAt(0), BAD)).join('').trim().replace(/\s+/g, ' ');
  const STORY = ['story.1', 'story.2', 'story.3', 'story.4', 'story.5', 'story.6', 'story.7', 'story.8'];
  const ENDING = ['ending.1', 'ending.2', 'ending.3'];
  function modal(html, lock) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; UI.modalLock = !!lock; }
  function closeModal() { $('#modal').hidden = true; UI.modalLock = false; }
  function askName(done) {
    UI.nameDone = done;
    modal(`<div class="story"><h2>${t('name.title')}</h2><p class="muted">${t('name.help', { max: NAME_MAX / 2, en: NAME_MAX })}</p>
      <input id="nameInput" class="text-input" autocomplete="off" placeholder="${esc(t('name.placeholder'))}">
      <div class="nrow"><small id="nameErr" class="bad"></small><small id="nameCount" class="muted">0/${NAME_MAX}</small></div>
      <div class="brow"><button class="primary big" data-namego>${t('name.ok')}</button></div></div>`, true);
    setTimeout(() => { const el = $('#nameInput'); if (el) el.focus(); }, 60);
  }
  function submitName() {
    const n = cleanName(($('#nameInput') || {}).value), err = $('#nameErr');
    if (!n) { err.textContent = t('name.empty'); return; }
    if (nameWidth(n) > NAME_MAX) { err.textContent = t('name.tooLong'); return; }
    S.name = n; save(); topbar();
    const done = UI.nameDone; UI.nameDone = null; if (done) done();
  }
  // 劇情：一頁一段，可以跳過
  function story(keys, done, title, endKey) {
    UI.story = { keys, i: 0, done, title, endKey };
    storyPage();
  }
  function storyPage() {
    const st = UI.story, last = st.i >= st.keys.length - 1;
    modal(`<div class="story"><div class="pg">${st.i + 1} / ${st.keys.length}</div>
      <p class="line">${t(st.keys[st.i], { name: esc(S.name || '') })}</p>
      ${last && st.title ? `<p class="punch">${t(st.title, { name: esc(S.name || '') })}</p>` : ''}
      <div class="brow">${last ? '' : `<button data-storyskip>${t('story.skip')}</button>`}<button class="primary" data-storynext>${last ? t(st.endKey || (st.done ? 'story.start' : 'common.close')) : t('story.next')}</button></div></div>`, true);
  }
  function storyEnd() { const st = UI.story; UI.story = null; closeModal(); if (st && st.done) st.done(); }

  // ---------------- 存檔匯出／匯入（同天空裂洞物語：換裝置時帶過去）----------------
  const SAVE_PREFIX = 'ZOMBIEKING-SAVE1:', SAVE_PREFIX_Z = 'ZOMBIEKING-SAVE1Z:';
  const toB64 = u8 => { let b = ''; for (let i = 0; i < u8.length; i += 0x8000) b += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const fromB64 = b => { b = b.replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; const r = atob(b), u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u; };
  const pipe = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
  async function exportSave() {
    save();
    const u8 = new TextEncoder().encode(JSON.stringify(S));
    if (window.CompressionStream) { try { return SAVE_PREFIX_Z + toB64(await pipe(u8, new CompressionStream('gzip'))); } catch (e) { /* 不支援就不壓縮 */ } }
    return SAVE_PREFIX + toB64(u8);
  }
  async function parseSave(code) {
    try {
      code = String(code || '').replace(/\s+/g, '');
      let u8;
      if (code.startsWith(SAVE_PREFIX_Z)) u8 = await pipe(fromB64(code.slice(SAVE_PREFIX_Z.length)), new DecompressionStream('gzip'));
      else if (code.startsWith(SAVE_PREFIX)) u8 = fromB64(code.slice(SAVE_PREFIX.length));
      else return null;
      const v = JSON.parse(new TextDecoder().decode(u8));
      return v && v.v === 1 && v.army ? v : null;
    } catch (e) { return null; }
  }
  UI.exportSave = exportSave; UI.parseSave = parseSave; // 測試用
  async function saveDownload() {
    const code = await exportSave(), d = new Date(), pad = n => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    a.download = `zombieking_save_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(t('save.downloaded'), 'good');
  }
  async function saveCopy() {
    const code = await exportSave();
    try { await navigator.clipboard.writeText(code); toast(t('save.copied'), 'good'); }
    catch (e) {
      modal(`<h2>📋 ${t('save.copy')}</h2><p class="muted small">${t('save.copyManual')}</p>
        <textarea class="text-input code" readonly onclick="this.select()">${code}</textarea>
        <div class="brow"><button data-set>◀ ${t('set.title')}</button><button class="primary" data-close>${t('common.close')}</button></div>`);
    }
  }
  function saveImportModal() {
    UI.pendingSave = null;
    modal(`<h2>📥 ${t('save.import')}</h2><p class="muted small">${t('save.importHelp')}</p>
      <label class="filebtn">📂 ${t('save.pick')}<input type="file" data-savefile accept=".txt,text/plain" hidden></label>
      <textarea id="saveCode" class="text-input code" placeholder="${esc(t('save.pastePh'))}" spellcheck="false" autocomplete="off"></textarea>
      <div class="brow"><button data-set>◀ ${t('set.title')}</button><button class="primary" data-savepaste>${t('save.read')}</button></div>`);
  }
  async function saveCheck(code) {
    const v = await parseSave(code);
    if (!v) { toast(t('save.bad'), 'bad'); return; }
    UI.pendingSave = v;
    const n = Object.values(v.army || {}).reduce((a, b) => a + b, 0);
    modal(`<h2>${t('save.confirmTitle')}</h2>
      <div class="sum"><span>${t('save.name')}</span><b>${esc(v.name || '—')}</b><span>${t('top.flesh')}</span><b>${v.flesh || 0}</b>
        <span>${t('tab.army')}</span><b>${n}</b><span>${t('tab.levels')}</span><b>${t('save.unlocked', { n: v.unlocked || 1 })}</b><span>${t('tab.king')}</span><b>Lv ${v.kingLv || 1}</b></div>
      <p class="bad small">${t('save.confirmBody')}</p>
      <div class="brow"><button data-saveimp>${t('common.cancel')}</button><button class="danger" data-saveok>${t('save.confirm')}</button></div>`);
  }
  function applyImport() {
    if (!UI.pendingSave) return;
    noSave = true;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(UI.pendingSave)); } catch (e) { noSave = false; toast(t('save.bad'), 'bad'); return; }
    location.reload();
  }

  // ---------------- 系統設定 ----------------
  function settingsModal() {
    const st = Z.settings;
    $('#modalBody').innerHTML = `<h2>⚙ ${t('set.title')}</h2>
      <div class="sgroup"><div class="slabel">🌐 ${t('set.lang')}</div>
        <div class="wrow"><select id="langSelect" data-lang-select aria-label="${t('set.lang')}">${Z.LANGS.map(l => `<option value="${l.id}" ${st.lang === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}</select></div></div>
      <div class="sgroup"><div class="slabel">🎵 ${t('set.music')}</div>
        <div class="wrow"><label class="sw"><input type="checkbox" data-bgmon ${st.bgmOn !== false ? 'checked' : ''}> ${t('set.musicOn')}</label>
          <span>🔊</span><input id="bgmVol" type="range" min="0" max="100" value="${st.bgmVol == null ? 50 : st.bgmVol}" ${st.bgmOn === false ? 'disabled' : ''}><b id="bgmVolN">${st.bgmVol == null ? 50 : st.bgmVol}</b></div>
        <p class="muted small">${t('set.musicNote')}${Z.BGM && Z.BGM.current() ? `　♪ ${t('bgm.' + Z.BGM.current())}` : ''}</p></div>
      <div class="sgroup"><div class="slabel">☕ ${t('set.support')}</div>
        <p class="muted small">${t('set.supportNote')}</p>
        <a class="donate" href="${Z.DONATE_URL}" target="_blank" rel="noopener noreferrer">💖 ${t('set.donate')}</a>${otherGames()}</div>
      <div class="sgroup"><div class="slabel">💾 ${t('save.title')}</div>
        <p class="muted small">${t('save.note')}</p>
        <div class="brow"><button class="primary" data-savedl>⬇ ${t('save.download')}</button><button data-savecopy>📋 ${t('save.copy')}</button><button data-saveimp>📥 ${t('save.import')}</button></div></div>
      <div class="sgroup"><div class="slabel">📖 ${t('set.story')}</div>
        <div class="brow"><button data-replay>${t('set.replay')}</button></div></div>
      <div class="sgroup"><div class="slabel">🔮 ${t('set.secret')}</div>
        <div class="wrow"><input id="secretCode" type="password" autocomplete="off" placeholder="${esc(t('set.secretPh'))}"><button class="primary" data-secret>${t('set.secretOk')}</button></div></div>
      <div class="sgroup"><div class="slabel">📄 ${t('set.credits')}</div><p class="muted small">${t('set.creditsBody')}</p></div>
      <div class="brow"><button class="primary" data-close>${t('common.close')}</button></div>`;
    $('#modal').hidden = false; UI.modalLock = false;
  }
  // 換語言：畫面上的 3D 文字也要重做
  function applyLang() {
    R.resetText();
    if (UI.screen === 'lair') R.buildLair(S, UI.sel);
    else if (UI.screen === 'deploy') R.setMarkers(plan(), UI.placing);
    else if (UI.screen === 'battle' && B) R.buildLevel(B.w);
    hint(UI.screen === 'lair' ? t('hint.lair') : UI.screen === 'deploy' ? t('hint.deploy') : t('hint.battle'));
    renderPanel(); settingsModal();
  }

  // ---------------- 畫面切換 ----------------
  function goLair() {
    UI.screen = 'lair'; UI.placing = null; B = null; R.dragOn = false;
    R.clearUnits(); R.clearMarkers(); R.showOrder(null);
    R.buildLair(S, UI.sel);
    Object.assign(R.cam, { pitch: 0.82, dist: 38, tx: 0, tz: 0 });
    $('#hud').hidden = true; hint(t('hint.lair'));
    renderPanel();
  }
  const refreshLair = () => { if (UI.screen === 'lair') R.buildLair(S, UI.sel); };
  function hint(text) { const el = $('#hint'); el.textContent = text || ''; el.hidden = !text; }
  function goDeploy(i) {
    UI.level = i; UI.screen = 'deploy'; UI.placing = null; B = null; R.dragOn = true;
    R.clearUnits(); R.showOrder(null);
    const w = Z.buildWorld(Z.LEVELS[i]);
    R.buildLevel(w, { deploy: true });
    R.setMarkers(plan(), null);
    R.maxDist = Math.max(70, w.W * 1.5);
    Object.assign(R.cam, { yaw: 0.65, pitch: 1.05, dist: Math.round(w.W * 1.1), tx: 0, tz: 1.5 });
    if (!S.tutDeploy) { // 第一次進整備畫面：教學一次
      S.tutDeploy = true; save();
      setTimeout(() => modal(`<h2>${t('tut.deployTitle')}</h2><ol class="tut"><li>${t('tut.deploy1')}</li><li>${t('tut.deploy2')}</li><li>${t('tut.deploy3')}</li></ol>
        <button class="primary big" data-tutok>${t('tut.ok')}</button>`), 300);
    }
    $('#hud').hidden = true; hint(t('hint.deploy'));
    renderPanel();
  }
  function renderPanel() {
    $('#side').innerHTML = UI.screen === 'lair' ? lairPanel() : UI.screen === 'deploy' ? deployPanel() : battlePanel();
    topbar();
    $('#goBtn').hidden = UI.screen !== 'deploy'; $('#goBtn').textContent = t('dep.go');
    if (UI.screen === 'deploy') R.setMarkers(plan(), UI.placing);
    updBattle();
  }

  // ---------------- 事件 ----------------
  function onClick(e) {
    if (e.target.closest('[data-donatebox]') && Z.DONATE_URL) {
      modal(`<h2>${t('set.support')}</h2><p>${t('set.supportNote')}</p>
        <div class="brow"><a class="donate" href="${Z.DONATE_URL}" target="_blank" rel="noopener noreferrer">💖 ${t('set.donate')}</a><button data-closem>${t('common.close')}</button></div>${otherGames()}`);
      return;
    }
    if (e.target.closest('[data-closem]')) { closeModal(); return; }
    const sb = e.target.closest('[data-selb]');
    if (sb && !e.target.closest('button')) { selectBuilding(sb.dataset.selb, false); return; }
    if (e.target.id === 'modal') { if (!UI.modalLock && (!B || !B.result || UI.screen !== 'battle')) closeModal(); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (b.id === 'btnSet') { settingsModal(); return; }
    if ('close' in d) { closeModal(); return; }
    if ('namego' in d) { submitName(); return; }
    if ('storynext' in d) { if (UI.story.i >= UI.story.keys.length - 1) storyEnd(); else { UI.story.i++; storyPage(); } return; }
    if ('storyskip' in d) { UI.story.i = UI.story.keys.length - 1; storyPage(); return; }
    if ('replay' in d) { story(STORY, null, 'story.title'); return; }
    if ('ending' in d) { // 第 9 輪：看完結局回到巢穴，進入自由模式（可以繼續打、繼續建巢穴）
      story(ENDING, () => { S.free = true; save(); $('#modal').hidden = true; goLair(); toast(t('toast.free'), 'good'); }, 'ending.title', 'ending.continue');
      return;
    }
    if ('set' in d) { settingsModal(); return; }
    if ('savedl' in d) { saveDownload(); return; }
    if ('savecopy' in d) { saveCopy(); return; }
    if ('saveimp' in d) { saveImportModal(); return; }
    if ('savepaste' in d) { saveCheck(($('#saveCode') || {}).value); return; }
    if ('saveok' in d) { applyImport(); return; }
    if (d.lang) { Z.setLang(d.lang); applyLang(); return; }
    if ('secret' in d) {
      const inp = $('#secretCode'), code = inp ? inp.value.trim() : '', f = Z.SECRET[code];
      if (f) { S.flesh += f; save(); topbar(); renderPanel(); toast(t('toast.secretOk', { n: f }), 'good'); if (inp) inp.value = ''; }
      else toast(t('toast.secretBad'), 'bad');
      return;
    }
    if (d.screen) { $('#modal').hidden = true; if (d.screen === 'lair') goLair(); return; }
    if (d.tab) { UI.tab = d.tab; renderPanel(); return; }
    if ('gacha' in d) {
      if (S.flesh < Z.GACHA_COST) return;
      S.flesh -= Z.GACHA_COST;
      const n = 1 + Math.floor(Math.random() * 3), got = [];
      for (let i = 0; i < n; i++) {
        let r = Math.random() * totalWeight(), k = 'walker';
        for (const x of Z.ZORDER) { r -= Z.ZTYPES[x].weight; if (r < 0) { k = x; break; } }
        S.army[k] = (S.army[k] || 0) + 1; got.push(Z.zn(k));
      }
      toast(t('toast.gacha', { s: got.join(t('common.sep')) }), 'good'); save(); refreshLair(); renderPanel(); return;
    }
    if (d.buy) { const n = +d.n || 1, c = Z.ZTYPES[d.buy].cost * n; if (S.flesh >= c) { S.flesh -= c; S.army[d.buy] = (S.army[d.buy] || 0) + n; toast(n > 1 ? t('toast.buyN', { name: Z.zn(d.buy), n }) : t('toast.buy', { name: Z.zn(d.buy) }), 'good'); save(); topbar(); refreshLair(); renderPanel(); } return; } // 第 13 輪：一次召喚 10 隻
    if (d.build) { const lv = S.lair[d.build] || 0, c = Z.lairCost(d.build, lv); if (S.flesh >= c && lv < Z.LAIR[d.build].max) { if (d.build === 'factory') factory(); S.flesh -= c; S.lair[d.build] = lv + 1; UI.sel = d.build; toast(lv ? t('toast.lairUp', { name: Z.ln(d.build), lv: lv + 1 }) : t('toast.lairBuilt', { name: Z.ln(d.build) }), 'good'); save(); refreshLair(); renderPanel(); } return; }
    if (d.job) {
      const n = +d.n, lv = S.lair.jobcenter || 0, fee = Z.jobFee(d.job, lv) * n;
      if (lv >= Z.JOBS[d.job] && (S.army.walker || 0) >= n && S.flesh >= fee) { S.flesh -= fee; S.army.walker -= n; S.army[d.job] = (S.army[d.job] || 0) + n; toast(t('toast.job', { n, name: Z.zn(d.job) }), 'good'); save(); refreshLair(); renderPanel(); }
      return;
    }
    if ('feed' in d) {
      const F = Z.KING_FEED;
      if (S.flesh >= F.cost && S.kingLv < Z.KING_MAX) { S.flesh -= F.cost; const up = addKingXp(F.xp); toast(up ? t('toast.kingUp', { lv: S.kingLv }) : t('toast.feed', { xp: F.xp }), 'good'); save(); renderPanel(); }
      return;
    }
    if (d.king) { S.king = d.king; save(); refreshLair(); renderPanel(); return; }
    if (d.deploy != null) { $('#modal').hidden = true; goDeploy(+d.deploy); return; }
    // 部署
    const p = UI.screen === 'deploy' ? plan() : null;
    if (d.wsplit != null) { // 分隊：數量對半，新的一組插在後面、同一個位置（拖旗子分開）
      const i = +d.wsplit, v = p.waves[i], half = Math.floor(v.count / 2);
      if (half >= 1) { v.count -= half; p.waves.splice(i + 1, 0, { type: v.type, count: half, gx: v.gx, gz: v.gz }); spreadOut(p, UI.level, [i + 1]); save(); renderPanel(); toast(t('toast.split', { a: v.count, b: half })); }
      return;
    }
    if (d.wdel != null) { p.waves.splice(+d.wdel, 1); UI.placing = null; save(); renderPanel(); return; }
    if (d.wcnt != null) { const v = p.waves[+d.wcnt], avail = (S.army[v.type] || 0) - usedOf(p, v.type, +d.wcnt); v.count = Math.max(0, Math.min(avail, v.count + +d.d)); save(); renderPanel(); return; }
    if (d.wplace != null) { UI.placing = UI.placing === +d.wplace ? null : +d.wplace; renderPanel(); return; }
    if ('wadd' in d) {
      const k = Z.ZORDER.find(x => (S.army[x] || 0) - usedOf(p, x, -1) > 0) || 'walker';
      // 新的一波先插在預設位置（輪流換角度），之後拖旗子調整
      const pos = presets(UI.level)[PRESET_ORDER[p.waves.length % PRESET_ORDER.length]];
      p.waves.push({ type: k, count: Math.min(3, (S.army[k] || 0) - usedOf(p, k, -1)), gx: pos[0], gz: pos[1] });
      spreadOut(p, UI.level, [p.waves.length - 1]);
      UI.placing = null; save(); renderPanel(); toast(t('toast.dragFlag')); return;
    }
    if ('wclear' in d) { // 全部清空：按兩次（避免誤觸）
      if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = t('dep.clearSure'); return; }
      p.waves = []; UI.placing = null; save(); renderPanel(); toast(t('toast.cleared')); return;
    }
    if ('wsave' in d) { S.savedPlans = S.savedPlans || {}; S.savedPlans[UI.level] = JSON.parse(JSON.stringify(p)); save(); renderPanel(); toast(t('toast.planSaved'), 'good'); return; }
    if ('wload' in d) {
      const sp = S.savedPlans && S.savedPlans[UI.level]; if (!sp) return;
      S.plans[UI.level] = JSON.parse(JSON.stringify(sp)); UI.placing = null;
      const want = sp.waves.reduce((a, v) => a + v.count, 0), got = plan().waves.reduce((a, v) => a + v.count, 0);   // plan() 會把軍團不夠的自動調少
      save(); renderPanel(); toast(got < want ? t('toast.planLoadedShort', { a: got, b: want }) : t('toast.planLoaded'), got < want ? '' : 'good'); return;
    }
    if ('wauto' in d) { S.plans[UI.level] = defaultPlan(UI.level); UI.placing = null; save(); renderPanel(); return; }
    if ('kplace' in d) { UI.placing = UI.placing === 'king' ? null : 'king'; renderPanel(); return; }
    if ('go' in d) { startBattle(); return; }
    if ('tutok' in d) { closeModal(); return; }
    // 戰鬥
    if (d.bspeed) { UI.speed = +d.bspeed; UI.paused = false; updBattle(); return; }
    if ('bpause' in d) { UI.paused = !UI.paused; updBattle(); return; }
    if ('retreat' in d) { if (b.classList.contains('arm')) Bt.surrender(B); else { b.classList.add('arm'); b.textContent = t('bt.retreatSure'); } return; }
    if ('reset' in d) { if (b.classList.contains('arm')) { S = newSave(); save(); goLair(); toast(t('toast.reset')); askName(() => story(STORY, null, 'story.title')); } else { b.classList.add('arm'); b.textContent = t('levels.resetSure'); } return; }
  }
  function onInput(e) {
    if (e.target.id === 'nameInput') { const w = nameWidth(cleanName(e.target.value)), c = $('#nameCount'); if (c) { c.textContent = `${w}/${NAME_MAX}`; c.classList.toggle('bad', w > NAME_MAX); } return; }
    if (e.target.id !== 'bgmVol') return;
    Z.settings.bgmVol = +e.target.value; Z.saveSettings();
    const n = $('#bgmVolN'); if (n) n.textContent = e.target.value;
    if (Z.BGM) Z.BGM.update();
  }
  function onChange(e) {
    const el = e.target, d = el.dataset;
    if ('savefile' in d) { const f = el.files && el.files[0]; if (f) f.text().then(saveCheck); return; }
    if ('langSelect' in d) { Z.setLang(el.value); applyLang(); return; }
    if ('bgmon' in d) { Z.settings.bgmOn = el.checked; Z.saveSettings(); const v = $('#bgmVol'); if (v) v.disabled = !el.checked; if (Z.BGM) Z.BGM.update(); return; }
    if (UI.screen !== 'deploy') return;
    const p = plan();
    if (d.wtype != null) { const v = p.waves[+d.wtype]; v.type = el.value; v.count = Math.min(v.count, Math.max(0, (S.army[v.type] || 0) - usedOf(p, v.type, +d.wtype))); }
    save(); renderPanel();
  }
  function selectBuilding(k, scroll) {
    UI.sel = k; UI.tab = 'lair'; R.lairSelect(k); renderPanel();
    if (scroll) { const el = document.getElementById('bld-' + k); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }
  // 部署：旗子拖完放開
  function onDrop(id, cell) {
    if (UI.screen !== 'deploy') return;
    const p = plan();
    if (cell && cell !== 'tap') {
      if (id === 'king') { p.king.gx = cell.x; p.king.gz = cell.z; } else if (p.waves[id]) { p.waves[id].gx = cell.x; p.waves[id].gz = cell.z; }
      UI.placing = null; save();
    } else if (cell === null) toast(t('toast.badDrop'), 'bad');
    renderPanel();
  }
  function onGround(pt) {
    if (UI.screen === 'lair') { const k = R.pickLair(pt); if (k) selectBuilding(k, true); return; }
    if (UI.screen === 'deploy' && UI.placing != null) {
      const c = Z.worldToCell(pt.x, pt.z);
      if (!Z.spawnOK(c.x, c.z)) { toast(t('toast.badPos'), 'bad'); return; }
      const p = plan();
      if (UI.placing === 'king') { p.king.gx = c.x; p.king.gz = c.z; }
      else { p.waves[UI.placing].gx = c.x; p.waves[UI.placing].gz = c.z; }
      UI.placing = null; save(); renderPanel();
      return;
    }
    if (UI.screen === 'battle' && B && !B.result) {
      if (Bt.orderKing(B, pt.x, pt.z)) toast(t('toast.kingGo'));
      else toast(B.kingPlan && !B.kingPlan.spawned ? t('toast.kingNotYet') : t('toast.kingAbsent'), 'bad');
    }
  }
  function onHover(pt) {
    if (UI.screen !== 'deploy' || UI.placing == null || !pt) { R.hoverAt(null); return; }
    const c = Z.worldToCell(pt.x, pt.z);
    R.hoverAt(pt, Z.spawnOK(c.x, c.z));
  }

  // ---------------- 主迴圈 ----------------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (UI.screen === 'lair') { R.cam.yaw += dt * 0.04; R.lairFrame(dt); }
    if (UI.screen === 'battle' && B) {
      if (!UI.paused && !B.result) {
        let rem = dt * UI.speed;
        while (rem > 1e-6) { const h = Math.min(0.05, rem); Bt.step(B, h); rem -= h; if (B.result) break; }
      }
      // 打完（或按了撤退）→ 結算只顯示一次
      if (B.result && !B.shown) { B.shown = true; updBattle(); showResult(); }
      R.syncBattle(B, UI.paused ? 0 : dt * UI.speed);
      R.showOrder(B.kingOrder);
      hudBattle();
      panelT -= dt;
      if (panelT <= 0) { panelT = 0.25; updBattle(); }
    }
    R.frame(dt);
    requestAnimationFrame(frame);
  }
  UI.debug = () => ({ S, B }); // 測試用
  function init() {
    S = load();
    if (S.free && S.unlocked < Z.LEVELS.length) S.unlocked = Z.LEVELS.length; // 第 10 輪：已經打過國防部（自由模式）的存檔直接解鎖隱藏關
    const off = regen();   // 離線期間墓地長出來的
    document.documentElement.lang = Z.settings.lang;
    const st = $('#splashTitle'); if (st) st.innerHTML = `<b>${t('title')}</b><small>ZOMBIE KING</small>`;
    R.init($('#view'), { click: onGround, hover: onHover, drop: onDrop });
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    window.addEventListener('resize', () => R.resize());
    window.addEventListener('beforeunload', save);
    if (Z.BGM) Z.BGM.init();
    goLair();
    if (!S.name) askName(() => story(STORY, () => toast(t('toast.welcome', { name: S.name }), 'good'), 'story.title'));
    if (off && S.name) toast(t('toast.regen', { n: off }), 'good');
    setInterval(regenTick, 1000);
    requestAnimationFrame(frame);
  }
  init();
})();
