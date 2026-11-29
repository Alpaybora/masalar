'use strict';
// Oyun Çekirdeği · üçgen kafes. İki oyun da aynı kafesi kullanıyor: Çintemani taşları üçgen HÜCRELERE,
// Oyun2 taşları kafesin NOKTALARINA koyuyor. İkisi de burada; arayüzden bağımsızdır, simülasyonda ve sunucuda da çalışır.
(function (root) {
  const S = 100, HH = Math.sqrt(3) / 2;
  const Grid = { S, HH };

  // ---------- Sınırsız kafes: üçgen hücreler (Çintemani) ----------
  // Köşe (i,j) -> (S*(i+j/2), S*HH*j). t=0 aşağı bakan, t=1 yukarı bakan üçgen. Köşeler saat yönünde.
  Grid.K = (i, j, t) => i + ',' + j + ',' + t;          // hücre anahtarı
  Grid.VK = (i, j) => i + ',' + j;                      // köşe anahtarı
  Grid.parseK = k => k.split(',').map(Number);
  Grid.cellVerts = (i, j, t) => t === 0 ? [[i, j], [i + 1, j], [i, j + 1]] : [[i + 1, j], [i + 1, j + 1], [i, j + 1]];
  Grid.cellNbrs = (i, j, t) => t === 0 ? [[i, j - 1, 1], [i, j, 1], [i - 1, j, 1]] : [[i, j, 0], [i, j + 1, 0], [i + 1, j, 0]];
  Grid.aroundVertex = (i, j) => [[i, j, 0], [i - 1, j, 0], [i, j - 1, 0], [i - 1, j, 1], [i, j - 1, 1], [i - 1, j - 1, 1]];
  Grid.vertPos = (i, j) => [S * (i + j / 2), S * HH * j];
  Grid.cellPts = (i, j, t) => Grid.cellVerts(i, j, t).map(v => Grid.vertPos(v[0], v[1]));
  Grid.centroid = P => [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];

  // ---------- Sınırlı tahta: noktalar (Oyun2) ----------
  // shape 'u': kenarı n nokta olan üçgen; 'h': kenarı n nokta olan altıgen. Noktalar 0..count-1 numaralıdır.
  // nb[i*6+d]: i noktasının d yönündeki komşusu (yoksa -1). Altı yön iki biçimde de aynıdır.
  // tris: tahtadaki bütün birim üçgenler, her biri üç nokta numarası.
  const DIRS = Grid.DIRS = [[0, 1], [0, -1], [-1, -1], [-1, 0], [1, 0], [1, 1]];
  Grid.board = function (n, shape) {
    const hex = shape === 'h', R = n - 1, rows = hex ? 2 * R + 1 : n, H = S * HH;
    const first = r => hex ? Math.max(0, r - R) : 0, last = r => hex ? Math.min(2 * R, r + R) : r;
    const id = new Map(); let count = 0;
    for (let r = 0; r < rows; r++) for (let c = first(r); c <= last(r); c++) id.set(r * 64 + c, count++);
    const x = new Float32Array(count), y = new Float32Array(count), nb = new Int16Array(count * 6).fill(-1), tris = [];
    const at = (r, c) => (r >= 0 && r < rows && c >= first(r) && c <= last(r)) ? id.get(r * 64 + c) : -1;
    for (let r = 0; r < rows; r++) for (let c = first(r); c <= last(r); c++) {
      const i = at(r, c);
      x[i] = (c - r / 2) * S; y[i] = r * H;
      for (let d = 0; d < 6; d++) nb[i * 6 + d] = at(r + DIRS[d][0], c + DIRS[d][1]);
      const a = at(r + 1, c), b = at(r + 1, c + 1), e = at(r, c + 1);
      if (a >= 0 && b >= 0) tris.push([i, a, b]);        // aşağı açılan üçgen
      if (b >= 0 && e >= 0) tris.push([i, b, e]);        // yana açılan üçgen
    }
    const corner = (r, c) => [(c - r / 2) * S, r * H];
    const outline = hex ? [corner(0, 0), corner(0, R), corner(R, 2 * R), corner(2 * R, 2 * R), corner(2 * R, R), corner(R, 0)] : [corner(0, 0), corner(R, R), corner(R, 0)];
    let minX = Infinity, maxX = -Infinity;
    for (const p of outline) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); }
    // Her noktanın içinde bulunduğu üçgenlerin listesi: hamle sonrası hızlı denetim için
    const trisOf = Array.from({ length: count }, () => []);
    tris.forEach((t, k) => t.forEach(p => trisOf[p].push(k)));
    return { n, shape: hex ? 'h' : 'u', count, x, y, nb, tris, trisOf, outline, box: { minX, maxX, minY: 0, maxY: (rows - 1) * H } };
  };
  Grid.shuffle = function (a, rnd) { rnd = rnd || Math.random; for (let k = a.length - 1; k > 0; k--) { const r = Math.floor(rnd() * (k + 1)); [a[k], a[r]] = [a[r], a[k]]; } return a; };
  // Tohumlu rastgele sayı: aynı tohum aynı oyunu verir (günün bulmacası, sunucuda doğrulama, tekrarlanabilir test).
  Grid.rng = function (seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- Görünüm: kaydır, yakınlaştır, sığdır (yalnızca tarayıcıda) ----------
  // Grid.view(svg, kap, { bounds: () => [x0, y0, x1, y1], onTap: el => ..., onUser: () => ..., fixed: true })
  //   bounds: sığdırılacak alan. onTap: sürüklemeden bırakılan dokunuşta, altında [data-cell] olan öğeyle çağrılır.
  //   fixed: tahta hep sığdırılmış durur, kaydırma ve yakınlaştırma kapalıdır (Oyun2 gibi sınırlı tahtalar).
  Grid.view = function (svg, box, o) {
    const v = { cx: 0, cy: 0, sc: 1, user: false, ready: false }; let anim = 0;
    const size = () => { const r = box.getBoundingClientRect(); return [Math.max(50, r.width), Math.max(50, r.height)]; };
    v.apply = function () { const [W, H] = size(); svg.setAttribute('viewBox', (v.cx - W / 2 / v.sc).toFixed(2) + ' ' + (v.cy - H / 2 / v.sc).toFixed(2) + ' ' + (W / v.sc).toFixed(2) + ' ' + (H / v.sc).toFixed(2)); };
    v.target = function () { const b = o.bounds(), pad = o.pad != null ? o.pad : S * 0.6, [W, H] = size(), w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad; return { cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, sc: Math.min(W / w, H / h, o.maxFit || 4) }; };
    v.to = function (t) {
      cancelAnimationFrame(anim);
      if (Kit.calm() || !v.ready) { Object.assign(v, t); v.apply(); v.ready = true; return; }
      const step = () => {
        v.cx += (t.cx - v.cx) * 0.2; v.cy += (t.cy - v.cy) * 0.2; v.sc += (t.sc - v.sc) * 0.2;
        if (Math.abs(t.cx - v.cx) + Math.abs(t.cy - v.cy) > 0.5 || Math.abs(t.sc - v.sc) > 0.002) { v.apply(); anim = requestAnimationFrame(step); } else { Object.assign(v, t); v.apply(); }
      };
      anim = requestAnimationFrame(step);
    };
    v.fit = function (force) { if (v.user && !force) return; v.user = false; if (o.onUser) o.onUser(false); v.to(v.target()); };
    v.visible = function (x, y, m) { const [W, H] = size(); m = m || 0; return Math.abs(x - v.cx) < W / 2 / v.sc - m && Math.abs(y - v.cy) < H / 2 / v.sc - m; };
    v.toBoard = function (x, y) { const r = svg.getBoundingClientRect(); return [v.cx + (x - r.left - r.width / 2) / v.sc, v.cy + (y - r.top - r.height / 2) / v.sc]; };
    const moved = () => { cancelAnimationFrame(anim); v.user = true; if (o.onUser) o.onUser(true); };
    const ptrs = new Map(); let ges = null;
    const dist = () => { const a = [...ptrs.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    svg.addEventListener('pointerdown', e => {
      try { svg.setPointerCapture(e.pointerId); } catch (err) {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) ges = { sx: e.clientX, sy: e.clientY, cx: v.cx, cy: v.cy, moved: false };
      else if (ptrs.size === 2 && ges && !o.fixed) { ges.moved = true; ges.d = dist(); ges.sc = v.sc; moved(); }
    });
    svg.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId) || !ges || o.fixed) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        const dx = e.clientX - ges.sx, dy = e.clientY - ges.sy;
        if (!ges.moved && Math.hypot(dx, dy) > 8) { ges.moved = true; moved(); }
        if (ges.moved) { v.cx = ges.cx - dx / v.sc; v.cy = ges.cy - dy / v.sc; v.apply(); }
      } else if (ptrs.size === 2 && ges.d) { v.sc = Math.max(0.2, Math.min(2.4, ges.sc * dist() / ges.d)); v.apply(); }
    });
    const up = (e, cancel) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size === 0) {
        const g = ges; ges = null;
        if (g && !g.moved && !cancel && o.onTap) { const el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest && el.closest('[data-cell]'); if (c) o.onTap(c); }
      } else if (ptrs.size === 1 && ges) { const p = [...ptrs.values()][0]; ges.sx = p.x; ges.sy = p.y; ges.cx = v.cx; ges.cy = v.cy; ges.d = 0; }
    };
    svg.addEventListener('pointerup', e => up(e, false));
    svg.addEventListener('pointercancel', e => up(e, true));
    svg.addEventListener('wheel', e => { if (o.fixed) return; e.preventDefault(); moved(); v.sc = Math.max(0.2, Math.min(2.4, v.sc * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); v.apply(); }, { passive: false });
    svg.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.cell != null && o.onTap) { e.preventDefault(); o.onTap(e.target); } });
    if (window.ResizeObserver) new ResizeObserver(() => { if (!v.ready) return; if (v.user) v.apply(); else { Object.assign(v, v.target()); v.apply(); } }).observe(box);
    return v;
  };

  if (typeof module !== 'undefined') module.exports = Grid; else root.Grid = Grid;
})(typeof window !== 'undefined' ? window : globalThis);
