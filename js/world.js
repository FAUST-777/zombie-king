// 人類據點：網格地圖（兩層樓）、門窗、樓梯、視線、尋路
(function () {
  const Z = window.Z;
  const W = 36;                // 地圖 36×36 格，一格 1 公尺
  const FLOOR_H = 3.2;         // 二樓高度
  Z.W = W; Z.FLOOR_H = FLOOR_H;
  // 格子種類
  const VOID = 0, GROUND = 1, FLOOR = 2, WALL = 3, OBST = 4, BAR = 5;
  Z.K = { VOID, GROUND, FLOOR, WALL, OBST, BAR };

  // 便利商店：一樓 x 12~23、z 14~21（z=21 是正面），二樓房間＋正面陽台
  const B = { x0: 12, x1: 23, z0: 14, z1: 21 };
  Z.BLD = B;
  // 門窗：6 扇窗、大門、後門
  const BARRIERS = [
    { id: 'frontDoor', name: '大門', kind: 'door', hp: 900, cells: [[17, 21], [18, 21]], face: 'z+' },
    { id: 'backDoor', name: '後門', kind: 'door', hp: 650, cells: [[15, 14]], face: 'z-' },
    { id: 'winF1', name: '前窗 A', kind: 'window', hp: 240, cells: [[14, 21]], face: 'z+' },
    { id: 'winF2', name: '前窗 B', kind: 'window', hp: 240, cells: [[21, 21]], face: 'z+' },
    { id: 'winL', name: '左窗', kind: 'window', hp: 240, cells: [[12, 17]], face: 'x-' },
    { id: 'winR', name: '右窗', kind: 'window', hp: 240, cells: [[23, 18]], face: 'x+' },
    { id: 'winB1', name: '後窗 A', kind: 'window', hp: 240, cells: [[19, 14]], face: 'z-' },
    { id: 'winB2', name: '後窗 B', kind: 'window', hp: 240, cells: [[21, 14]], face: 'z-' },
  ];
  // 槍手站位 [樓層, x, z]
  Z.POSTS = {
    counter: [0, 18, 17], winF1: [0, 14, 20], winF2: [0, 21, 20], winL: [0, 13, 17], winR: [0, 22, 18],
    winB1: [0, 19, 15], backdoor: [0, 15, 15], balc1: [1, 15, 21], balc2: [1, 20, 21], up1: [1, 17, 16],
  };
  const SHELVES = [[15, 17], [16, 17], [17, 17], [19, 17], [20, 17]];
  const STAIRS = { a: [0, 22, 15], b: [1, 21, 15] };
  Z.STAIRS = STAIRS;

  const idx = (l, x, z) => l * W * W + z * W + x;
  Z.idx = idx;
  Z.inMap = (x, z) => x >= 0 && z >= 0 && x < W && z < W;
  Z.cellToWorld = (l, x, z) => ({ x: x - W / 2 + 0.5, y: l * FLOOR_H, z: z - W / 2 + 0.5 });
  Z.worldToCell = (x, z) => ({ x: Math.floor(x + W / 2), z: Math.floor(z + W / 2) });

  // 建立一場戰鬥用的地圖（門窗血量依關卡加成）
  Z.buildWorld = function (lv) {
    const k = [new Uint8Array(W * W).fill(GROUND), new Uint8Array(W * W).fill(VOID)];
    const bar = [new Int16Array(W * W).fill(-1), new Int16Array(W * W).fill(-1)];
    const set = (l, x, z, v) => { k[l][z * W + x] = v; };
    // 一樓
    for (let z = B.z0; z <= B.z1; z++) for (let x = B.x0; x <= B.x1; x++) {
      const edge = x === B.x0 || x === B.x1 || z === B.z0 || z === B.z1;
      set(0, x, z, edge ? WALL : FLOOR);
    }
    SHELVES.forEach(([x, z]) => set(0, x, z, OBST));
    const barriers = BARRIERS.map((b, i) => {
      const o = Object.assign({}, b, { idx: i, maxHp: Math.round(b.hp * lv.bar) });
      o.hp = o.maxHp;
      o.cells.forEach(([x, z]) => { set(0, x, z, BAR); bar[0][z * W + x] = i; });
      return o;
    });
    // 二樓：房間（x 13~22、z 14~20）＋正面陽台（z=21）
    for (let z = 14; z <= 20; z++) for (let x = 13; x <= 22; x++) {
      const edge = x === 13 || x === 22 || z === 14 || z === 20;
      set(1, x, z, edge ? WALL : FLOOR);
    }
    set(1, 17, 20, FLOOR); set(1, 18, 20, FLOOR);            // 陽台門（開著）
    for (let x = 14; x <= 21; x++) set(1, x, 21, FLOOR);      // 陽台
    const links = [[idx(...STAIRS.a), idx(...STAIRS.b)]];
    // 可以被炸開的外牆（一樓、不含四個牆角）：wallHit 記錄被炸幾次
    const walls = [];
    for (let z = B.z0; z <= B.z1; z++) for (let x = B.x0; x <= B.x1; x++) {
      const corner = (x === B.x0 || x === B.x1) && (z === B.z0 || z === B.z1);
      if (!corner && k[0][z * W + x] === WALL) walls.push([x, z]);
    }
    return { k, bar, barriers, links, walls, wallHit: new Uint8Array(W * W), rubble: new Uint8Array(W * W) };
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
    if (v !== BAR) return 1;
    const b = w.barriers[w.bar[l][z * W + x]];
    if (b.hp <= 0) return b.kind === 'window' ? 1.6 : 1;
    if (cheapBar) return 2.5; // 破牆者：一下就破
    return b.kind === 'window' ? 6 + b.hp / 30 : 4 + b.hp / 45;
  }

  // Dijkstra 距離場：sources = 節點 index（或 [index, 起始成本]）陣列；回傳 Float32Array
  Z.field = function (w, sources, opt) {
    const cheap = !!(opt && opt.cheapBar);
    const N = 2 * W * W, dist = new Float32Array(N).fill(Infinity);
    const heap = []; // [d, i]
    const push = (d, i) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    sources.forEach(s => { const i = Array.isArray(s) ? s[0] : s, d0 = Array.isArray(s) ? s[1] : 0; if (dist[i] > d0) { dist[i] = d0; push(d0, i); } });
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i]) continue;
      const l = i >= W * W ? 1 : 0, r = i - l * W * W, x = r % W, z = (r - x) / W;
      // 成本算在「從鄰居走進 i」：鄰居 n 到 i 的成本 = stepCost(i)
      const ci = stepCost(w, l, x, z, cheap);
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz;
        if (!passable(w, l, nx, nz)) continue;
        if (dx && dz && (!Z.standable(w, l, x + dx, z) || !Z.standable(w, l, x, z + dz))) continue; // 不切牆角
        const ni = idx(l, nx, nz), nd = d + ci * (dx && dz ? 1.414 : 1);
        if (nd < dist[ni]) { dist[ni] = nd; push(nd, ni); }
      }
      for (const [a, b] of w.links) {
        const o = i === a ? b : i === b ? a : -1;
        if (o >= 0 && d + 4 < dist[o]) { dist[o] = d + 4; push(d + 4, o); }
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

  // 視線：牆擋、完好的門擋，窗戶（玻璃）不擋；射手所在樓層的網格上做射線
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
  // 出生點：建築外面、離建築至少 3 格、地圖邊緣留 1 格
  Z.spawnOK = (x, z) => Z.inMap(x, z) && x >= 1 && z >= 1 && x < W - 1 && z < W - 1 &&
    (x < B.x0 - 3 || x > B.x1 + 3 || z < B.z0 - 3 || z > B.z1 + 3);
})();
