'use strict';
// Görsel 2.5B · taşlara ve tahtaya derinlik veren, oyundan bağımsız çizim paketi. Çintemani'nin taş çiziminden ayrıldı.
// Işık sol üstten gelir, bakış hafif yukarıdan. Her parçanın üç katmanı vardır:
//   gölge (masaya düşer), yan yüz (alt kenarda görünen kalınlık), üst yüz (parlaklık, pah ve isteğe bağlı malzeme dokusu).
// Çıktı SVG metnidir; tarayıcıda da, sınama betiğinde de çalışır. Renkler gorsel25.css içindeki --pc-* değişkenlerinden gelir.
//
// Kullanım:
//   Depth.install();                                       // sayfa açılırken bir kez: ışık ve malzeme tanımlarını ekler
//   const p = Depth.piece(Depth.poly(4, 50, 50, 60, 45));  // kare taş (her dışbükey çokgen olur)
//   svg.innerHTML = Depth.markup(p, 'p-koyu');             // tek başına duran taş
//   svg.innerHTML = Depth.layers(parcalar);                // tahtadaki taşlar: komşunun yan yüzü üste binmez
const Depth = (function () {
  const f = n => n.toFixed(1), pt = p => f(p[0]) + ' ' + f(p[1]);
  const DEF = { depth: 0.09, round: 0.085, inset: 0.945, soft: 1 };   // kalınlık ve köşe yuvarlaklığı parça boyuna oran; inset: komşu taşla aradaki boşluk; soft: gölgenin yayılması
  const opt = o => Object.assign({}, DEF, o || {});
  const DROP_MS = 500;   // gorsel25.css içindeki drop ve shin süresiyle aynı

  function hull(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    lo.pop(); up.pop(); return lo.concat(up);
  }

  // ---------- Hazır biçimler ----------
  // Düzgün çokgen: n kenar, merkez, dış yarıçap, dönüş (derece). poly(3,…,-90) yukarı bakan üçgen, poly(4,…,45) kare, poly(6,…,0) altıgen.
  function poly(n, cx, cy, R, rot) { const a0 = (rot || 0) * Math.PI / 180, P = []; for (let k = 0; k < n; k++) { const a = a0 + k * 2 * Math.PI / n; P.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); } return P; }
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

  // ---------- Üst yüzün ortak katmanları ----------
  function finish(shape, o, bevelW) {
    return (o.material && !o.back ? shape('pc-ov', 'fill="url(#d25-fx-' + o.material + ')"') : '')
      + shape('pc-ov', 'fill="url(#d25-sheen)"') + (o.gloss ? shape('pc-ov', 'fill="url(#d25-dome)"') : '')
      + shape('pc-ov pc-bev', 'fill="none" stroke="url(#d25-bevel)" stroke-width="' + f(bevelW) + '"') + (o.content || '');
  }

  // ---------- Çokgen parça ----------
  // P: köşe noktaları (dışbükey, sırayla). o: { depth, round, inset, material: 'mermer' | 'sedef' | 'zumrut' | 'ahsap' | 'metal',
  //   back: kapalı yüz, gloss: cam parlaklığı, content: üst yüze eklenecek SVG (benek, harf, simge), unit: ölçü birimi (verilmezse alandan bulunur),
  //   soft: gölge yayılması (büyük levhalarda 0.2 gibi küçük tutulur) }
  // Dönen: { sh: [3 gölge katmanı], side, top, c: merkez, u: ölçü birimi }
  function piece(P, o) {
    o = opt(o);
    const n = P.length; let cx = 0, cy = 0;
    P.forEach(p => { cx += p[0] / n; cy += p[1] / n; });
    const V = P.map(p => [cx + (p[0] - cx) * o.inset, cy + (p[1] - cy) * o.inset]);
    let ar = 0; for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; }
    const u = o.unit || Math.sqrt(Math.abs(ar) / 2) * 1.52;   // eşkenar üçgende kenar uzunluğuna eşit
    const rho = o.round * u * 0.577, D = u * o.depth, sw = 2 * rho;
    // Her köşede aynı yarıçaplı yay: köşe açısına göre kesme payı (A, B) ve yay merkezi (I) bulunur.
    const A = [], B = [], I = [];
    for (let q = 0; q < n; q++) {
      const v = V[q], a = V[(q + n - 1) % n], b = V[(q + 1) % n];
      const la = Math.hypot(a[0] - v[0], a[1] - v[1]), lb = Math.hypot(b[0] - v[0], b[1] - v[1]);
      const e1 = [(a[0] - v[0]) / la, (a[1] - v[1]) / la], e2 = [(b[0] - v[0]) / lb, (b[1] - v[1]) / lb];
      const half = Math.acos(Math.max(-1, Math.min(1, e1[0] * e2[0] + e1[1] * e2[1]))) / 2;
      const r = Math.min(rho / Math.tan(half), 0.45 * Math.min(la, lb));
      A[q] = [v[0] + e1[0] * r, v[1] + e1[1] * r]; B[q] = [v[0] + e2[0] * r, v[1] + e2[1] * r];
      const bx = e1[0] + e2[0], by = e1[1] + e2[1], bl = Math.hypot(bx, by) || 1, d = rho / Math.sin(half);
      I[q] = [v[0] + bx / bl * d, v[1] + by / bl * d];
    }
    let face = 'M' + pt(B[0]);
    for (let q = 1; q <= n; q++) { const k = q % n; face += 'L' + pt(A[k]) + 'Q' + pt(V[k]) + ' ' + pt(B[k]); }
    face += 'Z';
    // Kalınlık ve gölge: içeri çekilmiş çokgenin aşağı doğru süpürülmesi; yuvarlak köşeyi kalın, yuvarlak birleşimli çizgi verir.
    const sweep = (x0, y0, x1, y1) => 'M' + hull(I.map(q => [q[0] + x0, q[1] + y0]).concat(I.map(q => [q[0] + x1, q[1] + y1]))).map(pt).join('L') + 'Z';
    const shD = sweep(0, D, D * 0.6, D * 1.9);
    const sh = [0, u * 0.06, u * 0.13].map(x => '<path class="pc-sh" d="' + shD + '" stroke-width="' + f(sw + x * o.soft) + '"/>');
    const side = '<path class="pc-side" d="' + sweep(0, 0, 0, D) + '" stroke-width="' + f(sw) + '"/><path class="pc-lip" d="' + sweep(0, D * 0.6, 0, D) + '" stroke-width="' + f(sw) + '"/>';
    const shape = (cls, extra) => '<path class="' + cls + '" d="' + face + '"' + (extra ? ' ' + extra : '') + '/>';
    return { sh, side, top: shape(o.back ? 'pc-back' : 'pc-face') + finish(shape, o, u * 0.026), c: [cx, cy], u };
  }

  // ---------- Yuvarlak parça (pul, dama taşı, boncuk) ----------
  // o: piece ile aynı; ek olarak ring: üstte oyulmuş halka (dama pulu), gloss: kubbe parlaklığı (cam boncuk, go taşı)
  function disc(cx, cy, r, o) {
    o = opt(o);
    const u = 2 * r, D = u * o.depth;
    const ln = (cls, y0, x1, y1, w) => '<path class="' + cls + '" d="M' + f(cx) + ' ' + f(cy + y0) + 'L' + f(cx + x1) + ' ' + f(cy + y1) + '" stroke-width="' + f(w) + '"/>';
    const sh = [0, u * 0.06, u * 0.13].map(x => ln('pc-sh pc-ln', D, D * 0.6, D * 1.9, u + x * o.soft));
    const side = ln('pc-side pc-ln', 0, 0, D, u) + ln('pc-lip pc-ln', D * 0.6, 0, D, u);
    const shape = (cls, extra) => '<circle class="' + cls + '" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '"' + (extra ? ' ' + extra : '') + '/>';
    const ring = o.ring ? '<circle class="pc-ov pc-ring" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r * 0.66) + '" fill="none" stroke="url(#d25-inset)" stroke-width="' + f(r * 0.09) + '"/>' : '';
    const o2 = Object.assign({}, o, { content: ring + (o.content || '') });
    return { sh, side, top: shape(o.back ? 'pc-back' : 'pc-face') + finish(shape, o2, u * 0.03), c: [cx, cy], u };
  }

  // ---------- Üst yüz süsleri ----------
  // Sırlı benek (Çintemani'nin sayı beneği): cls renk sınıfıdır (w0…w5 ya da oyunun kendi sınıfı), label içindeki yazı.
  function pip(cx, cy, r, cls, label) {
    const at = ' cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '"';
    return '<circle class="pc-pipsh" cx="' + f(cx) + '" cy="' + f(cy + r * 0.1) + '" r="' + f(r) + '"/><circle class="pc-pip ' + (cls || '') + '"' + at + '/><circle class="pc-ov"' + at + ' fill="url(#d25-dome)"/>'
      + (label != null ? '<text class="pc-num" x="' + f(cx) + '" y="' + f(cy) + '" dy=".35em" font-size="' + f(r * 1.6) + '">' + label + '</text>' : '');
  }
  // Oyulmuş yuva: renksiz sayı, delik, mangala kuyusu, piyon yeri.
  function socket(cx, cy, r, label) {
    return '<circle class="pc-socket" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" stroke="url(#d25-inset)" stroke-width="' + f(Math.max(1.2, r * 0.16)) + '"/>'
      + (label != null ? '<text class="pc-num pc-ink" x="' + f(cx) + '" y="' + f(cy) + '" dy=".35em" font-size="' + f(r * 1.8) + '">' + label + '</text>' : '');
  }
  // Ortalanmış yazı ya da simge harfi.
  const label = (cx, cy, size, text) => '<text class="pc-num pc-ink" x="' + f(cx) + '" y="' + f(cy) + '" dy=".35em" font-size="' + f(size) + '">' + text + '</text>';

  // ---------- Birleştirme ----------
  const shadows = sh => '<g class="pc-l3">' + sh[2] + '</g><g class="pc-l2">' + sh[1] + '</g><g class="pc-l1">' + sh[0] + '</g>';
  const tag = (cls, style, attr) => '<g class="pc ' + (cls || '') + '"' + (style ? ' style="' + style + '"' : '') + (attr ? ' ' + attr : '') + '>';
  // Tek başına duran parça (el, pazar, çarşı vitrini, sürüklenen taş).
  function markup(parts, cls, style, attr) { return tag(cls, style, attr) + shadows(parts.sh) + parts.side + parts.top + '</g>'; }
  // Tahtadaki parçalar: önce bütün gölgeler, sonra bütün yan yüzler, en üstte bütün üst yüzler.
  // items: [{ parts, cls, style, attr }]. attr (ör. data-id="7") yalnızca üst yüz grubuna yazılır.
  function layers(items) {
    let s = '';
    [2, 1, 0].forEach(k => { s += '<g class="pc-l' + (k + 1) + '">' + items.map(it => it.parts.sh[k]).join('') + '</g>'; });
    return s + items.map(it => tag(it.cls, it.style) + it.parts.side + '</g>').join('') + items.map(it => tag(it.cls, it.style, it.attr) + it.parts.top + '</g>').join('');
  }

  // ---------- Işık ve malzeme tanımları ----------
  const MATERIALS = ['mermer', 'sedef', 'zumrut', 'ahsap', 'metal'];
  function defs() {
    return '<linearGradient id="d25-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>'
      + '<linearGradient id="d25-bevel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>'
      + '<linearGradient id="d25-inset" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".5" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".8"/></linearGradient>'
      + '<radialGradient id="d25-dome" cx=".5" cy=".5" r=".5" fx=".34" fy=".27"><stop offset="0" stop-color="#fff" stop-opacity=".68"/><stop offset=".38" stop-color="#fff" stop-opacity=".1"/><stop offset=".72" stop-color="#000" stop-opacity=".03"/><stop offset="1" stop-color="#000" stop-opacity=".36"/></radialGradient>'
      // Mermer: damarlı
      + '<pattern id="d25-fx-mermer" width="96" height="84" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)"><rect width="96" height="84" fill="#8f9bb5" fill-opacity=".1"/><g fill="none" stroke="#5d6a88" stroke-linecap="round">'
      + '<path d="M0 17C16 9 30 29 49 22S80 8 96 17" stroke-opacity=".22" stroke-width="6"/><path d="M0 16C16 8 30 28 49 21S80 7 96 16" stroke-opacity=".75" stroke-width="1.2"/>'
      + '<path d="M0 60C21 69 37 48 57 55S82 71 96 60" stroke-opacity=".18" stroke-width="7"/><path d="M0 59C21 68 37 47 57 54S82 70 96 59" stroke-opacity=".65" stroke-width="1"/>'
      + '<path d="M25 0C30 18 20 32 34 49S45 69 25 84" stroke-opacity=".45" stroke-width=".8"/><path d="M73 0C68 21 81 37 70 53S64 72 73 84" stroke-opacity=".5" stroke-width=".8"/><path d="M49 21C53 32 47 42 57 54" stroke-opacity=".4" stroke-width=".7"/></g></pattern>'
      // Sedef: ışıkta renk değiştiren
      + '<linearGradient id="d25-fx-sedef" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="150" y2="112" spreadMethod="reflect"><stop offset="0" stop-color="#ff8fc2" stop-opacity=".34"/><stop offset=".3" stop-color="#7fe0ff" stop-opacity=".36"/><stop offset=".6" stop-color="#fff0a0" stop-opacity=".3"/><stop offset="1" stop-color="#b59bff" stop-opacity=".36"/></linearGradient>'
      // Zümrüt: altın varak benekleri
      + '<pattern id="d25-fx-zumrut" width="46" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(12)"><g fill="#f0cf6a"><circle cx="6" cy="7" r="1.1" fill-opacity=".6"/><circle cx="29" cy="4" r=".7" fill-opacity=".45"/><circle cx="18" cy="19" r="1.4" fill-opacity=".5"/>'
      + '<circle cx="39" cy="24" r=".9" fill-opacity=".55"/><circle cx="9" cy="33" r=".8" fill-opacity=".4"/><circle cx="31" cy="35" r="1.2" fill-opacity=".5"/><path d="M22 9l3 1-2 2zM41 12l2 2-3 0zM3 20l2-1 1 3z" fill-opacity=".4"/></g></pattern>'
      // Ahşap: uzunlamasına damar
      + '<pattern id="d25-fx-ahsap" width="120" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-7)"><g fill="none" stroke="#4a2c12" stroke-linecap="round">'
      + '<path d="M0 6C30 2 50 11 80 6S110 3 120 6" stroke-opacity=".3" stroke-width="1.6"/><path d="M0 15C25 19 55 11 85 16S112 17 120 15" stroke-opacity=".2" stroke-width="3.4"/>'
      + '<path d="M0 25C35 21 60 30 90 25S114 23 120 25" stroke-opacity=".34" stroke-width="1.1"/><path d="M0 34C28 38 52 31 78 35S108 37 120 34" stroke-opacity=".24" stroke-width="2.2"/><path d="M0 41C40 39 70 44 120 41" stroke-opacity=".28" stroke-width=".9"/></g></pattern>'
      // Metal: çapraz parlama şeritleri
      + '<linearGradient id="d25-fx-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".22" stop-color="#fff" stop-opacity=".05"/><stop offset=".4" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#000" stop-opacity=".1"/><stop offset=".75" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>';
  }
  // Tanımları sayfaya bir kez ekler. Gizli SVG display:none olamaz; bazı tarayıcılar o zaman dokuları çizmez.
  function install() {
    if (typeof document === 'undefined' || document.getElementById('d25-defs')) return;
    const d = document.createElement('div');
    d.innerHTML = '<svg id="d25-defs" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' + defs() + '</defs></svg>';
    document.body.insertBefore(d.firstChild, document.body.firstChild);
  }

  // ---------- Hareket ----------
  // Parçayı masaya indirir: el ('g.pc') üstünde 'drop' sınıfı, gölgesi ayrı gruptaysa ona 'shin'. Süre: DROP_MS.
  function drop(el, shadowEl) {
    if (!el) return; el.classList.remove('drop'); void el.getBoundingClientRect(); el.classList.add('drop');
    if (shadowEl) { shadowEl.classList.remove('shin'); void shadowEl.getBoundingClientRect(); shadowEl.classList.add('shin'); }
    setTimeout(() => { el.classList.remove('drop'); if (shadowEl) shadowEl.classList.remove('shin'); }, DROP_MS + 40);
  }

  return { piece, disc, pip, socket, label, markup, layers, shadows, poly, rect, defs, install, drop, hull, MATERIALS, DROP_MS };
})();
if (typeof window !== 'undefined' && window.Kit) window.Kit.depth = Depth;
if (typeof module !== 'undefined') module.exports = Depth;
