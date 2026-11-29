'use strict';
// Oyun Çekirdeği · VIP Salon: Kulüp üyeliğinin (kit/ek.js) faydaları. Oyuna özel hiçbir şey içermez (kullanıcı, 19 Kasım 2026).
//   günlük VIP hediyesi ve haftalık VIP sandığı (içeriği her zaman yazar, rastgele değil) · VIP masaları (ödül 1,5 katı, VIP puanı, aylık VIP basamağı)
//   reklamsız oyun · her maçta 3 bedava ipucu · inci harcamalarında %20 indirim · VIP görünüm (oyun verir)
// Oyunun yapacakları (game.js):
//   VIP görünüm öğeleri: tahta tanımına ve pul, zar, avatar tanımına vip: true (fiyat 0, satılmaz, hediye edilmez); üyelik bitince seçim varsayılana döner
//   VIP salonundaki "VIP görünüm" rafı: GAME.vipRaf() → HTML (Kullan düğmeleriyle)
//   ipucu:  bedel yerine Kit.vip.ipucuKalan(G) > 0 ise bedava; harcarken Kit.vip.ipucu(G)
//   avatar: insan oyuncunun avatarına Kit.vip.on() ise altın çerçeve (sınıf 'vipf')
// Çekirdekteki bağlantılar: kit/shell.js (Yeni oyun penceresinde "Masa" seçimi, VIP masası ödülü, sonuç satırı, çarşı vitrini, günlük hediye penceresi, reklam kuşağı),
//   kit/economy.js (E.ip: indirimli inci fiyatı; varsayılanı aynı sayıyı döndürür).
// UYARI: denetim cihazdadır. Yayında VIP puanı ve basamak tablosu sunucuda tutulmalı, üyelik mağaza makbuzundan doğrulanmalıdır.
(function () {
  const esc = Kit.esc, E = Kit.eco, X = Kit.ek, V = Kit.vip = {};
  const rec = () => (E.p.rec = E.p.rec || {});
  const sh = () => Kit.shell;
  const C = V.cfg = {
    gun: { akce: 100, inci: 2 }, hafta: { akce: 500, inci: 10 },
    odulX: 1.5, ipucu: 3, indirim: 20,
    puan: { kazan: 10, kayip: 2 },   // seviye ile çarpılır
    basamak: [{ ad: tx('Bronz VIP'), p: 0, c: '#c98b5a' }, { ad: tx('Gümüş VIP'), p: 300, c: '#c9d0da' }, { ad: tx('Altın VIP'), p: 1000, c: '#f0c860' }, { ad: tx('Elmas VIP'), p: 3000, c: '#9fe3f0' }]
  };
  const odul = o => (o.akce ? Kit.fmt(o.akce) + ' <i class="akce"></i>' : '') + (o.akce && o.inci ? ' + ' : '') + (o.inci ? o.inci + ' <i class="inci"></i>' : '');
  const xs = n => String(n).replace('.', tx(','));

  V.on = () => !!(E.p && X && X.uye && X.uye());

  // ---------- İnci indirimi: gösterilen fiyat ve harcanan aynı sayıdır ----------
  E.ip = n => (V.on() && n > 0 ? Math.max(1, Math.round(n * (100 - C.indirim) / 100)) : n);
  const spend0 = E.spend; E.spend = n => spend0(E.ip(n));

  // ---------- VIP görünüm: vip: true taşıyan tahta yalnız üyeye açıktır ----------
  const owns0 = E.owns, use0 = E.useSet;
  E.owns = id => { const s = E.sets && E.sets[id]; return s && s.vip ? V.on() : owns0(id); };
  E.useSet = id => { const s = E.sets && E.sets[id]; return s && s.vip && !V.on() ? false : use0(id); };

  // ---------- Kayıt: günlük ve haftalık hediye, bu ayın VIP puanı ----------
  const wk = () => { const d = new Date(Kit.now()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return Kit.dayStr(d); };   // haftanın pazartesisi
  const weekLeft = () => 7 - ((new Date(Kit.now()).getDay() + 6) % 7);
  const basOf = p => { let i = 0; while (i < C.basamak.length - 1 && p >= C.basamak[i + 1].p) i++; return i; };
  function st() {
    const r = rec(), v = r.vip = r.vip || { gun: '', hafta: '', ay: '', p: 0, w: 0, n: 0, best: 0 }, ay = Kit.today().slice(0, 7);
    if (v.ay !== ay) { if (v.ay && v.n) v.eski = { ay: v.ay, p: v.p, b: basOf(v.p) }; v.ay = ay; v.p = 0; v.w = 0; v.n = 0; }
    return v;
  }
  V.gunDue = () => V.on() && st().gun !== Kit.today() && !E.clockBack();
  V.haftaDue = () => V.on() && st().hafta !== wk() && !E.clockBack();
  V.due = () => V.gunDue() || V.haftaDue();
  const ver = o => { E.p.akce += o.akce || 0; E.p.inci += o.inci || 0; E.save(); E.paint(o.inci ? '+' + o.inci : ''); Kit.sfx('coins'); Kit.buzz('big'); };

  // ---------- VIP masası ----------
  V.masa = () => V.on() && !!sh().opts.vip;
  V.odul = k => Math.round(E.prizeOf(k) * C.odulX);
  // Seviyeli VIP maçı bitti: VIP puanı. Dönen sayı sonuç penceresinde yazar.
  V.mac = function (G, won) {
    if (!G || !G.vip) return 0;
    const v = st(), b0 = basOf(v.p), n = (won ? C.puan.kazan : C.puan.kayip) * (G.k || 1);
    v.p += n; v.n++; if (won) v.w++; v.best = Math.max(v.best || 0, v.p); E.save();
    const b1 = basOf(v.p); if (b1 > b0) Kit.toast(tx('Yeni VIP basamağı: {0}', C.basamak[b1].ad), 4000, true);
    return n;
  };
  // ---------- İpucu ----------
  V.ipucuKalan = G => (V.on() && G && G.k ? Math.max(0, C.ipucu - (G.vipIp | 0)) : 0);
  V.ipucu = G => { if (!V.ipucuKalan(G)) return false; G.vipIp = (G.vipIp | 0) + 1; return true; };

  // ---------- Pencere parçaları ----------
  const ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 17.5l-1-10 5 4L12 4.5l4.5 7 5-4-1 10z" fill="currentColor"/><path d="M4 20h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  V.ICO = ICO;
  const FAYDA = () => [
    tx('Günlük VIP hediyesi {0}, haftalık VIP sandığı {1}', odul(C.gun), odul(C.hafta)),
    tx('VIP masaları: ödül {0} katı, VIP puanı ve aylık VIP basamağı', xs(C.odulX)),
    (window.GAME && GAME.noDice ? tx('VIP görünüm: tahta, pul, avatar, altın çerçeve') : tx('VIP görünüm: tahta, pul, zar, avatar, altın çerçeve')),   // zarsız oyun GAME.noDice verir (İzkapan'dan)
    tx('Reklamsız oyun'),
    tx('Her seviyeli maçta {0} bedava ipucu', C.ipucu),
    tx('İnci harcamalarında %{0} indirim', C.indirim),
    tx('Arkadaşlarınla yazılı sohbet ve sesli görüşme')];
  const head = sub => '<div class="vipkart"><i class="vipico">' + ICO + '</i><div><b>' + tx('VIP Salon') + '</b><small>' + sub + '</small></div></div>';
  function hediyeHTML() {
    const v = st(), g = V.gunDue(), h = V.haftaDue();
    return '<div class="fld"><span>' + tx('VIP hediyeleri') + '</span><div class="shop">'
      + '<div class="it"><i class="vipgift" aria-hidden="true">' + ICO + '</i><div class="tx"><b>' + tx('Günlük VIP hediyesi') + '</b><small>' + odul(C.gun) + (g ? '' : ' · ' + tx('Bugün alındı, yarın yine.')) + '</small></div>'
      + (g ? '<button class="btn sm pri" data-act="vip-gun" type="button">' + tx('Al') + '</button>' : '<span class="ok">✓</span>') + '</div>'
      + '<div class="it"><i class="vipgift sandik" aria-hidden="true"></i><div class="tx"><b>' + tx('Haftalık VIP sandığı') + '</b><small>' + odul(C.hafta) + (h ? '' : ' · ' + tx('Bu hafta alındı; {0} gün sonra yenilenir.', weekLeft())) + '</small></div>'
      + (h ? '<button class="btn sm pri" data-act="vip-hafta" type="button">' + tx('Aç') + '</button>' : '<span class="ok">✓</span>') + '</div>'
      + '</div><p class="note">' + tx('Sandığın içinde ne olduğu her zaman yazar; şans yoktur.') + '</p></div>';
  }
  V.hediyeHTML = () => (V.on() ? hediyeHTML() : '');
  function basamakHTML() {
    const v = st(), b = basOf(v.p), B = C.basamak[b], N = C.basamak[b + 1], pct = N ? (v.p - B.p) / (N.p - B.p) * 100 : 100;
    return '<div class="fld"><span>' + tx('VIP masaları') + '</span><div class="vipbas"><div class="pl"><b style="color:' + B.c + '">' + B.ad + '</b><span>' + tx('Bu ay {0} VIP puanı', Kit.fmt(v.p)) + '</span></div><div class="pb"><i style="width:' + pct.toFixed(0) + '%"></i></div><small>'
      + (N ? tx('{0} için {1} puan kaldı.', N.ad, Kit.fmt(N.p - v.p)) : tx('En yüksek basamaktasın.')) + ' ' + tx('VIP masasında galibiyet {0}, yenilgi {1} puan × seviye.', C.puan.kazan, C.puan.kayip) + '</small>'
      + '<small>' + tx('Bu ay {0} VIP maçı, {1} galibiyet.', v.n, v.w) + (v.eski ? ' ' + tx('Geçen ay: {0} ({1} puan).', C.basamak[v.eski.b].ad, Kit.fmt(v.eski.p)) : '') + '</small></div>'
      + '<p class="note">' + tx('VIP masasında giriş ücreti aynıdır, ödül {0} katıdır. Basamak her ay baştan başlar. Üyeler arası sıralama tablosu sunucu bağlanınca açılır; şimdilik kendi puanın yazar.', xs(C.odulX)) + '</p>'
      + '<button class="btn pri vipbtn" data-act="vip-masa" type="button">' + ICO + tx('VIP masasına otur') + '</button></div>';
  }
  function show(msg) {
    const on = V.on(), P = E.cfg.products;
    let h = '<h2 id="dlgT">' + tx('VIP Salon') + '</h2>' + (msg ? '<p class="warn">' + msg + '</p>' : '')
      + head(on ? tx('Kulüp üyesisin · {0} gün kaldı', X.kalan()) : tx('Kulüp üyelerinin salonu'));
    if (on) {
      h += hediyeHTML() + basamakHTML()
        + (GAME.vipRaf ? '<div class="fld"><span>' + tx('VIP görünüm') + '</span>' + GAME.vipRaf() + '</div>' : '')
        + '<div class="fld"><span>' + tx('Ayrıcalıkların') + '</span><ul class="vipf-l">' + FAYDA().map(f => '<li>' + f + '</li>').join('') + '</ul></div>';
    } else {
      h += '<ul class="vipf-l">' + FAYDA().map(f => '<li>' + f + '</li>').join('') + '</ul>'
        + '<div class="fld"><span>' + tx('Kulüp üyeliği') + '</span><div class="shop">' + P.map((p, i) => p.sub ? '<div class="it"><div class="tx"><b>' + p.name + '</b></div><button class="btn sm pri" data-act="vip-uye" data-val="' + i + '" type="button">' + p.price + '</button></div>' : '').join('') + '</div>'
        + '<p class="note">' + tx('Üyelik süre sonunda yenilenir, istediğin zaman iptal edilir. Bitince VIP görünüm temel görünüme döner; satın aldıkların sende kalır.') + '</p></div>';
    }
    h += '<div class="foot"><button class="btn" data-act="carsi" type="button">' + tx('Çarşı') + '</button><button class="btn pri" data-act="kapat" type="button" data-focus>' + tx('Kapat') + '</button></div>';
    Kit.openDlg(h, 'vip');
  }
  V.show = show;
  // Çarşının en üstünde VIP vitrini
  V.banner = () => '<button class="vipkart vipban" data-act="vip" type="button"><i class="vipico">' + ICO + '</i><div><b>' + tx('VIP Salon') + '</b><small>'
    + (V.on() ? (V.due() ? tx('VIP hediyen hazır') : tx('VIP masaları, VIP görünüm, %{0} indirim', C.indirim)) : tx('Kulüp üyelerine: VIP masaları, günlük hediye, reklamsız oyun')) + '</small></div><span class="vgo">›</span></button>'
    + (V.on() ? '<p class="note vipin">' + tx('VIP indirimi uygulanıyor: inci fiyatları %{0} düşük yazıldı.', C.indirim) + '</p>' : '');

  Kit.on('vip', () => show());
  Kit.on('vip-gun', () => { if (!V.gunDue()) return; st().gun = Kit.today(); ver(C.gun); Kit.dlg.kind === 'hediye' ? sh().showDaily() : show(); });
  Kit.on('vip-hafta', () => { if (!V.haftaDue()) return; st().hafta = wk(); ver(C.hafta); Kit.dlg.kind === 'hediye' ? sh().showDaily() : show(); });
  Kit.on('vip-masa', () => { const o = sh().opts; o.vip = true; o.train = false; o.mode = 'ai'; if (!o.k || o.k > E.p.kmax) o.k = E.p.kmax; o.lig = 0; sh().showNew(); });
  Kit.on('vip-uye', b => { const p = E.cfg.products[+b.dataset.val]; E.purchase(p, (ok, test) => { if (ok) { sh().render(); show(test ? tx('Hoş geldin! VIP Salon açıldı (deneme alımı).') : tx('Hoş geldin! VIP Salon açıldı.')); } else show(); }); });

  // Profil: VIP salona giriş
  const prof0 = X.profil;
  X.profil = () => '<div class="fld"><button class="vipkart vipban" data-act="vip" type="button"><i class="vipico">' + ICO + '</i><div><b>' + tx('VIP Salon') + '</b><small>'
    + (V.on() ? C.basamak[basOf(st().p)].ad + ' · ' + tx('Bu ay {0} VIP puanı', Kit.fmt(st().p)) : tx('Kulüp üyelerine açık')) + '</small></div><span class="vgo">›</span></button></div>' + prof0();
})();
