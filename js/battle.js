// 戰鬥模擬：殭屍進攻人類據點（反向塔防）
(function () {
  const Z = window.Z;
  const Bt = Z.battle = {};
  let uid = 1;

  // 巢穴建設 → 能力加成
  Z.mods = function (save) {
    const L = k => save.lair[k] || 0;
    return {
      speed: 1 + 0.06 * L('treadmill'), hp: 1 + 0.12 * L('gym'), dmg: 1 + 0.1 * L('teeth'),
      blast: 1 + 0.2 * L('bombshop'), blastR: 0.3 * L('bombshop'), range: 0.8 * L('acid'), spit: 1 + 0.12 * L('acid'),
    };
  };
  Z.zStats = function (type, mods) {
    const T = Z.ZTYPES[type];
    return {
      hp: Math.round(T.hp * mods.hp), speed: +(T.speed * mods.speed).toFixed(2), bite: Math.round(T.bite * mods.dmg), barrier: Math.round(T.barrier * mods.dmg),
      range: T.range ? +(T.range + mods.range).toFixed(1) : 0, spit: T.spit ? Math.round(T.spit * mods.spit) : 0,
      blast: T.blast ? Math.round(T.blast * mods.blast) : 0, blastR: T.blastR ? +(T.blastR + mods.blastR).toFixed(1) : 0,
    };
  };
  Z.kingStats = function (cls, mods, lv) {
    const K = Z.KINGS[cls], L = (lv || 1) - 1, hp = 1 + Z.KING_LV.hp * L, dm = 1 + Z.KING_LV.dmg * L, sp = 1 + Z.KING_LV.speed * L;
    return { hp: Math.round(K.hp * mods.hp * hp), speed: +(K.speed * mods.speed * sp).toFixed(2), bite: Math.round(K.bite * mods.dmg * dm), barrier: Math.round(K.barrier * mods.dmg * dm), range: K.range ? +(K.range + mods.range).toFixed(1) : 0, spit: K.spit ? Math.round(K.spit * mods.spit * dm) : 0, spitCd: K.spitCd || 0, aura: K.aura || 0, breaker: K.breaker || 0 };
  };

  function makeZombie(B, type, l, x, z, converted) {
    const s = Z.zStats(type, B.mods), T = Z.ZTYPES[type];
    return {
      id: uid++, type, l, x, z, hp: s.hp, maxHp: s.hp, speed: s.speed * Z.rnd(0.92, 1.08), bite: s.bite, barrier: s.barrier,
      range: s.range, spit: s.spit, spitCd: T.spitCd || 0, blast: s.blast, blastR: s.blastR, cd: Z.rnd(0, 1), face: 0, anim: Z.rnd(0, 6), state: 'move', converted, r: Z.BODY_R * T.scale,
      dodge: T.dodge || 0, fear: T.fear || 0, taunt: T.taunt || 0,
    };
  }
  function makeKing(B, cls, l, x, z) {
    const s = Z.kingStats(cls, B.mods, B.kingLv);
    return { id: uid++, type: 'king', king: cls, isKing: true, l, x, z, hp: s.hp, maxHp: s.hp, speed: s.speed, bite: s.bite, barrier: s.barrier, range: s.range, spit: s.spit, spitCd: s.spitCd, aura: s.aura, breaker: s.breaker, smashT: 0, cd: 0, face: 0, anim: 0, state: 'move', r: 0.3, kTaunt: Z.KINGS[cls].taunt || null, tauntT: 0 };
  }
  // 戰況日誌存 key＋參數，顯示時才翻譯（切換語言會跟著換）
  const log = (B, k, p, kind) => { B.log.unshift({ t: B.t, k, p: p || {}, kind: kind || '' }); if (B.log.length > 60) B.log.pop(); };
  const zname = z => z.isKing ? { k: `king.${z.king}.name` } : { k: `zt.${z.type}.name` };
  const fx = (B, e) => B.fx.push(e);

  // ---- 開戰 ----
  Bt.start = function (save, levelIdx, plan) {
    const lv = Z.LEVELS[levelIdx], w = Z.buildWorld(lv);
    const B = {
      lv, levelIdx, w, mods: Z.mods(save), wallBonus: save.lair.bombshop || 0, t: 0, zombies: [], humans: [], proj: [], fx: [], log: [],
      // 設定完全軍同時出動（不再有出發秒數）
      waves: plan.waves.map((v, i) => Object.assign({ spawned: false, n: i + 1 }, v, { delay: 0 })).filter(v => v.count > 0 && v.gx != null),
      kingPlan: plan.king && plan.king.gx != null ? Object.assign({ spawned: false }, plan.king, { delay: 0 }) : null, // 殭屍王一定一起出征（倒下不算失敗）
      kingCls: save.king, kingLv: save.kingLv || 1, kingConv: 0, conv: 0, killed: {}, used: {}, fields: {}, fieldT: 0, result: null, kingOrder: null,
    };
    B.timeLimit = lv.time || Z.TIME_LIMIT;
    // 槍手：地圖上的數字
    w.posts.forEach(({ wp, l, x, z }, n) => {
      const p = Z.cellToWorld(l, x, z), W = Z.WEAPONS[wp], sp = Z.HUMAN_SPECIAL[wp], res = Z.HUMAN_RESIST.gunner * (lv.armor || 1) * (sp ? sp.resist : 1);
      B.humans.push({ r: 0.22, id: uid++, kind: 'gunner', nameP: { w: { k: `wp.${wp}.name` }, n: n + 1 }, nameKey: sp ? sp.name : 'gun.name', boss: !!(sp && sp.boss), elite: !!(sp && sp.elite), cow: !!(sp && sp.cow), spitRes: sp && sp.spitRes ? sp.spitRes : 1, weapon: wp, l, x: p.x, z: p.z, resist: res, maxResist: res, mag: W.mag, cd: Z.rnd(0, 0.6), reload: 0, jam: 0, face: 0, anim: 0 });
    });
    // 平民：隨機站在一樓室內地板（不站槍手、樓梯的位置）
    const used = new Set(w.posts.map(p => `${p.l},${p.x},${p.z}`));
    const free = [];
    for (let z = 0; z < w.W; z++) for (let x = 0; x < w.W; x++) if (w.k[0][z * w.W + x] === Z.K.FLOOR && w.ch[0][z * w.W + x] === ',' && !used.has(`0,${x},${z}`)) free.push([x, z]);
    for (let i = 0; i < lv.civ && free.length; i++) {
      const [x, z] = free.splice(Math.floor(Math.random() * free.length), 1)[0], p = Z.cellToWorld(0, x, z);
      B.humans.push({ r: 0.22, id: uid++, kind: 'civ', l: 0, x: p.x, z: p.z, resist: Z.HUMAN_RESIST.civ, maxResist: Z.HUMAN_RESIST.civ, face: Z.rnd(0, 6), anim: 0, think: 0, tx: p.x, tz: p.z });
    }
    B.totalHumans = B.humans.length;
    refreshReach(B);
    log(B, 'log.start', { lv: { k: `lv.${levelIdx}.name` } }, 'big');
    return B;
  };

  // ---- 距離場 ----
  // 從出生區走得到哪些格子（門窗算走得到；矮牆、牆被炸開後要重算）
  function refreshReach(B) {
    const w = B.w, src = [];
    for (let j = 0; j < w.W * w.W; j++) if (w.spawn[j]) src.push(j);
    B.reach = Z.field(w, src, { noClimb: true }); // 用走的到得了
    B.reachC = Z.field(w, src);                   // 加上爬高台才到得了
  }
  const reachable = (B, h) => { const c = cellOf(h); return isFinite(B.reach[Z.idx(c.l, c.x, c.z)]); };
  const climbable = (B, h) => { const c = cellOf(h); return isFinite(B.reachC[Z.idx(c.l, c.x, c.z)]); };
  function cellOf(a) { const c = Z.worldToCell(a.x, a.z); return { l: a.l, x: c.x, z: c.z }; }
  function refreshFields(B) {
    const w = B.w, alive = B.humans.filter(h => !h.turning);
    const hs = alive.map(h => { const c = cellOf(h); return Z.idx(c.l, c.x, c.z); });
    // 先打走得到的人；地面上走得到的都感染完了，才去爬瞭望台（避免整群跑去爬重機槍塔，也不會最後卡在樓下）
    const walk = alive.filter(h => reachable(B, h)), climbOnly = alive.filter(h => !reachable(B, h) && climbable(B, h));
    B.hasWalk = walk.length > 0;
    // 第 9 輪：哪些瞭望台上還有人（柱子可以拆）；哪些沙包圍著走不到的人（近戰可以拆）
    B.towerLive = new Set();
    alive.forEach(h => { if (h.l !== 1) return; const c = cellOf(h); if (!Z.inMap(c.x, c.z)) return; const ti = w.towerOf[c.z * w.W + c.x]; if (ti >= 0 && !w.towers[ti].down) B.towerLive.add(ti); });
    B.bagCells = new Set();
    alive.forEach(h => {
      if (h.l !== 0 || reachable(B, h)) return;
      const c = cellOf(h);
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const x = c.x + dx, z = c.z + dz; if (Z.inMap(x, z) && w.k[0][z * w.W + x] === Z.K.LOW) B.bagCells.add(z * w.W + x); }
    });
    const tgt = (walk.length ? walk : climbOnly.length ? climbOnly : alive).map(h => { const c = cellOf(h); return Z.idx(c.l, c.x, c.z); });
    B.fields.human = Z.field(w, tgt, walk.length ? { noClimb: true } : null);
    // 人類躲在沙包裡、或站在沒樓梯的瞭望台（走不到）時：殭屍走到他旁邊「走得到」的地面（噴吐屍就能從那裡吐）
    //   只挑出生區走得到、頭上沒遮蔽的格子（站在瞭望台正下方會被台子擋住視線）；照正常路線走（會繞去鐵門，不會擠外圍牆）
    const near = hs.slice();
    alive.forEach(h => {
      if (reachable(B, h)) return;
      const c = cellOf(h);
      for (let R = 3; R <= 6; R += 3) {
        let added = 0;
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
          const x = c.x + dx, z = c.z + dz;
          if (!Z.inMap(x, z) || (h.l === 1 && Math.max(Math.abs(dx), Math.abs(dz)) < 2)) continue;
          const j = z * w.W + x;
          if (w.k[1][j] !== Z.K.VOID || !Z.standable(w, 0, x, z) || !isFinite(B.reach[Z.idx(0, x, z)])) continue;
          near.push(Z.idx(0, x, z)); added++;
        }
        if (added) break;
      }
    });
    B.fields.near = Z.field(w, near);
    // 爆破屍目標：門（最好炸）＞窗＞炸過一次的牆（補第二炸）＞完好的牆（要兩隻）
    // 門窗都破了就不炸牆，直接衝去人群自爆
    const src = [];
    w.barriers.forEach(b => { if (b.hp > 0) b.cells.forEach(([x, z]) => src.push([Z.idx(0, x, z), b.kind === 'door' ? 0 : 3])); });
    if (src.length) w.walls.forEach(([x, z]) => { if (w.k[0][z * Z.W + x] === Z.K.WALL) src.push([Z.idx(0, x, z), w.wallHit[z * Z.W + x] ? 0 : 9]); });
    // 矮牆（沙包）：只炸「走不到的人類」旁邊 2 格內的矮牆，一炸就開
    alive.forEach(h => {
      if (h.l !== 0 || reachable(B, h)) return;
      const c = cellOf(h);
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const x = c.x + dx, z = c.z + dz; if (Z.inMap(x, z) && w.k[0][z * w.W + x] === Z.K.LOW) src.push([Z.idx(0, x, z), 4]); }
    });
    if (!walk.length) B.towerLive.forEach(ti => w.towers[ti].legs.forEach(([x, z]) => {
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => { const nx = x + dx, nz = z + dz; if (Z.standable(w, 0, nx, nz)) src.push([Z.idx(0, nx, nz), 4]); });
    }));
    B.fields.door = src.length ? Z.field(w, src) : null;
    // 破牆者：一樣往人類走，但完好的門窗對牠來說很便宜（打一下就破），會直接破門抄近路
    B.fields.bar = B.kingCls === 'breaker' ? Z.field(w, tgt, { cheapBar: true, noClimb: !!walk.length }) : null;
    if (B.kingOrder) B.fields.king = Z.field(w, [Z.idx(B.kingOrder.l, B.kingOrder.x, B.kingOrder.z)], { cheapBar: B.kingCls === 'breaker' });
  }
  Bt.orderKing = function (B, wx, wz) {
    const k = B.zombies.find(z => z.isKing && z.hp > 0);
    if (!k) return false;
    const c = Z.worldToCell(wx, wz);
    if (!Z.inMap(c.x, c.z)) return false;
    B.kingOrder = { l: 0, x: c.x, z: c.z, wx, wz };
    B.fields.king = Z.field(B.w, [Z.idx(0, c.x, c.z)], { cheapBar: B.kingCls === 'breaker' });
    return true;
  };

  // ---- 殭屍 ----
  function spawnAround(B, type, gx, gz, n) {
    for (let i = 0; i < n; i++) {
      let x = gx, z = gz;
      for (let t = 0; t < 12; t++) { const a = Z.rnd(0, 6.28), r = Z.rnd(0, 1.8); const cx = Math.round(gx + Math.cos(a) * r), cz = Math.round(gz + Math.sin(a) * r); if (Z.standable(B.w, 0, cx, cz)) { x = cx; z = cz; break; } }
      const p = Z.cellToWorld(0, x, z);
      B.zombies.push(makeZombie(B, type, 0, p.x + Z.rnd(-0.3, 0.3), p.z + Z.rnd(-0.3, 0.3), false));
    }
  }
  // 跨樓層時用比較高那層的網格判斷（二樓外面是空氣）
  // 跨樓層：用高的那層網格判斷；低的那個人頭上如果是樓板（不是空中），就被樓板擋住
  const losAB = (w, a, b) => {
    if (a.l !== b.l) { const lo = a.l < b.l ? a : b, c = Z.worldToCell(lo.x, lo.z); if (Z.inMap(c.x, c.z) && w.k[1][c.z * w.W + c.x] !== Z.K.VOID) return false; }
    return Z.los(w, Math.max(a.l, b.l), a.x, a.z, b.x, b.z);
  };
  const dist3 = (a, b) => Math.hypot(a.x - b.x, (a.l - b.l) * Z.FLOOR_H, a.z - b.z);
  function nearestHuman(B, z, maxD, sameLevel) {
    let best = null, bd = maxD;
    for (const h of B.humans) {
      if (h.turning || (sameLevel && h.l !== z.l)) continue;
      const d = sameLevel ? Math.hypot(h.x - z.x, h.z - z.z) : dist3(h, z);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }
  function turnHuman(B, h, byKing) {
    h.turning = Z.TURN_TIME; h.resist = 0;
    if (byKing) B.kingConv++;
    if (h.cow) log(B, 'log.cowTurn', { name: { k: h.nameKey, p: h.nameP } }, 'big');
    else if (h.boss) log(B, 'log.bossTurn', null, 'big');
    else if (h.kind === 'gunner') log(B, 'log.gunTurn', { name: { k: h.nameKey, p: h.nameP } }, 'conv'); else log(B, 'log.civTurn', null, 'conv');
  }
  function hurtHuman(B, h, amount, byKing) {
    if (h.turning) return;
    h.resist -= amount;
    if (h.resist <= 0) turnHuman(B, h, byKing);
  }
  function breakBarrier(B, b, by) {
    b.hp = 0;
    log(B, 'log.barBreak', { bar: { k: `bar.${b.ch}` }, by }, 'big');
    fx(B, { kind: 'break', bar: b.idx, t: 0 });
  }
  // 第 9 輪：瞭望台塌了 → 台上的人摔到地上（扣抵抗力、暈 3 秒），台子變成碎片
  function collapse(B, tw, by) {
    const w = B.w, set = new Set(tw.cells), N = w.W * w.W;
    tw.hp = 0; tw.down = true;
    tw.cells.forEach(j => { w.k[1][j] = Z.K.VOID; });
    tw.legs.forEach(([x, z]) => { const j = z * w.W + x; w.k[0][j] = Z.K.GROUND; w.rubble[j] = 3; });
    w.links = w.links.filter(L => !set.has(L[1] - N));
    const onTop = a => { if (a.l !== 1) return false; const c = cellOf(a); return Z.inMap(c.x, c.z) && set.has(c.z * w.W + c.x); };
    B.humans.forEach(h => { if (!onTop(h)) return; h.l = 0; h.stunT = Z.TOWER_FALL.stun; h.status = 'fall'; h.reload = 0; h.jam = 0; hurtHuman(B, h, h.maxResist * Z.TOWER_FALL.hurt); });
    B.zombies.forEach(z => {
      if (z.hp <= 0) return;
      if (onTop(z)) { z.l = 0; z.hp = Math.max(1, z.hp - z.maxHp * 0.15); }
      if (z.climb && set.has(z.climb.to - N)) { z.climb = null; z.climbT = 0; z.state = 'idle'; }
    });
    log(B, 'log.towerDown', { by }, 'big');
    fx(B, { kind: 'tower', tw: tw.idx, t: 0 });
    B.fieldT = 0; refreshReach(B);
  }
  // 近戰殭屍貼著「有人的瞭望台」柱子 → 拆柱子；貼著「圍住人的沙包」→ 拆沙包
  function meleeStructure(B, z, mul, dt) {
    const w = B.w;
    if (B.towerLive && B.towerLive.size) {
      const reach = (B.hasWalk ? 0.75 : 1.3) + (z.r || 0.22);
      for (const ti of B.towerLive) {
        const tw = w.towers[ti]; if (tw.down) continue;
        for (const [lx, lz] of tw.legs) {
          const p = Z.cellToWorld(0, lx, lz);
          if (Math.hypot(p.x - z.x, p.z - z.z) > reach) continue;
          z.state = 'smash'; z.face = Math.atan2(p.x - z.x, p.z - z.z);
          tw.hp -= z.barrier * mul * dt; tw.hitT = 0.15;
          if (tw.hp <= 0) collapse(B, tw, zname(z));
          return true;
        }
      }
    }
    if (B.bagCells && B.bagCells.size) {
      const c = cellOf(z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = c.x + dx, zz = c.z + dz; if (!Z.inMap(x, zz)) continue;
        const j = zz * w.W + x; if (!B.bagCells.has(j) || w.k[0][j] !== Z.K.LOW) continue;
        const p = Z.cellToWorld(0, x, zz); if (Math.hypot(p.x - z.x, p.z - z.z) > 0.75 + (z.r || 0.22)) continue;
        if (!w.lowHp[j]) w.lowHp[j] = (Z.SANDBAG_HP || 320) * (B.lv.bar || 1);
        z.state = 'smash'; z.face = Math.atan2(p.x - z.x, p.z - z.z);
        w.lowHp[j] -= z.barrier * mul * dt;
        if (w.lowHp[j] <= 0) { w.k[0][j] = Z.K.GROUND; w.rubble[j] = 2; B.bagCells.delete(j); fx(B, { kind: 'low', x, z: zz, t: 0 }); log(B, 'log.bagBreak', { by: zname(z) }, 'big'); B.fieldT = 0; refreshReach(B); }
        return true;
      }
    }
    return false;
  }
  function explode(B, z) {
    const R = z.blastR;
    fx(B, { kind: 'boom', x: z.x, y: z.l * Z.FLOOR_H, z: z.z, r: R, t: 0 });
    const w = B.w;
    if (z.l === 0) {
      // 門窗：在爆炸範圍內一炸就開
      w.barriers.forEach(b => {
        if (b.hp <= 0) return;
        const hit = b.cells.some(([cx, cz]) => { const p = Z.cellToWorld(0, cx, cz); return Math.hypot(p.x - z.x, p.z - z.z) <= R + 0.5; });
        if (hit) breakBarrier(B, b, zname(z));
      });
      // 牆壁：貼著炸才有用，要炸兩次才破
      const wr = Z.WALL_BLAST_R + 0.15 * (B.wallBonus || 0);
      let cracked = 0, broke = 0;
      w.walls.forEach(([cx, cz]) => {
        const i = cz * Z.W + cx;
        if (w.k[0][i] !== Z.K.WALL) return;
        const p = Z.cellToWorld(0, cx, cz);
        if (Math.hypot(p.x - z.x, p.z - z.z) > wr) return;
        w.wallHit[i]++;
        if (w.wallHit[i] >= Z.WALL_HITS) { w.k[0][i] = Z.K.FLOOR; w.rubble[i] = 1; broke++; fx(B, { kind: 'wall', x: cx, z: cz, broken: true, t: 0 }); }
        else { cracked++; fx(B, { kind: 'wall', x: cx, z: cz, broken: false, t: 0 }); }
      });
      // 矮牆／沙包：一炸就開
      const lr = Math.max(1.5, R * 0.6);
      let lows = 0;
      for (let cz = Math.floor(z.z + w.W / 2 - lr); cz <= z.z + w.W / 2 + lr; cz++) for (let cx = Math.floor(z.x + w.W / 2 - lr); cx <= z.x + w.W / 2 + lr; cx++) {
        if (!Z.inMap(cx, cz) || w.k[0][cz * w.W + cx] !== Z.K.LOW) continue;
        const p = Z.cellToWorld(0, cx, cz);
        if (Math.hypot(p.x - z.x, p.z - z.z) > lr) continue;
        w.k[0][cz * w.W + cx] = Z.K.GROUND; w.rubble[cz * w.W + cx] = 2; lows++;
        fx(B, { kind: 'low', x: cx, z: cz, t: 0 });
      }
      // 瞭望台柱子：爆炸範圍內的柱子扣耐久（一隻爆破屍差不多炸倒一座）
      w.towers.forEach(tw => {
        if (tw.down) return;
        if (tw.legs.some(([cx, cz]) => { const p = Z.cellToWorld(0, cx, cz); return Math.hypot(p.x - z.x, p.z - z.z) <= R + 0.6; })) { tw.hp -= z.blast * 2.2; tw.hitT = 0.3; if (tw.hp <= 0) collapse(B, tw, zname(z)); }
      });
      if (lows) log(B, 'log.lowBreak', { n: lows }, 'big');
      if (broke) log(B, 'log.wallHole', { n: broke }, 'big');
      else if (cracked) log(B, 'log.wallCrack');
      if (broke || lows) { B.fieldT = 0; refreshReach(B); }
    }
    B.humans.forEach(h => { if (dist3(h, z) <= R) hurtHuman(B, h, 70); });
    z.hp = 0; z.dead = 'used';
    B.used[z.type] = (B.used[z.type] || 0) + 1;
  }
  function zombieUpdate(B, z, dt) {
    const w = B.w;
    z.anim += dt;
    // 號令屍王光環
    let mul = 1;
    const king = B.zombies.find(k => k.isKing && k.hp > 0 && k.aura);
    if (king && king !== z && Math.hypot(king.x - z.x, king.z - z.z) <= king.aura) { mul = 1.3; z.hp = Math.min(z.maxHp, z.hp + z.maxHp * 0.02 * dt); } // 號令屍王：全場（aura 999）
    // 肉魁儡：挑釁 5 秒、冷卻 5 秒輪流
    if (z.kTaunt) { z.tauntT += dt; const was = z.taunting; z.taunting = z.tauntT % (z.kTaunt.on + z.kTaunt.cd) < z.kTaunt.on; if (z.taunting && !was) log(B, 'log.taunt', null, 'big'); }
    // 第 9 輪：開始爬高台就一路爬完（以前被旁邊的殭屍擠一下就重來，一大群擠在台子下永遠爬不上去）
    if (z.climb) {
      z.state = 'climb'; z.climbT += dt;
      if (z.climbT >= z.climb.dur) { const t = Z.unIdx(z.climb.to), p = Z.cellToWorld(t.l, t.x, t.z); z.l = t.l; z.x = p.x; z.z = p.z; z.climb = null; z.climbT = 0; z.state = 'move'; }
      return;
    }
    // 1. 咬：同樓層、貼身
    const h = nearestHuman(B, z, z.isKing ? 1.15 : 0.95, true);
    if (h && z.blast) { explode(B, z); return; }
    if (h && (h.biters < 2 || z.isKing)) {
      h.biters++;
      z.state = 'bite'; z.face = Math.atan2(h.x - z.x, h.z - z.z);
      hurtHuman(B, h, z.bite * mul * dt, z.isKing); h.bitT = 0.3; // 畫面上顯示「被咬！」
      if (z.fear && !h.turning) { if (!(h.fearT > 0)) log(B, 'log.fear', { name: h.kind === 'gunner' ? { k: h.nameKey, p: h.nameP } : { k: 'civ.name' } }, 'good'); h.fearT = z.fear; } // UIUX 美術屍：恐懼
      return;
    }
    // 2. 遠程感染（噴吐屍、劇毒屍王）
    if (z.spit) {
      z.cd -= dt;
      let tgt = null, bd = z.range;
      for (const hh of B.humans) {
        if (hh.turning) continue;
        const d = dist3(hh, z);
        if (d < bd && losAB(w, z, hh)) { bd = d; tgt = hh; }
      }
      if (tgt && !(z.isKing && B.kingOrder)) {
        z.state = 'spit'; z.face = Math.atan2(tgt.x - z.x, tgt.z - z.z);
        if (z.cd <= 0) {
          z.cd = z.spitCd;
          B.proj.push({ kind: 'spit', x0: z.x, y0: z.l * Z.FLOOR_H + 1.4, z0: z.z, target: tgt.id, amt: z.spit * mul, t: 0, dur: Math.max(0.35, bd / 13), king: !!z.isKing });
        }
        return;
      }
    }
    // 2.5 拆瞭望台柱子、圍人的沙包（第 9 輪）
    if (z.l === 0 && !z.blast && !(z.isKing && B.kingOrder) && meleeStructure(B, z, mul, dt)) return;
    // 3. 移動（照距離場下坡走）
    let field = B.fields.human;
    if (z.isKing && B.kingOrder) field = B.fields.king;
    else if (z.breaker && B.fields.bar) field = B.fields.bar;
    else if (z.blast && B.fields.door) field = B.fields.door;
    if (!field) { z.state = 'idle'; return; }
    const c = cellOf(z);
    if (!Z.inMap(c.x, c.z)) { z.x *= 0.98; z.z *= 0.98; return; }
    // 走不到任何人類（都躲在矮牆後面）→ 擠到矮牆邊
    if (field === B.fields.human && !isFinite(field[Z.idx(c.l, c.x, c.z)]) && B.fields.near) field = B.fields.near;
    const n = Z.nextStep(w, field, c.l, c.x, c.z);
    if (n < 0) {
      if (z.isKing && B.kingOrder) { B.kingOrder = null; }
      if (z.blast && field === B.fields.door) { bomberApproach(B, z, field, c, dt); return; }
      z.state = 'idle'; return;
    }
    const t = Z.unIdx(n);
    if (t.l !== c.l) { // 爬樓梯；瞭望台這種高台要慢慢爬
      const ia = Z.idx(c.l, c.x, c.z), lk = w.links.find(L => (L[0] === ia && L[1] === n) || (L[1] === ia && L[0] === n));
      if (lk && lk[3] > 0) { // 開始爬：鎖定目標格，站到攀爬點正中間
        const q = Z.cellToWorld(c.l, c.x, c.z);
        z.x = q.x; z.z = q.z; z.climb = { to: n, dur: lk[3] }; z.climbDur = lk[3]; z.climbUp = t.l > c.l; z.climbT = 0; z.state = 'climb';
        return;
      }
      z.climbT = 0;
      const p = Z.cellToWorld(t.l, t.x, t.z);
      z.l = t.l; z.x = p.x; z.z = p.z; return;
    }
    z.climbT = 0;
    const bi = w.bar[t.l][t.z * Z.W + t.x];
    if (bi >= 0 && w.barriers[bi].hp > 0) {
      const b = w.barriers[bi];
      if (z.blast) { explode(B, z); return; }
      z.state = 'smash';
      const p = Z.cellToWorld(t.l, t.x, t.z);
      z.face = Math.atan2(p.x - z.x, p.z - z.z);
      if (z.breaker) { // 破牆者：蓄力一下，門窗直接破
        z.smashT += dt; b.hitT = 0.15;
        if (z.smashT >= z.breaker) { z.smashT = 0; fx(B, { kind: 'smash', x: p.x, z: p.z, t: 0 }); breakBarrier(B, b, zname(z)); }
        return;
      }
      b.hp -= z.barrier * mul * dt;
      b.hitT = 0.15;
      if (b.hp <= 0) breakBarrier(B, b, zname(z));
      return;
    }
    const p = Z.cellToWorld(t.l, t.x, t.z);
    let dx = p.x - z.x, dz = p.z - z.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    z.state = 'move';
    z.face = Math.atan2(dx, dz);
    // 爬破窗（要翻過窗台）比較慢
    const cb = w.bar[0][c.z * Z.W + c.x];
    const sp = z.speed * dt * (c.l === 0 && cb >= 0 && w.barriers[cb].kind === 'window' ? Z.CLIMB : 1);
    tryMove(B, z, dx * sp, dz * sp);
  }
  // 爆破屍到了目標旁邊：再往門／牆貼近一點才引爆（擋住就直接炸）
  function bomberApproach(B, z, field, c, dt) {
    let best = null, bd = Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const x = c.x + dx, zz = c.z + dz;
      if (!Z.inMap(x, zz)) continue;
      const v = field[Z.idx(c.l, x, zz)];
      if (v < bd) { bd = v; best = { x, z: zz }; }
    }
    if (best) {
      const p = Z.cellToWorld(c.l, best.x, best.z), dx = p.x - z.x, dz = p.z - z.z, d = Math.hypot(dx, dz);
      if (d > 0.95) {
        const ox = z.x, oz = z.z, sp = z.speed * dt;
        z.state = 'move'; z.face = Math.atan2(dx, dz);
        tryMove(B, z, dx / d * sp, dz / d * sp);
        if (Math.hypot(z.x - ox, z.z - oz) > sp * 0.3) return;
      }
    }
    explode(B, z);
  }
  // 移動：身體有半徑，不能壓進牆裡（只檢查前進那一側，所以往外走永遠不會卡住）
  function tryMove(B, a, mx, mz) {
    const r = a.r || 0.22, side = r * 0.7;
    const free = (x, zz) => { const c = Z.worldToCell(x, zz); return Z.standable(B.w, a.l, c.x, c.z); };
    if (mx) { const nx = a.x + mx, ex = nx + Math.sign(mx) * r; if (free(nx, a.z) && free(ex, a.z - side) && free(ex, a.z + side)) a.x = nx; }
    if (mz) { const nz = a.z + mz, ez = nz + Math.sign(mz) * r; if (free(a.x, nz) && free(a.x - side, ez) && free(a.x + side, ez)) a.z = nz; }
  }
  // 互相推開，避免全部疊在一起
  function separate(B) {
    const zs = B.zombies.filter(z => z.hp > 0 && !z.climb);   // 正在爬高台的不推
    for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++) {
      const a = zs[i], b = zs[j];
      if (a.l !== b.l) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = 0.55 * ((a.isKing || a.type === 'tank' ? 1.4 : 1) + (b.isKing || b.type === 'tank' ? 1.4 : 1)) / 2;
      if (d < min && d > 1e-4) {
        const push = (min - d) * 0.5, ux = dx / d, uz = dz / d;
        tryMove(B, a, -ux * push, -uz * push); tryMove(B, b, ux * push, uz * push);
      }
    }
  }

  // ---- 人類 ----
  function gunnerUpdate(B, h, dt) {
    const W = Z.WEAPONS[h.weapon];
    h.anim += dt;
    if (h.stunT > 0) { h.stunT -= dt; if (h.stunT <= 0) h.status = ''; return; } // 瞭望台塌下來摔暈
    const feared = h.fearT > 0, reloadT = W.reload * (feared ? Z.FEAR.reload : 1);
    if (h.jam > 0) { h.jam -= dt; if (h.jam <= 0) h.status = ''; return; }
    if (h.reload > 0) { h.reload -= dt; if (h.reload <= 0) { h.mag = W.mag; h.status = ''; } return; }
    h.cd -= dt;
    // 挑釁：肉魁儡（全地圖，命中 -15%）＞ PM 殭屍（6 格內）＞ 射程內最近的殭屍；都要看得到、打得到
    let tgt = null, bd = W.range, acc = W.acc;
    const can = z => { const d = dist3(z, h); return d < W.range && losAB(B.w, h, z) ? d : -1; };
    const king = B.zombies.find(z => z.isKing && z.hp > 0 && z.taunting);
    if (king) { const d = can(king); if (d >= 0) { tgt = king; bd = d; acc *= king.kTaunt.acc; } }
    if (!tgt) for (const z of B.zombies) { if (z.hp <= 0 || !z.taunt || Math.hypot(z.x - h.x, z.z - h.z) > z.taunt) continue; const d = can(z); if (d >= 0 && (!tgt || d < bd)) { tgt = z; bd = d; } }
    if (!tgt) for (const z of B.zombies) {
      if (z.hp <= 0) continue;
      const d = dist3(z, h);
      if (d < bd && losAB(B.w, h, z)) { bd = d; tgt = z; }
    }
    h.taunted = !!(tgt && (tgt.taunting || tgt.taunt));
    if (!tgt) { if (h.mag < W.mag * 0.5) { h.reload = reloadT; h.status = 'reload'; } return; }
    h.face = Math.atan2(tgt.x - h.x, tgt.z - h.z);
    if (h.cd > 0) return;
    h.cd = 1 / W.rate;
    if (Math.random() < W.jam * (feared ? Z.FEAR.jam : 1)) { h.jam = Z.UNJAM; h.status = 'jam'; log(B, 'log.jam', { name: { k: h.nameKey, p: h.nameP } }, 'good'); return; }
    h.mag--;
    if (W.splash) { rocket(B, h, tgt, W, acc * (1 - 0.35 * bd / W.range)); if (h.mag <= 0) { h.reload = reloadT; h.status = 'reload'; } return; }
    for (let p = 0; p < W.pellets; p++) {
      const hit = Math.random() < acc * (1 - 0.35 * bd / W.range) && !(tgt.dodge && Math.random() < tgt.dodge); // 閃子彈
      const ty = tgt.l * Z.FLOOR_H + 1.0;
      if (hit) {
        tgt.hp -= W.dmg * (B.lv.fire || 1); // 關卡火力加成（越後面的守軍越精銳）
        fx(B, { kind: 'shot', x0: h.x, y0: h.l * Z.FLOOR_H + 1.15, z0: h.z, x1: tgt.x + Z.rnd(-0.15, 0.15), y1: ty + Z.rnd(-0.3, 0.3), z1: tgt.z + Z.rnd(-0.15, 0.15), hit: true, t: 0 });
        if (tgt.hp <= 0 && !tgt.dead) {
          tgt.dead = 'killed';
          B.killed[tgt.type] = (B.killed[tgt.type] || 0) + 1;
          if (tgt.isKing) log(B, 'log.kingDown', null, 'bad');
          if (tgt.blast) explode(B, tgt); // 爆破屍被打死也會炸
        }
      } else {
        fx(B, { kind: 'shot', x0: h.x, y0: h.l * Z.FLOOR_H + 1.15, z0: h.z, x1: tgt.x + Z.rnd(-1.5, 1.5), y1: ty + Z.rnd(-0.5, 1), z1: tgt.z + Z.rnd(-1.5, 1.5), hit: false, t: 0 });
      }
    }
    if (h.mag <= 0) { h.reload = reloadT; h.status = 'reload'; }
  }
  // 火箭炮：打在目標附近（沒打中就偏一點），小範圍爆炸
  function rocket(B, h, tgt, W, hitP) {
    const miss = Math.random() >= hitP, ix = tgt.x + (miss ? Z.rnd(-2, 2) : 0), iz = tgt.z + (miss ? Z.rnd(-2, 2) : 0), il = tgt.l;
    fx(B, { kind: 'shot', x0: h.x, y0: h.l * Z.FLOOR_H + 1.3, z0: h.z, x1: ix, y1: il * Z.FLOOR_H + 0.6, z1: iz, hit: true, rocket: true, t: 0 });
    fx(B, { kind: 'boom', x: ix, y: il * Z.FLOOR_H, z: iz, r: W.splash, t: 0, rocket: true });
    let n = 0;
    for (const z of B.zombies) {
      if (z.hp <= 0 || z.l !== il) continue;
      const d = Math.hypot(z.x - ix, z.z - iz); if (d > W.splash) continue;
      z.hp -= W.dmg * Math.sqrt(B.lv.fire || 1) * (1 - 0.5 * d / W.splash); n++; // 火箭只吃火力倍率的平方根，不然後期一發清場
      if (z.hp <= 0 && !z.dead) { z.dead = 'killed'; B.killed[z.type] = (B.killed[z.type] || 0) + 1; if (z.isKing) log(B, 'log.kingDown', null, 'bad'); if (z.blast) explode(B, z); }
    }
    if (n >= 2) log(B, 'log.rocket', { n }, 'bad');
  }
  function civUpdate(B, h, dt) {
    h.anim += dt; h.think -= dt;
    if (h.think <= 0) {
      h.think = 0.4;
      // 往離最近殭屍最遠的鄰格跑
      let threat = null, td = 7;
      for (const z of B.zombies) { if (z.hp <= 0 || z.l !== h.l) continue; const d = Math.hypot(z.x - h.x, z.z - h.z); if (d < td) { td = d; threat = z; } }
      const c = cellOf(h);
      let best = null, bs = -1e9;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const x = c.x + dx, z = c.z + dz;
        if (!Z.standable(B.w, h.l, x, z) || B.w.k[h.l][z * Z.W + x] === Z.K.GROUND) continue; // 不跑出店外
        const p = Z.cellToWorld(h.l, x, z);
        const s = threat ? Math.hypot(p.x - threat.x, p.z - threat.z) : Math.random();
        if (s > bs) { bs = s; best = p; }
      }
      h.panic = !!threat;
      if (best) { h.tx = best.x; h.tz = best.z; }
    }
    const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz);
    if (d > 0.05) { const sp = (h.panic ? 2.4 : 0.8) * dt * (h.fearT > 0 ? Z.FEAR.move : 1); h.face = Math.atan2(dx, dz); tryMove(B, h, dx / d * Math.min(sp, d), dz / d * Math.min(sp, d)); h.moving = true; } else h.moving = false;
  }

  // ---- 防卡住 ----
  // 找離 (wx,wz) 最近、符合條件的一樓格子（j = 一樓格子 index），回傳世界座標
  function nearestCell(B, wx, wz, ok) {
    const w = B.w, W = w.W, c = Z.worldToCell(wx, wz);
    for (let r = 0; r < W; r++) {
      let best = null, bd = Infinity;
      for (let z = c.z - r; z <= c.z + r; z++) for (let x = c.x - r; x <= c.x + r; x++) {
        if (Math.max(Math.abs(x - c.x), Math.abs(z - c.z)) !== r || !Z.inMap(x, z) || !ok(z * W + x)) continue;
        const d = Math.hypot(x - c.x, z - c.z); if (d < bd) { bd = d; best = { x, z }; }
      }
      if (best) return Z.cellToWorld(0, best.x, best.z);
    }
    return null;
  }
  // 殭屍一段時間沒進展（沒移動、沒咬、沒吐、沒拆）→ 先跳到路徑上的下一格；還是卡 → 送回最近的出生點重新出發
  const STUCK_T = 6, CROWD_T = 12;
  function unstick(B, z, dt) {
    const p = z.prog || (z.prog = { x: z.x, z: z.z, l: z.l, t: 0, tries: 0 });
    if (z.state === 'bite' || z.state === 'spit' || z.state === 'smash' || z.state === 'climb' || Math.hypot(z.x - p.x, z.z - p.z) > 0.6 || z.l !== p.l) {
      if (Math.hypot(z.x - p.x, z.z - p.z) > 2 || z.l !== p.l || z.state !== 'move') p.tries = 0;
      p.x = z.x; p.z = z.z; p.l = z.l; p.t = 0; return;
    }
    // 不算卡住：旁邊就有人類（排隊等咬）、或已經站在距離場的最低點（例如擠在矮牆邊等噴吐屍）
    const c0 = cellOf(z);
    const waiting = B.humans.some(h => h.l === z.l && !h.turning && Math.hypot(h.x - z.x, h.z - z.z) < 1.6);
    const atGoal = z.state === 'idle' && Z.inMap(c0.x, c0.z) && [B.fields.human, B.fields.near].some(f => f && f[Z.idx(c0.l, c0.x, c0.z)] < 1.5);
    if (waiting || atGoal) { p.t = 0; return; }
    p.t += dt;
    let crowd = 0; for (const o of B.zombies) if (o !== z && o.hp > 0 && o.l === z.l && Math.abs(o.x - z.x) < 1.2 && Math.abs(o.z - z.z) < 1.2) crowd++;
    if (p.t < (crowd >= 3 ? CROWD_T : STUCK_T)) return;
    const w = B.w, c = cellOf(z);
    let field = B.fields.human;
    if (z.isKing && B.kingOrder) field = B.fields.king; else if (z.blast && B.fields.door) field = B.fields.door;
    const n = field && Z.inMap(c.x, c.z) ? Z.nextStep(w, field, c.l, c.x, c.z) : -1, u = n >= 0 ? Z.unIdx(n) : null;
    if ((p.tries === 0 || crowd >= 3) && u && Z.standable(w, u.l, u.x, u.z)) { // 排隊中只往前擠，不送回出生點
      const q = Z.cellToWorld(u.l, u.x, u.z); z.l = u.l; z.x = q.x; z.z = q.z; // 第一次：直接站到下一格中心
    } else {
      const q = nearestCell(B, z.x, z.z, j => w.spawn[j]); // 第二次：回出生區重新找路
      if (q) { fx(B, { kind: 'turn', x: z.x, y: z.l * Z.FLOOR_H, z: z.z, t: 0 }); z.l = 0; z.x = q.x + Z.rnd(-0.3, 0.3); z.z = q.z + Z.rnd(-0.3, 0.3); }
    }
    p.tries++; p.x = z.x; p.z = z.z; p.l = z.l; p.t = 0; B.unstuck = (B.unstuck || 0) + 1;
  }

  // ---- 每一步 ----
  Bt.step = function (B, dt) {
    if (B.result) return;
    B.t += dt;
    // 出兵（全軍同時）
    if (!B.allOut) { B.allOut = true; log(B, 'log.allOut', { n: B.waves.reduce((a, v) => a + v.count, 0) }, 'big'); }
    B.waves.forEach(v => {
      if (!v.spawned && B.t >= v.delay) { v.spawned = true; spawnAround(B, v.type, v.gx, v.gz, v.count); }
    });
    if (B.kingPlan && !B.kingPlan.spawned && B.t >= B.kingPlan.delay) {
      B.kingPlan.spawned = true;
      const p = Z.cellToWorld(0, B.kingPlan.gx, B.kingPlan.gz);
      B.zombies.push(makeKing(B, B.kingCls, 0, p.x, p.z));
      log(B, 'log.kingOut', { king: { k: `king.${B.kingCls}.name` } }, 'big');
    }
    B.humans.forEach(h => { h.biters = 0; }); // 一個人同時最多被 2 隻咬
    B.fieldT -= dt;
    if (B.fieldT <= 0) { B.fieldT = 0.5; refreshFields(B); }
    B.zombies.forEach(z => { if (z.hp > 0) { zombieUpdate(B, z, dt); unstick(B, z, dt); } });
    separate(B);
    B.humans.forEach(h => {
      if (h.turning) {
        h.turning -= dt;
        if (h.turning <= 0) {
          h.gone = true; B.conv++;
          let p = { l: h.l, x: h.x, z: h.z };
          if (!reachable(B, h)) { const q = nearestCell(B, h.x, h.z, j => isFinite(B.reach[j]) && Z.standable(B.w, 0, j % B.w.W, (j - j % B.w.W) / B.w.W)); if (q) p = { l: 0, x: q.x, z: q.z }; }
          const z = makeZombie(B, Z.INFECTED, p.l, p.x, p.z, true);
          B.zombies.push(z);
          fx(B, { kind: 'turn', x: h.x, y: h.l * Z.FLOOR_H, z: h.z, t: 0 });
        }
        return;
      }
      if (h.bitT > 0) h.bitT -= dt;
      if (h.fearT > 0) h.fearT -= dt;
      if (h.kind === 'gunner') gunnerUpdate(B, h, dt); else civUpdate(B, h, dt);
    });
    B.humans = B.humans.filter(h => !h.gone);
    // 酸液
    B.proj.forEach(p => {
      p.t += dt;
      if (p.t >= p.dur) {
        p.done = true;
        const h = B.humans.find(x => x.id === p.target);
        if (h && !h.turning) { hurtHuman(B, h, p.amt * (h.spitRes || 1), p.king); fx(B, { kind: 'splash', x: h.x, y: h.l * Z.FLOOR_H + 1, z: h.z, t: 0 }); }
      }
    });
    B.proj = B.proj.filter(p => !p.done);
    B.w.barriers.forEach(b => { if (b.hitT > 0) b.hitT -= dt; });
    B.w.towers.forEach(tw => { if (tw.hitT > 0) tw.hitT -= dt; });
    // 勝負
    const alive = B.zombies.filter(z => z.hp > 0).length;
    const pending = B.waves.some(v => !v.spawned) || (B.kingPlan && !B.kingPlan.spawned);
    if (!B.humans.length) finish(B, true);
    else if (!alive && !pending) finish(B, false, 'why.dead');
    else if (B.t >= B.timeLimit) finish(B, false, 'why.time');
  };

  function finish(B, win, why) {
    const survivors = {};
    B.zombies.forEach(z => { if (z.hp > 0 && !z.isKing && !z.converted) survivors[z.type] = (survivors[z.type] || 0) + 1; });
    const convAlive = B.zombies.filter(z => z.hp > 0 && z.converted).length;
    const flesh = B.conv * 15 + (win ? B.lv.reward : 0);
    const kingWent = !!(B.kingPlan && B.kingPlan.spawned);
    B.result = { win, why, ending: !!(win && B.lv.final), hidden: !!B.lv.hidden, conv: B.conv, kingConv: B.kingConv, convAlive, survivors, flesh, time: B.t, kingWent };
    B.result.kingXp = kingWent ? Z.kingXpGain(B.result, B.levelIdx) : 0;
    if (win) log(B, 'log.win', null, 'big'); else log(B, 'log.lose', { why: { k: why } }, 'bad');
  }
  Bt.surrender = B => { if (!B.result) finish(B, false, 'why.retreat'); };
  Bt._collapse = (B, i) => collapse(B, B.w.towers[i], { k: 'zt.tank.name' }); // 測試用
})();
