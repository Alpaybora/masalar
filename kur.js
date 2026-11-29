#!/usr/bin/env node
// MASALAR · kurulum betiği. Ortak depodaki modülleri bir masa oyununa kurar ve kurulanı denetler.
//
//   node kur.js <oyun klasörü>             kur (yalnız fark eden dosyalar yazılır)
//   node kur.js <oyun klasörü> --fark      ne değişeceğini göster, hiçbir şey yazma
//   node kur.js <oyun klasörü> --denetle   kurulu ortak dosyalar oyunda elle değişmiş mi, ortak depo ilerlemiş mi (değişmişse çıkış kodu 1)
//   node kur.js <oyun klasörü> --al <yol>  oyunda düzenlenmiş bir ortak dosyayı ortak depoya geri al (yol: oyundaki hedef yolu)
//   node kur.js --hepsi <üst klasör>       oyunlar.json içindeki, üst klasörde bulunan bütün oyunlara uygula (öteki bayraklarla birlikte)
//   Bayraklar: --zorla (oyunda farklı ya da elle değişmiş dosyanın üstüne yaz), --komutsuz (kurulum sonrası komutları çalıştırma)
//
// Oyun, kök klasöründeki masalar.json ile ne istediğini söyler:
//   { "oyun": "izkapan", "yollar": { "kit": "kit", "oyun": "game", "araclar": "tools" },
//     "moduller": { "ag": true, "cekirdek": { "beklet": { "shell.js": "neden bekliyor" } } } }
// Kurulumdan sonra oyunun köküne masalar.kilit.json yazılır: hangi sürüm, hangi dosya, hangi özet. Denetim bu dosyaya göre yapılır.
// Kural: kilit dosyasında adı geçen dosya oyunun içinde elle düzenlenmez. Değişiklik ortak depoda yapılır, sonra bu betikle kurulur (KURALLAR.md).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const KOK = __dirname, MOD = path.join(KOK, 'moduller');
const oku = p => fs.readFileSync(p), ozet = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const json = p => JSON.parse(fs.readFileSync(p, 'utf8')), var_ = p => fs.existsSync(p);
const SURUM = fs.readFileSync(path.join(KOK, 'SURUM'), 'utf8').trim();
const gonderim = () => { try { return cp.execSync('git rev-parse --short HEAD', { cwd: KOK, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return ''; } };

function modul(ad) {
  const d = path.join(MOD, ad), f = path.join(d, 'modul.json'); if (!var_(f)) throw new Error('Böyle bir modül yok: ' + ad + ' (bak: moduller/)');
  const m = json(f); m.ad = ad; m.klasor = path.join(d, 'dosyalar'); return m;
}
// Hedef yolundaki {kit}, {oyun}, {araclar}, {kok} yer tutucuları oyunun masalar.json içindeki yollarla dolar.
function coz(s, A) { return s.replace(/\{(\w+)\}/g, (m, k) => { if (k === 'id') return A.oyun; if (k === 'kok') return '.'; const v = (A.yollar || {})[k]; if (v == null) throw new Error('masalar.json içinde "yollar.' + k + '" yok'); return v; }); }

// Bir oyunun kurulum planı: her ortak dosya için kaynak, hedef ve durum.
function plan(oyunKok) {
  const af = path.join(oyunKok, 'masalar.json'); if (!var_(af)) throw new Error(oyunKok + ' içinde masalar.json yok. Örnek: ornek/masalar.json');
  const A = json(af), kf = path.join(oyunKok, 'masalar.kilit.json'), K = var_(kf) ? json(kf) : { dosyalar: {} }, is = [], komut = [];
  for (const ad of Object.keys(A.moduller || {})) {
    const ayar = A.moduller[ad]; if (!ayar) continue; const m = modul(ad), bek = (ayar && ayar.beklet) || {};
    for (const d of m.dosyalar) {
      const hedef = coz(d.hedef, A).replace(/\\/g, '/'), kay = path.join(m.klasor, d.kaynak), tam = path.join(oyunKok, hedef), ad2 = path.basename(hedef);
      const yeni = oku(kay), oy = ozet(yeni), simdi = var_(tam) ? ozet(oku(tam)) : null, kilit = (K.dosyalar[hedef] || {}).ozet || null;
      let durum;
      if (bek[ad2] || bek[hedef]) durum = 'bekliyor';
      else if (simdi === oy) durum = 'ayni';
      else if (simdi === null) durum = 'yeni';
      else if (kilit && simdi === kilit) durum = 'guncelle';          // oyundaki dosya son kurulumdaki gibi: ortak depo ilerlemiş, güvenle yazılır
      else if (kilit) durum = 'elle';                                 // son kurulumdan sonra oyunun içinde düzenlenmiş
      else durum = 'farkli';                                          // hiç kurulmamış ve oyundaki sürüm ortaktan farklı
      is.push({ modul: ad, hedef, tam, kay, yeni, oy, simdi, kilit, durum, neden: bek[ad2] || bek[hedef] || '' });
    }
    (m.sonra || []).forEach(k => komut.push(coz(k, A)));
  }
  return { A, K, kf, is, komut };
}

function kur(oyunKok, o) {
  const P = plan(oyunKok), say = {}, engel = P.is.filter(i => (i.durum === 'elle' || i.durum === 'farkli') && !o.zorla);
  P.is.forEach(i => { say[i.durum] = (say[i.durum] || 0) + 1; });
  const yaz = (b, t) => console.log('  ' + b.padEnd(10) + t);
  console.log('MASALAR ' + SURUM + ' → ' + P.A.oyun + ' (' + oyunKok + ')');
  P.is.forEach(i => { if (i.durum === 'ayni') return; yaz({ yeni: 'YENİ', guncelle: 'GÜNCEL', elle: 'ELLE', farkli: 'FARKLI', bekliyor: 'BEKLİYOR' }[i.durum], i.hedef + (i.neden ? ' · ' + i.neden : '')); });
  console.log('  özet: ' + ['ayni', 'yeni', 'guncelle', 'bekliyor', 'elle', 'farkli'].filter(k => say[k]).map(k => say[k] + ' ' + ({ ayni: 'aynı', guncelle: 'güncellenecek', elle: 'oyunda elle değişmiş', farkli: 'oyunda farklı (hiç kurulmamış)' }[k] || k)).join(', '));
  if (o.fark) return engel.length ? 1 : 0;
  if (engel.length) {
    console.log('\nKURULMADI. Yukarıdaki ELLE ve FARKLI dosyalar oyunda ortak sürümden farklı. Seçenekler:\n  - Oyundaki değişiklik doğruysa ortak depoya al:  node kur.js ' + oyunKok + ' --al <yol>\n  - Henüz birleştirilemiyorsa masalar.json içinde "beklet" listesine nedeniyle yaz\n  - Ortak sürüm geçerliyse üstüne yaz:  --zorla');
    return 1;
  }
  const dosyalar = {}, bekleyen = {};
  for (const i of P.is) {
    if (i.durum === 'bekliyor') { bekleyen[i.hedef] = i.neden === true ? '' : i.neden; continue; }
    if (i.durum !== 'ayni') { fs.mkdirSync(path.dirname(i.tam), { recursive: true }); fs.writeFileSync(i.tam, i.yeni); }
    dosyalar[i.hedef] = { modul: i.modul, ozet: i.oy };
  }
  const g = gonderim(), kilit = { not: 'Bu dosyayı kur.js yazar. Aşağıdaki dosyalar ortak depodan gelir (github.com/Alpaybora/masalar); oyunun içinde elle düzenlenmez.', surum: SURUM, dosyalar, bekleyen };
  if (g) kilit.gonderim = g;
  const eski = var_(P.kf) ? fs.readFileSync(P.kf, 'utf8') : '', sirali = JSON.stringify(kilit, null, 1) + '\n';
  // Kilit yalnız bu oyunun dosyaları ya da bekleyenleri değişince yeniden yazılır: surum, bu oyuna bir şey kuran son ortak sürümdür.
  // (Başka oyunun modülü için yapılan sürüm artışı bu oyunun deposunda boş bir fark doğurmasın.)
  const cekirdek = s => { try { const j = JSON.parse(s); delete j.gonderim; delete j.surum; return JSON.stringify(j); } catch (e) { return ''; } };
  if (cekirdek(eski) !== cekirdek(sirali)) fs.writeFileSync(P.kf, sirali);
  if (!o.komutsuz) for (const k of P.komut) { console.log('  $ ' + k); try { cp.execSync(k, { cwd: oyunKok, stdio: 'inherit' }); } catch (e) { console.log('  komut başarısız: ' + k); return 1; } }
  console.log('  kuruldu: ' + Object.keys(dosyalar).length + ' dosya' + (Object.keys(bekleyen).length ? ', bekleyen ' + Object.keys(bekleyen).length : ''));
  return 0;
}

function denetle(oyunKok) {
  const P = plan(oyunKok); let kotu = 0;
  console.log('MASALAR ' + SURUM + ' denetim → ' + P.A.oyun);
  if (!var_(P.kf)) { console.log('  kilit dosyası yok: önce kurulum yapılmalı'); return 1; }
  for (const i of P.is) {
    if (i.durum === 'bekliyor') continue;
    if (i.durum === 'elle') { kotu++; console.log('  ELLE     ' + i.hedef + ' · oyunun içinde düzenlenmiş; değişiklik ortak depoda yapılmalı (--al ile geri alınabilir)'); }
    else if (i.durum === 'guncelle') { kotu++; console.log('  ESKİ     ' + i.hedef + ' · ortak depo ilerlemiş; kurulum yeniden yapılmalı'); }
    else if (i.durum !== 'ayni') { kotu++; console.log('  EKSİK    ' + i.hedef + ' · kurulmamış'); }
  }
  const b = P.is.filter(i => i.durum === 'bekliyor'); if (b.length) console.log('  bekleyen ' + b.length + ' dosya (birleştirilmedi): ' + b.map(i => path.basename(i.hedef)).join(', '));
  console.log(kotu ? '  SORUN: ' + kotu + ' dosya' : '  temiz: ' + P.is.filter(i => i.durum === 'ayni').length + ' ortak dosya yerinde');
  return kotu ? 1 : 0;
}

// Oyunda düzenlenmiş bir ortak dosyayı ortak depoya geri alır. Sonra: SURUM artırılır, DEGISIKLIKLER.md yazılır, bütün oyunlara kurulur.
function al(oyunKok, yol) {
  const P = plan(oyunKok), h = yol.replace(/\\/g, '/'), i = P.is.find(x => x.hedef === h || path.basename(x.hedef) === h);
  if (!i) { console.log('Bu yol hiçbir modülün dosyası değil: ' + yol); return 1; }
  if (!var_(i.tam)) { console.log('Oyunda böyle bir dosya yok: ' + i.hedef); return 1; }
  fs.copyFileSync(i.tam, i.kay); console.log('alındı: ' + i.hedef + ' → ' + path.relative(KOK, i.kay).replace(/\\/g, '/'));
  console.log('Şimdi: SURUM dosyasını artır, DEGISIKLIKLER.md içine yaz, sonra  node kur.js --hepsi <üst klasör>');
  return 0;
}

function main() {
  const a = process.argv.slice(2), o = { fark: a.includes('--fark'), zorla: a.includes('--zorla'), komutsuz: a.includes('--komutsuz') || a.includes('--fark') };
  const deger = b => { const i = a.indexOf(b); return i >= 0 ? a[i + 1] : null; }, hepsi = deger('--hepsi'), alYol = deger('--al');
  const yer = a.filter((x, i) => !x.startsWith('--') && a[i - 1] !== '--al' && a[i - 1] !== '--hepsi');
  const bir = kok => (a.includes('--denetle') ? denetle(kok) : alYol ? al(kok, alYol) : kur(kok, o));
  if (hepsi) {
    const R = json(path.join(KOK, 'oyunlar.json')); let kod = 0, n = 0;
    for (const g of R.oyunlar) { const kok = path.join(hepsi, g.klasor); if (!var_(path.join(kok, 'masalar.json'))) { console.log('atlandı: ' + g.id + ' (' + kok + ' içinde masalar.json yok)'); continue; } n++; try { kod = Math.max(kod, bir(kok)); } catch (e) { console.log('HATA ' + g.id + ': ' + e.message); kod = 1; } console.log(''); }
    console.log(n + ' oyun işlendi' + (kod ? ', sorun var' : '')); process.exit(kod);
  }
  if (!yer.length) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 9).map(s => s.replace(/^\/\/ ?/, '')).join('\n')); process.exit(2); }
  try { process.exit(bir(path.resolve(yer[0]))); } catch (e) { console.log('HATA: ' + e.message); process.exit(1); }
}
if (require.main === module) main(); else module.exports = { plan, kur, denetle, al };
