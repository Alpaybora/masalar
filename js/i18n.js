'use strict';
// Dil sistemi. Türkçe metin hem kaynak hem anahtardır: tx('Yeni oyun') seçili dildeki karşılığını, yoksa Türkçesini verir.
// {0}, {1} yer tutucularına sırayla değerler konur. Çeviriler www/js/lang/<kod>.js dosyalarındadır; her biri LANGS'a bir sözlük ekler.
// Dil açılışta belirlenir (kayıtlı seçim, yoksa telefonun dili); değiştirince sayfa yeniden yüklenir.
const LANGS = {};
// kod, kendi dilindeki adı, sayı ve tarih biçimi, sağdan sola mı
// 30 Kasım 2026: ortak depoda yalnız Türkçe ve İngilizce (öteki diller en sona kalır; satırlar LANG_SONRA'da).
const LANG_LIST = [['tr', 'Türkçe', 'tr-TR'], ['en', 'English', 'en-US']];
const LANG_SONRA = [
  ['tr', 'Türkçe', 'tr-TR'], ['en', 'English', 'en-US'], ['de', 'Deutsch', 'de-DE'], ['fr', 'Français', 'fr-FR'], ['es', 'Español', 'es-ES'],
  ['pt', 'Português', 'pt-BR'], ['it', 'Italiano', 'it-IT'], ['ru', 'Русский', 'ru-RU'], ['ar', 'العربية', 'ar-u-nu-latn', true],
  ['he', 'עברית', 'he-IL', true], ['fa', 'فارسی', 'fa-IR-u-nu-latn', true],
  ['zh', '简体中文', 'zh-CN'], ['zh-TW', '繁體中文', 'zh-TW'], ['ja', '日本語', 'ja-JP'], ['ko', '한국어', 'ko-KR'], ['hi', 'हिन्दी', 'hi-IN'], ['id', 'Bahasa Indonesia', 'id-ID'],
  ['af', 'Afrikaans', 'af-ZA'], ['sq', 'Shqip', 'sq-AL'], ['az', 'Azərbaycanca', 'az-AZ'],
  ['be', 'Беларуская', 'be-BY'], ['bs', 'Bosanski', 'bs-BA'], ['bg', 'Български', 'bg-BG'],
  ['cs', 'Čeština', 'cs-CZ'], ['da', 'Dansk', 'da-DK'], ['hy', 'Հայերեն', 'hy-AM'],
  ['et', 'Eesti', 'et-EE'], ['nl', 'Nederlands', 'nl-NL'], ['fi', 'Suomi', 'fi-FI'],
  ['ka', 'ქართული', 'ka-GE'], ['hr', 'Hrvatski', 'hr-HR'], ['is', 'Íslenska', 'is-IS'],
  ['kk', 'Қазақша', 'kk-KZ'], ['lv', 'Latviešu', 'lv-LV'], ['lt', 'Lietuvių', 'lt-LT'],
  ['hu', 'Magyar', 'hu-HU'], ['mk', 'Македонски', 'mk-MK'], ['ms', 'Bahasa Melayu', 'ms-MY'],
  ['no', 'Norsk', 'no-NO'], ['uz', "O'zbek", 'uz-UZ'], ['pl', 'Polski', 'pl-PL'],
  ['ro', 'Română', 'ro-RO'], ['sr', 'Српски', 'sr-RS'], ['sr-ME', 'Crnogorski', 'sr-ME'],
  ['sk', 'Slovenčina', 'sk-SK'], ['sl', 'Slovenščina', 'sl-SI'], ['ta', 'தமிழ்', 'ta-IN'],
  ['uk', 'Українська', 'uk-UA'], ['el', 'Ελληνικά', 'el-GR'], ['ga', 'Gaeilge', 'ga-IE']
];
// Telefonun dil kodundan oyun diline: Geleneksel Çince (Tayvan, Hong Kong, Makao, Hant) ayrı dildir; İbranicenin eski kodu iw'dir.
function langFromTag(tag) {
  const t = String(tag || 'tr').toLowerCase().replace(/_/g, '-'), b = t.split('-')[0];
  if (b === 'zh') return /-(tw|hk|mo|hant)\b/.test(t) ? 'zh-TW' : 'zh';
  return b === 'iw' ? 'he' : b;
}
const I18N = { lang: 'tr', locale: 'tr-TR', rtl: false, want: null };
(function () {
  try { const s = JSON.parse(localStorage.getItem('cintemani-ayar') || 'null'); if (s && s.lang) I18N.want = s.lang; } catch (err) {}
  if (!I18N.want) I18N.want = langFromTag(typeof navigator !== 'undefined' && navigator.language);
})();
// Dil dosyaları yüklendikten sonra çağrılır: istenen dil yoksa İngilizce, o da yoksa Türkçe.
function initLang() {
  const has = c => c === 'tr' || (!!LANGS[c] && LANG_LIST.some(r => r[0] === c));
  const code = has(I18N.want) ? I18N.want : has('en') ? 'en' : 'tr', row = LANG_LIST.find(r => r[0] === code) || LANG_LIST[0];
  I18N.lang = code; I18N.locale = row[2]; I18N.rtl = !!row[3];
  if (typeof document !== 'undefined') { document.documentElement.lang = code; document.documentElement.dir = I18N.rtl ? 'rtl' : 'ltr'; }
}
function tx(s) {
  // Çevirisi eksik metin için sıra: seçili dil, İngilizce, Türkçe kaynak.
  const d = LANGS[I18N.lang], e = I18N.lang !== 'tr' ? LANGS.en : null; let out = d && d[s] != null ? d[s] : e && e[s] != null ? e[s] : s;
  for (let i = 1; i < arguments.length; i++) out = out.split('{' + (i - 1) + '}').join(arguments[i]);
  return out;
}
