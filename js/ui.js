// 介面：巢穴整備、進攻部署、戰鬥、結算、存檔、主迴圈
(function () {
  const Z = window.Z, R = Z.R, Bt = Z.battle;
  const $ = s => document.querySelector(s);
  const SAVE_KEY = 'zombie-king-save-v1';
  const UI = Z.UI = { screen: 'lair', tab: 'lair', sel: null, level: 0, placing: null, speed: 1, paused: false };
  let S = null, B = null, toastT = null, panelT = 0;

  // ---------------- 存檔 ----------------
  function newSave() { return { v: 1, flesh: Z.START.flesh, army: Object.assign({}, Z.START.army), lair: {}, king: Z.START.king, unlocked: 1, plans: {}, stats: { wins: 0, conv: 0, raids: 0 } }; }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 無痕模式 */ } }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1) return Object.assign(newSave(), s); } catch (e) { /* 壞檔 */ } return newSave(); }
  function toast(msg, kind) {
    const el = $('#toast'); el.textContent = msg; el.className = kind || ''; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2200);
  }
  const mods = () => Z.mods(S);

  // ---------------- 頂部 ----------------
  function topbar() {
    $('#flesh').textContent = S.flesh;
    $('#armyCount').textContent = Object.values(S.army).reduce((a, b) => a + b, 0);
    document.querySelectorAll('[data-screen]').forEach(b => b.classList.toggle('on', b.dataset.screen === UI.screen));
  }

  // ---------------- 巢穴整備 ----------------
  const TABS = [['lair', '巢穴建設'], ['army', '殭屍軍團'], ['gacha', '召喚'], ['king', '殭屍王'], ['levels', '進攻據點']];
  function lairPanel() {
    const tabs = `<nav class="tabs">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${UI.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
    return tabs + ({ army: armyTab, gacha: gachaTab, lair: lairTab, king: kingTab, levels: levelsTab }[UI.tab])();
  }
  function statLine(s) {
    return `<div class="st"><span>HP <b>${s.hp}</b></span><span>速度 <b>${s.speed}</b></span><span>咬 <b>${s.bite}/秒</b></span><span>拆門 <b>${s.barrier}/秒</b></span>${s.range ? `<span>射程 <b>${s.range}</b></span><span>感染 <b>${s.spit}</b></span>` : ''}${s.blast ? `<span>爆炸 <b>${s.blast}</b></span><span>範圍 <b>${s.blastR}</b></span>` : ''}</div>`;
  }
  function armyTab() {
    const m = mods();
    return `<section class="card"><h3>殭屍軍團</h3><p class="muted">出征時從這裡派兵；死掉的回不來，被咬的人類會變成行屍加入。</p>
      ${Z.ZORDER.map(t => `<div class="unit"><div class="uhead"><b>${Z.ZTYPES[t].name}</b><span class="cnt">× ${S.army[t] || 0}</span></div>
        <p class="muted">${Z.ZTYPES[t].desc}</p>${statLine(Z.zStats(t, m))}</div>`).join('')}</section>`;
  }
  function gachaTab() {
    return `<section class="card"><h3>隨機召喚</h3><p class="muted">花 ${Z.GACHA_COST} 血肉，隨機吸收 1~3 隻殭屍（越強的越稀有）。</p>
        <button class="primary big" data-gacha ${S.flesh < Z.GACHA_COST ? 'disabled' : ''}>召喚！（${Z.GACHA_COST} 血肉）</button>
        <div class="odds">${Z.ZORDER.map(t => `<span>${Z.ZTYPES[t].name} ${Z.ZTYPES[t].weight}%</span>`).join('')}</div></section>
      <section class="card"><h3>消費血肉吸收</h3><p class="muted">指定種類，一次 1 隻。</p>
        ${Z.ZORDER.map(t => `<div class="buy"><b>${Z.ZTYPES[t].name}</b><span class="muted">現有 ${S.army[t] || 0}</span><button data-buy="${t}" ${S.flesh < Z.ZTYPES[t].cost ? 'disabled' : ''}>${Z.ZTYPES[t].cost} 血肉</button></div>`).join('')}</section>`;
  }
  function lairTab() {
    return `<section class="card"><h3>巢穴建設</h3><p class="muted">左邊就是殭屍王的巢穴。點建地（或下面的清單）選設施；空地要先花血肉蓋起來。</p>
      ${Z.LAIR_ORDER.map(k => {
        const L = Z.LAIR[k], lv = S.lair[k] || 0, max = lv >= L.max, cost = Z.lairCost(k, lv);
        return `<div class="bld ${UI.sel === k ? 'sel' : ''}" data-selb="${k}" id="bld-${k}"><div><b>${L.name}</b> <span class="lv">${lv ? `Lv${lv}/${L.max}` : '空地'}</span><p class="muted">${L.desc}</p>
          <div class="pips">${Array.from({ length: L.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>
          ${k === 'jobcenter' ? jobBox(lv) : ''}</div>
          <button data-build="${k}" ${max || S.flesh < cost ? 'disabled' : ''}>${max ? '已滿級' : lv ? `升級 ${cost}` : `建設 ${cost}`}</button></div>`;
      }).join('')}</section>`;
  }
  // 職訓局：行屍轉職
  function jobBox(lv) {
    if (!lv) return '<p class="muted small">蓋好後可以把行屍送去轉職。</p>';
    const w = S.army.walker || 0;
    return `<div class="jobs"><p class="small">待轉職的行屍：<b>${w}</b> 隻</p>${Object.keys(Z.JOBS).map(t => {
      const need = Z.JOBS[t], fee = Z.jobFee(t, lv), T = Z.ZTYPES[t];
      if (lv < need) return `<div class="job lock"><span>行屍 → ${T.name}</span><span class="muted">職訓局 Lv${need} 解鎖</span></div>`;
      return `<div class="job"><span>行屍 → <b>${T.name}</b></span><span class="muted">學費 ${fee}</span>
        <button class="sm" data-job="${t}" data-n="1" ${w < 1 || S.flesh < fee ? 'disabled' : ''}>×1</button>
        <button class="sm" data-job="${t}" data-n="5" ${w < 5 || S.flesh < fee * 5 ? 'disabled' : ''}>×5</button></div>`;
    }).join('')}</div>`;
  }
  function kingTab() {
    const m = mods();
    return `<section class="card"><h3>殭屍王職業</h3><p class="muted">殭屍王可以一起出征：點地面指揮牠去咬人、或衝前面扛子彈。倒下也不會死，下次照樣出征。</p>
      ${Object.keys(Z.KINGS).map(k => { const K = Z.KINGS[k], s = Z.kingStats(k, m); return `<button class="kcard ${S.king === k ? 'on' : ''}" data-king="${k}"><b>${K.name}</b><small>${K.desc}</small>${statLine(s)}</button>`; }).join('')}</section>`;
  }
  function levelsTab() {
    return `<section class="card"><h3>人類據點</h3>
      ${Z.LEVELS.map((lv, i) => {
        const lock = i >= S.unlocked;
        return `<div class="lvl ${lock ? 'lock' : ''}"><div><b>${i + 1}. ${lv.name}</b>${i < S.unlocked - 1 ? '<span class="done">已攻陷</span>' : ''}<p class="muted">${lv.desc}</p>
          <p class="muted">槍手：${lv.gunners.map(g => Z.WEAPONS[g[0]].name).join('、')}｜平民 ${lv.civ}｜門窗強度 ×${lv.bar}｜槍手抵抗 ×${lv.armor}｜獎勵 ${lv.reward} 血肉</p></div>
          <button class="primary" data-deploy="${i}" ${lock ? 'disabled' : ''}>${lock ? '未解鎖' : '部署進攻'}</button></div>`;
      }).join('')}</section>
      <section class="card"><p class="muted">戰績：出征 ${S.stats.raids} 次、攻陷 ${S.stats.wins} 次、累計感染 ${S.stats.conv} 人</p><button class="danger sm" data-reset>重新開始（清掉存檔）</button></section>`;
  }

  // ---------------- 進攻部署 ----------------
  const POS = { front: [17, 30], frontL: [10, 29], back: [16, 6], left: [4, 17], right: [31, 18] };
  function defaultPlan() {
    const a = S.army, waves = [];
    const add = (type, count, pos, delay) => { if (count > 0) waves.push({ type, count, gx: POS[pos][0], gz: POS[pos][1], delay }); };
    add('tank', Math.min(a.tank || 0, 2), 'front', 0);
    add('walker', Math.ceil((a.walker || 0) * 0.6), 'front', 0);
    add('bomber', Math.min(a.bomber || 0, 2), 'front', 4);
    add('spitter', a.spitter || 0, 'frontL', 6);
    add('runner', a.runner || 0, 'back', 12);
    add('walker', (a.walker || 0) - Math.ceil((a.walker || 0) * 0.6), 'left', 10);
    return { waves, king: { on: true, gx: 18, gz: 32, delay: 16 } };
  }
  function plan() {
    if (!S.plans[UI.level]) S.plans[UI.level] = defaultPlan();
    const p = S.plans[UI.level];
    // 軍隊數量變少時自動修正
    Z.ZORDER.forEach(t => {
      let over = p.waves.filter(v => v.type === t).reduce((s, v) => s + v.count, 0) - (S.army[t] || 0);
      for (let i = p.waves.length - 1; i >= 0 && over > 0; i--) { const v = p.waves[i]; if (v.type !== t) continue; const d = Math.min(over, v.count); v.count -= d; over -= d; }
    });
    return p;
  }
  const usedOf = (p, t, except) => p.waves.reduce((s, v, i) => s + (v.type === t && i !== except ? v.count : 0), 0);
  function deployPanel() {
    const lv = Z.LEVELS[UI.level], p = plan();
    const delays = Array.from({ length: 31 }, (_, i) => i * 2).concat([70, 80, 90, 120]);
    const waves = p.waves.map((v, i) => {
      const avail = (S.army[v.type] || 0) - usedOf(p, v.type, i);
      return `<div class="wave" style="border-left-color:${R.waveColor(i)}">
        <div class="wrow"><b style="color:${R.waveColor(i)}">第 ${i + 1} 波</b>
          <select data-wtype="${i}">${Z.ZORDER.map(t => `<option value="${t}" ${t === v.type ? 'selected' : ''}>${Z.ZTYPES[t].name}（有 ${S.army[t] || 0}）</option>`).join('')}</select>
          <button class="sm" data-wdel="${i}">刪除</button></div>
        <div class="wrow"><span>數量</span><button class="sm" data-wcnt="${i}" data-d="-1">－</button><b class="num">${v.count}</b><button class="sm" data-wcnt="${i}" data-d="1" ${v.count >= avail ? 'disabled' : ''}>＋</button><span class="muted">／${avail}</span>
          <span>出發</span><select data-wdelay="${i}">${delays.map(d => `<option value="${d}" ${d === v.delay ? 'selected' : ''}>${d} 秒</option>`).join('')}</select></div>
        <button class="place ${UI.placing === i ? 'on' : ''}" data-wplace="${i}">${UI.placing === i ? '請點地圖上的綠色區域…' : v.gx == null ? '點我，再點地圖設定出生位置' : `出生位置：拖曳地圖上的 ${i + 1} 號旗子（或點這裡再點地圖）`}</button></div>`;
    }).join('');
    const k = p.king, K = Z.KINGS[S.king];
    const totalUsed = Z.ZORDER.map(t => `${Z.ZTYPES[t].name} ${usedOf(p, t, -1)}/${S.army[t] || 0}`).join('・');
    return `<section class="card"><h3>${lv.name}</h3><p class="muted">${lv.desc}</p>
        <table class="guns"><tr><th>槍械</th><th>傷害</th><th>彈夾</th><th>換彈</th><th>命中</th><th>卡彈</th><th>射程</th></tr>
        ${lv.gunners.map(([wp, post]) => { const W = Z.WEAPONS[wp]; return `<tr><td>${W.name}<small>${post.startsWith('balc') ? '陽台' : post === 'up1' ? '二樓' : '一樓'}</small></td><td>${W.dmg}${W.pellets > 1 ? '×' + W.pellets : ''}</td><td>${W.mag}</td><td>${W.reload}s</td><td>${Math.round(W.acc * 100)}%</td><td>${(W.jam * 100).toFixed(1)}%</td><td>${W.range}</td></tr>`; }).join('')}</table>
        <p class="muted">平民 ${lv.civ} 人｜大門、後門、6 扇窗、二樓陽台。窗戶擋路但擋不住視線，噴吐屍可以隔窗感染。</p></section>
      <section class="card"><h3>進攻波次</h3><p class="muted">每一波：種類、數量、出發時間、出生位置（角度）。<b>直接拖曳地圖上的旗子</b>就能換位置；紅色虛線內太靠近建築，不能出生。</p>
        ${waves || '<p class="muted">還沒有波次。</p>'}
        <div class="brow"><button data-wadd>＋ 新增一波</button><button data-wauto>預設戰術</button></div>
        <p class="muted small">已派出：${totalUsed}</p></section>
      <section class="card"><h3>殭屍王：${K.name}</h3>
        <div class="wrow"><label><input type="checkbox" data-kon ${k.on ? 'checked' : ''}> 一起出征</label>
          <span>出發</span><select data-kdelay>${delays.map(d => `<option value="${d}" ${d === k.delay ? 'selected' : ''}>${d} 秒</option>`).join('')}</select></div>
        <button class="place ${UI.placing === 'king' ? 'on' : ''}" data-kplace ${k.on ? '' : 'disabled'}>${UI.placing === 'king' ? '請點地圖上的綠色區域…' : k.gx == null ? '設定出生位置' : '出生位置：拖曳「王」字旗（或點這裡再點地圖）'}</button>
        <p class="muted">戰鬥中點地面，就能指揮殭屍王走過去。</p></section>
      <section class="card"><button class="primary big" data-go>開始進攻！</button><button class="big2" data-screen="lair">返回巢穴</button></section>`;
  }

  // ---------------- 戰鬥 ----------------
  function battlePanel() {
    if (!B) return '';
    return `<section class="card"><h3>進攻 ${B.lv.name}</h3>
        <div class="brow">${[1, 2, 3].map(v => `<button data-bspeed="${v}">${v}×</button>`).join('')}<button data-bpause>暫停</button><button class="danger" data-retreat>撤退</button></div>
        <p class="muted" id="bking"></p></section>
      <section class="card"><h3>波次</h3><div class="wvs" id="bwaves"></div></section>
      <section class="card"><h3 id="bguntitle">人類守軍</h3><div id="bguns"></div></section>
      <section class="card"><h3>戰況</h3><ul class="log" id="blog"></ul></section>`;
  }
  // 只更新會變的部分，按鈕不重建（避免點不到）
  function updBattle() {
    if (!B || UI.screen !== 'battle') return;
    const set = (id, html) => { const el = document.getElementById(id); if (el && el.innerHTML !== html) el.innerHTML = html; };
    document.querySelectorAll('[data-bspeed]').forEach(b => b.classList.toggle('on', +b.dataset.bspeed === UI.speed && !UI.paused));
    const pb = document.querySelector('[data-bpause]'); if (pb) pb.classList.toggle('on', UI.paused);
    const rb = document.querySelector('[data-retreat]'); if (rb) rb.disabled = !!B.result;
    const king = B.zombies.find(z => z.isKing);
    set('bking', king ? (king.hp > 0 ? `殭屍王 HP ${Math.ceil(king.hp)}／${king.maxHp}。點地面指揮移動。` : '殭屍王倒下了。') : B.kingPlan ? `殭屍王 ${Math.max(0, Math.ceil(B.kingPlan.delay - B.t))} 秒後出征。` : '這場沒帶殭屍王。');
    set('bwaves', B.waves.map(v => `<span class="wv ${v.spawned ? 'out' : ''}" style="border-color:${R.waveColor(v.n - 1)}">${v.n}. ${Z.ZTYPES[v.type].name}×${v.count} ${v.spawned ? '出動' : Math.max(0, Math.ceil(v.delay - B.t)) + 's'}</span>`).join('') || '<span class="muted">沒有波次</span>');
    set('bguntitle', `人類守軍（平民 ${B.humans.filter(h => h.kind === 'civ' && !h.turning).length}）`);
    set('bguns', B.humans.filter(h => h.kind === 'gunner').map(h => {
      const W = Z.WEAPONS[h.weapon], st = h.turning ? '<span class="conv">感染中</span>' : h.jam > 0 ? '<span class="bad">卡彈</span>' : h.reload > 0 ? '<span class="warn">換彈</span>' : `${h.mag}/${W.mag}`;
      return `<div class="hrow"><b>${h.name}</b><span>${st}</span><div class="mini"><i style="width:${Math.max(0, h.resist / h.maxResist * 100)}%"></i></div></div>`;
    }).join('') || '<p class="muted">槍手全部感染了！</p>');
    set('blog', B.log.slice(0, 18).map(l => `<li class="${l.kind}"><span>${Math.floor(l.t)}s</span>${l.text}</li>`).join(''));
  }
  function hudBattle() {
    if (!B) return;
    const alive = B.zombies.filter(z => z.hp > 0).length;
    $('#hud').innerHTML = `<span>時間 <b>${Math.floor(B.t)}</b>/${Z.TIME_LIMIT}s</span><span>人類 <b>${B.humans.filter(h => !h.turning).length}</b>/${B.totalHumans}</span><span>殭屍 <b>${alive}</b></span><span class="conv">轉化 <b>${B.conv}</b></span>`;
  }
  function startBattle() {
    const p = plan();
    const valid = p.waves.filter(v => v.count > 0 && v.gx != null);
    if (!valid.length && !(p.king.on && p.king.gx != null)) { toast('至少要一波有數量、有出生位置', 'bad'); return; }
    if (p.waves.some(v => v.count > 0 && v.gx == null)) { toast('有波次還沒設定出生位置', 'bad'); return; }
    // 出征的殭屍先從軍團扣掉
    valid.forEach(v => { S.army[v.type] -= v.count; });
    S.stats.raids++;
    save();
    B = Bt.start(S, UI.level, p);
    UI.screen = 'battle'; UI.placing = null; UI.paused = false; R.dragOn = false;
    R.clearUnits(); R.clearMarkers(); R.buildLevel(B.w);
    Object.assign(R.cam, { pitch: 0.92, dist: 30 });
    $('#hud').hidden = false; hint('拖曳旋轉・右鍵／Shift 拖曳平移・滾輪縮放・點地面指揮殭屍王');
    renderPanel();
  }
  function showResult() {
    const r = B.result, hatch = S.lair.hatchery || 0;
    Object.entries(r.survivors).forEach(([t, n]) => { S.army[t] = (S.army[t] || 0) + n; });
    S.army.walker = (S.army.walker || 0) + r.convAlive + hatch;
    S.flesh += r.flesh;
    S.stats.conv += r.conv;
    if (r.win) { S.stats.wins++; if (UI.level + 1 >= S.unlocked && S.unlocked < Z.LEVELS.length) S.unlocked = UI.level + 2; }
    save();
    const surv = Object.entries(r.survivors).map(([t, n]) => `${Z.ZTYPES[t].name}×${n}`).join('、') || '沒有';
    $('#modalBody').innerHTML = `<h2 class="${r.win ? 'win' : 'lose'}">${r.win ? '據點淪陷！' : '進攻失敗'}</h2>
      <p class="muted">${r.win ? '所有人類都變成殭屍了' : r.why}・用時 ${Math.floor(r.time)} 秒</p>
      <div class="sum"><span>感染人類</span><b>${r.conv} 人</b><span>獲得血肉</span><b class="good">+${r.flesh}</b>
        <span>倖存歸隊</span><b>${surv}</b><span>新加入行屍</span><b>${r.convAlive} 隻（被咬的人類）</b>${hatch ? `<span>孵化場</span><b>+${hatch} 行屍</b>` : ''}</div>
      ${r.win && UI.level + 1 < Z.LEVELS.length ? `<p class="good">解鎖下一個據點：${Z.LEVELS[UI.level + 1].name}</p>` : ''}
      <div class="brow"><button class="primary" data-screen="lair">回巢穴整備</button><button data-deploy="${UI.level}">再攻一次</button></div>`;
    $('#modal').hidden = false;
  }

  // ---------------- 畫面切換 ----------------
  function goLair() {
    UI.screen = 'lair'; UI.placing = null; B = null; R.dragOn = false;
    R.clearUnits(); R.clearMarkers(); R.showOrder(null);
    R.buildLair(S, UI.sel);
    Object.assign(R.cam, { pitch: 0.82, dist: 38, tx: 0, tz: 0 });
    $('#hud').hidden = true; hint('拖曳旋轉・滾輪縮放・點建地選設施');
    renderPanel();
  }
  const refreshLair = () => { if (UI.screen === 'lair') R.buildLair(S, UI.sel); };
  function hint(text) { const el = $('#hint'); el.textContent = text || ''; el.hidden = !text; }
  function goDeploy(i) {
    UI.level = i; UI.screen = 'deploy'; UI.placing = null; B = null; R.dragOn = true;
    R.clearUnits(); R.showOrder(null);
    R.buildLevel(Z.buildWorld(Z.LEVELS[i]), { deploy: true });
    R.setMarkers(plan(), null);
    Object.assign(R.cam, { yaw: 0.65, pitch: 1.05, dist: 40, tx: 0, tz: 1.5 });
    $('#hud').hidden = true; hint('按住旗子拖曳＝移動出生位置・拖曳空白處旋轉・滾輪縮放');
    renderPanel();
  }
  function renderPanel() {
    $('#side').innerHTML = UI.screen === 'lair' ? lairPanel() : UI.screen === 'deploy' ? deployPanel() : battlePanel();
    topbar();
    if (UI.screen === 'deploy') R.setMarkers(plan(), UI.placing);
    updBattle();
  }

  // ---------------- 事件 ----------------
  function onClick(e) {
    const sb = e.target.closest('[data-selb]');
    if (sb && !e.target.closest('button')) { selectBuilding(sb.dataset.selb, false); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.screen) { $('#modal').hidden = true; if (d.screen === 'lair') goLair(); return; }
    if (d.tab) { UI.tab = d.tab; renderPanel(); return; }
    if ('gacha' in d) {
      if (S.flesh < Z.GACHA_COST) return;
      S.flesh -= Z.GACHA_COST;
      const n = 1 + Math.floor(Math.random() * 3), got = [];
      for (let i = 0; i < n; i++) {
        let r = Math.random() * 100, t = 'walker';
        for (const k of Z.ZORDER) { r -= Z.ZTYPES[k].weight; if (r < 0) { t = k; break; } }
        S.army[t] = (S.army[t] || 0) + 1; got.push(Z.ZTYPES[t].name);
      }
      toast('召喚到：' + got.join('、'), 'good'); save(); refreshLair(); renderPanel(); return;
    }
    if (d.buy) { const c = Z.ZTYPES[d.buy].cost; if (S.flesh >= c) { S.flesh -= c; S.army[d.buy] = (S.army[d.buy] || 0) + 1; toast(`吸收了 1 隻${Z.ZTYPES[d.buy].name}`, 'good'); save(); refreshLair(); renderPanel(); } return; }
    if (d.build) { const lv = S.lair[d.build] || 0, c = Z.lairCost(d.build, lv); if (S.flesh >= c && lv < Z.LAIR[d.build].max) { S.flesh -= c; S.lair[d.build] = lv + 1; UI.sel = d.build; toast(lv ? `${Z.LAIR[d.build].name} 升到 Lv${lv + 1}` : `${Z.LAIR[d.build].name} 蓋好了！`, 'good'); save(); refreshLair(); renderPanel(); } return; }
    if (d.job) {
      const n = +d.n, lv = S.lair.jobcenter || 0, fee = Z.jobFee(d.job, lv) * n;
      if (lv >= Z.JOBS[d.job] && (S.army.walker || 0) >= n && S.flesh >= fee) { S.flesh -= fee; S.army.walker -= n; S.army[d.job] = (S.army[d.job] || 0) + n; toast(`${n} 隻行屍轉職成${Z.ZTYPES[d.job].name}！`, 'good'); save(); refreshLair(); renderPanel(); }
      return;
    }
    if (d.king) { S.king = d.king; save(); refreshLair(); renderPanel(); return; }
    if (d.deploy != null) { $('#modal').hidden = true; goDeploy(+d.deploy); return; }
    // 部署
    const p = UI.screen === 'deploy' ? plan() : null;
    if (d.wdel != null) { p.waves.splice(+d.wdel, 1); UI.placing = null; save(); renderPanel(); return; }
    if (d.wcnt != null) { const v = p.waves[+d.wcnt], avail = (S.army[v.type] || 0) - usedOf(p, v.type, +d.wcnt); v.count = Math.max(0, Math.min(avail, v.count + +d.d)); save(); renderPanel(); return; }
    if (d.wplace != null) { UI.placing = UI.placing === +d.wplace ? null : +d.wplace; renderPanel(); return; }
    if ('wadd' in d) {
      const t = Z.ZORDER.find(x => (S.army[x] || 0) - usedOf(p, x, -1) > 0) || 'walker';
      // 新的一波先插在預設位置（輪流換角度），之後拖旗子調整
      const pos = Object.values(POS)[p.waves.length % Object.keys(POS).length];
      p.waves.push({ type: t, count: Math.min(3, (S.army[t] || 0) - usedOf(p, t, -1)), gx: pos[0], gz: pos[1], delay: 0 });
      UI.placing = null; save(); renderPanel(); toast('拖曳地圖上的旗子調整出生位置'); return;
    }
    if ('wauto' in d) { S.plans[UI.level] = defaultPlan(); UI.placing = null; save(); renderPanel(); return; }
    if ('kplace' in d) { UI.placing = UI.placing === 'king' ? null : 'king'; renderPanel(); return; }
    if ('go' in d) { startBattle(); return; }
    // 戰鬥
    if (d.bspeed) { UI.speed = +d.bspeed; UI.paused = false; updBattle(); return; }
    if ('bpause' in d) { UI.paused = !UI.paused; updBattle(); return; }
    if ('retreat' in d) { if (b.classList.contains('arm')) Bt.surrender(B); else { b.classList.add('arm'); b.textContent = '確定撤退？'; } return; }
    if ('reset' in d) { if (b.classList.contains('arm')) { S = newSave(); save(); goLair(); toast('重新開始'); } else { b.classList.add('arm'); b.textContent = '確定要清掉存檔？'; } return; }
  }
  function onChange(e) {
    const t = e.target, d = t.dataset;
    if (UI.screen !== 'deploy') return;
    const p = plan();
    if (d.wtype != null) { const v = p.waves[+d.wtype]; v.type = t.value; v.count = Math.min(v.count, Math.max(0, (S.army[v.type] || 0) - usedOf(p, v.type, +d.wtype))); }
    if (d.wdelay != null) p.waves[+d.wdelay].delay = +t.value;
    if ('kon' in d) p.king.on = t.checked;
    if ('kdelay' in d) p.king.delay = +t.value;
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
    } else if (cell === null) toast('太靠近建築（紅色虛線內）或超出地圖，旗子放回原位', 'bad');
    renderPanel();
  }
  function onGround(pt, btn) {
    if (UI.screen === 'lair') { const k = R.pickLair(pt); if (k) selectBuilding(k, true); return; }
    if (UI.screen === 'deploy' && UI.placing != null) {
      const c = Z.worldToCell(pt.x, pt.z);
      if (!Z.spawnOK(c.x, c.z)) { toast('太靠近建築（紅色虛線內）或超出地圖', 'bad'); return; }
      const p = plan();
      if (UI.placing === 'king') { p.king.gx = c.x; p.king.gz = c.z; }
      else { p.waves[UI.placing].gx = c.x; p.waves[UI.placing].gz = c.z; }
      UI.placing = null; save(); renderPanel();
      return;
    }
    if (UI.screen === 'battle' && B && !B.result) {
      if (Bt.orderKing(B, pt.x, pt.z)) toast('殭屍王，前進！');
      else toast(B.kingPlan && !B.kingPlan.spawned ? '殭屍王還沒出征' : '殭屍王不在場上', 'bad');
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
        if (B.result) { updBattle(); showResult(); }
      }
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
    R.init($('#view'), { click: onGround, hover: onHover, drop: onDrop });
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    window.addEventListener('resize', () => R.resize());
    window.addEventListener('beforeunload', save);
    goLair();
    requestAnimationFrame(frame);
  }
  init();
})();
