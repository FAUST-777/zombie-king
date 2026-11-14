// 人類據點：用文字地圖（data.js 的 LEVELS.stamps）組出兩層網格、門窗、矮牆、樓梯、槍手位置；視線、尋路、出生區
//
// 一樓字元：.地面  ,室內地板  #牆  =矮牆（擋路不擋視線）  ^樓梯（接二樓的 v）
//           D大門  d門  w窗  G鐵門（同字元相連的格子算同一扇）
//           S貨架 c櫃台 b床 t桌子 x車／箱子 p加油機 T樹 L瞭望台腳（都是障礙物）
//           1~8 槍手（1手槍 2霰彈槍 3步槍 4衝鋒槍 5狙擊槍 6 P98機槍 7 M248重機槍 8火箭炮）、E 禁衛軍（帝國散彈槍）、M 國防部長（AK-87）、C 乳牛戰士（巴雷特-87）
//           旁邊是室內地板就站室內，否則站室外
// 二樓字元：空白＝空中  ,地板  #牆  w玻璃窗（不能走、看得穿）  =欄杆／女兒牆  v樓梯  槍手同上
// 瞭望台這種「下面是地面」的二樓地板，殭屍可以慢慢爬上去（攀爬連結）
(function () {
  const Z = window.Z;
  let W = 36;                  // 地圖邊長（每關不同，buildWorld 時設定）
  const FLOOR_H = 3.2;
  Z.W = W; Z.FLOOR_H = FLOOR_H;
  const VOID = 0, GROUND = 1, FLOOR = 2, WALL = 3, OBST = 4, BAR = 5, LOW = 6, GLASS = 7;
  Z.K = { VOID, GROUND, FLOOR, WALL, OBST, BAR, LOW, GLASS };
  Z.GUN_DIGIT = { 1: 'pistol', 2: 'shotgun', 3: 'rifle', 4: 'smg', 5: 'sniper', 6: 'lmg', 7: 'hmg', 8: 'rocket', E: 'impshotgun', M: 'ak87', C: 'barrett' };
  const BAR_DEF = { D: { kind: 'door', hp: 900 }, d: { kind: 'door', hp: 650 }, w: { kind: 'window', hp: 240 }, G: { kind: 'gate', hp: 1400 } };
  const OBST_CH = 'ScbtxpTL';

  const idx = (l, x, z) => l * W * W + z * W + x;
  Z.idx = idx;
  Z.inMap = (x, z) => x >= 0 && z >= 0 && x < W && z < W;
  Z.cellToWorld = (l, x, z) => ({ x: x - W / 2 + 0.5, y: l * FLOOR_H, z: z - W / 2 + 0.5 });
  Z.worldToCell = (x, z) => ({ x: Math.floor(x + W / 2), z: Math.floor(z + W / 2) });

  // 把關卡的 stamps 疊成兩層字元圖
  function charMap(lv) {
    const N = lv.size, ch = [new Array(N * N).fill('.'), new Array(N * N).fill(' ')];
    lv.stamps.forEach(s => s.rows.forEach((row, r) => [...row].forEach((c, i) => {
      const x = s.x + i, z = s.z + r;
      if (c === ' ' || x < 0 || z < 0 || x >= N || z >= N) return;
      ch[s.f || 0][z * N + x] = c;
    })));
    return ch;
  }
  // 關卡有哪些槍（不用建整張地圖，給介面顯示）
  Z.levelGuns = function (lv) {
    const out = [];
    charMap(lv).forEach((m, f) => m.forEach(c => { if (Z.GUN_DIGIT[c]) out.push({ wp: Z.GUN_DIGIT[c], f }); }));
    return out;
  };

  Z.buildWorld = function (lv) {
    W = Z.W = lv.size;
    const N = W * W, ch = charMap(lv);
    const k = [new Uint8Array(N), new Uint8Array(N)], bar = [new Int16Array(N).fill(-1), new Int16Array(N).fill(-1)];
    const at = (f, x, z) => (Z.inMap(x, z) ? ch[f][z * W + x] : f ? ' ' : '.');
    const posts = [], ups = [], downs = [];
    for (let f = 0; f < 2; f++) for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const c = ch[f][z * W + x], i = z * W + x;
      let v;
      if (f === 0) {
        if (c === '.') v = GROUND; else if (c === ',' || c === '^') v = FLOOR; else if (c === '#') v = WALL; else if (c === '=') v = LOW;
        else if (BAR_DEF[c]) v = BAR; else if (OBST_CH.includes(c)) v = OBST;
        else if (Z.GUN_DIGIT[c]) v = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => ',^'.includes(at(0, x + dx, z + dz))) ? FLOOR : GROUND;
        else v = GROUND;
        if (c === '^') ups.push(idx(0, x, z));
      } else {
        if (c === ',' || c === 'v' || Z.GUN_DIGIT[c]) v = FLOOR; else if (c === '#') v = WALL; else if (c === 'w') v = GLASS; else if (c === '=') v = LOW; else v = VOID;
        if (c === 'v') downs.push(idx(1, x, z));
      }
      k[f][i] = v;
      if (Z.GUN_DIGIT[c]) posts.push({ wp: Z.GUN_DIGIT[c], l: f, x, z });
    }
    // 門窗：同字元相連的格子算同一扇
    const barriers = [];
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const c = ch[0][z * W + x];
      if (!BAR_DEF[c] || bar[0][z * W + x] >= 0) continue;
      const b = { idx: barriers.length, ch: c, kind: BAR_DEF[c].kind, cells: [] };
      const st = [[x, z]]; bar[0][z * W + x] = b.idx;
      while (st.length) {
        const [cx, cz] = st.pop(); b.cells.push([cx, cz]);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => { const nx = cx + dx, nz = cz + dz; if (at(0, nx, nz) === c && bar[0][nz * W + nx] < 0) { bar[0][nz * W + nx] = b.idx; st.push([nx, nz]); } });
      }
      const wallish = (x2, z2) => '#=wdDG'.includes(at(0, x2, z2));
      const [fx, fz] = b.cells[0];
      b.alongX = b.cells.length > 1 ? b.cells.some(([cx]) => cx !== fx) : wallish(fx - 1, fz) || wallish(fx + 1, fz);
      b.maxHp = Math.round(BAR_DEF[c].hp * lv.bar); b.hp = b.maxHp;
      barriers.push(b);
    }
    // 可以被炸開的牆：一樓直線段（不含牆角、T 字）
    const walls = [];
    const wl = (x, z) => { const v = Z.inMap(x, z) ? k[0][z * W + x] : VOID; return v === WALL || v === BAR; };
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      if (k[0][z * W + x] !== WALL) continue;
      const h = wl(x - 1, z) && wl(x + 1, z), v = wl(x, z - 1) && wl(x, z + 1);
      if ((h && !wl(x, z - 1) && !wl(x, z + 1)) || (v && !wl(x - 1, z) && !wl(x + 1, z))) walls.push([x, z]);
    }
    // 連結：[一樓節點, 二樓節點, 尋路成本, 攀爬秒數]；樓梯 0 秒，瞭望台這種「下面是地面」的高台要爬 3.5 秒
    const links = ups.map((u, i) => [u, downs[i], 4, 0]).filter(l => l[1] != null);
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const j = z * W + x;
      if (k[1][j] === FLOOR && k[0][j] === GROUND) links.push([idx(0, x, z), idx(1, x, z), 14, Z.CLIMB_TIME || 3.5]);
    }
    // 第 9 輪：瞭望台＝二樓格子連成一塊、底下不是室內／牆、而且有柱子 L；柱子被拆光整座塌
    const towerOf = new Int16Array(N).fill(-1), seen = new Uint8Array(N), towers = [];
    const hiOK = j => k[1][j] !== VOID && k[0][j] !== FLOOR && k[0][j] !== WALL && k[0][j] !== BAR;
    for (let j0 = 0; j0 < N; j0++) {
      if (seen[j0] || !hiOK(j0)) continue;
      const cells = [], st = [j0]; seen[j0] = 1;
      while (st.length) {
        const j = st.pop(), x = j % W, z = (j - x) / W; cells.push(j);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => { const nx = x + dx, nz = z + dz; if (!Z.inMap(nx, nz)) return; const n = nz * W + nx; if (!seen[n] && hiOK(n)) { seen[n] = 1; st.push(n); } });
      }
      const legs = cells.filter(j => ch[0][j] === 'L').map(j => [j % W, (j - j % W) / W]);
      if (!legs.length) continue;
      const hp = Math.round((Z.TOWER_HP || 1300) * lv.bar);
      cells.forEach(j => { towerOf[j] = towers.length; });
      towers.push({ idx: towers.length, cells, legs, hp, maxHp: hp });
    }
    const w = { W, lv, ch, k, bar, barriers, links, walls, posts, towers, towerOf, lowHp: new Float32Array(N), wallHit: new Uint8Array(N), rubble: new Uint8Array(N) };
    w.spawn = spawnMask(w);
    Z.lastWorld = w;
    return w;
  };
  // 出生區：從地圖邊緣走得到的空地（不在圍牆裡），而且離任何建築／矮牆至少 3 格
  function spawnMask(w) {
    const N = W * W, k0 = w.k[0], k1 = w.k[1];
    const outside = new Uint8Array(N), st = [];
    for (let i = 0; i < W; i++) [[i, 0], [i, W - 1], [0, i], [W - 1, i]].forEach(([x, z]) => { const j = z * W + x; if (!outside[j] && (k0[j] === GROUND || k0[j] === OBST)) { outside[j] = 1; st.push(j); } });
    while (st.length) {
      const j = st.pop(), x = j % W, z = (j - x) / W;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => { const nx = x + dx, nz = z + dz; if (!Z.inMap(nx, nz)) return; const n = nz * W + nx; if (!outside[n] && (k0[n] === GROUND || k0[n] === OBST)) { outside[n] = 1; st.push(n); } });
    }
    const dist = new Int16Array(N).fill(999), q = [];
    for (let j = 0; j < N; j++) { const s = (k0[j] !== GROUND && k0[j] !== OBST) || k1[j] !== VOID || Z.GUN_DIGIT[w.ch[0][j]]; if (s) { dist[j] = 0; q.push(j); } }
    for (let h = 0; h < q.length; h++) {
      const j = q[h], x = j % W, z = (j - x) / W;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if (!Z.inMap(nx, nz)) continue; const n = nz * W + nx; if (dist[n] > dist[j] + 1) { dist[n] = dist[j] + 1; q.push(n); } }
    }
    const m = new Uint8Array(N);
    const edge = w.lv.spawnEdge || 0; // 第 10 輪：迷宮關（迷宮裡也算「外面」）只能出生在地圖外緣這一圈
    for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) { const j = z * W + x; m[j] = outside[j] && k0[j] === GROUND && dist[j] >= 4 && (!edge || Math.min(x, z, W - 1 - x, W - 1 - z) < edge) ? 1 : 0; }
    return m;
  }
  Z.spawnOK = (x, z, w) => { w = w || Z.lastWorld; return !!w && x >= 0 && z >= 0 && x < w.W && z < w.W && !!w.spawn[z * w.W + x]; };
  // 預設出生點：建築的前／後／左／右／左前方／右前方，各找最近的合法格
  Z.spawnPresets = function (w) {
    let x0 = W, x1 = 0, z0 = W, z1 = 0;
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { const j = z * W + x; if (w.k[0][j] !== GROUND && w.k[0][j] !== OBST) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } }
    const cx = Math.round((x0 + x1) / 2), cz = Math.round((z0 + z1) / 2);
    const near = (tx, tz) => { let best = null, bd = Infinity; for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) if (w.spawn[z * W + x]) { const d = Math.hypot(x - tx, z - tz); if (d < bd) { bd = d; best = [x, z]; } } return best || [1, 1]; };
    return { front: near(cx, z1 + 6), back: near(cx, z0 - 6), left: near(x0 - 6, cz), right: near(x1 + 6, cz), frontL: near(x0 - 2, z1 + 6), frontR: near(x1 + 2, z1 + 6) };
  };

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  // 站得上去的格子（不含完好的門窗）
  Z.standable = (w, l, x, z) => {
    if (!Z.inMap(x, z)) return false;
    const v = w.k[l][z * W + x];
    if (v === GROUND || v === FLOOR) return true;
    if (v === BAR) return w.barriers[w.bar[l][z * W + x]].hp <= 0;
    return false;
  };
  // 尋路時能不能走（完好的門窗算「可以走但要先打破」）
  function passable(w, l, x, z) {
    if (!Z.inMap(x, z)) return false;
    const v = w.k[l][z * W + x];
    return v === GROUND || v === FLOOR || v === BAR;
  }
  function stepCost(w, l, x, z, cheapBar) {
    const v = w.k[l][z * W + x];
    if (v === LOW) return 3; // 只有「走到矮牆邊」的距離場會經過這裡
    if (v !== BAR) return 1;
    const b = w.barriers[w.bar[l][z * W + x]];
    if (b.hp <= 0) return b.kind === 'window' ? 1.6 : 1;
    if (cheapBar) return 2.5; // 破牆者：一下就破
    return b.kind === 'window' ? 6 + b.hp / 30 : 4 + b.hp / 45;
  }

  // Dijkstra 距離場：sources = 節點 index（或 [index, 起始成本]）陣列；回傳 Float64Array
  //   opt.cheapBar：門窗很便宜（破牆者）；opt.lowPass：矮牆當成可以穿過（人類躲在矮牆後面時，近戰殭屍至少走到牆邊）
  Z.field = function (w, sources, opt) {
    const cheap = !!(opt && opt.cheapBar), lowPass = !!(opt && opt.lowPass), noClimb = !!(opt && opt.noClimb); // noClimb：不走攀爬連結
    // 一定要 Float64：Float32 會把距離四捨五入，跟堆積裡的 64 位元數字比較時會漏掉格子、重複推入幾十萬次
    const N = 2 * W * W, dist = new Float64Array(N).fill(Infinity);
    const heap = []; // [d, i]
    const push = (d, i) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const pass = lowPass ? (l, x, z) => passable(w, l, x, z) || (Z.inMap(x, z) && w.k[l][z * W + x] === LOW) : (l, x, z) => passable(w, l, x, z);
    sources.forEach(s => { const i = Array.isArray(s) ? s[0] : s, d0 = Array.isArray(s) ? s[1] : 0; if (dist[i] > d0) { dist[i] = d0; push(d0, i); } });
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i]) continue;
      const l = i >= W * W ? 1 : 0, r = i - l * W * W, x = r % W, z = (r - x) / W;
      const ci = stepCost(w, l, x, z, cheap);
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz;
        if (!pass(l, nx, nz)) continue;
        if (dx && dz && (!Z.standable(w, l, x + dx, z) || !Z.standable(w, l, x, z + dz))) continue; // 不切牆角
        const ni = idx(l, nx, nz), nd = d + ci * (dx && dz ? 1.414 : 1);
        if (nd < dist[ni]) { dist[ni] = nd; push(nd, ni); }
      }
      for (const [a, b, lc, climb] of w.links) {
        if (noClimb && climb) continue;
        const o = i === a ? b : i === b ? a : -1;
        if (o >= 0 && d + lc < dist[o]) { dist[o] = d + lc; push(d + lc, o); }
      }
    }
    return dist;
  };
  // 從某格往距離場下坡走一步，回傳下一個節點 index（或 -1）
  Z.nextStep = function (w, dist, l, x, z) {
    const i = idx(l, x, z);
    let best = -1, bd = dist[i];
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz;
      if (!passable(w, l, nx, nz)) continue;
      if (dx && dz && (!Z.standable(w, l, x + dx, z) || !Z.standable(w, l, x, z + dz))) continue;
      const ni = idx(l, nx, nz);
      if (dist[ni] < bd) { bd = dist[ni]; best = ni; }
    }
    for (const [a, b] of w.links) {
      const o = i === a ? b : i === b ? a : -1;
      if (o >= 0 && dist[o] < bd) { bd = dist[o]; best = o; }
    }
    return best;
  };
  Z.unIdx = i => { const l = i >= W * W ? 1 : 0, r = i - l * W * W, x = r % W; return { l, x, z: (r - x) / W }; };

  // 視線：牆擋、完好的門擋；窗戶、鐵門、矮牆、玻璃不擋。在指定樓層的網格上做射線
  Z.los = function (w, l, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) * 3);
    for (let s = 1; s < n; s++) {
      const x = Math.floor(ax + dx * s / n + W / 2), z = Math.floor(az + dz * s / n + W / 2);
      if (!Z.inMap(x, z)) continue;
      const v = w.k[l][z * W + x];
      if (v === WALL) return false;
      if (v === BAR) { const b = w.barriers[w.bar[l][z * W + x]]; if (b.kind === 'door' && b.hp > 0) return false; }
    }
    return true;
  };
})();
