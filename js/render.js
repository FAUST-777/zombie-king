// 3D 畫面（three.js r159）：場景、便利商店、低多邊形角色、特效、鏡頭控制
(function () {
  const Z = window.Z;
  const R = Z.R = {};
  let renderer, scene, camera, ray, groundPlane;
  let worldG, unitG, fxG, markG;
  const cam = { yaw: 0.65, pitch: 0.95, dist: 34, tx: 0, tz: 1.5 };
  R.cam = cam;
  const meshes = new Map();      // 角色 id → { g, parts, bar, ... }
  let barMeshes = [];            // 門窗 index → { panel, bar }
  let wallMeshes = new Map();    // 外牆格 index → { parts, state }
  const effects = [];            // 自己管理的短暫特效
  let onClick = null, onHover = null, onDrop = null;

  // ---------------- 材質與小工具 ----------------
  const matCache = {};
  function mat(color, opt) {
    const key = color + JSON.stringify(opt || {});
    if (!matCache[key]) matCache[key] = new THREE.MeshLambertMaterial(Object.assign({ color }, opt || {}));
    return matCache[key];
  }
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  function box(w, h, d, color, x, y, z, opt) {
    const m = new THREE.Mesh(boxGeo, opt && opt.material ? opt.material : mat(color, opt && opt.mat));
    m.scale.set(w, h, d); m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = !(opt && opt.noShadow); m.receiveShadow = true;
    return m;
  }
  function textTexture(text, o) {
    o = o || {};
    const c = document.createElement('canvas'); c.width = o.w || 512; c.height = o.h || 96;
    const x = c.getContext('2d');
    if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, c.width, c.height); }
    let size = o.size || 56;
    const font = () => `bold ${size}px "PingFang TC","PingFang SC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
    x.font = font();
    while (size > 14 && x.measureText(text).width > c.width - 24) { size -= 2; x.font = font(); } // 字太長就縮小，不要被切掉
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (o.stroke) { x.lineWidth = 8; x.strokeStyle = o.stroke; x.strokeText(text, c.width / 2, c.height / 2 + 2); }
    x.fillStyle = o.color || '#fff'; x.fillText(text, c.width / 2, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  function label(text, color, scale) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(text, { color, stroke: '#111', w: 512, h: 96, size: 52 }), depthTest: false, transparent: true }));
    s.scale.set(4 * (scale || 1), 0.75 * (scale || 1), 1); s.renderOrder = 10;
    return s;
  }
  // 血條：兩個 sprite，填色那條用 center 對齊左邊
  function makeBar(color, w) {
    const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x111111, depthTest: false, transparent: true, opacity: 0.75 }));
    const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false }));
    bg.scale.set(w, 0.12, 1); fg.scale.set(w, 0.08, 1); bg.renderOrder = 8; fg.renderOrder = 9;
    return { bg, fg, w, set(v, y) { v = Math.max(0.001, Math.min(1, v)); fg.scale.x = this.w * v; fg.center.set(0.5 / v, 0.5); bg.position.y = fg.position.y = y; } };
  }
  let statusTex = {};
  R.resetText = () => { statusTex = {}; }; // 換語言時重做文字貼圖
  function statusSprite() {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true })); s.scale.set(1.6, 0.4, 1); s.renderOrder = 11; s.visible = false; return s;
  }
  function getStatusTex(k) {
    if (!statusTex[k]) statusTex[k] = textTexture(Z.t('st.' + k), { color: k === 'jam' ? '#ff5050' : k === 'turn' ? '#7dff7d' : '#ffd34d', stroke: '#000', w: 256, h: 64, size: 44 });
    return statusTex[k];
  }

  // ---------------- 初始化與鏡頭 ----------------
  R.init = function (container, handlers) {
    onClick = handlers.click; onHover = handlers.hover; onDrop = handlers.drop;
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b1f27);
    scene.fog = new THREE.Fog(0x1b1f27, 55, 110);
    camera = new THREE.PerspectiveCamera(45, 1, 0.5, 300);
    scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x3a3226, 1.1));
    const sun = new THREE.DirectionalLight(0xffe2b8, 1.6);
    sun.position.set(-18, 30, 14); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
    scene.add(sun);
    worldG = new THREE.Group(); unitG = new THREE.Group(); fxG = new THREE.Group(); markG = new THREE.Group();
    scene.add(worldG, unitG, fxG, markG);
    ray = new THREE.Raycaster(); groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    bindControls(renderer.domElement);
    R.resize();
  };
  R.resize = function () {
    if (!renderer) return;
    const el = renderer.domElement.parentElement, w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  };
  function updateCamera() {
    const cp = Math.cos(cam.pitch);
    camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist);
    camera.lookAt(cam.tx, 0.5, cam.tz);
  }
  function groundAt(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1), camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(groundPlane, p) ? p : null;
  }
  // 拖曳旋轉、右鍵／Shift 平移、滾輪縮放；手機單指旋轉、雙指縮放平移；沒拖動就算點擊
  function bindControls(el) {
    const pts = new Map();
    let start = null, moved = 0, pinch = 0, mid = null, drag = null;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        start = { x: e.clientX, y: e.clientY, btn: e.button, shift: e.shiftKey }; moved = 0;
        if (R.dragOn && e.button === 0 && !e.shiftKey) { const id = pickMarker(e.clientX, e.clientY); if (id != null) { drag = { id, cell: null }; el.style.cursor = 'grabbing'; } }
      }
      if (pts.size === 2) { if (drag) { if (onDrop) onDrop(drag.id, null); drag = null; } const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; moved = 99; }
    });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId);
      if (!p) {
        if (onHover) onHover(groundAt(e.clientX, e.clientY));
        if (R.dragOn) el.style.cursor = pickMarker(e.clientX, e.clientY) != null ? 'grab' : '';
        return;
      }
      if (drag) { p.x = e.clientX; p.y = e.clientY; drag.cell = dragMarker(drag.id, groundAt(e.clientX, e.clientY)); drag.moved = true; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinch) cam.dist = Math.max(12, Math.min(70, cam.dist * pinch / d));
        pan(m.x - mid.x, m.y - mid.y); pinch = d; mid = m; return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (start && (start.btn === 2 || start.shift)) pan(dx, dy);
      else { cam.yaw -= dx * 0.006; cam.pitch = Math.max(0.35, Math.min(1.42, cam.pitch + dy * 0.005)); }
    });
    const up = e => {
      if (drag && pts.has(e.pointerId)) {
        pts.delete(e.pointerId); el.style.cursor = '';
        const d = drag; drag = null; start = null;
        if (onDrop) onDrop(d.id, d.moved ? d.cell : 'tap');
        return;
      }
      if (pts.has(e.pointerId)) { pts.delete(e.pointerId); if (!pts.size && start && moved < 6 && onClick) { const g = groundAt(e.clientX, e.clientY); if (g) onClick(g, start.btn); } }
      if (!pts.size) { start = null; pinch = 0; }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(12, Math.min(70, cam.dist * (1 + e.deltaY * 0.001))); }, { passive: false });
  }
  function pan(dx, dy) {
    const k = cam.dist * 0.0018, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    cam.tx -= (c * dx + s * dy) * k; cam.tz -= (-s * dx + c * dy) * k;
    cam.tx = Math.max(-20, Math.min(20, cam.tx)); cam.tz = Math.max(-20, Math.min(20, cam.tz));
  }

  // ---------------- 地圖與便利商店 ----------------
  const cw = (l, x, z) => Z.cellToWorld(l, x, z);
  let winCells = [];
  R.buildLevel = function (w, opt) {
    opt = opt || {};
    worldG.clear(); barMeshes = []; wallMeshes = new Map();
    const W = Z.W, FH = Z.FLOOR_H;
    // 地面：外圍草地、停車場、人行道
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), mat(0x34402f)); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02; grass.receiveShadow = true; worldG.add(grass);
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(W, W), mat(0x474a52)); lot.rotation.x = -Math.PI / 2; lot.receiveShadow = true; worldG.add(lot);
    for (let i = -14; i <= 14; i += 3) { worldG.add(box(0.12, 0.02, 2.4, 0xd8d8d0, i, 0.01, 9.5, { noShadow: true })); worldG.add(box(0.12, 0.02, 2.4, 0xd8d8d0, i, 0.01, -9.5, { noShadow: true })); }
    const B = Z.BLD, c0 = cw(0, B.x0, B.z0), c1 = cw(0, B.x1, B.z1);
    worldG.add(box(c1.x - c0.x + 4, 0.06, c1.z - c0.z + 4, 0x8c8a84, (c0.x + c1.x) / 2, 0.03, (c0.z + c1.z) / 2, { noShadow: true }));
    // 出生禁止區（部署時顯示）
    if (opt.deploy) {
      const lx0 = cw(0, B.x0 - 3, 0).x - 0.5, lx1 = cw(0, B.x1 + 3, 0).x + 0.5, lz0 = cw(0, 0, B.z0 - 3).z - 0.5, lz1 = cw(0, 0, B.z1 + 3).z + 0.5;
      const g = new THREE.BufferGeometry().setFromPoints([[lx0, lz0], [lx1, lz0], [lx1, lz1], [lx0, lz1], [lx0, lz0]].map(([x, z]) => new THREE.Vector3(x, 0.08, z)));
      worldG.add(new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xff5050, dashSize: 0.6, gapSize: 0.4 })).computeLineDistances());
      const ok = new THREE.Mesh(new THREE.PlaneGeometry(W - 2, W - 2), new THREE.MeshBasicMaterial({ color: 0x5aff7a, transparent: true, opacity: 0.06 }));
      ok.rotation.x = -Math.PI / 2; ok.position.y = 0.04; worldG.add(ok);
    }
    // 一樓
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const v = w.k[0][z * W + x], p = cw(0, x, z);
      if (v === Z.K.FLOOR) worldG.add(box(1, 0.04, 1, (x + z) % 2 ? 0xe9e4d6 : 0xdcd6c6, p.x, 0.05, p.z, { noShadow: true }));
      else if (v === Z.K.WALL) {
        const a = box(1, 3, 1, 0xf1ece2, p.x, 1.5, p.z), b = box(1.02, 0.22, 1.02, (x + z) % 2 ? 0x2fa86a : 0xf08a24, p.x, 2.35, p.z);
        worldG.add(a, b); wallMeshes.set(z * W + x, { parts: [a, b], state: 0, p });
      }
      else if (v === Z.K.OBST) {
        worldG.add(box(0.9, 1.4, 0.8, 0xc9c3b4, p.x, 0.7, p.z));
        for (let s = 0; s < 3; s++) for (let t = 0; t < 3; t++) worldG.add(box(0.22, 0.24, 0.2, [0xe85d75, 0x5aa9e6, 0xf2c94c, 0x7bc96f][(s + t + x) % 4], p.x - 0.28 + t * 0.28, 0.4 + s * 0.42, p.z + 0.32, { noShadow: true }));
      }
    }
    // 門窗
    w.barriers.forEach(b => {
      const parts = [];
      b.cells.forEach(([x, z]) => {
        const p = cw(0, x, z), alongX = b.face === 'z+' || b.face === 'z-';
        const sx = alongX ? 1 : 0.16, sz = alongX ? 0.16 : 1;
        if (b.kind === 'window') {
          worldG.add(box(1, 1, 1, 0xf1ece2, p.x, 0.5, p.z)); worldG.add(box(1, 0.8, 1, 0xf1ece2, p.x, 2.6, p.z));
          worldG.add(box(1.02, 0.22, 1.02, 0x2fa86a, p.x, 2.35, p.z));
          parts.push(box(sx * 0.95 || 0.9, 1.2, sz * 0.95 || 0.9, 0x9fd3ff, p.x, 1.6, p.z, { mat: { transparent: true, opacity: 0.45 }, noShadow: true }));
          parts.push(box(alongX ? 1 : 0.2, 0.08, alongX ? 0.2 : 1, 0x8a6a4a, p.x, 1.6, p.z));
        } else {
          worldG.add(box(1, 0.6, 1, 0xf1ece2, p.x, 2.7, p.z));
          const front = b.id === 'frontDoor';
          parts.push(box(sx || 1, 2.4, sz || 1, front ? 0x7fc4e8 : 0x7a5236, p.x, 1.2, p.z, front ? { mat: { transparent: true, opacity: 0.6 } } : null));
          if (front) parts.push(box(alongX ? 1 : 0.22, 0.12, alongX ? 0.22 : 1, 0x555555, p.x, 1.1, p.z));
        }
      });
      parts.forEach(m => { m.userData.y0 = m.position.y; worldG.add(m); });
      const p = cw(0, b.cells[0][0], b.cells[0][1]), bar = makeBar(0xffa040, 1.4);
      bar.bg.position.set(p.x, 3.4, p.z); bar.fg.position.set(p.x, 3.4, p.z); bar.bg.visible = bar.fg.visible = false; worldG.add(bar.bg, bar.fg);
      barMeshes[b.idx] = { parts, bar, pos: p };
    });
    winCells = [];
    w.barriers.forEach(b => { if (b.kind === 'window') b.cells.forEach(([x, z]) => { const p = cw(0, x, z); winCells.push({ x: p.x, z: p.z, b: b.idx }); }); });
    // 招牌
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.9), new THREE.MeshBasicMaterial({ map: textTexture(Z.t('sign.store'), { bg: '#1f8f5a', color: '#ffffff', w: 1024, h: 112, size: 76 }) }));
    const front = cw(0, 0, B.z1).z + 0.52;
    sign.position.set((c0.x + c1.x) / 2, 2.6, front); worldG.add(sign);
    // 二樓（半透明，看得到一樓裡面）
    const glassy = { transparent: true, opacity: 0.32, depthWrite: false };
    const slab = box(c1.x - c0.x + 1, 0.2, c1.z - c0.z + 1, 0xcfc8b8, (c0.x + c1.x) / 2, FH - 0.1, (c0.z + c1.z) / 2, { mat: glassy, noShadow: true });
    slab.receiveShadow = false; worldG.add(slab);
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      if (w.k[1][z * W + x] !== Z.K.WALL) continue;
      const p = cw(1, x, z);
      worldG.add(box(1, 2.6, 1, 0xf2ead8, p.x, FH + 1.3, p.z, { mat: { transparent: true, opacity: 0.28, depthWrite: false }, noShadow: true }));
    }
    // 陽台欄杆
    const bz = cw(1, 0, 21).z + 0.45, bx0 = cw(1, 14, 0).x - 0.5, bx1 = cw(1, 21, 0).x + 0.5;
    worldG.add(box(bx1 - bx0, 0.08, 0.08, 0x666a70, (bx0 + bx1) / 2, FH + 1.0, bz));
    for (let x = bx0; x <= bx1 + 0.01; x += 0.5) worldG.add(box(0.05, 1, 0.05, 0x666a70, x, FH + 0.5, bz, { noShadow: true }));
    // 樓梯
    const sa = cw(0, ...Z.STAIRS.a.slice(1));
    for (let s = 0; s < 6; s++) worldG.add(box(0.9, 0.5, 0.16, 0x9a7a5a, sa.x, 0.25 + s * 0.5, sa.z + 0.4 - s * 0.16));
  };
  // 外牆被炸：裂開（變暗＋裂痕）→ 破洞（變成碎石堆）
  function syncWalls(w) {
    for (const [i, m] of wallMeshes) {
      const st = w.k[0][i] !== Z.K.WALL ? 2 : w.wallHit[i] ? 1 : 0;
      if (st === m.state) continue;
      m.state = st;
      if (st === 1) {
        m.parts[0].material = mat(0xa39b8c);
        [[-0.2, 1.9, 0.5], [0.15, 1.2, -0.6], [-0.05, 0.6, 0.4]].forEach(([o, y, r]) => {
          [-0.51, 0.51].forEach(f => { const c = box(0.06, 0.7, 0.06, 0x2a2622, 0, y, 0, { noShadow: true }); c.rotation.z = r; c.position.x = m.p.x + o; c.position.z = m.p.z + f; worldG.add(c); m.parts.push(c); const c2 = box(0.06, 0.7, 0.06, 0x2a2622, m.p.x + f, y, m.p.z + o, { noShadow: true }); c2.rotation.x = r; worldG.add(c2); m.parts.push(c2); });
        });
      } else if (st === 2) {
        m.parts.forEach(o => { o.visible = false; });
        for (let k = 0; k < 6; k++) worldG.add(box(Z.rnd(0.25, 0.45), Z.rnd(0.15, 0.3), Z.rnd(0.25, 0.45), k % 2 ? 0xc9c1b0 : 0x8f887a, m.p.x + Z.rnd(-0.4, 0.4), 0.1, m.p.z + Z.rnd(-0.4, 0.4)));
      }
    }
  }
  // 門窗狀態（血條、被打晃動、破掉）
  function syncBarriers(w) {
    w.barriers.forEach(b => {
      const m = barMeshes[b.idx]; if (!m) return;
      const broken = b.hp <= 0;
      m.parts.forEach(p => { p.visible = !broken; });
      m.parts.forEach(p => { p.position.y = p.userData.y0 + (!broken && b.hitT > 0 ? (Math.random() - 0.5) * 0.06 : 0); });
      const show = !broken && b.hp < b.maxHp;
      m.bar.bg.visible = m.bar.fg.visible = show;
      if (show) m.bar.set(b.hp / b.maxHp, 3.4);
    });
  }

  // ---------------- 角色模型（方塊人）----------------
  function body(skin, cloth, pants, opt) {
    opt = opt || {};
    const g = new THREE.Group(), P = {};
    const pivot = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); return p; };
    P.legL = pivot(-0.12, 0.55); P.legL.add(box(0.18, 0.55, 0.2, pants, 0, -0.27, 0));
    P.legR = pivot(0.12, 0.55); P.legR.add(box(0.18, 0.55, 0.2, pants, 0, -0.27, 0));
    P.torso = box(0.48, 0.58, 0.3, cloth, 0, 0.85, 0); g.add(P.torso);
    P.head = box(0.36 * (opt.head || 1), 0.36 * (opt.head || 1), 0.34 * (opt.head || 1), skin, 0, 1.33 + 0.1 * ((opt.head || 1) - 1), 0); g.add(P.head);
    const eye = opt.eye || 0x111111, hs = opt.head || 1;
    [-0.08, 0.08].forEach(ex => { const e = new THREE.Mesh(boxGeo, opt.eyeGlow ? new THREE.MeshBasicMaterial({ color: eye }) : mat(eye)); e.scale.set(0.07, 0.07, 0.02); e.position.set(ex * hs, 1.36 + 0.1 * (hs - 1), 0.175 * hs); g.add(e); });
    P.armL = pivot(-0.31, 1.1); P.armL.add(box(0.14, 0.52, 0.16, skin, 0, -0.24, 0));
    P.armR = pivot(0.31, 1.1); P.armR.add(box(0.14, 0.52, 0.16, skin, 0, -0.24, 0));
    return { g, P };
  }
  function makeZombieMesh(z) {
    let o;
    if (z.isKing) {
      o = body(0x8d7aa8, 0x3a2050, 0x2a2238, { eye: 0xff3030, eyeGlow: true });
      const crown = new THREE.Group();
      [[-0.13, 0], [0, 0.05], [0.13, 0]].forEach(([x, y]) => crown.add(box(0.08, 0.16 + y, 0.08, 0xffd34d, x, 1.6 + y / 2, 0)));
      crown.add(box(0.4, 0.06, 0.36, 0xffd34d, 0, 1.53, 0));
      o.g.add(crown);
      const cape = box(0.6, 0.9, 0.05, 0x8a1c2b, 0, 0.75, -0.2); o.g.add(cape);
      o.g.scale.setScalar(1.35);
      if (z.king === 'toxic') o.P.head.material = mat(0x7ab86a);
      if (z.king === 'breaker') { // 破牆者：大鐵鎚、肩甲
        const ham = new THREE.Group();
        ham.add(box(0.07, 0.9, 0.07, 0x5a3a26, 0, -0.45, 0.1)); ham.add(box(0.36, 0.26, 0.26, 0x6a6e76, 0, -0.92, 0.1));
        o.P.armR.add(ham); o.hammer = ham;
        [-0.3, 0.3].forEach(x => o.g.add(box(0.22, 0.12, 0.34, 0x6a6e76, x, 1.15, 0)));
        o.P.head.material = mat(0x9a8a7a);
      }
      if (z.king === 'herald') { const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6, 48), new THREE.MeshBasicMaterial({ color: 0xb070ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.scale.setScalar(1 / 1.35); o.g.add(ring); }
    } else {
      const T = Z.ZTYPES[z.type];
      o = body(T.color, z.converted ? 0x2f6a9a : T.cloth, 0x3a3a44, { eye: 0xff3030, eyeGlow: true, head: z.type === 'spitter' ? 1.35 : 1 });
      o.g.scale.setScalar(T.scale);
      if (z.type === 'runner') o.P.torso.rotation.x = 0.35;
      if (z.type === 'bomber') {
        const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10), mat(0xc0392b)); keg.position.set(0, 0.95, -0.27); keg.castShadow = true; o.g.add(keg);
        o.light = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xff2020 })); o.light.scale.setScalar(0.08); o.light.position.set(0, 1.25, -0.27); o.g.add(o.light);
      }
      if (z.type === 'spitter') { [[-0.2, 1.0], [0.2, 0.9]].forEach(([x, y]) => o.g.add(box(0.16, 0.16, 0.16, 0xc8e64a, x, y, 0.14))); }
    }
    o.P.armL.rotation.x = o.P.armR.rotation.x = -1.35; // 殭屍伸手
    return o;
  }
  const CIV_SHIRTS = [0xe85d75, 0x5aa9e6, 0xf2c94c, 0x9b7ede, 0x3ec1b8, 0xef7f4c];
  function makeHumanMesh(h) {
    let o;
    if (h.kind === 'gunner') {
      o = body(0xf1c9a0, h.weapon === 'sniper' || h.weapon === 'rifle' || h.weapon === 'smg' ? 0x2b3a55 : 0x3d5a40, 0x2a2a30);
      o.g.add(box(0.5, 0.3, 0.32, 0x4a4a3a, 0, 0.95, 0)); // 背心
      const len = { pistol: 0.25, shotgun: 0.6, rifle: 0.7, smg: 0.45, sniper: 0.9 }[h.weapon];
      o.gun = box(0.08, 0.1, len, 0x222222, 0, -0.5, len / 2 - 0.05);
      o.P.armR.add(o.gun);
      o.P.armL.rotation.x = o.P.armR.rotation.x = -1.45;
    } else {
      o = body(0xf1c9a0, CIV_SHIRTS[h.id % CIV_SHIRTS.length], 0x4a4a58);
    }
    return o;
  }

  // ---------------- 同步角色 ----------------
  R.syncBattle = function (B, dt) {
    const seen = new Set();
    const put = (a, isZ) => {
      seen.add(a.id);
      let m = meshes.get(a.id);
      if (!m) {
        const o = isZ ? makeZombieMesh(a) : makeHumanMesh(a);
        m = { o, isZ, bar: makeBar(isZ ? 0x6cff6c : 0xffffff, isZ && (a.isKing || a.type === 'tank') ? 1.4 : 1), st: isZ ? null : statusSprite() };
        unitG.add(o.g, m.bar.bg, m.bar.fg); if (m.st) unitG.add(m.st);
        meshes.set(a.id, m);
      }
      const g = m.o.g;
      let y = a.l * Z.FLOOR_H;
      if (isZ && a.l === 0) { // 翻過破窗的窗台
        for (const w of winCells) { const d = Math.hypot(a.x - w.x, a.z - w.z); if (d < 0.85 && B.w.barriers[w.b].hp <= 0) y += 1.0 * (1 - d / 0.85); }
      }
      g.position.set(a.x, y, a.z);
      g.rotation.y += (((a.face - g.rotation.y) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 12);
      const P = m.o.P, t = a.anim || 0;
      const walking = isZ ? a.state === 'move' : !!a.moving;
      const sw = walking ? Math.sin(t * (isZ ? 6 + (a.speed || 1) * 2 : 9)) * 0.6 : 0;
      P.legL.rotation.x = sw; P.legR.rotation.x = -sw;
      if (isZ) {
        const atk = a.state === 'bite' || a.state === 'smash' ? Math.sin(t * 14) * 0.5 : 0;
        P.armL.rotation.x = -1.35 + atk + sw * 0.2; P.armR.rotation.x = -1.35 - atk - sw * 0.2;
        P.head.rotation.z = Math.sin(t * 2.3) * 0.15;
        if (m.o.light) m.o.light.visible = Math.sin(t * 10) > 0;
      } else if (a.kind === 'civ') {
        P.armL.rotation.x = a.panic ? -2.6 + Math.sin(t * 12) * 0.3 : -sw * 0.5; P.armR.rotation.x = a.panic ? -2.6 - Math.sin(t * 12) * 0.3 : sw * 0.5;
      } else {
        P.armR.rotation.x = -1.45 + (a.status === 'reload' ? 0.7 : 0); P.armL.rotation.x = a.status === 'reload' ? -0.6 : -1.45;
      }
      const top = y + (isZ ? (a.isKing ? 2.6 : 1.9 * (Z.ZTYPES[a.type] ? Z.ZTYPES[a.type].scale : 1)) : 1.95);
      m.bar.bg.position.x = m.bar.fg.position.x = a.x; m.bar.bg.position.z = m.bar.fg.position.z = a.z;
      m.bar.set(isZ ? a.hp / a.maxHp : a.resist / a.maxResist, top);
      if (!isZ) {
        m.bar.fg.material.color.setHex(a.resist / a.maxResist > 0.5 ? 0xffffff : 0xff8080);
        const k = a.turning ? 'turn' : a.status;
        m.st.visible = !!k;
        if (k) { m.st.material.map = getStatusTex(k); m.st.material.needsUpdate = true; m.st.position.set(a.x, top + 0.35, a.z); }
        if (a.turning) { const s = 1 - a.turning / Z.TURN_TIME; g.rotation.z = Math.sin(s * 30) * 0.15; }
      }
    };
    B.zombies.forEach(z => { if (z.hp > 0) put(z, true); });
    B.humans.forEach(h => put(h, false));
    // 移除：死掉的殭屍倒地淡出
    for (const [id, m] of meshes) {
      if (seen.has(id)) continue;
      m.bar.bg.visible = m.bar.fg.visible = false; if (m.st) m.st.visible = false;
      if (m.isZ && !m.fall) { m.fall = 0; }
      if (m.isZ) {
        m.fall += dt;
        m.o.g.rotation.x = -Math.min(1.5, m.fall * 5);
        if (m.fall > 1.5) { unitG.remove(m.o.g, m.bar.bg, m.bar.fg); meshes.delete(id); }
      } else { unitG.remove(m.o.g, m.bar.bg, m.bar.fg, m.st); meshes.delete(id); }
    }
    syncBarriers(B.w); syncWalls(B.w);
    // 新特效
    B.fx.forEach(e => spawnFx(B, e));
    B.fx.length = 0;
    // 酸液彈
    syncProj(B);
  };
  R.clearUnits = function () {
    for (const [, m] of meshes) unitG.remove(m.o.g, m.bar.bg, m.bar.fg, m.st || m.o.g);
    meshes.clear(); unitG.clear(); fxG.clear(); effects.length = 0; projMeshes.clear();
  };

  // ---------------- 特效 ----------------
  const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe28a, transparent: true });
  function addFx(obj, life, upd) { fxG.add(obj); effects.push({ obj, life, t: 0, upd }); }
  function spawnFx(B, e) {
    if (e.kind === 'shot') {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(e.x0, e.y0, e.z0), new THREE.Vector3(e.x1, e.y1, e.z1)]);
      const line = new THREE.Line(g, tracerMat.clone());
      addFx(line, 0.08, (o, k) => { o.material.opacity = 1 - k; });
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
      fl.position.set(e.x0, e.y0, e.z0); addFx(fl, 0.05);
      if (e.hit) { const sp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 5), new THREE.MeshBasicMaterial({ color: 0x5a8a3a })); sp.position.set(e.x1, e.y1, e.z1); addFx(sp, 0.25, (o, k) => { o.scale.setScalar(1 + k * 2); }); }
    } else if (e.kind === 'boom') {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true }));
      s.position.set(e.x, e.y + 0.8, e.z); addFx(s, 0.5, (o, k) => { o.scale.setScalar(0.4 + k * e.r); o.material.opacity = 1 - k; });
      for (let i = 0; i < 14; i++) debris(e.x, e.y + 0.8, e.z, i % 2 ? 0x3a3a3a : 0xff6a2a);
      R.shake = 0.35;
    } else if (e.kind === 'smash') {
      for (let i = 0; i < 10; i++) debris(e.x, 1.2, e.z, i % 2 ? 0x6a6e76 : 0xffd34d);
      R.shake = 0.3;
    } else if (e.kind === 'wall') {
      const p = cw(0, e.x, e.z);
      for (let i = 0; i < (e.broken ? 12 : 5); i++) debris(p.x, 1.5, p.z, i % 3 ? 0xd8d0c0 : 0x8f887a);
      if (e.broken) R.shake = 0.45;
    } else if (e.kind === 'break') {
      const m = barMeshes[e.bar]; if (!m) return;
      for (let i = 0; i < 10; i++) debris(m.pos.x, 1.4, m.pos.z, B.w.barriers[e.bar].kind === 'window' ? 0x9fd3ff : 0x7a5236);
    } else if (e.kind === 'splash' || e.kind === 'turn') {
      const s = new THREE.Mesh(new THREE.SphereGeometry(e.kind === 'turn' ? 0.9 : 0.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0x7dff5a, transparent: true }));
      s.position.set(e.x, e.y + (e.kind === 'turn' ? 0.8 : 0), e.z); addFx(s, 0.5, (o, k) => { o.scale.setScalar(0.5 + k * 1.5); o.material.opacity = 0.8 * (1 - k); });
    }
  }
  function debris(x, y, z, color) {
    const d = box(0.15, 0.15, 0.15, color, x, y, z, { noShadow: true });
    const v = new THREE.Vector3(Z.rnd(-4, 4), Z.rnd(2, 6), Z.rnd(-4, 4));
    addFx(d, 0.9, (o, k, dt) => { v.y -= 15 * dt; o.position.addScaledVector(v, dt); if (o.position.y < 0.08) { o.position.y = 0.08; v.multiplyScalar(0.5); v.y = Math.abs(v.y) * 0.3; } o.rotation.x += dt * 8; });
  }
  const projMeshes = new Map();
  function syncProj(B) {
    const seen = new Set();
    B.proj.forEach(p => {
      seen.add(p);
      let m = projMeshes.get(p);
      if (!m) { m = new THREE.Mesh(new THREE.SphereGeometry(p.king ? 0.22 : 0.15, 8, 6), new THREE.MeshBasicMaterial({ color: p.king ? 0xb0ff4a : 0x7dff5a })); fxG.add(m); projMeshes.set(p, m); }
      const h = B.humans.find(x => x.id === p.target) || { x: p.x0, z: p.z0, l: 0 };
      const k = Math.min(1, p.t / p.dur), y1 = h.l * Z.FLOOR_H + 1;
      m.position.set(p.x0 + (h.x - p.x0) * k, p.y0 + (y1 - p.y0) * k + Math.sin(k * Math.PI) * 1.5, p.z0 + (h.z - p.z0) * k);
    });
    for (const [p, m] of projMeshes) if (!seen.has(p)) { fxG.remove(m); projMeshes.delete(p); }
  }

  // ---------------- 部署標記 ----------------
  const WAVE_COLORS = [0xff5a5a, 0xffa53a, 0xffe14a, 0x5aff7a, 0x5ac8ff, 0xb07aff, 0xff7ad9, 0xffffff];
  R.waveColor = i => '#' + WAVE_COLORS[i % WAVE_COLORS.length].toString(16).padStart(6, '0');
  let hoverRing = null, markers = [];
  // 每一波一個「圈圈＋旗子」，可以直接拖曳旗子換位置
  function flagMesh(text, color) {
    const g = new THREE.Group();
    g.add(box(0.07, 2.4, 0.07, 0x3a3226, 0, 1.2, 0));
    const tex = textTexture(text, { bg: '#' + color.toString(16).padStart(6, '0'), color: '#111', w: 192, h: 128, size: 84 });
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.62), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    cloth.position.set(0.5, 2.05, 0); g.add(cloth); g.userData.cloth = cloth;
    g.add(box(0.14, 0.14, 0.14, 0xffd34d, 0, 2.45, 0, { noShadow: true }));
    return g;
  }
  R.setMarkers = function (plan, placing) {
    markG.clear(); markers = [];
    const ring = (color, r) => { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.75, r, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.y = 0.1; return m; };
    const list = [];
    plan.waves.forEach((v, i) => { if (v.gx != null) list.push({ id: i, gx: v.gx, gz: v.gz, color: WAVE_COLORS[i % WAVE_COLORS.length], flag: String(i + 1), text: `${i + 1}. ${Z.zn(v.type)}×${v.count}・${v.delay}s`, r: 1.6 }); });
    if (plan.king && plan.king.on && plan.king.gx != null) list.push({ id: 'king', gx: plan.king.gx, gz: plan.king.gz, color: 0xd070ff, flag: Z.t('flag.king'), text: `${Z.t('flag.kingLabel')}・${plan.king.delay}s`, r: 2 });
    // 同一格的旗子錯開，才拖得到每一支
    const same = {};
    list.forEach(m => {
      const key = m.gx + ',' + m.gz, n = same[key] = (same[key] || 0) + 1;
      const g = new THREE.Group(), p = cw(0, m.gx, m.gz);
      g.position.set(p.x, 0, p.z);
      const rg = ring(m.color, m.r); g.add(rg);
      const f = flagMesh(m.flag, m.color), a = (n - 1) * 1.3 + 0.6;
      f.scale.setScalar(1.7);
      f.position.set(Math.cos(a) * (n > 1 ? 1.2 : 0), 0, Math.sin(a) * (n > 1 ? 1.2 : 0));
      f.traverse(o => { o.userData.mk = m.id; });
      g.add(f);
      const l = label(m.text, '#' + m.color.toString(16).padStart(6, '0'), 1.1);
      l.position.set(0, 4.6 + (n - 1) * 1.05, 0); g.add(l);
      markG.add(g);
      markers.push({ id: m.id, g, ring: rg, flag: f, color: m.color });
    });
    hoverRing = ring(0x5aff7a, 1.6); hoverRing.visible = false; markG.add(hoverRing);
    R.placing = placing;
  };
  // 找滑鼠底下的旗子：先打旗子模型，打不到就看地面離圈圈中心多近
  function pickMarker(cx, cy) {
    if (!markers.length) return null;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1), camera);
    const hit = ray.intersectObjects(markers.map(m => m.flag), true)[0];
    if (hit) return hit.object.userData.mk;
    const g = groundAt(cx, cy); if (!g) return null;
    let best = null, bd = 1.7;
    markers.forEach(m => { const d = Math.hypot(m.g.position.x - g.x, m.g.position.z - g.z); if (d < bd) { bd = d; best = m.id; } });
    return best;
  }
  function dragMarker(id, g) {
    const m = markers.find(x => x.id === id); if (!m || !g) return null;
    const c = Z.worldToCell(g.x, g.z), ok = Z.spawnOK(c.x, c.z);
    const p = cw(0, Math.max(0, Math.min(Z.W - 1, c.x)), Math.max(0, Math.min(Z.W - 1, c.z)));
    m.g.position.set(p.x, 0.25, p.z);
    m.ring.material.color.setHex(ok ? m.color : 0xff3030);
    m.flag.rotation.z = Math.sin(performance.now() / 90) * 0.12;
    return ok ? c : null;
  }
  R.hoverAt = function (p, ok) {
    if (!hoverRing) return;
    hoverRing.visible = !!(p && R.placing);
    if (p && R.placing) { hoverRing.position.set(p.x, 0.12, p.z); hoverRing.material.color.setHex(ok ? 0x5aff7a : 0xff5050); }
  };
  R.clearMarkers = () => { markG.clear(); hoverRing = null; };
  // 屍王移動目標
  let orderRing = null;
  R.showOrder = function (o) {
    if (!orderRing) { orderRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 24), new THREE.MeshBasicMaterial({ color: 0xd070ff, side: THREE.DoubleSide, transparent: true })); orderRing.rotation.x = -Math.PI / 2; fxG.add(orderRing); }
    orderRing.visible = !!o;
    if (o) orderRing.position.set(o.wx, 0.12, o.wz);
  };

  // 給巢穴場景（lair.js）用的工具
  R.h = { box, mat, label, textTexture, makeZombieMesh, makeBar, cw, get worldG() { return worldG; }, get unitG() { return unitG; }, get fxG() { return fxG; }, get scene() { return scene; }, groundAt: (x, y) => groundAt(x, y) };
  // 世界座標 → 螢幕座標（測試、提示用）
  R.project = function (x, y, z) { updateCamera(); camera.updateMatrixWorld(); const v = new THREE.Vector3(x, y, z).project(camera), r = renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
  R.prepWorld = function () { worldG.clear(); barMeshes = []; wallMeshes = new Map(); winCells = []; };

  // ---------------- 每幀 ----------------
  R.shake = 0;
  R.frame = function (dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i]; e.t += dt;
      const k = Math.min(1, e.t / e.life);
      if (e.upd) e.upd(e.obj, k, dt);
      if (e.t >= e.life) { fxG.remove(e.obj); effects.splice(i, 1); }
    }
    if (orderRing && orderRing.visible) orderRing.rotation.z += dt * 2;
    markers.forEach(m => { m.flag.rotation.y = cam.yaw; }); // 旗面永遠朝鏡頭
    updateCamera();
    if (R.shake > 0) { camera.position.x += (Math.random() - 0.5) * R.shake; camera.position.y += (Math.random() - 0.5) * R.shake; R.shake = Math.max(0, R.shake - dt); }
    renderer.render(scene, camera);
  };
})();
