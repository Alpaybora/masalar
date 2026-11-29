// Çekirdek metinlerinin çeviri denetimi. Çekirdek dosyalarındaki bütün tx('…') anahtarlarının İngilizcesi moduller/cekirdek/dosyalar/lang/en.js içinde
// olmalıdır (yeni metinler yalnız Türkçe ve İngilizce yazılır; öteki dillerde eksik kalan İngilizceye düşer). Her dil dosyası okunabilmeli, yer tutucuları
// ({0}, {1}) kaynakla aynı olmalıdır. Kullanım: node test/dil-test.js
'use strict';
const fs = require('fs'), path = require('path'), D = path.join(__dirname, '..', 'moduller', 'cekirdek', 'dosyalar'), L = path.join(D, 'lang');
let kotu = 0; const bak = (ok, ad, ek) => { if (!ok) kotu++; console.log((ok ? 'tamam  ' : 'SORUN  ') + ad + (ek ? ' · ' + ek : '')); };
const coz = (s, t) => s.replace(/\\n/g, '\n').replace(new RegExp('\\\\' + t, 'g'), t).replace(/\\\\/g, '\\');
const anahtar = new Map();
for (const f of fs.readdirSync(D).filter(f => f.endsWith('.js'))) {
  const s = fs.readFileSync(path.join(D, f), 'utf8');
  for (const m of s.matchAll(/\btx\(\s*'((?:[^'\\]|\\.)*)'/g)) anahtar.set(coz(m[1], "'"), f);
  for (const m of s.matchAll(/\btx\(\s*"((?:[^"\\]|\\.)*)"/g)) anahtar.set(coz(m[1], '"'), f);
}
const oku = f => { let kod = null, d = null; new Function('addLang', fs.readFileSync(path.join(L, f), 'utf8'))((c, x) => { kod = c; d = x; }); return { kod, d }; };
const dosyalar = fs.readdirSync(L).filter(f => f.endsWith('.js')).sort(), tut = s => (String(s).match(/\{\d\}/g) || []).sort().join();
let en = {}, bozuk = [], okunmayan = [];
for (const f of dosyalar) {
  let r; try { r = oku(f); } catch (e) { okunmayan.push(f + ': ' + e.message); continue; }
  if (!r.d || r.kod !== f.slice(0, -3)) { okunmayan.push(f + ': addLang kodu dosya adıyla aynı değil'); continue; }
  if (f === 'en.js') en = r.d;
  for (const k in r.d) for (const v of [].concat(r.d[k])) if (tut(v) !== tut(k)) bozuk.push(f + ' ' + JSON.stringify(k).slice(0, 60));
}
bak(!okunmayan.length, dosyalar.length + ' dil dosyası okunur', okunmayan.join('; '));
const eksik = [...anahtar].filter(([k]) => !(k in en));
bak(!eksik.length, 'çekirdekteki ' + anahtar.size + ' metnin İngilizcesi var', eksik.map(([k, f]) => f + ': ' + JSON.stringify(k).slice(0, 80)).join('\n         '));
bak(!bozuk.length, 'yer tutucular kaynakla aynı', bozuk.slice(0, 8).join('; '));
const liste = require(path.join(D, 'i18n.js')).LANG_LIST.map(r => r[0]).filter(c => c !== 'tr'), yok = liste.filter(c => !dosyalar.includes(c + '.js')), fazla = dosyalar.filter(f => !liste.includes(f.slice(0, -3)));
bak(!yok.length && !fazla.length, 'dil listesi (i18n.js) ile dosyalar aynı', (yok.length ? 'dosyası yok: ' + yok : '') + (fazla.length ? ' listede yok: ' + fazla : ''));
console.log(kotu ? kotu + ' sorun var.' : 'Çeviri denetimi temiz.'); process.exit(kotu ? 1 : 0);
