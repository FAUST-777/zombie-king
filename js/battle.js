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
    };
  }
  function makeKing(B, cls, l, x, z) {
    const s = Z.kingStats(cls, B.mods, B.kingLv);
    return { id: uid++, type: 'king', king: cls, isKing: true, l, x, z, hp: s.hp, maxHp: s.hp, speed: s.speed, bite: s.bite, barrier: s.barrier, range: s.range, spit: s.spit, spitCd: s.spitCd, aura: s.aura, breaker: s.breaker, smashT: 0, cd: 0, face: 0, anim: 0, state: 'move', r: 0.3 };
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
      waves: plan.waves.map((v, i) => Object.assign({ spawned: false, n: i + 1 }, v)).filter(v => v.count > 0 && v.gx != null),
      kingPlan: plan.king && plan.king.on && plan.king.gx != null ? Object.assign({ spawned: false }, plan.king) : null,
      kingCls: save.king, kingLv: save.kingLv || 1, kingConv: 0, conv: 0, killed: {}, used: {}, fields: {}, fieldT: 0, result: null, kingOrder: null,
    };
    lv.gunners.forEach(([wp, post], n) => {
      const [l, x, z] = Z.POSTS[post], p = Z.cellToWorld(l, x, z), W = Z.WEAPONS[wp];
      B.humans.push({ r: 0.22, id: uid++, kind: 'gunner', nameP: { w: { k: `wp.${wp}.name` }, n: n + 1 }, weapon: wp, l, x: p.x, z: p.z, resist: Z.HUMAN_RESIST.gunner * (lv.armor || 1), maxResist: Z.HUMAN_RESIST.gunner * (lv.armor || 1), mag: W.mag, cd: Z.rnd(0, 0.6), reload: 0, jam: 0, face: 0, anim: 0 });
    });
    const used = new Set(Object.values(Z.POSTS).map(p => p.join(',')));
    const free = [];
    for (let z = Z.BLD.z0 + 1; z < Z.BLD.z1; z++) for (let x = Z.BLD.x0 + 1; x < Z.BLD.x1; x++) if (Z.standable(w, 0, x, z) && !used.has(`0,${x},${z}`)) free.push([x, z]);
    for (let i = 0; i < lv.civ; i++) {
      const [x, z] = free.splice(Math.floor(Math.random() * free.length), 1)[0], p = Z.cellToWorld(0, x, z);
      B.humans.push({ r: 0.22, id: uid++, kind: 'civ', l: 0, x: p.x, z: p.z, resist: Z.HUMAN_RESIST.civ, maxResist: Z.HUMAN_RESIST.civ, face: Z.rnd(0, 6), anim: 0, think: 0, tx: p.x, tz: p.z });
    }
    B.totalHumans = B.humans.length;
    log(B, 'log.start', { lv: { k: `lv.${levelIdx}.name` } }, 'big');
    return B;
  };

  // ---- 距離場 ----
  function cellOf(a) { const c = Z.worldToCell(a.x, a.z); return { l: a.l, x: c.x, z: c.z }; }
  function refreshFields(B) {
    const w = B.w, alive = B.humans.filter(h => !h.turning);
    B.fields.human = Z.field(w, alive.map(h => { const c = cellOf(h); return Z.idx(c.l, c.x, c.z); }));
    // 爆破屍目標：門（最好炸）＞窗＞炸過一次的牆（補第二炸）＞完好的牆（要兩隻）
    // 門窗都破了就不炸牆，直接衝去人群自爆
    const src = [];
    w.barriers.forEach(b => { if (b.hp > 0) b.cells.forEach(([x, z]) => src.push([Z.idx(0, x, z), b.kind === 'door' ? 0 : 3])); });
    if (src.length) w.walls.forEach(([x, z]) => { if (w.k[0][z * Z.W + x] === Z.K.WALL) src.push([Z.idx(0, x, z), w.wallHit[z * Z.W + x] ? 0 : 9]); });
    B.fields.door = src.length ? Z.field(w, src) : null;
    // 破牆者：一樣往人類走，但完好的門窗對牠來說很便宜（打一下就破），會直接破門抄近路
    B.fields.bar = B.kingCls === 'breaker' ? Z.field(w, alive.map(h => { const c = cellOf(h); return Z.idx(c.l, c.x, c.z); }), { cheapBar: true }) : null;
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
  const losAB = (w, a, b) => Z.los(w, Math.max(a.l, b.l), a.x, a.z, b.x, b.z);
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
    if (h.kind === 'gunner') log(B, 'log.gunTurn', { name: { k: 'gun.name', p: h.nameP } }, 'conv'); else log(B, 'log.civTurn', null, 'conv');
  }
  function hurtHuman(B, h, amount, byKing) {
    if (h.turning) return;
    h.resist -= amount;
    if (h.resist <= 0) turnHuman(B, h, byKing);
  }
  function breakBarrier(B, b, by) {
    b.hp = 0;
    log(B, 'log.barBreak', { bar: { k: `bar.${b.id}` }, by }, 'big');
    fx(B, { kind: 'break', bar: b.idx, t: 0 });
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
        if (hit) breakBarrier(B, b, { k: 'zt.bomber.name' });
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
      if (broke) { log(B, 'log.wallHole', { n: broke }, 'big'); B.fieldT = 0; }
      else if (cracked) log(B, 'log.wallCrack');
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
    if (king && king !== z && Math.hypot(king.x - z.x, king.z - z.z) <= king.aura) { mul = 1.3; z.hp = Math.min(z.maxHp, z.hp + z.maxHp * 0.02 * dt); }
    // 1. 咬：同樓層、貼身
    const h = nearestHuman(B, z, z.isKing ? 1.15 : 0.95, true);
    if (h && z.type === 'bomber') { explode(B, z); return; }
    if (h && (h.biters < 2 || z.isKing)) {
      h.biters++;
      z.state = 'bite'; z.face = Math.atan2(h.x - z.x, h.z - z.z);
      hurtHuman(B, h, z.bite * mul * dt, z.isKing);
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
    // 3. 移動（照距離場下坡走）
    let field = B.fields.human;
    if (z.isKing && B.kingOrder) field = B.fields.king;
    else if (z.breaker && B.fields.bar) field = B.fields.bar;
    else if (z.type === 'bomber' && B.fields.door) field = B.fields.door;
    if (!field) { z.state = 'idle'; return; }
    const c = cellOf(z);
    if (!Z.inMap(c.x, c.z)) { z.x *= 0.98; z.z *= 0.98; return; }
    const n = Z.nextStep(w, field, c.l, c.x, c.z);
    if (n < 0) {
      if (z.isKing && B.kingOrder) { B.kingOrder = null; }
      if (z.type === 'bomber' && field === B.fields.door) { bomberApproach(B, z, field, c, dt); return; }
      z.state = 'idle'; return;
    }
    const t = Z.unIdx(n);
    if (t.l !== c.l) { // 爬樓梯
      const p = Z.cellToWorld(t.l, t.x, t.z);
      z.l = t.l; z.x = p.x; z.z = p.z; return;
    }
    const bi = w.bar[t.l][t.z * Z.W + t.x];
    if (bi >= 0 && w.barriers[bi].hp > 0) {
      const b = w.barriers[bi];
      if (z.type === 'bomber') { explode(B, z); return; }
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
    const zs = B.zombies.filter(z => z.hp > 0);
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
    if (h.jam > 0) { h.jam -= dt; if (h.jam <= 0) h.status = ''; return; }
    if (h.reload > 0) { h.reload -= dt; if (h.reload <= 0) { h.mag = W.mag; h.status = ''; } return; }
    h.cd -= dt;
    // 找射程內、看得到的最近殭屍
    let tgt = null, bd = W.range;
    for (const z of B.zombies) {
      if (z.hp <= 0) continue;
      const d = dist3(z, h);
      if (d < bd && losAB(B.w, h, z)) { bd = d; tgt = z; }
    }
    if (!tgt) { if (h.mag < W.mag * 0.5) { h.reload = W.reload; h.status = 'reload'; } return; }
    h.face = Math.atan2(tgt.x - h.x, tgt.z - h.z);
    if (h.cd > 0) return;
    h.cd = 1 / W.rate;
    if (Math.random() < W.jam) { h.jam = Z.UNJAM; h.status = 'jam'; log(B, 'log.jam', { name: { k: 'gun.name', p: h.nameP } }, 'good'); return; }
    h.mag--;
    for (let p = 0; p < W.pellets; p++) {
      const hit = Math.random() < W.acc * (1 - 0.35 * bd / W.range);
      const ty = tgt.l * Z.FLOOR_H + 1.0;
      if (hit) {
        tgt.hp -= W.dmg;
        fx(B, { kind: 'shot', x0: h.x, y0: h.l * Z.FLOOR_H + 1.15, z0: h.z, x1: tgt.x + Z.rnd(-0.15, 0.15), y1: ty + Z.rnd(-0.3, 0.3), z1: tgt.z + Z.rnd(-0.15, 0.15), hit: true, t: 0 });
        if (tgt.hp <= 0 && !tgt.dead) {
          tgt.dead = 'killed';
          B.killed[tgt.type] = (B.killed[tgt.type] || 0) + 1;
          if (tgt.isKing) log(B, 'log.kingDown', null, 'bad');
          if (tgt.type === 'bomber') explode(B, tgt); // 爆破屍被打死也會炸
        }
      } else {
        fx(B, { kind: 'shot', x0: h.x, y0: h.l * Z.FLOOR_H + 1.15, z0: h.z, x1: tgt.x + Z.rnd(-1.5, 1.5), y1: ty + Z.rnd(-0.5, 1), z1: tgt.z + Z.rnd(-1.5, 1.5), hit: false, t: 0 });
      }
    }
    if (h.mag <= 0) { h.reload = W.reload; h.status = 'reload'; }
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
    if (d > 0.05) { const sp = (h.panic ? 2.4 : 0.8) * dt; h.face = Math.atan2(dx, dz); tryMove(B, h, dx / d * Math.min(sp, d), dz / d * Math.min(sp, d)); h.moving = true; } else h.moving = false;
  }

  // ---- 每一步 ----
  Bt.step = function (B, dt) {
    if (B.result) return;
    B.t += dt;
    // 出兵
    B.waves.forEach(v => {
      if (!v.spawned && B.t >= v.delay) { v.spawned = true; spawnAround(B, v.type, v.gx, v.gz, v.count); log(B, 'log.wave', { n: v.n, type: { k: `zt.${v.type}.name` }, c: v.count }); }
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
    B.zombies.forEach(z => { if (z.hp > 0) zombieUpdate(B, z, dt); });
    separate(B);
    B.humans.forEach(h => {
      if (h.turning) {
        h.turning -= dt;
        if (h.turning <= 0) {
          h.gone = true; B.conv++;
          const z = makeZombie(B, Z.INFECTED, h.l, h.x, h.z, true);
          B.zombies.push(z);
          fx(B, { kind: 'turn', x: h.x, y: h.l * Z.FLOOR_H, z: h.z, t: 0 });
        }
        return;
      }
      if (h.kind === 'gunner') gunnerUpdate(B, h, dt); else civUpdate(B, h, dt);
    });
    B.humans = B.humans.filter(h => !h.gone);
    // 酸液
    B.proj.forEach(p => {
      p.t += dt;
      if (p.t >= p.dur) {
        p.done = true;
        const h = B.humans.find(x => x.id === p.target);
        if (h && !h.turning) { hurtHuman(B, h, p.amt, p.king); fx(B, { kind: 'splash', x: h.x, y: h.l * Z.FLOOR_H + 1, z: h.z, t: 0 }); }
      }
    });
    B.proj = B.proj.filter(p => !p.done);
    B.w.barriers.forEach(b => { if (b.hitT > 0) b.hitT -= dt; });
    // 勝負
    const alive = B.zombies.filter(z => z.hp > 0).length;
    const pending = B.waves.some(v => !v.spawned) || (B.kingPlan && !B.kingPlan.spawned);
    if (!B.humans.length) finish(B, true);
    else if (!alive && !pending) finish(B, false, 'why.dead');
    else if (B.t >= Z.TIME_LIMIT) finish(B, false, 'why.time');
  };

  function finish(B, win, why) {
    const survivors = {};
    B.zombies.forEach(z => { if (z.hp > 0 && !z.isKing && !z.converted) survivors[z.type] = (survivors[z.type] || 0) + 1; });
    const convAlive = B.zombies.filter(z => z.hp > 0 && z.converted).length;
    const flesh = B.conv * 15 + (win ? B.lv.reward : 0);
    const kingWent = !!(B.kingPlan && B.kingPlan.spawned);
    B.result = { win, why, conv: B.conv, kingConv: B.kingConv, convAlive, survivors, flesh, time: B.t, kingWent };
    B.result.kingXp = kingWent ? Z.kingXpGain(B.result, B.levelIdx) : 0;
    if (win) log(B, 'log.win', null, 'big'); else log(B, 'log.lose', { why: { k: why } }, 'bad');
  }
  Bt.surrender = B => { if (!B.result) finish(B, false, 'why.retreat'); };
})();
