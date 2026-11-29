// Tintema arayüzü: çizim, dokunma, süre, pencereler, ilerleme ve çarşı. Kurallar için logic.js'e bakın.
'use strict';
initLang();
// Oyunun adı. Büyük harfli yazımı Türkçede noktalı İ ile, diğer dillerde düz I iledir.
const GAME_NAME = 'Tintema', BRAND = I18N.lang === 'tr' ? 'TİNTEMA' : 'TINTEMA';
if (typeof document !== 'undefined') { const bm = document.querySelector('.mark span'); if (bm) bm.textContent = BRAND; }
// Sağdan sola dillerde "+5", "−3", "×2" gibi işaretli sayılar ters dizilmesin ("5+" olmasın):
// işaretin önüne LRM konur (CLDR'nin Arapça + Latin rakam kuralı). Yalnız RTL dilde çalışır.
if (I18N.rtl) {
  const RX = /(^|[^\d‎])([+\-−×]\d)/g;
  const fixNum = n => {
    if (n.nodeType === 3) { const v = n.nodeValue, w = v.replace(RX, '$1‎$2'); if (w !== v) n.nodeValue = w; }
    else if (n.nodeType === 1 && n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE') for (let c = n.firstChild; c; c = c.nextSibling) fixNum(c);
  };
  new MutationObserver(ms => ms.forEach(m => m.type === 'characterData' ? fixNum(m.target) : m.addedNodes.forEach(fixNum)))
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  fixNum(document.body);
}   // dil, ilk metin üretilmeden önce belirlenir
// ---------- Arayüz ----------
const NS = 'http://www.w3.org/2000/svg';
const $ = s => document.querySelector(s);
const svg = $('#svg'), boardEl = $('#board'), cellsL = $('#cells'), candsL = $('#cands'), fxL = $('#fx');
const marketEl = $('#market'), handEl = $('#hand'), statusEl = $('#status span'), ghostEl = $('#ghost'), ov = $('#ov'), sheet = $('#sheet');
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

let G = null, gen = 0;
let settings = { mode: 'ai', rounds: 1, kat: 1, lig: 0, train: false, sound: true, haptic: true };
const CFG = window.CINTEMANI || { DEV_TOOLS: true, SAVE_VERSION: 1 };
if (CFG.YAYIN) Object.assign(CFG, { DEV_TOOLS: false, DENEME_ALIM: false, HEPSI_ACIK: false, ADS_TESTING: false, SHOP_ALL: false });   // mağaza derlemesi: test yolları kesin kapalı
const TRIAL_OK = !!(CFG.DENEME_ALIM || CFG.DEV_TOOLS);   // deneme yolları (prototip reklam sayacı) yalnız test derlemesinde açık
const ui = { sel: null, selMoves: [], hot: null, hint: null, just: null, fresh: null, newMotifs: {}, viewer: 0, userView: false, note: '', warn: '', bad: null, spots: [], msel: [], mReveal: {}, mPrev: [] };
const view = { cx: 50, cy: 58, sc: 0.8 }; let viewReady = false, anim = 0;

// Lig ve seviye adları logic.js içinde Türkçe durur; arayüz dili açılışta belli olduğu için burada bir kez çevrilir.
[LEVEL_RULES, STAGE_RULES, STAGES].forEach(a => Object.keys(a).forEach(k => { if (a[k] && a[k].name) a[k].name = tx(a[k].name); }));

// ---------- İlerleme, akçe, inci, çarşı ----------
// Akçe: seviyelere giriş ücreti ve ödül. İnci: ipucu, ek süre, taş seti ve üst seviyeyi erken açma.
// Bir seviyede oyun kazanınca bir üstü açılır; beklemek istemeyen bir üst seviyeyi inciyle açar (OPEN_COST).
const AKCE = { start: 100, aid: 30, pack: 200, packInci: 10, toInci: { akce: 1500, inci: 5 } };
// Günlük tavanlar (ticari denetim, 22 Kasım 2026): inci para birimidir; bedava inci ve akçe→inci yolları günde sınırlıdır.
// winInci: kazanma incisi günde en çok bu kadar oyunda verilir ve yalnız açık en üst 3 seviyede (kolay seviyede inci çiftliği kapanır).
// cevir: akçeyi inciye çevirme; aid: "akçem bitti" yardımı; geri: yedekten geri yükleme arası gün, kod en çok kaç saatlik olabilir.
const TAVAN = { winInci: 1, winInciAlt: 2, cevir: 3, aid: 3, geriGun: 7, kodSaat: 72 };   // winInci 5 → 1 (kullanıcı, 29 Kasım 2026: bedava inci dengesi, bütün Alpaybora oyunlarında günde 1 galibiyet incisi)
function gunSay(k, artir) {
  const d = today(), g = progress.gun && progress.gun.d === d ? progress.gun : (progress.gun = { d });
  if (artir) g[k] = (g[k] || 0) + 1;
  return g[k] || 0;
}   // toInci: biriken akçeyi inciye çevirme (akçe gideri)
const RENT = { games: 10, akce: 3000 };   // ücretli ıstakayı akçeyle kiralama: 'games' seviyeli oyun boyunca
const OPEN_COST = [0, 0, 8, 12, 20, 25, 30, 45, 55, 65, 90, 110, 130];
// Rütbe: seviyeli oyunlarda toplanan ustalık puanıyla yükselir. bonus: kazanılan akçe ödülüne eklenen yüzde.
// akce, inci: o rütbeye ulaşınca verilen hediye.
const RANKS = [null,
  { name: tx('Çırak'), xp: 0, bonus: 0 },
  { name: tx('Kalfa'), xp: 600, bonus: 2, akce: 50, inci: 3 },
  { name: tx('Nakkaş'), xp: 2000, bonus: 4, akce: 100, inci: 5 },
  { name: tx('Başnakkaş'), xp: 5000, bonus: 6, akce: 200, inci: 8 },
  { name: tx('Sernakkaş'), xp: 10000, bonus: 8, akce: 400, inci: 10 },
  { name: tx('Çinicibaşı'), xp: 20000, bonus: 10, akce: 800, inci: 15 },
  { name: tx('Saray nakkaşı'), xp: 40000, bonus: 12, akce: 1500, inci: 25 },
  { name: tx('Üstat'), xp: 80000, bonus: 15, akce: 3000, inci: 40 }
];
const XP_WIN = 25;                 // kazanınca ek ustalık puanı: seviye × XP_WIN
const WIN_INCI = [0, 3, 4, 6, 8];  // kazanma incisi, lige göre
// Ödüllü reklam teklifi: ilk 'quiet' oyunda hiç çıkmaz; 'earlyUntil' oyuna kadar 'gapEarly' oyunda bir, sonra 'gap' oyunda bir; günde en çok 'daily'.
const ADS = { quiet: 3, gapEarly: 3, earlyUntil: 20, gap: 2, daily: 6, secs: 5, winPct: 25, backPct: 30 };
// Istaka: oyuncunun taşlarını dizdiği tahta. Yalnızca görünüş (renk, biçim, kenar); stilleri app.css içinde data-rack ile.
// price: inci fiyatı. pay: true olanlar gerçek parayla satılacak özel ıstakalardır; ödeme altyapısı gelene kadar yalnızca denenebilir.
const RACKS = {
  ceviz: { name: tx('Ceviz'), desc: tx('Düz ceviz tahta'), price: 0 },
  abanoz: { name: tx('Abanoz'), desc: tx('Keskin köşe, altın kenar'), price: 40 },
  seker: { name: tx('Şeker'), desc: tx('Pastel çizgili, yumuşak hat'), price: 50 },
  mermer: { name: tx('Mermer'), desc: tx('Yuvarlak hatlı beyaz mermer'), price: 60 },
  firuze: { name: tx('Firuze çini'), desc: tx('Oval uçlu, sırlı firuze'), price: 60 },
  karbon: { name: tx('Karbon'), desc: tx('Örgü karbon, kırmızı kenar'), price: 70 },
  sedef: { name: tx('Sedef kakma'), desc: tx('Gül ağacı, sedef kenar'), price: 80 },
  neon: { name: tx('Neon'), desc: tx('Işıldayan pembe ve camgöbeği'), pay: true },
  holo: { name: tx('Hologram'), desc: tx('Işıkta kayan gökkuşağı'), pay: true },
  buz: { name: tx('Buz camı'), desc: tx('Yarı saydam buzlu cam'), pay: true },
  lav: { name: tx('Lav'), desc: tx('Kara kaya, kor çatlaklar'), pay: true },
  galaksi: { name: tx('Galaksi'), desc: tx('Mor bulutsu, yıldız tozu'), pay: true },
  altin: { name: tx('Külçe altın'), desc: tx('Parlak, eğimli külçe'), pay: true }
};
// Istaka görselleri (kullanıcı, 26 Kasım 2026, "İlk 10 Istaka Paketi"): tek sıra (_1) ve iki sıra (_2) için 9 dilim.
// dilim: [üst, sağ, alt, sol] piksel (1024 genişlikte). Uçlar sabit kalır, orta esner; alt dilim ön dudak.
const RK_IMG = {"ceviz_1": [21, 72, 51, 72], "ceviz_2": [29, 72, 52, 72], "abanoz_1": [28, 72, 70, 72], "abanoz_2": [38, 72, 68, 72], "seker_1": [35, 72, 87, 72], "seker_2": [37, 72, 67, 72], "mermer_1": [33, 72, 83, 72], "mermer_2": [37, 72, 66, 72], "firuze_1": [34, 72, 85, 72], "firuze_2": [36, 72, 65, 72], "buz_1": [25, 72, 62, 72], "buz_2": [32, 72, 58, 72], "holo_1": [24, 72, 61, 72], "holo_2": [32, 72, 58, 72], "sedef_1": [25, 72, 62, 72], "sedef_2": [33, 72, 60, 72], "karbon_1": [27, 72, 67, 72], "karbon_2": [33, 72, 59, 72], "neon_1": [25, 72, 64, 72], "neon_2": [33, 72, 59, 72], "lav_1": [17, 72, 43, 72], "lav_2": [21, 72, 38, 72], "galaksi_1": [20, 72, 51, 72], "galaksi_2": [27, 72, 49, 72], "altin_1": [17, 72, 42, 72], "altin_2": [19, 72, 35, 72]};
// Yollar düz yazı: tek dosya derleyici bunları gömer.
RACKS.ceviz.img1 = { src: 'img/istaka/istaka_ceviz_1.webp', slice: RK_IMG.ceviz_1 }; RACKS.ceviz.img2 = { src: 'img/istaka/istaka_ceviz_2.webp', slice: RK_IMG.ceviz_2 };
RACKS.abanoz.img1 = { src: 'img/istaka/istaka_abanoz_1.webp', slice: RK_IMG.abanoz_1 }; RACKS.abanoz.img2 = { src: 'img/istaka/istaka_abanoz_2.webp', slice: RK_IMG.abanoz_2 };
RACKS.seker.img1 = { src: 'img/istaka/istaka_seker_1.webp', slice: RK_IMG.seker_1 }; RACKS.seker.img2 = { src: 'img/istaka/istaka_seker_2.webp', slice: RK_IMG.seker_2 };
RACKS.mermer.img1 = { src: 'img/istaka/istaka_mermer_1.webp', slice: RK_IMG.mermer_1 }; RACKS.mermer.img2 = { src: 'img/istaka/istaka_mermer_2.webp', slice: RK_IMG.mermer_2 };
RACKS.firuze.img1 = { src: 'img/istaka/istaka_firuze_1.webp', slice: RK_IMG.firuze_1 }; RACKS.firuze.img2 = { src: 'img/istaka/istaka_firuze_2.webp', slice: RK_IMG.firuze_2 };
RACKS.buz.img1 = { src: 'img/istaka/istaka_buz_1.webp', slice: RK_IMG.buz_1 }; RACKS.buz.img2 = { src: 'img/istaka/istaka_buz_2.webp', slice: RK_IMG.buz_2 };
RACKS.holo.img1 = { src: 'img/istaka/istaka_holo_1.webp', slice: RK_IMG.holo_1 }; RACKS.holo.img2 = { src: 'img/istaka/istaka_holo_2.webp', slice: RK_IMG.holo_2 };
RACKS.sedef.img1 = { src: 'img/istaka/istaka_sedef_1.webp', slice: RK_IMG.sedef_1 }; RACKS.sedef.img2 = { src: 'img/istaka/istaka_sedef_2.webp', slice: RK_IMG.sedef_2 };
RACKS.karbon.img1 = { src: 'img/istaka/istaka_karbon_1.webp', slice: RK_IMG.karbon_1 }; RACKS.karbon.img2 = { src: 'img/istaka/istaka_karbon_2.webp', slice: RK_IMG.karbon_2 };
RACKS.neon.img1 = { src: 'img/istaka/istaka_neon_1.webp', slice: RK_IMG.neon_1 }; RACKS.neon.img2 = { src: 'img/istaka/istaka_neon_2.webp', slice: RK_IMG.neon_2 };
// Ortası süslü ıstakalar (galaksi sarmalı, altın kakma, lav damarı): 9 dilimle yatay sıkışınca bozulur; bütün görsel kutuya oturtulur (tam: true)
RACKS.lav.img1 = { src: 'img/istaka/istaka_lav_1.webp', slice: RK_IMG.lav_1, tam: true }; RACKS.lav.img2 = { src: 'img/istaka/istaka_lav_2.webp', slice: RK_IMG.lav_2, tam: true };
RACKS.galaksi.img1 = { src: 'img/istaka/istaka_galaksi_1.webp', slice: RK_IMG.galaksi_1, tam: true }; RACKS.galaksi.img2 = { src: 'img/istaka/istaka_galaksi_2.webp', slice: RK_IMG.galaksi_2, tam: true };
RACKS.altin.img1 = { src: 'img/istaka/istaka_altin_1.webp', slice: RK_IMG.altin_1, tam: true }; RACKS.altin.img2 = { src: 'img/istaka/istaka_altin_2.webp', slice: RK_IMG.altin_2, tam: true };
// Masa zeminleri: yalnız akçeyle alınır, kalıcıdır. Birikimi yüksek oyuncunun akçesine harcama yeri; fiyatlar bilerek yüksek.
const TABLES = {
  cini: { name: tx('Çini masası'), desc: tx('Olağan zemin'), price: 0 },
  bordo: { name: tx('Bordo çuha'), desc: tx('Koyu kırmızı kumaş zemin'), price: 25000 },
  zumrut: { name: tx('Zümrüt çuha'), desc: tx('Koyu yeşil kumaş zemin'), price: 100000 },
  erguvan: { name: tx('Erguvan'), desc: tx('Saray moru zemin'), price: 300000 },
  // Canlı masalar: taşların altında kıpırdayan ince bir ışık katmanı (#masaFx). Hareketi azalt açıksa ya da canlı efektler kapalıysa durur.
  gol: { name: tx('Göl masası'), desc: tx('Canlı: suyun dibinde oynayan ışık'), price: 60000, fx: 1 },
  cayir: { name: tx('Çınar gölgesi'), desc: tx('Canlı: yaprak arasından süzülen güneş'), price: 60000, fx: 1 },
  gecemasa: { name: tx('Yıldızlı masa'), desc: tx('Canlı: göz kırpan yıldızlar'), price: 200000, fx: 1 },
  // Manzara masaları: arka zemindeki canlı manzaranın kendisi masanın içine serilir (balonlar, kar, martılar taşların arkasında).
  m_kapadokya: { name: tx('Kapadokya masası'), desc: tx('Canlı manzara: yükselen balonlar'), price: 40000, fx: 1, scene: 'kapadokya' },
  m_bogaz: { name: tx('Boğaz masası'), desc: tx('Canlı manzara: gece ışıkları'), price: 40000, fx: 1, scene: 'bogaz' },
  m_kar: { name: tx('Karlı dağ masası'), desc: tx('Canlı manzara: yağan kar'), price: 40000, fx: 1, scene: 'kar' },
  m_lale: { name: tx('Lale masası'), desc: tx('Canlı manzara: uçuşan yapraklar'), price: 40000, fx: 1, scene: 'lale' },
  m_ege: { name: tx('Ege masası'), desc: tx('Canlı manzara: martılar ve deniz'), price: 40000, fx: 1, scene: 'ege' },
  m_kervan: { name: tx('Kervan masası'), desc: tx('Canlı manzara: kayan yıldız'), price: 40000, fx: 1, scene: 'kervan' }
};
// ---------- Arka zemin: masanın dışında görülen ekran zemini (Gulbaha taşıma paketi 1) ----------
// 4 bedava, 8 inciyle, 3 yalnız Kulüp üyesine. Ücretli ve VIP zeminlerin üstünde hareketli efekt katmanı (#zemFx) çizilir.
// "Açık ekran" oyunun eski açık görünümüdür ve varsayılandır. Görsel gelince img (taban) ve fx: [{ t: 'img drift', img: '…_fx.webp' }] doldurulur.
const ZEM_PRICE = 40, MANZARA_PRICE = 60;
const SIL = u => 'url("' + u + '") center bottom/100% 40% no-repeat';
const ZG = (a, b, ek) => (ek ? ek + ',' : '') + 'radial-gradient(120% 90% at 50% 38%,' + a + ' 0%,' + b + ' 80%)';
const ZEM = {
  acik: { name: tx('Açık ekran'), price: 0, bg: '', a: '', b: '' },
  ceviz: { name: tx('Ceviz masa'), price: ZEM_PRICE, fx: ['derin'], a: '#5a3a24', b: '#1e120a', bg: ZG('#5a3a24', '#1e120a', 'repeating-linear-gradient(91deg,rgba(255,220,180,.05) 0 3px,rgba(0,0,0,.08) 3px 9px,rgba(255,220,180,.03) 9px 17px)') },
  cuha: { name: tx('Yeşil çuha'), price: ZEM_PRICE, fx: ['derin'], a: '#2f6b4c', b: '#0c2418', bg: ZG('#2f6b4c', '#0c2418', 'repeating-radial-gradient(circle at 30% 30%,rgba(255,255,255,.025) 0 1px,transparent 1px 3px)') },
  gece: { name: tx('Gece mavisi'), price: 0, a: '#2c3c66', b: '#0b1022', bg: ZG('#2c3c66', '#0b1022') },
  bordo: { name: tx('Bordo kadife'), price: ZEM_PRICE, fx: ['parilti'], a: '#7a1f2e', b: '#22070d', bg: ZG('#7a1f2e', '#22070d', 'repeating-linear-gradient(135deg,rgba(255,255,255,.03) 0 2px,transparent 2px 6px)') },
  mermer: { name: tx('Beyaz mermer'), price: ZEM_PRICE, fx: ['parilti'], a: '#8d8a86', b: '#2c2a28', bg: 'linear-gradient(115deg,transparent 40%,rgba(255,255,255,.12) 42%,transparent 46%),linear-gradient(35deg,transparent 60%,rgba(0,0,0,.18) 61%,transparent 64%),' + ZG('#a9a6a1', '#2c2a28') },
  cini: { name: tx('Çini duvar'), price: ZEM_PRICE, fx: ['parilti'], a: '#1f5c8a', b: '#0a1d2e', bg: 'radial-gradient(circle at 50% 50%,rgba(255,255,255,.10) 0 18%,transparent 19%) 0 0/48px 48px,radial-gradient(circle at 0 0,rgba(64,160,200,.25) 0 22%,transparent 23%) 0 0/48px 48px,' + ZG('#1f5c8a', '#0a1d2e') },
  kahve: { name: tx('Kahvehane'), price: ZEM_PRICE, fx: ['mum', 'duman'], a: '#6b4526', b: '#170d06', bg: 'radial-gradient(40% 30% at 50% 20%,rgba(255,200,120,.22),transparent 70%),' + ZG('#6b4526', '#170d06', 'repeating-linear-gradient(0deg,rgba(0,0,0,.12) 0 2px,transparent 2px 26px)') },
  deniz: { name: tx('Boğaz akşamı'), price: ZEM_PRICE, fx: ['su'], a: '#28607a', b: '#0d1a2a', bg: 'linear-gradient(180deg,rgba(255,160,90,.20) 0%,transparent 35%),' + ZG('#28607a', '#0d1a2a') },
  yildiz: { name: tx('Yıldızlı gece'), price: ZEM_PRICE, fx: ['yildiz'], a: '#24264f', b: '#06071a', bg: 'radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 15%,#fff,transparent),radial-gradient(1.5px 1.5px at 45% 70%,#ffe9b0,transparent),radial-gradient(1px 1px at 85% 60%,#fff,transparent),radial-gradient(1px 1px at 10% 85%,#fff,transparent),' + ZG('#24264f', '#06071a') },
  damask: { name: tx('Lacivert damask'), price: ZEM_PRICE, fx: ['parilti'], a: '#1c2a55', b: '#070c1e', bg: 'radial-gradient(ellipse 10px 16px at 50% 50%,rgba(220,180,90,.16) 60%,transparent 62%) 0 0/40px 56px,' + ZG('#1c2a55', '#070c1e') },
  zumrut: { name: tx('Zümrüt ipek'), price: ZEM_PRICE, fx: ['parilti'], a: '#13664f', b: '#03201a', bg: 'linear-gradient(120deg,transparent 30%,rgba(255,255,255,.07) 50%,transparent 70%),' + ZG('#13664f', '#03201a') },
  // Canlı manzaralar: gökyüzü + alt kenarda siluet + hareketli katman. Üst kısım koyu tutulur ki açık yazılı arayüz okunsun.
  kapadokya: { name: tx('Kapadokya şafağı'), price: MANZARA_PRICE, fx: ['balon'], a: '#7a3f6e', b: '#2b2050', bg: SIL("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 200' preserveAspectRatio='none'%3E%3Cpath d='M0 200 L0 150 L5 150 Q20 71 40 150 L62 150 Q82 84 107 150 L119 150 Q142 22 170 150 L183 150 Q198 83 219 150 L245 150 Q258 86 276 150 L288 150 Q304 37 326 150 L338 150 Q351 79 370 150 L397 150 Q413 83 435 150 L463 150 Q474 62 491 150 L521 150 Q541 83 566 150 L594 150 Q613 40 637 150 L648 150 Q661 85 680 150 L707 150 Q730 73 759 150 L778 150 Q794 72 816 150 L800 150 L800 200Z' fill='%232c1a2a'/%3E%3Cpath d='M0 200 L0 170 Q200 150 400 168 T800 160 L800 200Z' fill='%231c1020'/%3E%3C/svg%3E") + ',linear-gradient(180deg,#1d1840 0%,#4a2a5e 38%,#a4507a 66%,#f09a5c 100%)' },
  bogaz: { name: tx('Boğaz gecesi'), price: MANZARA_PRICE, fx: ['isik', 'yildiz'], a: '#1a2a4a', b: '#050814', bg: 'radial-gradient(circle at 78% 16%,#fff6dc 0 2.2%,rgba(255,240,200,.25) 2.6%,transparent 9%),' + SIL("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 200' preserveAspectRatio='none'%3E%3Crect x='0' y='150' width='800' height='50' fill='%23070b18'/%3E%3Cpath d='M104 150 A46 46 0 0 1 196 150Z' fill='%23070b18'/%3E%3Crect x='148' y='92' width='4' height='14' fill='%23070b18'/%3E%3Crect x='86' y='60' width='8' height='92' fill='%23070b18'/%3E%3Cpath d='M85 60 L90 28 L95 60Z' fill='%23070b18'/%3E%3Crect x='84' y='92' width='12' height='4' fill='%23070b18'/%3E%3Crect x='210' y='60' width='8' height='92' fill='%23070b18'/%3E%3Cpath d='M209 60 L214 28 L219 60Z' fill='%23070b18'/%3E%3Crect x='208' y='92' width='12' height='4' fill='%23070b18'/%3E%3Cpath d='M362 150 A58 58 0 0 1 478 150Z' fill='%23070b18'/%3E%3Crect x='418' y='80' width='4' height='14' fill='%23070b18'/%3E%3Crect x='344' y='60' width='8' height='92' fill='%23070b18'/%3E%3Cpath d='M343 60 L348 28 L353 60Z' fill='%23070b18'/%3E%3Crect x='342' y='92' width='12' height='4' fill='%23070b18'/%3E%3Crect x='492' y='60' width='8' height='92' fill='%23070b18'/%3E%3Cpath d='M491 60 L496 28 L501 60Z' fill='%23070b18'/%3E%3Crect x='490' y='92' width='12' height='4' fill='%23070b18'/%3E%3Cpath d='M600 150 A40 40 0 0 1 680 150Z' fill='%23070b18'/%3E%3Crect x='638' y='98' width='4' height='14' fill='%23070b18'/%3E%3Crect x='582' y='60' width='8' height='92' fill='%23070b18'/%3E%3Cpath d='M581 60 L586 28 L591 60Z' fill='%23070b18'/%3E%3Crect x='580' y='92' width='12' height='4' fill='%23070b18'/%3E%3Crect x='694' y='60' width='8' height='92' fill='%23070b18'/%3E%3Cpath d='M693 60 L698 28 L703 60Z' fill='%23070b18'/%3E%3Crect x='692' y='92' width='12' height='4' fill='%23070b18'/%3E%3Crect x='0' y='120' width='60' height='30' fill='%23070b18'/%3E%3Crect x='230' y='128' width='70' height='22' fill='%23070b18'/%3E%3Crect x='520' y='124' width='60' height='26' fill='%23070b18'/%3E%3Crect x='720' y='116' width='80' height='34' fill='%23070b18'/%3E%3Crect x='120' y='191' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='315' y='190' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='698' y='166' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='105' y='192' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='584' y='195' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='192' y='178' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='99' y='190' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='729' y='159' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='577' y='158' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='633' y='168' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='508' y='189' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='437' y='175' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='476' y='192' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='464' y='178' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='306' y='170' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='184' y='170' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='83' y='191' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='307' y='188' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='506' y='176' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='746' y='183' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='294' y='193' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='74' y='162' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='524' y='181' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='168' y='176' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='155' y='186' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='431' y='157' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='684' y='159' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='782' y='190' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='586' y='175' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='348' y='177' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='608' y='186' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='593' y='184' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='70' y='160' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='276' y='185' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='713' y='159' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='62' y='174' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='662' y='191' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='697' y='183' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='291' y='179' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='684' y='177' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='23' y='184' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='363' y='165' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='625' y='162' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='505' y='158' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='223' y='173' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='132' y='170' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='407' y='180' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='508' y='160' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='170' y='183' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='411' y='190' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='284' y='163' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='440' y='190' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='285' y='181' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='367' y='179' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='236' y='164' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='84' y='166' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='154' y='169' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='674' y='169' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='12' y='186' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3Crect x='603' y='166' width='3' height='3' fill='%23ffcf7a' opacity='.7'/%3E%3C/svg%3E") + ',linear-gradient(180deg,#040714 0%,#0d1838 55%,#27355e 82%,#3c3f66 100%)' },
  kar: { name: tx('Karlı dağ'), price: MANZARA_PRICE, fx: ['kar'], a: '#3c5a78', b: '#101c2c', bg: SIL("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 200' preserveAspectRatio='none'%3E%3Cpath d='M0 200 L0 120 L90 60 L150 100 L240 30 L330 110 L420 50 L520 120 L600 70 L700 110 L800 60 L800 200Z' fill='%233c5a78'/%3E%3Cpath d='M240 30 L262 52 L250 50 L238 58 L228 48 L218 50Z M420 50 L440 70 L428 68 L418 76 L410 66 L400 68Z M90 60 L106 72 L96 72 L88 78 L80 70Z M800 60 L800 80 L790 76 L782 82 L776 74Z M600 70 L616 82 L606 82 L598 88 L590 80Z' fill='%23e8f0fa'/%3E%3Cpath d='M0 200 L0 150 Q200 130 400 150 T800 140 L800 200Z' fill='%231f3448'/%3E%3Cpath d='M0 200 L8 166 L16 200Z' fill='%230d1d26'/%3E%3Cpath d='M14 200 L22 165 L30 200Z' fill='%230d1d26'/%3E%3Cpath d='M28 200 L36 174 L44 200Z' fill='%230d1d26'/%3E%3Cpath d='M42 200 L50 170 L58 200Z' fill='%230d1d26'/%3E%3Cpath d='M56 200 L64 161 L72 200Z' fill='%230d1d26'/%3E%3Cpath d='M70 200 L78 157 L86 200Z' fill='%230d1d26'/%3E%3Cpath d='M84 200 L92 163 L100 200Z' fill='%230d1d26'/%3E%3Cpath d='M98 200 L106 156 L114 200Z' fill='%230d1d26'/%3E%3Cpath d='M112 200 L120 164 L128 200Z' fill='%230d1d26'/%3E%3Cpath d='M126 200 L134 170 L142 200Z' fill='%230d1d26'/%3E%3Cpath d='M140 200 L148 158 L156 200Z' fill='%230d1d26'/%3E%3Cpath d='M154 200 L162 173 L170 200Z' fill='%230d1d26'/%3E%3Cpath d='M168 200 L176 160 L184 200Z' fill='%230d1d26'/%3E%3Cpath d='M182 200 L190 157 L198 200Z' fill='%230d1d26'/%3E%3Cpath d='M196 200 L204 162 L212 200Z' fill='%230d1d26'/%3E%3Cpath d='M210 200 L218 162 L226 200Z' fill='%230d1d26'/%3E%3Cpath d='M224 200 L232 162 L240 200Z' fill='%230d1d26'/%3E%3Cpath d='M238 200 L246 162 L254 200Z' fill='%230d1d26'/%3E%3Cpath d='M252 200 L260 171 L268 200Z' fill='%230d1d26'/%3E%3Cpath d='M266 200 L274 159 L282 200Z' fill='%230d1d26'/%3E%3Cpath d='M280 200 L288 162 L296 200Z' fill='%230d1d26'/%3E%3Cpath d='M294 200 L302 173 L310 200Z' fill='%230d1d26'/%3E%3Cpath d='M308 200 L316 168 L324 200Z' fill='%230d1d26'/%3E%3Cpath d='M322 200 L330 172 L338 200Z' fill='%230d1d26'/%3E%3Cpath d='M336 200 L344 168 L352 200Z' fill='%230d1d26'/%3E%3Cpath d='M350 200 L358 160 L366 200Z' fill='%230d1d26'/%3E%3Cpath d='M364 200 L372 169 L380 200Z' fill='%230d1d26'/%3E%3Cpath d='M378 200 L386 171 L394 200Z' fill='%230d1d26'/%3E%3Cpath d='M392 200 L400 164 L408 200Z' fill='%230d1d26'/%3E%3Cpath d='M406 200 L414 173 L422 200Z' fill='%230d1d26'/%3E%3Cpath d='M420 200 L428 171 L436 200Z' fill='%230d1d26'/%3E%3Cpath d='M434 200 L442 174 L450 200Z' fill='%230d1d26'/%3E%3Cpath d='M448 200 L456 156 L464 200Z' fill='%230d1d26'/%3E%3Cpath d='M462 200 L470 170 L478 200Z' fill='%230d1d26'/%3E%3Cpath d='M476 200 L484 157 L492 200Z' fill='%230d1d26'/%3E%3Cpath d='M490 200 L498 171 L506 200Z' fill='%230d1d26'/%3E%3Cpath d='M504 200 L512 163 L520 200Z' fill='%230d1d26'/%3E%3Cpath d='M518 200 L526 174 L534 200Z' fill='%230d1d26'/%3E%3Cpath d='M532 200 L540 172 L548 200Z' fill='%230d1d26'/%3E%3Cpath d='M546 200 L554 168 L562 200Z' fill='%230d1d26'/%3E%3Cpath d='M560 200 L568 162 L576 200Z' fill='%230d1d26'/%3E%3Cpath d='M574 200 L582 170 L590 200Z' fill='%230d1d26'/%3E%3Cpath d='M588 200 L596 166 L604 200Z' fill='%230d1d26'/%3E%3Cpath d='M602 200 L610 163 L618 200Z' fill='%230d1d26'/%3E%3Cpath d='M616 200 L624 163 L632 200Z' fill='%230d1d26'/%3E%3Cpath d='M630 200 L638 159 L646 200Z' fill='%230d1d26'/%3E%3Cpath d='M644 200 L652 171 L660 200Z' fill='%230d1d26'/%3E%3Cpath d='M658 200 L666 171 L674 200Z' fill='%230d1d26'/%3E%3Cpath d='M672 200 L680 159 L688 200Z' fill='%230d1d26'/%3E%3Cpath d='M686 200 L694 160 L702 200Z' fill='%230d1d26'/%3E%3Cpath d='M700 200 L708 159 L716 200Z' fill='%230d1d26'/%3E%3Cpath d='M714 200 L722 159 L730 200Z' fill='%230d1d26'/%3E%3Cpath d='M728 200 L736 165 L744 200Z' fill='%230d1d26'/%3E%3Cpath d='M742 200 L750 172 L758 200Z' fill='%230d1d26'/%3E%3Cpath d='M756 200 L764 170 L772 200Z' fill='%230d1d26'/%3E%3Cpath d='M770 200 L778 171 L786 200Z' fill='%230d1d26'/%3E%3Cpath d='M784 200 L792 164 L800 200Z' fill='%230d1d26'/%3E%3Cpath d='M798 200 L806 166 L814 200Z' fill='%230d1d26'/%3E%3C/svg%3E") + ',linear-gradient(180deg,#0e1a2c 0%,#24405e 55%,#6f8fae 100%)' },
  lale: { name: tx('Lale bahçesi'), price: MANZARA_PRICE, fx: ['yaprak'], a: '#2c5a3a', b: '#0f2416', bg: SIL("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 200' preserveAspectRatio='none'%3E%3Cpath d='M0 200 L0 160 Q200 130 400 155 T800 150 L800 200Z' fill='%2318301c'/%3E%3Cpath d='M7.8 162.3 L7.8 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M7.8 157.8 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f2f2f2'/%3E%3Cpath d='M28.8 161.2 L28.8 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M28.8 154.6 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M45.7 166.7 L45.7 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M45.7 159.2 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M62.5 164.0 L62.5 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M62.5 157.9 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M80.1 157.2 L80.1 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M80.1 151.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M96.2 157.0 L96.2 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M96.2 150.6 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M113.5 166.1 L113.5 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M113.5 159.2 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M130.9 163.8 L130.9 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M130.9 158.8 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M145.5 165.5 L145.5 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M145.5 158.6 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23e2384d'/%3E%3Cpath d='M162.6 155.3 L162.6 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M162.6 147.9 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f2f2f2'/%3E%3Cpath d='M179.6 170.2 L179.6 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M179.6 162.7 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M196.1 154.3 L196.1 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M196.1 148.4 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M213.1 160.7 L213.1 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M213.1 153.7 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f2f2f2'/%3E%3Cpath d='M231.4 161.7 L231.4 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M231.4 157.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23b0263a'/%3E%3Cpath d='M250.1 169.0 L250.1 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M250.1 162.2 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23b0263a'/%3E%3Cpath d='M265.8 153.0 L265.8 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M265.8 147.6 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23b0263a'/%3E%3Cpath d='M285.6 169.3 L285.6 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M285.6 163.4 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23ff7a3d'/%3E%3Cpath d='M302.3 150.6 L302.3 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M302.3 145.7 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M314.6 154.0 L314.6 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M314.6 147.0 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23ff7a3d'/%3E%3Cpath d='M332.0 167.0 L332.0 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M332.0 160.5 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23ff7a3d'/%3E%3Cpath d='M350.8 159.4 L350.8 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M350.8 155.0 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M371.6 164.6 L371.6 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M371.6 158.5 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23e2384d'/%3E%3Cpath d='M389.9 159.7 L389.9 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M389.9 152.7 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M401.3 155.0 L401.3 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M401.3 149.0 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M422.9 156.3 L422.9 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M422.9 150.5 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f2f2f2'/%3E%3Cpath d='M435.0 169.5 L435.0 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M435.0 162.2 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M456.5 166.0 L456.5 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M456.5 160.3 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f2f2f2'/%3E%3Cpath d='M475.7 158.9 L475.7 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M475.7 154.0 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f2f2f2'/%3E%3Cpath d='M489.7 167.8 L489.7 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M489.7 161.5 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M509.0 152.9 L509.0 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M509.0 147.0 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M525.8 161.7 L525.8 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M525.8 155.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M541.4 160.9 L541.4 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M541.4 153.6 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23e2384d'/%3E%3Cpath d='M554.9 154.7 L554.9 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M554.9 147.8 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23e2384d'/%3E%3Cpath d='M575.7 161.1 L575.7 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M575.7 155.2 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23e2384d'/%3E%3Cpath d='M593.7 159.1 L593.7 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M593.7 154.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f2f2f2'/%3E%3Cpath d='M608.2 160.2 L608.2 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M608.2 154.2 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23ff7a3d'/%3E%3Cpath d='M625.2 161.8 L625.2 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M625.2 154.5 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M647.5 152.9 L647.5 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M647.5 148.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23ff7a3d'/%3E%3Cpath d='M658.6 159.4 L658.6 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M658.6 152.8 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23e2384d'/%3E%3Cpath d='M678.2 155.2 L678.2 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M678.2 148.3 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M699.2 153.5 L699.2 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M699.2 147.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23b0263a'/%3E%3Cpath d='M712.1 156.6 L712.1 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M712.1 149.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M728.2 170.3 L728.2 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M728.2 163.1 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23ff7a3d'/%3E%3Cpath d='M744.9 162.3 L744.9 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M744.9 157.4 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23f5b301'/%3E%3Cpath d='M764.3 160.1 L764.3 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M764.3 154.3 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3Cpath d='M780.9 150.3 L780.9 200.0' stroke='%232f6b2a' stroke-width='2'/%3E%3Cpath d='M780.9 145.8 q-7 -2 -7 -12 l3 4 l4 -6 l4 6 l3 -4 q0 10 -7 12Z' fill='%23d65db1'/%3E%3C/svg%3E") + ',linear-gradient(180deg,#14243e 0%,#2f5376 50%,#7fa7b8 80%,#e8c79a 100%)' },
  ege: { name: tx('Ege gün batımı'), price: MANZARA_PRICE, fx: ['marti', 'su'], a: '#a0503a', b: '#2a1830', bg: 'radial-gradient(circle at 70% 66%,#ffd690 0 3%,rgba(255,170,90,.35) 4%,transparent 16%),' + SIL("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 200' preserveAspectRatio='none'%3E%3Cpath d='M0 130 Q60 100 120 125 Q170 110 210 130Z M480 132 Q560 92 650 128 Q700 115 760 132Z' fill='%232a2440'/%3E%3Crect x='0' y='130' width='800' height='70' fill='%230f3c55'/%3E%3Cpath d='M560 132 L590 200 L530 200Z' fill='%23ffb070' opacity='.18'/%3E%3C/svg%3E") + ',linear-gradient(180deg,#221a3c 0%,#5a2c52 40%,#c2584a 70%,#ffb066 100%)' },
  kervan: { name: tx('Kervan gecesi'), price: MANZARA_PRICE, fx: ['yildiz', 'kayan'], a: '#3a2614', b: '#06060f', bg: SIL("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 200' preserveAspectRatio='none'%3E%3Cpath d='M0 200 L0 150 Q150 110 300 150 Q420 180 560 140 Q680 110 800 150 L800 200Z' fill='%233a2614'/%3E%3Cpath d='M0 200 L0 175 Q200 150 420 178 T800 172 L800 200Z' fill='%23241708'/%3E%3Cpath transform='translate(470 128) scale(1.1)' d='M0 18 q2 -10 8 -8 q4 -8 10 -2 q4 -6 8 0 q4 -2 6 -8 l3 0 l-2 10 q-3 4 -6 4 l0 12 l-2 0 l0 -10 l-14 0 l0 10 l-2 0 l0 -10 q-4 0 -6 -4Z' fill='%231a0f05'/%3E%3Cpath transform='translate(510 124) scale(1.1)' d='M0 18 q2 -10 8 -8 q4 -8 10 -2 q4 -6 8 0 q4 -2 6 -8 l3 0 l-2 10 q-3 4 -6 4 l0 12 l-2 0 l0 -10 l-14 0 l0 10 l-2 0 l0 -10 q-4 0 -6 -4Z' fill='%231a0f05'/%3E%3Cpath transform='translate(550 121) scale(1.1)' d='M0 18 q2 -10 8 -8 q4 -8 10 -2 q4 -6 8 0 q4 -2 6 -8 l3 0 l-2 10 q-3 4 -6 4 l0 12 l-2 0 l0 -10 l-14 0 l0 10 l-2 0 l0 -10 q-4 0 -6 -4Z' fill='%231a0f05'/%3E%3C/svg%3E") + ',linear-gradient(180deg,#05060f 0%,#141530 55%,#3e2c3a 85%,#6a4630 100%)' },
  v_saray: { name: tx('Saray salonu'), price: 0, vip: true, fx: ['mum', 'toz'], a: '#5c1420', b: '#140306', bg: 'radial-gradient(circle at 50% 50%,rgba(232,184,90,.14) 0 14%,transparent 15%) 0 0/60px 60px,radial-gradient(60% 40% at 50% 0%,rgba(255,210,130,.25),transparent 70%),' + ZG('#5c1420', '#140306') },
  v_obsidyen: { name: tx('Obsidyen ve altın'), price: 0, vip: true, fx: ['parilti', 'toz'], a: '#2a2622', b: '#000000', bg: 'linear-gradient(135deg,transparent 46%,rgba(232,184,90,.22) 49%,transparent 52%) 0 0/90px 90px,' + ZG('#2a2622', '#000') },
  v_zumrut: { name: tx('Zümrüt köşk'), price: 0, vip: true, fx: ['mum', 'toz'], a: '#0f5a47', b: '#021510', bg: 'radial-gradient(circle at 50% 50%,transparent 30%,rgba(232,184,90,.14) 31% 33%,transparent 34%) 0 0/70px 70px,' + ZG('#0f5a47', '#021510') }
};
// Görselli zeminler (kullanıcı, 26 Kasım 2026, "Tintema Zeminler 3D" paketi): yalnız görüntü üretimiyle yapılmış ve oyunda iyi duran 9 zemin.
// Paketteki öteki 11 zemin düz/prosedürel çıktığı için mevcut canlı CSS zeminleri korundu. Hareket (fx) yine oyunun kendisi.
[['ceviz', 'img/zemin/zemin_ceviz.webp'], ['cuha', 'img/zemin/zemin_cuha.webp'], ['cini', 'img/zemin/zemin_cini.webp'], ['damask', 'img/zemin/zemin_damask.webp'], ['deniz', 'img/zemin/zemin_deniz.webp'],
  ['kahve', 'img/zemin/zemin_kahve.webp'], ['v_obsidyen', 'img/zemin/zemin_v_obsidyen.webp'], ['v_saray', 'img/zemin/zemin_v_saray.webp'], ['v_zumrut', 'img/zemin/zemin_v_zumrut.webp']].forEach(a => { if (ZEM[a[0]]) ZEM[a[0]].img = a[1]; });
let tryRack = null;   // denenen özel ıstaka (kaydedilmez; uygulama kapanınca biter)
// Teşvik: oyuncuyu gerçek bilgiyle yüreklendiren ödüller ve mesajlar. Hepsi doğru veriye dayanır:
// sahte geri sayım, sahte kıtlık, gizlice ayarlanan rakip yoktur.
const STREAK = { step: 3, max: 15 };   // seri bonusu: üst üste her galibiyet ödüle +%3 ekler, en çok +%15
const DAILY = [null, { akce: 20, inci: 1 }, { akce: 30, inci: 1 }, { akce: 40, inci: 2 }, { akce: 60, inci: 2 }, { akce: 80, inci: 3 }, { akce: 100, inci: 3 }, { akce: 150, inci: 5 }];
const SOLACE = { after: 3, pct: 25, min: 20 };   // üst üste 3 kayıptan sonra teselli kesesi: son girişin %25'i
const PRAISE = { top: [tx('Masadaki en iyi hamleyi buldun.'), tx('Bundan iyisi yoktu.'), tx('Usta işi: en yüksek puanlı hamle.')], good: [tx('Güçlü hamle.'), tx('İyi gördün.'), tx('Sağlam hamle.')] };
const SPOT_LABEL = { p5: '+5', p10: '+10', x2: '×2' };
const AI_NAME = { kolay: tx('acemi'), normal: tx('dengeli'), zor: tx('usta') };
// ---------- Özel masalar: Harf, Yedili, Takım ----------
// Harf masasının sözlüğü: A–G harfleriyle yazılan üç harfli kelimeler. Türkçede bu harflerle az kelime çıkar; sıra bonusu (ABC, BCD …) dilden bağımsızdır.
// Taşın rakamları saat yönünde küçükten büyüğe dizilidir; bu yüzden taş yalnız bu sıranın döndürülmüşlerini okuyabilir (A-D-A olur, B-E-D olamaz).
// Sözlükte yalnız okunabilen kelimeler tutulur: KELIMELER bunu denetler. Harf masası A–F'dir.
const KELIME_DIL = { tr: ['ABA', 'ADA', 'EBE'], en: ['ACE', 'ADD', 'BEE', 'CAB', 'DAB', 'DAD', 'EBB', 'FAD', 'FEE'] };
const okunur = w => { const v = [...w].map(c => HARFLER.indexOf(c)), s = v.slice().sort((a, b) => a - b); return [0, 1, 2].some(r => v.every((x, q) => x === s[(q + r) % 3])); };
const KELIMELER = () => (KELIME_DIL[I18N.lang] || KELIME_DIL.en).filter(okunur);
const LETTERS = 'ABCDEFG';
let labOverride = null;   // Şekillerim: kayıtlı görüntü kendi harf ayarıyla çizilir
// Taşların üstü (kullanıcı, 21 Kasım 2026: "harfler ve semboller de başlangıç seviyesinde olsun; sonra kurala bağlarız"):
// 0 rakam, 1 harf, 2 sembol. Harf masasında hep harf; alıştırmada ve Basit ligde oyuncu seçer (G.yuz). Şimdilik yalnız görünüş: kural ve puan aynı.
// Çintemani yazısı (kullanıcı, 22 Kasım 2026: "kendimize ait bir sembol dili oluşturalım"): her işaret çintemani motifinden türer ve yaprak sayısı değerine eşittir.
// 0 halka, 1 damla, 2 çift yaprak, 3 çintemani (üç benek), 4 yonca, 5 karanfil, 6 gül. Birim kare içinde (-1..1) çizilir; glyph() ölçekler.
// v51 (kullanıcı, 22 Kasım 2026: "sembolleri birbirinden daha ayırt edici hale getir"): her değer ayrı bir biçim, değer yine sayılarak okunur:
// 0 halka (köşesiz), 1 damla (bir uç), 2 hilal (iki boynuz), 3 çintemani (üç benek), 4 baklava (dört köşe), 5 yıldız (beş kol), 6 altıgen (altı köşe).
// Yuvarlak aile 0-2 eğri biçimler, köşeli aile 4-6 sivri biçimler; çintemani ikisine de girer (Sembol masasının aile bonusu).
const SYM_NAME = [tx('halka'), tx('damla'), tx('hilal'), tx('çintemani'), tx('baklava'), tx('yıldız'), tx('altıgen')];
const symF = x => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3);
function symEll(cx, cy, rx, ry, deg, rev) {   // döndürülmüş elips, tek yol; rev: ters yön (delik)
  const a = deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), p = (x, y) => symF(cx + x * c - y * sn) + ' ' + symF(cy + x * sn + y * c), f = rev ? 0 : 1;
  return 'M' + p(0, -ry) + 'A' + rx + ' ' + ry + ' ' + deg + ' 1 ' + f + ' ' + p(0, ry) + 'A' + rx + ' ' + ry + ' ' + deg + ' 1 ' + f + ' ' + p(0, -ry) + 'Z';
}
function symPoly(n, r, r2, rev, rot) {   // düzgün çokgen ya da yıldız (r2: iç yarıçap)
  const pts = []; const m = r2 ? 2 * n : n;
  for (let k = 0; k < m; k++) { const a = (rot || 0) - Math.PI / 2 + k * 2 * Math.PI / m, rr = r2 && k % 2 ? r2 : r; pts.push(symF(rr * Math.cos(a)) + ' ' + symF(rr * Math.sin(a))); }
  if (rev) pts.reverse();
  return 'M' + pts.join('L') + 'Z';
}
const SYM = [
  symEll(0, 0, 0.7, 0.7, 0) + symEll(0, 0, 0.4, 0.4, 0, true),
  'M0 -1C.45 -.4 .58 0 .58 .32A.58 .58 0 1 1 -.58 .32C-.58 0 -.45 -.4 0 -1Z',
  'M.3 -.72A.78 .78 0 1 0 .3 .72A.58 .58 0 1 1 .3 -.72Z',
  symEll(0, -0.52, 0.38, 0.38, 0) + symEll(-0.48, 0.32, 0.38, 0.38, 0) + symEll(0.48, 0.32, 0.38, 0.38, 0),
  'M0 -.95L.78 0L0 .95L-.78 0Z' + 'M0 -.42L-.34 0L0 .42L.34 0Z',
  symPoly(5, 0.98, 0.42),
  symPoly(6, 0.9, 0) + symEll(0, 0, 0.36, 0.36, 0, true)
];
// Karışık masa: her köşedeki değer rakam, harf ya da işaretle yazılır. Seçim taşa ve değere bağlıdır: aynı taş elde de masada da aynı görünür.
const mixMode = (vals, v) => { const key = vals.slice().sort((a, b) => a - b).join('') + ':' + v; let h = 7; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0; return h % 3; };
const yuzOk = (train, k) => !!train || !!(STAGES[k] && !STAGES[k].ozel);   // alıştırma ve bütün düz seviyeler; özel masalar kendi yüzünü kullanır
// Taş yüzlerinin açılma sırası (kullanıcı, 25 Kasım 2026: "önce harfleri, sonra sayıları, sonra renkleri, en son simgeleri açabilsin; zorluk
// seviyelerine yerleştir; ödeme tutarına göre de açılabilsin"): Harf baştan açık; Rakam Orta lig (Seviye 4), Renk Zor lig (Seviye 7),
// Çintemani yazısı Usta lig (Seviye 10). Beklemek istemeyen inciyle hemen açar; kulüp üyesine hepsi açık.
const YUZ_SIRA = [1, 0, 4, 2];
const YUZ_KILIT = { 1: { k: 0, inci: 0 }, 0: { k: 4, inci: 30 }, 4: { k: 7, inci: 60 }, 2: { k: 10, inci: 100 } };
const YUZ_AD = () => ({ 1: tx('Harf'), 0: tx('Rakam'), 4: tx('Renk'), 2: tx('Çintemani yazısı') });
function yuzAcik(m) { const L = YUZ_KILIT[m]; return !!L && (!L.k || !!CFG.HEPSI_ACIK || isMember() || (progress.kmax || 1) >= L.k || (progress.yuzler || []).indexOf(m) >= 0); }
function yuzSecili() { const v = settings.yuz == null || settings.yuz === '' ? 1 : +settings.yuz; return yuzAcik(v) ? v : YUZ_SIRA.filter(yuzAcik).pop(); }   // seçilen kilitliyse açık olanların en sonuncusu
function faceMode() { if (labOverride != null) return +labOverride; if (!G) return 0; const r = rulesOf(G); return r.letters ? 1 : r.sembol ? 2 : r.karisik ? 3 : (G.yuz === 1 || G.yuz === 2 || G.yuz === 4 ? G.yuz : 0); }
function lab(v) { const m = faceMode(); return m === 1 ? LETTERS[v] : m === 2 ? SYM_NAME[v] : m === 4 ? RENK_AD[v] : v; }   // karışık masada (3) ekran okuyucu rakamı okur
// Renk taşları (kullanıcı, 25 Kasım 2026: "renklerden oluşan taşlar yapalım"): 0 beyaz, 1 kırmızı, 2 sarı, 3 yeşil, 4 mavi, 5 mor, 6 turuncu (yedi masa).
// Renk körlüğünde ayırt edilsin diye parlaklıklar da farklı seçildi; zorlanan oyuncu rakama döner.
const RENK = ['#f4efe4', '#d6352b', '#f2c230', '#2e9e4f', '#2a6fd6', '#7b3fb5', '#ef7d22'];
const RENK_AD = [tx('beyaz'), tx('kırmızı'), tx('sarı'), tx('yeşil'), tx('mavi'), tx('mor'), tx('turuncu')];
function glyph(v, cls, x, y, fs, vals) {
  let m = faceMode(); if (m === 3) m = vals ? mixMode(vals, v) : 0;
  if (m === 4 && !/\btdm\b/.test(cls)) return '';   // renkli sette boncuğun kendisi renk taşıdır (boncuk() rengi RENK'ten alır)
  if (m === 4) {   // renksiz yuvada renk taşı: parlak cam boncuk
    const r = (fs * 0.46).toFixed(1), c = RENK[v] || RENK[0];
    return '<g class="td gem" transform="translate(' + x + ' ' + y + ')"><circle r="' + r + '" fill="' + c + '" stroke="rgba(0,0,0,.35)" stroke-width="' + (fs * 0.035).toFixed(2) + '"/>'
      + '<circle class="btx" r="' + r + '" fill="url(#gBeadTex)"/><circle r="' + r + '" fill="url(#gBead)"/><circle r="' + r + '" fill="url(#gCaus)"/>'
      + '<circle r="' + (r * 0.84).toFixed(1) + '" fill="none" stroke="url(#gRim)" stroke-width="' + (r * 0.1).toFixed(2) + '"/>'
      + '<ellipse rx="' + (r * 0.32).toFixed(1) + '" ry="' + (r * 0.18).toFixed(1) + '" cx="' + (-r * 0.34).toFixed(1) + '" cy="' + (-r * 0.42).toFixed(1) + '" transform="rotate(-32 ' + (-r * 0.34).toFixed(1) + ' ' + (-r * 0.42).toFixed(1) + ')" fill="url(#gSpec)"/></g>';
  }
  if (m === 2) return '<path class="td sym ' + cls + '" d="' + SYM[v] + '" transform="translate(' + x + ' ' + y + ') scale(' + (fs * 0.44).toFixed(2) + ')"/>';
  return '<text class="td ' + cls + '" x="' + x + '" y="' + y + '" dy=".35em" font-size="' + fs.toFixed(1) + '">' + (m === 1 ? LETTERS[v] : v) + '</text>';
}
const isOzel = k => !!(STAGES[k] && STAGES[k].ozel);
function yaziNot(y) {
  return y.kind === 'kelime' ? tx('Kelime: {0} (+{1})', y.w, y.n) : y.kind === 'sira' ? tx('Alfabe sırası: {0} (+{1})', y.w, y.n)
    : y.w === 'c' ? tx('Köşeli aile: üç işaret aynı aileden (+{0})', y.n) : tx('Yuvarlak aile: üç işaret aynı aileden (+{0})', y.n);
}
const katOpen = k => !!STAGES[k] && (STAGES[k].ozel ? progress.kmax >= STAGES[k].need : k <= progress.kmax);
const OZEL_INFO = { harf: tx('Rakam yerine harf: A–F, renksiz; kelime ve sıra bonusu'), yedi: tx('Yedi rakam (0–6), 84 taş'), takim: tx('2\'ye 2: ortağınla iki rakibe karşı'), sembol: tx('Çintemani yazısı; aile bonusu'), karisik: tx('Her köşede rakam, harf ya da işaret') };
const OZEL_NO = { harf: 'A–F', yedi: '0–6', takim: '2:2', sembol: '✿', karisik: '1·A·✿' };
const SIDE_NAME = () => G.teams ? [tx('Takımın'), tx('Rakip takım')] : [G.players[0].name, G.players[1].name];
function sideClock(k) { return G.teams ? G.clock.reduce((a, c, q) => a + (G.teams[q] === k ? c : 0), 0) : G.clock[k]; }
const fmt = n => Number(n).toLocaleString(I18N.locale);
const INCI = { start: 5, motif: 1, win: 3, hint: 1, time: 1, timeSec: 15 };
const DROP_MS = 500;      // taşın masaya iniş süresi (app.css içindeki drop ve shin ile aynı)
const TILE_DEPTH = 0.12;   // taş kalınlığı, kenar uzunluğuna oran
// fx: taşın yüzüne binen malzeme dokusu (index.html içindeki #fx-... tanımları). Yalnızca görünüş; oyuna etkisi yok.
const LUKS_PRICE = 80;
const RESIM_PRICE = 100;   // resimli (sahneli) taşlar
const SETS = {
  iznik: { name: tx('İznik'), desc: tx('Kobalt, turkuaz, mercan'), price: 0 },
  gece: { name: tx('Gece çinisi'), desc: tx('Lacivert sır, parlak benekler'), price: 20 },
  gul: { name: tx('Gül bahçesi'), desc: tx('Gül kurusu ve turuncu'), price: 20 },
  mermer: { name: tx('Marmara mermeri'), desc: tx('Damarlı beyaz mermer'), price: 60, fx: 'mermer', premium: true },
  sedef: { name: tx('Sedef kakma'), desc: tx('Işıkta renk değiştiren sedef'), price: 60, fx: 'sedef', premium: true },
  zumrut: { name: tx('Zümrüt ve altın'), desc: tx('Koyu yeşil sır, altın varak'), price: 60, fx: 'zumrut', premium: true },
  // Biçim koleksiyonu (kullanıcı, 22 Kasım 2026): kare, altıgen, dikdörtgen taşlar için lüks setler; her biçimde kullanılır, çarşıda kendi biçimiyle görünür.
  // img: ChatGPT'den gelecek doku (img/tas/<id>.webp, kare, dikişsiz). Tanımlanınca vektör dokunun yerine geçer.
  lapis: { name: tx('Lacivert taşı'), desc: tx('Lapis lazuli, altın pirit benekleri'), price: LUKS_PRICE, fx: 'lapis', premium: true, bicim: 'kare' },
  malakit: { name: tx('Malakit'), desc: tx('Halka halka yeşil damarlar'), price: LUKS_PRICE, fx: 'malakit', premium: true, bicim: 'kare' },
  oniks: { name: tx('Siyah oniks'), desc: tx('Kara taş, altın damar'), price: LUKS_PRICE, fx: 'oniks', premium: true, bicim: 'kare' },
  kehribar: { name: tx('Kehribar'), desc: tx('Işığı içinde tutan bal rengi'), price: LUKS_PRICE, fx: 'kehribar', premium: true, bicim: 'alti' },
  ametist: { name: tx('Ametist'), desc: tx('Mor kristal yüzeyler'), price: LUKS_PRICE, fx: 'ametist', premium: true, bicim: 'alti' },
  gulkuvars: { name: tx('Gül kuvars'), desc: tx('Pembe, sütlü kristal'), price: LUKS_PRICE, fx: 'gulkuvars', premium: true, bicim: 'alti' },
  cevizp: { name: tx('Ceviz ve pirinç'), desc: tx('Ceviz damarı, pirinç kenar'), price: LUKS_PRICE, fx: 'cevizp', premium: true, bicim: 'tugla' },
  karbon: { name: tx('Karbon ve krom'), desc: tx('Örgü karbon, krom kenar'), price: LUKS_PRICE, fx: 'karbon', premium: true, bicim: 'tugla' },
  patina: { name: tx('Bakır patina'), desc: tx('Yeşillenmiş eski bakır'), price: LUKS_PRICE, fx: 'patina', premium: true, bicim: 'tugla' },
  // Resimli taşlar (kullanıcı, 25 Kasım 2026, ChatGPT paketi "Tintema 3D Motif Manzara Araç"): kendi biçimine özel sahneli taşlar.
  // img: oyunda yüze binen görsel (kenar ve kalınlık oyunun kendi çizimi); vitrin: mağaza görseli. resim: rakamların arkasına okunurluk halesi.
  rs_iznik: { name: tx('İznik lale motifi'), desc: tx('Fildişi sır, kobalt ve mercan lale'), price: RESIM_PRICE, fx: 'rs_iznik', img: 'img/tas/rs_iznik.webp', vitrin: 'img/tas/rs_iznik_vitrin.webp', premium: true, resim: true, bicim: 'tri' },
  rs_kapadokya: { name: tx('Kapadokya gün batımı'), desc: tx('Peri bacaları ve balonlar'), price: RESIM_PRICE, fx: 'rs_kapadokya', img: 'img/tas/rs_kapadokya.webp', vitrin: 'img/tas/rs_kapadokya_vitrin.webp', premium: true, resim: true, bicim: 'kare' },
  rs_taksi: { name: tx('İstanbul klasik taksi'), desc: tx('Kız Kulesi önünde sarı taksi'), price: RESIM_PRICE, fx: 'rs_taksi', img: 'img/tas/rs_taksi.webp', vitrin: 'img/tas/rs_taksi_vitrin.webp', premium: true, resim: true, bicim: 'tugla' },
  rs_yelkenli: { name: tx('Dağ gölü ve yelkenli'), desc: tx('Karlı dağ, çam ve yelken'), price: RESIM_PRICE, fx: 'rs_yelkenli', img: 'img/tas/rs_yelkenli.webp', vitrin: 'img/tas/rs_yelkenli_vitrin.webp', premium: true, resim: true, bicim: 'alti' },
  // Toplu paket (26 Kasım 2026): 40 resimli taş (4 biçim × 10) ve 40 kristal portre. kol: mağaza bölümü. hold: listelenmez (kristal dikdörtgenler yarısı bulanık kopya, yeniden üretilecek).
  rt_tri01: { name: tx('İznik çinisi ve laleler'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri01', img: 'img/tas/rt_tri01.webp', vitrin: 'img/tas/rt_tri01_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri02: { name: tx('Kapadokya balonları'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri02', img: 'img/tas/rt_tri02.webp', vitrin: 'img/tas/rt_tri02_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri03: { name: tx('İstanbul taksisi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri03', img: 'img/tas/rt_tri03.webp', vitrin: 'img/tas/rt_tri03_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri04: { name: tx('Ay ışığı ve dağlar'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri04', img: 'img/tas/rt_tri04.webp', vitrin: 'img/tas/rt_tri04_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri05: { name: tx('Murano camı'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri05', img: 'img/tas/rt_tri05.webp', vitrin: 'img/tas/rt_tri05_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri06: { name: tx('Buharlı tren'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri06', img: 'img/tas/rt_tri06.webp', vitrin: 'img/tas/rt_tri06_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri07: { name: tx('Koi ve kintsugi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri07', img: 'img/tas/rt_tri07.webp', vitrin: 'img/tas/rt_tri07_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri08: { name: tx('Safari gün batımı'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri08', img: 'img/tas/rt_tri08.webp', vitrin: 'img/tas/rt_tri08_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri09: { name: tx('Alpler teleferiği'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri09', img: 'img/tas/rt_tri09.webp', vitrin: 'img/tas/rt_tri09_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_tri10: { name: tx('Fütüristik spor otomobil'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_tri10', img: 'img/tas/rt_tri10.webp', vitrin: 'img/tas/rt_tri10_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tri' },
  rt_sq01: { name: tx('Afrika savanası ve filler'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq01', img: 'img/tas/rt_sq01.webp', vitrin: 'img/tas/rt_sq01_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq02: { name: tx('Ege adası ve begonviller'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq02', img: 'img/tas/rt_sq02.webp', vitrin: 'img/tas/rt_sq02_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq03: { name: tx('Kuzey ışıkları ve Viking gemisi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq03', img: 'img/tas/rt_sq03.webp', vitrin: 'img/tas/rt_sq03_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq04: { name: tx('Art Nouveau tavus kuşu'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq04', img: 'img/tas/rt_sq04.webp', vitrin: 'img/tas/rt_sq04_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq05: { name: tx('Koi balıkları ve lotus'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq05', img: 'img/tas/rt_sq05.webp', vitrin: 'img/tas/rt_sq05_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq06: { name: tx('Tropik şelale ve papağanlar'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq06', img: 'img/tas/rt_sq06.webp', vitrin: 'img/tas/rt_sq06_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq07: { name: tx('Fas avlusu ve çeşme'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq07', img: 'img/tas/rt_sq07.webp', vitrin: 'img/tas/rt_sq07_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq08: { name: tx('Altın astronomi küresi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq08', img: 'img/tas/rt_sq08.webp', vitrin: 'img/tas/rt_sq08_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq09: { name: tx('Antik Mısır ve piramitler'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq09', img: 'img/tas/rt_sq09.webp', vitrin: 'img/tas/rt_sq09_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_sq10: { name: tx('Geleceğin maglev treni'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_sq10', img: 'img/tas/rt_sq10.webp', vitrin: 'img/tas/rt_sq10_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'kare' },
  rt_rect01: { name: tx('Viking gemisi ve kuzey ışıkları'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect01', img: 'img/tas/rt_rect01.webp', vitrin: 'img/tas/rt_rect01_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect02: { name: tx('Fütüristik maglev'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect02', img: 'img/tas/rt_rect02.webp', vitrin: 'img/tas/rt_rect02_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect03: { name: tx('Alplerde gece ekspresi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect03', img: 'img/tas/rt_rect03.webp', vitrin: 'img/tas/rt_rect03_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect04: { name: tx('Venedik gondol'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect04', img: 'img/tas/rt_rect04.webp', vitrin: 'img/tas/rt_rect04_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect05: { name: tx('Çöl kervanı'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect05', img: 'img/tas/rt_rect05.webp', vitrin: 'img/tas/rt_rect05_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect06: { name: tx('Japon bahçesi ve hızlı tren'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect06', img: 'img/tas/rt_rect06.webp', vitrin: 'img/tas/rt_rect06_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect07: { name: tx('Tropik koyda yelkenli'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect07', img: 'img/tas/rt_rect07.webp', vitrin: 'img/tas/rt_rect07_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect08: { name: tx('Neon şehirde taksi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect08', img: 'img/tas/rt_rect08.webp', vitrin: 'img/tas/rt_rect08_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect09: { name: tx('Sonbahar treni'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect09', img: 'img/tas/rt_rect09.webp', vitrin: 'img/tas/rt_rect09_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_rect10: { name: tx('Yörüngede uzay mekiği'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_rect10', img: 'img/tas/rt_rect10.webp', vitrin: 'img/tas/rt_rect10_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'tugla' },
  rt_hex01: { name: tx('Japon kintsugi gecesi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex01', img: 'img/tas/rt_hex01.webp', vitrin: 'img/tas/rt_hex01_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex02: { name: tx('Maya yeşim tapınağı'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex02', img: 'img/tas/rt_hex02.webp', vitrin: 'img/tas/rt_hex02_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex03: { name: tx('Kuzey ışıkları Viking gemisi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex03', img: 'img/tas/rt_hex03.webp', vitrin: 'img/tas/rt_hex03_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex04: { name: tx('Art Nouveau tavus kuşu'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex04', img: 'img/tas/rt_hex04.webp', vitrin: 'img/tas/rt_hex04_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex05: { name: tx('Japon koi ve lotus'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex05', img: 'img/tas/rt_hex05.webp', vitrin: 'img/tas/rt_hex05_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex06: { name: tx('Tropik şelale ve papağanlar'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex06', img: 'img/tas/rt_hex06.webp', vitrin: 'img/tas/rt_hex06_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex07: { name: tx('Fas riadı ve çeşme'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex07', img: 'img/tas/rt_hex07.webp', vitrin: 'img/tas/rt_hex07_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex08: { name: tx('Altın gök küresi'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex08', img: 'img/tas/rt_hex08.webp', vitrin: 'img/tas/rt_hex08_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex09: { name: tx('Antik Mısır ve piramitler'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex09', img: 'img/tas/rt_hex09.webp', vitrin: 'img/tas/rt_hex09_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  rt_hex10: { name: tx('Neon maglev geleceği'), desc: tx('Resimli taş'), price: RESIM_PRICE, fx: 'rt_hex10', img: 'img/tas/rt_hex10.webp', vitrin: 'img/tas/rt_hex10_vitrin.webp', premium: true, resim: true, kol: 'resim', bicim: 'alti' },
  kp_tri01: { name: tx('Antik Nil'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri01', img: 'img/tas/kp_tri01.webp', vitrin: 'img/tas/kp_tri01_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri02: { name: tx('Samuray'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri02', img: 'img/tas/kp_tri02.webp', vitrin: 'img/tas/kp_tri02_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri03: { name: tx('And Dağları'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri03', img: 'img/tas/kp_tri03.webp', vitrin: 'img/tas/kp_tri03_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri04: { name: tx('Akan bilgesi'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri04', img: 'img/tas/kp_tri04.webp', vitrin: 'img/tas/kp_tri04_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri05: { name: tx('Tapınak dansçısı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri05', img: 'img/tas/kp_tri05.webp', vitrin: 'img/tas/kp_tri05_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri06: { name: tx('Kutup büyüsü'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri06', img: 'img/tas/kp_tri06.webp', vitrin: 'img/tas/kp_tri06_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri07: { name: tx('Arabistan tüccarı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri07', img: 'img/tas/kp_tri07.webp', vitrin: 'img/tas/kp_tri07_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri08: { name: tx('Pasifik yolcusu'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri08', img: 'img/tas/kp_tri08.webp', vitrin: 'img/tas/kp_tri08_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri09: { name: tx('Avrupa çiçekleri'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri09', img: 'img/tas/kp_tri09.webp', vitrin: 'img/tas/kp_tri09_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_tri10: { name: tx('Dağ manastırı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_tri10', img: 'img/tas/kp_tri10.webp', vitrin: 'img/tas/kp_tri10_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tri' },
  kp_sq01: { name: tx('Güney Asya'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq01', img: 'img/tas/kp_sq01.webp', vitrin: 'img/tas/kp_sq01_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq02: { name: tx('Japon yaşlısı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq02', img: 'img/tas/kp_sq02.webp', vitrin: 'img/tas/kp_sq02_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq03: { name: tx('Afrika takıları'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq03', img: 'img/tas/kp_sq03.webp', vitrin: 'img/tas/kp_sq03_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq04: { name: tx('Çorak çöl'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq04', img: 'img/tas/kp_sq04.webp', vitrin: 'img/tas/kp_sq04_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq05: { name: tx('And gençliği'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq05', img: 'img/tas/kp_sq05.webp', vitrin: 'img/tas/kp_sq05_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq06: { name: tx('Kutup ninesi'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq06', img: 'img/tas/kp_sq06.webp', vitrin: 'img/tas/kp_sq06_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq07: { name: tx('Osmanlı sanatı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq07', img: 'img/tas/kp_sq07.webp', vitrin: 'img/tas/kp_sq07_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq08: { name: tx('Karayip müzisyeni'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq08', img: 'img/tas/kp_sq08.webp', vitrin: 'img/tas/kp_sq08_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq09: { name: tx('Dağ bilgesi'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq09', img: 'img/tas/kp_sq09.webp', vitrin: 'img/tas/kp_sq09_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_sq10: { name: tx('Latin çiçekleri'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_sq10', img: 'img/tas/kp_sq10.webp', vitrin: 'img/tas/kp_sq10_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'kare' },
  kp_rect01: { name: tx('DJ portresi'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect01', img: 'img/tas/kp_rect01.webp', vitrin: 'img/tas/kp_rect01_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect02: { name: tx('Yüzücü'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect02', img: 'img/tas/kp_rect02.webp', vitrin: 'img/tas/kp_rect02_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect03: { name: tx('Uzay kâşifi'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect03', img: 'img/tas/kp_rect03.webp', vitrin: 'img/tas/kp_rect03_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect04: { name: tx('Punk sanatçı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect04', img: 'img/tas/kp_rect04.webp', vitrin: 'img/tas/kp_rect04_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect05: { name: tx('Kelt druid'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect05', img: 'img/tas/kp_rect05.webp', vitrin: 'img/tas/kp_rect05_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect06: { name: tx('Holografik mimar'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect06', img: 'img/tas/kp_rect06.webp', vitrin: 'img/tas/kp_rect06_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect07: { name: tx('İznik portresi'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect07', img: 'img/tas/kp_rect07.webp', vitrin: 'img/tas/kp_rect07_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect08: { name: tx('Tenisçi'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect08', img: 'img/tas/kp_rect08.webp', vitrin: 'img/tas/kp_rect08_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect09: { name: tx('Mezopotamya'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect09', img: 'img/tas/kp_rect09.webp', vitrin: 'img/tas/kp_rect09_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_rect10: { name: tx('Siberpunk tamirci'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_rect10', img: 'img/tas/kp_rect10.webp', vitrin: 'img/tas/kp_rect10_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'tugla', hold: true },
  kp_hex01: { name: tx('Japon baharı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex01', img: 'img/tas/kp_hex01.webp', vitrin: 'img/tas/kp_hex01_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex02: { name: tx('Çöl yolcusu'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex02', img: 'img/tas/kp_hex02.webp', vitrin: 'img/tas/kp_hex02_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex03: { name: tx('Akan takıları'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex03', img: 'img/tas/kp_hex03.webp', vitrin: 'img/tas/kp_hex03_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex04: { name: tx('And dokuması'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex04', img: 'img/tas/kp_hex04.webp', vitrin: 'img/tas/kp_hex04_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex05: { name: tx('Yaşlı bilge'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex05', img: 'img/tas/kp_hex05.webp', vitrin: 'img/tas/kp_hex05_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex06: { name: tx('Pasifik kıyısı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex06', img: 'img/tas/kp_hex06.webp', vitrin: 'img/tas/kp_hex06_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex07: { name: tx('Kutup kararı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex07', img: 'img/tas/kp_hex07.webp', vitrin: 'img/tas/kp_hex07_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex08: { name: tx('Doğu Asya'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex08', img: 'img/tas/kp_hex08.webp', vitrin: 'img/tas/kp_hex08_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex09: { name: tx('Gece sarayı'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex09', img: 'img/tas/kp_hex09.webp', vitrin: 'img/tas/kp_hex09_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  kp_hex10: { name: tx('Orman yolcusu'), desc: tx('Kristal portre'), price: RESIM_PRICE, fx: 'kp_hex10', img: 'img/tas/kp_hex10.webp', vitrin: 'img/tas/kp_hex10_vitrin.webp', premium: true, resim: true, kol: 'kristal', bicim: 'alti' },
  // Yılbaşı takımı (kullanıcı, 27 Kasım 2026): kırmızı simli gövde, altın çerçeve, karlı kenar. Üçgen (kar tanesi) ve kare (karlı ev) geldi; altıgen (Noel ağacı) ve dikdörtgen (kardan adam) bekleniyor.
  yb_tri: { name: tx('Yılbaşı: kar tanesi'), desc: tx('Kırmızı sim, altın çerçeve, karlı kenar'), price: RESIM_PRICE, fx: 'yb_tri', img: 'img/tas/yb_tri.webp', vitrin: 'img/tas/yb_tri_vitrin.webp', premium: true, resim: true, kol: 'yilbasi', bicim: 'tri' },
  yb_sq: { name: tx('Yılbaşı: karlı ev'), desc: tx('Kırmızı sim, altın çerçeve, karlı kenar'), price: RESIM_PRICE, fx: 'yb_sq', img: 'img/tas/yb_sq.webp', vitrin: 'img/tas/yb_sq_vitrin.webp', premium: true, resim: true, kol: 'yilbasi', bicim: 'kare' },
  // RENKLI-SETLER:BAS (tools/renkli-taslar.py yazar)
  r01: { name: tx('İznik Fildişi'), price: 40, renk: true },
  r02: { name: tx('Safir Lacivert'), price: 40, renk: true, shape: ['hex', 'hex', 'hex'] },
  r03: { name: tx('Yeşim Sır'), price: 40, renk: true, shape: ['octagon', 'octagon', 'octagon'] },
  r04: { name: tx('Mercan Seramik'), price: 40, renk: true, shape: ['cushion', 'cushion', 'cushion'] },
  r05: { name: tx('Erguvan Sedef'), price: 40, renk: true, shape: ['diamond', 'diamond', 'diamond'] },
  r06: { name: tx('Obsidyen Bakır'), price: 40, renk: true, shape: ['teardrop', 'teardrop', 'teardrop'] },
  r07: { name: tx('Buz Porselen'), price: 40, renk: true, shape: ['triangle', 'triangle', 'triangle'] },
  r08: { name: tx('Günbatımı Kehribar'), price: 40, renk: true, shape: ['oval', 'oval', 'oval'] },
  r09: { name: tx('Opal Bahçe'), price: 40, renk: true, shape: ['hex', 'dome', 'diamond'] },
  r10: { name: tx('Deniz Camgöbeği'), price: 40, renk: true, shape: ['pentagon', 'pentagon', 'pentagon'] },
  r11: { name: tx('Gece Mercanı'), price: 40, renk: true, shape: ['marquise', 'marquise', 'marquise'] },
  r12: { name: tx('Toprak Karışımı'), price: 40, renk: true, shape: ['dome', 'hex', 'cushion'] }
  // RENKLI-SETLER:SON
};
const freshProgress = () => ({ kmax: 1, akce: AKCE.start, inci: INCI.start, xp: 0, games: 0, sets: ['iznik'], set: 'iznik', racks: ['ceviz'], rack: 'ceviz', tables: ['cini'], table: 'cini', adDay: '', adN: 0, adAt: -99, streak: 0, lstreak: 0, dayLast: '', dayN: 0 });
let progress = freshProgress();
// ---------- Kayıt güvenliği ----------
// İlerleme ve süren oyun imzalı yazılır: dosyayı elle değiştiren (inci, akçe, puan yazan) kaydı geçersiz kılar, oyun son sağlam yedeğe döner.
// İmza telefonda hesaplanır; kararlı birini durdurmaz, kesin denetim sunucu ister. Amaç kolay yolu kapatmaktır.
const SIG_SALT = 'tintema\u00b7cini\u00b737', P_KEY = 'cintemani-ilerleme', P_BAK = 'cintemani-ilerleme-y';
function sigOf(str) {
  const t = SIG_SALT + str.length + str + SIG_SALT; let a = 5381, b = 52711;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = ((a * 33) ^ c) >>> 0; b = (Math.imul(b, 31) + c * (i % 7 + 1)) >>> 0; }
  return a.toString(36) + '-' + b.toString(36);
}
function readSigned(key) {
  let raw = null; try { raw = localStorage.getItem(key); } catch (err) {}
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (d && typeof d.j === 'string' && typeof d.s === 'string') return sigOf(d.j) === d.s ? { ok: JSON.parse(d.j) } : { bad: true };
    if (d && typeof d === 'object') return { old: d };
  } catch (err) {}
  return { bad: true };
}
function writeSigned(key, obj) { const j = JSON.stringify(obj); localStorage.setItem(key, JSON.stringify({ s: sigOf(j), j })); }
let saveWarn = false, progLoaded = false, bakAt = 0, tSaved = 0;
// Tek yönlü saat: oyun gördüğü en ileri zamanı saklar. Telefonun saati geri alınsa da oyunun saati geri gitmez
// (günlük hediye ve günlük reklam sınırı böyle yenilenemez); ileri alınırsa o günler harcanmış olur.
// Saat: telefon saati ileri alınarak günlük hediye, görev ve bulmaca ödülü tekrar alınmasın diye uygulama çevrimiçiyken
// sunucu saatini (HTTP Date başlığı) okur ve farkı tutar. Yayın derlemesinde (YAYIN) güvenilir saat yoksa günlük ödüller bekler.
let tOff = 0, tGuven = false;
function saatAl() {
  const H = native('CapacitorHttp'), url = CFG.TIME_URL; if (!H || !url || !online()) return;
  try {
    const t0 = Date.now();
    Promise.resolve(H.request({ method: 'HEAD', url })).then(r => {
      const h = (r && r.headers) || {}, d = Date.parse(h.Date || h.date || ''); if (!isFinite(d)) return;
      tOff = d + (Date.now() - t0) / 2 - Date.now(); tGuven = true;
      if (progLoaded) { paintPurse(); if (dlgKind === 'settings') showSettingsDlg(); else if (dlgKind === 'shop') showShopDlg(); }
    }, () => {});
  } catch (err) {}
}
const odulSaatiOk = () => tGuven || !CFG.YAYIN;   // test derlemesinde telefon saati yeter
function nowMs() {
  const t = Date.now() + tOff;
  if (!(progress.tMax >= t)) { progress.tMax = t; if (progLoaded && t - tSaved > 60000) { tSaved = t; saveProgress(); } }
  return progress.tMax;
}
function loadProgress() {
  const main = readSigned(P_KEY), bak = readSigned(P_BAK); let p = null;
  if (main && main.ok) p = main.ok;
  else if (main && main.old && !bak) p = main.old;                         // imzadan önceki sürümün kaydı: bir kez kabul edilir
  else { if (main) saveWarn = true; if (bak && bak.ok) p = bak.ok; }      // imza tutmuyor ya da kayıt silinmiş: son sağlam yedek
  if (p && typeof p === 'object') progress = Object.assign(progress, p);
  if (!SETS[progress.set]) progress.set = 'iznik';
  // Eski kayıt (4 seviyeli düzen): açık olan lig, o ligin ilk seviyesi olarak taşınır.
  if (typeof progress.max === 'number') { progress.kmax = Math.max(progress.kmax || 1, ({ 1: 1, 2: 4, 3: 7, 4: 10 })[progress.max] || 1); delete progress.max; }
  progress.kmax = Math.min(MAX_STAGE, Math.max(1, progress.kmax | 0));
  if (typeof progress.akce !== 'number') progress.akce = AKCE.start;
  if (!RACKS[progress.rack]) progress.rack = 'ceviz';
  if (!Array.isArray(progress.tables)) progress.tables = ['cini'];
  if (!TABLES[progress.table]) progress.table = 'cini';
  ['ceviz', 'cuha'].forEach(id => { if (progress.zem === id && (progress.zems || []).indexOf(id) < 0) progress.zems = (progress.zems || []).concat([id]); });   // 22 Kasım 2026'da ücretliye geçti: kullanan oyuncunun elinde kalır
  if (progress.rent && !(RACKS[progress.rent.id] && progress.rent.n > 0)) progress.rent = null;
  ['akce', 'inci', 'xp', 'games'].forEach(k => { progress[k] = Math.max(0, Math.floor(+progress[k]) || 0); });   // para ve puan sıfırın altına inemez
  if (progress.open && !(STAGES[progress.open.kat] && progress.open.kat > 0)) progress.open = null;
  if (CFG.HEPSI_ACIK) hepsiAc();
  progLoaded = true;
}
// Geliştirme dönemi: her şey açık (config.js HEPSI_ACIK). Seviyeler, taş biçimleri, taşlar, ıstakalar, masalar, zeminler, avatarlar,
// Kulüp üyeliği ve bol akçe/inci. Eğitim turları yerinde kalır: yeni oyuncuya önce oyun öğretilir. MAĞAZA SÜRÜMÜNDE false yapılır.
function hepsiAc() {
  const hepsi = (o, f) => Object.keys(o).filter(f || (() => true));
  progress.kmax = MAX_STAGE;
  progress.sets = hepsi(SETS); progress.racks = hepsi(RACKS); progress.tables = hepsi(TABLES);
  progress.zems = hepsi(ZEM); progress.avs = hepsi(AV, id => !AV[id].hold);
  progress.geoOk = Object.assign({}, progress.geoOk, ...Object.keys(GEO_LIST).map(g => ({ [g]: 1 })));
  if (!(progress.kulup && progress.kulup.until > Date.now() + 30 * 864e5)) progress.kulup = { until: Date.now() + 365 * 864e5, id: 'test' };
  progress.akce = Math.max(progress.akce, 1000000); progress.inci = Math.max(progress.inci, 9999);
}
function saveProgress() {
  if (!progLoaded) return;   // kayıt okunmadan yazılmaz: boş ilerleme gerçek kaydın üstüne binmesin
  try { writeSigned(P_KEY, progress); const t = Date.now(); if (t - bakAt > 30000) { bakAt = t; writeSigned(P_BAK, progress); } } catch (err) {}
}
function saveSettings() { try { localStorage.setItem('cintemani-ayar', JSON.stringify(settings)); } catch (err) {} }
// ---------- Ölçüm ----------
// Oyuncunun ne yaptığını sayar: hangi olay kaç kez oldu, hangi seviyede kaç oyun başladı, kazanıldı, bırakıldı.
// Sayılar telefonda kalır, hiçbir yere gönderilmez. Mağaza sürümünde window.CINTEMANI_TRACK(olay, veri) tanımlanırsa
// aynı olaylar bir ölçüm servisine de iletilir (bunun için gizlilik metni ve oyuncu onayı gerekir).
let stats = { first: '', lastDay: '', days: 0, n: {}, kat: {} };
function loadStats() { try { const v = JSON.parse(localStorage.getItem('cintemani-olcum') || 'null'); if (v && v.n && v.kat) stats = Object.assign(stats, v); } catch (err) {} }
function track(ev, d) {
  try {
    const day = dayStr(new Date());
    if (!stats.first) stats.first = day;
    if (stats.lastDay !== day) { stats.lastDay = day; stats.days++; }
    stats.n[ev] = (stats.n[ev] || 0) + 1;
    if (d && d.kat != null && ev.indexOf('oyun_') === 0) { const k = stats.kat[d.kat] || (stats.kat[d.kat] = {}); k[ev] = (k[ev] || 0) + 1; }
    localStorage.setItem('cintemani-olcum', JSON.stringify(stats));
    if (settings.share === true && typeof window.CINTEMANI_TRACK === 'function') window.CINTEMANI_TRACK(ev, d || {});   // yalnız onay veren oyuncu
  } catch (err) {}
}
// Paylaşım onayı: ölçüm servisi bağlıysa (CINTEMANI_TRACK) oyuncuya bir kez sorulur; Diğer ayarlar'dan her zaman değiştirilir.
const canShare = () => typeof window.CINTEMANI_TRACK === 'function';
let afterConsent = null;   // onay penceresi kapanınca geri açılacak pencere
function setShare(on) { settings.share = !!on; saveSettings(); if (typeof window.CINTEMANI_TRACK_ENABLE === 'function') window.CINTEMANI_TRACK_ENABLE(!!on); }
// ---------- Yedek ----------
// İlerleme tek bir kod olarak dışarı alınır ve başka telefonda geri yüklenir. Hesap ve bulut kaydı gelene kadarki çözüm.
// Sondaki denetim sayısı yazım hatasını yakalar; hileye karşı koruma değildir (oyun zaten çevrimdışı).
function bkSum(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; return ((h ^ 0x5a17c3) >>> 0).toString(36); }
function cihazId() { let d = ''; try { d = localStorage.getItem('cintemani-cihaz') || ''; if (!d) { d = Math.random().toString(36).slice(2) + nowMs().toString(36); localStorage.setItem('cintemani-cihaz', d); } } catch (err) {} return d; }
const GUNLUK_ALAN = ['dayLast', 'dayN', 'gorev', 'bul', 'adDay', 'adN', 'adAt', 'hd', 'tk', 'gun', 'sure', 'tMax'];
function backupCode() { const json = JSON.stringify({ v: 1, p: progress, t: nowMs(), d: cihazId() }); return 'CM2.' + btoa(unescape(encodeURIComponent(json))) + '.' + sigOf(json); }
function restoreCode(code) {
  try {
    const m = String(code).replace(/\s+/g, '').match(/^CM2\.([A-Za-z0-9+\/=]+)\.([a-z0-9-]+)$/); if (!m) return false;
    const json = decodeURIComponent(escape(atob(m[1]))); if (sigOf(json) !== m[2]) return false;
    const d = JSON.parse(json); if (!d || d.v !== 1 || !d.p || typeof d.p.akce !== 'number') return false;
    if (d.d && d.d === cihazId()) return 'ayni';                                     // aynı telefonda geri dönüş: kaybedilen maçı geri almanın yolu kapanır
    if (!(d.t > 0) || nowMs() - d.t > TAVAN.kodSaat * 36e5) return 'eski';
    let son = 0; try { son = +localStorage.getItem('cintemani-geri') || 0; } catch (err) {}
    if (son && nowMs() - son < TAVAN.geriGun * 864e5) return 'sik';
    const tm = progress.tMax || 0, bu = {}; GUNLUK_ALAN.forEach(k => { if (progress[k] !== undefined) bu[k] = progress[k]; });
    progress = Object.assign(freshProgress(), d.p, bu); progress.tMax = Math.max(tm, d.p.tMax || 0); progress.open = null; bakAt = 0;
    try { localStorage.setItem('cintemani-geri', String(nowMs())); } catch (err) {}
    saveProgress(); loadProgress();
    settings.kat = progress.kmax; settings.lig = 0; saveSettings(); applySet(); paintPurse();
    return true;
  } catch (err) { return false; }
}
const masaNow = () => { const l = lookOf('masa'); return l && TABLES[l] ? l : progress.table || 'cini'; };   // tanıtımda o maçlık masa
function applySet() { tasDoku(); document.documentElement.setAttribute('data-set', setNow()); document.documentElement.setAttribute('data-rack', rackNow());
  { const R = RACKS[rackNow()] || {}, st = document.documentElement.style;   // ıstaka görselleri (ChatGPT): img yüzey, lip ön dudak; yoksa CSS malzemesi
    document.documentElement.classList.toggle('rkimg', !!R.img1); rkImgUygula(); }
  document.documentElement.setAttribute('data-masa', masaNow()); applyOz(); applyZem(); kontrast(); }
// Zemin sahipliği: bedavalar herkeste, VIP olanlar yalnız Kulüp üyeliği sürerken, ötekiler inciyle alınınca.
function zemOwn(id) { const z = ZEM[id]; return !!z && (z.vip ? isMember() : z.price === 0 || (progress.zems || []).indexOf(id) >= 0); }
function zemNow() { const l = lookOf('zem'); if (l && ZEM[l]) return l; const id = progress.zem; return zemOwn(id) ? id : 'acik'; }   // üyelik bitince VIP zemin açık ekrana döner
const FX_IMG = { balon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 700' preserveAspectRatio='xMidYMid meet'%3E%3Cg transform='translate(70 120) scale(1.20)'%3E%3Cpath d='M0 -30 C22 -30 26 -8 14 10 L6 22 L-6 22 L-14 10 C-26 -8 -22 -30 0 -30Z' fill='%23d8432f'/%3E%3Cpath d='M0 -30 C9 -30 10 -8 5 10 L2 22 L-2 22 L-5 10 C-10 -8 -9 -30 0 -30Z' fill='%23f2b33d'/%3E%3Cpath d='M-6 22 L-4 30 M6 22 L4 30' stroke='%233b2a1a' stroke-width='1'/%3E%3Crect x='-5' y='30' width='10' height='7' rx='1.5' fill='%236b4a2a'/%3E%3C/g%3E%3Cg transform='translate(300 330) scale(0.80)'%3E%3Cpath d='M0 -30 C22 -30 26 -8 14 10 L6 22 L-6 22 L-14 10 C-26 -8 -22 -30 0 -30Z' fill='%232f7fb8'/%3E%3Cpath d='M0 -30 C9 -30 10 -8 5 10 L2 22 L-2 22 L-5 10 C-10 -8 -9 -30 0 -30Z' fill='%23f4f1e6'/%3E%3Cpath d='M-6 22 L-4 30 M6 22 L4 30' stroke='%233b2a1a' stroke-width='1'/%3E%3Crect x='-5' y='30' width='10' height='7' rx='1.5' fill='%236b4a2a'/%3E%3C/g%3E%3Cg transform='translate(180 560) scale(1.00)'%3E%3Cpath d='M0 -30 C22 -30 26 -8 14 10 L6 22 L-6 22 L-14 10 C-26 -8 -22 -30 0 -30Z' fill='%237a3f8f'/%3E%3Cpath d='M0 -30 C9 -30 10 -8 5 10 L2 22 L-2 22 L-5 10 C-10 -8 -9 -30 0 -30Z' fill='%23f2b33d'/%3E%3Cpath d='M-6 22 L-4 30 M6 22 L4 30' stroke='%233b2a1a' stroke-width='1'/%3E%3Crect x='-5' y='30' width='10' height='7' rx='1.5' fill='%236b4a2a'/%3E%3C/g%3E%3Cg transform='translate(360 40) scale(0.55)'%3E%3Cpath d='M0 -30 C22 -30 26 -8 14 10 L6 22 L-6 22 L-14 10 C-26 -8 -22 -30 0 -30Z' fill='%232d8a5a'/%3E%3Cpath d='M0 -30 C9 -30 10 -8 5 10 L2 22 L-2 22 L-5 10 C-10 -8 -9 -30 0 -30Z' fill='%23f4f1e6'/%3E%3Cpath d='M-6 22 L-4 30 M6 22 L4 30' stroke='%233b2a1a' stroke-width='1'/%3E%3Crect x='-5' y='30' width='10' height='7' rx='1.5' fill='%236b4a2a'/%3E%3C/g%3E%3Cg transform='translate(40 420) scale(0.60)'%3E%3Cpath d='M0 -30 C22 -30 26 -8 14 10 L6 22 L-6 22 L-14 10 C-26 -8 -22 -30 0 -30Z' fill='%23e07a2f'/%3E%3Cpath d='M0 -30 C9 -30 10 -8 5 10 L2 22 L-2 22 L-5 10 C-10 -8 -9 -30 0 -30Z' fill='%232f4f8f'/%3E%3Cpath d='M-6 22 L-4 30 M6 22 L4 30' stroke='%233b2a1a' stroke-width='1'/%3E%3Crect x='-5' y='30' width='10' height='7' rx='1.5' fill='%236b4a2a'/%3E%3C/g%3E%3C/svg%3E", yaprak: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300' preserveAspectRatio='xMidYMid meet'%3E%3Cellipse cx='30' cy='40' rx='5' ry='2.6' transform='rotate(30 30 40)' fill='%23f39ab0' opacity='.8'/%3E%3Cellipse cx='160' cy='20' rx='5' ry='2.6' transform='rotate(-40 160 20)' fill='%23e2384d' opacity='.8'/%3E%3Cellipse cx='250' cy='120' rx='5' ry='2.6' transform='rotate(70 250 120)' fill='%23f5b301' opacity='.8'/%3E%3Cellipse cx='90' cy='180' rx='5' ry='2.6' transform='rotate(10 90 180)' fill='%23f7c6d3' opacity='.8'/%3E%3Cellipse cx='210' cy='240' rx='5' ry='2.6' transform='rotate(-20 210 240)' fill='%23d65db1' opacity='.8'/%3E%3Cellipse cx='40' cy='270' rx='5' ry='2.6' transform='rotate(50 40 270)' fill='%23f39ab0' opacity='.8'/%3E%3C/svg%3E", marti: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 300' preserveAspectRatio='xMidYMid meet'%3E%3Cpath d='M60 80 q6 -7 12 0 q6 -7 12 0' fill='none' stroke='%23f4efe6' stroke-width='1.6' stroke-linecap='round' opacity='.85'/%3E%3Cpath d='M110 60 q6 -7 12 0 q6 -7 12 0' fill='none' stroke='%23f4efe6' stroke-width='1.6' stroke-linecap='round' opacity='.85'/%3E%3Cpath d='M330 140 q6 -7 12 0 q6 -7 12 0' fill='none' stroke='%23f4efe6' stroke-width='1.6' stroke-linecap='round' opacity='.85'/%3E%3Cpath d='M470 50 q6 -7 12 0 q6 -7 12 0' fill='none' stroke='%23f4efe6' stroke-width='1.6' stroke-linecap='round' opacity='.85'/%3E%3Cpath d='M520 190 q6 -7 12 0 q6 -7 12 0' fill='none' stroke='%23f4efe6' stroke-width='1.6' stroke-linecap='round' opacity='.85'/%3E%3C/svg%3E", isik: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 200' preserveAspectRatio='xMidYMid meet'%3E%3Ccircle cx='283' cy='178' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='225' cy='122' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='196' cy='162' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='264' cy='199' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='151' cy='185' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='32' cy='134' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='117' cy='133' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='43' cy='153' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='139' cy='125' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='398' cy='143' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='138' cy='136' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='216' cy='153' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='207' cy='139' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='274' cy='185' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='292' cy='183' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='358' cy='161' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='45' cy='155' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='29' cy='143' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='217' cy='129' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='137' cy='122' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='324' cy='131' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='133' cy='130' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='311' cy='148' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='34' cy='153' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='62' cy='178' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='5' cy='163' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='283' cy='173' r='1.6' fill='%23ffd88a'/%3E%3Ccircle cx='137' cy='199' r='1.6' fill='%23ffd88a'/%3E%3C/svg%3E" };
const zemFxHTML = (fx, cls) => (fx || []).map(f => { const o = typeof f === 'string' ? { t: f, img: FX_IMG[f] } : f; return '<i class="zfx ' + o.t + (cls ? ' ' + cls : '') + '"' + (o.img ? ' style="background-image:url(&quot;' + o.img.replace(/"/g, '%22') + '&quot;)"' : '') + '></i>'; }).join('');
// Hareketli katman: zeminin üstünde, arayüzün altında. "Canlı efektler" kapalıysa ya da telefonda "hareketi azalt" açıksa çizilmez.
function zemFx(z) {
  let d = document.getElementById('zemFx'); if (!d) { d = document.createElement('div'); d.id = 'zemFx'; d.setAttribute('aria-hidden', 'true'); document.body.insertBefore(d, document.body.firstChild); }
  const has = !!(z && (z.bg || z.img)), canli = !!(z && z.fx && !progress.ambOff && !calm()), key = has ? (z.name + '|' + (canli ? JSON.stringify(z.fx) : '-')) : '';
  if (d.dataset.k === key) return; d.dataset.k = key;
  // 3B derinlik katmanı (perspektif zemin ve ışık) her zeminde vardır; ücretli zeminde akar, bedavada durur
  d.innerHTML = has ? '<i class="z3d' + (canli ? ' akar' : '') + '"><i></i></i>' + (canli ? zemFxHTML(z.fx.filter(f => f !== 'derin')) : '') : ''; d.hidden = !has;
}
function applyZem() {   // görselli zeminde tam adres verilir: CSS değişkenindeki göreli yol stil dosyasına göre çözülür
  const z = ZEM[zemNow()] || ZEM.acik, b = document.body, on = !!(z.bg || z.img);
  b.classList.toggle('zem', on);
  if (on) { b.style.setProperty('--zem-bg', z.img ? 'linear-gradient(rgba(8,6,10,.55), rgba(8,6,10,.28) 22%, rgba(8,6,10,.12) 60%, rgba(8,6,10,.45)), url("' + new URL(z.img, document.baseURI).href + '") center/cover no-repeat' : z.bg); b.style.setProperty('--m-tbl-a', z.a); b.style.setProperty('--m-tbl-b', z.b); }
  else ['--zem-bg', '--m-tbl-a', '--m-tbl-b'].forEach(v => b.style.removeProperty(v));
  zemFx(on ? z : null);
  return on;
}
const zemPrev = id => { const z = ZEM[id]; return '<i class="zprev" style="background:' + esc(z.img ? 'url(' + z.img + ') center/cover' : z.bg || 'linear-gradient(#eef1f7,#dbe3f0)') + '">' + (z.fx && !calm() ? zemFxHTML(z.fx, 'mini') : '') + (z.fx ? '<b class="zhar">' + tx('Canlı') + '</b>' : '') + '</i>'; };
const rkCanli = () => { const r = RACKS[rackNow()] || {}; return !!(r.pay || r.price) && !progress.ambOff && !calm(); };
// Görünen ıstaka: denenen, yoksa kiralanan, yoksa sahip olunan
// Görselli ıstaka: satır sayısına göre _1 ya da _2 görseli, 9 dilimle (border-image) esnetilir; ön dudak 24 piksele ölçeklenir
function rkImgUygula() {
  const R = RACKS[rackNow()] || {}, el = document.getElementById('hand'); if (!el) return;
  const rows = +el.dataset.rows || 1, im = rows === 2 && R.img2 ? R.img2 : R.img1;   // 3+ sırada oluk hizalanmaz; düz görsel
  el.classList.toggle('rktam', !!(im && im.tam));
  if (!im) { el.style.removeProperty('--rk-img'); el.style.removeProperty('--rk-slice'); el.style.removeProperty('--rk-bw'); return; }
  const [T, Rt, B, L] = im.slice, k = 24 / B;
  el.style.setProperty('--rk-img', 'url("' + new URL(im.src, document.baseURI).href + '")');
  el.style.setProperty('--rk-slice', T + ' ' + Rt + ' ' + B + ' ' + L + ' fill');
  el.style.setProperty('--rk-bw', (T * k).toFixed(1) + 'px ' + (Rt * k).toFixed(1) + 'px 24px ' + (L * k).toFixed(1) + 'px');
}
function rackNow() { const l = lookOf('rack'); return tryRack || (l && RACKS[l] ? l : progress.rent ? progress.rent.id : progress.rack); }
function rankOf(xp) { let r = 1; while (r < RANKS.length - 1 && xp >= RANKS[r + 1].xp) r++; return r; }
function prizeOf(k) { return Math.round(STAGES[k].fee * prizeX(k) * (1 + RANKS[rankOf(progress.xp)].bonus / 100)); }
const dayStr = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
function today() { return dayStr(new Date(nowMs())); }
// Günlük hediye: art arda girilen her gün büyür (7 günde bir başa döner); bir gün atlanırsa 1. günden başlar.
function dailyDue() { return progress.dayLast !== today(); }
function dailyNext() { return progress.dayLast === dayStr(new Date(nowMs() - 864e5)) ? (progress.dayN % 7) + 1 : 1; }
function claimDaily() {
  if (!dailyDue() || !odulSaatiOk()) return;
  const n = dailyNext(), g = DAILY[n];
  progress.dayN = n; progress.dayLast = today(); progress.akce += g.akce; progress.inci += g.inci;
  saveProgress(); paintPurse(); track('gunluk'); sfx('coins'); buzz('big');
}
function dailyBanner() {
  const due = dailyDue(), n = due ? dailyNext() : progress.dayN, g = DAILY[n];
  let days = '';
  for (let d = 1; d <= 7; d++) days += '<span class="' + (d < n || (!due && d === n) ? 'got' : d === n ? 'now' : '') + '"><small>' + tx('{0}. gün', d) + '</small><b>' + DAILY[d].akce + '</b></span>';
  return '<div class="daily'
      + (due ? ' due' : '') + '"><div class="dh">' + tx('<b>Günlük hediye</b>') + '<span>'
      + (due ? tx('{0}. gün seni bekliyor', n) : tx('Bugünkü alındı. Yarın: {0} akçe', DAILY[(n % 7) + 1].akce)) + '</span></div><div class="days">' + days + '</div>'
      + (due ? (odulSaatiOk() ? '<button class="btn sm pri" id="dDaily" type="button">' + tx('Hediyeni al: +{0} akçe, +{1} inci', g.akce, g.inci) + '</button>' : '<small>' + tx('Hediyeyi almak için internet bağlantısı gerekiyor.') + '</small>') : '') + '<small>' + tx('Her gün girersen hediye büyür. Bir gün atlarsan 1. günden başlar.') + '</small></div>';
}
// ---------- Kulüp üyeliği ----------
// Süreli üyelik (1, 6, 12 ay). Getirisi: çevrimdışı kese hesaba aktarılır, reklam bonusları izlemeden alınır.
// Süre tek yönlü saatle ölçülür; mağaza sürümünde etkin abonelik açılışta ödeme servisinden doğrulanır (kulupSync).
const KULUP_DAY = 864e5, KULUP_MONTH = 30;
function isMember() { return !!(progress.kulup && progress.kulup.until > nowMs()); }
function memberDays() { return isMember() ? Math.max(1, Math.ceil((progress.kulup.until - nowMs()) / KULUP_DAY)) : 0; }
function adFree() { return !!progress.noAds || isMember(); }
function kulupSync() {
  const B = window.CINTEMANI_BILLING; if (!progLoaded || !B || typeof B.active !== 'function' || !online()) return;
  Promise.resolve().then(() => B.active()).then(ids => {
    if (!Array.isArray(ids)) return;
    const on = ids.some(id => /^kulup/.test(id));
    if (on && !isMember()) progress.kulup = { until: nowMs() + 3 * KULUP_DAY, id: 'magaza' };   // mağaza etkin diyor: bir sonraki doğrulamaya kadar açık
    else if (!on && progress.kulup && progress.kulup.id !== 'test') progress.kulup = null;       // mağaza etkin demiyor: üyelik biter
    saveProgress(); applyZem(); cdSettle();
  }, () => {});
}
// ---------- Çevrimdışı alıştırma ----------
// İnternet yokken yalnız alıştırma oynanır. Çevrimdışı başlayan alıştırma oyunu bekleyen keseye küçük bir kazanç yazar;
// kese, çevrimiçinde ve yalnız Kulüp üyesiyken hesaba aktarılır (açılışta, bağlantı gelince, üyelik alınınca).
const CD = { win: 3, lose: 1, minMoves: 12, minSec: 45, daily: 10, max: 300 };
let netOn = true;
function online() { return netOn && navigator.onLine !== false; }
function cdPurse() { return (progress.cd && progress.cd.akce) || 0; }
function creditOffline() {
  if (!G || G.kat || G.mode !== 'ai' || G.phase !== 'gameOver' || !G.cd || G.cdDone) return;
  G.cdDone = 1;
  const c = progress.cd = progress.cd || { akce: 0, n: 0, d: '', dn: 0 }, day = today();
  if (c.d !== day) { c.d = day; c.dn = 0; }
  const moves = Object.keys(G.cells).length, secs = (nowMs() - (G.t0 || nowMs())) / 1000;
  if (moves < CD.minMoves || secs < CD.minSec) G.cdWhy = 'kisa';
  else if (c.dn >= CD.daily) G.cdWhy = 'gun';
  else if (c.akce >= CD.max) G.cdWhy = 'dolu';
  else { G.cdGain = Math.min(CD.max - c.akce, G.summary.champion === 0 ? CD.win : CD.lose); c.akce += G.cdGain; c.n++; c.dn++; c.hat = 0; track('cd_kazan', { n: G.cdGain }); }
  saveProgress();
}
function cdTransfer() {
  const c = progress.cd; if (!c || !(c.akce > 0) || !online() || !isMember()) return 0;
  const n = c.akce; c.akce = 0; progress.akce += n; saveProgress(); paintPurse(); track('cd_aktar', { n }); return n;
}
// Keseyi aktarır ya da (üye değilse, kese başına bir kez) hatırlatır; sonucu durum satırına yazar.
function cdSettle() {
  const n = cdTransfer(), c = progress.cd; let msg = '';
  if (n) msg = tx('Çevrimdışı kesen hesabına aktarıldı: +{0} akçe.', fmt(n));
  else if (c && c.akce > 0 && online() && !isMember() && !c.hat) { c.hat = 1; saveProgress(); msg = tx('Çevrimdışı kesende {0} akçe bekliyor: Kulüp üyeliğiyle hesabına aktarılır.', fmt(c.akce)); }
  if (msg && G) { ui.note = msg + (ui.note ? ' ' + ui.note : ''); if (dlgKind === 'shop') { ui.shopMsg = msg; showShopDlg(); } else renderControls(); }
  return msg;
}
function netChanged() {
  if (!progLoaded) return;
  if (online()) { saatAl(); kulupSync(); cdSettle(); }
  if (dlgKind === 'settings') showSettingsDlg(); else if (dlgKind === 'shop') showShopDlg(); else if (dlgKind === 'offline' && online()) closeDlg();
}
window.addEventListener('online', netChanged); window.addEventListener('offline', netChanged);
(function () {   // uygulamada bağlantı durumu Capacitor Network eklentisinden gelir (eklenti yoksa tarayıcının bildirdiği geçerlidir)
  const N = native('Network'); if (!N) return;
  try { N.getStatus().then(st => { netOn = !(st && st.connected === false); netChanged(); }, () => {}); N.addListener('networkStatusChange', st => { netOn = !(st && st.connected === false); netChanged(); }); } catch (err) {}
})();
function showOfflineDlg() {
  openDlg('<h2 id="dlgT">' + tx('İnternet bağlantısı yok') + '</h2><p>'
      + tx('Çevrimdışıyken yalnız alıştırma oynanır. Seviyeli oyun, iki kişilik oyun ve satın alma bağlantı gelince açılır.') + '</p><p class="note">'
      + cdInfo() + '</p><div class="foot"><button class="btn" id="dClose" type="button">'
      + tx('Kapat') + '</button><button class="btn pri" id="dTrainNow" type="button" data-focus>'
      + tx('Alıştırma oyna') + '</button></div>', 'offline');
}
function cdInfo() { return tx('Çevrimdışı alıştırmada kazanınca {0}, kaybedince {1} akçe çevrimdışı kesene eklenir (günde en çok {2} oyun, kesede en çok {3} akçe). Kese, çevrimiçinde yalnız Kulüp üyeliğiyle hesabına aktarılır.', CD.win, CD.lose, CD.daily, CD.max); }
function adAvailable() {
  if (!adReady()) return false;
  if (progress.adDay !== today()) { progress.adDay = today(); progress.adN = 0; }
  const g = progress.games;
  return g > ADS.quiet && g - progress.adAt >= (g <= ADS.earlyUntil ? ADS.gapEarly : ADS.gap) && progress.adN < ADS.daily;
}
function rankLine() {
  const r = rankOf(progress.xp), R = RANKS[r], N = RANKS[r + 1], pct = N ? (progress.xp - R.xp) / (N.xp - R.xp) * 100 : 100;
  return '<div class="rank"><div class="pl"><span>' + tx('Rütbe <b>{0}</b> · ödül bonusu <b>+%{1}</b>', R.name, R.bonus) + '</span><span class="xp">' + fmt(progress.xp)
      + (N ? ' / ' + fmt(N.xp) : '') + '</span></div><div class="pb"><i style="width:' + pct.toFixed(0) + '%"></i></div><small>'
      + (N ? tx('{0} rütbesine {1} puan kaldı: ödül bonusun +%{2} olacak.', N.name, fmt(N.xp - progress.xp), N.bonus) : tx('En yüksek rütbedesin.')) + '</small></div>';
}
function paintPurse() { $('#inciN').textContent = progress.inci; $('#akceN').textContent = fmt(progress.akce); const d = dailyDue(); $('#bShop').classList.toggle('gift', d); navDots(); fitTop(); }
function addInci(n) { progress.inci += n; saveProgress(); paintPurse(); }
// Alpaybora Oyun Ağı (js/alpaybora-network.js, belge: oyunlar/alpaybora-oyun-agi.md): Mağaza'da "Keşfet" sekmesi, kurulu oyun ödülü, günlük ağ görevi.
function agBaslat() {
  const A = window.AlpayboraNetwork; if (!A || agBaslat.ok) return; agBaslat.ok = true;
  A.init({ inciEkle: n => addInci(n), olc: (a, v) => track(a, v), yenile: () => { if (dlgKind === 'shop') showShopDlg(); }, kesfetAc: () => { ui.shopCat = 'ag'; showShopDlg(); } });
}
const agBolum = () => (window.AlpayboraNetwork ? '<div class="fld"><span>' + AlpayboraNetwork.baslik() + '</span>' + AlpayboraNetwork.kesifHtml() + '</div>' : '');
function spendInci(n) { if (progress.inci < n) return false; progress.inci -= n; saveProgress(); paintPurse(); return true; }
// Oyun sonunda bir kez çağrılır: ödülü öder, yeni açılan seviyeyi (yoksa 0) döndürür.
// Yalnızca yapay zekâya karşı seviyeli oyunlar sayılır; alıştırma ve aynı telefonda oyun ücretsizdir.
// Bırakılan seviyeli oyun kayıp sayılır: galibiyet serisi sıfırlanır, ödül ve teselli verilmez, kiralık ıstakadan bir oyun düşer.
// Kaybedeceği oyunu bırakıp (ya da oyun kaydını silip) seriyi korumak böyle kapanır. progress.open: başlamış, henüz sonuçlanmamış seviyeli oyun.
function forfeitOpen(why) {
  if (!progress.open) return false;
  track('oyun_birak', { kat: progress.open.kat, yol: why });
  progress.open = null; progress.games = (progress.games || 0) + 1; progress.streak = 0; progress.birak = (progress.birak || 0) + 1;
  if (progress.rent && --progress.rent.n <= 0) { progress.rent = null; applySet(); }
  saveProgress(); return true;
}
const FORFEIT_NOTE = () => tx('Yarıda bırakılan oyun kayıp sayıldı; galibiyet serisi sıfırlandı.');
function creditProgress() {
  if (G.mode !== 'ai' || !G.kat || G.phase !== 'gameOver' || G.settled) return 0;
  G.settled = true; progress.open = null;
  if (window.AlpayboraNetwork) AlpayboraNetwork.maSonrasi();   // Alpaybora Oyun Ağı: maç sayacı ve hatırlatma
  const won = G.summary.champion === 0, tie = G.summary.champion == null;
  track(won ? (G.assist ? 'oyun_kazan_yardimli' : 'oyun_kazan') : tie ? 'oyun_berabere' : 'oyun_kaybet', { kat: G.kat });
  if (won) progress.wins = winsNow() + 1;
  gorev('mac'); if (won && !G.assist) gorev('kazan');   // profil: galibiyet sayısı (yardımlı galibiyet de sayılır)
  if (won && G.assist) {   // yardımlı galibiyet: ödül, inci, ustalık puanı, seri ve ilerleme yok; giriş ücreti geri gelmez
    G.assistWin = true; G.payout = 0; G.xpGain = 0; G.unlocked = 0;
    progress.games = (progress.games || 0) + 1; progress.yardimli = (progress.yardimli || 0) + 1;
    if (progress.rent && --progress.rent.n <= 0) { progress.rent = null; G.rentEnd = true; applySet(); }
    saveProgress(); paintPurse(); return 0;
  }
  let nu = 0;
  progress.games = (progress.games || 0) + 1;
  // Ustalık puanı ve rütbe
  const r0 = rankOf(progress.xp); G.xpGain = Math.round(Math.max(0, G.players[0].score) * (GEO_XP[G.geo] ? GEO_XP[G.geo][G.seviye] || 1 : 1)) +   // kare Usta: el tamamlamayla puan üçgenin ~2,6 katı; ustalık puanı denk tutulur
     (won ? XP_WIN * (STAGES[G.kat].xpk || G.kat) : 0); progress.xp += G.xpGain;
  const r1 = rankOf(progress.xp);
  if (r1 > r0) { G.rankUp = r1; G.rankAkce = 0; G.rankInci = 0; for (let r = r0 + 1; r <= r1; r++) { G.rankAkce += RANKS[r].akce; G.rankInci += RANKS[r].inci; } progress.akce += G.rankAkce; progress.inci += G.rankInci; }
  if (won) {
    G.winInci = G.kat >= progress.kmax - TAVAN.winInciAlt && gunSay('winInci') < TAVAN.winInci ? (WIN_INCI[G.seviye] || INCI.win) : 0;
    if (G.winInci) { progress.inci += G.winInci; gunSay('winInci', 1); }
    progress.akce += G.prize || 0; G.payout = G.prize || 0;
    // Seri bonusu: bu galibiyetten önceki üst üste galibiyet sayısına göre
    G.streakN = (progress.streak || 0) + 1; G.streakBonus = Math.round((G.prize || 0) * Math.min(STREAK.max, STREAK.step * (progress.streak || 0)) / 100);
    progress.akce += G.streakBonus; progress.streak = G.streakN; progress.lstreak = 0; progress.bestStreak = Math.max(progress.bestStreak || 0, G.streakN);
    if (G.kat === progress.kmax && progress.kmax < MAX_STAGE) {
      progress.kwins = (progress.kwins || 0) + 1;
      if (progress.kwins >= NEED_WINS[STAGES[G.kat].lig]) { progress.kmax++; progress.kwins = 0; nu = progress.kmax; track('seviye_ac', { kat: nu, yol: 'galibiyet' }); }
    }
  } else if (tie) { progress.akce += G.fee || 0; G.payout = G.fee || 0; }
  else {
    progress.streak = 0; progress.lstreak = (progress.lstreak || 0) + 1;
    if (progress.lstreak >= SOLACE.after) { G.solace = Math.max(SOLACE.min, Math.round((G.fee || 0) * SOLACE.pct / 100)); progress.akce += G.solace; progress.lstreak = 0; }
  }
  G.unlocked = nu;
  // Kiralık ıstaka: her seviyeli oyunda bir hak düşer
  if (progress.rent && --progress.rent.n <= 0) { progress.rent = null; G.rentEnd = true; applySet(); }
  // Ödüllü reklam teklifi: kazanana ödülün bir kısmı kadar ek, kaybedene girişin bir kısmı geri.
  if (G.fee && !tie && adAvailable()) { G.adOffer = won ? Math.round(G.payout * ADS.winPct / 100) : Math.round(G.fee * ADS.backPct / 100); progress.adAt = progress.games; track('reklam_teklif'); }
  saveProgress(); paintPurse();
  return nu;
}
const LOC = ['', '\'de', '\'de', '\'te', '\'te', '\'te', '\'da', '\'de', '\'de', '\'da', '\'da', '\'de', '\'de'];
const ACC = ['', '\'i', '\'yi', '\'ü', '\'ü', '\'i', '\'yı', '\'yi', '\'i', '\'u', '\'u', '\'i', '\'yi'];
const suf = (arr, k) => I18N.lang === 'tr' ? arr[k] : '';   // Türkçe hal ekleri (Seviye 3'te, Seviye 2'yi): başka dillerde boş
function unlockText() {
  const k = progress.kmax, need = NEED_WINS[STAGES[k].lig], got = progress.kwins || 0;
  return need > 1 ? tx('Seviye {0} için Seviye {1}{2} {3} oyun kazan (kazanılan: {4})', (k + 1), k, suf(LOC, k), need, got) : tx('Seviye {0} için Seviye {1}{2} bir oyun kazan', (k + 1), k, suf(LOC, k));
}
function progressLine(withBtn) {
  const nx = progress.kmax + 1; if (nx > MAX_STAGE) return '';
  return '<div class="prog"><div class="pl"><span>' + unlockText() + (withBtn ? ' '
      + tx('ya da hemen aç.') : '.') + '</span>' + (withBtn ? '<button class="btn sm" id="dOpen" type="button">'
      + tx('Aç') + '<span class="cost"><i class="inci"></i> ' + OPEN_COST[nx] + '</span></button>' : '') + '</div></div>';
}
function stageInfo(k) {
  const st = STAGES[k], r = STAGE_RULES[k];
  return tx('Rakip {0} · {1}{2}', AI_NAME[st.ai], (r.timer ? tx('{0} sn', st.sure) : tx('süre yok')), (r.peek ? ' ' + tx('· pazar {0} sn', (r.peek / 1000).toLocaleString(I18N.locale)) : ''));
}
// ---------- Ses ve titreşim ----------
// Sesler dosya değil, anında üretilen kısa tonlardır; uygulama boyutunu büyütmez, internetsiz çalışır.
let actx = null;
function audio() {
  if (!settings.sound) return null;
  try {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
    if (actx.state === 'suspended') actx.resume();
  } catch (err) { return null; }
  return actx;
}
function tone(f0, f1, dur, type, vol, delay) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
  o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
}
const SFX = {
  place: () => tone(620, 360, 0.09, 'triangle', 0.25),
  opp: () => tone(420, 260, 0.09, 'triangle', 0.15),
  motif: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0, 0.24, 'sine', 0.22, i * 0.08)),
  bad: () => tone(170, 110, 0.18, 'sawtooth', 0.1),
  take: () => tone(480, 660, 0.07, 'sine', 0.18),
  swap: () => { tone(520, 700, 0.07, 'sine', 0.16); tone(700, 520, 0.07, 'sine', 0.16, 0.09); },
  pass: () => tone(300, 220, 0.12, 'sine', 0.12),
  tick: () => tone(980, 0, 0.04, 'square', 0.05),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0, 0.3, 'triangle', 0.2, i * 0.11)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0, 0.32, 'triangle', 0.17, i * 0.16)),
  round: () => { tone(523, 0, 0.18, 'triangle', 0.16); tone(784, 0, 0.24, 'triangle', 0.16, 0.14); },
  spot: () => [988, 1319, 1568, 2093].forEach((f, i) => tone(f, 0, 0.16, 'sine', 0.17, i * 0.055)),
  intro: () => { tone(150, 620, 0.6, 'sine', 0.13); [392, 440, 494, 523, 587, 659].forEach((f, i) => tone(f, 0, 0.14, 'triangle', 0.11, 0.12 + i * 0.09)); [523, 659, 784, 1047].forEach(f => tone(f, 0, 0.7, 'triangle', 0.1, 1.15)); },
  coins: () => { for (let i = 0; i < 9; i++) tone(1568 + (i % 4) * 262, 0, 0.09, 'sine', 0.1, 0.45 + i * 0.07); },
  ad: () => { tone(660, 880, 0.12, 'sine', 0.14); tone(880, 1320, 0.16, 'sine', 0.14, 0.13); }
};
function sfx(name) { try { SFX[name](); } catch (err) {} }
// Titreşim: uygulamada Capacitor Haptics eklentisi, tarayıcıda (destekliyorsa) navigator.vibrate.
function native(name) { const C = window.Capacitor; return C && C.Plugins && C.Plugins[name] ? C.Plugins[name] : null; }
function buzz(kind) {
  if (!settings.haptic) return;
  try {
    const H = native('Haptics');
    if (H) {
      const pr = kind === 'big' ? H.notification({ type: 'SUCCESS' }) : kind === 'bad' ? H.notification({ type: 'ERROR' }) : H.impact({ style: 'LIGHT' });
      if (pr && pr.catch) pr.catch(() => {});
    } else if (navigator.vibrate) navigator.vibrate(kind === 'big' ? [18, 40, 28] : kind === 'bad' ? 45 : 12);
  } catch (err) {}
}

// ---------- Oyunu kaydet, kaldığı yerden devam et ----------
// Telefon uygulamayı arka planda kapatabilir; oyun her değişiklikte cihaza yazılır.
const SAVE_KEY = 'cintemani-oyun';
function saveGame() {
  try {
    if (!G || G.phase === 'gameOver' || (G.bulmaca && G.phase !== 'play')) localStorage.removeItem(SAVE_KEY);
    else {
      // Kalan hamle süresi ve pazar taşlarının kalan açık süresi de yazılır;
      // yoksa uygulamayı kapatıp açmak süreyi yeniler, kapanmış taşları yeniden gösterirdi.
      const now = performance.now(), mk = {};
      ui.mPrev.forEach(id => { if (ui.mReveal[id] != null) mk[id] = Math.max(0, Math.round(ui.mReveal[id] - now)); });
      writeSigned(SAVE_KEY, { v: CFG.SAVE_VERSION, at: nowMs(), G, t: tKey != null ? Math.round(tLeft) : null, g: Math.round(tGrace), mk });
    }
  } catch (err) {}
}
function loadGame() {
  try {
    const r = readSigned(SAVE_KEY), d = r && r.ok;   // imzasız (eski sürüm) ya da elle değiştirilmiş oyun kaydı açılmaz
    if (r && !d) saveWarn = saveWarn || !!r.bad;
    if (d && d.v === CFG.SAVE_VERSION && d.G && d.G.players && d.G.motifs && d.G.market && d.G.phase !== 'gameOver' && LEVEL_RULES[d.G.seviye]) return d;
  } catch (err) {}
  return null;
}

function later(fn, ms) { const g = gen; setTimeout(() => { if (g === gen) fn(); }, ms); }
function tname(id) { return TILES[id].map(lab).join('-'); }
// Oyuncu adı: en çok 16 harf; işaretler süzülür (adlar birçok metne düz yazılıyor)
function temizAd(v) { return String(v || '').replace(/[<>&"'`{}\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); }
function adlariUygula(g) {   // yapay zekâya karşı 1. koltuk oyuncunun adı; 2 kişide iki ad
  if (!g || g.bulmaca) return;
  if (g.mode === 'ai') { if (progress.ad) g.players[0].name = progress.ad; }
  else if (g.mode === 'local') { if (settings.ad1) g.players[0].name = settings.ad1; if (settings.ad2 && g.players[1]) g.players[1].name = settings.ad2; }
}
function adAlani(key, label, ph, val) { return '<label class="adf"><span>' + label + '</span><input type="text" data-ad="' + key + '" maxlength="16" autocomplete="nickname" enterkeyhint="done" placeholder="' + esc(ph) + '" value="' + esc(val || '') + '"></label>'; }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// Taş çizimi: yuvarlatılmış üçgen çini, köşelerde üç benek. Üç benek üçgen dizilir: çintemani.
// ---------- Taş çizimi (2,5 boyut) ----------
// Işık sol üstten gelir, bakış hafif yukarıdan. Her taşın üç katmanı var:
// masaya düşen gölge, alt kenarda görünen kalınlık (yan yüz) ve sırlı üst yüz.
// Masada bu katmanlar ayrı ayrı çizilir ki bir taşın yan yüzü komşusunun üstüne binmesin.
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}
// Boncuk biçimleri (renkli seramik setler): birim ölçüde nokta listesi; yukarı = taşın sivri köşesinin yönü.
// dy: rakamın biçimin geniş yerine oturması için aşağı kayma (R'nin katı).
const BEAD = (() => {
  const poly = (n, r, rot) => Array.from({ length: n }, (_, k) => { const a = rot + k * 2 * Math.PI / n; return [r * Math.sin(a), -r * Math.cos(a)]; });
  const curve = f => Array.from({ length: 28 }, (_, k) => f(k / 28 * 2 * Math.PI));
  return {
    hex: { p: poly(6, 1.08, Math.PI / 6) }, octagon: { p: poly(8, 1.06, Math.PI / 8) }, pentagon: { p: poly(5, 1.1, 0), dy: 0.05, fs: 0.94 },
    diamond: { p: poly(4, 1.14, 0), fs: 0.86 }, triangle: { p: poly(3, 1.17, 0), dy: 0.12, fs: 0.78 },
    cushion: { p: curve(a => { const c = Math.cos(a), s = Math.sin(a), e = 0.5; return [0.98 * Math.sign(c) * Math.pow(Math.abs(c), e), 0.98 * Math.sign(s) * Math.pow(Math.abs(s), e)]; }) },
    oval: { p: curve(a => [0.9 * Math.cos(a), 1.14 * Math.sin(a)]) },
    teardrop: { p: curve(a => { const s = Math.sin(a), up = Math.max(0, -s); return [0.96 * Math.cos(a) * (1 - 0.5 * up * up), 0.94 * s - 0.3 * up * up * up + 0.1]; }), dy: 0.14, fs: 0.94 },
    marquise: { p: curve(a => { const c = Math.cos(a), s = Math.sin(a); return [0.86 * Math.sign(c) * Math.pow(Math.abs(c), 1.4), 1.2 * s]; }), fs: 0.92 }
  };
})();
function tileParts(P, vals, forceColor, back, setId) {
  const N = P.length, SQ = N === 4, C = [P.reduce((a, p) => a + p[0], 0) / N, P.reduce((a, p) => a + p[1], 0) / N];   // üçgen ya da kare
  const k = 0.945, V = P.map(p => [C[0] + (p[0] - C[0]) * k, C[1] + (p[1] - C[1]) * k]);
  const side = Math.hypot(V[1][0] - V[0][0], V[1][1] - V[0][1]);
  const plain = mono() && !forceColor, r = side * 0.085;
  const along = (a, b, d) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L]; };
  const pt = p => p[0].toFixed(1) + ' ' + p[1].toFixed(1);
  const A = [], B = [];
  for (let q = 0; q < N; q++) { A[q] = along(V[q], V[(q + N - 1) % N], r); B[q] = along(V[q], V[(q + 1) % N], r); }
  let face = 'M' + pt(B[0]); for (let q = 1; q <= N; q++) { const z = q % N; face += 'L' + pt(A[z]) + 'Q' + pt(V[z]) + ' ' + pt(B[z]); } face += 'Z';
  // Kalınlık ve gölge: köşeleri içeri çekilmiş üçgenin aşağı doğru süpürülmesi; yuvarlak köşeyi kalın, yuvarlak birleşimli çizgi verir.
  const rho = r * 0.577, D = side * TILE_DEPTH, sw = 2 * rho;
  const I = V.map(v => along(v, C, 2 * rho));
  const sweep = (x0, y0, x1, y1) => 'M' + hull(I.map(q => [q[0] + x0, q[1] + y0]).concat(I.map(q => [q[0] + x1, q[1] + y1]))).map(pt).join('L') + 'Z';
  const shD = sweep(0, D, D * 0.6, D * 1.9);
  const sh = [0, side * 0.06, side * 0.13].map(x => '<path class="tsh" d="' + shD + '" stroke-width="' + (sw + x).toFixed(1) + '"/>');
  const sideP = '<path class="tside" d="' + sweep(0, 0, 0, D) + '" stroke-width="' + sw.toFixed(1) + '"/><path class="tlip" d="' + sweep(0, D * 0.6, 0, D) + '" stroke-width="' + sw.toFixed(1) + '"/>';
  const fx = SETS[setId || setNow()] && SETS[setId || setNow()].fx, RSM = (SETS[setId || setNow()] || {}).resim ? ' rsm' : '';
  const ymin = Math.min.apply(null, P.map(q => q[1])), FXD = P.length === 3 && (SETS[setId || setNow()] || {}).bicim === 'tri' && P.filter(q => Math.abs(q[1] - ymin) < 0.5).length === 2 ? '-d' : '';   // ters üçgende resim baş aşağı çevrilir
  let top = '<path class="' + (back ? 'tback' : 'tface') + '" d="' + face + '"/>' + (fx && !back ? '<path class="tov' + ((SETS[setId || setNow()] || {}).img ? ' tmat' : '') + '" d="' + face + '" fill="url(#fx-' + fx + FXD + ')"/>' : '') + '<path class="tov" d="' + face + '" fill="url(#gSheen)"/>' + (back ? '' : '<path class="tov tgl" d="' + face + '" fill="url(#gGloss)"/>') + '<path class="tov tbev" d="' + face + '" fill="none" stroke="url(#gBevel)" stroke-width="' + (side * 0.032).toFixed(1) + '"/>';
  if (back) {   // kapalı taş: sırtında üç benek
    for (let q = 0; q < N; q++) { const c = N === 6 ? [C[0] + (V[q][0] - C[0]) * 0.5, C[1] + (V[q][1] - C[1]) * 0.5] : along(C, V[q], side * (SQ ? 0.3 : 0.2)); top += '<circle class="bd" cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + (side * 0.075).toFixed(1) + '"/>'; }
    return { sh, side: sideP, top };
  }
  const HX = N === 6, R = HX ? 11.5 : side * (SQ ? 0.15 : 0.165), d = side * (SQ ? 0.4 : plain ? 0.25 : 0.228);
  // Sivri köşe: öteki iki köşeyle aynı yükseklikte olmayan köşe. Biçimli boncuklar o yöne bakar.
  const shp = (SETS[setId || setNow()] || {}).shape, ap = SQ || HX ? 0 : Math.abs(V[0][1] - V[1][1]) < 0.01 ? 2 : Math.abs(V[0][1] - V[2][1]) < 0.01 ? 1 : 0;
  const up = SQ || HX, uL = up ? 1 : Math.hypot(V[ap][0] - C[0], V[ap][1] - C[1]) || 1, ux = up ? 0 : (V[ap][0] - C[0]) / uL, uy = up ? -1 : (V[ap][1] - C[1]) / uL;   // karede biçimli boncuklar yukarı bakar
  for (let q = 0; q < N; q++) {
    const c = HX ? [C[0] + (V[q][0] - C[0]) * 0.64, C[1] + (V[q][1] - C[1]) * 0.64] : along(C, V[q], d), bs = shp && BEAD[shp[q % shp.length]];
    if (bs) {   // biçimli boncuk: yerel (x sağ, y aşağı) noktalar taşın yönüne çevrilir
      const dp = 'M' + bs.p.map(p => (c[0] + R * (-p[0] * uy - p[1] * ux)).toFixed(1) + ' ' + (c[1] + R * (p[0] * ux - p[1] * uy)).toFixed(1)).join('L') + 'Z';
      const ty = (bs.dy || 0) * R, tx0 = (c[0] - ux * ty).toFixed(1), ty0 = (c[1] - uy * ty).toFixed(1);
      if (plain) top += '<path class="bn bnm" d="' + dp + '" stroke="url(#gInset)" stroke-linejoin="round"/>';
      else top += boncuk({ el: 'path', at: 'd="' + dp + '"' }, +tx0, +ty0, R, vals[q]);
      top += glyph(vals[q], (plain ? 'tdm' : 'o' + vals[q]) + RSM, tx0, ty0, (HX ? R * 1.6 : side * (plain ? 0.28 : 0.255)) * (bs.fs || 1), vals);
      continue;
    }
    const cx = c[0].toFixed(1), cy = c[1].toFixed(1), at = ' cx="' + cx + '" cy="' + cy + '" r="' + R.toFixed(1) + '"';
    if (plain) top += '<circle class="bn bnm"' + at + ' stroke="url(#gInset)"/>';   // renksiz seviyeler: oyulmuş yuva
    else top += boncuk({ el: 'circle', at: at.trim() }, c[0], c[1], R, vals[q]);   // sırlı cam boncuk
    top += glyph(vals[q], (plain ? 'tdm' : 'o' + vals[q]) + RSM, cx, cy, HX ? R * 1.6 : side * (SQ ? 0.23 : plain ? 0.3 : 0.265), vals);
  }
  return { sh, side: sideP, top };
}
// Sırlı cam boncuk (v67, kullanıcı: "renkli boncuk kalitesini ve dokularını kaliteli hale getir"):
// yumuşak iki katlı gölge, renkli gövde + ince koyu kenar, kubbe derinliği, sır dokusu (çatlak ve tane), camdan geçen ışık, parlak kenar ve keskin parıltı.
function boncuk(geo, cx, cy, R, w) {   // geo: '<circle ...' ya da '<path d=...' başlangıcı olmadan öznitelikler; el: circle | path
  const el = geo.el, at = geo.at, sh = (dy, k, o) => '<' + el + ' class="bnsh" ' + at + ' transform="translate(0 ' + (R * dy).toFixed(1) + ')" style="opacity:' + o + '"/>';
  return sh(0.13, 0, 0.3)
    + '<' + el + ' class="bn w' + w + '" ' + at + (faceMode() === 4 ? ' style="fill:' + (RENK[w] || RENK[0]) + '"' : '') + ' stroke="rgba(0,0,0,.32)" stroke-width="' + (R * 0.07).toFixed(2) + '" stroke-linejoin="round"/>'
    + '<' + el + ' class="tov btx" ' + at + ' fill="url(#gBeadTex)"/>'
    + '<' + el + ' class="tov" ' + at + ' fill="url(#gBead)"/>'
    + '<' + el + ' class="tov" ' + at + ' fill="url(#gCaus)"/>'
    + '<' + el + ' class="tov brim" ' + at + ' fill="none" stroke="url(#gRim)" stroke-width="' + (R * 0.11).toFixed(2) + '" transform="translate(' + cx + ' ' + cy + ') scale(.86) translate(' + (-cx) + ' ' + (-cy) + ')"/>'
    + '<ellipse class="tov" cx="' + (cx - R * 0.5).toFixed(1) + '" cy="' + (cy - R * 0.52).toFixed(1) + '" rx="' + (R * 0.22).toFixed(1) + '" ry="' + (R * 0.11).toFixed(1) + '" transform="rotate(-38 ' + (cx - R * 0.5).toFixed(1) + ' ' + (cy - R * 0.52).toFixed(1) + ')" fill="url(#gSpec)"/>';
}
const shadowLayers = sh => '<g class="shl3">' + sh[2] + '</g><g class="shl2">' + sh[1] + '</g><g class="shl1">' + sh[0] + '</g>';
// Tek başına duran taş (el, pazar, çarşı, sürüklenen taş): gölge, kalınlık ve üst yüz bir arada.
function tileMarkup(P, vals, extra, forceColor, back, setId) {
  const t = tileParts(P, vals, forceColor, back, setId);
  return '<g class="tile ' + (extra || '') + '">' + shadowLayers(t.sh) + t.side + t.top + '</g>';
}
const UP = [[50, 0], [100, 86.6], [0, 86.6]], DOWN = [[0, 0], [100, 0], [50, 86.6]];
function handSvg(id, up, forceColor, setId) { if (TILES[id].length === 4) return '<svg viewBox="-4 -4 108 116" aria-hidden="true">' + tileMarkup(SQ_P, TILES[id], '', forceColor, false, setId) + '</svg>';
  if (TILES[id].length === 6) { const tg = geoNow() === 'tugla', P = tg ? TG_P : HX_P, Wd = tg ? 2 * TG_W : HX_W, Hd = tg ? TG_H : 2 * HX_R; return '<svg viewBox="-4 -4 ' + (Wd + 8).toFixed(1) + ' ' + (Hd + 16).toFixed(1) + '" aria-hidden="true">' + tileMarkup(P, TILES[id], '', forceColor, false, setId) + '</svg>'; } return '<svg viewBox="-2 -2 104 93" aria-hidden="true">' + tileMarkup(up ? UP : DOWN, TILES[id], '', forceColor, false, setId) + '</svg>'; }
function backSvg() { return '<svg viewBox="-2 -2 104 93" aria-hidden="true">' + tileMarkup(UP, [0, 0, 0], '', false, true) + '</svg>'; }
// Ustalık puanı çarpanı: biçime ve lige göre puanlar farklı büyür; rütbe her biçimde aynı hızda yükselsin (benzetimden).
const GEO_XP = { kare: { 1: 0.9, 2: 0.8, 3: 0.55, 4: 0.55 }, alti: { 1: 0.57, 2: 0.5, 3: 0.38, 4: 0.37 }, tugla: { 1: 0.57, 2: 0.5, 3: 0.38, 4: 0.37 } };   // üçgen puanı / biçimin puanı, güçlü yapay zekâyla 40'ar oyun
// Altıgen ve dikdörtgen aynı hücre düzenini (t = 3) paylaşır, yalnız noktaların yeri farklıdır.
const HX_R = 60, HX_W = HX_R * Math.sqrt(3), TG_W = 60, TG_H = 70;   // altıgenin yarıçapı ve genişliği; tuğlada yarım genişlik ve yükseklik
function hxPos(x, y, geo) { if (geo === 'tugla') return [x * TG_W, y * TG_H]; const odd = (((x - y) % 2) + 2) % 2; return [x * HX_W / 2, y * 1.5 * HX_R + (odd ? HX_R / 2 : 0)]; }
const geoNow = () => (G && G.geo) || 'tri';
function ptPos(x, y, t, geo) { return t === 3 ? hxPos(x, y, geo || geoNow()) : vertPos(x, y, t === 2); }
function cellPts(i, j, t, geo) { return cellVerts(i, j, t).map(([a, b]) => ptPos(a, b, t, geo)); }
const cellT = geo => (geo === 'kare' ? 2 : geo === 'alti' || geo === 'tugla' ? 3 : 1);
const isSq = () => !!(G && G.geo === 'kare');
const flatGeo = () => !!(G && G.geo && G.geo !== 'tri');   // taşlar iç içe geçmez: el satır satır dizilir
const SQ_P = [[0, 0], [100, 0], [100, 100], [0, 100]];
const HX_P = (() => { const cx = HX_W / 2, cy = HX_R; return [[0, cy - HX_R / 2], [cx, 0], [HX_W, cy - HX_R / 2], [HX_W, cy + HX_R / 2], [cx, 2 * HX_R], [0, cy + HX_R / 2]]; })();
const TG_P = [[0, 0], [TG_W, 0], [2 * TG_W, 0], [2 * TG_W, TG_H], [TG_W, TG_H], [0, TG_H]];
const GEO_ASP = { kare: 116 / 108, alti: (2 * HX_R + 16) / (HX_W + 8), tugla: (TG_H + 16) / (2 * TG_W + 8) };
function centroid(P) { return [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3]; }

function lvl2() { return !rulesOf(G).marks; }
function mono() { return !!G && rulesOf(G).mono; }
function boosts() { return G.mode === 'ai'; }
function canPlace() { return isMyTurn() && !G.needPick; }
function isMyTurn() { return G.phase === 'play' && G.players[G.turn].type === 'human' && ui.viewer === G.turn; }

// ---------- Görünüm (kaydır, yakınlaştır, sığdır) ----------
function boardSize() { const r = boardEl.getBoundingClientRect(); return [Math.max(50, r.width), Math.max(50, r.height)]; }
function applyView() {
  const [W, H] = boardSize();
  svg.setAttribute('viewBox', (view.cx - W / 2 / view.sc).toFixed(2) + ' ' + (view.cy - H / 2 / view.sc).toFixed(2) + ' ' + (W / view.sc).toFixed(2) + ' ' + (H / view.sc).toFixed(2));
}
function fitTarget() {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const k in G.cells) { const c = parseK(k); for (const [x, y] of cellPts(c[0], c[1], c[2])) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  const pad = S * 1.15; x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  const [W, H] = boardSize(), [pt, pb] = dokPay(), Hv = Math.max(80, H - pt - pb), sc = Math.min(W / (x1 - x0), Hv / (y1 - y0), 0.95);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - (pt - pb) / 2 / sc, sc };   // kaplada görünen bölge şeritlerin arasıdır
}
function animateTo(t) {
  cancelAnimationFrame(anim);
  if (reduceMotion || !viewReady) { Object.assign(view, t); applyView(); viewReady = true; return; }
  const step = () => {
    view.cx += (t.cx - view.cx) * 0.2; view.cy += (t.cy - view.cy) * 0.2; view.sc += (t.sc - view.sc) * 0.2;
    if (Math.abs(t.cx - view.cx) + Math.abs(t.cy - view.cy) > 0.5 || Math.abs(t.sc - view.sc) > 0.002) { applyView(); anim = requestAnimationFrame(step); }
    else { Object.assign(view, t); applyView(); }
  };
  anim = requestAnimationFrame(step);
}
function lastVisible() {
  if (!G.last) return true;
  const c = parseK(G.last), [x, y] = centroid(cellPts(c[0], c[1], c[2])), [W, H] = boardSize(), m = S * 0.7;
  return Math.abs(x - view.cx) < W / 2 / view.sc - m && Math.abs(y - view.cy) < H / 2 / view.sc - m;
}
function refit(force) {
  if (ui.userView && !force && lastVisible()) return;
  ui.userView = false; $('#bFit').hidden = true;
  animateTo(fitTarget());
}
function toBoard(x, y) {
  const r = svg.getBoundingClientRect();
  return [view.cx + (x - r.left - r.width / 2) / view.sc, view.cy + (y - r.top - r.height / 2) / view.sc];
}
function userMoved() { cancelAnimationFrame(anim); ui.userView = true; $('#bFit').hidden = false; }

// ---------- Çizim ----------
function clockText(ms) { const t = Math.floor((ms || 0) / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
function paintClocks() { [0, 1].forEach(k => { $('#chip' + k + ' .ck').textContent = rulesOf(G).timer && !G.teams ? clockText(sideClock(k)) : ''; }); }   // takım kutusunda yer dar: süre yazılmaz
function renderHud() {
  const sc = sideScores(G), sn = G.teams ? [tx('Takımın'), tx('Rakipler')] : SIDE_NAME();
  [0, 1].forEach(k => {   // takım oyununda iki kutu iki takımdır
    const chip = $('#chip' + k);
    chip.querySelector('.nm').textContent = sn[k];
    chip.querySelector('.sc').textContent = sc[k];
    chip.querySelector('.ck').textContent = rulesOf(G).timer && !G.teams ? clockText(sideClock(k)) : '';
    chip.classList.toggle('timed', !!(rulesOf(G).timer && !G.teams));
    chip.classList.toggle('on', G.phase === 'play' && (G.teams ? G.teams[G.turn] : G.turn) === k);
  });
  avChips();
  if (G.bulmaca) { $('#mid').innerHTML = '<span><b>' + tx('Günün bulmacası') + '</b></span><span>' + tx('Hedef <b>{0}</b>', G.bulmaca.best) + '</span>'; paintPurse(); return; }
  $('#mid').innerHTML = '<span>' + (G.seviye === 0 ? tx('<b>Alıştırma</b>') : isOzel(G.kat) ? '<b>' + STAGES[G.kat].name + '</b>' : (G.kat ? tx('Seviye <b>{0}</b> ·', G.kat) + ' ' : '') + rulesOf(G).name) + '</span><span>' + tx('El <b>{0}/{1}</b>', G.round, G.rounds) + '</span>';
  if (G.teams) {   // takım oyunu: öteki üç oyuncunun elindeki taş sayısı
    $('#opp').innerHTML = '<span>' + G.players.slice(1).map(p => tx('{0}: {1} taş', esc(p.name), p.hand.length)).join(' · ') + '</span>';
    paintPurse(); return;
  }
  const other = ui.viewer == null ? (G.turn + 1) % 2 : (ui.viewer + 1) % 2;
  const n = G.players[other].hand.length;
  const label = G.mode === 'ai' ? tx('Rakibin eli') : G.players[other].name;
  let s = '<span>' + tx('{0}: {1} taş', esc(label), n) + '</span>';
  if (n) {
    const w = 18, h = 15.6, step = Math.min(10, 110 / Math.max(1, n - 1)), W = (n - 1) * step + w;
    s += '<svg class="backs" width="' + W.toFixed(0) + '" height="' + h + '" viewBox="0 0 ' + W.toFixed(1) + ' ' + h + '" aria-hidden="true">';
    for (let k = 0; k < n; k++) {
      const x = k * step;
      s += '<polygon points="' + (k % 2 === 0 ? (x + w / 2) + ',1 ' + (x + w - 1) + ',' + (h - 1) + ' ' + (x + 1) + ',' + (h - 1) : (x + 1) + ',1 ' + (x + w - 1) + ',1 ' + (x + w / 2) + ',' + (h - 1)) + '"/>';
    }
    s += '</svg>';
  }
  $('#opp').innerHTML = s;
  paintPurse();
}
// Hafıza pazarı (seviye 3 ve 4): pazara gelen taş bir süre açık durur, sonra kapanır. Oyuncu yine istediğini seçer, ama aklında tutmalıdır.
let peekTimer = 0;
function marketOpen(id, now) { const pk = rulesOf(G).peek; return !pk || (ui.mReveal[id] || 0) > now; }
function renderMarket() {
  const r = rulesOf(G), mine = isMyTurn(), now = performance.now();
  const can = mine && (G.needPick || canDraw(G, 1) || canSwap(G));
  ui.msel = ui.msel.filter(id => can && !G.needPick && G.market.indexOf(id) >= 0);
  // pazara yeni gelen taşın açık kalma süresi başlar; eskiler sürelerini korur
  const keep = {};
  G.market.forEach(id => { keep[id] = ui.mPrev.indexOf(id) >= 0 && ui.mReveal[id] != null ? ui.mReveal[id] : now + (r.peek || 0); });
  ui.mReveal = keep; ui.mPrev = G.market.slice();
  let fits = null;   // alıştırma yardımı: masaya uyan pazar taşları işaretlenir
  if (r.mfit && mine) { fits = {}; const cands = candidates(G); G.market.forEach(id => { if (movesFor(G, id, cands).length) fits[id] = 1; }); }
  let s = '<span class="ml">' + tx('<b>Pazar</b>') + '<span>' + tx('deste {0}', G.pool.length) + '</span></span>', soon = 0;
  G.market.forEach(id => {
    const on = ui.msel.indexOf(id) >= 0, open = marketOpen(id, now), left = r.peek ? ui.mReveal[id] - now : 0;
    if (r.peek && open) soon = soon ? Math.min(soon, left) : left;
    s += '<button class="mt'
        + (can ? '' : ' off') + (fits && fits[id] ? ' mfit' : '')
        + (on ? ' msel' : '') + (r.peek && open ? ' peek' : '')
        + (open ? '' : ' hid') + '" type="button" data-mid="' + id + '"'
        + (can ? '' : ' aria-disabled="true"') + (r.peek && open ? ' style="--pk:' + r.peek + 'ms;--pd:-' + Math.max(0, r.peek - left).toFixed(0) + 'ms"' : '') + ' aria-pressed="' + on + '" aria-label="'
        + (open ? tx('Pazardaki taş {0}', tname(id)) : tx('Pazardaki kapalı taş')) + '">'
        + (open ? handSvg(id, true) : backSvg()) + '</button>';
  });
  if (!G.market.length) s += '<span class="ml"><span>' + tx('boş') + '</span></span>';
  marketEl.innerHTML = s;
  if (!lensEl.hidden) { const lid = +lensEl.dataset.id; if (G.market.indexOf(lid) < 0 || !marketOpen(lid, now)) hideLens(); }   // kapanan taş büyüteçte kalmaz
  marketEl.classList.toggle('pick', mine && G.needPick);
  clearTimeout(peekTimer);
  if (soon > 0) { const g = gen; peekTimer = setTimeout(() => { if (g === gen && G) renderMarket(); }, soon + 40); }
}
function renderBoard() {
  let s = '', sides = '', spots = '';
  // Bonus kareleri: boş hücrede parlayan çini. Taşların altında çizilir.
  for (const k in (G.spots || {})) {
    const q = parseK(k), P = cellPts(q[0], q[1], q[2]), C = centroid(P), kind = G.spots[k];
    const pts = P.map(v => (C[0] + (v[0] - C[0]) * 0.72).toFixed(1) + ',' + (C[1] + (v[1] - C[1]) * 0.72).toFixed(1)).join(' ');
    spots += '<g class="bsp bsp-' + kind + '"><polygon class="bspf" points="' + pts + '"/><polygon class="tov bspg" points="' + pts + '" fill="url(#gSheen)"/><text class="bspt" x="' + C[0].toFixed(1) + '" y="' + C[1].toFixed(1) + '" dy=".36em">' + SPOT_LABEL[kind] + '</text></g>';
  }
  const sh = ['', '', ''], now = performance.now(), fresh = ui.just != null;
  // Yeni konan taş masaya yukarıdan iner. İniş sürerken masa yeniden çizilirse hareket kaldığı yerden sürer.
  if (fresh) ui.drop = { k: ui.just, t0: now };
  const el = ui.drop ? now - ui.drop.t0 : DROP_MS, dly = ' style="animation-delay:-' + Math.round(el) + 'ms"';
  if (el >= DROP_MS) ui.drop = null;
  for (const k in G.cells) {
    const c = G.cells[k], q = parseK(k), t = tileParts(cellPts(q[0], q[1], q[2]), c.vals), just = !!ui.drop && k === ui.drop.k;
    for (let n = 0; n < 3; n++) sh[n] += just ? t.sh[n].replace('class="tsh"', 'class="tsh shin"' + dly) : t.sh[n];
    // İnen taş yan yüzüyle birlikte en üstte çizilir.
    if (just) s += '<g class="tile drop' + (k === G.last ? ' last' : '') + '"' + dly + '>' + t.side + t.top + '</g>';
    else { sides += t.side; s += '<g class="tile' + (k === G.last ? ' last' : '') + '">' + t.top + '</g>'; }
  }
  s = spots + shadowLayers(sh) + sides + s;
  // Açılan çintemaniler: köşede altın madalyon, içinde üç benek.
  for (const vk in G.motifs) {
    const v = vk.split(',').map(Number), [x, y] = ptPos(v[0], v[1], cellT(geoNow()));
    s += '<g class="motif' + (ui.newMotifs[vk] ? ' pop' : '') + '" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"><circle class="msh" cy="2.6" r="13.4"/><circle class="md" r="13"/><circle class="tov" r="13" fill="url(#gDome)"/><circle class="dt" cx="0" cy="-4.6" r="2.7"/><circle class="dt" cx="-4.4" cy="3.2" r="2.7"/><circle class="dt" cx="4.4" cy="3.2" r="2.7"/></g>';
  }
  cellsL.innerHTML = s; ui.just = null; ui.newMotifs = {};
  renderCands();
  if (fresh) later(() => { if (G && !ui.just) renderBoard(); }, DROP_MS + 40);   // iniş bitince taş olağan katmanına oturur
}
function renderCands() {
  let s = '';
  const poly = P => P.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  if (ui.sel != null && canPlace()) {
    if (lvl2()) {
      // Seviye 2 ve 3: uyan yerler gösterilmez. Komşu boş yerlerin hepsi görünmez dokunma hedefidir.
      for (const c of candidates(G)) {
        const key = K(c[0], c[1], c[2]);
        s += '<polygon class="spot' + (ui.hot === key ? ' over' : '') + (ui.bad === key ? ' bad' : '') + '" data-cell="' + key + '" tabindex="0" role="button" aria-label="' + tx('Boş yer') + '" points="' + poly(cellPts(c[0], c[1], c[2])) + '"/>';
      }
    } else {
      for (const m of ui.selMoves) {
        const key = K(m.i, m.j, m.t), P = cellPts(m.i, m.j, m.t), hot = ui.hot === key;
        if (hot) s += tileMarkup(P, m.vals, 'ghost');
        s += '<polygon class="cand' + (hot ? ' hot' : '') + (ui.hint === key ? ' hint' : '') + '" data-cell="' + key + '" tabindex="0" role="button" aria-label="' + (G.bulmaca ? tx('Taşı buraya koy') : tx('Taşı buraya koy, {0} puan', m.total)) + '" points="' + poly(P) + '"/>';
      }
    }
  }
  candsL.innerHTML = s;
}
function renderHand() {
  const v = ui.viewer;
  if (v == null) {
    handEl.style.height = '72px';
    handEl.innerHTML = G.phase === 'play'
      ? '<button class="btn reveal" id="bReveal" type="button">' + tx('Sıra: {0}. Elini görmek için dokun.', esc(G.players[G.turn].name)) + '</button>' : '';
    return;
  }
  const hand = G.players[v].hand, n = hand.length, W = handEl.clientWidth || 320;
  let w = 68, per = 1, rows = 1;
  const sq = flatGeo(), tg = geoNow() === 'tugla', fitRows = cw => { w = cw; per = Math.max(1, sq ? Math.floor((W + 6) / (w + 6)) : Math.floor((W - w / 2) / (w / 2 + 4))); rows = Math.max(1, Math.ceil(n / per)); return rows; };
  if (sq) { if (!(tg ? [96, 86, 76, 68] : [64, 58, 52, 46]).some(cw => fitRows(cw) <= 2)) (tg ? [62, 56, 50] : [44, 40, 36]).some(cw => fitRows(cw) <= 3); }   // kare taşlar iç içe geçmez: iki sıra
  else if (![68, 60, 54].some(cw => fitRows(cw) <= 1)) [60, 52, 46, 40].some(cw => fitRows(cw) <= 2);
  let playable = null;
  if (rulesOf(G).warn && isMyTurn()) { playable = {}; allMoves(G, G.turn).forEach(m => { playable[m.id] = 1; }); }
  const h = sq ? w * (GEO_ASP[geoNow()] || 1.074) : w * 0.885, step = sq ? w + 6 : w / 2 + 4, rowH = h + 10;
  // Seçilen taş büyür (kullanıcı, 21 Kasım 2026: "tıklayınca hafif büyüsün, daha okunur olsun; yine tıklayınca eski haline dönsün"): küçük taş daha çok büyür, ekranda yaklaşık 84 piksele gelir
  // 22 Kasım 2026 (kullanıcı: "biraz daha büyüsün ama diğer taşları kapatmasın"): seçilen taş ıstakanın üstüne kalkar, ekranda ~110 piksele büyür.
  // Taşın alt kenarı ıstakanın üst kenarına oturur; böylece yanındaki ve üst sıradaki taşlar açıkta kalır.
  const selK = Math.max(1.5, Math.min(2.3, 110 / Math.max(w, h))), over = (selK - 1) * w / 2; handEl.style.setProperty('--selk', selK.toFixed(2));
  let s = '';
  hand.forEach((id, k) => {
    const row = Math.floor(k / per), col = k % per, inRow = Math.min(per, n - row * per);
    s += '<div class="hs" data-id="' + id + '" style="left:' + ((W - ((inRow - 1) * step + w)) / 2 + col * step).toFixed(1) + 'px;top:' + (row * rowH + 10) + 'px;width:' + w + 'px;height:' + h.toFixed(1) + 'px"></div>';
    const x0 = (W - ((inRow - 1) * step + w)) / 2;
    const left = x0 + col * step, cls = 'ht' + (ui.sel === id ? ' sel' : '') + (playable ? (playable[id] ? ' can' : ' dim') : '') + (ui.fresh === id ? ' new' : '') + (left < over + 2 ? ' eL' : left + w > W - over - 2 ? ' eR' : '');   // kenardaki taş ekrandan taşmasın: içe doğru büyür
    s += '<div class="' + cls + '" role="button" tabindex="0" data-id="' + id + '" aria-pressed="' + (ui.sel === id) + '" aria-label="'
        + tx('Taş {0}', tname(id)) + '" style="left:' + (x0 + col * step).toFixed(1) + 'px;top:' + (row * rowH + 10) + 'px;width:' + w + 'px;height:' + h.toFixed(1) + 'px;--lift:' + (row * rowH + 10 + h + 6).toFixed(1) + 'px">' + handSvg(id, col % 2 === 0) + '</div>';
  });
  handEl.style.height = (rows * rowH + 24) + 'px';   // altta ıstakanın ön kenarı için pay
  if (handEl.dataset.rows !== String(rows)) { handEl.dataset.rows = rows; rkImgUygula(); }
  // 3B ıstaka (kullanıcı, 22 Kasım 2026): arka ray, sıra olukları ve yüzeyde kayan ışık. Işık ücretli ıstakada akar, bedavada durur.
  let rk = '<i class="rk-ray"></i><i class="rk-isik' + (rkCanli() ? ' akar' : '') + '"></i>';
  for (let r = 0; r < rows; r++) rk += '<i class="rk-oluk" style="top:' + (r * rowH + 10 + h - 3).toFixed(1) + 'px"></i>';
  handEl.innerHTML = rk + s; ui.fresh = null;
}
function updateHandSel() {
  handEl.querySelectorAll('.ht').forEach(el => { const on = +el.dataset.id === ui.sel; el.classList.toggle('sel', on); el.setAttribute('aria-pressed', on); });
}
function renderControls() {
  const buy = $('#bBuy'), blind = $('#bBlind'), swap = $('#bSwap'), pass = $('#bAct'), hint = $('#bHint'), time = $('#bTime');
  const r = rulesOf(G), mine = isMyTurn(), free = mine && !G.needPick;
  const stuck = free && r.warn && !allMoves(G, G.turn).length;   // alıştırma ve seviye 1: oyun söyler
  const capped = free && r.pass === 'none' && G.market.length > 0 && G.draws >= DRAW_CAP && !allMoves(G, G.turn).length;   // çekiş sınırı doldu: sıra cezayla geçer
  const must = free && r.pass === 'none' && canDraw(G, 1) && !allMoves(G, G.turn).length;   // Zor ve Usta: pas yok, uyan taş bulunana kadar çekilir; oyun bunu söyler
  const n = ui.msel.length, D1 = '−' + DRAW_PENALTY, D2 = '−' + DRAW2_PENALTY;
  let txt = '';
  if (G.phase === 'play') {
    const cur = G.players[G.turn], note = ui.note ? ui.note + ' ' : '';
    const pre = note + (mine && G.finalBy != null ? (G.teams ? tx('{0} elini bitirdi: bu son turun.', G.players[G.finalBy].name) : tx('Rakip elini bitirdi: bu son turun.')) + ' ' : '');
    if (cur.type === 'ai') txt = G.teams ? tx('{0}{1} düşünüyor…', note, cur.name) : tx('{0}Rakip düşünüyor…', note);
    else if (!mine) txt = ui.note;
    else if (ui.warn) txt = ui.warn;
    else if (G.needPick) txt = tx('{0}Şimdi pazardan bir taş seç; elin yeniden {1} olsun.', pre, HAND);
    else if (n === 2) txt = tx('İki taş seçtin. 2 al düğmesiyle ikisini {0} puana alırsın.', D2);
    else if (n === 1 && r.swap === 'turn') txt = ui.sel != null ? tx('Takas düğmesine bas: taşlar yer değiştirir, sıra rakibe geçer.') : tx('Şimdi elinden vereceğin taşı seç, sonra Takas düğmesine bas.');
    else if (n === 1) txt = tx('Al düğmesi: {0}.{1}{2}', D1, (canDraw(G, 2) ? ' ' + tx('İkinci taşı da seçersen ikisi {0}.', D2) : ''), (r.swap === 'keep' && canSwap(G) ? ' ' + tx('Elinden de bir taş seçersen Takas −{0}.', r.swapCost) : ''));
    else if (ui.sel != null && !stuck) txt = r.marks ? (ui.selMoves.length ? tx('Parlayan yere dokun ya da taşı oraya sürükle.') : tx('Bu taş şu an hiçbir yere uymuyor.')) : tx('Koymak istediğin boş yere dokun ya da taşı oraya sürükle.');
    else if (must) txt = pre + tx('Uyan taşın yok: pazardan çekmelisin. Bir taş seç, sonra Al düğmesine bas ({0}). Bu turda {1} çekiş hakkın kaldı.', D1, DRAW_CAP - G.draws) + (canSwap(G) ? ' ' + tx('Takas da deneyebilirsin.') : '');
    else if (capped) txt = pre + tx('Çekiş sınırına geldin ({0} taş) ve hâlâ uyan taşın yok: Pas düğmesiyle sıra geçer (−{1}).', DRAW_CAP, CAP_PENALTY) + (canSwap(G) ? ' ' + tx('Önce takas deneyebilirsin.') : '');
    else if (stuck) txt = pre + (G.draws > 0 ? (canDraw(G, 1) || canBlind(G) ? tx('Hâlâ uyan taşın yok: pas geçebilir ya da bir taş daha çekebilirsin.') : tx('Hâlâ uyan taşın yok: pas geçebilirsin.'))
      : canBlind(G) ? tx('Uyan taşın yok. Pazardan seçip Al ({0}) ya da Deste ile kapalı çek (−{1}). Çektikten sonra pas geçebilirsin.', D1, BLIND_PENALTY)
      : canDraw(G, 1) ? tx('Uyan taşın yok. Pazardan bir taş seç, sonra Al düğmesine bas ({0}). Aldıktan sonra pas geçebilirsin.', D1) : tx('Uyan taşın yok, çekecek taş da kalmadı. Pas düğmesine bas.'));
    else txt = tx('{0}Sıra sende: {1}', pre, (r.pass === 'none' ? (r.draw === 'stuck' ? tx('taş koy ya da takas et; pas yok.') : tx('taş koy. Pazardan alabilir ya da takas edebilirsin; pas yok.')) : r.swap === 'turn' ? tx('taş koy, takas et ya da pas geç.') : r.swap ? tx('taş koy. Pazardan alabilir, takas edebilir ya da pas geçebilirsin.') : r.pass === 'free' ? tx('taş koy. Pazardan alabilir ya da pas geçebilirsin.') : r.blind ? tx('taş koy ya da taş çek: pazardan seçerek ({0}) ya da desteden kapalı (−{1}).', D1, BLIND_PENALTY) : tx('taş koy ya da pazardan taş al.')));
  }
  if (G.bulmaca) txt = G.phase === 'play' ? (G.bulmaca.goster ? tx('En iyi hamle işaretli: {0} puan.', G.bulmaca.best) : tx('Tek hamlen var. Masadaki en iyi hamle {0} puan: onu bul.', G.bulmaca.best)) : tx('{0} puan aldın.', G.bulmaca.pts);
  statusEl.textContent = txt;
  buy.hidden = !r.draw; buy.textContent = n === 2 ? tx('2 al {0}', D2) : tx('Al {0}', D1);
  buy.disabled = !(free && n >= 1 && canDraw(G, n));
  swap.hidden = !r.swap; swap.textContent = tx('Takas{0}', (r.swapCost ? ' −' + r.swapCost : ''));
  swap.disabled = !(free && canSwap(G) && ui.sel != null && n === 1);
  blind.hidden = !r.blind; blind.textContent = tx('Deste −{0}', BLIND_PENALTY); blind.disabled = !(free && canBlind(G));
  // Pas: taş çektikten sonra cezasızdır; çekmeden pas yalnızca serbest olduğu liglerde, bedeliyle. Zor ve Usta'da pas yoktur.
  const cp = free && canPass(G), pc = G.phase === 'play' ? passCostNow(G) : 0;
  pass.textContent = tx('Pas{0}', (pc ? ' −' + pc : ''));
  pass.hidden = r.pass === 'none' && !cp; pass.disabled = !cp;   // pas olmayan liglerde düğme yalnız çekecek taş kalmadığında ya da çekiş sınırı dolduğunda görünür
  hint.disabled = !canPlace(); hint.hidden = !r.hint || !boosts();
  hint.innerHTML = G.seviye === 0 ? tx('İpucu') : tx('İpucu') + '<span class="cost"><i class="inci"></i> ' + INCI.hint + '</span>';
  time.disabled = !mine; time.hidden = !r.timer || !boosts();
  timerEl.hidden = !r.timer; tnumEl.hidden = !r.timer;
}

// ---------- Hamle süresi ----------
const timerEl = $('#timer'), tbarEl = $('#tbar'), tnumEl = $('#tnum');
let tKey = null, tLeft = 0, tLast = 0;
// Pencere açıp ya da uygulamadan çıkıp düşünmek süreyi durdurmaz: turda toplam GRACE_MS bekleme payı vardır, sonrası hamle süresinden düşer.
// Oyunun kendi açtığı pencereler (tur, onay, el sonu) ve geçiş sahneleri süreyi durdurur. Uzaktan dönünce en az AWAY_MIN kalır.
const GRACE_MS = 10000, AWAY_MIN = 3000, FREE_DLG = { tour: 1, consent: 1, round: 1, gift: 1 };
let tGrace = GRACE_MS, hidAt = 0;
function awayCharge(ms) {
  if (!G || tKey == null || !isMyTurn() || cineOn || (!ov.hidden && FREE_DLG[dlgKind]) || !(ms > 0)) return;
  const use = Math.min(Math.max(0, tGrace), ms); tGrace -= use; ms -= use;
  if (ms > 0) { const was = tLeft; tLeft = Math.max(Math.min(tLeft, AWAY_MIN), tLeft - ms); addTime(G, was - tLeft); paintClocks(); }
  tLast = performance.now(); paintTimer(); saveGame();
}
function turnKey() { return G.round + ':' + G.turn + ':' + G.idle + ':' + G.draws + ':' + (G.needPick ? 'p' : '') + (G.swapped ? 's' : '') + Object.keys(G.cells).length; }
function paintTimer() {
  const on = tKey != null, total = (G.sure || 30) * 1000;
  timerEl.classList.toggle('on', on); timerEl.classList.toggle('low', on && tLeft <= 5000);
  tbarEl.style.transform = 'scaleX(' + (on ? Math.min(1, Math.max(0, tLeft / total)).toFixed(3) : 0) + ')';
  tnumEl.textContent = on ? Math.ceil(tLeft / 1000) : '';
}
function syncTimer() {
  if (rulesOf(G).timer && isMyTurn()) { const k = turnKey(); if (k !== tKey) { tKey = k; tLeft = (G.sure || 30) * 1000; tLast = performance.now(); tGrace = GRACE_MS; } }
  else tKey = null;
  paintTimer();
}
setInterval(() => {
  const now = performance.now(), dt = now - tLast; tLast = now;
  if (!G || tKey == null || !isMyTurn() || cineOn || document.hidden) return;
  if (!ov.hidden) { if (FREE_DLG[dlgKind]) return; if (tGrace > 0) { tGrace -= Math.min(dt, 1000); return; } }
  const before = Math.ceil(tLeft / 1000);
  tLeft -= Math.min(dt, 1000);
  addTime(G, Math.min(dt, 1000)); paintClocks();
  if (tLeft > 0 && tLeft <= 5000 && Math.ceil(tLeft / 1000) < before) sfx('tick');
  if (tLeft > 0) { paintTimer(); if (Math.ceil(tLeft / 1000) < before) saveGame(); return; }
  tLeft = 0; paintTimer();
  if (drag) { drag = null; ghostEl.hidden = true; }
  humanAct(true);   // süre doldu: ceza, sıra geçer
}, 200);

// Tam ekran (kullanıcı, 22 Kasım 2026: "küçük telefonlarda oyuna başladığında istediğinde tam ekran yapabilsin"):
// masanın köşesindeki düğme üst menüyü gizler, masa büyür; tarayıcı izin verirse ekranın tamamı da açılır. Uygulamada durum çubuğu gizlenir (native.js).
// Ekranı kapla (kullanıcı, 22 Kasım 2026: "masayı sığdır var, bir de ekranı kaplama olsun"): masa bütün ekranı kaplar;
// skor ve pazar üstte, durum satırı, ıstaka ve düğmeler altta masanın üstünde yarı saydam şeritlerde durur. Oyun aynen oynanır.
// Şeritler .app içinde kalır (öğeler taşınır, olay dinleyicileri korunur); çıkınca her öğe eski yerine döner.
function dokKur(on) {
  const app = document.querySelector('.app'); if (!app) return;
  let u = document.getElementById('dokUst'), a = document.getElementById('dokAlt');
  if (on) {
    if (!u) { u = document.createElement('div'); u.id = 'dokUst'; u.className = 'dok ust'; app.appendChild(u); }
    if (!a) { a = document.createElement('div'); a.id = 'dokAlt'; a.className = 'dok alt'; app.appendChild(a); }
    ['.scores', '.mrow'].forEach(q => { const e = app.querySelector(':scope > ' + q); if (e) u.appendChild(e); });
    ['.timer', '.srow', '.hand', '.actions'].forEach(q => { const e = app.querySelector(':scope > ' + q); if (e) a.appendChild(e); });
  } else if (u || a) {
    [...(u ? u.children : [])].forEach(e => app.insertBefore(e, boardEl));
    [...(a ? a.children : [])].forEach(e => app.insertBefore(e, u || a));
    if (u) u.remove(); if (a) a.remove();
  }
}
// Kapla açıkken masanın üstünü ve altını örten şeritler: sığdırma görünen orta bölgeye göre yapılır.
function dokPay() { const u = document.getElementById('dokUst'), a = document.getElementById('dokAlt'), r = [u ? u.offsetHeight : 0, a ? a.offsetHeight : 0]; document.body.style.setProperty('--dokalt', r[1] + 'px'); return r; }
function tamSet(on) {
  document.body.classList.toggle('tam', on); settings.tam = on; saveSettings(); dokKur(on);
  const b = document.getElementById('bTam'); if (b) { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? tx('Küçült') : tx('Ekranı kapla')); b.title = b.getAttribute('aria-label'); const t = b.querySelector('b'); if (t) t.textContent = b.getAttribute('aria-label'); }
  if (G) requestAnimationFrame(() => { renderHand(); refit(true); });
  try {
    const d = document, el = d.documentElement;
    if (on && !d.fullscreenElement && el.requestFullscreen && d.fullscreenEnabled) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    if (!on && d.fullscreenElement && d.exitFullscreen) d.exitFullscreen().catch(() => {});
  } catch (err) {}
  if (window.CINTEMANI_NATIVE && window.CINTEMANI_NATIVE.statusBar) window.CINTEMANI_NATIVE.statusBar(!on);
  track(on ? 'tam_ac' : 'tam_kapat'); later(refit, 60);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('tam') && ui.tamFs) tamSet(false); ui.tamFs = !!document.fullscreenElement; });
function render() { document.body.classList.toggle('bulm', !!(G && G.bulmaca)); const lr = document.getElementById('latR'); if (lr) lr.setAttribute('fill', 'url(#' + ({ kare: 'latq', alti: 'latx', tugla: 'latb' }[geoNow()] || 'lat') + ')'); renderHud(); renderMarket(); renderBoard(); renderHand(); renderControls(); syncTimer(); saveGame(); }

function fxText(x, y, big, small) {
  const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'fx');
  g.innerHTML = '<text class="fxn" x="' + x.toFixed(1) + '" y="' + (y + 12).toFixed(1) + '">' + big + '</text>' + (small ? '<text class="fxl" x="' + x.toFixed(1) + '" y="' + (y - 30).toFixed(1) + '">' + small + '</text>' : '');
  fxL.appendChild(g); setTimeout(() => g.remove(), 1500);
}
function fxBurst(x, y, kind) {   // bonus karesi alındı: halka ve ışınlar
  const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'burst bsp-' + kind); g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
  let h = '<circle class="bring" r="46"/><circle class="bring b2" r="46"/>';
  for (let k = 0; k < 10; k++) h += '<line class="bray" x1="0" y1="-34" x2="0" y2="-78" transform="rotate(' + (k * 36) + ')"/>';
  g.innerHTML = h; fxL.appendChild(g); setTimeout(() => g.remove(), 900);
}
function fx(r) {
  const [cx, cy] = centroid(cellPts(r.i, r.j, r.t));
  if (r.spotKind) fxBurst(cx, cy, r.spotKind);
  fxText(cx, cy, '+' + r.total, r.kind === 'motif' ? (r.motifs.length > 1 ? tx('{0} çintemani!', r.motifs.length) : tx('Çintemani!')) : r.spotKind ? tx('Bonus {0}', SPOT_LABEL[r.spotKind]) : r.quick ? tx('Hızlı +{0}', r.quick) : '');
}

// ---------- Şekillerim: biten her oyunun masadaki son görüntüsü ----------
// Görüntü resim olarak değil, masanın dizilişi olarak saklanır (oyun başına 1 KB kadar) ve istenince yeniden çizilir.
const SHAPE_KEY = 'cintemani-sekiller', SHAPE_MAX = 30;
let shapes = [];
function loadShapes() { try { const a = JSON.parse(localStorage.getItem(SHAPE_KEY) || '[]'); if (Array.isArray(a)) shapes = a; } catch (err) {} }
function saveShapes() { try { localStorage.setItem(SHAPE_KEY, JSON.stringify(shapes)); } catch (err) {} }
function snapBoard() {
  if (G.snapT || G.phase !== 'gameOver') return;
  const cells = Object.keys(G.cells).map(k => parseK(k).concat(G.cells[k].vals));
  if (cells.length < 3) return;
  const sm = G.summary; G.snapT = Date.now();
  shapes.unshift({ t: G.snapT, kat: G.kat || 0, mode: G.mode, sc: sideScores(G), L: faceMode(), geo: G.geo || 'tri', res: sm.champion == null ? 't' : G.mode !== 'ai' ? 'w' : sm.champion === 0 ? 'w' : 'l', set: setNow(), cells, motifs: Object.keys(G.motifs), fav: false });
  while (shapes.length > SHAPE_MAX) { let i = shapes.length - 1; while (i > 0 && shapes[i].fav) i--; shapes.splice(i, 1); }   // yer açılırken yarışma adayları korunur
  saveShapes();
}
function shapeParts(sn) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, sides = '', tops = '', mot = ''; const sh = ['', '', ''];
  labOverride = +sn.L || 0;
  for (const c of sn.cells) {
    const P = cellPts(c[0], c[1], c[2], sn.geo); P.forEach(q => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
    const t = tileParts(P, c.slice(3), true, false, sn.set);
    for (let n = 0; n < 3; n++) sh[n] += t.sh[n];
    sides += t.side; tops += '<g class="tile">' + t.top + '</g>';
  }
  labOverride = null;
  for (const vk of (sn.motifs || [])) {
    const v = vk.split(',').map(Number), sg = sn.geo || (sn.cells.some(c => c[2] === 2) ? 'kare' : 'tri'), q = ptPos(v[0], v[1], cellT(sg), sg);
    mot += '<g class="motif" transform="translate(' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ')"><circle class="msh" cy="2.6" r="13.4"/><circle class="md" r="13"/><circle class="tov" r="13" fill="url(#gDome)"/><circle class="dt" cx="0" cy="-4.6" r="2.7"/><circle class="dt" cx="-4.4" cy="3.2" r="2.7"/><circle class="dt" cx="4.4" cy="3.2" r="2.7"/></g>';
  }
  const size = Math.max(x1 - x0, y1 - y0) + 70, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + 6;
  return { vb: [cx - size / 2, cy - size / 2, size], body: shadowLayers(sh) + sides + tops + mot };
}
function shapeSvg(sn) { const p = shapeParts(sn); return '<svg class="shp" data-set="' + sn.set + '" viewBox="' + p.vb[0].toFixed(0) + ' ' + p.vb[1].toFixed(0) + ' ' + p.vb[2].toFixed(0) + ' ' + p.vb[2].toFixed(0) + '" aria-hidden="true">' + p.body + '</svg>'; }
const RES = { w: tx('Kazandın'), l: tx('Kaybettin'), t: tx('Berabere') };
function shapeCap(sn) {
  const d = new Date(sn.t);
  return d.toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short' }) + ' · ' + (sn.kat ? (isOzel(sn.kat) ? STAGES[sn.kat].name : tx('Seviye {0}', sn.kat)) : sn.mode === 'local' ? tx('İki kişi') : tx('Alıştırma')) + ' · ' + sn.sc[0] + ':' + sn.sc[1] + (sn.mode === 'ai' ? ' · ' + RES[sn.res] : '');
}
// Görüntüyü PNG yapar: stiller ve renkler dosyanın içine yazılır ki uygulama dışında da aynı görünsün.
function shapePng(sn, cb) {
  const probe = document.createElement('div'); probe.setAttribute('data-set', sn.set); probe.style.display = 'none'; document.body.appendChild(probe);
  const cs = getComputedStyle(probe), v = n => cs.getPropertyValue(n).trim(); const C = {};
  ['--tile', '--tile-edge', '--tile-side', '--on-num', '--n0', '--n1', '--n2', '--n3', '--n4', '--n5', '--n6', '--gold', '--on-gold'].forEach(n => { C[n] = v(n); });
  [0, 1, 2, 3, 4, 5, 6].forEach(n => { C['--o' + n] = v('--o' + n) || C['--on-num']; });
  probe.remove();
  const p = shapeParts(sn), F = 'Georgia,"Times New Roman",serif', X = p.vb[0], Y = p.vb[1], S = p.vb[2];
  const css = '.tface{fill:' + C['--tile'] + ';stroke:' + C['--tile-edge'] + ';stroke-width:1.2}.tside{fill:' + C['--tile-side'] + ';stroke:' + C['--tile-side'] + ';stroke-linejoin:round}.tlip{fill:#000;stroke:#000;stroke-linejoin:round;opacity:.2}' + '.tsh{fill:#101a33;stroke:#101a33;stroke-linejoin:round}.shl1{opacity:.3}.shl2{opacity:.15}.shl3{opacity:.09}.bnsh{fill:#000;opacity:.22}.msh{fill:#000;opacity:.3}' + [0, 1, 2, 3, 4, 5, 6].map(n => '.w' + n + '{fill:' + C['--n' + n] + '}').join('') + '.td{font-family:' + F + ';font-weight:700;fill:' + C['--on-num'] + ';text-anchor:middle}' + [0, 1, 2, 3, 4, 5, 6].map(n => '.td.o' + n + '{fill:' + C['--o' + n] + '}').join('') + '.md{fill:' + C['--gold'] + ';stroke:' + C['--tile'] + ';stroke-width:2.5}.dt{fill:' + C['--on-gold'] + '}' + '.wm{font-family:' + F + ';font-weight:700;fill:#14203a}.wm2{font-family:' + F + ';fill:#56617a}';
  const svgText = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="' + X + ' ' + Y + ' ' + S + ' ' + S + '"><defs>' + $('#svg defs').innerHTML + '<radialGradient id="xbg" cx=".45" cy=".35" r=".8"><stop offset="0" stop-color="#edf1f8"/><stop offset=".6" stop-color="#dbe3f0"/><stop offset="1" stop-color="#bfcbe0"/></radialGradient></defs><style>' + css + '</style>' + '<rect x="' + X + '" y="' + Y + '" width="' + S + '" height="' + S + '" fill="url(#xbg)"/>' + p.body + '<text class="wm" x="' + (X + S * 0.04) + '" y="' + (Y + S * 0.965) + '" font-size="' + (S * 0.042) + '">' + BRAND + '</text>' + '<text class="wm2" x="' + (X + S * 0.96) + '" y="' + (Y + S * 0.965) + '" font-size="' + (S * 0.032) + '" text-anchor="end">' + esc(shapeCap(sn).replace(/ · (Kazandın|Kaybettin|Berabere)$/, '')) + '</text></svg>';
  const img = new Image();
  img.onload = () => { try { const cv = document.createElement('canvas'); cv.width = cv.height = 1080; cv.getContext('2d').drawImage(img, 0, 0, 1080, 1080); cv.toBlob(b => cb(b), 'image/png'); } catch (err) { cb(null); } };
  img.onerror = () => cb(null);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
}
function exportShape(sn, say) {
  shapePng(sn, blob => {
    if (!blob) { say(tx('Görüntü hazırlanamadı.')); return; }
    const name = 'cintemani-' + sn.t + '.png';
    try {
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: GAME_NAME }).then(() => say(tx('Paylaşıldı.')), () => say('')); return; }
    } catch (err) {}
    const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    say(tx('Görüntü indirildi: {0}', name));
  });
}
function showShapesDlg() {
  const favs = shapes.filter(x => x.fav).length;
  openDlg('<h2 id="dlgT">'
      + tx('Şekillerim') + '</h2><p class="note">'
      + tx('Biten her oyunun masadaki son görüntüsü buraya kaydedilir (son {0} oyun). Beğendiğini yıldızla: ileride açılacak "en özgün şekil" yarışmasına adayın olur ve silinmez.{1}', SHAPE_MAX, (favs ? ' '
      + tx('Aday sayın: {0}.', favs) : '')) + '</p>'
      + (shapes.length ? '<div class="sgrid">' + shapes.map((sn, i) => '<button type="button" class="scard" data-shape="' + i + '" aria-label="' + esc(shapeCap(sn)) + '">' + shapeSvg(sn) + '<small>'
      + (sn.fav ? '★ ' : '') + esc(shapeCap(sn)) + '</small></button>').join('') + '</div>'
      : '<p>' + tx('Henüz kayıtlı şekil yok. İlk oyununu bitirince burada görünür.') + '</p>') + '<div class="foot"><button class="btn pri" id="dClose" type="button" data-focus>' + tx('Kapat') + '</button></div>', 'shapes');
}
function showShapeDlg(i, msg) {
  const sn = shapes[i]; if (!sn) { showShapesDlg(); return; }
  openDlg('<h2 id="dlgT">' + esc(shapeCap(sn)) + '</h2>' + shapeSvg(sn)
      + '<p class="note" id="shpMsg" aria-live="polite">' + esc(msg || (sn.fav ? tx('Yarışma adayın. Yarışma açılınca gönderebileceksin.') : '')) + '</p><div class="foot"><button class="btn" data-sdel="' + i + '" type="button">'
          + tx('Sil') + '</button><button class="btn" data-sfav="' + i + '" type="button" aria-pressed="' + !!sn.fav + '">'
      + (sn.fav ? tx('★ Aday') : tx('☆ Yarışma adayı yap')) + '</button><button class="btn" data-ssave="' + i + '" type="button">' + tx('Kaydet / paylaş') + '</button><button class="btn pri" id="dShapes" type="button" data-focus>' + tx('Geri') + '</button></div>', 'shape');
}
// Pencereyi kapat: oyun bitmişse sonuç penceresine geri dönülür.
function backDlg() { if (G && G.phase !== 'play' && dlgKind !== 'round') showRoundDlg(); else closeDlg(); }

// ---------- Geçiş sahneleri (oyun öncesi ve sonrası) ----------
// Tam ekran, CSS 3B dönüşümleriyle. Dokununca geçilir. Sahne sürerken süre işlemez, rakip beklemede kalır.
const cineEl = $('#cine'); let cineOn = false, cineT = 0, cineEnd = null;
const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function cine(html, cls, ms, cb, lock) {
  if (cineEnd) cineEnd(true);
  const t0 = performance.now(); cineOn = true;
  cineEl.className = 'cine ' + cls; cineEl.innerHTML = html + (lock ? '' : '<span class="cskip">' + tx('Geçmek için dokun') + '</span>'); cineEl.hidden = false;
  cineEnd = quiet => {
    clearTimeout(cineT); cineEnd = null; cineOn = false; cineEl.onclick = null;
    const d = performance.now() - t0; for (const id in ui.mReveal) ui.mReveal[id] += d;   // hafıza pazarı sahne boyunca beklemiş sayılır
    tLast = performance.now();
    cineEl.classList.add('out'); setTimeout(() => { if (!cineOn) { cineEl.hidden = true; cineEl.innerHTML = ''; } }, 240);
    if (!quiet && cb) cb();
  };
  cineT = setTimeout(() => cineEnd && cineEnd(), calm() ? Math.min(ms, 1400) : ms);
  cineEl.onclick = lock ? null : () => { if (cineEnd && performance.now() - t0 > 350) cineEnd(); };
}
const bareTile = vals => '<svg viewBox="-2 -2 104 93" aria-hidden="true"><g class="tile">' + tileParts(UP, vals, true).top + '</g></svg>';
const MEDAL = '<svg viewBox="-16 -16 32 32" aria-hidden="true"><g class="motif"><circle class="msh" cy="1.6" r="14"/><circle class="md" r="13"/><circle class="tov" r="13" fill="url(#gDome)"/><circle class="dt" cx="0" cy="-4.6" r="2.7"/><circle class="dt" cx="-4.4" cy="3.2" r="2.7"/><circle class="dt" cx="4.4" cy="3.2" r="2.7"/></g></svg>';
// Açılış sahnesi: uygulama açılırken bir kez oynar. Altı kalın taş derinlikten dönerek gelip eğik bir sahnede çintemani kurar,
// madalyon yükselip döner, oyunun adı harf harf doğrulur. Dokununca geçilir; ilk açılıştan sonraki açılışlarda daha kısadır.
// Görünüşü app.css içinde ".cine.acilis" altındadır; bütün süreler --t ile ölçeklenir.
let booting = false;
// 3B render görselleri (www/img/acilis; tools/acilis-gorselleri.py üretir). Ölçüler o betiğin yazdığı olculer.json ile aynıdır.
const AC_IMGS = ['zemin', 'altigen', 'golge', 'halka', 'madalyon-on', 'madalyon-sol', 'madalyon-sag', 'tas1a', 'tas1b', 'tas2a', 'tas2b', 'tas3a', 'tas3b', 'tas4a', 'tas4b', 'tas5a', 'tas5b', 'tas6a', 'tas6b',
  'harf-T', 'harf-I', 'harf-I-noktali', 'harf-N', 'harf-E', 'harf-M', 'harf-A'];
const AC_HEX = { aspect: 1.4684, c: [50.09, 43.16], v: [[29.66, 4.08], [70.25, 4.08], [97.22, 41.84], [75.27, 87.63], [24.64, 87.63], [2.69, 41.84]], sh: [0.81, 2.37, 98.39], ring: 1.3617 };
const AC_GL = { 'T': ['harf-T', 0.8308, 1], 'I': ['harf-I', 0.4846, 1], 'İ': ['harf-I-noktali', 0.4846, 1.2692], 'N': ['harf-N', 0.9385, 1], 'E': ['harf-E', 0.7692, 1], 'M': ['harf-M', 1.1231, 1], 'A': ['harf-A', 0.9, 1] };
function acSrc(n) { const d = window.TINTEMA_ACILIS; return (d && d[n]) || 'img/acilis/' + n + '.webp'; }   // tek dosyalık sürümde görseller sayfaya gömülüdür
function acLoad() {
  return new Promise(res => {
    let left = AC_IMGS.length, done = false; const fin = v => { if (!done) { done = true; res(v); } };
    AC_IMGS.forEach(n => { const im = new Image(); im.onload = () => { if (--left === 0) fin(true); }; im.onerror = () => fin(false); im.src = acSrc(n); });
    setTimeout(() => fin(false), 2500);
  });
}
// Açılış sahnesi, render görselleriyle. Sahne arka plan görselinin ölçüsünde kurulur (1290 × 2796): dar ekranda ekranı kaplar,
// geniş ekranda ortada durur. Taşlar önce alttan (A), sonra yandan (B) görünen pozlarıyla düşer; yere değdikleri anda
// kurulmuş altıgen görselinin o taşa ait dilimi belirir, böylece son görüntü tek bir render ile birebir aynıdır.
function openingRenderHtml() {
  const vw = window.innerWidth, vh = window.innerHeight, wide = vw / vh > 0.65;
  const sw = wide ? vh * 0.4614 : Math.max(vw, vh * 0.4614), sh = sw * 2796 / 1290, px = n => n.toFixed(1) + 'px';
  const bw = sw * 0.78, bh = bw / AC_HEX.aspect, C = AC_HEX.c, bl = sw * 0.5 - bw * C[0] / 100, bt = sh * 0.77 - bh * C[1] / 100;
  const ext = q => (C[0] + (q[0] - C[0]) * 1.8).toFixed(1) + '% ' + (C[1] + (q[1] - C[1]) * 1.8).toFixed(1) + '%';
  const order = [0, 5, 1, 4, 2, 3];   // uzaktaki taş önce, öndeki en son iner
  let wedges = '', fly = '';
  for (let k = 0; k < 6; k++) {
    const a = AC_HEX.v[k], b = AC_HEX.v[(k + 1) % 6], d = order.indexOf(k);
    wedges += '<img class="rw" alt="" src="' + acSrc('altigen') + '" style="--d:' + d + ';clip-path:polygon(' + C[0] + '% ' + C[1] + '%,' + ext(a) + ',' + ext(b) + ')">';
    const tx = bl + bw * (C[0] + a[0] + b[0]) / 300, ty = bt + bh * (C[1] + a[1] + b[1]) / 300, side = k % 2 ? 1 : -1;
    fly += '<div class="rf" style="--d:' + d + ';--sx:' + px(tx + side * sw * (0.16 + 0.05 * d)) + ';--sy:' + px(sh - vh * 1.12) + ';--tx:' + px(tx) + ';--ty:' + px(ty - bh * 0.3) + ';--r0:' + (side * (48 + d * 19)) + 'deg">'
      + '<img class="pa" alt="" src="' + acSrc('tas' + (k + 1) + 'a') + '"><img class="pb" alt="" src="' + acSrc('tas' + (k + 1) + 'b') + '"></div>';
  }
  const S = AC_HEX.sh, rw = 90, rh = rw * AC_HEX.aspect / AC_HEX.ring;
  const hex = '<div class="rhex" style="left:' + px(bl) + ';top:' + px(bt) + ';width:' + px(bw) + ';height:' + px(bh) + '">'
    + '<img class="rsh" alt="" src="' + acSrc('golge') + '" style="left:' + S[0] + '%;top:' + S[1] + '%;width:' + S[2] + '%">' + wedges
    + '<img class="rring" alt="" src="' + acSrc('halka') + '" style="left:' + (C[0] - rw / 2).toFixed(1) + '%;top:' + (C[1] - rh / 2).toFixed(1) + '%;width:' + rw + '%"></div>';
  const chars = Array.from(BRAND), lh = Math.min(sh * 0.057, sw * 0.86 / chars.reduce((t, c) => t + AC_GL[c][1] + 0.02, 0));
  const name = chars.map((c, i) => { const g = AC_GL[c]; return '<span class="rl" style="--i:' + i + ';--g:url(' + acSrc(g[0]) + ');width:' + px(lh * g[1]) + ';height:' + px(lh * g[2]) + '"><img alt="" src="' + acSrc(g[0]) + '"></span>'; }).join('');
  let motes = '';
  for (let k = 0; k < 14; k++) motes += '<i class="amote" style="--x:' + ((k * 37 + 11) % 100) + '%;--y:' + ((k * 53 + 7) % 90) + '%;--d:' + (4 + (k * 7) % 9) + 'px;--z:0px;--u:' + (2.2 + (k % 5) * 0.6) + '"></i>';
  return [wide, '<div class="rs" style="left:' + px((vw - sw) / 2) + ';width:' + px(sw) + ';height:' + px(sh) + ';--sw:' + px(sw) + ';--sh:' + px(sh) + ';--lh:' + px(lh) + '">'
    + '<div class="rbg" style="background-image:url(' + acSrc('zemin') + ')"></div><div class="rglow"></div>' + motes
    + '<div class="rfg">' + hex + fly + '<div class="rmed"><div><img class="mo" alt="" src="' + acSrc('madalyon-on') + '"><img class="mr" alt="" src="' + acSrc('madalyon-sag') + '"><img class="ms" alt="" src="' + acSrc('madalyon-sol') + '"></div></div></div>'
    + '<h2 class="rname" aria-label="' + GAME_NAME + '">' + name + '</h2></div><span class="cskip">' + tx('Geçmek için dokun') + '</span>'];
}
// Üç kol (yedek açılışlar): 3B sahnedeki gibi önde altıgenler, solda kareler, sağda dikdörtgenler. u: bir birim (üçgen kenarı 100) kaç piksel.
// Parçalar sahnenin yatık zemininde durur; kol yönünden, yukarıdan dönerek uçup yerine oturur. f: taşın birime göre ölçeği.
const KOL2 = [{ g: 'alti', ang: 90, r: [168, 240], f: 0.6 }, { g: 'kare', ang: 215, r: [152, 214], f: 0.58 }, { g: 'tugla', ang: 325, r: [152, 218], f: 0.58 }];
function kolHtml(u) {
  let h = '';
  KOL2.forEach((k, a) => { const d = GIRIS[k.g], ca = Math.cos(k.ang * Math.PI / 180), sa = Math.sin(k.ang * Math.PI / 180), sc = k.f * u;
    k.r.forEach((r, j) => {
      const W = d.vb[2] * sc, l = ca * r * u - (d.c[0] - d.vb[0]) * sc, t = sa * r * u - (d.c[1] - d.vb[1]) * sc;
      h += '<div class="kp" style="left:' + l.toFixed(1) + 'px;top:' + t.toFixed(1) + 'px;width:' + W.toFixed(1) + 'px;--d:' + (0.25 + j * 0.3 + a * 0.05).toFixed(2) + ';--kx:' + (ca * 340).toFixed(0) + 'px;--ky:' + (sa * 340).toFixed(0) + 'px;--kr:' + ((j % 2 ? 1 : -1) * (150 + a * 40)) + 'deg;transform:rotate(' + (k.g === 'alti' ? 0 : k.ang) + 'deg)">'
        + '<svg viewBox="' + d.vb.map(x => x.toFixed(1)).join(' ') + '" aria-hidden="true">' + tileMarkup(d.P, d.vals(j + a), '', true, false, 'iznik') + '</svg></div>';
    }); });
  return '<div class="kol">' + h + '</div>';
}
// Yedek açılış sahnesi (yalnız CSS): görseller yüklenemezse oynar. Altı kalın taş derinlikten dönerek gelip eğik bir sahnede çintemani kurar.
function openingCssHtml() {
  const v = 1, o = [2, 3, 4, 5, 0, 2];
  let hex = '';
  for (let k = 0; k < 6; k++) {
    let th = ''; for (let z = 1; z <= 7; z++) th += '<i style="--z:' + z + ';background:' + ['#d6c7a6', '#c6b592', '#b3a17f', '#9f8d6d', '#8a7a5d', '#74664e', '#5e5240'][z - 1] + '"></i>';   // taşın kalınlığı: üst yüzün altına dizilen katmanlar
    hex += '<div class="atile" style="--k:' + k + '"><div class="abody">' + th + bareTile([v, o[(k + 5) % 6], o[k]]) + '</div></div>';
  }
  let motes = '';
  for (let k = 0; k < 14; k++) motes += '<i class="amote" style="--x:' + ((k * 37 + 11) % 100) + '%;--y:' + ((k * 53 + 7) % 90) + '%;--d:' + (4 + (k * 7) % 9) + 'px;--z:' + ((k * 89) % 500 - 250) + 'px;--u:' + (2.2 + (k % 5) * 0.6) + '"></i>';
  const name = Array.from(BRAND).map((c, i) => '<span style="--i:' + i + '" data-c="' + c + '">' + c + '</span>').join('');
  return '<div class="az" style="--s:' + Math.min(1.3, Math.max(0.8, window.innerWidth / 330)).toFixed(2) + '"><div class="afloor"></div>' + motes
    + '<div class="aorbit"><div class="aglow"></div><div class="astage"><div class="ashadow"></div><div class="ahex">' + hex + '</div>' + kolHtml(0.74) + '<div class="amsh"></div><div class="aring"></div><div class="amed">' + MEDAL + '</div></div></div>'
    + '<h2 class="aname" aria-label="' + GAME_NAME + '">' + name + '</h2></div><span class="cskip">' + tx('Geçmek için dokun') + '</span>';
}
// Açılış sahnesi: uygulama açılırken bir kez oynar. Önce render görselleri yüklenir; yüklenirse onlarla, yüklenemezse CSS sahnesiyle oynar.
// Dokununca geçilir; ilk açılıştan sonraki açılışlarda daha kısadır. Görünüşü app.css içinde ".cine.acilis" altındadır; süreler --t ile ölçeklenir.
function opening(done) {
  let first = true, snd = true;
  try { const st = JSON.parse(localStorage.getItem('cintemani-ayar') || 'null'); if (st && st.mode) { first = false; snd = st.sound !== false; } } catch (err) {}
  if (CFG.NO_CINE || !cineEl) { done(); return; }
  let t0 = performance.now(), fin = false, T = 0, stop3 = null;
  cineOn = true;
  cineEl.className = 'cine acilis' + (first ? '' : ' hizli'); cineEl.innerHTML = ''; cineEl.hidden = false;
  const end = () => {
    if (fin) return; fin = true;
    clearTimeout(T); cineEl.onclick = null; cineEl.onpointermove = null; cineOn = false;
    done();   // oyun sahnenin altında hazırlanır, sahne üstünden solarak kalkar
    cineEl.classList.add('out'); setTimeout(() => { if (stop3) stop3(); if (!cineOn) { cineEl.hidden = true; cineEl.innerHTML = ''; } }, 240);
  };
  cineEl.onclick = () => { if (performance.now() - t0 > 500) end(); };
  // Parmak ya da imleç gezdikçe sahne hafifçe kayar: derinlik duygusu
  cineEl.onpointermove = e => { const z = cineEl.querySelector('.az,.rs'); if (z) { z.style.setProperty('--px', ((e.clientX / window.innerWidth - 0.5) * 16).toFixed(1)); z.style.setProperty('--py', ((0.5 - e.clientY / window.innerHeight) * 10).toFixed(1)); } };
  // 1) Gerçek 3B sahne (WebGL, acilis3b.js). Kurulamazsa 2) render görselleriyle, o da olmazsa 3) yalnız CSS ile oynar.
  const gl3 = !CFG.NO_3B && !CFG.NO_GL && window.Acilis3B ? window.Acilis3B.start(cineEl, { brand: BRAND, scale: first ? 1 : 0.72, calm: calm(), marks: CFG.ACILIS_ISARET || 'sayi' }) : null;
  if (gl3) {
    let motes = '';
    for (let k = 0; k < 14; k++) motes += '<i class="amote" style="--x:' + ((k * 37 + 11) % 100) + '%;--y:' + ((k * 53 + 7) % 90) + '%;--d:' + (4 + (k * 7) % 9) + 'px;--z:0px;--u:' + (2.2 + (k % 5) * 0.6) + '"></i>';
    cineEl.classList.add('gl'); cineEl.insertAdjacentHTML('beforeend', motes + '<h2 class="acad">' + GAME_NAME + '</h2><span class="cskip">' + tx('Geçmek için dokun') + '</span>');
    cineEl.onpointermove = e => gl3.point((e.clientX / window.innerWidth - 0.5) * 2, (0.5 - e.clientY / window.innerHeight) * 2);
    stop3 = () => gl3.stop();
    if (snd) sfx('intro');
    T = setTimeout(end, calm() ? 1500 : first ? 4600 : 3300);
    return;
  }
  (CFG.NO_3B || !CFG.RENDER_ACILIS ? Promise.resolve(false) : acLoad()).then(ok => {   // 3B kurulamazsa CSS sahnesi: üç kollu (bütün biçimler); render görselleri yalnız üçgen olduğu için kapalı
    if (fin) return;
    if (ok) { const r = openingRenderHtml(); cineEl.classList.add('r3'); if (r[0]) cineEl.classList.add('genis'); cineEl.innerHTML = r[1]; }
    else cineEl.innerHTML = openingCssHtml();
    t0 = performance.now();
    if (snd) sfx('intro');
    T = setTimeout(end, calm() ? 1500 : first ? 4600 : 3300);
  });
}
// Oyun öncesi: altı taş uzaydan gelip bir çintemani kurar, altından seviye kartı döner.
// Giriş sahnesi biçime göre: üçgende altı taş halka olur; karede dört taş kare, altıgende yedi taş çiçek, dikdörtgende üç sıra duvar örer.
// Her parça: son yeri (x, y, px), geldiği yön (gx, gy) ve sıra (k). Taşlar oyuncunun seçili setiyle çizilir.
const GIRIS = {
  kare: { P: SQ_P, vb: [-4, -4, 108, 116], c: [50, 50], s: 0.7, vals: k => [k % 4, (k + 1) % 4, (k + 3) % 4, (k + 2) % 4],
    at: [[-36, -36, -1, -1], [36, -36, 1, -1], [36, 36, 1, 1], [-36, 36, -1, 1]] },
  alti: { P: HX_P, vb: [-4, -4, HX_W + 8, 2 * HX_R + 16], c: [HX_W / 2, HX_R], s: 0.5, vals: k => [k % 3, (k + 1) % 3, (k + 2) % 3, k % 3, (k + 1) % 3, (k + 2) % 3],
    at: [[0, 0, 0, -1]].concat([0, 1, 2, 3, 4, 5].map(k => { const a = k * Math.PI / 3; return [54 * Math.cos(a), 54 * Math.sin(a), Math.cos(a), Math.sin(a)]; })) },
  tugla: { P: TG_P, vb: [-4, -4, 2 * TG_W + 8, TG_H + 16], c: [TG_W, TG_H / 2], s: 0.52, vals: k => [k % 3, (k + 2) % 3, (k + 1) % 3, k % 3, (k + 1) % 3, (k + 2) % 3],
    at: [[-64, 38, -1, 0], [0, 38, 0, 1], [64, 38, 1, 0], [-32, 0, -1, 0], [32, 0, 1, 0], [-32, -38, 0, -1], [32, -38, 0, -1]] }
};
function girisSet(geo) {
  const d = GIRIS[geo]; if (!d) return '';
  return '<div class="gset g-' + geo + '">' + d.at.map((a, k) => {
    const w = d.vb[2] * d.s, l = a[0] - (d.c[0] - d.vb[0]) * d.s, t = a[1] - (d.c[1] - d.vb[1]) * d.s;
    return '<div class="gp" style="--k:' + k + ';left:' + l.toFixed(1) + 'px;top:' + t.toFixed(1) + 'px;width:' + w.toFixed(1) + 'px;--gx:' + (a[2] * 260).toFixed(0) + 'px;--gy:' + (a[3] * 260 - 120).toFixed(0) + 'px;--gr:' + ((k % 2 ? 1 : -1) * (60 + k * 25)) + 'deg">'
      + '<svg viewBox="' + d.vb.map(x => x.toFixed(1)).join(' ') + '" aria-hidden="true">' + tileMarkup(d.P, d.vals(k), '', true) + '</svg></div>';
  }).join('') + '</div>';
}
function introHtml() {
  const v = G.kat ? (G.kat - 1) % 6 : 2, o = [1, 2, 3, 4, 5, 0].map(x => (x + v) % 6), geo = G.geo && GIRIS[G.geo] ? G.geo : '';
  let ring = '';
  if (!geo) for (let k = 0; k < 6; k++) ring += '<div class="ctile" style="--k:' + k + '">' + bareTile([v, o[(k + 5) % 6], o[k]]) + '</div>';
  const st = G.kat ? STAGES[G.kat] : null, R = RANKS[rankOf(progress.xp)], gad = geo ? ' · ' + GEO_LIST[geo].ad.toLocaleUpperCase(I18N.locale) : '';
  return '<div class="cbox">' + (geo ? girisSet(geo) : '<div class="cring">' + ring + '</div>') + '<div class="cmed">' + MEDAL + '</div></div><div class="ccard"><small>'
      + (st ? (st.ozel ? tx('ÖZEL MASA') : tx('SEVİYE {0} · {1}', G.kat, rulesOf(G).name.toLocaleUpperCase(I18N.locale))) : tx('ALIŞTIRMA')) + gad + '</small><b>'
      + (st ? st.name : tx('Isınma turu')) + '</b>'
      + (G.fee ? '<div class="crow"><span>'
          + tx('Giriş <i class="akce"></i> {0}', fmt(G.fee)) + '</span><span>'
          + tx('Ödül <i class="akce"></i> {0}', fmt(G.prize)) + '</span></div>' : '<div class="crow"><span>'
          + tx('Ücretsiz') + '</span></div>') + '<div class="cinfo">'
          + (st && st.ozel ? OZEL_INFO[st.ozel] + '. ' : '') + kazanmaKurali(rulesOf(G), !!G.teams, true, G.kazan) + ' ' + tx('{0}{1}Masada 6 bonus karesi var.', (G.fee && R.bonus ? tx('{0} rütbesi: ödüle +%{1} eklendi.', R.name, R.bonus) + ' ' : ''), (G.fee && progress.streak ? tx('{0} galibiyetlik serin var: kazanırsan seri bonusu +%{1}.', progress.streak, Math.min(STREAK.max, STREAK.step * progress.streak)) + ' ' : '')) + '</div></div>';
}
// Oyun sonrası: kazanana dönen madalyon ve saçılan akçeler, kaybedene devrilen taşlar.
function outroHtml() {
  const sm = G.summary, ai = G.mode === 'ai', won = ai ? sm.champion === 0 : sm.champion != null, tie = sm.champion == null;
  let top = '';
  if (won) {
    let coins = '';
    for (let k = 0; k < 18; k++) coins += '<i class="coin" style="--a:' + (k * 20 + (k % 3) * 7) + 'deg;--d:' + (150 + (k * 53) % 170) + 'px;--z:' + ((k * 97) % 260 - 60) + 'px;--t:' + (350 + (k * 45) % 420) + 'ms"></i>';
    top = '<div class="cbox"><div class="coins">' + coins + '</div><div class="cmed spin">' + MEDAL + '</div></div>';
  } else {
    const vs = [[5, 3, 1], [2, 4, 0], [1, 5, 3]], d = GIRIS[G.geo];
    top = '<div class="cbox fall' + (d ? ' f-' + G.geo : '') + '">' + vs.map((v, k) => '<div class="ftile" style="--k:' + k + '">' + (d ? '<svg viewBox="' + d.vb.map(x => x.toFixed(1)).join(' ') + '" aria-hidden="true">' + tileMarkup(d.P, d.vals(k), '', true) + '</svg>' : bareTile(v)) + '</div>').join('') + '</div>';
  }
  const title = tie ? tx('Berabere') : ai ? (G.teams ? (won ? tx('Takımın kazandı!') : tx('Rakip takım kazandı')) : won ? tx('Kazandın!') : tx('Rakip kazandı')) : tx('{0} kazandı', G.players[sm.champion].name);
  let row = '';
  if (ai && G.fee) row = G.assistWin ? '<span>' + tx('Yardımlı galibiyet: ödül yok') + '</span>' : won ? '<span><i class="akce"></i> +' + fmt((G.payout || 0) + (G.streakBonus || 0)) + '</span><span><i class="inci"></i> +' + (G.winInci || 0) + '</span>' : tie ? '<span>'
      + tx('Giriş geri verildi: <i class="akce"></i> {0}', fmt(G.fee)) + '</span>' : '<span>'
      + tx('Giriş gitti: <i class="akce"></i> −{0}', fmt(G.fee)) + '</span>';
  return top + '<div class="ccard"><small>'
      + (G.kat ? (isOzel(G.kat) ? tx('ÖZEL MASA') + ' · ' + STAGES[G.kat].name.toLocaleUpperCase(I18N.locale) : tx('SEVİYE {0} · {1}', G.kat, STAGES[G.kat].name.toLocaleUpperCase(I18N.locale))) : tx('ALIŞTIRMA')) + '</small><b>' + esc(title) + '</b>' + '<div class="crow big"><span>' + sideScores(G).join(' : ') + '</span></div>'
      + (row ? '<div class="crow">' + row + '</div>' : '') + '<div class="cinfo">'
      + (G.xpGain ? tx('+{0} ustalık puanı', fmt(G.xpGain)) : '')
      + (G.rankUp ? ' ' + tx('· Yeni rütbe: {0}', RANKS[G.rankUp].name) : '') + '</div></div>';
}
function endFlow() {
  snapBoard();
  if (G.phase !== 'gameOver' || CFG.NO_CINE) { showRoundDlg(); return; }
  creditProgress();
  const sm = G.summary, ai = G.mode === 'ai', won = ai ? sm.champion === 0 : sm.champion != null, tie = sm.champion == null;
  G.endSounded = G.round; sfx(won ? 'win' : tie ? 'round' : 'lose'); if (won) { sfx('coins'); buzz('big'); }
  if (ai) say(won ? 'mack' : tie ? 'ber' : 'macr', 1);
  cine(outroHtml(), 'outro ' + (won ? 'win' : tie ? 'tie' : 'lose'), won ? 3000 : 2400, showRoundDlg);
}
// Reklam ağı bağlı değilse prototip sayacı yalnız test derlemesinde (DENEME_ALIM ya da DEV_TOOLS) ödül verir;
// mağaza sürümünde eklenti yüklenemezse sayaç bedava ödül dağıtmasın.
function adReady() { const A = window.CINTEMANI_ADS; return online() && (!!(A && typeof A.rewarded === 'function') || TRIAL_OK || adFree()); }
// Ödüllü reklam. Prototipte gerçek reklam yok: yerinde geri sayan bir alan durur. Mağaza sürümünde buraya reklam ağı bağlanır.
function showAd(cb) {
  if (adFree()) { cb(); return; }   // "Reklamsız" alan ya da Kulüp üyesi oyuncu bonusu izlemeden alır
  // Mağaza sürümü: window.CINTEMANI_ADS = { rewarded() -> Promise<bool> } tanımlıysa gerçek ödüllü reklam oynar; izleme tamamlanmazsa ödül verilmez.
  const A = window.CINTEMANI_ADS;
  if (A && typeof A.rewarded === 'function') { Promise.resolve().then(() => A.rewarded()).then(ok => { if (ok) { sfx('ad'); cb(); } }, () => {}); return; }
  if (!TRIAL_OK) { cine('<div class="adbox"><b>' + tx('Reklam şu an gösterilemiyor.') + '</b></div>', 'ad', 1800, () => {}, true); return; }
  let n = ADS.secs;
  cine('<div class="adbox"><small>'
      + tx('REKLAM ALANI') + '</small>'
      + tx('<b>Prototip: burada ödüllü reklam oynar</b>') + '<div class="adbar"><i style="animation-duration:' + ADS.secs + 's"></i></div><span id="adN">' + n + '</span></div>', 'ad', ADS.secs * 1000 + 100, () => { clearInterval(iv); sfx('ad'); cb(); }, true);
  const iv = setInterval(() => { n--; const e = document.getElementById('adN'); if (e && n >= 0) e.textContent = n; if (n <= 0) clearInterval(iv); }, 1000);
}

// ---------- Oyun akışı ----------
function resetUi() {
  if (typeof banHide === 'function') banHide();   // önceki oyunun masa bildirimi yeni oyunda kalmasın
  ui.sel = null; ui.selMoves = []; ui.hot = null; ui.hint = null; ui.just = null; ui.fresh = null; ui.freshM = null; ui.msel = []; ui.mReveal = {}; ui.mPrev = []; ui.warn = ''; ui.bad = null; ui.newMotifs = {}; ui.drop = null;
  ui.viewer = G.mode === 'ai' ? 0 : null;
  ui.note = G.mode === 'ai' ? (G.turn === 0 ? '' : G.teams ? tx('Bu eli {0} başlatıyor.', G.players[G.turn].name) : tx('Bu eli rakip başlatıyor.')) : '';
}
// idle: açılışta arkada duran ücretsiz alıştırma oyunu (ayarları değiştirmez).
function startGame(idle) {
  const train = idle === true || settings.train, k = settings.kat;
  if (!train && !online()) { showOfflineDlg(); return; }   // çevrimdışıyken yalnız alıştırma başlar; süren oyun bitirilebilir
  let fee = 0;
  if (!train) {
    if (!katOpen(k)) { showSettingsDlg(); return; }
    if (settings.mode === 'ai') { fee = STAGES[k].fee; if (progress.akce < fee) { showSettingsDlg(); return; } }
  }
  const left = idle !== true && !!G && G.mode === 'ai' && !!G.kat && G.phase !== 'gameOver' && !G.settled && forfeitOpen('yeni');
  gen++; closeDlg();
  if (fee) progress.akce -= fee;
  if (!train && settings.mode === 'ai') progress.open = { kat: k, fee };
  if (fee || progress.open) { saveProgress(); paintPurse(); }
  const geo = idle !== true && GEO_LIST[settings.geo] && !(k && !train && isOzel(k)) ? settings.geo : 'tri';   // özel masalar yalnız üçgen
  G = newGame({ mode: settings.mode, rounds: settings.rounds, seviye: 0, kat: train ? 0 : k, geo, kazan: settings.kazan });
  G.yuz = idle !== true && yuzOk(train, k) ? yuzSecili() : 0;   // ilk açılıştaki tur rakamla anlatır   // kuralları ve rakibin gücünü seviye belirler
  G.players.forEach(p => { p.name = tx(p.name); }); adlariUygula(G); tasDoku(); G.av = avRival(); if (rulesOf(G).kelime) G.words = KELIMELER();
  if (idle !== true) track(train ? 'alistirma_basla' : G.mode === 'ai' ? 'oyun_basla' : 'iki_kisi_basla', { kat: G.kat });
  G.look = {};
  if (fee && vipSel()) {   // Kulüp masası: aynı giriş, daha yüksek ödül; oyuncunun kendi seçimi usta işi değilse o maç için usta işi set ve Kulüp zemini
    G.vip = true; const n = Math.floor(Math.random() * 1e6);
    if (!(SETS[progress.set] || {}).premium) G.look.set = VIP_LOOK.set[n % VIP_LOOK.set.length];
    if (!(ZEM[progress.zem] || {}).vip) G.look.zem = VIP_LOOK.zem[(n >> 4) % VIP_LOOK.zem.length];
  }
  G.fee = fee; G.prize = fee ? Math.round(prizeOf(k) * (G.vip ? VIP_X : 1)) : 0;
  G.t0 = nowMs(); if (train && G.mode === 'ai' && !online()) G.cd = 1;   // çevrimdışı başlayan alıştırma: bitince keseye kazanç yazar
  if (idle !== true) dealCount();
  applySet(); resetUi();
  if (fee) ui.note = tx('Giriş −{0} akçe, kazanana {1}.{2}', fmt(fee), fmt(G.prize), (ui.note ? ' ' + ui.note : '')) + (G.vip ? ' ' + tx('✦ Kulüp masası.') : '');
  if (left) ui.note = FORFEIT_NOTE() + (ui.note ? ' ' + ui.note : '');
  render(); refit(true);
  if (idle === true || booting) { proceed(); return; }   // açılış sahnesinin hemen ardından ikinci bir sahne oynamaz
  const go = () => { say('basla'); if (!tanitimOffer() && !giftOffer()) proceed(); };   // hediye penceresi açıksa oyun pencere kapanınca yürür (closeDlg)
  if (G.geo !== 'tri' && !geoTurDone(G.geo) && !CFG.NO_TOUR) { progress.geoTur = Object.assign(progress.geoTur || {}, { [G.geo]: 1 }); saveProgress(); ui.kareWait = true; showGeoTur(G.geo, 0); return; }   // kareyle ilk oyun: önce kısa anlatım (kullanıcı: "önce öğret")
  if (CFG.NO_CINE) { go(); return; }
  sfx('intro'); cine(introHtml(), 'intro lig' + G.seviye, 3000, go);
}
function nextRound() {
  gen++; closeDlg();
  startRound(G); G.endSounded = 0; dealCount();
  resetUi(); render(); refit(true); proceed();
}
function proceed() {
  if (G && !G.bulmaca) avChips();   // duygulu avatar: sıra ve oyun sonu yüzü
  if (G.phase === 'play' && !G.kznGos && !G.bulmaca) { G.kznGos = 1; banShow(kazanmaKurali(rulesOf(G), !!G.teams, true, G.kazan)); }   // her oyunun başında kazanma kuralı
  if (G.phase !== 'play') { if (G.phase === 'gameOver') { creditProgress(); creditOffline(); } later(endFlow, 900); return; }   // sonuç hemen yazılır: bitiş sahnesinde kapatılan oyun bırakılmış sayılmasın
  if (G.players[G.turn].type === 'ai') later(aiTurn, 850);
}
function markMotifs(r) { r.motifs.forEach(x => { ui.newMotifs[VK(x.a, x.b)] = 1; }); }
function aiTurn() {
  if (G.phase !== 'play' || G.players[G.turn].type !== 'ai') return;
  const nm = G.teams ? G.players[G.turn].name : null, seat = G.turn;   // takım oyununda hamleyi yapanın adı yazılır
  const r = rulesOf(G), a = aiStep(G);
  if (a.type === 'draw') { ui.note = nm ? tx('{0} pazardan taş aldı (−{1}).', nm, DRAW_PENALTY) : tx('Rakip pazardan taş aldı (−{0}).', DRAW_PENALTY); render(); later(aiTurn, 800); return; }
  if (a.type === 'blind') { ui.note = tx('Rakip desteden kapalı taş çekti (−{0}).', BLIND_PENALTY); render(); later(aiTurn, 800); return; }
  if (a.type === 'swap' && !a.ends) { ui.note = tx('Rakip takas yaptı (−{0}).', r.swapCost); render(); later(aiTurn, 800); return; }
  if (a.type === 'place') {
    ui.just = G.last; markMotifs(a); sfx(a.motifs.length ? 'motif' : a.spotKind ? 'spot' : 'opp');
    const ex1 = a.kind ? tx(', çintemani açtı') : '', ex2 = a.spotKind ? tx(', bonus karesi {0}', SPOT_LABEL[a.spotKind]) : '';
    ui.note = nm ? tx('{0} {1} koydu (+{2}{3}{4}).', nm, tname(a.id), a.total, ex1, ex2) : tx('Rakip {0} koydu (+{1}{2}{3}).', tname(a.id), a.total, ex1, ex2);
    render(); fx(a); refit(); if (a.total >= 15) say('rakip'); duyguHamle(seat, a.total);
  } else {
    ui.note = a.type === 'swap' ? tx('Rakip pazarla takas yaptı.') : a.cost ? (nm ? tx('{0} çekiş sınırına geldi: sıra geçti (−{1}).', nm, a.cost) : tx('Rakip çekiş sınırına geldi: sıra geçti (−{0}).', a.cost)) : nm ? tx('{0} pas geçti.', nm) : tx('Rakip pas geçti.');
    if (a.type === 'pass') banShow(ui.note);
    render();
  }
  proceed();
}
function select(id, keep) {
  if (!isMyTurn()) return;
  if (G.needPick) { ui.warn = tx('Önce pazardan bir taş seç.'); renderControls(); return; }
  if (ui.sel === id && !keep) { ui.sel = null; ui.selMoves = []; }
  else if (ui.sel !== id) { ui.sel = id; ui.selMoves = movesFor(G, id); }
  ui.hot = null; ui.hint = null; ui.warn = '';
  updateHandSel(); renderCands(); renderControls();
}
function reject(key) {
  const pen = missPenalty(G);
  sfx('bad'); buzz('bad');
  ui.bad = key; ui.hot = null;
  ui.warn = pen ? tx('Bu taş oraya uymuyor: −{0} puan.', pen) : tx('Bu taş oraya uymuyor. Başka bir yer ya da başka bir taş dene.');
  if (pen) { const c = parseK(key), q = centroid(cellPts(c[0], c[1], c[2])); fxText(q[0], q[1], '−' + pen); renderHud(); }
  renderCands(); renderControls();
  setTimeout(() => { if (ui.bad === key) { ui.bad = null; renderCands(); } }, 450);
}
function clearSel() { ui.warn = ''; ui.bad = null; ui.sel = null; ui.selMoves = []; ui.hot = null; ui.hint = null; ui.msel = []; }
function endHumanTurn() {   // tur rakibe geçti (ya da el bitti)
  if (G.mode === 'local' && G.phase === 'play') ui.viewer = null;
  render(); proceed();
}
function humanPlace(key) {
  banHide();
  if (!canPlace()) return;
  const m = ui.selMoves.find(m => K(m.i, m.j, m.t) === key);
  if (!m) { if (lvl2() && ui.sel != null) reject(key); return; }
  const best = G.mode === 'ai' ? allMoves(G, G.turn).reduce((a, x) => Math.max(a, x.total), 0) : 0;
  const p = G.turn, r = applyMove(G, m);
  if (p === 0 && G.mode === 'ai') G.best0 = Math.max(G.best0 || 0, r.total);
  duyguHamle(p, r.total);
  clearSel(); ui.just = G.last; ui.note = '';
  markMotifs(r);
  if (G.bulmaca) { if (r.motifs.length) sfx('motif'); else if (r.spotKind) sfx('spot'); else sfx('place'); buzz('tap'); render(); fx(r); refit(); if (G.bulmaca.goster) { G.phase = 'bul'; later(() => { if (G.bulmaca) showBulDlg(null, false); }, 700); } else bulBitti(r, best); return; }
  if (G.mode === 'ai' && p === 0) { gorev('tas'); if (r.motifs.length) gorev('motif', r.motifs.length); if (r.spotKind) gorev('kare'); gorev('buyuk', r.total); }
  if (r.motifs.length) { sfx('motif'); buzz('big'); } else if (r.spotKind) { sfx('spot'); buzz('big'); } else { sfx('place'); buzz('tap'); }
  if (r.yazi) { ui.note = yaziNot(r.yazi); banShow(ui.note); }
  if (r.spotKind && G.mode === 'ai' && !r.yazi) ui.note = tx('Bonus karesi: {0}', (r.spotKind === 'x2' ? tx('hamlen ikiye katlandı (+{0}).', r.spot) : '+' + r.spot + '.'));
  if (boosts() && G.seviye > 0 && p === 0 && r.motifs.length) { addInci(INCI.motif * r.motifs.length); ui.note = tx('Çintemani açtın: +{0} inci.', (INCI.motif * r.motifs.length)); }
  // Övgü yalnızca hak edilince: hamle gerçekten masadaki en iyi (ya da ona çok yakın) hamleyse.
  if (best >= 8 && G.mode === 'ai' && !ui.note) {
    const base = r.total - (r.quick || 0), pick = a => a[(G.round + Object.keys(G.cells).length) % a.length];
    if (base >= best) ui.note = pick(PRAISE.top); else if (base >= best * 0.8 && base >= 10) ui.note = pick(PRAISE.good);
  }
  if (G.mode === 'ai' && p === 0) say(r.motifs.length ? 'motif' : best >= 8 && r.total - (r.quick || 0) >= best ? 'top' : r.total >= 12 ? 'iyi' : '', 1);
  if (G.mode === 'local') ui.note = G.players[p].name + ': ' + tname(m.id) + ' (+' + r.total + (r.kind ? tx(', çintemani') : '') + (r.spotKind ? tx(', bonus karesi {0}', SPOT_LABEL[r.spotKind]) : '') + ').';
  if (G.phase === 'play' && G.needPick) { render(); fx(r); refit(); return; }   // Usta: sırada pazardan seçim var
  if (G.mode === 'local' && G.phase === 'play') ui.viewer = null;
  render(); fx(r); refit(); proceed();
}
// Pazardaki taşa dokunmak onu SEÇER; alma ve takas ayrı düğmelerle onaylanır. (Usta'da el tamamlama tek dokunuştur.)
function marketTap(id) {
  if (!isMyTurn() || G.market.indexOf(id) < 0) return;
  if (G.needPick) { pickTile(G, id); sfx('take'); buzz('tap'); clearSel(); ui.fresh = id; endHumanTurn(); return; }
  const k = ui.msel.indexOf(id);
  if (k >= 0) ui.msel.splice(k, 1);
  else { const max = canDraw(G, 2) ? 2 : 1; while (ui.msel.length >= max) ui.msel.shift(); ui.msel.push(id); }
  ui.warn = ''; renderMarket(); renderControls();
}
marketEl.addEventListener('click', e => { const b = e.target.closest('.mt'); if (b && !b.classList.contains('off')) marketTap(+b.dataset.mid); });
// Büyüteç: pazardaki açık bir taşın üstüne gelince (fare) ya da dokununca taş okunacak boyda gösterilir. Kapalı taş büyümez.
const lensEl = $('#lens'); let lensT = 0;
function showLens(b) {
  clearTimeout(lensT);
  if (!b || b.classList.contains('hid')) { lensEl.hidden = true; return; }
  const id = +b.dataset.mid, r = b.getBoundingClientRect(), W = 138;
  if (lensEl.dataset.id !== String(id) || lensEl.hidden) { lensEl.innerHTML = handSvg(id, true); lensEl.dataset.id = id; }
  lensEl.style.transform = 'translate(' + Math.max(8, Math.min(window.innerWidth - W - 8, r.left + r.width / 2 - W / 2)).toFixed(0) + 'px,' + (r.bottom + 12).toFixed(0) + 'px)';
  lensEl.hidden = false;
}
function hideLens(ms) { clearTimeout(lensT); if (!ms) { lensEl.hidden = true; return; } lensT = setTimeout(() => { lensEl.hidden = true; }, ms); }
marketEl.addEventListener('pointerover', e => { const b = e.target.closest('.mt'); if (b) showLens(b); });
marketEl.addEventListener('pointerdown', e => { const b = e.target.closest('.mt'); if (b) showLens(b); });
marketEl.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.mt'))) hideLens(140); });
['pointerup', 'pointercancel'].forEach(ev => marketEl.addEventListener(ev, e => { if (e.pointerType !== 'mouse') hideLens(1500); }));
function buyClick() {
  if (!isMyTurn() || G.needPick || !ui.msel.length || !canDraw(G, ui.msel.length)) return;
  const ids = ui.msel.slice();
  drawTiles(G, ids); sfx('take'); buzz('tap'); clearSel(); ui.fresh = ids[ids.length - 1]; ui.note = '';
  render();   // tur sürer: alınan taşla oynanabilir
}
function blindClick() {   // desteden kapalı taş çek
  if (!isMyTurn() || !canBlind(G)) return;
  const id = blindDraw(G); sfx('take'); buzz('tap'); clearSel(); ui.fresh = id;
  ui.note = tx('Desteden {0} geldi (−{1}).{2}', tname(id), BLIND_PENALTY, (allMoves(G, G.turn).some(m => m.id === id) && rulesOf(G).warn ? ' ' + tx('Masaya uyuyor.') : ''));
  render();   // tur sürer: gelen taşla oynanabilir ya da pas geçilebilir
}
function swapClick() {
  if (!isMyTurn() || !canSwap(G) || ui.sel == null || ui.msel.length !== 1) return;
  const p = G.turn, ends = rulesOf(G).swap === 'turn', take = ui.msel[0];
  swapTile(G, ui.sel, take); sfx('swap'); buzz('tap'); clearSel(); ui.fresh = take;
  ui.note = ends && G.mode === 'local' ? tx('{0} takas yaptı.', G.players[p].name) : '';
  if (ends) endHumanTurn(); else render();
}
// Pas düğmesi. Süre dolunca (forced) ceza kesilir ve sıra geçer.
function humanAct(forced) {
  if (!isMyTurn()) return;
  const p = G.turn, r = rulesOf(G);
  if (forced === true) {
    const res = timeoutTurn(G); sfx('bad'); buzz('bad'); clearSel();
    if (res && res.picked != null) ui.fresh = res.picked;
    ui.note = tx('Süre doldu (−{0}): {1}', (res && res.cost) || TIMEOUT_PENALTY, (res && res.picked != null ? tx('pazardan rastgele bir taş verildi.') : res && res.cap ? tx('çekiş sınırındaydın, taş verilmedi; sıra geçti.') : tx('sıra geçti.')));
    banShow(ui.note); say(res && res.cap ? 'sinir' : 'sure');
    endHumanTurn(); return;
  }
  if (G.needPick) { ui.warn = tx('Önce pazardan bir taş seç.'); renderControls(); return; }
  if (!canPass(G)) return;
  const pc = passCostNow(G);
  passTurn(G); sfx('pass'); clearSel();
  ui.note = G.mode === 'local' ? tx('{0} pas geçti{1}', G.players[p].name, (pc ? ' (−' + pc + ').' : '.')) : '';
  if (G.mode !== 'local') banShow(pc ? tx('Pas geçtin (−{0}): sıra rakipte.', pc) : tx('Pas geçtin: sıra rakipte.'));
  endHumanTurn();
}
function ligOf(k) { return STAGES[k].ozel ? 5 : STAGES[k].lig; }   // 5 = özel masalar
function noInci() { ui.warn = tx('İncin yok. Çintemani açınca ya da oyun kazanınca inci gelir; çarşıya da bakabilirsin.'); renderControls(); }
function hint() {
  if (G.bulmaca) return;   // bulmacada ipucu olmaz: cevabı verir
  if (!canPlace() || !rulesOf(G).hint || !boosts()) return;
  const ms = allMoves(G, G.turn);
  if (!ms.length) { ui.sel = null; ui.selMoves = []; ui.hint = null; ui.warn = tx('İpucu: elinde uyan taş yok, pazara bak.{0}', (G.seviye > 0 ? ' ' + tx('İnci harcanmadı.') : '')); updateHandSel(); renderCands(); renderControls(); return; }
  // Seviyeli oyunda ipucu ücretli yardımdır: alınan oyun yardımlı sayılır, kazanılsa da ödül ve ilerleme gelmez. İlk ipucundan önce bir kez uyarılır.
  if (G.kat && !G.assist && !(ui.hintAsk && performance.now() - ui.hintAsk < 8000)) {
    ui.hintAsk = performance.now(); ui.warn = tx('İpucu alırsan bu oyun yardımlı sayılır: kazansan da ödül, inci ve ilerleme gelmez. Yine de almak için İpucu düğmesine bir kez daha bas.'); renderControls(); return;
  }
  if (G.seviye > 0 && !spendInci(INCI.hint)) { noInci(); return; }   // alıştırmada ipucu bedava
  if (G.kat) G.assist = (G.assist || 0) + 1;
  ui.hintAsk = 0; track('ipucu');
  const best = ms.reduce((a, b) => b.total > a.total ? b : a);
  ui.warn = ''; ui.sel = best.id; ui.selMoves = movesFor(G, best.id); ui.hot = null; ui.hint = K(best.i, best.j, best.t);
  updateHandSel(); renderCands(); renderControls();
}
function moreTime() {
  if (!isMyTurn() || !boosts() || !rulesOf(G).timer) return;
  if (!spendInci(INCI.time)) { noInci(); return; }
  tLeft += INCI.timeSec * 1000; paintTimer(); track('ek_sure');
}

// ---------- Pencereler ----------
let dlgKind = null;
let dlgAt = 0;   // pencere açıkken pazar görünmez: taşların açık kalma süresi durur
function openDlg(html, kind) { if (ov.hidden) dlgAt = performance.now(); sheet.innerHTML = html; ov.hidden = false; dlgKind = kind; sheet.scrollTop = 0; const b = sheet.querySelector('[data-focus]'); if (b) b.focus(); }
function closeDlg() {
  const was = !ov.hidden && dlgAt;
  ov.hidden = true; dlgKind = null;
  if (ui.giftWait) { ui.giftWait = false; later(proceed, 250); }
  if (ui.kareWait) { ui.kareWait = false; later(proceed, 250); }
  if (was) { const d = performance.now() - dlgAt; for (const id in ui.mReveal) ui.mReveal[id] += d; dlgAt = 0; if (G && G.phase === 'play') renderMarket(); }
}
function remTiles(p) {
  const h = G.players[p].hand;
  return h.length ? '<div class="r"><span>' + esc(G.players[p].name) + ':</span>' + h.map(id => handSvg(id, true)).join('') + '</div>' : '';
}
function showRoundDlg() {
  if (G.phase === 'play') return;
  snapBoard();
  const sm = G.summary, ai = G.mode === 'ai', over = G.phase === 'gameOver', train = G.seviye === 0, nu = creditProgress() || G.unlocked || 0, go = nu || (train ? Math.min(settings.kat || 1, progress.kmax) : 0);
  if (over && train && !G.trk) { G.trk = 1; track('alistirma_bitti'); if (G.mode === 'ai') gorev('alis'); if (G.geo && G.geo !== 'tri' && !geoOk(G.geo)) { progress.geoOk = Object.assign(progress.geoOk || {}, { [G.geo]: 1 }); saveProgress(); } }
  if (over) creditOffline();
  if (over && tryRack && !G.tryCleared) { G.tryCleared = true; tryRack = null; applySet(); }   // "Dene" bir oyun sürer
  const outs = sm.outs || [], staked = over && ai && G.fee > 0, again = !train && ai && G.kat ? STAGES[G.kat].fee : 0;
  const T = sideScores(G), TN = SIDE_NAME();
  const costTag = n => n ? '<span class="cost"><i class="akce"></i> ' + fmt(n) + '</span>' : '';
  if (!G.endSounded && ai) say(!over ? (sm.kind === 'out' && sm.winner === 0 ? 'elk' : sm.kind === 'out' && !G.teams ? 'elr' : '') : sm.champion === 0 ? 'mack' : sm.champion == null ? 'ber' : 'macr', 1);
  if (!G.endSounded) { G.endSounded = G.round; sfx(!over ? 'round' : (sm.champion === 0 || (!ai && sm.champion != null)) ? 'win' : sm.champion == null ? 'round' : 'lose'); if (over && sm.champion === 0) buzz('big'); }
  let title = sm.kind === 'out'
    ? (outs.length > 1 ? tx('İki taraf da elini bitirdi') : ai ? (sm.winner === 0 ? tx('Eli sen bitirdin') : G.teams ? tx('{0} eli bitirdi', G.players[sm.winner].name) : tx('Eli rakip bitirdi')) : tx('{0} eli bitirdi', G.players[sm.winner].name))
    : tx('El bitti: konacak taş kalmadı');
  if (over) title = sm.champion == null ? tx('Oyun berabere bitti') : ai ? (G.teams ? (sm.champion === 0 ? tx('Oyunu takımın kazandı') : tx('Oyunu rakip takım kazandı')) : sm.champion === 0 ? tx('Oyunu kazandın') : tx('Oyunu rakip kazandı')) : tx('{0} oyunu kazandı', G.players[sm.champion].name);
  let rows = '';
  outs.forEach(k => { rows += '<div><span>' + tx('{0}: bitirme bonusu', esc(G.players[k].name)) + '</span><span>+' + sm.bonus + '</span></div>'; });
  if (sm.speed) rows += '<div><span>' + tx('Hız bonusu: {0} ({1})', esc(G.players[sm.speed.winner].name), (G.teams ? clockText(sm.speed.clock[sm.speed.winner]) : sm.speed.clock.map(clockText).join(' ' + tx('ve') + ' '))) + '</span><span>+' + sm.speed.bonus + '</span></div>';
  G.players.forEach((p, k) => { if (sm.left[k]) rows += '<div><span>' + tx('{0}: elde kalan {1} taş', esc(p.name), sm.left[k]) + '</span><span>−' + (sm.left[k] * LEFT_PENALTY) + '</span></div>'; });
  let kzn = '';
  if (over && sm.byOut) kzn = tx('Bitiren kazanır kuralıyla oynandı: son eli bitiren kazandı.');
  else if (over && sm.kind === 'out' && outs.length === 1 && sm.champion != null && !G.teams) {
    const fin = outs[0];
    if (sm.champion !== fin) kzn = ai ? (fin === 0 ? tx('Oyunu sen bitirdin (+{0}), ama rakip puanla önde kaldı. Kazanan, oyun sonunda puanı yüksek olandır.', OUT_BONUS) : tx('Oyunu rakip bitirdi (+{0}), ama sen puanla öndesin. Kazanan, oyun sonunda puanı yüksek olandır.', OUT_BONUS))
      : tx('{0} oyunu bitirdi (+{1}), ama {2} puanla önde. Kazanan, oyun sonunda puanı yüksek olandır.', G.players[fin].name, OUT_BONUS, G.players[sm.champion].name);
  }
  if (over && !kzn && sm.champion != null) kzn = G.kazan === 'bitiren' ? tx('Kimse eli bitiremedi; bu durumda puanı yüksek olan kazanır.') : tx('Kazanan, oyun sonunda puanı yüksek olandır.');
  const html = '<h2 id="dlgT">' + esc(title) + '</h2>'
      + '<div class="final"><span>' + T[0] + ' : ' + T[1] + '</span><small>' + esc(TN[0]) + ' : ' + esc(TN[1]) + ' · ' + tx('el {0}/{1}', G.round, G.rounds) + '</small></div>'
      + (G.teams ? '<p class="note tsc">' + G.players.map(p => esc(p.name) + ' <b>' + p.score + '</b>').join(' · ') + '</p>' : '')
      + (rows ? '<div class="rows">' + rows + '</div>' : '') + (kzn ? '<p class="note kzn">' + esc(kzn) + '</p>' : '') + (over && G.snapT && shapes[0] && shapes[0].t === G.snapT ? '<div class="shot">' + shapeSvg(shapes[0]) + '<div>'
          + tx('<b>Bu oyunun şekli</b>') + '<small>'
          + tx('Şekillerine kaydedildi.') + '</small><button class="btn sm" id="dShapes" type="button">'
          + tx('Şekillerim ({0})', shapes.length) + '</button></div></div>' : '')
      + '<div class="rem">' + G.players.map((p, k) => remTiles(k)).join('') + '</div>'
      + (over && G.cd ? (G.cdGain ? '<p class="gain">' + tx('+{0} akçe çevrimdışı kesene eklendi (kesede {1}).', G.cdGain, fmt(cdPurse())) + '</p><p class="note">' + (isMember() ? tx('Kulüp üyesisin: kese internete bağlanınca hesabına aktarılır.') : tx('Bu kazanç çevrimiçinde yalnız Kulüp üyeliğiyle hesabına aktarılır.')) + '</p>'
        : '<p class="note">' + (G.cdWhy === 'kisa' ? tx('Çevrimdışı kazanç yok: oyun en az {0} taş ve {1} saniye sürmeli.', CD.minMoves, CD.minSec) : G.cdWhy === 'gun' ? tx('Çevrimdışı kazanç yok: bugünkü {0} oyunluk sınır doldu.', CD.daily) : tx('Çevrimdışı kese dolu ({0} akçe).', CD.max)) + '</p>') : '')
      + (staked ? '<p class="gain">' + (G.assistWin ? tx('Yardımlı galibiyet: ödül yok, giriş ücreti gitti (−{0} akçe <i class="akce"></i>).', fmt(G.fee)) : sm.champion === 0 ? (G.winInci ? tx('Ödül: +{0} akçe <i class="akce"></i> ve +{1} inci <i class="inci"></i>', fmt(G.payout || 0), G.winInci) : tx('Ödül: +{0} akçe <i class="akce"></i>', fmt(G.payout || 0)) + ' <small>' + (G.kat < progress.kmax - TAVAN.winInciAlt ? tx('Kazanma incisi yalnız açık en üst üç seviyede verilir.') : tx('Bugünkü kazanma incisi hakkın doldu (günde {0} oyun).', TAVAN.winInci)) + '</small>')
        : sm.champion == null ? tx('Berabere: {0} akçe giriş ücreti geri verildi <i class="akce"></i>', fmt(G.fee)) : tx('Giriş ücreti gitti: −{0} akçe <i class="akce"></i>', fmt(G.fee))) + '</p>' : '') + (staked && G.streakBonus ? '<p class="gain">'
            + tx('Seri bonusu ({0} galibiyet üst üste): +{1} akçe <i class="akce"></i>', G.streakN, fmt(G.streakBonus)) + '</p>' : '') + (staked && sm.champion === 0 && G.streakN ? '<p class="note cheer">'
            + tx('{0}Bir sonrakini de kazanırsan seri bonusu +%{1}.', (G.streakN > 1 ? tx('{0} galibiyetlik seridesin.', G.streakN) + ' ' : ''), Math.min(STREAK.max, STREAK.step * G.streakN)) + '</p>' : '') + (staked && sm.champion === 1 ? '<p class="note cheer">' + (T[1] - T[0] <= 15 ? tx('Çok yaklaştın: aradaki fark yalnızca {0} puan.', (T[1] - T[0])) : G.best0 ? tx('Bu oyundaki en iyi hamlen +{0} puandı.', G.best0) : '') + '</p>' : '') + (staked && G.solace ? '<p class="gain">'
            + tx('Teselli kesesi: +{0} akçe <i class="akce"></i>', fmt(G.solace)) + '</p><p class="note cheer">'
            + tx('Üst üste {0} oyun kaybettin; bu kese yeniden denemen için.', SOLACE.after) + '</p>' : '') + (staked && G.adDone ? '<p class="gain">'
            + tx('Reklam bonusu: +{0} akçe <i class="akce"></i>', fmt(G.adDone)) + '</p>' : '') + (staked && G.adOffer && !G.adDone ? '<button class="btn ad" id="dAd" type="button">' + (adFree() ? tx('Bonusu al: +{0} akçe', fmt(G.adOffer)) : sm.champion === 0 ? tx('Reklam izle: ödüle +{0} akçe', fmt(G.adOffer)) : tx('Reklam izle: girişten geri +{0} akçe', fmt(G.adOffer))) + '</button>' : '') + (G.rankUp && over ? '<p class="unl">'
            + tx('Yeni rütbe: {0}', RANKS[G.rankUp].name) + '</p><p class="gain">'
            + tx('Ödül bonusun artık +%{0}. Hediye: +{1} akçe <i class="akce"></i> ve +{2} inci <i class="inci"></i>', RANKS[G.rankUp].bonus, fmt(G.rankAkce), G.rankInci) + '</p>' : '')
            + (staked && G.vip && sm.champion === 0 && !G.assistWin ? '<p class="note">' + tx('✦ Kulüp masası: ödül {0} katıyla hesaplandı.', vipXs()) + '</p>' : '')
            + (staked && G.rentEnd ? '<p class="note">' + tx('Kiralık ıstakanın süresi bitti.') + '</p>' : '')
            + (over && (staked || (G.gift && G.gift.tan)) ? (offerHTML() || sureHTML()) : '')
            + (G.assistWin ? '<p class="note">' + tx('Bu oyunda ipucu aldın. Yardımlı galibiyet inci, ustalık puanı, seri ve seviye ilerlemesi kazandırmaz.') + '</p>' : '')
            + (staked ? (G.assistWin ? '' : '<p class="note xpn">' + tx('+{0} ustalık puanı', fmt(G.xpGain || 0)) + '</p>') + rankLine() : '')
            + (nu ? '<p class="unl">' + tx('Seviye {0} açıldı: {1}', nu, STAGES[nu].name) + '</p>' + STAGES.filter(st => st && st.ozel && st.need === nu).map(st => '<p class="unl">' + tx('Özel masa açıldı: {0}', st.name) + '</p>').join('') : '') + (over && ai && !train && !nu ? progressLine(false) : '')
            + '<div class="foot">' + (over
      ? '<button class="btn" id="dSet" type="button">' + tx('Ayarlar') + '</button>' + (go
        ? '<button class="btn" id="dAgain" type="button">' + (train ? tx('Yine alıştırma') : tx('Yeni oyun{0}', costTag(again))) + '</button><button class="btn pri" id="dLvl" data-lvl="' + go + '" type="button" data-focus>'
            + tx('Seviye {0}{1} oyna{2}', go, suf(ACC, go), costTag(STAGES[go].fee)) + '</button>'
        : '<button class="btn pri" id="dAgain" type="button" data-focus>' + tx('Yeni oyun{0}', costTag(again)) + '</button>')
      : '<button class="btn pri" id="dNext" type="button" data-focus>' + tx('Sonraki el') + '</button>') + '</div>';
  openDlg(html, 'round');
}
function seg(id, label, opts, cur) {
  return '<div class="fld"><span id="' + id + 'L">' + label + '</span><div class="seg" role="group" aria-labelledby="' + id + 'L">' + opts.map(o => '<button type="button" id="' + id + '-' + o[0] + '" data-set="' + id + '" data-val="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '"' + (o[2] ? ' disabled' : '') + '>' + o[1] + '</button>').join('') + '</div></div>';
}
const LEVELS = {
  0: tx('Alıştırma modu. Basit lig kurallarıyla oynanır; uyan yerler parlar, pazarda uyan taşlar işaretlidir, ipucu bedava. Ücretsizdir; akçe, inci ve ilerleme kazandırmaz.'),
  1: tx('Basit. Seçeneklerin: taş koy, pazardan seçerek taş al (−{0}) ya da desteden kapalı taş çek (−{1}). Taş çektikten sonra pas geçebilirsin. Yer gösterilmez; oyun yalnızca uyan taşın yoksa söyler.', DRAW_PENALTY, BLIND_PENALTY),
  2: tx('Orta. Yeni seçenekler: iki taşı birden al (−{0}) ve istediğin an pas geç (−{1}). Uyarı yok, hamle süresi var. El sonunda hızlı olana +{2}.', DRAW2_PENALTY, PASS_PENALTY, LEVEL_RULES[2].speed),
  3: tx('Zor. Yeni seçenek: takas (−{0}), elin büyümeden taş değiştirirsin. Taşlar renksiz, yanlış yer −{1}. Hafıza pazarı: gelen taş birkaç saniye görünür, sonra kapanır. Hız bonusu +{2}, hızlı hamle +{3}.', SWAP_PENALTY, MISS_PENALTY, LEVEL_RULES[3].speed, LEVEL_RULES[3].quick) + ' ' + tx('Pas yok: uyan taşın yoksa bulana kadar pazardan çekersin; turda en çok {0} taş, sınıra gelince sıra −{1} ile geçer.', DRAW_CAP, CAP_PENALTY),
  4: tx('Usta. Her hamleden sonra elini pazardan seçerek {0} taşa tamamlarsın. Takas cezasız, turda bir kez. Pazar taşları daha çabuk kapanır. Hız bonusu +{1}, hızlı hamle +{2}.', HAND, LEVEL_RULES[4].speed, LEVEL_RULES[4].quick) + ' ' + tx('Pas yok: uyan taşın yoksa bulana kadar pazardan çekersin; turda en çok {0} taş, sınıra gelince sıra −{1} ile geçer.', DRAW_CAP, CAP_PENALTY),
  5: tx('Özel masalar. Belli bir seviyeye gelince açılır ve açık kalır. Harf masası Orta, Yedili masa Usta, Takım masası Orta lig kurallarıyla oynanır; giriş ve ödül seviyelerdeki gibidir.')
};
// Kazanma kuralı (kullanıcı, 25 Kasım 2026: "her seviyede oyuncuya bilgi ver"): oyunu bitiren değil, oyun sonunda puanı yüksek olan kazanır.
// Lige göre eklenenler: hız bonusu (Orta/Zor/Usta), Usta'da elin hep tamamlanması, takım masasında takım toplamı.
function kazanmaKurali(r, takim, kisa, kip) {   // r: kural nesnesi (LEVEL_RULES[lig] ya da rulesOf(G)); kip: 'puan' | 'bitiren'
  r = r || LEVEL_RULES[1]; kip = kip || settings.kazan || 'puan';
  if (kip === 'bitiren') return (kisa ? tx('Kazanan: son eli bitiren (puana bakılmaz). Kimse bitiremezse puanı yüksek olan kazanır.')
    : tx('Kim kazanır? Seçtiğiniz kural: bitiren kazanır. Son eli bitiren, puanı geride olsa bile kazanır. Taşlar tıkanır ve kimse bitiremezse puanı yüksek olan kazanır.'))
    + (takim ? ' ' + tx('Takım masasında bitirenin takımı kazanır.') : '');
  let t = kisa ? tx('Kazanan: oyun sonunda puanı yüksek olan. Eli bitiren +{0} alır, elde kalan her taş −{1}.', OUT_BONUS, LEFT_PENALTY)
    : tx('Kim kazanır? Oyunu bitiren değil, oyun sonunda puanı yüksek olan. Elini bitiren +{0} bonus alır, rakibin elinde kalan her taş için ondan −{1} düşülür; rakip taş koyarken daha çok puan topladıysa yine kazanabilir.', OUT_BONUS, LEFT_PENALTY);
  if (r.speed) t += ' ' + tx('Hız bonusu: toplam süresi kısa olana +{0}.', r.speed);
  if (r.refill) t += ' ' + tx('Bu ligde elin hep {0} taşa tamamlanır; pazar bitmeden el bitmez, sonucu çoğunlukla puan belirler.', HAND);
  if (takim) t += ' ' + tx('Takım masasında iki oyuncunun puanı toplanır; toplamı yüksek takım kazanır.');
  return t;
}
// ====================== Günlük görevler, günün bulmacası, hemen oyna (kullanıcı, 22 Kasım 2026: benzer başarılı uygulamalardan) ======================
// Tohumlu rastgele: aynı gün herkes aynı görevleri ve aynı bulmacayı görür.
function seedOf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rndOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const yesterday = () => dayStr(new Date(nowMs() - 864e5));
// ---------- Günlük görevler: her gün üç görev; ödül tek tek alınır, üçü de alınınca ek ödül ----------
const GOREV = {
  mac: { t: n => tx('{0} seviyeli maç oyna', n), n: 2, akce: 60 },
  kazan: { t: n => tx('{0} seviyeli maç kazan', n), n: 1, akce: 80, inci: 1 },
  motif: { t: n => tx('{0} çintemani aç', n), n: 2, inci: 2 },
  kare: { t: n => tx('{0} bonus karesine taş koy', n), n: 3, akce: 50 },
  tas: { t: n => tx('{0} taş koy', n), n: 25, akce: 40 },
  buyuk: { t: n => tx('Tek hamlede {0} puan al', n), n: 20, inci: 1, max: true },
  alis: { t: () => tx('Bir alıştırma oyununu bitir'), n: 1, akce: 30 },
  bul: { t: () => tx('Günün bulmacasını çöz'), n: 1, inci: 1 }
};
const GOREV_HEPSI = { akce: 100, inci: 2 };
function gorevler() {
  const d = today(); let q = progress.gorev;
  if (!q || q.day !== d || !Array.isArray(q.list)) {
    const r = rndOf(seedOf('tintema-gorev-' + d)), keys = shuffle(Object.keys(GOREV), r);
    const list = [keys.find(k => k === 'tas' || k === 'alis' || k === 'bul') || 'tas'];   // biri her zaman kolay
    keys.forEach(k => { if (list.length < 3 && list.indexOf(k) < 0 && !(k === 'mac' && list.indexOf('kazan') >= 0) && !(k === 'kazan' && list.indexOf('mac') >= 0)) list.push(k); });
    q = progress.gorev = { day: d, list: list.map(k => ({ k, v: 0, got: 0 })), all: 0 };
  }
  return q;
}
const gorevAd = x => GOREV[x.k].t(GOREV[x.k].n);
const gorevOdul = g => [g.akce ? '+' + g.akce + ' <i class="akce"></i>' : '', g.inci ? '+' + g.inci + ' <i class="inci"></i>' : ''].filter(Boolean).join(' ');
function gorev(k, n) {   // oyundaki olay: ilgili görev ilerler; tamamlanınca masada kısa bildirim
  if (!progLoaded) return;
  const q = gorevler(); let ch = false;
  q.list.forEach(x => {
    const g = GOREV[x.k]; if (x.k !== k || x.got || x.v >= g.n) return;
    x.v = g.max ? Math.max(x.v, n || 0) : x.v + (n || 1); ch = true;
    if (x.v >= g.n) { x.v = g.n; banShow(tx('Görev tamam: {0}. Ödülünü Yeni oyun penceresinden al.', gorevAd(x))); }
  });
  if (ch) { saveProgress(); navDots(); }
}
const gorevHazir = () => { const q = progress.gorev; return !!q && q.day === today() && q.list.some(x => !x.got && x.v >= GOREV[x.k].n); };
function gorevCard() {
  const q = gorevler(), done = q.list.filter(x => x.got).length;
  return '<div class="gorev"><div class="dh"><b>' + tx('Günlük görevler') + '</b><span>' + tx('{0}/3 tamam', done) + '</span></div>' + q.list.map((x, i) => {
    const g = GOREV[x.k], pct = Math.min(100, x.v / g.n * 100), ok = x.v >= g.n;
    return '<div class="gr' + (x.got ? ' got' : '') + '"><div class="gt"><span>' + gorevAd(x) + '</span><small>' + (g.max ? (ok ? g.n : x.v) + ' / ' + g.n : Math.min(x.v, g.n) + ' / ' + g.n) + ' · ' + gorevOdul(g) + '</small><div class="pb"><i style="width:' + pct.toFixed(0) + '%"></i></div></div>'
        + (x.got ? '<span class="gok" aria-label="' + tx('Alındı') + '">✓</span>' : '<button class="btn sm' + (ok ? ' pri' : '') + '" type="button" data-gorev="' + i + '"' + (ok ? '' : ' disabled') + '>' + tx('Al') + '</button>') + '</div>';
  }).join('') + '<small>' + (q.all ? tx('Bugünün bütün görevleri tamam. Yarın yenileri gelir.') : tx('Üçünü de bitirirsen ek ödül: {0}.', gorevOdul(GOREV_HEPSI))) + '</small></div>';
}
function gorevAl(i) {
  const q = gorevler(), x = q.list[i]; if (!x || x.got || x.v < GOREV[x.k].n || !odulSaatiOk()) return;
  const g = GOREV[x.k]; x.got = 1; progress.akce += g.akce || 0; progress.inci += g.inci || 0; sfx('coins'); track('gorev_al', { k: x.k });
  if (!q.all && q.list.every(y => y.got)) { q.all = 1; progress.akce += GOREV_HEPSI.akce; progress.inci += GOREV_HEPSI.inci; ui.gorevMsg = tx('Üç görev tamam: ek ödül {0}.', gorevOdul(GOREV_HEPSI)); track('gorev_hepsi'); }
  saveProgress(); paintPurse();
}
// ---------- Günün bulmacası: herkese aynı masa ve aynı el; tek hamlede en çok puanı bul ----------
// Masa tohumdan kurulur (14 taş), oyuncuya 6 taş verilir. En iyi hamle en az 14 puan olmalı ve en çok iki yerde bulunmalı; yoksa sonraki tohum denenir.
// İlk deneme ödül alır (3 yıldız: en iyi hamle; 2 yıldız: en iyinin %75'i); sonraki denemeler alıştırmadır.
const BUL = { tiles: 14, hand: 6, minBest: 14, odul: { 3: { akce: 100, inci: 3 }, 2: { akce: 50, inci: 1 }, 1: { akce: 25, inci: 0 } } };
function bulKur(day) {
  let yedek = null, yedekP = -1;   // koşulları tutan çıkmazsa en iyi aday kullanılır: bulmaca her gün vardır
  for (let s = 0; s < 120; s++) {
    const rnd = rndOf(seedOf('tintema-bulmaca-' + day + '-' + s)), g = newGame({ mode: 'ai', seviye: 0, rnd });   // alıştırma kuralı: seçilen taşın uyduğu yerler görünür
    const deck = shuffle(g.pool.concat(g.market, g.players[0].hand, g.players[1].hand), rnd);
    let n = 0, guard = 0;
    while (n < BUL.tiles && guard++ < 600 && deck.length) {
      const id = deck.pop(), ms = movesFor(g, id);
      if (!ms.length) { deck.unshift(id); continue; }
      const calm = ms.filter(m => !m.spotKind && !m.motifs.length), L = calm.length ? calm : ms, m = L[Math.floor(rnd() * L.length)];   // bonus ve çintemani oyuncuya kalsın
      place(g, 1, id, m.i, m.j, m.t, m.vals); m.motifs.forEach(x => { g.motifs[VK(x.a, x.b)] = { p: 1, val: x.val }; }); if (m.spotKind) delete g.spots[K(m.i, m.j, m.t)]; n++;
    }
    // El: masaya uyan taşlardan seçilir; en çok puan getiren taş mutlaka eldedir, iki taş da uymayan şaşırtmacadır.
    const fit = [], misfit = []; deck.forEach(id => { const ms = movesFor(g, id); (ms.length ? fit : misfit).push([id, ms.reduce((q, x) => Math.max(q, x.total), 0)]); });
    if (fit.length < 4) continue;
    fit.sort((x, y) => y[1] - x[1]); const top = fit.shift(), rest = shuffle(fit, rnd).slice(0, BUL.hand - 3), dec = shuffle(misfit, rnd).slice(0, BUL.hand - 1 - rest.length);
    g.players[0].hand = shuffle([top].concat(rest, dec).map(x => x[0]), rnd); g.players[1].hand = []; g.pool = []; g.market = []; g.turn = 0; g.starter = 0; g.last = null;
    const all = allMoves(g, 0), best = all.reduce((a, x) => Math.max(a, x.total), 0), ties = all.filter(x => x.total === best).length;
    if (n < BUL.tiles || !all.length) continue;
    g.bulmaca = { day, best, seed: s };
    if (all.length >= 6 && best >= BUL.minBest && ties <= 2) return g;
    const puan = Math.min(all.length, 6) * 10 + Math.min(best, BUL.minBest) * 5 - ties * 3; if (puan > yedekP) { yedekP = puan; yedek = g; }
  }
  return yedek;
}
const bulBugun = () => { const b = progress.bul; return b && b.day === today() ? b : null; };
const bulYildiz = n => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
const bulYildizH = n => '<span class="yz" role="img" aria-label="' + tx('{0} yıldız', n) + '">' + [1, 2, 3].map(k => '<i' + (k <= n ? ' class="on"' : '') + '>★</i>').join('') + '</span>';
const oyunSuruyor = () => !!(G && G.mode === 'ai' && G.kat && G.phase !== 'gameOver' && !G.settled);
function bulBaslat() {
  if (oyunSuruyor()) return;
  const g = bulKur(today()); if (!g) return;
  gen++; closeDlg(); G = g; G.players.forEach(p => { p.name = tx(p.name); }); adlariUygula(G); tasDoku(); G.av = avRival(); G.look = {}; G.t0 = nowMs();
  track('bulmaca_ac'); applySet(); resetUi(); ui.note = ''; render(); refit(true);
}
function bulBitti(r, best) {
  const day = G.bulmaca.day, pts = r.total, star = pts >= best ? 3 : pts >= best * 0.75 ? 2 : 1;
  G.phase = 'bul'; G.bulmaca.pts = pts; G.bulmaca.star = star;
  const b = progress.bul = progress.bul || {}, first = b.day !== day;
  let gain = null;
  if (first && !odulSaatiOk()) { G.phase = 'bul'; G.bulmaca.pts = pts; G.bulmaca.star = star; saveProgress(); later(() => showBulDlg(null, true), 700); ui.note = tx('Bulmaca ödülü için internet bağlantısı gerekiyor.'); return; }
  if (first) {
    b.seri = b.day === yesterday() ? (b.seri || 0) + 1 : 1; b.day = day; b.pts = pts; b.best = best; b.star = star; b.n = (b.n || 0) + 1; b.enSeri = Math.max(b.enSeri || 0, b.seri);
    gain = BUL.odul[star]; progress.akce += gain.akce; progress.inci += gain.inci; gorev('bul'); track('bulmaca_coz', { yildiz: star });
  } else if (pts > (b.pts || 0)) b.tekrar = Math.max(b.tekrar || 0, pts);
  saveProgress(); paintPurse(); navDots();
  later(() => showBulDlg(gain, first), 700);
}
function bulPaylasMetni() { const b = bulBugun(); return b ? tx('Tintema · Günün bulmacası {0}: {1}/{2} {3} · seri {4} gün', new Date(nowMs()).toLocaleDateString(I18N.locale), b.pts, b.best, bulYildiz(b.star), b.seri) : ''; }
function showBulDlg(gain, first) {
  const z = G.bulmaca, b = bulBugun() || {};
  openDlg('<p class="gifttag">' + tx('Günün bulmacası') + '</p><h2 id="dlgT" class="bulyz">' + bulYildizH(z.star) + '</h2><p class="bulpt"><b>' + z.pts + '</b> / ' + z.best + ' ' + tx('puan') + '</p><p>'
      + (z.star === 3 ? tx('En iyi hamleyi buldun!') : z.star === 2 ? tx('Çok yakın: en iyi hamle {0} puandı.', z.best) : tx('En iyi hamle {0} puandı. Yarın yeni bir bulmaca var.', z.best)) + '</p>'
      + (gain ? '<p class="gain">' + tx('Ödül: {0}', gorevOdul(gain)) + '</p>' : first ? '' : '<p class="note">' + tx('Bugünün ödülünü ilk denemende aldın ({0}/{1}). Bu deneme alıştırma sayılır.', b.pts, b.best) + '</p>')
      + '<p class="note">' + tx('Seri: {0} gün · en uzun seri {1} gün', b.seri || 0, b.enSeri || 0) + '</p>'
      + '<div class="foot"><button class="btn" id="dBulGoster" type="button">' + tx('En iyi hamleyi göster') + '</button><button class="btn" id="dBulPay" type="button">' + tx('Paylaş') + '</button><button class="btn pri" id="dBulKapat" type="button" data-focus>' + tx('Tamam') + '</button></div>', 'bul');
}
function bulGoster() {   // masayı hamleden önceki hâline döndürür, en iyi yeri işaretler; ödül yeniden verilmez
  const g = bulKur(G.bulmaca.day); if (!g) return;
  gen++; closeDlg(); G = g; G.players.forEach(p => { p.name = tx(p.name); }); G.av = avRival(); G.look = {}; G.bulmaca.goster = 1;
  resetUi(); const ms = allMoves(G, 0), bm = ms.reduce((a, x) => x.total > a.total ? x : a);
  ui.sel = bm.id; ui.selMoves = movesFor(G, bm.id); ui.hint = K(bm.i, bm.j, bm.t); render(); refit(true);
}
async function bulPaylas() {
  const t = bulPaylasMetni(); if (!t) return;
  try { if (navigator.share) { await navigator.share({ text: t }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(t); ui.bulKop = 1; } catch (err) { ui.bulKop = 2; }
  const n = document.getElementById('dBulPay'); if (n) n.textContent = ui.bulKop === 1 ? tx('Kopyalandı') : t;
}
function bulCard() {
  const b = bulBugun(), lock = oyunSuruyor();
  return '<div class="gorev bulc"><div class="dh"><b>' + tx('Günün bulmacası') + '</b><span>' + (b ? bulYildizH(b.star) + ' ' + b.pts + '/' + b.best : tx('bekliyor')) + '</span></div><small>'
      + (lock ? tx('Süren seviyeli oyunu bitirince açılır.') : b ? tx('Bugünkünü çözdün. İstersen yeniden dene; ödül ilk denemede verilir.') : tx('Herkese aynı masa ve aynı el. Tek hamlede en çok puanı bul. İlk denemen ödül kazandırır.'))
      + (progress.bul && progress.bul.seri && (b || progress.bul.day === yesterday()) ? ' ' + tx('Seri: {0} gün.', progress.bul.seri) : '') + '</small><button class="btn sm' + (b ? '' : ' pri') + '" id="dBul" type="button"' + (lock ? ' disabled' : '') + '>' + (b ? tx('Yeniden dene') : tx('Bulmacayı aç')) + '</button></div>';
}
// ---------- Hemen oyna: tek dokunuşla akçenin yettiği en yüksek açık seviyede maç; akçe yetmezse alıştırma ----------
// Kesenin en az yarısı kalacak en yüksek seviye seçilir (bir yenilgi oyuncuyu sıfırlamasın); öyle bir seviye yoksa girişi yeten en yüksek seviye.
function hemenKat() {
  const ok = k => STAGES[k] && !STAGES[k].ozel && katOpen(k);
  for (let k = progress.kmax; k >= 1; k--) if (ok(k) && progress.akce >= STAGES[k].fee * 2) return k;
  for (let k = progress.kmax; k >= 1; k--) if (ok(k) && progress.akce >= STAGES[k].fee) return k;
  return 0;
}
function hemenOyna() {
  const k = online() ? hemenKat() : 0;
  settings.mode = 'ai'; settings.train = !k || !geoOk(settings.geo || 'tri'); if (k) { settings.kat = k; settings.lig = 0; } saveSettings(); track('hemen_oyna', { kat: k, geo: settings.geo || 'tri' });
  startGame();
}
const hemenBtn = () => { const k = online() ? hemenKat() : 0; return '<button class="btn pri hemen" id="dHemen" type="button"><b>▶ ' + tx('Hemen oyna') + '</b><small>' + (k ? tx('Seviye {0} · {1} · giriş {2} akçe', k, STAGES[k].name, fmt(STAGES[k].fee)) : tx('Alıştırma · ücretsiz')) + '</small></button>'; };
function navDots() { const n = document.getElementById('bNew'); if (n) n.classList.toggle('gift', gorevHazir() || (!bulBugun() && !oyunSuruyor())); }
function showSettingsDlg() {
  const s = settings, ai = s.mode === 'ai', lig = s.lig || ligOf(s.kat), usable = k => katOpen(k) && !(STAGES[k].ozel === 'takim' && !ai), sel = ligOf(s.kat) === lig && usable(s.kat) ? s.kat : 0;
  const short = !s.train && ai && sel ? STAGES[sel].fee - progress.akce : 0, broke = progress.akce < STAGES[1].fee;
  if (short > 0 && dlgKind !== 'settings') track('giris_yetmedi', { kat: sel });
  let body = '';
  if (s.train) body = '<p class="lvd">' + LEVELS[0] + '</p><p class="lvd kzn">' + kazanmaKurali(LEVEL_RULES[1]) + '</p>';
  else {
    body = seg('lig', tx('Lig'), [1, 2, 3, 4].map(n => [n, LEVEL_RULES[n].name]).concat([[5, tx('Özel')]]), lig) + '<p class="lvd">' + LEVELS[lig] + '</p><p class="lvd kzn">' + kazanmaKurali(LEVEL_RULES[lig === 5 ? 2 : lig], lig === 5) + '</p><div class="fld"><span id="katL">' + (lig === 5 ? tx('Masa') : tx('Seviye')) + '</span><div class="stgs" role="group" aria-labelledby="katL">';
    for (let k = 1; k < STAGES.length; k++) {
      if (ligOf(k) !== lig) continue;
      const t = STAGES[k], lk = !usable(k);
      body += '<button type="button" class="stg" id="kat-' + k + '" data-kat="' + k + '" aria-pressed="' + (sel === k) + '"' + (lk ? ' disabled' : '') + '>' + (t.ozel ? '<span class="no oz" dir="ltr">' + OZEL_NO[t.ozel] : '<span class="no">' + k) + '</span><span class="tx"><b>' + t.name + '</b><small>' + (t.ozel ? OZEL_INFO[t.ozel] + ' · ' : '') + stageInfo(k) + '</small></span>' + (lk ? '<span class="fee">'
          + tx('Kilitli') + '<small>' + (!t.ozel ? '<i class="akce"></i> ' + fmt(t.fee) : katOpen(k) ? tx('yalnız yapay zekâya karşı') : tx('Seviye {0} açılınca', t.need)) + '</small></span>'
          : ai ? '<span class="fee' + (progress.akce < t.fee ? ' low' : '') + '"><span><i class="akce"></i> ' + fmt(t.fee) + '</span><small>' + tx('ödül {0}', fmt(Math.round(prizeOf(k) * (vipSel() ? VIP_X : 1)))) + '</small></span>'
          : '<span class="fee"><small>' + tx('ücretsiz') + '</small></span>') + '</button>';
    }
    body += '</div></div>' + progressLine(true);
    if (!ai) body += '<p class="note">' + tx('Aynı telefonda oyun ücretsizdir; akçe, inci ve ilerleme kazandırmaz.') + '</p>';
    else if (!sel) body += '<p class="warn">' + (lig === 5 ? tx('Bu masalar henüz kilitli.') : tx('Bu ligde açık seviyen yok.')) + '</p>';
    else if (short > 0) body += '<div class="need"><p class="warn">' + tx('Giriş için {0} akçe eksik. Akçen: {1}.', fmt(short), fmt(progress.akce)) + '</p><div class="acts">' + (broke ? (gunSay('aid') < TAVAN.aid ? '<button class="btn sm" id="dAid" type="button">' + tx('Reklam izle: +{0} akçe', AKCE.aid) + '</button>' : '<small>' + tx('Bugünkü akçe yardımı bitti. Günlük hediye ve görevlerden akçe kazanabilirsin.') + '</small>') : '')
        + '<button class="btn sm" id="dShop" type="button">' + tx('Çarşıdan akçe al') + '</button></div></div>';
    if (G && G.phase === 'play' && G.fee && G.mode === 'ai') body += '<p class="note">' + tx('Süren oyunu bırakırsan {0} akçelik giriş ücreti geri gelmez, oyun kayıp sayılır ve galibiyet serin sıfırlanır.', fmt(G.fee)) + '</p>';
  }
  if (yuzOk(s.train, sel || s.kat)) {
    const ad = YUZ_AD(), kil = YUZ_SIRA.filter(m => !yuzAcik(m));
    body += seg('yuz', tx('Taşların üstünde'), YUZ_SIRA.map(m => [String(m), yuzAcik(m) ? ad[m] : '🔒 ' + ad[m] + '<small class="kil">' + tx('Seviye {0}', YUZ_KILIT[m].k) + '</small>', !yuzAcik(m)]), String(yuzSecili()))
      + (kil.length ? '<div class="yuzal">' + kil.map(m => '<button class="btn sm" type="button" data-yuzal="' + m + '">' + tx('{0}: hemen aç · {1} inci', ad[m], YUZ_KILIT[m].inci) + '</button>').join('') + '</div>' : '')
      + '<p class="note">' + tx('Sıra: Harf baştan açık; Rakam Orta ligde (Seviye 4), Renk Zor ligde (Seviye 7), Çintemani yazısı Usta ligde (Seviye 10) açılır. Beklemek istemezsen inciyle hemen açabilirsin; kulüp üyelerine hepsi açık. Yalnız görünüş değişir; kurallar ve puanlar aynıdır.') + '</p>';
  }
  if (!s.train && ai) body += seg('vip', tx('Masa türü'), [['0', tx('Normal masa')], ['1', tx('✦ Kulüp masası'), !isMember()]], vipSel() ? '1' : '0') + '<p class="note">'
      + (isMember() ? tx('Kulüp masası: giriş aynı, ödül {0} katı. Usta işi taş seti ve Kulüp zemini o maç boyunca gelir.', vipXs()) : tx('Kulüp masası üyelere açıktır: giriş aynı, ödül {0} katı.', vipXs())) + '</p>';
  const off = !online();
  if (off) body += s.train ? '<p class="note">' + cdInfo() + (cdPurse() ? ' ' + tx('Kesende {0} akçe var.', fmt(cdPurse())) : '') + '</p>' : '<p class="warn">' + tx('İnternet bağlantısı yok: çevrimdışıyken yalnız alıştırma oynanır.') + '</p>';
  const kareKilit = !!GEO_LIST[s.geo] && !s.train && !geoOk(s.geo) && !(sel && isOzel(sel));
  if (kareKilit) body += '<p class="warn">' + tx('{0} taşları önce bir alıştırma oyunuyla öğren: alıştırmayı bitirince seviyeli oyunları açılır.', GEO_LIST[s.geo].ad) + '</p>';
  else if (GEO_LIST[s.geo] && sel && isOzel(sel) && !s.train) body += '<p class="note">' + tx('Özel masalar yalnız üçgen taşlarla oynanır.') + '</p>';
  const blocked = (!s.train && (off || !sel || short > 0)) || kareKilit;
  openDlg('<h2 id="dlgT">'
      + tx('Yeni oyun') + '</h2><div class="bal sm"><span>'
      + tx('<i class="akce"></i> {0} akçe', fmt(progress.akce)) + '</span><span>'
      + tx('<i class="inci"></i> {0} inci', progress.inci) + '</span><button class="lnk" id="dShapes" type="button">'
      + tx('Şekillerim ({0})', shapes.length) + '</button></div>' + hemenBtn() + (ui.gorevMsg ? '<p class="gain">' + ui.gorevMsg + '</p>' : '') + (dailyDue() ? dailyBanner() : '') + gorevCard() + bulCard() + (progress.games > 0 ? rankLine() : '') + seg('geo', tx('Taş biçimi'), [['tri', tx('▲ Üçgen')]].concat(Object.keys(GEO_LIST).map(g => [g, GEO_LIST[g].ik + ' ' + GEO_LIST[g].ad])), GEO_LIST[s.geo] ? s.geo : 'tri') + '<p class="note">' + (GEO_LIST[s.geo] ? GEO_LIST[s.geo].not : tx('Üçgen: asıl oyun. Altı taşın buluştuğu köşe çintemani açar.')) + '</p>' + seg('kazan', s.mode === 'local' ? tx('Kazanma kuralı (iki oyuncu birlikte seçin)') : tx('Kazanma kuralı'), [['puan', tx('Yüksek puan kazanır')], ['bitiren', tx('Bitiren kazanır')]], s.kazan === 'bitiren' ? 'bitiren' : 'puan') + '<p class="note">' + (s.kazan === 'bitiren' ? tx('Son eli bitiren, puanı geride olsa bile kazanır.') : tx('Oyun sonunda puanı yüksek olan kazanır; bitiremese bile.')) + '</p>' + seg('train', tx('Oyun'), [['1', tx('Alıştırma')], ['0', tx('Seviyeli oyun')]], s.train ? '1' : '0') + body
      + '<details class="more" id="dMore"' + (ui.moreOpen || CFG.MORE_OPEN || s.mode !== 'ai' ? ' open' : '') + '><summary>'
          + tx('Diğer ayarlar: rakip, oyun uzunluğu, ses') + '</summary>' + seg('mode', tx('Kime karşı'), [['ai', tx('Yapay zekâ')], ['local', tx('Aynı telefonda 2 kişi')]], s.mode) + (s.mode === 'local' ? '<div class="adlar">' + adAlani('ad1', tx('1. oyuncunun adı'), tx('1. Oyuncu'), s.ad1) + adAlani('ad2', tx('2. oyuncunun adı'), tx('2. Oyuncu'), s.ad2) + '</div>' : adAlani('ad', tx('Adın'), tx('Sen'), progress.ad)) + seg('rounds', tx('Oyun uzunluğu'), [[1, '1 el'], [2, '2 el'], [3, '3 el']], s.rounds)
      + '<div class="fld"><span id="prefL">' + tx('Ses ve titreşim') + '</span><div class="seg" role="group" aria-labelledby="prefL"><button type="button" id="pref-sound" data-toggle="sound" aria-pressed="' + !!s.sound + '">'
      + (s.sound ? tx('Ses açık') : tx('Ses kapalı')) + '</button><button type="button" id="pref-haptic" data-toggle="haptic" aria-pressed="' + !!s.haptic + '">'
      + (s.haptic ? tx('Titreşim açık') : tx('Titreşim kapalı')) + '</button>' + (voiceOk() ? '<button type="button" id="pref-voice" data-toggle="voice" aria-pressed="' + !!s.voice + '">' + (s.voice ? tx('Anlatıcı açık') : tx('Anlatıcı kapalı')) + '</button>' : '') + '</div></div>' + (canShare() ? '<div class="fld"><span>' + tx('Kullanım verisi') + '</span><button class="btn sm" id="dShare" type="button" aria-pressed="' + (settings.share === true) + '">' + (settings.share === true ? tx('Paylaşım açık') : tx('Paylaşım kapalı')) + '</button></div>' : '') + '<div class="fld"><span>' + tx('Yedek') + '</span><button class="btn sm" id="dBackup" type="button">' + tx('İlerlemeyi yedekle ya da geri yükle') + '</button></div></details>'
    + '<div class="fld"><label for="dLang" id="dLangL">' + tx('Dil') + (I18N.lang === 'en' ? '' : ' · Language') + '</label><select id="dLang" class="sel">' + LANG_LIST.filter(r => r[0] === 'tr' || LANGS[r[0]]).map(r => '<option value="' + r[0] + '"' + (r[0] === I18N.lang ? ' selected' : '') + '>' + r[1] + '</option>').join('') + '</select></div>'
    + (CFG.DEV_TOOLS ? '<div class="tst"><button class="lnk" id="dUnlock" type="button">'
          + tx('Test: tüm seviyeleri aç') + '</button><button class="lnk" id="dAkceT" type="button">'
          + tx('Test: 1.000 akçe ekle') + '</button><button class="lnk" id="dReset" type="button">'
          + tx('İlerlemeyi sıfırla') + '</button><button class="lnk" id="dStats" type="button">'
          + tx('Test: ölçüm özeti') + '</button></div>' : '')
      + '<div class="foot"><button class="btn" id="dClose" type="button">' + tx('Vazgeç') + '</button><button class="btn pri" id="dStart" type="button" data-focus'
      + (blocked ? ' disabled' : '') + '>' + tx('Başlat{0}', (!s.train && ai && sel ? '<span class="cost"><i class="akce"></i> ' + fmt(STAGES[sel].fee) + '</span>' : '')) + '</button></div>', 'settings');
}
function showConsentDlg() {
  openDlg('<h2 id="dlgT">' + tx('Oyunu geliştirmemize yardım eder misin?') + '</h2><p>'
      + tx('İzin verirsen oyunun nasıl oynandığına dair adsız sayılar bize ulaşır: hangi seviyeler oynandı, oyunlar nasıl bitti, çarşıda nelere bakıldı. Adın, e-postan, kişilerin ya da konumun toplanmaz.') + '</p><p class="note">'
      + tx('Bu izni Yeni oyun → Diğer ayarlar bölümünden istediğin zaman kapatabilirsin.') + (CFG.PRIVACY_URL ? ' <a href="' + esc(CFG.PRIVACY_URL) + '" target="_blank" rel="noopener">' + tx('Gizlilik metni') + '</a>' : '') + '</p><div class="foot"><button class="btn" id="cNo" type="button">'
      + tx('Hayır') + '</button><button class="btn pri" id="cOk" type="button" data-focus>' + tx('İzin ver') + '</button></div>', 'consent');
}
function showBackupDlg() {
  openDlg('<h2 id="dlgT">' + tx('Yedek') + '</h2><p class="note">'
      + tx('İlerlemen (seviye, akçe, inci, rütbe, setler, ıstakalar) yalnız bu telefonda durur. Telefon değiştirmeden önce bu kodu al; yeni telefonda aynı pencereye yapıştır. Şekillerim galerisi koda girmez.') + '</p><div class="fld"><span>'
      + tx('Yedek kodun') + '</span><textarea id="bkCode" class="bk" readonly rows="4">' + esc(backupCode()) + '</textarea><button class="btn sm" id="bkCopy" type="button">'
      + tx('Kodu kopyala') + '</button><p class="note" id="bkMsg" aria-live="polite"></p></div><div class="fld"><span>'
      + tx('Yedekten geri yükle') + '</span><textarea id="bkIn" class="bk" rows="4" placeholder="CM2…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea><button class="btn sm" id="bkLoad" type="button">'
      + tx('Yükle: şimdiki ilerlemenin yerine geçer') + '</button><p class="warn" id="bkMsg2" aria-live="polite"></p></div><div class="foot"><button class="btn pri" id="dSet" type="button" data-focus>'
      + tx('Geri') + '</button></div>', 'backup');
}
// Ölçüm özeti (yalnız test düğmeleri açıkken): bu telefonda sayılan olaylar.
// ---------- Profil (kullanıcı, 22 Kasım 2026: üst bar "Yeni oyun, Profil, Mağaza, Kurallar") ----------
// Galibiyet sayısı bu sürümden önce kayıtta tutulmuyordu: ilk açılışta cihazdaki ölçüm sayacından alınır.
function winsNow() { return typeof progress.wins === 'number' ? progress.wins : (stats.n.oyun_kazan || 0) + (stats.n.oyun_kazan_yardimli || 0); }
function showProfileDlg() {
  const av = avNow(), g = progress.games || 0, w = winsNow(), k = progress.kmax || 1, st = STAGES[k];
  const box = (v, l) => '<div class="pbox"><b>' + v + '</b><span>' + l + '</span></div>';
  openDlg('<h2 id="dlgT">' + tx('Profil') + '</h2><div class="phead"><span class="pav' + (isMember() ? ' vipf' : '') + '">' + avImg(av, 'avi xl') + '</span><div class="pnm"><b id="pAdB">' + esc(progress.ad || AV[av].name) + '</b><small>'
      + (isMember() ? tx('✦ Kulüp üyesi · {0} gün kaldı', memberDays()) : tx('Kulüp üyesi değilsin')) + '</small>' + adAlani('ad', tx('Adın'), tx('Sen'), progress.ad) + '<button class="btn sm" id="dProfAv" type="button">' + tx('Avatarı değiştir') + '</button></div></div>'
      + rankLine() + '<div class="pgrid">' + box(fmt(g), tx('Oyun')) + box(fmt(w), tx('Galibiyet')) + box(g ? Math.round(w / g * 100) + '%' : '–', tx('Kazanma oranı'))
      + box(progress.streak || 0, tx('Şu anki seri')) + box(Math.max(progress.bestStreak || 0, progress.streak || 0), tx('En iyi seri')) + box(k + ' / ' + MAX_STAGE, tx('Açılan seviye')) + '</div>'
      + '<p class="note">' + tx('En yüksek seviyen: {0} · {1} ligi.', k, LEVEL_RULES[st.lig].name) + '</p>'
      + '<div class="shop"><div class="it"><i class="akce big"></i><div class="tx"><b>' + tx('{0} akçe', fmt(progress.akce)) + '</b><small>' + tx('Seviyeli oyunlara giriş için') + '</small></div></div>'
      + '<div class="it"><i class="inci big"></i><div class="tx"><b>' + tx('{0} inci', progress.inci) + '</b><small>' + tx('Taş seti, avatar, masa ve ipucu için') + '</small></div><button class="btn sm" id="dProfShop" type="button">' + tx('Mağaza') + '</button></div></div>'
      + '<p><button class="lnk" id="dDeal" type="button">' + tx('Dağıtım istatistiği') + '</button>' + (isMember() ? '' : ' · <button class="lnk" id="dProfKulup" type="button">' + tx('Kulüp üyeliği') + '</button>') + '</p>'
      + '<div class="foot"><button class="btn pri" id="dClose" type="button" data-focus>' + tx('Kapat') + '</button></div>', 'profile');
}
function showStatsDlg() {
  const n = stats.n, evs = Object.keys(n).sort((a, b) => n[b] - n[a]);
  const row = (a, b) => '<div><span>' + a + '</span><span>' + b + '</span></div>';
  let lv = '';
  Object.keys(stats.kat).map(Number).sort((a, b) => a - b).forEach(k => { const q = stats.kat[k]; lv += row(k ? (isOzel(k) ? STAGES[k].name : tx('Seviye {0}', k)) : tx('Alıştırma'), (q.oyun_basla || 0) + ' / ' + (q.oyun_kazan || 0) + ' / ' + (q.oyun_kaybet || 0) + ' / ' + (q.oyun_birak || 0)); });
  openDlg('<h2 id="dlgT">' + tx('Ölçüm özeti') + '</h2><p class="note">'
      + tx('Bu telefonda sayılanlar. İlk gün {0}, oynanan gün sayısı {1}. Hiçbir yere gönderilmez.', stats.first || '-', stats.days) + '</p>' + (lv ? '<div class="fld"><span>'
      + tx('Seviye: başlanan / kazanılan / kaybedilen / bırakılan') + '</span><div class="rows">' + lv + '</div></div>' : '') + '<div class="fld"><span>'
      + tx('Olaylar') + '</span><div class="rows">' + (evs.map(e => row(esc(e), n[e])).join('') || row('-', 0)) + '</div></div><div class="foot"><button class="btn pri" id="dSet" type="button" data-focus>'
      + tx('Geri') + '</button></div>', 'stats');
}
// ---------- Kısa tur: ilk açılışta dört kart ----------
function showTour(i) {
  track('tur_' + (i + 1));
  const two = '<svg viewBox="-6 -4 162 100" aria-hidden="true">' + tileMarkup([[50, 0], [100, 86.6], [0, 86.6]], [2, 4, 1], '', true) + tileMarkup([[50, 0], [150, 0], [100, 86.6]], [2, 5, 4], '', true) + '</svg>';
  const spot = (k, c) => '<svg viewBox="-4 -4 108 95" aria-hidden="true"><g class="bsp-' + k + '"><polygon class="bspf" points="50,10 92,82 8,82"/><text class="bspt" x="50" y="58" dy=".36em">' + c + '</text></g></svg>';
  const T = [
    [tx('Köşeleri tuttur'), two, tx('Taşını masadaki bir taşın kenarına koyarsın. Değen köşelerde sayılar aynı olmalı. Her köşe, orada buluşan taş sayısı kadar puan verir.')],
    [tx('Çintemani ve bonus kareleri'), '<span class="tmed">' + MEDAL + '</span>' + spot('p10', '+10') + spot('x2', '×2'), tx('Bir köşenin çevresindeki altıncı taşı koyan çintemani açar: en büyük bonus. Masadaki renkli karelere taş koyarsan +5, +10 ya da hamlenin iki katını alırsın.')],
    [tx('Uyan taşın yoksa'), handSvg(TILE_ID['1,3,4'], true, true) + backSvg(), tx('Pazardaki açık taşlardan seçerek alırsın (−{0}) ya da desteden kapalı bir taş çekersin (−{1}). Bir taş çektikten sonra pas geçebilirsin.', DRAW_PENALTY, BLIND_PENALTY)],
    [tx('Akçe ve seviyeler'), '<i class="akce big"></i><i class="inci big"></i>', tx('Alıştırma ücretsizdir. Seviyeli oyuna akçeyle girilir; kazanan girişin {0} katını alır. Kazandıkça üst seviyeler açılır, rütben yükselir. Gerisini oynarken öğrenirsin.', PRIZE_X)]
  ];
  i = Math.max(0, Math.min(T.length - 1, i | 0)); const t = T[i];
  openDlg('<p class="tstep">' + (i + 1) + ' / ' + T.length + '</p><h2 id="dlgT">' + t[0] + '</h2><div class="tpic">' + t[1] + '</div><p>' + t[2] + '</p>'
      + '<div class="foot">' + (i < T.length - 1 ? '<button class="btn" id="dClose" type="button">' + tx('Geç') + '</button><button class="btn pri" data-tour="' + (i + 1) + '" type="button" data-focus>' + tx('İleri') + '</button>'
      : '<button class="btn" data-tour="0" type="button">' + tx('Baştan') + '</button><button class="btn pri" id="dClose" type="button" data-focus>' + tx('Başla') + '</button>') + '</div>', 'tour');
}
// Üçgen dışındaki taş biçimleri: her biri ilk oyunda üç kartla anlatılır; seviyeli oyunları bir alıştırma bitince açılır (kullanıcı: "önce öğret").
const GEO_LIST = {
  kare: { ik: '■', ad: tx('Kare'), not: tx('Kare: dört köşe, 0–3 rakam. Taşlar kolay uyar; oyun hızlı akar, ustalık puanı en yükseğe çıkarmaktadır. Dört taşın buluştuğu köşe çintemani açar.') },
  alti: { ik: '⬢', ad: tx('Altıgen'), not: tx('Altıgen: altı köşe, 0–2 rakam. Her köşede üç taş buluşur; üçüncüyü koyan çintemani açar. Taşın çok komşusu olduğu için her hamle birkaç taşa birden değer.') },
  tugla: { ik: '▬', ad: tx('Dikdörtgen'), not: tx('Dikdörtgen: dört köşe ve iki uzun kenarın ortası, altı rakam (0–2). Taşlar tuğla duvar gibi yarım kaydırılarak dizilir; her noktada üç taş buluşur.') }
};
const geoOk = g => g === 'tri' || !!(progress.geoOk && progress.geoOk[g]) || (g === 'kare' && !!progress.kareOk);
const geoTurDone = g => !!(progress.geoTur && progress.geoTur[g]) || (g === 'kare' && !!progress.kareTur);
function showGeoTur(geo, i) {
  const gx = cellT(geo), pic = (P, vals, W, H) => '<svg viewBox="-4 -4 ' + (W + 8).toFixed(0) + ' ' + (H + 16).toFixed(0) + '" aria-hidden="true">' + tileMarkup(P, vals, '', true) + '</svg>';
  const one = geo === 'kare' ? pic(SQ_P, [0, 1, 2, 3], 100, 100) : geo === 'tugla' ? pic(TG_P, [0, 1, 2, 2, 1, 0], 2 * TG_W, TG_H) : pic(HX_P, [0, 1, 2, 2, 1, 0], HX_W, 2 * HX_R);
  const two = geo === 'kare' ? '<svg viewBox="-4 -4 212 116" aria-hidden="true">' + tileMarkup(SQ_P, [1, 2, 3, 0], '', true) + tileMarkup(SQ_P.map(p => [p[0] + 100, p[1]]), [2, 1, 0, 3], '', true) + '</svg>'
    : (() => { const L = geo === 'tugla' ? [[0, 0], [1, 0], [0, 1]] : [[0, 0], [1, 0], [0, 1]]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, b = ''; const vals = {};
        L.forEach(([a, c]) => cellVerts(a, c, 3).forEach(([x, y]) => { const k = x + ',' + y; if (vals[k] == null) vals[k] = (x * 7 + y * 3 + 9) % 3; }));
        L.forEach(([a, c]) => { const P = cellPts(a, c, 3, geo); P.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }); b += tileMarkup(P, cellVerts(a, c, 3).map(([x, y]) => vals[x + ',' + y]), '', true); });
        return '<svg viewBox="' + (x0 - 6).toFixed(0) + ' ' + (y0 - 6).toFixed(0) + ' ' + (x1 - x0 + 12).toFixed(0) + ' ' + (y1 - y0 + 22).toFixed(0) + '" aria-hidden="true">' + b + '</svg>'; })();
  const n = gx === 2 ? 4 : 3, top = gx === 2 ? '0–3' : '0–2', kose = geo === 'kare' ? 4 : 6, mot = gx === 2 ? MOTIF_SQ : MOTIF_HX;
  const T = [
    [geo === 'kare' ? tx('Dört köşe') : geo === 'tugla' ? tx('Altı nokta') : tx('Altı köşe'), one, geo === 'tugla' ? tx('Dikdörtgen taşın dört köşesinde ve iki uzun kenarının ortasında {0} arası birer benek var. Taşlar tuğla gibi yarım kaydırılarak dizilir.', top) : tx('Taşın {0} köşesinde {1} arası birer benek var. Taşını masadaki bir taşın kenarına koyarsın; değen köşelerde sayılar aynı olmalı.', kose, top)],
    [tx('Köşe puanı'), two, tx('Her köşe, orada buluşan taş sayısı kadar puan verir. Bir köşede en çok {0} taş buluşur; sonuncuyu koyan çintemani açar: köşedeki sayının bir fazlasının {1} katı.', n === 4 ? 4 : 3, mot)],
    [geo === 'kare' ? tx('Hızlı oyun') : tx('Çok komşu'), '<span class="tmed">' + MEDAL + '</span>', geo === 'kare' ? tx('Kare taşlar kolay uyar, oyun çabuk akar. Ustalık, her hamlede en çok puanı getiren yeri bulmaktır. Önce bir alıştırma oyunu oyna; bitirince seviyeli kare oyunları açılır.') : tx('Her taşın altı komşusu var: boşluğa giren taş birkaç taşa birden değer, köşeleri tek hamlede kapatırsın. Önce bir alıştırma oyunu oyna; bitirince seviyeli oyunları açılır.')]
  ];
  i = Math.max(0, Math.min(T.length - 1, i | 0)); const t = T[i];
  openDlg('<p class="tstep">' + (GEO_LIST[geo] ? GEO_LIST[geo].ad : '') + ' · ' + (i + 1) + ' / ' + T.length + '</p><h2 id="dlgT">' + t[0] + '</h2><div class="tpic">' + t[1] + '</div><p>' + t[2] + '</p>'
      + '<div class="foot">' + (i < T.length - 1 ? '<button class="btn" id="dClose" type="button">' + tx('Geç') + '</button><button class="btn pri" data-geotur="' + geo + ':' + (i + 1) + '" type="button" data-focus>' + tx('İleri') + '</button>'
      : '<button class="btn" data-geotur="' + geo + ':0" type="button">' + tx('Baştan') + '</button><button class="btn pri" id="dClose" type="button" data-focus>' + tx('Başla') + '</button>') + '</div>', 'tour');
}
const showKareTur = i => showGeoTur('kare', i);
function showRulesDlg() {
  const D1 = '−' + DRAW_PENALTY, D2 = '−' + DRAW2_PENALTY, PS = '−' + PASS_PENALTY, SW = '−' + SWAP_PENALTY, MS = '−' + MISS_PENALTY, TO = '−' + TIMEOUT_PENALTY;
  openDlg('<h2 id="dlgT">'
      + tx('Kurallar') + '</h2><p><button class="lnk" data-tour="0" type="button">'
      + tx('Kısa turu göster (4 kart)') + '</button> · <button class="lnk" data-kare="0" type="button">' + tx('Kare taşları anlat') + '</button> · <button class="lnk" data-geotur="alti:0" type="button">' + tx('Altıgen') + '</button> · <button class="lnk" data-geotur="tugla:0" type="button">' + tx('Dikdörtgen') + '</button></p><ul><li>'
      + tx('Her taşın üç köşesinde 0 ile 5 arası bir benek var. Taşını masadaki bir taşın kenarına koyarsın. Değen bütün köşelerde sayılar aynı olmalı.') + '</li><li>'
      + tx('<b>Köşe puanı:</b> Koyduğun taşın her köşesi, o köşede buluşan taş sayısı kadar puan verir.') + '</li><li>'
      + tx('<b>Çintemani:</b> Bir köşenin çevresindeki altıncı taşı koyarsan çintemani açarsın. Bonus, köşedeki sayının bir fazlasının 10 katıdır: 0 beneği 10, 5 beneği 60 puan.') + '</li><li>'
      + tx('<b>Bonus kareleri:</b> Her elin başında masaya 6 bonus karesi konur: üç tane +5, iki tane +10 ve bir tane ×2. Üstüne taş koyan bonusu alır, kare söner. ×2 o hamlenin puanını ikiye katlar ve açılış taşından en uzağa konur. Kareleri rakibin de görür.') + '</li><li>'
      + tx('<b>Pazar:</b> Masanın üstünde {0} taş açık durur. Eline giren her taşı buradan sen seçersin. Tur taş konmadan biterse pazarın en eski taşı yenilenir.', MARKET) + '</li><li>'
      + tx('<b>El sonu:</b> Elini bitiren +{0} alır, elde kalan her taş −{1} puandır. Eli başlatan önce bitirirse rakibi son bir tur oynar. Bütün eller bitince puanı yüksek olan kazanır.', OUT_BONUS, LEFT_PENALTY) + '</li><li>'
      + tx('<b>Zaman:</b> Orta ligden itibaren her oyuncunun saati tutulur. El sonunda toplam süresi kısa olan hız bonusu alır: Orta\'da +{0}, Zor\'da +{1}, Usta\'da +{2}. Zor ve Usta\'da turun ilk {3} saniyesinde konan taş ayrıca +{4} ve +{5} kazandırır.', LEVEL_RULES[2].speed, LEVEL_RULES[3].speed, LEVEL_RULES[4].speed, (QUICK_MS / 1000), LEVEL_RULES[3].quick, LEVEL_RULES[4].quick) + '</li></ul><p>'
      + tx('12 seviye dört ligde toplanır. Kuralları lig belirler ve her lig, bir öncekinin seçeneklerine yenisini ekler. Lig içinde seviye yükseldikçe rakip güçlenir, hamle süresi kısalır, pazar daha çabuk kapanır.') + '</p><p>'
      + tx('<b>Alıştırma modu</b>') + '</p><ul><li>'
      + tx('Basit lig kurallarıyla oynanır. Seçtiğin taşın uyduğu yerler parlar, pazarda uyan taşlar işaretlidir, ipucu bedavadır. Ücretsizdir; akçe, inci ve ilerleme kazandırmaz.') + '</li></ul><p>'
      + tx('<b>Basit ligi · Seviye 1–3</b>') + '</p><ul><li>'
      + tx('<b>Seçeneklerin:</b> taş koy ya da taş çek. Pazardan seçerek alırsan {0}, desteden kapalı çekersen −{1}: ucuzdur ama ne geleceğini bilemezsin. Turda toplam en çok {2} taş.', D1, BLIND_PENALTY, MAX_DRAWS) + '</li><li>'
      + tx('<b>Pas:</b> bu turda en az bir taş çektiysen cezasız pas geçersin.') + '</li><li>'
      + tx('Yer gösterilmez; uymayan yere koyarsan taş geri döner. Uyan taşın yoksa oyun söyler.') + '</li><li>'
      + tx('İlk iki seviyede süre yok. Seviye 3\'te hamle süresi başlar ve ipucu kalkar.') + '</li></ul><p>'
      + tx('<b>Orta ligi · Seviye 4–6</b>') + '</p><ul><li>'
      + tx('<b>Yeni seçenek, çift alım:</b> pazardan iki taşı birden {0} puana alırsın (tek tek alsan {1} artı {2}).', D2, D1, D1) + '</li><li>'
      + tx('<b>Yeni seçenek, serbest pas:</b> taş çekmeden de {0} ile pas geçersin; pazar yenilenir. Taş çektiysen pas yine cezasızdır. Desteden kapalı çekmek bu ligden itibaren yoktur: her taşı görerek seçersin.', PS) + '</li><li>'
      + tx('Oyun artık uyan taşın olup olmadığını söylemez. Hamle süresi başlar: dolarsa {0} alırsın ve sıra geçer. Rakip en çok puanı kovalar.', TO) + '</li></ul><p>'
      + tx('<b>Zor ligi · Seviye 7–9</b>') + '</p><ul><li>'
      + tx('<b>Yeni seçenek, takas:</b> elinden bir taşı pazardaki bir taşla değiştirirsin ({0}, turda bir kez). Elin büyümez ve aynı turda oynamaya devam edersin.', SW) + '</li><li>'
      + tx('<b>Hafıza pazarı:</b> pazara gelen her taş {0} saniye açık durur (Seviye 9\'da {1}), sonra kapanır. Yine istediğini seçersin, ama hangisinin nerede olduğunu aklında tutman gerekir. Rakibin turunda gelen taşları da izle.', (STAGE_RULES[7].peek / 1000).toLocaleString(I18N.locale), (STAGE_RULES[9].peek / 1000).toLocaleString(I18N.locale)) + '</li><li>'
      + tx('<b>Pas yok:</b> uyan taşın yoksa, uyan bir taş bulana kadar pazardan tek tek çekmek zorundasın (her taş {0}). Bir turda en çok {2} taş çekilir; sınıra gelip yine koyamazsan Pas düğmesi açılır ve sıra −{3} ceza ile geçer. Pazarda taş kalmadıysa sıra cezasız geçer. Süre dolarsa {1} alırsın, pazardan rastgele bir taş eline verilir ve sıra geçer; çekiş sınırındaysan taş verilmez, ceza −{3} olur.', D1, TO, DRAW_CAP, CAP_PENALTY) + '</li><li>'
      + tx('Taşlar renksizdir. Uymayan yere koymak {0} puandır. Rakip sana fırsat bırakmamaya çalışır.', MS) + '</li></ul><p>'
      + tx('<b>Usta ligi · Seviye 10–12</b>') + '</p><ul><li>'
      + tx('<b>El yönetimi:</b> taş koyduktan sonra elin {0} taştan azsa pazardan birini seçip tamamlarsın.', HAND) + '</li><li>'
      + tx('Takas cezasızdır, turda bir kez yapılır ve tur sürer. Pas yoktur: uyan taşın yoksa bulana kadar pazardan çekersin (her taş {0}; turda en çok {4} taş, sınırda sıra −{5} ile geçer); başka zaman taş alınmaz. Pazar taşları {1} saniyede kapanır (Seviye 12\'de {2}), hamle süresi {3} saniyeye kadar iner.', D1, (STAGE_RULES[10].peek / 1000).toLocaleString(I18N.locale), (STAGE_RULES[12].peek / 1000).toLocaleString(I18N.locale), STAGES[12].sure, DRAW_CAP, CAP_PENALTY) + '</li></ul><p>'
      + tx('<b>Akçe, kilitler ve inci</b>') + '</p><ul><li>'
      + tx('<b>Giriş ücreti:</b> Her seviyeye akçeyle girilir: Seviye 1\'de {0}, Seviye {1}\'de {2} akçe. Basit ve Orta ligde kazanan girişin {3} katını alır, kaybeden girişi kaybeder, beraberlikte giriş geri verilir.', fmt(STAGES[1].fee), MAX_STAGE, fmt(STAGES[MAX_STAGE].fee), PRIZE_X) + '</li><li>'
      + tx('<b>Kilit:</b> Bir üst seviye, en üst açık seviyende yeterince oyun kazanınca açılır: Basit ligde {0}, Orta ligde {1}, Zor ve Usta ligde {2} galibiyet. Beklemek istemezsen bir üst seviyeyi inciyle hemen açarsın. Açık seviyeye girmek için yine de giriş ücretin olmalı.', NEED_WINS[1], NEED_WINS[2], NEED_WINS[3]) + '</li><li>'
      + tx('<b>Masa payı:</b> Zor ve Usta ligde kazanan girişin {0} katını alır; fark masa payıdır. Ödül, seviye listesinde her seviyenin yanında yazar.', (PRIZE_X - TABLE_CUT[3]).toLocaleString(I18N.locale)) + '</li><li>'
      + tx('Alıştırma ve aynı telefonda oyun ücretsizdir.') + '</li><li>'
      + tx('<b>İnci:</b> Açtığın her çintemani +{0} inci verir. Kazandığın oyun lige göre inci verir: Basit +{1}, Orta +{2}, Zor +{3}, Usta +{4}. İnciyle ipucu, ek süre, taş seti, ıstaka ve akçe alır, üst seviyeyi erken açarsın.', INCI.motif, WIN_INCI[1], WIN_INCI[2], WIN_INCI[3], WIN_INCI[4]) + '</li></ul><p>'
      + tx('<b>Taşların üstü</b>') + '</p><ul><li>' + tx('Alıştırmada ve Basit ligde taşlarda rakam, harf (A–F) ya da sembol seçebilirsin. Yalnız görünüş değişir; kurallar ve puanlar aynıdır. Öteki liglerde taşlar rakamlıdır.') + '</li></ul><p>'
      + tx('<b>Özel masalar</b>') + '</p><ul><li>'
      + tx('<b>Harf masası:</b> Taşlarda rakam yerine A–F harfleri vardır ve taşlar renksizdir. Seviye {0} açılınca açılır.', STAGES.find(st => st && st.ozel === 'harf').need) + '</li><li>'
      + tx('<b>Harf masasında kelime:</b> Taşın harfleri konduğu yönde, aşağı bakan taşta sol üst köşeden, yukarı bakanda tepeden başlayıp saat yönünde okunur. Bir kelime çıkarsa (ADA gibi) +{0}, alfabe sırasıyla giderse (ABC, CDE) +{1}.', KELIME_BONUS, SIRA_BONUS) + '</li><li>'
      + tx('<b>Sembol masası:</b> Taşlarda Çintemani yazısı vardır; işaretin değeri sayılarak okunur: 0 halka, 1 damla (bir uç), 2 hilal (iki boynuz), 3 çintemani (üç benek), 4 baklava (dört köşe), 5 yıldız (beş kol). Taşın üç işareti aynı aileden olursa +{0}: Yuvarlak aile 0–2, Köşeli aile 4–5; çintemani ikisine de girer. Seviye {1} açılınca açılır.', AILE_BONUS, STAGES.find(st => st && st.ozel === 'sembol').need) + '</li><li>'
      + tx('<b>Karışık masa:</b> Her köşedeki değer rakam, harf ya da Çintemani yazısıyla yazılır; aynı taş elde de masada da aynı görünür. Eşleşme değere göredir: 2, C ve hilal aynı şeydir. Zor lig kurallarıyla oynanır. Seviye {0} açılınca açılır.', STAGES.find(st => st && st.ozel === 'karisik').need) + '</li><li>'
      + tx('<b>Yedili masa:</b> Rakamlar 0–6 arasıdır, 56 yerine 84 taşla oynanır. Seviye {0} açılınca açılır.', STAGES.find(st => st && st.ozel === 'yedi').need) + '</li><li>'
      + tx('<b>Takım masası:</b> 2\'ye 2 oynanır. Oyuncular sırayla oturur: sen, bir rakip, ortağın, öteki rakip. Herkes kendi eliyle oynar; takımın puanı iki oyuncunun toplamıdır. Seviye {0} açılınca açılır. Çevrimiçi oyun gelene kadar ortağın ve rakiplerin bilgisayardır.', STAGES.find(st => st && st.ozel === 'takim').need) + '</li></ul><p>'
      + tx('<b>Rütbe ve ödül bonusu</b>') + '</p><ul><li>'
      + tx('Seviyeli oyunlarda topladığın puan ustalık puanına eklenir; kazanırsan ayrıca seviye numarası × {0} gelir.', XP_WIN) + '</li><li>'
      + tx('Rütben yükseldikçe kazandığın akçe ödülü büyür: {0}.', RANKS.slice(1).map(r => r.name + ' +%' + r.bonus).join(', ')) + '</li><li>'
      + tx('Her yeni rütbe akçe ve inci hediyesi verir. Rütben ve sıradaki rütbeye kalan puan "Yeni oyun" penceresinde görünür.') + '</li></ul><p>'
      + tx('<b>Büyüteç ve Şekillerim</b>') + '</p><ul><li>'
      + tx('<b>Büyüteç:</b> Pazardaki açık bir taşa dokununca ya da üstüne gelince taş büyük gösterilir. Kapalı taşlar büyümez.') + '</li><li>'
      + tx('<b>Şekillerim:</b> Biten her oyunun masadaki son görüntüsü kaydedilir. "Yeni oyun" penceresindeki Şekillerim bağlantısından bakar, resim olarak kaydeder ya da paylaşırsın. Yıldızladıkların ileride açılacak yarışmaya adayın olur.') + '</li></ul><p>'
      + tx('<b>Seri, günlük hediye ve teselli</b>') + '</p><ul><li>'
      + tx('<b>Seri bonusu:</b> Üst üste kazandığın her oyun bir sonraki ödüle +%{0} ekler, en çok +%{1}. Kaybedince seri sıfırlanır.', STREAK.step, STREAK.max) + '</li><li>'
      + tx('<b>Günlük sınırlar:</b> kazanma incisi açık en üst üç seviyede, günde en çok {0} oyunda verilir. Akçeyi inciye çevirme günde {1} kez, "akçem bitti" yardımı günde {2} kez.', TAVAN.winInci, TAVAN.cevir, TAVAN.aid) + '</li><li>'
      + tx('<b>Günlük hediye:</b> Her gün bir kez akçe ve inci alırsın. Art arda girdiğin her gün hediye büyür: 1. gün {0}, 7. gün {1} akçe. Bir gün atlarsan 1. günden başlar.', DAILY[1].akce, DAILY[7].akce) + '</li><li>'
      + tx('<b>Teselli kesesi:</b> Üst üste {0} oyun kaybedersen son girişinin %{1}\'i geri verilir.', SOLACE.after, SOLACE.pct) + '</li></ul><p>'
      + tx('<b>Reklam bonusu</b>') + '</p><ul><li>'
      + tx('Bazı oyunlardan sonra reklam izleyerek ödülünü %{0} artırabilir ya da kaybettiğin girişin %{1}\'sini geri alabilirsin. İzlemek zorunlu değildir.', ADS.winPct, ADS.backPct) + '</li><li>'
      + tx('İlk {0} oyunda teklif çıkmaz. Sonra en çok {1} oyunda bir, {2}. oyundan sonra {3} oyunda bir ve günde en çok {4} kez çıkar.', ADS.quiet, ADS.gapEarly, ADS.earlyUntil, ADS.gap, ADS.daily) + '</li></ul><p>'
      + tx('<b>Adil oyun</b>') + ' <button class="lnk" id="dDeal" type="button">' + tx('Dağıtım istatistiği') + '</button></p><ul><li>'
      + tx('Taşlar rastgele karıştırılır; pazar ve deste kimse için ayarlanmaz. Rakibin gücü seviyeye göre sabittir: kazandıkça ya da kaybettikçe gizlice değişmez.') + '</li><li>'
      + tx('Süreli turda pencere açmak ya da uygulamadan çıkmak süreyi durdurmaz: turda toplam {0} saniye bekleme payın var, sonrası hamle sürenden düşer.', GRACE_MS / 1000) + '</li><li>'
      + tx('Yarıda bırakılan seviyeli oyun kayıp sayılır: giriş ücreti geri gelmez, galibiyet serisi sıfırlanır.') + '</li><li>'
      + tx('İpucu Basit ve Orta ligde {0} inciye alınır. İpucu aldığın seviyeli oyun yardımlı sayılır: kazansan da ödül, inci, ustalık puanı ve ilerleme gelmez, giriş ücreti geri gelmez. Alıştırmada ipucu bedavadır.', INCI.hint) + '</li></ul><p>'
      + tx('<b>Çevrimdışı oyun ve Kulüp</b>') + '</p><ul><li>'
      + tx('İnternet yokken yalnız alıştırma oynanır.') + ' ' + cdInfo() + '</li><li>'
      + tx('Kulüp üyeliği süresince çevrimdışı kesen hesabına aktarılır ve reklam bonuslarını izlemeden alırsın.') + ' ' + tx('✦ işaretli üç zemin Kulüp üyeliği sürerken açıktır.') + '</li></ul><div class="foot"><button class="btn pri" id="dClose" type="button" data-focus>'
      + tx('Tamam') + '</button></div>', 'rules');
}
// Gerçek parayla satılacak ürünler. Mağaza sürümünde window.CINTEMANI_BILLING = { purchase(id) -> Promise<bool>, restore() -> Promise<[id]>, price(id) -> metin }
// tanımlanır; tanımlı değilse düğmeler "Yakında" kalır ve hiçbir ödeme alınmaz. Miktarlar başlangıç değeridir, fiyatı mağaza belirler.
const PRODUCTS = [
  { id: 'inci60', name: tx('İnci kesesi'), desc: tx('Akçe, erken seviye, ipucu, ek süre ve taş setleri için inci'), inci: 60 },
  { id: 'akce5000', name: tx('Akçe sandığı'), desc: tx('Üst seviyelerin giriş ücretleri için toplu akçe'), akce: 5000 },
  { id: 'reklamsiz', name: tx('Reklamsız oyun'), desc: tx('Tek seferlik: reklam bonuslarını izlemeden alırsın'), noAds: true, once: true },
  { id: 'istakalar', name: tx('Özel ıstakalar'), desc: tx('Neon, Hologram, Buz camı, Lav, Galaksi, Külçe altın: tek tek ya da paket'), racks: true, once: true },
  { id: 'koleksiyon', name: tx('Çini koleksiyonu'), desc: tx('Bütün usta işi setler, ıstakalar ve masa desenleri'), racks: true, sets: true, once: true },
  { id: 'kulup1', name: tx('Kulüp üyeliği · {0} ay', 1), desc: tx('Çevrimdışı kesen hesabına aktarılır, reklam bonuslarını izlemeden alırsın'), kulup: 1 },
  { id: 'kulup6', name: tx('Kulüp üyeliği · {0} ay', 6), desc: tx('Altı ay; aynı haklar'), kulup: 6 },
  { id: 'kulup12', name: tx('Kulüp üyeliği · {0} ay', 12), desc: tx('On iki ay; aynı haklar'), kulup: 12 }
];
function prodOwned(pr) {
  if (!pr.once) return false;
  if (pr.noAds) return !!progress.noAds;
  return Object.keys(RACKS).every(id => !RACKS[id].pay || progress.racks.indexOf(id) >= 0) && (!pr.sets || (Object.keys(SETS).every(id => progress.sets.indexOf(id) >= 0) && Object.keys(TABLES).every(id => TABLES[id].fx || progress.tables.indexOf(id) >= 0)));
}
function grantProduct(pr) {
  if (pr.kulup) { const from = Math.max(nowMs(), (progress.kulup && progress.kulup.until) || 0); progress.kulup = { until: from + pr.kulup * KULUP_MONTH * KULUP_DAY, id: window.CINTEMANI_BILLING ? pr.id : 'test' }; }
  if (pr.inci) progress.inci += pr.inci;
  if (pr.akce) progress.akce += pr.akce;
  if (pr.noAds) progress.noAds = true;
  if (pr.racks) Object.keys(RACKS).forEach(id => { if ((RACKS[id].pay || pr.sets) && progress.racks.indexOf(id) < 0) progress.racks.push(id); });
  if (pr.sets) { Object.keys(SETS).forEach(id => { if (progress.sets.indexOf(id) < 0) progress.sets.push(id); }); Object.keys(TABLES).forEach(id => { if (!TABLES[id].fx && progress.tables.indexOf(id) < 0) progress.tables.push(id); }); }
  saveProgress(); paintPurse();
  if (pr.kulup) cdTransfer();
}
// ====================== Gulbaha taşıma paketi 4, 6, 8, 9 ======================
// ---------- Maça özel görünüm ----------
// Öncelik: oyuncunun maç içindeki kendi seçimi > tek maçlık hediye > Kulüp masası > kayıtlı seçim.
const VIP_X = 1.5, VIP_LOOK = { set: ['zumrut', 'sedef', 'mermer'], zem: ['v_saray', 'v_obsidyen', 'v_zumrut'] };
const GIFT = { daily: 2, gap: 3, p: 0.3 }, OFFER = { skip: 3, daily: 2, gap: 4, p: 0.4 }, SURE = { first: 7, next: 3, gap: 30, after: 3 };
function lookOf(k) { return (G && G.look && G.mode === 'ai' && G.look[k]) || null; }
function lookEnd(k) { if (G && G.look && G.look[k]) { delete G.look[k]; if (G.gift && G.gift.kind === k) G.gift.own = 1; } }
function sureOn() { return !!(progress.sure && progress.sure.until > nowMs()); }
function sureDays() { return sureOn() ? Math.max(1, Math.ceil((progress.sure.until - nowMs()) / 864e5)) : 0; }
function setMine(id) { return progress.sets.indexOf(id) >= 0; }
function setOwn(id) { return setMine(id) || (!!SETS[id] && !!SETS[id].renk && sureOn()); }   // süreli hediye paketi: 12 renkli set süre boyunca kullanılır
function setNow() { const l = lookOf('set'), id = l && SETS[l] ? l : setOwn(progress.set) ? progress.set : 'iznik'; return SETS[id].hold || (SETS[id].resim && SETS[id].bicim !== geoNow()) ? 'iznik' : id; }   // resimli taş yalnız kendi biçiminde
const vipSel = () => !!settings.vip && isMember(), vipXs = () => String(VIP_X).replace('.', I18N.lang === 'tr' ? ',' : '.');
// ---------- Yeni koleksiyon ve açılış kampanyası (kullanıcı, 27 Kasım 2026: "yeni üretilenleri tavsiye olarak ver, hatta indirim olarak kampanya yap") ----------
// Sahte indirim yok: tek bir gerçek kampanya, sabit bitiş tarihi, gerçek fiyat üstü çizili. Bitince fiyatlar kendiliğinden eski hâline döner.
const KAMPANYA = { bitis: '2026-12-31', oran: 0.30, ad: tx('Yeni koleksiyon kampanyası') };
function kampanyaAktif() { return nowMs() <= Date.parse(KAMPANYA.bitis + 'T23:59:59+03:00'); }
function kampanyaGun() { return Math.max(0, Math.ceil((Date.parse(KAMPANYA.bitis + "T23:59:59+03:00") - nowMs()) / 86400000)); }
// "Yeni": görselli üretimle gelen her şey: resimli ve kristal taşlar, Yılbaşı, görselli ıstakalar, görselli zeminler, duygulu avatar
function yeniMi(kind, id) {
  if (kind === 'set') return !!(SETS[id] && SETS[id].resim && !SETS[id].hold);
  if (kind === 'rack') return !!(RACKS[id] && RACKS[id].img1 && !RACKS[id].pay);
  if (kind === 'zem') return !!(ZEM[id] && ZEM[id].img && !ZEM[id].vip);
  if (kind === 'av') return !!(AV[id] && AV[id].duygu);
  return false;
}
function fiyatOf(kind, id) {   // {p: ödenecek, o: liste fiyatı, ind: indirimli mi}
  const o = kind === 'set' ? SETS[id].price : kind === 'rack' ? RACKS[id].price : kind === 'zem' ? ZEM[id].price : kind === 'av' ? AV[id].price : 0;
  const ind = kampanyaAktif() && yeniMi(kind, id) && o > 0;
  return { o, p: ind ? Math.max(5, Math.round(o * (1 - KAMPANYA.oran) / 5) * 5) : o, ind };
}
function costHtml(kind, id) {   // Al düğmesinin içindeki fiyat; indirimde eski fiyat üstü çizili
  const f = fiyatOf(kind, id);
  return '<span class="cost">' + (f.ind ? '<s>' + f.o + '</s> ' : '') + '<i class="inci"></i> ' + f.p + '</span>';
}
const yeniRozet = (kind, id) => yeniMi(kind, id) ? '<em class="yeni">' + (kampanyaAktif() ? tx('%{0}', Math.round(KAMPANYA.oran * 100)) : tx('Yeni')) + '</em>' : '';
const itemName = (kind, id) => (kind === 'set' ? SETS[id] : kind === 'rack' ? RACKS[id] : kind === 'av' ? AV[id] : kind === 'masa' ? TABLES[id] : ZEM[id]).name;
const itemPrice = (kind, id) => (kind === 'set' ? SETS[id].price : kind === 'rack' ? (RACKS[id].pay ? 0 : RACKS[id].price) : kind === 'av' ? AV[id].price : kind === 'masa' ? TABLES[id].price : ZEM[id].price) || 0;
const itemOwned = (kind, id) => (kind === 'set' ? setMine(id) : kind === 'rack' ? progress.racks.indexOf(id) >= 0 : kind === 'av' ? avOwn(id) : kind === 'masa' ? progress.tables.indexOf(id) >= 0 : zemOwn(id));
const itemAkce = kind => kind === 'masa';   // masa akçeyle, ötekiler inciyle alınır
const masaPrev = id => '<span class="msw big" data-masa="' + id + '"' + (TABLES[id].scene ? ' style="background:' + esc(ZEM[TABLES[id].scene].bg) + '"' : '') + '></span>';
// Setin çarşı önizlemesi: biçim koleksiyonu kendi biçiminde (kare, altıgen, dikdörtgen) görünür.
function setPrev(id) {
  const b = (SETS[id] || {}).bicim;
  if (SETS[id] && SETS[id].vitrin) return '<img class="vtr" src="' + SETS[id].vitrin + '" alt="" loading="lazy" decoding="async">';   // resimli taş: ChatGPT vitrin görseli
  if (b === 'kare') return '<svg viewBox="-4 -4 108 116" aria-hidden="true">' + tileMarkup(SQ_P, [1, 3, 2, 0], '', true, false, id) + '</svg>';
  if (b === 'alti' || b === 'tugla') { const tg = b === 'tugla', P = tg ? TG_P : HX_P, Wd = tg ? 2 * TG_W : HX_W, Hd = tg ? TG_H : 2 * HX_R; return '<svg viewBox="-4 -4 ' + (Wd + 8).toFixed(1) + ' ' + (Hd + 16).toFixed(1) + '" aria-hidden="true">' + tileMarkup(P, [0, 1, 2, 0, 1, 2], '', true, false, id) + '</svg>'; }
  return handSvg(TILE_ID['1,3,4'], true, true, id);
}
function tasDoku() {   // görsel doku tanımlı setlerde vektör deseni görselle değiştirir
  const defs = document.querySelector('#svg defs'); if (!defs) return;
  const cur = setNow();
  Object.keys(SETS).forEach(id => { if (SETS[id].resim && id !== cur) ['', '-d'].forEach(x => { const o = document.getElementById('fx-' + SETS[id].fx + x); if (o) o.remove(); }); });   // eski resimli desenler bellekte kalmasın
  Object.keys(SETS).forEach(id => { const st = SETS[id]; if (!st.img || !st.fx || (st.resim && id !== cur)) return; ['', '-d'].forEach(x => { const old = document.getElementById('fx-' + st.fx + x); if (old) old.remove(); });
    defs.insertAdjacentHTML('beforeend', '<pattern id="fx-' + st.fx + '" patternContentUnits="objectBoundingBox" width="1" height="1"><image href="' + st.img + '" width="1" height="1" preserveAspectRatio="xMidYMid slice"/></pattern>'
      + (st.bicim === 'tri' ? '<pattern id="fx-' + st.fx + '-d" patternContentUnits="objectBoundingBox" width="1" height="1"><image href="' + st.img + '" width="1" height="1" preserveAspectRatio="xMidYMid slice" transform="translate(0 1) scale(1 -1)"/></pattern>' : '')); });
}
const rkPrevSt = id => RACKS[id] && RACKS[id].img1 ? ' style="background:url(' + RACKS[id].img1.src + ') center/contain no-repeat;border:0;box-shadow:none"' : '';
const itemPrev = (kind, id) => (kind === 'masa' ? masaPrev(id) : kind === 'set' ? setPrev(id) : kind === 'rack' ? '<span class="rkprev" data-rack="' + id + '"' + rkPrevSt(id) + '>' + handSvg(TILE_ID['1,3,4'], true, true) + '</span>' : kind === 'av' ? avImg(id, 'avi big') : zemPrev(id));
// ---------- Avatarlar (kullanıcı, 21-22 Kasım 2026: "yeni avatarlar ürettirelim bize özel"; 48'lik Kültür ve Teknoloji paketi) ----------
// Görseller www/img/av/<kimlik>.webp (256 piksel, yuvarlak kırpılmış). Tek dosyalı sürümde window.TINTEMA_AV içinde gömülü gelir.
// Basamaklar: bedava 4, İznik ustaları 8 ve Dünya ustaları 14 (AV_PRICE.std), Lüks 12 ve Teknoloji 8 (AV_PRICE.lux), Ödül 2 (satılmaz, başarıyla açılır).
// hold: çarşıya konmadan önce karar bekleyen görsel (listelenmez, rakibe verilmez).
const AV_PRICE = { std: 15, lux: 40 }, AV_DEF = 'tn_ucgen';
const AV_GRP = [['free', tx('Bedava')], ['duygu', tx('Duygulu avatarlar')], ['iznik', tx('İznik ustaları')], ['dunya', tx('Dünya ustaları')], ['lux', tx('Lüks')], ['tek', tx('Teknoloji')], ['odul', tx('Ödül')]];
const AV = {};
[['free', 'tn_ucgen', tx('Üçgen')], ['free', 'tn_cirak', tx('Çırak')], ['free', 'tn_cayci', tx('Çaycı')], ['free', 'tn_kedi', tx('Çarşı kedisi')],
  ['iznik', 'tn_ciniustasi', tx('Çini ustası')], ['iznik', 'tn_bakirci', tx('Bakırcı')], ['iznik', 'tn_hattat', tx('Hattat')], ['iznik', 'tn_dokumaci', tx('Dokumacı')],
  ['iznik', 'tn_sedefkar', tx('Sedefkâr')], ['iznik', 'tn_sahaf', tx('Sahaf')], ['iznik', 'tn_camci', tx('Camcı')], ['iznik', 'tn_dede', tx('Kahvehane dedesi')],
  ['lux', 'tn_basusta', tx('Başusta')], ['lux', 'tn_nakkas', tx('Saray nakkaşı')], ['lux', 'tn_pars', tx('Pars')], ['lux', 'tn_kaplan', tx('Kaplan')],
  ['lux', 'tn_incidalgici', tx('İnci dalgıcı')], ['lux', 'tn_sarraf', tx('Sarraf')], ['lux', 'tn_muneccim', tx('Müneccim')], ['lux', 'tn_mimar', tx('Mimar')],
  ['lux', 'tn_porselen', tx('Porselen android')], ['lux', 'tn_simurg', tx('Simurg')], ['lux', 'tn_seyyah', tx('Seyyah')], ['lux', 'tn_sultan', tx('Sultan')],
  ['odul', 'tn_sampiyon', tx('Şampiyon')], ['odul', 'tn_usta_nisan', tx('Usta nişanı')],
  ['dunya', 'tn_gana_bronz', tx('Bronz ustası')], ['dunya', 'tn_and_dokumaci', tx('And dokumacısı')], ['dunya', 'tn_kuzey_cam', tx('Cam tasarımcısı')], ['dunya', 'tn_hind_geometri', tx('Süsleme ustası')],
  ['dunya', 'tn_kuresel_yonbul', tx('Yön bulucu'), 1], ['dunya', 'tn_afrika_bilge', tx('Boncuk ustası')], ['dunya', 'tn_ipekyolu_sanatci', tx('İpek Yolu sanatçısı')], ['dunya', 'tn_nil_mucevher', tx('Nil kuyumcusu')],
  ['dunya', 'tn_japon_seramik', tx('Seramik sanatçısı')], ['dunya', 'tn_kutup_gezgin', tx('Kutup gezgini')], ['dunya', 'tn_afrika_dijital', tx('Metal tasarımcısı')], ['dunya', 'tn_meksika_muzisyen', tx('Müzisyen')],
  ['dunya', 'tn_kuzey_isik', tx('Kuzey ışığı')], ['dunya', 'tn_okyanusya_cicek', tx('Çiçek tasarımcısı')],
  ['tek', 'tn_neon_dj', tx('Neon DJ')], ['tek', 'tn_ar_tasarimci', tx('AR tasarımcısı')], ['tek', 'tn_porselen_robot', tx('Porselen robot')], ['tek', 'tn_kuantum_bilge', tx('Kuantum bilgini')],
  ['tek', 'tn_uzay_gezgin', tx('Uzay gezgini')], ['tek', 'tn_eko_tasarimci', tx('Eko tasarımcı')], ['tek', 'tn_dijital_mimar', tx('Dijital mimar')], ['tek', 'tn_robotik_usta', tx('Robot ustası')]
].forEach(a => { AV[a[1]] = { grp: a[0], name: a[2], hold: !!a[3], price: a[0] === 'free' || a[0] === 'odul' ? 0 : a[0] === 'lux' || a[0] === 'tek' ? AV_PRICE.lux : AV_PRICE.std }; });
// Duygulu avatarlar (kullanıcı, 25-26 Kasım 2026): yüz oyunun gidişine göre değişir. Görseller img/av2/av_<kod>_<duygu>.webp.
// sakin: varsayılan · dusunceli: sırası gelince · mutlu: iyi hamle (12+) · saskin: rakip büyük puan aldı (15+) · sevinc: kazandı · uzgun: kaybetti
const DUYGULAR = ['sakin', 'mutlu', 'sevinc', 'dusunceli', 'saskin', 'uzgun'];
[['dg_k1', 'k1', tx('İznik eşarplı genç kadın')]].forEach(a => { AV[a[0]] = { grp: 'duygu', name: a[2], kod: a[1], duygu: true, price: AV_PRICE.lux }; });
// Ödül avatarları: satılmaz; koşul sağlanınca kendiliğinden açılır (kayıtta ayrı alan yok, her seferinde hesaplanır)
const AV_ODUL = { tn_usta_nisan: { ok: () => rankOf(progress.xp) >= 3, how: () => tx('Rütben {0} olunca açılır.', RANKS[3].name) }, tn_sampiyon: { ok: () => progress.kmax >= MAX_STAGE, how: () => tx('Son seviye açılınca açılır.') } };
const avSrc = (id, d) => {
  const a = AV[id];
  if (a && a.duygu) { const n = 'av_' + a.kod + '_' + (DUYGULAR.indexOf(d) >= 0 ? d : 'sakin'); return (window.TINTEMA_AV2 && window.TINTEMA_AV2[n]) || 'img/av2/' + n + '.webp'; }
  return (window.TINTEMA_AV && window.TINTEMA_AV[id]) || 'img/av/' + id + '.webp';
};
// Oyundaki duygu: geçici duygu (hamleye tepki) süresi dolunca duruma göre temel duyguya döner
function duyguOf(k) {
  if (!G) return 'sakin';
  if (G.dgT && G.dgT[k] > Date.now()) return G.dgD[k];
  if (G.phase === 'gameOver' && G.summary) return G.summary.champion == null ? 'sakin' : G.summary.champion === k ? 'sevinc' : 'uzgun';
  if (G.phase === 'play' && (G.teams ? G.turn % 2 : G.turn) === k) return 'dusunceli';
  return 'sakin';
}
function duyguVer(k, d, ms) { if (!G || G.bulmaca) return; G.dgT = G.dgT || [0, 0]; G.dgD = G.dgD || ['sakin', 'sakin']; G.dgT[k] = Date.now() + ms; G.dgD[k] = d; avChips(); setTimeout(() => { if (G) avChips(); }, ms + 30); }
function duyguHamle(p, total) {   // p: hamleyi yapan koltuk
  if (!G || G.bulmaca || G.mode !== 'ai' && G.mode !== 'local') return;
  const k = G.teams ? p % 2 : p;
  if (total >= 12) duyguVer(k, 'mutlu', 2400);
  if (total >= 15) duyguVer(1 - k, 'saskin', 2400);
}
const avImg = (id, cls) => '<img class="' + (cls || 'avi') + '" src="' + avSrc(id) + '" alt="" width="64" height="64" loading="lazy" decoding="async">';
function avOwn(id) { const a = AV[id]; if (!a || a.hold) return false; return a.grp === 'free' || !!CFG.HEPSI_ACIK || (a.grp === 'odul' ? AV_ODUL[id].ok() : (progress.avs || []).indexOf(id) >= 0); }
function avNow() { const l = lookOf('av'); return l && AV[l] && !AV[l].hold ? l : avOwn(progress.av) ? progress.av : AV_DEF; }
function avRival() { const me = avNow(), pool = Object.keys(AV).filter(id => !AV[id].hold && AV[id].grp !== 'odul' && id !== me); return pool[Math.floor(Math.random() * pool.length)]; }
function avChips() {   // puan kutularında oyuncunun ve rakibin avatarı; oyuncununkine dokununca çarşının Avatar sekmesi açılır
  [0, 1].forEach(k => {
    const chip = $('#chip' + k); let e = chip.querySelector('.cav');
    if (!e) {
      e = document.createElement(k ? 'span' : 'button'); e.className = 'cav'; e.innerHTML = '<img alt="" width="28" height="28" decoding="async">';
      if (!k) { e.type = 'button'; e.id = 'bAv'; e.setAttribute('aria-label', tx('Avatarını değiştir')); e.addEventListener('click', () => { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'avatar'; showShopDlg(); }); }
      chip.insertBefore(e, chip.firstChild); chip.classList.add('hasav');
    }
    const id = k ? (G.av && AV[G.av] && !AV[G.av].hold ? G.av : 'tn_dede') : avNow();
    const src = avSrc(id, duyguOf(k)); if (e.dataset.src !== src) { e.dataset.av = id; e.dataset.src = src; e.firstChild.src = src; }
    e.classList.toggle('dgv', !!(AV[id] && AV[id].duygu));
    e.classList.toggle('vipf', !k && isMember());   // Kulüp üyesinin avatarında altın çerçeve
  });
}
const avSec = () => {
  const cur = avNow();
  return '<div class="fld"><span>' + tx('Avatarlar') + '</span>' + AV_GRP.map(g => {
    const ids = Object.keys(AV).filter(id => AV[id].grp === g[0] && !AV[id].hold); if (!ids.length) return '';
    return '<p class="avh">' + g[1] + (g[0] === 'duygu' ? ' <small class="avnot">' + tx('yüzü oyunun gidişine göre değişir') + '</small>' : '') + (g[0] === 'odul' ? ' · ' + tx('satılmaz') : ids[0] && AV[ids[0]].price ? ' · <i class="inci"></i> ' + AV[ids[0]].price : '') + '</p><div class="avgrid">' + ids.map(id => {
      const a = AV[id], own = avOwn(id), on = cur === id;
      return '<div class="avit' + (on ? ' on' : '') + (own ? '' : ' lock') + '">' + avImg(id) + '<b>' + a.name + '</b>'
          + (on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>' : own ? '<button class="btn sm" type="button" data-avuse="' + id + '">' + tx('Kullan') + '</button>'
          : a.grp === 'odul' ? '<small>' + AV_ODUL[id].how() + '</small>' : '<button class="btn sm" type="button" data-avbuy="' + id + '">' + tx('Al') + costHtml('av', id) + '</button>') + yeniRozet('av', id) + '</div>';
    }).join('') + '</div>';
  }).join('') + '</div>';
};
function avClick(b) {
  if (b.dataset.avuse) { if (avOwn(b.dataset.avuse)) { progress.av = b.dataset.avuse; lookEnd('av'); saveProgress(); renderHud(); } showShopDlg(); return true; }
  if (b.dataset.avbuy) {
    const id = b.dataset.avbuy, a = AV[id]; if (!a || a.hold || !a.price || avOwn(id)) return true;
    if (spendInci(fiyatOf('av', id).p)) { progress.avs = (progress.avs || []).concat([id]); progress.av = id; lookEnd('av'); saveProgress(); renderHud(); sfx('take'); track('al_avatar', { id }); ui.shopMsg = ''; }
    else ui.shopMsg = tx('Bunun için {0} inci gerekiyor, sende {1} var.', a.price, progress.inci);
    showShopDlg(); return true;
  }
  return false;
}
// ---------- Günün tanıtımı (kullanıcı, 22 Kasım 2026: "her gün 1 oyun için ücretsiz verelim, tanıtım gibi; satın almak ister misiniz diye soralım") ----------
// Günde bir kez, günün ilk maçında: oyuncunun sahip olmadığı canlı 3B bir masa ya da arka zemin o maç boyunca bedava. Gün tohumludur (herkese aynı gün aynı öğe değil:
// oyuncunun sahip olmadıklarından seçilir). Teklif kabul edilmese de o günün hakkı kullanılmış sayılır. Maç sonunda "satın almak ister misin?" kartı çıkar.
function tanitimHavuz() {
  const m = Object.keys(TABLES).filter(id => TABLES[id].price > 0 && progress.tables.indexOf(id) < 0).map(id => ['masa', id]);
  const z = Object.keys(ZEM).filter(id => !ZEM[id].vip && ZEM[id].price > 0 && ZEM[id].fx && !zemOwn(id)).map(id => ['zem', id]);
  return { m, z };
}
function tanitimOffer() {
  if (CFG.NO_GIFT || !G || G.mode !== 'ai' || G.bulmaca || !ov.hidden || G.tanAsked) return false;
  G.tanAsked = 1;
  const d = today(); if (progress.tan && progress.tan.d === d) return false;
  const H = tanitimHavuz(), r = rndOf(seedOf('tintema-tanitim-' + d + '-' + (progress.games || 0))), first = r() < 0.5 ? H.m : H.z, list = first.length ? first : H.m.length ? H.m : H.z;
  if (!list.length) return false;
  const pick = list[Math.floor(r() * list.length)], kind = pick[0], id = pick[1], pr = itemPrice(kind, id);
  progress.tan = { d, kind, id }; saveProgress(); ui.giftWait = true; sfx('motif'); track('tanitim_sun', { id });
  openDlg('<p class="gifttag">' + tx('Günün tanıtımı') + '</p><h2 id="dlgT">' + itemName(kind, id) + '</h2><div class="tanprev">' + itemPrev(kind, id) + '</div><p>'
      + (kind === 'masa' ? tx('Bu canlı 3B masa bu oyun boyunca bedava senin. Beğenirsen oyun sonunda satın alabilirsin.') : tx('Bu canlı 3B arka zemin bu oyun boyunca bedava senin. Beğenirsen oyun sonunda satın alabilirsin.'))
      + '</p><p class="note">' + tx('Fiyatı: {0}. Her gün bir tanıtım.', fmt(pr) + ' ' + (itemAkce(kind) ? tx('akçe') : tx('inci'))) + '</p><div class="foot"><button class="btn" id="dTanNo" type="button">' + tx('Şimdi değil') + '</button><button class="btn pri" id="dTanYes" type="button" data-focus>' + tx('Bu oyunda dene') + '</button></div>', 'gift');
  return true;
}
// ---------- Tek maçlık hediye denemesi: seviyeli maçın başında tek türden üç seçenek; seçilen o maç boyunca bedava ----------
// İlk seviyeli maçta mutlaka; sonra günde en çok 2, en az 3 maç arayla, yüzde 30 olasılıkla. Türler sırayla döner.
const GIFT_T = { set: tx('Bu maç için bir taş seti seç'), rack: tx('Bu maç için bir ıstaka seç'), zem: tx('Bu maç için bir arka zemin seç'), av: tx('Bu maç için bir avatar seç') };
function giftPool(kind) {
  if (kind === 'set') return Object.keys(SETS).filter(id => (SETS[id].premium || SETS[id].renk) && !setOwn(id));
  if (kind === 'rack') return Object.keys(RACKS).filter(id => (RACKS[id].pay || RACKS[id].price > 0) && progress.racks.indexOf(id) < 0 && !(progress.rent && progress.rent.id === id));
  if (kind === 'av') return Object.keys(AV).filter(id => (AV[id].grp === 'lux' || AV[id].grp === 'tek') && !AV[id].hold && !avOwn(id));
  return Object.keys(ZEM).filter(id => !ZEM[id].vip && ZEM[id].price > 0 && !zemOwn(id));
}
function giftOffer() {
  if (CFG.NO_GIFT || !G || G.mode !== 'ai' || !G.kat || G.giftAsked || !ov.hidden) return false;   // açık bir pencerenin (tur, onay) üstüne açılmaz
  G.giftAsked = 1;
  const h = progress.hd = progress.hd || { n: 0, last: -99, day: '', dn: 0, k: {} }, games = progress.games || 0; h.k = h.k || {};
  if (h.day !== today()) { h.day = today(); h.dn = 0; }
  if (h.n && (h.dn >= GIFT.daily || games - h.last < GIFT.gap || Math.random() > GIFT.p)) return false;
  const kinds = ['set', 'rack', 'zem', 'av'].filter(k => giftPool(k).length >= 2); if (!kinds.length) return false;
  kinds.sort((a, b) => (h.k[a] == null ? -1 : h.k[a]) - (h.k[b] == null ? -1 : h.k[b]));   // en uzun zamandır verilmeyen tür öne
  const kind = kinds[0], pool = giftPool(kind).sort(() => Math.random() - 0.5).slice(0, 3);
  h.n++; h.dn++; h.last = games; h.k[kind] = h.n; saveProgress();
  ui.giftWait = true; sfx('motif'); track('hediye_sun', { tur: kind });
  openDlg('<p class="gifttag">' + tx('Hediye') + '</p><h2 id="dlgT">' + GIFT_T[kind] + '</h2><p>'
      + tx('Seçtiğin, bu maç boyunca bedava senin. Maç bitince kendi seçimine dönersin.') + '</p><div class="tgrid">'
      + pool.map(id => '<div class="it"' + (kind === 'set' ? ' data-set="' + id + '"' : '') + '>' + itemPrev(kind, id) + '<b>' + itemName(kind, id) + '</b><button class="btn sm pri" type="button" data-giftpick="' + kind + ':' + id + '">' + tx('Seç') + '</button></div>').join('')
      + '</div><div class="foot"><button class="btn" id="dGiftNo" type="button" data-focus>' + tx('Şimdi değil') + '</button></div>', 'gift');
  return true;
}
// ---------- Teklif kartı: maç sonunda tek öneri. Hediye denendiyse o ("Beğendin mi?"); yoksa ilk 3 maçtan sonra, günde en çok 2, en az 4 maç arayla, yüzde 40 ----------
// Gerçek fiyat yazar; indirim, geri sayım, "son şans" yok.
function offerPick() {
  if (G.offer !== undefined) return G.offer;
  G.offer = null;
  if (G.gift && G.gift.tan && G.mode === 'ai') { if (!itemOwned(G.gift.kind, G.gift.id)) G.offer = { kind: G.gift.kind, id: G.gift.id, gift: 1, tan: 1 }; return G.offer; }   // tanıtım alıştırmada da sorulur
  if (!G.kat || G.mode !== 'ai' || CFG.NO_GIFT) return null;
  if (G.gift) { if (!G.gift.own && !itemOwned(G.gift.kind, G.gift.id)) G.offer = { kind: G.gift.kind, id: G.gift.id, gift: 1, tan: G.gift.tan }; return G.offer; }
  const o = progress.tk = progress.tk || { day: '', dn: 0, last: -99 }, games = progress.games || 0;
  if (o.day !== today()) { o.day = today(); o.dn = 0; }
  if (games <= OFFER.skip || o.dn >= OFFER.daily || games - o.last < OFFER.gap || Math.random() > OFFER.p) return null;
  const pool = []; ['set', 'zem', 'rack', 'av'].forEach(k => giftPool(k).forEach(id => { if (itemPrice(k, id)) pool.push({ kind: k, id }); }));
  if (!pool.length) return null;
  o.dn++; o.last = games; saveProgress();
  G.offer = pool[Math.floor(Math.random() * pool.length)]; return G.offer;
}
function offerHTML() {
  const o = offerPick(); if (!o) return '';
  if (itemOwned(o.kind, o.id)) return o.bought ? '<p class="gain">' + tx('{0} artık senin.', itemName(o.kind, o.id)) + '</p>' : '';
  const pr = itemPrice(o.kind, o.id);
  return '<div class="offer"' + (o.kind === 'set' ? ' data-set="' + o.id + '"' : '') + '>' + itemPrev(o.kind, o.id) + '<div class="tx"><b>' + (o.gift ? tx('Beğendin mi?') : tx('Çarşıdan bir öneri')) + '</b><small>'
      + (o.gift ? (o.tan ? tx('Günün tanıtımı: {0}. Satın almak ister misin? Alırsan hep senin olur.', itemName(o.kind, o.id)) : tx('Bu maçta denediğin: {0}. Alırsan hep senin olur.', itemName(o.kind, o.id))) : itemName(o.kind, o.id)) + '</small></div><button class="btn sm" id="dOffer" type="button">'
      + (pr ? tx('Al') + '<span class="cost"><i class="' + (itemAkce(o.kind) ? 'akce' : 'inci') + '"></i> ' + fmt(pr) + '</span>' : tx('Çarşıda gör')) + '</button></div>';
}
// ---------- Süreli hediye paketi: 12 renkli seramik set. İlk hediye 7 gün; sonrakiler en az 30 gün arayla 3 gün ----------
// Sonuç ekranında bir kez sorulur. Süre bitince setler geri alınır, seçiliyse İznik'e dönülür; ödeme kendiliğinden alınmaz.
function sureAsk() {
  if (G.sureAsk !== undefined) return G.sureAsk;
  G.sureAsk = 0;
  const q = progress.sure || {};
  if (CFG.NO_GIFT || q.no || sureOn() || !G.kat || G.mode !== 'ai' || (progress.games || 0) < SURE.after) return 0;
  if (Object.keys(SETS).every(id => !SETS[id].renk || setMine(id))) return 0;
  if (q.until && nowMs() - q.until < SURE.gap * 864e5) return 0;
  G.sureAsk = q.until ? SURE.next : SURE.first; return G.sureAsk;
}
function sureHTML() {
  const n = sureAsk(); if (!n) return '';
  if (G.sureDone === 1) return '<p class="gain">' + tx('Hediye açıldı: 12 renkli seramik set {0} gün senin. Çarşıda Taşlar sekmesinden seçebilirsin.', n) + '</p>';
  if (G.sureDone) return '';
  return '<div class="offer"><div class="tx"><b>' + tx('Sana hediye: 12 renkli seramik set, {0} gün', n) + '</b><small>'
      + tx('Kabul edersen bu süre boyunca hepsi senin. Süre bitince geri alınır; ödeme kendiliğinden alınmaz.') + '</small></div><button class="btn sm pri" id="dSureYes" type="button">'
      + tx('Hediyeyi aç') + '</button><button class="lnk" id="dSureNo" type="button">' + tx('İstemiyorum') + '</button></div>';
}
const sureNote = () => (sureOn() ? '<p class="note">' + tx('Hediye paket: bu 12 set {0} gün daha senin (bitiş {1}). Beğendiğini inciyle alırsan kalıcı olur.', sureDays(), new Date(progress.sure.until).toLocaleDateString(I18N.locale))
    + ' <button class="lnk" id="dSureEnd" type="button">' + tx('İptal et') + '</button></p>' : '');
// ---------- Anlatıcı (Gulbaha taşıma paketi 6): oyunun önemli anlarını cihazın konuşma motoruyla söyler ----------
// Sözler şimdilik Türkçe ve İngilizce; öteki dillerde İngilizce konuşur. Yeni dil eklenince VOICE_LANG'e de yazılır.
const VOICE_LANG = { tr: 'tr-TR', en: 'en-US' }, ANL_PRICE = 20;
const ANL = {
  std: { name: tx('Standart'), desc: tx('Sade ve kısa'), price: 0, rate: 1, pitch: 1 },
  usta: { name: tx('Usta'), desc: tx('Ağırbaşlı, kalın sesli'), price: ANL_PRICE, rate: 0.9, pitch: 0.7, tail: [tx('Böyle devam.'), tx('Eline sağlık.')] },
  neseli: { name: tx('Neşeli'), desc: tx('Hızlı ve coşkulu'), price: ANL_PRICE, rate: 1.12, pitch: 1.35, tail: [tx('Harika!'), tx('Bayıldım!')] },
  sakin: { name: tx('Sakin'), desc: tx('Yavaş ve yumuşak'), price: ANL_PRICE, rate: 0.84, pitch: 1.05, tail: [tx('Acele yok.'), tx('Güzel gidiyor.')] }
};
const SOZ = {
  basla: [tx('Taşlar dağıtıldı. Kolay gelsin.'), tx('Yeni oyun başlıyor. Bol şans.'), tx('Masa hazır. İyi oyunlar.')],
  top: [tx('Masadaki en iyi hamle buydu.'), tx('Daha iyisi yoktu.'), tx('Usta işi bir hamle.')],
  iyi: [tx('Güçlü bir hamle.'), tx('İyi gördün bunu.'), tx('Sağlam oynadın.')],
  motif: [tx('Çintemani açtın.'), tx('Üç benek tamam.'), tx('Güzel bir çintemani.')],
  rakip: [tx('Rakip güçlü oynadı.'), tx('Rakipten iyi bir hamle.'), tx('Dikkat, rakip puan topluyor.')],
  sure: [tx('Süre doldu.'), tx('Zaman bitti, sıra geçti.')],
  sinir: [tx('Çekiş sınırına geldin.'), tx('Bu turda daha fazla taş çekilmez.')],
  elk: [tx('Bu eli sen aldın.'), tx('El senin.')],
  elr: [tx('Bu el rakibin.'), tx('Bu eli rakip aldı.')],
  mack: [tx('Oyunu kazandın. Tebrikler.'), tx('Galibiyet senin.')],
  macr: [tx('Bu oyun rakibin.'), tx('Bu sefer olmadı.')],
  ber: [tx('Oyun berabere bitti.')],
  ornek: [tx('Anlatıcı açık. Önemli anları sesli söyleyeceğim.')]
};
const SOZ_COOL = { top: 9000, iyi: 12000, motif: 6000, rakip: 15000 }, SOZ_FORCE = { basla: 1, elk: 1, elr: 1, mack: 1, macr: 1, ber: 1, ornek: 1, sure: 1, sinir: 1 };
let sozAt = 0; const sozLast = {}, sozEv = {};
const voiceOk = () => !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
const anlOwn = id => !!ANL[id] && (ANL[id].price === 0 || (progress.anls || []).indexOf(id) >= 0);
const anlNow = () => (anlOwn(progress.anl) ? progress.anl : 'std');
function speak(t, n) { ui.lastSay = t; if (!voiceOk()) return; try { const u = new SpeechSynthesisUtterance(t); u.lang = VOICE_LANG[I18N.lang] || 'en-US'; u.rate = n.rate; u.pitch = n.pitch; u.volume = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (err) {} }
function voiceStop() { try { if (voiceOk()) speechSynthesis.cancel(); } catch (err) {} }
function say(ev, tailOk, who) {
  const a = SOZ[ev]; if (!a || (!settings.voice && !who)) return '';
  const now = Date.now(); if (!who && !SOZ_FORCE[ev] && (now - sozAt < 2500 || now - (sozEv[ev] || 0) < (SOZ_COOL[ev] || 8000))) return '';
  let i = Math.floor(Math.random() * a.length); if (a.length > 1 && i === sozLast[ev]) i = (i + 1) % a.length;   // aynı söz üst üste gelmez
  sozLast[ev] = i; sozEv[ev] = sozAt = now;
  const n = ANL[who || anlNow()], t = a[i] + (tailOk && n.tail && Math.random() < 0.4 ? ' ' + n.tail[Math.floor(Math.random() * n.tail.length)] : '');
  speak(t, n); return t;
}
const anlSec = () => {
  const sup = voiceOk();
  return '<div class="fld"><span>' + tx('Anlatıcı') + '</span><div class="shop"><div class="it"><div class="tx"><b>' + tx('Sesli anlatım') + '</b><small>'
      + (sup ? tx('Önemli anları sesli söyler: iyi hamle, çintemani, süre, el ve oyun sonu.') : tx('Bu cihaz sesli anlatımı desteklemiyor.')) + '</small></div><button class="btn sm" id="dVoice" type="button"' + (sup ? '' : ' disabled') + '>' + (settings.voice ? tx('Kapat') : tx('Aç')) + '</button></div>'
      + Object.keys(ANL).map(id => {
        const a = ANL[id], own = anlOwn(id), on = anlNow() === id;
        return '<div class="it"><div class="tx"><b>' + a.name + '</b><small>' + a.desc + '</small></div><button class="btn sm" type="button" data-anld="' + id + '"' + (sup ? '' : ' disabled') + '>' + tx('Dinle') + '</button>'
            + (on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>' : own ? '<button class="btn sm" type="button" data-anl="' + id + '">' + tx('Kullan') + '</button>'
            : '<button class="btn sm" type="button" data-anl="' + id + '">' + tx('Al') + '<span class="cost"><i class="inci"></i> ' + a.price + '</span></button>') + '</div>';
      }).join('') + '</div></div>';
};
// ---------- Kendi masanı yap (Gulbaha taşıma paketi 9): masa rengini ve masaya yazılacak yazıyı oyuncu seçer ----------
// Her kayıt 1 tasarım hakkı harcar (yeni masa da, kayıtlı birindeki değişiklik de). Kaydedilen masa oyuncunun kalır; aralarında geçiş ücretsiz.
const OZ = { max: 30, len: 12, inci: 120, packs: [3, 10] };
const OZ_YUZ = [['#1f6b4f', tx('Zümrüt')], ['#7a1f2b', tx('Bordo')], ['#1d3f7a', tx('Lacivert')], ['#4a3222', tx('Ceviz')], ['#5b3a8a', tx('Mor')], ['#0f6b73', tx('Firuze')],
  ['#8a6a1c', tx('Hardal')], ['#2b2f36', tx('Füme')], ['#141c3a', tx('Gece mavisi')], ['#e9dcc3', tx('Fildişi')], ['#b9797d', tx('Gül kurusu')], ['#6f7f45', tx('Zeytin')]];
const OZ_YAZI = [['#e3c47e', tx('Altın')], ['#f6e7c1', tx('Fildişi')], ['#ffffff', tx('Beyaz')], ['#c9d1dc', tx('Gümüş')], ['#1b1410', tx('Siyah')]];
const ozHex = (h, arr) => (arr.some(c => c[0] === h) ? h : arr[0][0]);
function ozClean(t) { return Array.from(String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim()).slice(0, OZ.len).join(''); }
function ozRec() { const z = progress.oz = progress.oz || {}; if (!Array.isArray(z.list)) z.list = []; if (typeof z.hak !== 'number' || !(z.hak >= 0)) z.hak = 0; if (typeof z.seq !== 'number') z.seq = 0; return z; }
function ozNow() { const z = progress.oz; return (z && z.on && Array.isArray(z.list) && z.list.find(d => d && d.id === z.on)) || null; }
function ozTone(hex, k) { const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(c => f(c).toString(16).padStart(2, '0')).join(''); }
const ozBg = d => { const y = ozHex(d.yuz, OZ_YUZ); return 'background:radial-gradient(120% 85% at 42% 30%,' + ozTone(y, 0.22) + ',' + y + ' 58%,' + ozTone(y, -0.25) + ')'; };
function masaFx() {
  const id = masaNow(), t = TABLES[id] || {}, sc = !ozNow() && t.scene && ZEM[t.scene], on = !!(t.fx && !ozNow() && !progress.ambOff && !calm()); let m = document.getElementById('masaFx');
  boardEl.classList.toggle('scn', !!sc); if (sc) boardEl.style.setProperty('--scn-bg', sc.bg); else boardEl.style.removeProperty('--scn-bg');
  let li = document.getElementById('masaIsik'); if (!li) { li = document.createElement('div'); li.id = 'masaIsik'; li.setAttribute('aria-hidden', 'true'); boardEl.insertBefore(li, boardEl.firstChild); }
  li.classList.toggle('durgun', !(TABLES[id] || {}).price || !!progress.ambOff || calm());   // 3B ışık her masada; ücretli masada gezinir, bedava masada durur
  if (!on) { if (m) m.remove(); return; }
  if (!m) { m = document.createElement('div'); m.id = 'masaFx'; m.setAttribute('aria-hidden', 'true'); boardEl.insertBefore(m, boardEl.firstChild); }
  if (m.dataset.k !== id) { m.dataset.k = id; m.className = 'mfx ' + (sc ? 'sahne' : id); m.innerHTML = sc ? zemFxHTML(sc.fx) : '<i></i><i></i>'; }
}
function applyOz() {
  masaFx();
  const d = ozNow(), st = boardEl.style; let t = document.getElementById('ozYazi');
  if (!d) { ['--table', '--table-hi', '--table-lo', '--grid'].forEach(k => st.removeProperty(k)); if (t) t.remove(); return; }
  const y = ozHex(d.yuz, OZ_YUZ), dark = (kLum(y) || 0) < 0.25;
  st.setProperty('--table', y); st.setProperty('--table-hi', ozTone(y, 0.22)); st.setProperty('--table-lo', ozTone(y, -0.25)); st.setProperty('--grid', dark ? 'rgba(255,255,255,.17)' : 'rgba(20,14,8,.17)');
  if (!t) { t = document.createElement('div'); t.id = 'ozYazi'; t.className = 'oztxt'; t.setAttribute('aria-hidden', 'true'); boardEl.insertBefore(t, boardEl.firstChild); }
  t.textContent = ozClean(d.yazi); t.style.color = ozHex(d.renk, OZ_YAZI);
}
const ozSec = () => {
  const z = ozRec();
  return '<div class="fld"><span>' + tx('✎ Kendi masanı yap') + '</span><div class="shop"><div class="it"><div class="tx"><b>' + tx('Tasarım hakkın: {0}', z.hak) + '</b><small>'
      + tx('Masa rengini ve masaya yazılacak en çok {0} harflik yazıyı sen seç. Her kayıt 1 hak harcar; kaydettiğin masa senin kalır.', OZ.len) + '</small></div><button class="btn sm" id="dOzNew" type="button">' + tx('Tasarla') + '</button></div><div class="it"><div class="tx"><b>'
      + tx('1 hak') + '</b></div><button class="btn sm" id="dOzBuy" type="button">' + tx('Al') + '<span class="cost"><i class="inci"></i> ' + OZ.inci + '</span></button></div>'
      + OZ.packs.map(n => '<div class="it"><div class="tx"><b>' + tx('{0} hak', n) + '</b><small>' + tx('Ödemeyle · yakında') + '</small></div>' + (TRIAL_OK ? '<button class="btn sm" type="button" data-ozt="' + n + '">' + tx('Dene (test)') + '</button>' : '<button class="btn sm" type="button" disabled>' + tx('Yakında') + '</button>') + '</div>').join('')
      + z.list.map(d => '<div class="it"><span class="msw" style="' + ozBg(d) + '"></span><div class="tx"><b>' + (d.yazi ? '✎ ' + esc(ozClean(d.yazi)) : tx('✎ Yazısız masa')) + '</b></div>'
        + (z.on === d.id ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>' : '<button class="btn sm" type="button" data-ozuse="' + d.id + '">' + tx('Kullan') + '</button>')
        + '<button class="btn sm" type="button" data-ozedit="' + d.id + '">' + tx('Düzenle') + '</button></div>').join('') + '</div></div>';
};
function showOzDlg() {
  const o = ui.oz = ui.oz || { yuz: OZ_YUZ[0][0], yazi: '', renk: OZ_YAZI[0][0] }, z = ozRec(), full = !o.id && z.list.length >= OZ.max;
  const sw = (arr, cur, attr) => '<div class="ozsw" role="group">' + arr.map(c => '<button type="button" ' + attr + '="' + c[0] + '" aria-label="' + c[1] + '" title="' + c[1] + '" aria-pressed="' + (c[0] === cur) + '" style="background:' + c[0] + '"></button>').join('') + '</div>';
  openDlg('<h2 id="dlgT">' + tx('✎ Kendi masanı yap') + '</h2><div class="ozprev" id="ozPrev" style="' + ozBg(o) + '"><span id="ozPrevT" style="color:' + ozHex(o.renk, OZ_YAZI) + '">' + esc(o.yazi) + '</span></div><div class="fld"><span>'
      + tx('Masa rengi') + '</span>' + sw(OZ_YUZ, o.yuz, 'data-ozy') + '</div><div class="fld"><label for="ozIn">' + tx('Masadaki yazı') + ' · ' + tx('en çok {0} harf; adın, takma adın ya da baş harflerin', OZ.len) + '</label><input id="ozIn" class="sel" type="text" maxlength="' + OZ.len + '" autocomplete="off" value="' + esc(o.yazi) + '" placeholder="'
      + tx('Örn. AYŞE') + '"></div><div class="fld"><span>' + tx('Yazı rengi') + '</span>' + sw(OZ_YAZI, o.renk, 'data-ozr') + '</div><p class="note">'
      + (full ? tx('En çok {0} masa saklanır. Kayıtlı bir masayı düzenleyip üstüne kaydedebilirsin.', OZ.max) : z.hak > 0 ? tx('{0} tasarım hakkın var. Her kayıt 1 hak harcar.', z.hak) : tx('Tasarım hakkın yok. Dene, beğendiğinde hak alıp kaydet.')) + '</p>'
      + (o.id ? '<p class="note"><button class="lnk" id="dOzDel" type="button">' + (ui.ozDel ? tx('Emin misin? Silinen masa ve harcanan hak geri gelmez.') : tx('Bu masayı sil')) + '</button></p>' : '')
      + '<div class="foot"><button class="btn" id="dOzBack" type="button">' + tx('Çarşıya dön') + '</button><button class="btn pri" id="dOzSave" type="button"' + (z.hak > 0 && !full ? '' : ' disabled') + ' data-focus>' + (o.id ? tx('Değişikliği kaydet · 1 hak') : tx('Kaydet · 1 hak')) + '</button></div>', 'ozmasa');
}
function ozClick(b) {   // çarşı ve tasarım penceresindeki düğmeler; işlediyse true
  const z = ozRec(), toShop = m => { ui.shopMsg = m || ''; ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'masa'; showShopDlg(); };
  if (b.id === 'dOzNew') { ui.oz = null; ui.ozDel = 0; showOzDlg(); return true; }
  if (b.dataset.ozedit) { const d = z.list.find(x => x.id === b.dataset.ozedit); if (d) { ui.oz = { id: d.id, yuz: ozHex(d.yuz, OZ_YUZ), yazi: ozClean(d.yazi), renk: ozHex(d.renk, OZ_YAZI) }; ui.ozDel = 0; showOzDlg(); } return true; }
  if (b.dataset.ozuse) { if (z.list.some(x => x.id === b.dataset.ozuse)) { z.on = b.dataset.ozuse; saveProgress(); applySet(); render(); } showShopDlg(); return true; }
  if (b.id === 'dOzBuy') { if (spendInci(OZ.inci)) { z.hak++; saveProgress(); sfx('take'); track('oz_hak', { n: 1 }); toShop(tx('Tasarım hakkın: {0}', z.hak)); } else toShop(tx('Bunun için {0} inci gerekiyor, sende {1} var.', OZ.inci, progress.inci)); return true; }
  if (b.dataset.ozt) { if (TRIAL_OK) { z.hak += +b.dataset.ozt || 0; saveProgress(); track('oz_hak_test', { n: +b.dataset.ozt }); } showShopDlg(); return true; }
  if (b.dataset.ozy && ui.oz) { ui.oz.yuz = ozHex(b.dataset.ozy, OZ_YUZ); showOzDlg(); return true; }
  if (b.dataset.ozr && ui.oz) { ui.oz.renk = ozHex(b.dataset.ozr, OZ_YAZI); showOzDlg(); return true; }
  if (b.id === 'dOzBack') { ui.oz = null; showShopDlg(); return true; }
  if (b.id === 'dOzDel' && ui.oz && ui.oz.id) {
    if (!ui.ozDel) { ui.ozDel = 1; showOzDlg(); return true; }
    z.list = z.list.filter(x => x.id !== ui.oz.id); if (z.on === ui.oz.id) z.on = null; ui.oz = null; ui.ozDel = 0; saveProgress(); applySet(); render(); toShop(''); return true;
  }
  if (b.id === 'dOzSave' && ui.oz) {
    const o = ui.oz, i = z.list.findIndex(x => x.id === o.id); if (z.hak < 1 || (i < 0 && z.list.length >= OZ.max)) return true;
    const d = { id: i >= 0 ? o.id : 'o' + (++z.seq), yuz: ozHex(o.yuz, OZ_YUZ), yazi: ozClean(o.yazi), renk: ozHex(o.renk, OZ_YAZI) };
    if (i >= 0) z.list[i] = d; else z.list.unshift(d);
    z.hak--; z.on = d.id; ui.oz = null; saveProgress(); applySet(); render(); sfx('take'); track('oz_kaydet'); toShop(tx('Masan kaydedildi. Kalan tasarım hakkın: {0}.', z.hak)); return true;
  }
  return false;
}
function packClick(b) {   // hediye, teklif, süreli paket, anlatıcı düğmeleri; işlediyse true
  if (b.dataset.giftpick) {
    const q = b.dataset.giftpick.split(':');
    if (G && G.mode === 'ai' && G.kat && giftPool(q[0]).indexOf(q[1]) >= 0) { G.look = G.look || {}; G.look[q[0]] = q[1]; G.gift = { kind: q[0], id: q[1] }; applySet(); render(); sfx('take'); track('hediye_dene', { id: q[1] }); closeDlg(); banShow(tx('Bu maç için: {0}', itemName(q[0], q[1]))); }
    else closeDlg();
    return true;
  }
  if (b.id === 'dGiftNo') { closeDlg(); return true; }
  if (b.id === 'dTanYes') { const t = progress.tan; if (G && t && t.d === today() && !itemOwned(t.kind, t.id)) { G.look = G.look || {}; G.look[t.kind] = t.id; G.gift = { kind: t.kind, id: t.id, tan: 1 }; applySet(); render(); sfx('take'); track('tanitim_dene', { id: t.id }); banShow(tx('Bu oyun için: {0}', itemName(t.kind, t.id))); } closeDlg(); return true; }
  if (b.id === 'dTanNo') { closeDlg(); return true; }
  if (b.id === 'dOffer') {
    const o = G && G.offer; if (!o || itemOwned(o.kind, o.id)) return true;
    const pr = itemPrice(o.kind, o.id);
    if (!pr) { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'istaka'; showShopDlg(); return true; }
    if (itemAkce(o.kind)) {   // masa: akçeyle
      if (progress.akce < pr) { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'masa'; ui.shopMsg = tx('Bunun için {0} akçe gerekiyor, sende {1} var.', fmt(pr), fmt(progress.akce)); showShopDlg(); return true; }
      progress.akce -= pr; progress.tables.push(o.id); progress.table = o.id; if (progress.oz) progress.oz.on = null;
      o.bought = 1; saveProgress(); paintPurse(); applySet(); render(); sfx('coins'); track('teklif_al', { id: o.id }); showRoundDlg(); return true;
    }
    if (!spendInci(pr)) { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'inci'; ui.shopMsg = tx('Bunun için {0} inci gerekiyor, sende {1} var.', pr, progress.inci); showShopDlg(); return true; }
    if (o.kind === 'set') { progress.sets.push(o.id); progress.set = o.id; } else if (o.kind === 'rack') { progress.racks.push(o.id); progress.rack = o.id; } else if (o.kind === 'av') { progress.avs = (progress.avs || []).concat([o.id]); progress.av = o.id; } else { progress.zems = (progress.zems || []).concat([o.id]); progress.zem = o.id; }
    o.bought = 1; saveProgress(); applySet(); render(); sfx('take'); track('teklif_al', { id: o.id }); showRoundDlg(); return true;
  }
  if (b.id === 'dSureYes') { if (G && G.sureAsk > 0 && !G.sureDone) { progress.sure = { until: nowMs() + G.sureAsk * 864e5, n: ((progress.sure || {}).n || 0) + 1 }; G.sureDone = 1; saveProgress(); sfx('motif'); track('sureli_ac'); } showRoundDlg(); return true; }
  if (b.id === 'dSureNo') { if (G && !G.sureDone) { progress.sure = Object.assign(progress.sure || {}, { no: 1 }); G.sureDone = 2; saveProgress(); track('sureli_red'); } showRoundDlg(); return true; }
  if (b.id === 'dSureEnd') { if (sureOn()) { progress.sure.until = nowMs() - 1; saveProgress(); applySet(); render(); } showShopDlg(); return true; }
  if (b.id === 'dVoice') { settings.voice = !settings.voice; saveSettings(); if (settings.voice) say('ornek'); else voiceStop(); showShopDlg(); return true; }
  if (b.dataset.anld) { if (ANL[b.dataset.anld]) say('top', 1, b.dataset.anld); return true; }
  if (b.dataset.anl) {
    const id = b.dataset.anl; if (!ANL[id]) return true;
    if (anlOwn(id)) progress.anl = id;
    else if (spendInci(ANL[id].price)) { progress.anls = (progress.anls || []).concat([id]); progress.anl = id; settings.voice = true; saveSettings(); track('al_anlatici', { id }); }
    else { ui.shopMsg = tx('Bunun için {0} inci gerekiyor, sende {1} var.', ANL[id].price, progress.inci); showShopDlg(); return true; }
    saveProgress(); if (settings.voice) say('ornek', 0, id); showShopDlg(); return true;
  }
  return false;
}
// Öne çıkan: "Yeni ve tavsiye" vitrini. Önce oyuncunun seçili biçimindeki resimli taşlar, sonra görselli ıstaka, zemin ve duygulu avatar; sahip olunanlar atlanır.
function vitrinYeni() {
  const geo = settings.geo || 'tri', L = [];
  const push = (kind, id, grp) => { if (L.length < 12 && !L.some(x => x.id === id)) L.push({ kind, id, grp }); };
  Object.keys(SETS).filter(id => yeniMi('set', id) && SETS[id].bicim === geo && !setOwn(id)).sort((a, b) => (SETS[b].kol === 'yilbasi') - (SETS[a].kol === 'yilbasi')).slice(0, 5).forEach(id => push('set', id, tx('Taş')));
  Object.keys(RACKS).filter(id => yeniMi('rack', id) && progress.racks.indexOf(id) < 0).slice(0, 3).forEach(id => push('rack', id, tx('Istaka')));
  Object.keys(ZEM).filter(id => yeniMi('zem', id) && !zemOwn(id)).slice(0, 2).forEach(id => push('zem', id, tx('Zemin')));
  Object.keys(AV).filter(id => yeniMi('av', id) && (progress.avs || []).indexOf(id) < 0).slice(0, 1).forEach(id => push('av', id, tx('Avatar')));
  if (!L.length) return '';
  const act = x => x.kind === 'set' ? 'data-buy' : x.kind === 'rack' ? 'data-buyr' : x.kind === 'zem' ? 'data-zem' : 'data-avbuy';
  const kart = x => '<div class="vit"><div class="vimg">' + itemPrev(x.kind, x.id) + '</div><b>' + itemName(x.kind, x.id) + '</b><small>' + x.grp + '</small>'
    + '<button class="btn sm pri" type="button" ' + act(x) + '="' + x.id + '">' + tx('Al') + costHtml(x.kind, x.id) + '</button>' + yeniRozet(x.kind, x.id) + '</div>';
  const kamp = kampanyaAktif() ? '<p class="kamp"><b>' + KAMPANYA.ad + '</b> ' + tx('Yeni gelen taş, ıstaka, zemin ve avatarlarda %{0} indirim. {1} gün kaldı; sonra liste fiyatına döner.', Math.round(KAMPANYA.oran * 100), kampanyaGun()) + '</p>' : '';
  return '<div class="fld"><span>' + tx('Yeni ve tavsiye') + '<small class="kaydir">' + tx('yana kaydır') + '</small></span>' + kamp + '<div class="vitrin">' + L.map(kart).join('') + '</div></div>';
}
function showShopDlg() {
  if (dlgKind !== 'shop') track('carsi_ac');
  const keepMsg = ui.shopMsg; later(() => { if (ui.shopMsg === keepMsg) ui.shopMsg = ''; }, 50);
  const keepTop = dlgKind === 'shop' && !ov.hidden ? sheet.scrollTop : 0;   // alım ya da seçimden sonra çarşı aynı yerde kalır
  applyZem();
  const zcard = id => {
    const z = ZEM[id], own = zemOwn(id), on = zemNow() === id;
    return '<div class="it">' + zemPrev(id) + '<b>' + (z.vip ? '✦ ' : '') + z.name + '</b>' + (on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>'
        : own ? '<button class="btn sm" type="button" data-zem="' + id + '">' + tx('Kullan') + '</button>'
        : z.vip ? '<button class="btn sm" type="button" data-zem="' + id + '">' + tx('Kulüp') + '</button>'
        : '<button class="btn sm" type="button" data-zem="' + id + '">' + tx('Al') + costHtml('zem', id) + '</button>') + yeniRozet('zem', id) + '</div>';
  };
  const row = id => {
    const st = SETS[id], own = setOwn(id), on = setNow() === id;
    return '<div class="it' + (st.premium ? ' big' : '') + '" data-set="' + id + '">' + handSvg(TILE_ID['1,3,4'], true, true, id) + '<div class="tx"><b>' + st.name + '</b><small>' + st.desc + '</small></div>' + (on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>'
        : own ? '<button class="btn sm" type="button" data-use="' + id + '">' + tx('Kullan') + '</button>'
        : '<button class="btn sm" type="button" data-buy="' + id + '">' + tx('Al') + '<span class="cost"><i class="inci"></i> ' + st.price + '</span></button>') + '</div>';
  };
  const card = id => {
    const st = SETS[id], mine = setMine(id), own = setOwn(id), on = setNow() === id;   // süreli hediyede set kullanılır ama fiyatı gerçek sahipliğe göre yazar
    return '<div class="it" data-set="' + id + '">' + setPrev(id) + '<b>' + st.name + '</b>' + (own && !mine ? '<small class="suretag">' + tx('Hediye · {0} gün', sureDays()) + '</small>' : '') + (on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>'
        : own ? '<button class="btn sm" type="button" data-use="' + id + '">' + tx('Kullan') + '</button>' : '')
        + (mine ? '' : '<button class="btn sm" type="button" data-buy="' + id + '">' + tx('Al') + costHtml('set', id) + '</button>') + yeniRozet('set', id) + '</div>';
  };
  const ids = Object.keys(SETS), sets = ids.filter(id => !SETS[id].premium && !SETS[id].renk).map(row).join(''), lux = ids.filter(id => SETS[id].premium && !SETS[id].bicim).map(row).join(''), bicTum = (() => {   // bütün biçimli taşlar tek yerde, biçim biçim: Üçgen, Dikdörtgen, Kare, Altıgen (kullanıcı, 26 Kasım 2026)
    const AD = { tri: tx('Üçgen'), tugla: tx('Dikdörtgen'), kare: tx('Kare'), alti: tx('Altıgen') }, cur = settings.geo || 'tri';
    const KOL = [['', tx('Lüks setler')], ['yilbasi', tx('Yılbaşı takımı')], ['resim', tx('Resimli taşlar')], ['kristal', tx('Kristal portreler')]];
    return ['tri', 'tugla', 'kare', 'alti'].map(g => {
      const hep = ids.filter(id => SETS[id].bicim === g && !SETS[id].hold); if (!hep.length) return '';
      return '<details class="bicim"' + (g === cur ? ' open' : '') + '><summary><b class="bct">' + AD[g] + '</b><small>' + tx('{0} taş', hep.length) + '</small></summary>'
        + KOL.map(k => { const l = hep.filter(id => (SETS[id].kol || '') === k[0]); return l.length ? '<p class="bkol">' + k[1] + '</p><div class="tgrid">' + l.map(card).join('') + '</div>' : ''; }).join('') + '</details>';
    }).join('');
  })(), renk = ids.filter(id => SETS[id].renk).map(card).join('');
  const rcard = id => {
    const rk = RACKS[id], own = progress.racks.indexOf(id) >= 0, on = rackNow() === id, rented = progress.rent && progress.rent.id === id;
    return '<div class="rcard'
        + (on ? ' on' : '') + '"><span class="rkprev" data-rack="' + id + '"' + rkPrevSt(id) + '>' + handSvg(TILE_ID['1,3,4'], true, true) + '</span><b>' + rk.name + '</b><small>' + rk.desc + '</small>' + (rk.pay && !own ? (tryRack === id ? '<button class="btn sm" type="button" data-tryr="">'
            + tx('Denemeyi bırak') + '</button>' : '<button class="btn sm" type="button" data-tryr="' + id + '">'
            + tx('Dene') + '</button>') + (rented ? '<span class="paytag on">' + tx('Kiralık: {0} oyun kaldı', progress.rent.n) + '</span>'
              : '<button class="btn sm" type="button" data-rent="' + id + '">' + tx('Kirala') + '<span class="cost"><i class="akce"></i> ' + fmt(RENT.akce) + '</span></button>') + '<span class="paytag">'
            + tx('Ödemeyle · yakında') + '</span>'
        : on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>'
        : own ? '<button class="btn sm" type="button" data-user="' + id + '">' + tx('Kullan') + '</button>'
        : '<button class="btn sm" type="button" data-buyr="' + id + '">' + tx('Al') + costHtml('rack', id) + '</button>') + yeniRozet('rack', id) + '</div>';
  };
  const mrow = id => {
    const m = TABLES[id], own = progress.tables.indexOf(id) >= 0, on = progress.table === id && !ozNow();
    return '<div class="it"><span class="msw" data-masa="' + id + '"' + (m.scene ? ' style="background:' + esc(ZEM[m.scene].bg) + '"' : '') + '>' + (m.fx ? '<b class="zhar">' + tx('Canlı') + '</b>' : '') + '</span><div class="tx"><b>' + m.name + '</b><small>' + m.desc + '</small></div>'
        + (on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>'
        : own ? '<button class="btn sm" type="button" data-usem="' + id + '">' + tx('Kullan') + '</button>'
        : '<button class="btn sm" type="button" data-buym="' + id + '"' + (progress.akce < m.price ? ' disabled' : '') + '>' + tx('Al') + '<span class="cost"><i class="akce"></i> ' + fmt(m.price) + '</span></button>') + '</div>';
  };
  const rids = Object.keys(RACKS), racks = rids.filter(id => !RACKS[id].pay).map(rcard).join(''), racksPay = rids.filter(id => RACKS[id].pay).map(rcard).join('');
  const B = window.CINTEMANI_BILLING && typeof window.CINTEMANI_BILLING.purchase === 'function' ? window.CINTEMANI_BILLING : null;
  openDlg('<h2 id="dlgT">' + tx('Mağaza') + '</h2><div class="bal"><span>' + tx('<i class="akce"></i> {0} akçe', fmt(progress.akce)) + '</span><span>' + tx('<i class="inci"></i> {0} inci', progress.inci) + '</span></div>' + (dailyDue() ? dailyBanner() : '') + vitrinYeni()
      + '<div class="fld"><span>'
          + tx('Akçe: seviyelere giriş için') + '</span><div class="shop"><div class="it"><i class="akce big"></i><div class="tx">'
          + tx('<b>{0} akçe</b>', fmt(AKCE.pack)) + '<small>'
          + tx('Giriş ücretin yetmediğinde') + '</small></div><button class="btn sm" id="dAkce" type="button">'
          + tx('Al') + '<span class="cost"><i class="inci"></i> ' + AKCE.packInci + '</span></button></div><div class="it"><i class="inci big"></i><div class="tx">'
          + tx('<b>{0} inci</b>', AKCE.toInci.inci) + '<small>'
          + tx('Biriken akçeni inciye çevir') + ' · ' + tx('bugün {0}/{1}', gunSay('cevir'), TAVAN.cevir) + '</small></div><button class="btn sm" id="dToInci" type="button"' + (progress.akce < AKCE.toInci.akce || gunSay('cevir') >= TAVAN.cevir ? ' disabled' : '') + '>'
          + tx('Al') + '<span class="cost"><i class="akce"></i> ' + fmt(AKCE.toInci.akce) + '</span></button></div></div></div><div class="fld"><span>'
          + tx('Usta işi setler: gerçek malzeme görünümü') + '</span><div class="shop">' + lux + '</div></div><div class="fld"><span>' + tx('Biçime göre taşlar') + '</span><p class="note">' + tx('Her biçimin taşları kendi grubunda. Lüks setler her biçimde kullanılır; resimli taşlar ve kristal portreler yalnız kendi biçimindeki oyunda görünür.') + '</p>' + bicTum + '</div>' + '<div class="fld"><span>'
          + tx('Renk setleri') + '</span><div class="shop">' + sets + '</div></div><div class="fld"><span>'
          + tx('Renkli seramik setler: şekilli boncuklar') + '</span><div class="tgrid">' + renk + '</div>' + sureNote() + '</div><div class="fld"><span>'
          + tx('Özel ıstakalar: ödemeyle alınacak') + '</span><div class="rgrid">' + racksPay + '</div>' + (ui.shopMsg ? '<p class="warn">' + ui.shopMsg + '</p>' : '') + '<p class="note">'
          + tx('Ödeme altyapısı gelene kadar satın alınamaz. "Dene" bir oyun boyunca, "Kirala" {0} seviyeli oyun boyunca kullandırır.', RENT.games) + '</p></div><div class="fld"><span>'
          + tx('Istakalar: inciyle') + '</span><div class="rgrid">' + racks + '</div></div><div class="fld"><span>'
          + tx('Masa zeminleri: akçeyle') + '</span><div class="shop">' + Object.keys(TABLES).map(mrow).join('') + '</div></div><div class="fld"><span>'
          + tx('Arka zemin: masanın çevresi') + '</span><div class="tgrid">' + Object.keys(ZEM).map(zcard).join('') + '</div><p class="note">'
          + tx('✦ işaretli üç zemin Kulüp üyeliği sürerken açıktır.') + '</p><div class="shop"><div class="it"><div class="tx"><b>'
          + tx('Canlı efektler') + '</b><small>'
          + tx('Zeminlerde ışık süzmesi, mum ışığı, yıldızlar. Eski telefonlarda pil için kapatabilirsin; telefonun "hareketi azalt" ayarı açıksa kendiliğinden durur.') + '</small></div><button class="btn sm" id="dAmb" type="button">' + (progress.ambOff ? tx('Aç') : tx('Kullanma')) + '</button></div></div></div>' + ozSec() + avSec() + anlSec() + '<div class="fld"><span>'
          + tx('Kulüp üyeliği') + '</span><div class="shop"><div class="it"><i class="akce big"></i><div class="tx"><b>' + (isMember() ? tx('Üyesin: {0} gün kaldı', memberDays()) : tx('Üye değilsin')) + '</b><small>'
            + tx('Çevrimdışı kese: {0} akçe', fmt(cdPurse())) + ' · ' + (isMember() ? tx('internete bağlanınca hesabına aktarılır') : tx('üyelikle hesabına aktarılır')) + '</small></div></div>'
            + PRODUCTS.filter(pr => pr.kulup).map(pr => '<div class="it"><div class="tx"><b>' + pr.name + '</b><small>' + pr.desc + '</small></div>' + (!online() ? '<button class="btn sm" type="button" disabled>' + tx('Çevrimdışı') + '</button>'
              : B ? '<button class="btn sm" type="button" data-prod="' + pr.id + '">' + esc((B.price && B.price(pr.id)) || tx('Satın al')) + '</button>'
              : TRIAL_OK ? '<button class="btn sm" type="button" data-kulupt="' + pr.id + '">' + tx('Dene (test)') + '</button>'
              : '<button class="btn sm" type="button" disabled>' + tx('Yakında') + '</button>') + '</div>').join('') + '</div>' + (!B && TRIAL_OK ? '<p class="note">' + tx('Test derlemesi: üyelik ödeme alınmadan verilir.') + (CFG.DEV_TOOLS && isMember() ? ' <button class="lnk" id="dKulupEnd" type="button">' + tx('Test: üyeliği bitir') + '</button>' : '') + '</p>' : '') + '</div><div class="fld"><span>'
          + tx('Gerçek parayla satılması planlananlar') + '</span><div class="shop">' + PRODUCTS.filter(pr => !pr.kulup).map(pr => '<div class="it"><div class="tx"><b>' + pr.name + '</b><small>' + pr.desc + '</small></div>' + (!B ? '<button class="btn sm" type="button" disabled>' + tx('Yakında') + '</button>'
            : prodOwned(pr) ? '<button class="btn sm" type="button" disabled>' + tx('Alındı') + '</button>'
            : '<button class="btn sm" type="button" data-prod="' + pr.id + '">' + esc((B.price && B.price(pr.id)) || tx('Satın al')) + '</button>') + '</div>').join('') + '</div>' + (B ? (B.restore ? '<p class="note"><button class="lnk" id="dRestore" type="button">' + tx('Satın alımları geri yükle') + '</button></p>' : '') : '<p class="note">'
          + tx('Bu bir prototip: gerçek ödeme alınmaz, fiyat gösterilmez.') + '</p>') + '</div>' + (CFG.DEV_TOOLS ? '<div class="tst"><button class="lnk" id="dInci" type="button">'
          + tx('Test: 20 inci ekle') + '</button></div>' : '')
      + agBolum()
      + '<div class="foot"><button class="btn pri" id="dClose" type="button" data-focus>' + tx('Kapat') + '</button></div>', 'shop');
  shopTabsApply(keepTop);
}
// Çarşı sekmeleri (Gulbaha taşıma paketi 2): raflar beş başlığa bölünür; alım ve seçimde aynı yerde kalır, sekme değişince başa döner.
// ui.shopCat = 'hepsi' (ya da ayarlarda SHOP_ALL) eski tek sayfayı açar: sınamalar için.
function shopTabsApply(keepTop) {
  const CATS = [['one', tx('Öne çıkan')], ['tas', tx('Taşlar')], ['istaka', tx('Istakalar')], ['masa', tx('Masalar')], ['zemin', tx('Zeminler')], ['avatar', tx('Avatarlar')], ['ses', tx('Sesler')], ['inci', tx('İnci ve üyelik')]].concat(window.AlpayboraNetwork ? [['ag', AlpayboraNetwork.sekme()]] : []);   // her şey kendi grubunda (kullanıcı, 27 Kasım 2026)
  const M = {}; const put = (t, c) => { M[t] = c; };
  put(tx('Yeni ve tavsiye'), ['one']); put(tx('Akçe: seviyelere giriş için'), ['one', 'inci']); put(tx('Usta işi setler: gerçek malzeme görünümü'), ['tas']); put(tx('Renk setleri'), ['tas']); put(tx('Biçime göre taşlar'), ['tas']); put(tx('Renkli seramik setler: şekilli boncuklar'), ['tas']);
  put(tx('Özel ıstakalar: ödemeyle alınacak'), ['istaka']); put(tx('Istakalar: inciyle'), ['istaka']); put(tx('Masa zeminleri: akçeyle'), ['masa']); put(tx('Arka zemin: masanın çevresi'), ['zemin']);
  put(tx('Kulüp üyeliği'), ['one', 'inci']); put(tx('Gerçek parayla satılması planlananlar'), ['inci']); put(tx('✎ Kendi masanı yap'), ['masa']); put(tx('Anlatıcı'), ['ses']); put(tx('Avatarlar'), ['avatar']); if (window.AlpayboraNetwork) put(AlpayboraNetwork.baslik(), ['ag']);
  const cat = ui.shopCat || (CFG.SHOP_ALL ? 'hepsi' : 'one'), bal = sheet.querySelector('.bal'); if (!bal) return;
  bal.insertAdjacentHTML('afterend', '<div class="ctabs" role="tablist">' + CATS.map(c => '<button type="button" role="tab" data-ckat="' + c[0] + '" aria-selected="' + (c[0] === cat) + '"' + (c[0] === cat ? ' class="on"' : '') + '>' + c[1] + '</button>').join('') + '</div>');
  const w = sheet.querySelector('.fld .warn'); if (w) sheet.querySelector('.ctabs').after(w);   // uyarı hangi sekmede olursa olsun üstte görünür
  if (cat !== 'hepsi') {
    sheet.querySelectorAll(':scope > .fld').forEach(f => { const sp = f.querySelector(':scope > span'), t = sp && (sp.firstChild && sp.firstChild.nodeType === 3 ? sp.firstChild.textContent : sp.textContent).trim(), cs = t && M[t]; if ((cs || ['one']).indexOf(cat) < 0) f.hidden = true; });   // eşleşmeyen bölüm yalnız Öne çıkan'da
    const d = sheet.querySelector(':scope > .daily'); if (d && cat !== 'one') d.style.display = 'none';
  }
  sheet.scrollTop = keepTop && ui.shopKeep === cat ? keepTop : 0; ui.shopKeep = cat;   // odaklanan Kapat düğmesi pencereyi sona kaydırmasın
}
// ---------- Sıra bildirimi (Gulbaha taşıma paketi 3): sıra beklenmedik biçimde geçince masanın üstünde 7 saniyelik açık yazı ----------
let banT = 0;
function banEl() { let e = document.getElementById('passBan'); if (!e) { e = document.createElement('div'); e.id = 'passBan'; e.className = 'passban'; e.setAttribute('role', 'status'); e.setAttribute('aria-live', 'polite'); e.hidden = true; boardEl.appendChild(e); } return e; }
function banShow(text) { if (!text) return; const e = banEl(); e.textContent = text; e.hidden = false; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); clearTimeout(banT); banT = setTimeout(banHide, 7000); }
function banHide() { const e = document.getElementById('passBan'); if (e) e.hidden = true; clearTimeout(banT); }
// ---------- Taş ve masa zıtlığı (Gulbaha taşıma paketi 5): taş masadan ayrılmıyorsa taşa zıt renkte kenar ----------
// Tintema'da taşın kendi kenar çizgisi de var: gövde ya da kenar masadan yeterince ayrılıyorsa dokunulmaz (varsayılan İznik ve çini masa böyle).
const kLum = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return null; const n = parseInt(m[1], 16), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const kOran = (a, b) => { const x = kLum(a), y = kLum(b); if (x == null || y == null) return 21; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function kontrast() {
  const r = document.documentElement, cs = getComputedStyle(r), t = cs.getPropertyValue('--tile').trim(), m = getComputedStyle(boardEl).getPropertyValue('--table').trim(), o = Math.max(kOran(t, m), kOran(cs.getPropertyValue('--tile-edge').trim(), m));
  r.classList.toggle('ring', o < 1.6); r.classList.toggle('ringx', o < 1.3); r.style.setProperty('--ring', (kLum(t) || 0) > 0.3 ? '#120b07' : '#fff3d6');
  return o;
}
// ---------- Dağıtım istatistiği (Gulbaha taşıma paketi 10): oyuncu dağıtımın adil olduğunu kendi sayılarından görür ----------
function dealCount() {
  if (!G || G.mode !== 'ai' || G.teams || G.geo === 'kare') return;
  const d = progress.dag = progress.dag || { n: [0, 0], s: [0, 0], t: [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]] };
  G.players.forEach((pl, k) => { if (k > 1) return; pl.hand.forEach(id => { d.n[k]++; TILES[id].forEach(v => { d.s[k] += v; d.t[k][v] = (d.t[k][v] || 0) + 1; }); }); });
  saveProgress();
}
function showDealDlg() {
  const d = progress.dag || { n: [0, 0], s: [0, 0], t: [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]] };
  const f1 = x => x.toFixed(1).replace('.', I18N.lang === 'en' ? '.' : ','), pc = (x, of) => (of ? f1(x / of * 100) : '–'), av = k => (d.n[k] ? f1(d.s[k] / d.n[k]) : '–');
  const row = (ad, a, b, bek) => '<tr><td>' + ad + '</td><td>' + a + '</td><td>' + b + '</td><td>' + bek + '</td></tr>';
  let rows = row(tx('Dağıtılan taş'), d.n[0], d.n[1], '') + row(tx('Taş başına toplam'), av(0), av(1), f1(7.5));
  for (let v = 0; v < 6; v++) rows += row(tx('{0} gelme (%)', v), pc(d.t[0][v], d.n[0] * 3), pc(d.t[1][v], d.n[1] * 3), pc(1, 6));
  openDlg('<h2 id="dlgT">' + tx('Dağıtım istatistiği') + '</h2><p>'
      + tx('Taşlar her elin başında rastgele karıştırılır. Kime hangi taşın geleceğine oyun karar vermez; skora, seviyeye ya da satın alımlarına bakmaz. Aşağıda bugüne kadar sana ve rakibe dağıtılan başlangıç elleri var.') + '</p><table class="zartab"><tr><th></th><th>'
      + tx('Sen') + '</th><th>' + tx('Rakip') + '</th><th>' + tx('Beklenen') + '</th></tr>' + rows + '</table><p class="note">'
      + tx('Az sayıda elde oranlar beklenenden uzak durabilir; el sayısı arttıkça yaklaşır. Beklenen değerler 0–5 rakamlı taşlar içindir.') + '</p><div class="foot"><button class="btn pri" id="dClose" type="button" data-focus>'
      + tx('Kapat') + '</button></div>', 'deal');
}
sheet.addEventListener('input', e => {   // oyuncu adı yazıldıkça kaydedilir
  const k = e.target.dataset && e.target.dataset.ad; if (!k) return;
  const v = temizAd(e.target.value);
  if (k === 'ad') { progress.ad = v; saveProgress(); const pb = document.getElementById('pAdB'); if (pb) pb.textContent = v || AV[avNow()].name; if (G && G.mode === 'ai' && !G.bulmaca) { G.players[0].name = v || tx('Sen'); renderHud(); } }
  else { settings[k] = v; saveSettings(); if (G && G.mode === 'local') { G.players[k === 'ad1' ? 0 : 1].name = v || tx(k === 'ad1' ? '1. Oyuncu' : '2. Oyuncu'); renderHud(); } }
});
sheet.addEventListener('input', e => {   // kendi masan: yazı yazıldıkça önizleme
  if (e.target.id !== 'ozIn' || !ui.oz) return;
  ui.oz.yazi = ozClean(e.target.value); const t = document.getElementById('ozPrevT'); if (t) t.textContent = ui.oz.yazi;
});
sheet.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.toggle) {   // ses ve titreşim hemen uygulanır, yeni oyun gerekmez
    const k = b.dataset.toggle; settings[k] = !settings[k]; saveSettings();
    if (k === 'voice') { if (settings.voice) say('ornek'); else voiceStop(); }
    else if (settings[k]) { if (k === 'sound') sfx('take'); else buzz('tap'); }
    showSettingsDlg(); const again = document.getElementById(b.id); if (again) again.focus(); return;
  }
  if (b.dataset.yuzal) {   // taş yüzünü inciyle aç
    const m = +b.dataset.yuzal, L = YUZ_KILIT[m];
    if (!L || yuzAcik(m)) return;
    if (!spendInci(L.inci)) { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'inci'; ui.shopMsg = tx('{0} inci gerekiyor. Mağazadan inci alabilirsin.', L.inci); showShopDlg(); return; }
    progress.yuzler = (progress.yuzler || []).concat([m]); saveProgress(); settings.yuz = String(m); saveSettings(); showSettingsDlg(); return;
  }
  if (b.dataset.set) {
    const k = b.dataset.set; settings[k] = (k === 'train' || k === 'vip') ? b.dataset.val === '1' : (k === 'rounds' || k === 'lig') ? +b.dataset.val : b.dataset.val;
    if (k === 'lig') { for (let q = STAGES.length - 1; q >= 1; q--) if (ligOf(q) === settings.lig && katOpen(q) && !(STAGES[q].ozel === 'takim' && settings.mode !== 'ai')) { settings.kat = q; break; } }   // ligin açık en üst seviyesi
    showSettingsDlg(); const again = document.getElementById(b.id); if (again) again.focus(); return;
  }
  if (b.dataset.kat) { settings.kat = +b.dataset.kat; settings.lig = ligOf(settings.kat); showSettingsDlg(); const again = document.getElementById(b.id); if (again) again.focus(); return; }
  if (b.dataset.buy) {
    const id = b.dataset.buy;
    if (!setMine(id) && spendInci(fiyatOf('set', id).p)) { progress.sets.push(id); progress.set = id; lookEnd('set'); saveProgress(); applySet(); render(); track('al_set', { id }); }
    showShopDlg(); return;
  }
  if (b.dataset.buyr) {
    const id = b.dataset.buyr;
    if (!RACKS[id].pay && spendInci(fiyatOf('rack', id).p)) { progress.racks.push(id); progress.rack = id; tryRack = null; lookEnd('rack'); saveProgress(); applySet(); sfx('take'); track('al_istaka', { id }); }
    showShopDlg(); return;
  }
  if (b.dataset.user) { progress.rack = b.dataset.user; tryRack = null; lookEnd('rack'); saveProgress(); applySet(); showShopDlg(); return; }
  if (b.dataset.tryr != null) { tryRack = b.dataset.tryr || null; if (tryRack) track('dene', { id: tryRack }); applySet(); showShopDlg(); return; }
  if (b.dataset.prod) {   // gerçek parayla satın alma: yalnızca mağaza eklentisi bağlıysa
    const pr = PRODUCTS.find(x => x.id === b.dataset.prod), B = window.CINTEMANI_BILLING;
    if (pr && B && B.purchase) { track('satin_al_dokun', { id: pr.id }); b.disabled = true; Promise.resolve().then(() => B.purchase(pr.id)).then(ok => { if (ok) { grantProduct(pr); sfx('coins'); track('satin_al', { id: pr.id }); if (pr.kulup) cdSettle(); } if (dlgKind === 'shop') showShopDlg(); }, () => { if (dlgKind === 'shop') showShopDlg(); }); }
    return;
  }
  if (b.dataset.buym) {   // masa zemini: akçeyle, kalıcı
    const id = b.dataset.buym, m = TABLES[id];
    if (m && progress.tables.indexOf(id) < 0 && progress.akce >= m.price) { progress.akce -= m.price; progress.tables.push(id); progress.table = id; saveProgress(); paintPurse(); applySet(); sfx('coins'); track('al_masa', { id }); }
    showShopDlg(); return;
  }
  if (b.dataset.usem) { if (progress.tables.indexOf(b.dataset.usem) >= 0) { progress.table = b.dataset.usem; if (progress.oz) progress.oz.on = null; saveProgress(); applySet(); } showShopDlg(); return; }
  if (b.dataset.rent) {   // ücretli ıstakayı akçeyle kirala
    if (progress.akce >= RENT.akce && RACKS[b.dataset.rent]) { progress.akce -= RENT.akce; progress.rent = { id: b.dataset.rent, n: RENT.games }; tryRack = null; lookEnd('rack'); saveProgress(); paintPurse(); applySet(); sfx('take'); track('kirala', { id: b.dataset.rent }); }
    else ui.shopMsg = tx('Kiralamak için {0} akçe gerekir.', fmt(RENT.akce));
    showShopDlg(); return;
  }
  if (b.dataset.tour != null) { showTour(+b.dataset.tour); return; }
  if (b.dataset.shape != null) { showShapeDlg(+b.dataset.shape); return; }
  if (b.dataset.sfav != null) { const i = +b.dataset.sfav; shapes[i].fav = !shapes[i].fav; saveShapes(); showShapeDlg(i); return; }
  if (b.dataset.sdel != null) { shapes.splice(+b.dataset.sdel, 1); saveShapes(); showShapesDlg(); return; }
  if (b.dataset.ssave != null) { const i = +b.dataset.ssave, say = t => { const e = document.getElementById('shpMsg'); if (e) e.textContent = t; }; say(tx('Görüntü hazırlanıyor…')); exportShape(shapes[i], say); return; }
  if (b.dataset.ckat) { ui.shopCat = b.dataset.ckat; showShopDlg(); return; }
  if (ozClick(b) || avClick(b) || packClick(b)) return;
  if (b.id === 'dDeal') { showDealDlg(); return; }
  if (b.id === 'dHemen') { hemenOyna(); return; }
  if (b.dataset.kare != null) { showKareTur(+b.dataset.kare); return; }
  if (b.dataset.geotur) { const q = b.dataset.geotur.split(':'); showGeoTur(q[0], +q[1]); return; }
  if (b.dataset.gorev != null) { gorevAl(+b.dataset.gorev); const t = sheet.scrollTop; showSettingsDlg(); sheet.scrollTop = t; ui.gorevMsg = ''; navDots(); return; }
  if (b.id === 'dBul') { bulBaslat(); return; }
  if (b.id === 'dBulKapat') { closeDlg(); return; }
  if (b.id === 'dBulGoster') { bulGoster(); return; }
  if (b.id === 'dBulPay') { bulPaylas(); return; }
  if (b.id === 'dProfAv') { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'avatar'; showShopDlg(); return; }
  if (b.id === 'dProfShop') { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'one'; showShopDlg(); return; }
  if (b.id === 'dProfKulup') { ui.shopCat = CFG.SHOP_ALL ? ui.shopCat : 'inci'; showShopDlg(); return; }
  if (b.dataset.zem) {   // arka zemin: bedava olan seçilir, ücretli olan inciyle alınır, VIP olan Kulüp ister
    lookEnd('zem');
    const id = b.dataset.zem, z = ZEM[id]; if (!z) return;
    if (!zemOwn(id)) {
      if (z.vip) { ui.shopMsg = tx('Bu zemin Kulüp üyelerine açık. Üyelik aşağıda, Kulüp üyeliği bölümünde.'); showShopDlg(); return; }
      if (!spendInci(fiyatOf('zem', id).p)) { ui.shopMsg = tx('Bunun için {0} inci gerekiyor, sende {1} var.', fiyatOf('zem', id).p, progress.inci); showShopDlg(); return; }
      progress.zems = (progress.zems || []).concat([id]); track('al_zemin', { id });
    }
    progress.zem = id; saveProgress(); applyZem(); sfx('take'); showShopDlg(); return;
  }
  if (b.id === 'dAmb') { if (progress.ambOff) delete progress.ambOff; else progress.ambOff = 1; saveProgress(); const d = document.getElementById('zemFx'); if (d) d.dataset.k = '-'; applyZem(); masaFx(); showShopDlg(); return; }
  if (b.dataset.use) { if (setOwn(b.dataset.use)) { progress.set = b.dataset.use; lookEnd('set'); saveProgress(); applySet(); render(); } showShopDlg(); return; }
  if (b.id === 'dClose') backDlg();
  else if (b.id === 'dShapes') showShapesDlg();
  else if (b.id === 'dStart') { saveSettings(); startGame(); }
  else if (b.id === 'dLvl') { settings.kat = +b.dataset.lvl; settings.lig = 0; settings.train = false; saveSettings(); startGame(); }
  else if (b.id === 'dOpen') {   // bir üst seviyeyi inciyle erken aç
    const nx = progress.kmax + 1;
    if (nx <= MAX_STAGE && spendInci(OPEN_COST[nx])) { progress.kmax = nx; progress.kwins = 0; saveProgress(); settings.kat = nx; settings.lig = ligOf(nx); settings.train = false; sfx('motif'); track('seviye_ac', { kat: nx, yol: 'inci' }); showSettingsDlg(); }
    else showShopDlg();
  }
  else if (b.id === 'dAid') { if (progress.akce < STAGES[1].fee && gunSay('aid') < TAVAN.aid) showAd(() => { if (progress.akce >= STAGES[1].fee || gunSay('aid') >= TAVAN.aid) return; gunSay('aid', 1); progress.akce += AKCE.aid; saveProgress(); paintPurse(); track('reklam_yardim'); showSettingsDlg(); }); }
  else if (b.id === 'dAd') {   // oyun sonu ödüllü reklam
    if (G.adOffer && !G.adDone) showAd(() => { G.adDone = G.adOffer; progress.akce += G.adOffer; progress.adN = (progress.adN || 0) + 1; saveProgress(); paintPurse(); track('reklam_izle'); showRoundDlg(); });
  }
  else if (b.id === 'dShop') showShopDlg();
  else if (b.id === 'dRestore') { const B = window.CINTEMANI_BILLING; if (B && B.restore) Promise.resolve().then(() => B.restore()).then(ids => { PRODUCTS.forEach(pr => { if (pr.once && (ids || []).indexOf(pr.id) >= 0) grantProduct(pr); }); if (dlgKind === 'shop') showShopDlg(); }, () => {}); }
  else if (b.id === 'cOk' || b.id === 'cNo') { setShare(b.id === 'cOk'); closeDlg(); const f = afterConsent; afterConsent = null; if (f) f(); }
  else if (b.id === 'dShare') { setShare(!settings.share); showSettingsDlg(); const again = document.getElementById('dShare'); if (again) again.focus(); }
  else if (b.id === 'dBackup') showBackupDlg();
  else if (b.id === 'bkCopy') { const ta = $('#bkCode'); ta.focus(); ta.select(); try { navigator.clipboard.writeText(ta.value).then(() => { $('#bkMsg').textContent = tx('Kod kopyalandı. Kendine gönder ya da bir yere not et.'); }, () => { $('#bkMsg').textContent = tx('Kod seçildi; kopyalamak için basılı tut.'); }); } catch (err) { $('#bkMsg').textContent = tx('Kod seçildi; kopyalamak için basılı tut.'); } track('yedek_al'); }
  else if (b.id === 'bkLoad') { const r = restoreCode($('#bkIn').value); if (r === true) { track('yedek_yukle'); render(); showSettingsDlg(); } else $('#bkMsg2').textContent = r === 'ayni' ? tx('Bu kod bu telefonda üretildi. Yedek yalnız başka telefona taşımak ya da uygulamayı yeniden kurmak içindir.') : r === 'eski' ? tx('Bu kodun süresi geçmiş: yedek kodu {0} saat geçerlidir. Eski telefonda yeni bir kod al.', TAVAN.kodSaat) : r === 'sik' ? tx('Yedekten geri yükleme {0} günde bir yapılabilir.', TAVAN.geriGun) : tx('Bu kod okunamadı. Eksiksiz yapıştırdığından emin ol.'); }
  else if (b.dataset.kulupt) { const pr = PRODUCTS.find(x => x.id === b.dataset.kulupt); if (pr && TRIAL_OK && !window.CINTEMANI_BILLING && online()) { grantProduct(pr); sfx('coins'); track('kulup_test', { id: pr.id }); ui.shopMsg = ''; const m = cdSettle(); if (dlgKind === 'shop' && !m) showShopDlg(); } }
  else if (b.id === 'dKulupEnd') { progress.kulup = null; saveProgress(); applyZem(); showShopDlg(); }
  else if (b.id === 'dTrainNow') { settings.train = true; saveSettings(); startGame(); }
  else if (b.id === 'dStats') showStatsDlg();
  else if (b.id === 'dDaily') { claimDaily(); if (dlgKind === 'shop') showShopDlg(); else showSettingsDlg(); }
  else if (b.id === 'dToInci') { if (progress.akce >= AKCE.toInci.akce && gunSay('cevir') < TAVAN.cevir) { gunSay('cevir', 1); progress.akce -= AKCE.toInci.akce; progress.inci += AKCE.toInci.inci; saveProgress(); paintPurse(); sfx('take'); track('akce_inci'); } showShopDlg(); }
  else if (b.id === 'dAkce') { if (spendInci(AKCE.packInci)) { progress.akce += AKCE.pack; saveProgress(); paintPurse(); sfx('take'); track('al_akce'); } showShopDlg(); }
  else if (b.id === 'dAkceT') { progress.akce += 1000; saveProgress(); paintPurse(); showSettingsDlg(); }
  else if (b.id === 'dUnlock') { progress.kmax = MAX_STAGE; saveProgress(); showSettingsDlg(); }
  else if (b.id === 'dReset') { progress = freshProgress(); settings.kat = 1; settings.lig = 0; paintPurse(); applySet(); saveProgress(); saveSettings(); applySet(); render(); showSettingsDlg(); }
  else if (b.id === 'dInci') { addInci(20); showShopDlg(); }
  else if (b.id === 'dNext') nextRound();
  else if (b.id === 'dAgain') startGame();
  else if (b.id === 'dSet') { settings.lig = 0; showSettingsDlg(); }
});
ov.addEventListener('click', e => { if (e.target === ov && dlgKind !== 'round') backDlg(); });
// Dil değişince seçim kaydedilir ve sayfa yeniden yüklenir; süren oyun kaldığı yerden devam eder.
sheet.addEventListener('change', e => { if (e.target.id === 'dLang') { settings.lang = e.target.value; saveSettings(); saveGame(); track('dil', { id: settings.lang }); location.reload(); } });
sheet.addEventListener('toggle', e => { if (e.target.id === 'dMore') ui.moreOpen = e.target.open; }, true);
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (cineOn) { if (cineEl.onclick) cineEl.onclick(); } else if (!ov.hidden && dlgKind !== 'round') backDlg(); });
$('#bRules').addEventListener('click', showRulesDlg);
$('#bNew').addEventListener('click', () => { settings.lig = 0; showSettingsDlg(); });
$('#bShop').addEventListener('click', showShopDlg);
$('#bProf').addEventListener('click', showProfileDlg);
$('#bAct').addEventListener('click', humanAct);
$('#bBuy').addEventListener('click', buyClick);
$('#bBlind').addEventListener('click', blindClick);
$('#bSwap').addEventListener('click', swapClick);
$('#bHint').addEventListener('click', hint);
$('#bTime').addEventListener('click', moreTime);
$('#bFit').addEventListener('click', () => refit(true));
$('#bTam').addEventListener('click', () => tamSet(!document.body.classList.contains('tam')));

// ---------- Elden seçme ve sürükleme ----------
let drag = null;
function ghostShow(id) {
  const w = Math.max(54, Math.min(112, S * view.sc));
  ghostEl.style.width = w + 'px'; ghostEl.style.height = '';   // yükseklik taş biçimine göre (üçgen, kare, altıgen, dikdörtgen)
  ghostEl.innerHTML = handSvg(id, true); ghostEl.hidden = false; ghostEl.style.opacity = 1;
  ui.spots = lvl2() ? candidates(G).map(c => ({ i: c[0], j: c[1], t: c[2] })) : [];
}
function ghostMove(e) {
  const lift = e.pointerType === 'mouse' ? 0 : 58, w = ghostEl.offsetWidth, h = ghostEl.offsetHeight;
  const gx = e.clientX, gy = e.clientY - lift;
  ghostEl.style.transform = 'translate(' + (gx - w / 2) + 'px,' + (gy - h / 2) + 'px)';
  const [bx, by] = toBoard(gx, gy);
  let best = null, bd = S * 0.75;
  for (const m of (lvl2() ? ui.spots : ui.selMoves)) { const [cx, cy] = centroid(cellPts(m.i, m.j, m.t)); const d = Math.hypot(cx - bx, cy - by); if (d < bd) { bd = d; best = K(m.i, m.j, m.t); } }
  ghostEl.style.opacity = (best && !lvl2()) ? 0.25 : 1;
  if (best !== ui.hot) { ui.hot = best; renderCands(); }
}
handEl.addEventListener('pointerdown', e => {
  const el = e.target.closest('.ht,.hs'); if (!el || !canPlace()) return;   // .hs: taşın ıstakadaki yeri; kalkmış (seçili) taş masaya dokunmayı engellemez
  drag = { id: +el.dataset.id, sx: e.clientX, sy: e.clientY, on: false, pid: e.pointerId, el };
  try { el.setPointerCapture(e.pointerId); } catch (err) {}
});
handEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  if (!drag.on && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 10) { drag.on = true; select(drag.id, true); ghostShow(drag.id); }
  if (drag.on) ghostMove(e);
});
function endDrag(e, cancel) {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag; drag = null; ghostEl.hidden = true;
  if (cancel) { ui.hot = null; renderCands(); return; }
  if (d.on) { if (ui.hot) humanPlace(ui.hot); }
  else select(d.id);
}
handEl.addEventListener('pointerup', e => endDrag(e, false));
handEl.addEventListener('pointercancel', e => endDrag(e, true));
handEl.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest('.ht'); if (!el) return;
  e.preventDefault(); const id = +el.dataset.id; select(id);
  const again = handEl.querySelector('.ht[data-id="' + id + '"]'); if (again) again.focus();
});
handEl.addEventListener('click', e => {
  if (e.target.closest('#bReveal')) { ui.viewer = G.turn; render(); }
});

// ---------- Masa: dokunma, kaydırma, yakınlaştırma ----------
const ptrs = new Map(); let ges = null;
function pinchDist() { const a = [...ptrs.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
svg.addEventListener('pointerdown', e => {
  try { svg.setPointerCapture(e.pointerId); } catch (err) {}
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) ges = { sx: e.clientX, sy: e.clientY, cx: view.cx, cy: view.cy, moved: false };
  else if (ptrs.size === 2 && ges) { ges.moved = true; ges.d = pinchDist(); ges.sc = view.sc; userMoved(); }
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId) || !ges) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) {
    const dx = e.clientX - ges.sx, dy = e.clientY - ges.sy;
    if (!ges.moved && Math.hypot(dx, dy) > 8) { ges.moved = true; userMoved(); }
    if (ges.moved) { view.cx = ges.cx - dx / view.sc; view.cy = ges.cy - dy / view.sc; applyView(); }
  } else if (ptrs.size === 2 && ges.d) {
    view.sc = Math.max(0.2, Math.min(1.6, ges.sc * pinchDist() / ges.d)); applyView();
  }
});
function boardUp(e, cancel) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size === 0) {
    const g = ges; ges = null;
    if (g && !g.moved && !cancel) {
      const el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest && el.closest('[data-cell]');
      if (c) humanPlace(c.dataset.cell);
    }
  } else if (ptrs.size === 1 && ges) {
    const p = [...ptrs.values()][0]; ges.sx = p.x; ges.sy = p.y; ges.cx = view.cx; ges.cy = view.cy; ges.d = 0;
  }
}
svg.addEventListener('pointerup', e => boardUp(e, false));
svg.addEventListener('pointercancel', e => boardUp(e, true));
svg.addEventListener('wheel', e => {
  e.preventDefault(); userMoved();
  view.sc = Math.max(0.2, Math.min(1.6, view.sc * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); applyView();
}, { passive: false });
svg.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.cell) { e.preventDefault(); humanPlace(e.target.dataset.cell); }
});

if (window.ResizeObserver) {
  let lastW = 0;
  new ResizeObserver(() => {
    if (!G) return;
    if (ui.userView) applyView(); else { Object.assign(view, fitTarget()); applyView(); }
    const w = handEl.clientWidth; if (w !== lastW) { lastW = w; renderHand(); }
  }).observe(boardEl);
}

// ---------- Android geri tuşu ----------
// Açık pencereyi kapatır, yoksa seçimi bırakır, o da yoksa uygulamayı arka plana alır (oyun kayıtlıdır).
(function () {
  const A = native('App'); if (!A || !A.addListener) return;
  try {
    A.addListener('backButton', () => {
      if (cineOn) { if (cineEl.onclick) cineEl.onclick(); return; }   // sahne geçilir; reklam geçilemez
      if (!ov.hidden && dlgKind !== 'round') { backDlg(); return; }
      if (ov.hidden && G && (ui.sel != null || ui.msel.length)) { clearSel(); render(); return; }
      if (A.minimizeApp) A.minimizeApp();
    });
  } catch (err) {}
})();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hidAt = Date.now(); saveGame(); }
  else if (hidAt) { const d = Date.now() - hidAt; hidAt = 0; awayCharge(d); }
});
window.addEventListener('pagehide', saveGame);
// İlk dokunuşta ses motoru açılır (tarayıcılar kullanıcı dokunmadan ses başlatmaz).
document.addEventListener('pointerdown', () => { audio(); }, { once: true, passive: true });

// Uzun dillerde üst şerit sığmazsa oyunun adı gizlenir, amblem kalır; kese hiçbir zaman kesilmez.
// Üst şerit tek satırdır (kullanıcı, 22 Kasım 2026: "menüyü ikinci satıra geçirme"). Sığmazsa adım adım sıkışır:
// 1 logo yazısı gizlenir, 2 menü yazısı simgenin altına iner, 3 logo simgesi de gizlenir, 4 yalnız simgeler kalır (adlar ekran okuyucuda ve dokununca ipucu olarak durur).
const TOP_FIT = ['t1', 't2', 't3', 't4', 't5'];   // 5: kesedeki sayılar kısalır (9,9 Mn gibi)
const fmtKisa = n => { try { return n >= 1e4 ? new Intl.NumberFormat(I18N.locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n) : fmt(n); } catch (err) { return fmt(n); } };
function fitTop() {
  const top = document.querySelector('.top'), over = () => top.scrollWidth > top.clientWidth + 1 || [...top.querySelectorAll('.tnav span')].some(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1);
  top.classList.remove(...TOP_FIT); $('#akceN').textContent = fmt(progress.akce); $('#inciN').textContent = progress.inci;
  for (let i = 0; i < TOP_FIT.length && over(); i++) { top.classList.add(TOP_FIT[i]); if (TOP_FIT[i] === 't5') { $('#akceN').textContent = fmtKisa(progress.akce); $('#inciN').textContent = fmtKisa(progress.inci); } }
}
window.addEventListener('resize', fitTop);
window.addEventListener('resize', () => { if (G && document.body.classList.contains('tam')) { renderHand(); refit(); } });
// index.html içindeki sabit metinler seçili dile çevrilir.
function applyStatic() {
  [['#bNew', 'Yeni oyun'], ['#bProf', 'Profil'], ['#bRules', 'Kurallar']].forEach(q => { const t = tx(q[1]); $(q[0] + ' span').textContent = t; $(q[0]).title = t; $(q[0]).setAttribute('aria-label', t); }); $('.tnav').setAttribute('aria-label', tx('Ana menü')); $('#bFit').textContent = tx('Masayı sığdır'); { const tb = $('#bTam'), l = tx(document.body.classList.contains('tam') ? 'Küçült' : 'Ekranı kapla'); tb.querySelector('b').textContent = l; tb.title = l; tb.setAttribute('aria-label', l); }
  $('#bTime').innerHTML = '+' + INCI.timeSec + ' ' + tx('sn') + '<span class="cost"><i class="inci"></i> ' + INCI.time + '</span>';
  fitTop();
  $('#shopL').textContent = tx('Mağaza'); $('#bShop').setAttribute('aria-label', tx('Mağazayı aç: akçe ve inci')); svg.setAttribute('aria-label', tx('Oyun masası')); marketEl.setAttribute('aria-label', tx('Pazar'));
}

// ---------- Başlat ----------
function start(data) {
  let lostNote = '';
  let first = true;   // ilk açılış: oyuncu alıştırma moduyla başlar
  let oldKat = true;
  try { const s = JSON.parse(localStorage.getItem('cintemani-ayar') || 'null'); if (s && s.mode) { oldKat = s.kat != null; settings = Object.assign(settings, s); first = false; } } catch (err) {}
  if (settings.tam) tamSet(true);   // tam ekran tercihi kalır; sistemin tam ekranı yeniden dokununca açılır
  if (first) settings.train = true;
  tasDoku(); loadProgress(); setTimeout(agBaslat, 0); loadShapes(); applySet(); applyStatic(); paintPurse(); loadStats(); track('ac');
  if (!katOpen(settings.kat) || (settings.seviye && !oldKat)) settings.kat = progress.kmax;   // 4 seviyeli düzenden gelen ayar: açık en üst seviye
  delete settings.seviye; delete settings.sure; delete settings.level;
  settings.lig = 0;
  if (data && data.G && data.G.players && data.G.motifs) {
    G = data.G; if (data.settings) settings = data.settings; applySet();
    if (!G.clock) { G.clock = G.players.map(() => 0); G.turnMs = 0; }
    resetUi(); ui.note = '';
    render(); refit(true);
    if (G.phase !== 'play') showRoundDlg(); else proceed();
  } else {
    const saved = loadGame();
    const lost = !saved && forfeitOpen('kayit');   // başlamış seviyeli oyunun kaydı yok ya da bozuk: bırakılmış sayılır
    if (saved) {
      G = saved.G; gen++; applySet();
      if (!G.clock) { G.clock = G.players.map(() => 0); G.turnMs = 0; }
      resetUi(); ui.note = tx('Oyun kaldığı yerden devam ediyor.');
      const now = performance.now(), mk = saved.mk || {};
      G.market.forEach(id => { if (mk[id] != null) { ui.mPrev.push(id); ui.mReveal[id] = now + mk[id]; } });
      if (saved.t != null && rulesOf(G).timer && isMyTurn()) { tKey = turnKey(); tLeft = Math.max(1500, saved.t); tLast = now; tGrace = saved.g != null ? saved.g : GRACE_MS; }
      render(); refit(true);
      awayCharge(nowMs() - saved.at);   // uygulama kapalıyken geçen süre: bekleme payından sonrası hamle süresinden düşer
      if (G.phase !== 'play') showRoundDlg(); else proceed();
    } else if (first && !CFG.NO_TOUR) { startGame(true); saveSettings(); showTour(0); }   // ilk açılış: arkada alıştırma oyunu, önde kısa tur
    else if (settings.train) startGame();
    else { startGame(true); showSettingsDlg(); }   // seviyeli oyun ücretli: açılışta kendiliğinden başlamaz, oyuncu seçer
    lostNote = (saveWarn ? tx('Kayıt değiştirilmiş ya da bozulmuş görünüyor: son sağlam kayda dönüldü.') + ' ' : '') + (lost ? FORFEIT_NOTE() : '');
    // Ölçüm servisi bağlıysa ve henüz sorulmadıysa paylaşım onayı istenir (ilk açılışta değil: önce oyun tanıtılır).
    if (canShare() && settings.share == null && !first) { afterConsent = ov.hidden ? null : dlgKind === 'settings' ? showSettingsDlg : dlgKind === 'round' ? showRoundDlg : null; showConsentDlg(); }
  }
  if (typeof lostNote === 'string' && lostNote) { ui.note = lostNote + (ui.note ? ' ' + ui.note : ''); renderControls(); }
  saatAl(); kulupSync(); cdSettle();   // çevrimiçi ve üyeyse çevrimdışı kese hesaba geçer
  window.TINTEMA_HAZIR = 1;
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ G: JSON.parse(JSON.stringify(G)), settings }));
}
// Açılış: önce açılış sahnesi, ardından oyun. Yarıda kalmış oyun verisiyle yeniden yüklenince (geliştirme) sahne atlanır.
function boot(data) {
  if (data && data.G) { start(data); return; }
  opening(() => { booting = true; try { start(data); } finally { booting = false; } });
}
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});
