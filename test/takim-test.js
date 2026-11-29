// Takım modülünün sınaması: katalog ile dosyalar uyuşuyor mu, fiyat ve alım mantığı doğru mu. Kullanım: node test/takim-test.js
'use strict';
const fs = require('fs'), path = require('path'), D = path.join(__dirname, '..', 'moduller', 'takim'), T = require(path.join(D, 'dosyalar', 'masa-takim.js'));
let kotu = 0; const bak = (ok, ad, ek) => { if (!ok) kotu++; console.log((ok ? 'tamam  ' : 'SORUN  ') + ad + (ek ? ' · ' + ek : '')); };
const modul = JSON.parse(fs.readFileSync(path.join(D, 'modul.json'), 'utf8')), kay = new Set(modul.dosyalar.map(d => d.kaynak));
T.kur({ kok: '' });
const eksik = [];
T.TAKIMLAR.forEach(x => { const y = T.yol(x); [...y.tasGorsel, ...y.tasModel.map(m => m.split('#')[0]), y.doku].forEach(f => { if (!kay.has(f) || !fs.existsSync(path.join(D, 'dosyalar', f))) eksik.push(f); }); });
bak(T.TAKIMLAR.length === 6, '6 takım');
bak(!eksik.length, 'her takımın görseli, 3B paketi ve dokusu modülde', eksik.join(', '));
bak(modul.dosyalar.every(d => fs.existsSync(path.join(D, 'dosyalar', d.kaynak))), 'modul.json içindeki her dosya yerinde');
T.TAKIMLAR.forEach(x => { const p = JSON.parse(fs.readFileSync(path.join(D, 'dosyalar', 'glb', 'tasp', x.id + '.json'), 'utf8')); if (!x.tas.every(h => p[h])) { kotu++; console.log('SORUN  ' + x.id + ' paketinde ' + x.tas + ' yok'); } });
bak(T.TAKIMLAR.every(x => x.ad.length === 2 && x.not.length === 2), 'her takımın Türkçe ve İngilizce adı var');
// alım mantığı
let inci = 500; const sahip = {}, kul = {};
const parca = (t, k, f) => ({ ad: k, sahip: () => !!sahip[t.id + k], fiyat: () => f, ver: () => { sahip[t.id + k] = 1; }, kullan: () => { kul[k] = t.id; }, kullaniliyor: () => kul[k] === t.id });
T.kur({ parcalar: t => (t.id === 'akan' ? null : [parca(t, 'tahta', 120), parca(t, 'tas', 100)]), odeme: n => (inci >= n ? (inci -= n, true) : false) });
let d = T.durum(T.bul('iznik'));
bak(d.liste === 220 && d.fiyat === 187 && d.indirimli, 'iki eksik parça: %15 indirim (220 → 187)');
bak(T.al('iznik') && inci === 313 && T.durum(T.bul('iznik')).kullaniliyor, 'alım: tutar düşer, parçalar verilir ve kullanılır');
bak(T.al('iznik') && inci === 313, 'sahip olunan takım: yeniden ödeme yok');
sahip.kintsugitahta = 1; d = T.durum(T.bul('kintsugi'));
bak(d.fiyat === 100 && !d.indirimli, 'tek eksik parça: liste fiyatı');
inci = 50; bak(!T.al('mughal') && inci === 50 && !sahip.mughaltahta, 'inci yetmezse hiçbir parça verilmez');
bak(T.durum(T.bul('akan')) === null && !/data-mtc="akan"/.test(T.raf()), 'oyunda parçası olmayan takım çizilmez');
console.log(kotu ? kotu + ' sorun var.' : 'Takım sınaması temiz.'); process.exit(kotu ? 1 : 0);
