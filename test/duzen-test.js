// Düzen sınaması: masa oyunlarının üst satırı tavlalardaki kuralların kendisidir (kullanıcı kararı, 30 Kasım 2026).
// Yanında tavlalar deposu duruyorsa (../tavlalar) kit/gorunum.css'in alınan bölümleri (0, 1, 2, 3, 5, 7) ortak-duzen.css içinde aynen var mı diye bakar;
// tavlalar ilerlediyse hangi bölümün ayrıştığını söyler. Depo yoksa yalnız dosyanın kendi içini denetler. Kullanım: node test/duzen-test.js
'use strict';
const fs = require('fs'), path = require('path'), K = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(K, 'moduller', 'duzen', 'dosyalar', 'ortak-duzen.css'), 'utf8'), js = fs.readFileSync(path.join(K, 'moduller', 'duzen', 'dosyalar', 'masa-duzen.js'), 'utf8');
let kotu = 0; const bak = (ok, ad, ek) => { if (!ok) kotu++; console.log((ok ? 'tamam  ' : 'SORUN  ') + ad + (ek ? ' · ' + ek : '')); };
bak(/\.scores\.ust\{grid-template-columns:auto minmax\(0,1fr\) auto/.test(css), 'üst satır üç sütun: kart | menü | kart (.scores.ust)');
bak(/sc\.insertBefore\(top, c1\)/.test(js) && /classList\.add\('ust'\)/.test(js), 'masa-duzen.js üst şeridi puan kutularının arasına taşır');
bak(/\.chip\.avx/.test(css) && /classList\.toggle\('avx'/.test(js), 'ayrı çizilen avatar için uyarlama (.avx)');
bak(!/display:contents/.test(css) && !/Kullanıcı düzeni \(masalar 9/.test(css), 'eski düzenin (bölüm 8) kuralları kalmadı');
bak((css.match(/\{/g) || []).length === (css.match(/\}/g) || []).length, 'süslü ayraçlar dengeli');
const g = path.join(K, '..', 'tavlalar', 'kit', 'gorunum.css');
if (fs.existsSync(g)) {
  const t = fs.readFileSync(g, 'utf8'), bol = n => { const i = t.indexOf('/* ---------- ' + n + '.'); if (i < 0) return null; const j = t.indexOf('/* ---------- ', i + 10); return t.slice(i, j < 0 ? t.length : j); };
  const say = s => s.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('/*') && !/^\.actions|^@media not all and \(min-aspect-ratio:4\/3\) and \(min-width:540px\)\{$|^\}$/.test(l));
  const var_ = new Set(css.split('\n').map(l => l.trim()));
  for (const n of [0, 1, 2, 3, 5, 7]) { const b = bol(n); if (!b) { bak(false, 'tavlalar bölüm ' + n + ' bulunamadı'); continue; } const eksik = say(b).filter(l => !var_.has(l)); bak(!eksik.length, 'tavlalar bölüm ' + n + ' ortak düzende aynen var', eksik.slice(0, 3).join(' | ').slice(0, 200)); }
} else console.log('atlandı  tavlalar deposu yanında değil; bölüm karşılaştırması yapılmadı');
console.log(kotu ? kotu + ' sorun var.' : 'Düzen sınaması temiz.'); process.exit(kotu ? 1 : 0);
