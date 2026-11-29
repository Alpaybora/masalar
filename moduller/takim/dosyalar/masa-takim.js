// Masa oyunlarının ortak takımları (masalar deposu, takim modülü). Bu dosya oyunun içinde düzenlenmez.
// Kullanıcı kararı (29 Kasım 2026): "bu taşlar ve tahtanın yüzey düzenlemesi çok iyi; bunlardan 6 tane takım yapalım; aynısını diğer oyunlar da alabilsin."
//
// Bir takım = aynı temanın tahtası ve taşları (oyunda varsa başka parçası da). Takım yeni bir ürün değildir: oyunun zaten sattığı parçaları
// birlikte alıp birlikte kullanmanın kısa yoludur. Eksik en az iki parça birlikte alınırsa INDIRIM yüzdesi düşülür; tek parça eksikse liste fiyatı ödenir.
// Görseller, 3B modeller ve tahta dokuları da bu modülle gelir (img/tas, glb/tasp, img/tahta); oyun yalnız kendi tahta biçimini ve parça bağlamasını yazar.
//
// Oyunda kullanım (game.js):
//   MasaTakim.kur({
//     parcalar: t => [ { ad, sahip(), fiyat(), ver(), kullan(), kullaniliyor() }, ... ],   // bu oyunda t takımının parçaları; yoksa null
//     sonra: () => { ...kaydet, çiz, mağazayı yenile... }, yetmedi: () => { ...inci yetmedi... } });
//   mağazada: MasaTakim.raf()   ·   bağımlılık yok; Kit varsa 'masa-takim' eylemini Kit.on ile, yoksa kendi dinleyicisiyle bağlar.
(function () {
  'use strict';
  const INDIRIM = 15;   // yüzde; en az iki parça birlikte alınınca
  // tas: [açık, koyu] taş dosyasının son harfi (img/tas/izk_tas_<id>_<harf>.webp, glb/tasp/<id>.json#<harf>); renk: iki taşın ana rengi.
  const TAKIMLAR = [
    { id: 'cloisonne', ad: ['Cloisonné takımı', 'Cloisonné set'], not: ['Çin · kırmızı emaye tahta, bulut mine taşlar', 'China · red enamel board, cloud enamel stones'], tas: ['b', 'a'], renk: ['#f5f2df', '#5e7db8'] },
    { id: 'iznik', ad: ['İznik takımı', 'Iznik set'], not: ['Türkiye · beyaz çini tahta, çini taşlar', 'Türkiye · white tile board, tile stones'], tas: ['a', 'b'], renk: ['#eae6dc', '#515a6d'] },
    { id: 'kintsugi', ad: ['Kintsugi takımı', 'Kintsugi set'], not: ['Japonya · siyah lake tahta, altın çatlaklı taşlar', 'Japan · black lacquer board, gold-seamed stones'], tas: ['b', 'a'], renk: ['#eee6ca', '#767d83'] },
    { id: 'mughal', ad: ['Babür takımı', 'Mughal set'], not: ['Hindistan · zümrüt yeşili tahta, taş kakma taşlar', 'India · emerald board, stone-inlay stones'], tas: ['a', 'b'], renk: ['#f6e0ca', '#7a6060'] },
    { id: 'nordik', ad: ['Nordik takımı', 'Nordic set'], not: ['Kuzey Avrupa · koyu meşe tahta, meşe taşlar', 'Northern Europe · dark oak board, oak stones'], tas: ['b', 'a'], renk: ['#f6f6ed', '#9b7a68'] },
    { id: 'akan', ad: ['Akan takımı', 'Akan set'], not: ['Gana · koyu ahşap tahta, bronz dokulu taşlar', 'Ghana · dark wood board, bronze-textured stones'], tas: ['b', 'a'], renk: ['#f2e8ce', '#b17f48'] },
  ];
  // Metinler: yalnız Türkçe ve İngilizce (dil kuralı: öteki diller en sona); öteki dillerde İngilizce görünür.
  const T = {
    baslik: ['Takımlar', 'Sets'], alt: ['Tahta ve taşlar aynı temadan; tek dokunuşla ikisi de masana gelir.', 'Board and stones from one theme; one tap puts both on your table.'],
    al: ['Takımı al', 'Get the set'], kalan: ['Kalanı al', 'Get the rest'], kullan: ['Takımı kullan', 'Use the set'], kullaniliyor: ['Kullanılıyor', 'In use'],
    indirim: ['Takım indirimi %{0}', 'Set discount {0}%'], sende: ['sende', 'owned'],
  };
  const dil = () => { const l = (typeof I18N !== 'undefined' && I18N && I18N.lang) || (typeof document !== 'undefined' && document.documentElement.lang) || 'tr'; return String(l).split('-')[0] === 'tr' ? 0 : 1; };
  const t = (k, ...a) => (T[k] ? T[k][dil()] : k).replace(/\{(\d)\}/g, (m, n) => a[n] != null ? a[n] : m);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const C = { kok: 'game/', parcalar: null, sonra: null, yetmedi: null, odeme: null, inci: '<i class="inci"></i>', olc: null };
  const bul = id => TAKIMLAR.find(x => x.id === id) || null;
  const yol = x => ({
    tasGorsel: x.tas.map(h => C.kok + 'img/tas/izk_tas_' + x.id + '_' + h + '.webp'), tasModel: x.tas.map(h => C.kok + 'glb/tasp/' + x.id + '.json#' + h),
    doku: C.kok + 'img/tahta/izk_tahta_' + x.id + '_doku.webp' });
  // Takımın bu oyundaki durumu: parçalar, eksikler, ödenecek tutar.
  function durum(x) {
    const P = (C.parcalar && C.parcalar(x)) || null; if (!P || !P.length) return null;
    const eksik = P.filter(p => !p.sahip()), liste = eksik.reduce((s, p) => s + (p.fiyat() || 0), 0);
    const ind = eksik.length >= 2, fiyat = ind ? Math.max(1, Math.round(liste * (1 - INDIRIM / 100))) : liste;
    return { parcalar: P, eksik, liste, fiyat, indirimli: ind && fiyat < liste, kullaniliyor: P.every(p => p.kullaniliyor()) };
  }
  let stil = false;
  function stilEkle() {
    if (stil || typeof document === 'undefined') return; stil = true;
    const s = document.createElement('style');
    s.textContent = '.mtk{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:10px}'
      + '.mtk .mtc{display:flex;flex-direction:column;gap:5px;padding:8px;border-radius:14px;border:1px solid var(--line,#cfc8bb);background:var(--panel,#fff);color:var(--ink,#1c2a26);text-align:center;box-shadow:0 2px 0 rgba(0,0,0,.08)}'
      + '.mtk .mtc.on{border-color:var(--gold,#d9a520);box-shadow:0 0 0 2px var(--gold,#d9a520)}'
      + '.mtk .mto{position:relative;aspect-ratio:16/10;border-radius:10px;overflow:hidden;background:#333 center/cover no-repeat;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1px rgba(0,0,0,.25)}'
      + '.mtk .mto img{width:42%;aspect-ratio:1;object-fit:contain;filter:drop-shadow(0 4px 5px rgba(0,0,0,.55))}.mtk .mto img+img{margin-inline-start:-9%}'
      + '.mtk .mti{position:absolute;top:6px;inset-inline-end:6px;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:800;line-height:1.4;background:#ffd45a;color:#2a1a04;box-shadow:0 1px 0 rgba(0,0,0,.35)}'
      + '.mtk .mtc>b{font-size:14.5px;line-height:1.2}.mtk .mtc>small{font-size:12px;line-height:1.3;opacity:.85;min-height:2.6em}'
      + '.mtk .mtp{font-size:11.5px;line-height:1.3;opacity:.9}.mtk .mtp i{font-style:normal;color:#1f8a4c;font-weight:800}'
      + '.mtk .mtc .btn{width:100%;min-height:40px;margin-top:auto;font-size:13.5px}.mtk .mtc .btn s{opacity:.6;font-weight:400}';
    document.head.appendChild(s);
  }
  function kart(x) {
    const d = durum(x); if (!d) return '';
    const y = yol(x), n = dil();
    const parca = d.parcalar.map(p => (p.sahip() ? '<i>✓</i> ' : '') + esc(p.ad)).join(' · ');
    const fiyat = C.inci + ' ' + (d.indirimli ? '<s>' + d.liste + '</s> ' : '') + d.fiyat;
    const btn = d.eksik.length ? '<button class="btn sm" data-act="masa-takim" data-takim="' + x.id + '" data-val="' + x.id + '" type="button">' + esc(t(d.eksik.length < d.parcalar.length ? 'kalan' : 'al')) + ' ' + fiyat + '</button>'
      : d.kullaniliyor ? '<button class="btn sm" type="button" disabled>' + esc(t('kullaniliyor')) + '</button>'
      : '<button class="btn sm" data-act="masa-takim" data-takim="' + x.id + '" data-val="' + x.id + '" type="button">' + esc(t('kullan')) + '</button>';
    return '<div class="mtc' + (d.kullaniliyor ? ' on' : '') + '" data-mtc="' + x.id + '"><span class="mto" style="background-image:url(&quot;' + y.doku + '&quot;)"><img src="' + y.tasGorsel[1] + '" alt="" loading="lazy"><img src="' + y.tasGorsel[0] + '" alt="" loading="lazy">'
      + (d.indirimli ? '<em class="mti">−%' + INDIRIM + '</em>' : '') + '</span><b>' + esc(x.ad[n]) + '</b><small>' + esc(x.not[n]) + '</small><span class="mtp">' + parca + '</span>' + btn + '</div>';
  }
  // ayar: { en: n } ilk n kart; { eksik: true } yalnız eksiği olan takımlar. Bu oyunda parçası olmayan takım çizilmez.
  function raf(ayar) {
    stilEkle(); ayar = ayar || {};
    let L = TAKIMLAR.filter(x => { const d = durum(x); return d && (!ayar.eksik || d.eksik.length); });
    if (ayar.en) L = L.slice(0, ayar.en);
    return L.length ? '<div class="mtk">' + L.map(kart).join('') + '</div>' : '';
  }
  function al(id) {
    const x = bul(id), d = x && durum(x); if (!d) return false;
    if (d.eksik.length) {
      const ode = C.odeme || (n => typeof Kit !== 'undefined' && Kit.eco ? Kit.eco.spend(n) : false);
      if (d.fiyat > 0 && !ode(d.fiyat)) { if (C.yetmedi) C.yetmedi(x, d); return false; }
      d.eksik.forEach(p => p.ver());
      if (typeof Kit !== 'undefined' && Kit.sfx) try { Kit.sfx('bonus'); } catch (e) {}
      const olc = C.olc || (typeof Kit !== 'undefined' && Kit.olc) || null;
      if (olc) try { olc('urun_al', { tur: 'takim', id: x.id, inci: d.fiyat, parca: d.eksik.length }); } catch (e) {}
    }
    d.parcalar.forEach(p => p.kullan());
    if (C.sonra) C.sonra(x);
    return true;
  }
  const API = {
    TAKIMLAR, INDIRIM, t, bul, yol, durum, kart, raf, al,
    baslik: () => t('baslik'), alt: () => t('alt'), indirimYazi: () => t('indirim', INDIRIM),
    kur(ayar) {
      Object.assign(C, ayar || {});
      if (API._bagli) return API; API._bagli = true;
      if (typeof Kit !== 'undefined' && Kit.on) Kit.on('masa-takim', b => al(b.dataset.takim || b.dataset.val));
      else if (typeof document !== 'undefined') document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-takim]'); if (b) al(b.dataset.takim); });
      return API;
    },
  };
  if (typeof window !== 'undefined') window.MasaTakim = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
