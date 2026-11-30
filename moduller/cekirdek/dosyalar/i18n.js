'use strict';
// Oyun Çekirdeği · dil sistemi. Çintemani'nin dosya düzeni ile Oyun2'nin çoğul ve sabit metin çevirisi birleştirildi.
// Türkçe metin hem kaynak hem anahtardır: tx('Yeni oyun') seçili dildeki karşılığını, yoksa İngilizcesini, o da yoksa Türkçesini verir.
// {0}, {1} yer tutucularına değerler konur: tx('el {0}/{1}', 2, 3) ya da tx('el {0}/{1}', [2, 3]).
// Sözlükte değer bir diziyse çoğul biçimleridir; ilk sayıya göre seçilir (Lehçe ve Rusça üç, Arapça dört biçim).
// Çeviriler iki yerde durur: kit/lang/<kod>.js (her oyunda ortak arayüz) ve game/lang/<kod>.js (o oyuna özel metin).
// İkisi de LANGS[kod] sözlüğüne Object.assign ile eklenir. Dil değişince sayfa yeniden yüklenir.
const LANGS = {};
// kod, kendi dilindeki adı, sayı ve tarih biçimi, sağdan sola mı
// 30 Kasım 2026 kararı (kullanıcı: "ortak klasörden Türkçe İngilizce dışındaki dilleri kaldır"): ortak çekirdek yalnız Türkçe ve İngilizce taşır.
// Öteki diller en sona kalır; geri gelince satırları LANG_SONRA'dan LANG_LIST'e taşınır (biçim ve sağdan sola bilgisi orada duruyor).
const LANG_LIST = [['tr', 'Türkçe', 'tr-TR'], ['en', 'English', 'en-US']];
const LANG_SONRA = [
  ['tr', 'Türkçe', 'tr-TR'], ['en', 'English', 'en-US'], ['de', 'Deutsch', 'de-DE'], ['fr', 'Français', 'fr-FR'], ['es', 'Español', 'es-ES'],
  ['pt', 'Português', 'pt-BR'], ['it', 'Italiano', 'it-IT'], ['nl', 'Nederlands', 'nl-NL'], ['pl', 'Polski', 'pl-PL'], ['ru', 'Русский', 'ru-RU'],
  ['ar', 'العربية', 'ar-u-nu-latn', true], ['he', 'עברית', 'he-IL', true], ['zh', '中文', 'zh-CN'], ['ja', '日本語', 'ja-JP'], ['ko', '한국어', 'ko-KR'],
  ['hi', 'हिन्दी', 'hi-IN'], ['id', 'Bahasa Indonesia', 'id-ID'],
  // 28 Kasım 2026'da eklenen diller (kullanıcı listesi). Çekirdek arayüz çevrilidir; kalan metinler İngilizceye düşer.
  ['af', 'Afrikaans', 'af-ZA'], ['az', 'Azərbaycanca', 'az-AZ'], ['be', 'Беларуская', 'be-BY'], ['bg', 'Български', 'bg-BG'],
  ['bs', 'Bosanski', 'bs-BA'], ['cnr', 'Crnogorski', 'sr-Latn-ME'], ['cs', 'Čeština', 'cs-CZ'], ['da', 'Dansk', 'da-DK'],
  ['el', 'Ελληνικά', 'el-GR'], ['et', 'Eesti', 'et-EE'], ['fa', 'فارسی', 'fa-IR', true], ['fi', 'Suomi', 'fi-FI'],
  ['ga', 'Gaeilge', 'ga-IE'], ['hr', 'Hrvatski', 'hr-HR'], ['hu', 'Magyar', 'hu-HU'], ['hy', 'Հայերեն', 'hy-AM'],
  ['is', 'Íslenska', 'is-IS'], ['ka', 'ქართული', 'ka-GE'], ['kk', 'Қазақша', 'kk-KZ'], ['lt', 'Lietuvių', 'lt-LT'],
  ['lv', 'Latviešu', 'lv-LV'], ['mk', 'Македонски', 'mk-MK'], ['ms', 'Bahasa Melayu', 'ms-MY'], ['no', 'Norsk', 'nb-NO'],
  ['ro', 'Română', 'ro-RO'], ['sl', 'Slovenščina', 'sl-SI'], ['sq', 'Shqip', 'sq-AL'], ['sr', 'Српски', 'sr-RS'],
  ['sv', 'Svenska', 'sv-SE'], ['ta', 'தமிழ்', 'ta-IN'], ['uk', 'Українська', 'uk-UA'], ['uz', 'Oʻzbekcha', 'uz-UZ']
];
const I18N = { lang: 'tr', locale: 'tr-TR', rtl: false, want: null, plural: n => (n === 1 ? 0 : 1) };
function addLang(code, dict) { LANGS[code] = Object.assign(LANGS[code] || {}, dict); }
(function () {
  const id = (typeof window !== 'undefined' && window.GAMECFG && window.GAMECFG.id) || 'oyun';
  try { const s = JSON.parse(localStorage.getItem(id + '-ayar') || 'null'); if (s && s.lang) I18N.want = s.lang; } catch (err) {}
  if (!I18N.want) I18N.want = String((typeof navigator !== 'undefined' && navigator.language) || 'tr').toLowerCase().split('-')[0];
  if (I18N.want === 'iw') I18N.want = 'he';   // eski Android cihazlar İbraniceyi 'iw' diye bildirir
  if (I18N.want === 'nb' || I18N.want === 'nn') I18N.want = 'no';   // Norveççenin iki yazı biçimi de tek dosyada
  if (I18N.want === 'in') I18N.want = 'id';   // eski Android Endonezceyi 'in' diye bildirir
})();
const PLURALS = (function () {
  const slav = n => (n % 10 === 1 && n % 100 !== 11) ? 0 : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? 1 : 2;
  return {
    pl: n => n === 1 ? 0 : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? 1 : 2,
    ru: slav,
    ar: n => n === 1 ? 0 : n === 2 ? 1 : (n === 0 || (n % 100 >= 3 && n % 100 <= 10)) ? 2 : 3,
    fr: n => n < 2 ? 0 : 1, pt: n => n < 2 ? 0 : 1,
    uk: slav, be: slav, hr: slav, bs: slav, sr: slav, cnr: slav,
    cs: n => n === 1 ? 0 : (n >= 2 && n <= 4) ? 1 : 2,
    lt: n => (n % 10 === 1 && (n % 100 < 11 || n % 100 > 19)) ? 0 : (n % 10 >= 2 && (n % 100 < 11 || n % 100 > 19)) ? 1 : 2,
    lv: n => (n % 10 === 1 && n % 100 !== 11) ? 0 : n !== 0 ? 1 : 2,
    ro: n => n === 1 ? 0 : (n === 0 || (n % 100 > 0 && n % 100 < 20)) ? 1 : 2
  };
})();
// Dil dosyaları yüklendikten sonra çağrılır: istenen dil yoksa İngilizce, o da yoksa Türkçe.
function initLang() {
  const has = c => c === 'tr' || (!!LANGS[c] && LANG_LIST.some(r => r[0] === c));
  const code = has(I18N.want) ? I18N.want : has('en') ? 'en' : 'tr', row = LANG_LIST.find(r => r[0] === code) || LANG_LIST[0];
  I18N.lang = code; I18N.locale = row[2]; I18N.rtl = !!row[3]; I18N.plural = PLURALS[code] || (n => (n === 1 ? 0 : 1));
  if (typeof document !== 'undefined') { document.documentElement.lang = code; document.documentElement.dir = I18N.rtl ? 'rtl' : 'ltr'; }
}
function tx(s) {
  const p = Array.isArray(arguments[1]) ? arguments[1] : Array.prototype.slice.call(arguments, 1);
  const d = LANGS[I18N.lang], e = I18N.lang !== 'tr' ? LANGS.en : null;
  let out = d && d[s] != null ? d[s] : e && e[s] != null ? e[s] : s;
  if (Array.isArray(out)) { const n = p.find(x => typeof x === 'number'); out = out[Math.min(out.length - 1, n === undefined ? out.length - 1 : I18N.plural(Math.abs(n)))]; }
  for (let i = 0; i < p.length; i++) out = out.split('{' + i + '}').join(p[i]);
  return out;
}
// index.html içindeki sabit metinleri (düğmeler, başlıklar, aria-label) seçili dile çevirir. Anahtar, sayfadaki Türkçe metnin kendisidir.
function translateStatic(root) {
  if (I18N.lang === 'tr' || typeof document === 'undefined') return;
  const walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const tag = n.parentNode && n.parentNode.nodeName;
    if (tag === 'SCRIPT' || tag === 'STYLE') continue;
    const raw = n.nodeValue.trim(), key = raw.replace(/\s+/g, ' ');
    if (key) { const t = tx(key); if (t !== key) n.nodeValue = n.nodeValue.replace(raw, t); }
  }
  for (const el of (root || document).querySelectorAll('[aria-label],[title],[placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) {
    const v = el.getAttribute(a); if (v) { const t = tx(v); if (t !== v) el.setAttribute(a, t); }
  }
}
// Sağdan sola dillerde "+5", "−3", "×2" gibi işaretli sayılar ters dizilmesin ("5+" olmasın): işaretin önüne LRM konur.
function fixSignedNumbers() {
  if (!I18N.rtl || typeof document === 'undefined') return;
  const RX = /(^|[^\d‎])([+\-−×]\d)/g;
  const fix = n => {
    if (n.nodeType === 3) { const v = n.nodeValue, w = v.replace(RX, '$1‎$2'); if (w !== v) n.nodeValue = w; }
    else if (n.nodeType === 1 && n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE') for (let c = n.firstChild; c; c = c.nextSibling) fix(c);
  };
  new MutationObserver(ms => ms.forEach(m => m.type === 'characterData' ? fix(m.target) : m.addedNodes.forEach(fix)))
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  fix(document.body);
}
if (typeof module !== 'undefined') module.exports = { LANGS, LANG_LIST, LANG_SONRA, I18N, addLang, initLang, tx };
