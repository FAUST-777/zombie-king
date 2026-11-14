// 殭屍王的巢穴（整備畫面的 3D 場景）：王座、7 塊建地上的設施、閒晃的殭屍軍團
(function () {
  const Z = window.Z, R = Z.R;
  const RING = 10.5;                 // 建地離王座多遠
  let plots = {}, anims = [], wanderers = [], selRing = null, t = 0;

  const plotPos = k => {
    const i = Z.LAIR_ORDER.indexOf(k), a = Math.PI / 2 + i * Math.PI * 2 / Z.LAIR_ORDER.length;
    return { x: Math.cos(a) * RING, z: Math.sin(a) * RING };
  };
  R.plotPos = plotPos;

  // ---------------- 各設施模型（等級越高東西越多）----------------
  function zombieProp(type, x, y, z, ry) {
    const o = R.h.makeZombieMesh({ type });
    o.g.position.set(x, y, z); o.g.rotation.y = ry || 0;
    return o;
  }
  const B = {
    treadmill(g, lv, h) {
      const n = Math.min(4, lv);
      for (let i = 0; i < n; i++) {
        const x = -1.5 + i * 1.0 + (4 - n) * 0.5;
        g.add(h.box(0.8, 0.22, 1.8, 0x22252b, x, 0.26, 0));
        g.add(h.box(0.9, 0.12, 0.1, 0x8a9099, x, 0.32, 0.95));
        [-0.38, 0.38].forEach(o => g.add(h.box(0.06, 1.1, 0.06, 0x8a9099, x + o, 0.85, 0.82)));
        g.add(h.box(0.82, 0.08, 0.08, 0xc0c4cc, x, 1.38, 0.82));
        g.add(h.box(0.4, 0.25, 0.08, 0x2b6cff, x, 1.5, 0.84, { mat: { emissive: 0x112266 } }));
        const zb = zombieProp('runner', x, 0.37, 0.1, 0); zb.g.scale.multiplyScalar(0.85); g.add(zb.g);
        const ph = i * 0.7;
        anims.push(dt => { const s = Math.sin(t * 14 + ph) * 0.9; zb.P.legL.rotation.x = s; zb.P.legR.rotation.x = -s; zb.P.armL.rotation.x = -1.2 - s * 0.3; zb.P.armR.rotation.x = -1.2 + s * 0.3; zb.g.position.y = 0.37 + Math.abs(Math.sin(t * 14 + ph)) * 0.06; });
      }
    },
    gym(g, lv, h) {
      g.add(h.box(0.5, 0.45, 1.6, 0x3a2a2a, 0.6, 0.3, 0));
      const lifter = zombieProp('tank', -0.7, 0.1, 0.2, 0); lifter.g.scale.multiplyScalar(0.8); g.add(lifter.g);
      const bar = new THREE.Group();
      bar.add(h.box(2.0, 0.06, 0.06, 0xc0c4cc, 0, 0, 0));
      const plates = 1 + Math.min(lv, 4);
      for (let p = 0; p < plates; p++) [-1, 1].forEach(sd => bar.add(h.box(0.08, 0.5 - p * 0.04, 0.5 - p * 0.04, 0x1a1a1a, sd * (0.75 - p * 0.1), 0, 0)));
      lifter.g.add(bar);
      anims.push(() => { const k = (Math.sin(t * 2.4) + 1) / 2; bar.position.set(0, 1.25 + k * 0.75, 0.15); lifter.P.armL.rotation.x = lifter.P.armR.rotation.x = -1.6 - k * 1.4; });
      if (lv >= 2) { // 啞鈴架
        g.add(h.box(1.4, 0.08, 0.5, 0x555a62, 0.2, 0.75, -1.3));
        for (let d = 0; d < 4; d++) g.add(h.box(0.3, 0.14, 0.14, [0xff5a5a, 0x5ac8ff, 0xffd34d, 0x7dff5a][d], -0.3 + d * 0.33, 0.86, -1.3));
        [-0.4, 0.8].forEach(x => g.add(h.box(0.08, 0.75, 0.4, 0x555a62, x, 0.38, -1.3)));
      }
      if (lv >= 3) g.add(h.box(2.6, 1.8, 0.06, 0x9fd3ff, 0, 1.05, -1.75, { mat: { emissive: 0x223344 } })); // 鏡子牆
      if (lv >= 4) { const bag = h.box(0.4, 1.0, 0.4, 0x8a1c2b, 1.5, 1.2, 1.2); g.add(bag); g.add(h.box(0.04, 0.6, 0.04, 0x333333, 1.5, 2.0, 1.2)); anims.push(() => { bag.rotation.z = Math.sin(t * 3) * 0.2; }); }
    },
    teeth(g, lv, h) {
      const n = Math.min(3, lv);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 1.35;
        g.add(h.box(0.12, 1.3, 0.12, 0x6b4a2a, x - 0.3, 0.75, 0)); g.add(h.box(0.12, 1.3, 0.12, 0x6b4a2a, x + 0.3, 0.75, 0));
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 18), h.mat(0x9a958c)); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 1.15, 0); wheel.castShadow = true;
        g.add(wheel); anims.push(dt => { wheel.rotation.x += dt * 3; });
      }
      // 一排大牙齒
      for (let i = 0; i < 2 + lv; i++) g.add(h.box(0.22, 0.38 + (i % 2) * 0.12, 0.22, 0xf4f0e2, -1.4 + i * 0.4, 0.35, 1.4));
      if (lv >= 2) { const sp = new THREE.Group(); g.add(sp); anims.push(dt => { if (Math.random() < dt * 20) { const s = h.box(0.06, 0.06, 0.06, 0xffd34d, 0, 1.15, 0.2, { noShadow: true }); s.userData.v = new THREE.Vector3(Z.rnd(-1, 1), Z.rnd(1, 2.5), Z.rnd(0.5, 2)); s.userData.life = 0.5; sp.add(s); } sp.children.slice().forEach(s => { s.userData.life -= dt; s.position.addScaledVector(s.userData.v, dt); s.userData.v.y -= 6 * dt; if (s.userData.life <= 0) sp.remove(s); }); }); }
    },
    bombshop(g, lv, h) {
      // 小棚子
      g.add(h.box(2.6, 0.1, 1.6, 0x5a4a3a, 0, 2.0, -0.9)); [-1.2, 1.2].forEach(x => g.add(h.box(0.12, 2.0, 0.12, 0x5a4a3a, x, 1.0, -0.2)));
      g.add(h.box(2.6, 1.9, 0.12, 0x4a3e32, 0, 0.95, -1.65));
      const n = Math.min(8, lv * 2);
      for (let i = 0; i < n; i++) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10), h.mat(0xc0392b)); c.castShadow = true;
        c.position.set(-1.0 + (i % 4) * 0.6, 0.31 + Math.floor(i / 4) * 0.62, -0.9 + (i % 2) * 0.1); g.add(c);
        g.add(h.box(0.5, 0.06, 0.5, 0xffd34d, c.position.x, c.position.y + 0.12, c.position.z, { noShadow: true }));
      }
      const bomb = h.box(0.08, 0.08, 0.08, 0xff2020, 1.3, 0.2, 1.0, { material: new THREE.MeshBasicMaterial({ color: 0xff2020 }) });
      g.add(h.box(0.5, 0.4, 0.5, 0x8a6a3a, 1.3, 0.2, 1.0)); bomb.position.y = 0.46; g.add(bomb);
      anims.push(() => { bomb.visible = Math.sin(t * 8) > 0; });
    },
    acid(g, lv, h) {
      const r = 1.1 + lv * 0.15;
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; g.add(h.box(0.45, 0.35, 0.45, 0x4a4a42, Math.cos(a) * (r + 0.2), 0.17, Math.sin(a) * (r + 0.2))); }
      const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({ color: 0x7dff5a, transparent: true, opacity: 0.85 }));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.2; g.add(pool);
      const bub = [];
      for (let i = 0; i < 4 + lv * 2; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0xc8ff8a })); b.userData = { a: Math.random() * 6.28, d: Math.random() * r * 0.8, ph: Math.random() }; g.add(b); bub.push(b); }
      anims.push(dt => { pool.material.opacity = 0.75 + Math.sin(t * 3) * 0.1; bub.forEach(b => { const u = b.userData; u.ph = (u.ph + dt * 0.7) % 1; b.position.set(Math.cos(u.a) * u.d, 0.2 + u.ph * 0.6, Math.sin(u.a) * u.d); b.scale.setScalar(1 - u.ph); }); });
    },
    hatchery(g, lv, h) {
      g.add(h.box(3.2, 0.08, 3.2, 0x3f5a2a, 0, 0.18, 0, { noShadow: true }));
      const n = Math.min(6, lv + 1);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, egg = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), h.mat(i % 2 ? 0x8a5ab0 : 0x6a9a4a, { emissive: i % 2 ? 0x2a0a40 : 0x14300a }));
        egg.scale.set(1, 1.35, 1); egg.position.set(Math.cos(a) * 1.0, 0.6, Math.sin(a) * 1.0); egg.castShadow = true; g.add(egg);
        const ph = i * 1.3; anims.push(() => { const s = 1 + Math.sin(t * 2 + ph) * 0.06; egg.scale.set(s, 1.35 * s, s); });
      }
    },
    jobcenter(g, lv, h) {
      g.add(h.box(3.0, 2.2, 2.0, 0x8b95a5, 0, 1.1, -0.6));
      g.add(h.box(3.3, 0.18, 2.3, 0x4a5262, 0, 2.28, -0.6));
      g.add(h.box(0.8, 1.4, 0.06, 0x5a3a26, 0, 0.7, 0.42));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: h.textTexture(Z.ln('jobcenter'), { bg: '#1f3f8f', color: '#ffffff', w: 512, h: 128, size: 92 }) }));
      sign.position.set(0, 1.85, 0.42); g.add(sign);
      // 黑板：轉職路線
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), new THREE.MeshBasicMaterial({ map: h.textTexture(Z.t('lair.board'), { bg: '#1d3a2a', color: '#e8ffe0', w: 256, h: 160, size: 52 }) }));
      board.position.set(1.15, 1.0, 0.75); board.rotation.y = -0.3; g.add(board);
      g.add(h.box(0.06, 1.0, 0.06, 0x5a3a26, 1.15, 0.5, 0.78));
      // 排隊等轉職的行屍
      for (let i = 0; i < Math.min(4, lv + 1); i++) { const zb = zombieProp('walker', -0.6 - i * 0.55, 0, 1.0 + i * 0.35, Math.PI * 0.8); zb.g.scale.multiplyScalar(0.85); g.add(zb.g); const ph = i; anims.push(() => { zb.P.head.rotation.z = Math.sin(t * 2 + ph) * 0.2; }); }
    },
    factory(g, lv, h) { // 第 9 輪：血肉工廠（煙囪冒煙、輸送帶送肉塊）
      g.add(h.box(2.6, 1.8, 1.6, 0x6a3a3a, -0.2, 0.9, -0.9)); g.add(h.box(2.8, 0.15, 1.8, 0x3a2222, -0.2, 1.88, -0.9));
      g.add(h.box(0.45, 1.6 + lv * 0.25, 0.45, 0x4a2a2a, 0.75, 2.4 + lv * 0.12, -1.2));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshBasicMaterial({ map: h.textTexture(Z.ln('factory'), { bg: '#5a1020', color: '#ffd0d0', w: 512, h: 128, size: 84 }) }));
      sign.position.set(-0.2, 1.45, -0.09); g.add(sign);
      g.add(h.box(3.4, 0.25, 0.6, 0x22252b, 0, 0.35, 0.9));
      const chunks = [];
      for (let i = 0; i < 2 + lv; i++) { const c = h.box(0.32, 0.22, 0.32, 0xb0303a, 0, 0.6, 0.9, { noShadow: true }); g.add(c); chunks.push(c); }
      const smoke = [];
      for (let i = 0; i < 4; i++) { const sm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0x8a6a6a, transparent: true, opacity: 0.5 })); g.add(sm); smoke.push(sm); }
      const top = 3.2 + lv * 0.25;
      anims.push(() => {
        chunks.forEach((c, i) => { const k = ((t * 0.35 + i / chunks.length) % 1); c.position.x = -1.6 + k * 3.2; });
        smoke.forEach((sm, i) => { const k = ((t * 0.4 + i / 4) % 1); sm.position.set(0.75 + k * 0.4, top + k * 2, -1.2); sm.scale.setScalar(0.6 + k * 1.2); sm.material.opacity = 0.5 * (1 - k); });
      });
    },
  };
  // 空地：圍起來的工地
  function emptyPlot(g, h) {
    [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]].forEach(([x, z]) => g.add(h.box(0.12, 0.8, 0.12, 0x8a6a3a, x, 0.4, z)));
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, tape = h.box(3.4, 0.08, 0.04, i % 2 ? 0xffd34d : 0x222222, 0, 0.62, 0);
      tape.position.set(Math.sin(a) * 1.7, 0.62, Math.cos(a) * 1.7); tape.rotation.y = a; g.add(tape);
    }
    g.add(h.box(0.5, 0.3, 0.5, 0x6a5a4a, -0.6, 0.15, 0.4)); g.add(h.box(0.35, 0.25, 0.35, 0x6a5a4a, 0.5, 0.12, -0.3));
  }

  // ---------------- 建構整個巢穴 ----------------
  R.buildLair = function (S, sel) {
    const h = R.h;
    R.prepWorld(); R.clearUnits(); R.resetEnv();
    const g0 = h.worldG;
    plots = {}; anims = []; wanderers = []; selRing = null;
    let seed = 7; const sr = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); }; // 岩壁每次長一樣
    // 地面：洞穴
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), h.mat(0x221d18)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; g0.add(ground);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 48), h.mat(0x352c24)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g0.add(floor);
    // 岩壁
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2 + sr(-0.03, 0.03), r = sr(19, 22), hh = sr(3, 9);
      const rock = h.box(sr(2.5, 4.5), hh, sr(2, 4), i % 3 ? 0x2c2620 : 0x3a3129, Math.cos(a) * r, hh / 2 - 0.3, Math.sin(a) * r);
      rock.rotation.y = sr(0, 3); g0.add(rock);
    }
    // 散落的骨頭
    for (let i = 0; i < 40; i++) { const a = sr(0, 6.28), r = sr(4, 17), b = h.box(sr(0.3, 0.6), 0.08, 0.1, 0xe8e2d0, Math.cos(a) * r, 0.05, Math.sin(a) * r, { noShadow: true }); b.rotation.y = sr(0, 3); g0.add(b); }
    // 火把
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI * 2, x = Math.cos(a) * 16, z = Math.sin(a) * 16;
      g0.add(h.box(0.15, 2.2, 0.15, 0x4a3a2a, x, 1.1, z));
      const fl = h.box(0.32, 0.45, 0.32, 0xff8a2a, x, 2.4, z, { material: new THREE.MeshBasicMaterial({ color: 0xff9a3a }), noShadow: true });
      g0.add(fl); const ph = i; anims.push(() => { const s = 1 + Math.sin(t * 9 + ph * 2) * 0.15; fl.scale.set(0.32 * s, 0.45 * (2 - s), 0.32 * s); });
    }
    const glow = new THREE.PointLight(0xb070ff, 30, 16, 1.6); glow.position.set(0, 4, 0); g0.add(glow);
    // 王座
    g0.add(h.box(5, 0.4, 5, 0x3a3129, 0, 0.2, 0)); g0.add(h.box(3.6, 0.4, 3.6, 0x4a3e32, 0, 0.6, 0)); g0.add(h.box(2.4, 0.4, 2.4, 0x5a2a6a, 0, 1.0, 0));
    g0.add(h.box(1.6, 2.6, 0.3, 0x3a1a4a, 0, 2.4, -0.9)); g0.add(h.box(1.6, 0.5, 1.2, 0x3a1a4a, 0, 1.45, -0.2));
    [[-0.9, 0], [0.9, 0]].forEach(([x]) => { g0.add(h.box(0.25, 0.9, 1.2, 0x3a1a4a, x, 1.65, -0.2)); g0.add(h.box(0.3, 0.3, 0.3, 0xe8e2d0, x, 2.25, 0.3)); });
    for (let i = 0; i < 5; i++) g0.add(h.box(0.28, 0.28, 0.28, 0xe8e2d0, -0.6 + i * 0.3, 3.8 + (i % 2) * 0.12, -0.9));
    const king = h.makeZombieMesh({ isKing: true, king: S.king });
    king.g.position.set(0, 1.25, 0); king.g.rotation.y = 0; king.P.legL.rotation.x = king.P.legR.rotation.x = -1.4; king.P.armL.rotation.x = king.P.armR.rotation.x = -0.4;
    g0.add(king.g);
    anims.push(() => { king.P.head.rotation.z = Math.sin(t * 1.3) * 0.12; king.P.armR.rotation.x = -0.4 + Math.sin(t * 0.8) * 0.15; });
    // 建地
    Z.LAIR_ORDER.forEach(k => {
      const p = plotPos(k), lv = S.lair[k] || 0, g = new THREE.Group(), L = Z.LAIR[k];
      g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.x, -p.z);
      g.add(h.box(4.4, 0.14, 4.4, lv ? 0x4a4238 : 0x3a332b, 0, 0.07, 0, { noShadow: true }));
      if (lv) B[k](g, lv, h); else emptyPlot(g, h);
      const lb = h.label(lv ? `${Z.ln(k)} Lv${lv}` : Z.t('lair.plot', { name: Z.ln(k) }), lv >= L.max ? '#ffd34d' : lv ? '#e6ffd0' : '#9aa0aa', 0.95);
      lb.position.set(0, 3.6, 0); g.add(lb);
      g0.add(g); plots[k] = { g, p };
    });
    selRing = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.25, 40), new THREE.MeshBasicMaterial({ color: 0xb6f24a, transparent: true, side: THREE.DoubleSide }));
    selRing.rotation.x = -Math.PI / 2; selRing.position.y = 0.16; selRing.visible = false; g0.add(selRing);
    R.lairSelect(sel);
    // 閒晃的殭屍（依軍團比例，最多 32 隻）
    const total = Z.ZORDER.reduce((s, k) => s + (S.army[k] || 0), 0), cap = Math.min(32, total);
    Z.ZORDER.forEach(k => {
      const n = total ? Math.round((S.army[k] || 0) / total * cap) : 0;
      for (let i = 0; i < n; i++) {
        const o = h.makeZombieMesh({ type: k }), q = freeSpot();
        o.g.position.set(q.x, 0, q.z); h.unitG.add(o.g);
        wanderers.push({ o, x: q.x, z: q.z, tx: q.x, tz: q.z, wait: Z.rnd(0, 3), sp: Z.ZTYPES[k].speed * Z.rnd(0.3, 0.45), ph: Z.rnd(0, 6) });
      }
    });
  };
  function okSpot(x, z) {
    const r = Math.hypot(x, z);
    if (r < 4 || r > 16.5) return false;
    return Z.LAIR_ORDER.every(k => { const p = plotPos(k); return Math.hypot(p.x - x, p.z - z) > 3.4; });
  }
  function freeSpot() { for (let i = 0; i < 60; i++) { const a = Z.rnd(0, 6.28), r = Z.rnd(4.5, 16), x = Math.cos(a) * r, z = Math.sin(a) * r; if (okSpot(x, z)) return { x, z }; } return { x: 0, z: 6 }; }
  R.lairSelect = function (k) {
    if (!selRing) return;
    selRing.visible = !!(k && plots[k]);
    if (selRing.visible) selRing.position.set(plots[k].p.x, 0.16, plots[k].p.z);
  };
  // 點地面 → 哪一塊建地
  R.pickLair = function (pt) {
    let best = null, bd = 2.9;
    Z.LAIR_ORDER.forEach(k => { const p = plotPos(k), d = Math.hypot(p.x - pt.x, p.z - pt.z); if (d < bd) { bd = d; best = k; } });
    return best;
  };
  R.lairFrame = function (dt) {
    t += dt;
    anims.forEach(f => f(dt));
    if (selRing && selRing.visible) selRing.material.opacity = 0.6 + Math.sin(t * 4) * 0.3;
    wanderers.forEach(w => {
      const P = w.o.P;
      if (w.wait > 0) {
        w.wait -= dt; P.legL.rotation.x = P.legR.rotation.x = 0;
        if (w.wait <= 0) { // 找下一個點，路線不能穿過建地
          for (let i = 0; i < 12; i++) {
            const a = Z.rnd(0, 6.28), r = Z.rnd(1.5, 5), tx = w.x + Math.cos(a) * r, tz = w.z + Math.sin(a) * r;
            let ok = true; for (let s = 1; s <= 5; s++) if (!okSpot(w.x + (tx - w.x) * s / 5, w.z + (tz - w.z) * s / 5)) { ok = false; break; }
            if (ok) { w.tx = tx; w.tz = tz; break; }
          }
        }
      } else {
        const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
        if (d < 0.05) w.wait = Z.rnd(1, 4);
        else { const s = Math.min(d, w.sp * dt); w.x += dx / d * s; w.z += dz / d * s; w.o.g.rotation.y = Math.atan2(dx, dz); }
        const sw = Math.sin(t * 5 + w.ph) * 0.5; P.legL.rotation.x = sw; P.legR.rotation.x = -sw;
      }
      P.head.rotation.z = Math.sin(t * 2 + w.ph) * 0.15;
      w.o.g.position.set(w.x, 0, w.z);
    });
  };
})();
